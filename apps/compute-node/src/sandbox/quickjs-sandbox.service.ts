import { Injectable, OnModuleInit } from '@nestjs/common';
import {
  getQuickJS,
  shouldInterruptAfterDeadline,
  type QuickJSWASMModule,
  type QuickJSHandle,
  type QuickJSContext,
} from 'quickjs-emscripten';
import type { ErrorCode, SandboxFailure, SandboxRequest, SandboxResult } from './execution-result';

const MAX_SCRIPT_BYTES = 256 * 1024;
const MAX_PAYLOAD_BYTES = 256 * 1024;

type DumpedError = { message?: unknown; name?: unknown };

@Injectable()
export class QuickJSSandboxService implements OnModuleInit {
  private quickJS!: QuickJSWASMModule;

  async onModuleInit(): Promise<void> {
    this.quickJS = await getQuickJS();
  }

  async execute(req: SandboxRequest): Promise<SandboxResult> {
    const started = performance.now();

    if (Buffer.byteLength(req.scriptSource, 'utf8') > MAX_SCRIPT_BYTES) {
      return this.fail('INVALID_REQUEST', 'script_source exceeds 256 KiB', started);
    }
    if (Buffer.byteLength(req.payloadJson, 'utf8') > MAX_PAYLOAD_BYTES) {
      return this.fail('INVALID_REQUEST', 'payload_json exceeds 256 KiB', started);
    }

    let inputs: unknown;
    try {
      inputs = JSON.parse(req.payloadJson);
    } catch {
      return this.fail('INVALID_REQUEST', 'payload_json is not valid JSON', started);
    }

    const context: QuickJSContext = this.quickJS.newContext();
    context.runtime.setMemoryLimit(req.memoryLimitMb * 1024 * 1024);

    try {
      const injectResult = context.evalCode(`var INPUTS = ${JSON.stringify(inputs)};`);
      if (injectResult.error) {
        return this.mapEvalError(context, injectResult.error, started);
      }
      this.disposeHandle(injectResult.value);

      context.runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + req.timeoutMs));

      const evalResult = context.evalCode(req.scriptSource);
      if (evalResult.error) {
        return this.mapEvalError(context, evalResult.error, started);
      }

      const dumped: unknown = context.dump(evalResult.value);
      this.disposeHandle(evalResult.value);

      const resultJson = typeof dumped === 'string' ? dumped : JSON.stringify(dumped);
      return { success: true, resultJson, executionTimeMs: this.elapsed(started) };
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      return this.fail('INTERNAL', message, started);
    } finally {
      try {
        if (context.alive) context.dispose();
      } catch {}
    }
  }

  private mapEvalError(context: QuickJSContext, errorHandle: QuickJSHandle, started: number): SandboxFailure {
    const dumped: unknown = context.dump(errorHandle);
    this.disposeHandle(errorHandle);

    const err = dumped && typeof dumped === 'object' ? (dumped as DumpedError) : undefined;
    const message = err ? String(err.message ?? err.name ?? JSON.stringify(dumped)) : String(dumped);
    const name = err ? String(err.name ?? '') : '';

    return this.fail(this.classifyError(name, message), message || name || 'script error', started);
  }

  private classifyError(name: string, message: string): ErrorCode {
    const lower = `${name} ${message}`.toLowerCase();
    if (lower.includes('interrupted') || lower.includes('timeout')) return 'TIMEOUT';
    if (lower.includes('memory') || lower.includes('allocation') || lower.includes('out of memory')) {
      return 'MEMORY';
    }
    return 'SCRIPT_ERROR';
  }

  private disposeHandle(handle: QuickJSHandle | undefined): void {
    try {
      handle?.dispose();
    } catch {}
  }

  private elapsed(started: number): number {
    return Math.round(performance.now() - started);
  }

  private fail(errorCode: ErrorCode, errorMessage: string, started: number): SandboxFailure {
    return { success: false, errorCode, errorMessage, executionTimeMs: this.elapsed(started) };
  }
}
