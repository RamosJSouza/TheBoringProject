import { Controller, Inject, Logger } from '@nestjs/common';
import { GrpcMethod } from '@nestjs/microservices';
import { QuickJSSandboxService } from './quickjs-sandbox.service';
import { ExecutionSemaphore } from './execution-semaphore';
import type { GrpcExecutionRequest, GrpcExecutionResponse } from './grpc-types';

interface WasmExecutionConfig {
  defaultTimeoutMs: number;
  defaultMemoryMb: number;
  runtimeVersion: string;
}

export const WASM_EXECUTION_CONFIG = 'WASM_EXECUTION_CONFIG';

@Controller()
export class WasmExecutionController {
  private readonly logger = new Logger(WasmExecutionController.name);

  constructor(
    private readonly sandbox: QuickJSSandboxService,
    private readonly semaphore: ExecutionSemaphore,
    @Inject(WASM_EXECUTION_CONFIG) private readonly config: WasmExecutionConfig,
  ) {}

  @GrpcMethod('WasmExecutionService', 'ExecuteCode')
  async executeCode(req: GrpcExecutionRequest): Promise<GrpcExecutionResponse> {
    if (req.runtime_version && req.runtime_version !== this.config.runtimeVersion) {
      return this.reply({
        success: false,
        errorMessage: `unsupported runtime_version: ${req.runtime_version}`,
        errorCode: 'RUNTIME_VERSION_MISMATCH',
      });
    }

    try {
      const result = await this.semaphore.run(() =>
        this.sandbox.execute({
          scriptSource: req.script_source,
          payloadJson: req.payload_json || '{}',
          timeoutMs: req.timeout_ms || this.config.defaultTimeoutMs,
          memoryLimitMb: req.memory_limit_mb || this.config.defaultMemoryMb,
        }),
      );

      if (result.success) {
        return this.reply({
          success: true,
          resultJson: result.resultJson,
          executionTimeMs: result.executionTimeMs,
        });
      }
      return this.reply({
        success: false,
        errorMessage: result.errorMessage,
        errorCode: result.errorCode,
        executionTimeMs: result.executionTimeMs,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.logger.error(`executeCode internal: ${message}`);
      return this.reply({ success: false, errorMessage: message, errorCode: 'INTERNAL' });
    }
  }

  private reply(partial: {
    success: boolean;
    resultJson?: string;
    errorMessage?: string;
    errorCode?: string;
    executionTimeMs?: number;
  }): GrpcExecutionResponse {
    return {
      success: partial.success,
      result_json: partial.resultJson ?? '',
      error_message: partial.errorMessage ?? '',
      execution_time_ms: String(partial.executionTimeMs ?? 0),
      error_code: partial.errorCode ?? '',
    };
  }
}
