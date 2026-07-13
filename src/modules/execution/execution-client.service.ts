import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ClientGrpc } from '@nestjs/microservices';
import { lastValueFrom, timeout as rxTimeout, type Observable } from 'rxjs';
import { TranslationPersistenceService } from '@/modules/translation-pipeline/services/translation-persistence.service';
import { RequestContext } from '@/logger/request-context';
import { CodePrepService } from './code-prep/code-prep.service';
import { InputValidatorService } from './code-prep/input-validator.service';
import {
  EXECUTION_PACKAGE,
  EXECUTION_CLIENT_CONFIG,
  RUNTIME_VERSION,
  MAX_TIMEOUT_MS,
  MAX_MEMORY_MB,
} from './execution.constants';
import type { ClientErrorCode, ExecutionClientFailure, ExecutionClientResult } from './execution-result';

interface GrpcExecutionRequest {
  script_source: string;
  payload_json: string;
  timeout_ms: number;
  memory_limit_mb: number;
  correlation_id: string;
  runtime_version: string;
}

interface GrpcExecutionResponse {
  success: boolean;
  result_json: string;
  error_message: string;
  error_code: string;
  execution_time_ms: string;
}

interface WasmExecutionServiceGrpc {
  ExecuteCode(req: GrpcExecutionRequest): Observable<GrpcExecutionResponse>;
}

export interface ExecutionClientConfig {
  timeoutMs: number;
  memoryMb: number;
}

const KNOWN_CLIENT_CODES = new Set<ClientErrorCode>([
  'TIMEOUT',
  'MEMORY',
  'SCRIPT_ERROR',
  'INVALID_REQUEST',
  'RUNTIME_VERSION_MISMATCH',
  'INTERNAL',
]);

@Injectable()
export class ExecutionClientService implements OnModuleInit {
  private readonly logger = new Logger(ExecutionClientService.name);
  private grpc!: WasmExecutionServiceGrpc;

  constructor(
    private readonly persistence: TranslationPersistenceService,
    private readonly codePrep: CodePrepService,
    private readonly inputValidator: InputValidatorService,
    @Inject(EXECUTION_PACKAGE) private readonly client: ClientGrpc,
    @Inject(EXECUTION_CLIENT_CONFIG) private readonly config: ExecutionClientConfig,
  ) {}

  onModuleInit(): void {
    this.grpc = this.client.getService<WasmExecutionServiceGrpc>('WasmExecutionService');
  }

  async executeRule(
    organizationId: string,
    workspaceAppId: string,
    ruleId: string,
    inputs: Record<string, unknown>,
  ): Promise<ExecutionClientResult> {
    const correlationId = RequestContext.getCorrelationId() ?? 'no-correlation';
    const started = performance.now();

    let artifact;
    try {
      artifact = await this.persistence.loadGeneratedFunctions(workspaceAppId, organizationId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`loadGeneratedFunctions failed: ${message}`);
      return this.fail('NOT_FOUND', message, started);
    }

    const fn = artifact.functions.find((f) => f.ruleId === ruleId);
    if (!fn) return this.fail('NOT_FOUND', `ruleId not found: ${ruleId}`, started);

    const validation = this.inputValidator.validate(fn, inputs);
    if (validation.ok === false) {
      return this.fail('VALIDATION', validation.error, started);
    }

    const timeoutMs = Math.min(this.config.timeoutMs, MAX_TIMEOUT_MS);
    const memoryMb = Math.min(this.config.memoryMb, MAX_MEMORY_MB);

    try {
      const response = await lastValueFrom(
        this.grpc
          .ExecuteCode({
            script_source: this.codePrep.wrapSingleFunction(fn.code, fn.name),
            payload_json: validation.payloadJson,
            timeout_ms: timeoutMs,
            memory_limit_mb: memoryMb,
            correlation_id: correlationId,
            runtime_version: RUNTIME_VERSION,
          })
          .pipe(rxTimeout(timeoutMs + 5000)),
      );
      this.logger.log(
        `executeRule ruleId=${ruleId} correlation=${correlationId} success=${response.success} code=${response.error_code || '-'} rpcMs=${response.execution_time_ms}`,
      );
      if (!response.success) {
        return this.fail(this.toClientCode(response.error_code), response.error_message, started);
      }
      return {
        success: true,
        result: this.parseResultJson(response.result_json),
        executionTimeMs: this.elapsed(started),
      };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.warn(`executeRule RPC error ruleId=${ruleId}: ${message}`);
      return this.fail('RPC_ERROR', message, started);
    }
  }

  private parseResultJson(resultJson: string): unknown {
    try {
      return JSON.parse(resultJson);
    } catch {
      return resultJson;
    }
  }

  private toClientCode(code: string): ClientErrorCode {
    return KNOWN_CLIENT_CODES.has(code as ClientErrorCode) ? (code as ClientErrorCode) : 'INTERNAL';
  }

  private elapsed(started: number): number {
    return Math.round(performance.now() - started);
  }

  private fail(errorCode: ClientErrorCode, errorMessage: string, started: number): ExecutionClientFailure {
    return { success: false, errorCode, errorMessage, executionTimeMs: this.elapsed(started) };
  }
}
