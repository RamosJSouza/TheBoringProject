import { WasmExecutionController } from './wasm-execution.controller';
import { QuickJSSandboxService } from './quickjs-sandbox.service';
import { ExecutionSemaphore } from './execution-semaphore';

describe('WasmExecutionController', () => {
  const sandbox = new QuickJSSandboxService();
  const controller = new WasmExecutionController(sandbox, new ExecutionSemaphore(12), {
    defaultTimeoutMs: 100,
    defaultMemoryMb: 8,
    runtimeVersion: '1',
  });

  beforeAll(async () => {
    await sandbox.onModuleInit();
  });

  it('returns success for valid code', async () => {
    const res = await controller.executeCode({
      script_source: 'JSON.stringify(6*7)',
      payload_json: '{}',
      timeout_ms: 200,
      memory_limit_mb: 8,
      runtime_version: '1',
    });
    expect(res.success).toBe(true);
    expect(res.result_json).toBe('42');
  });

  it('rejects runtime_version mismatch', async () => {
    const res = await controller.executeCode({
      script_source: 'JSON.stringify(1)',
      payload_json: '{}',
      timeout_ms: 100,
      memory_limit_mb: 8,
      runtime_version: '9',
    });
    expect(res.success).toBe(false);
    expect(res.error_code).toBe('RUNTIME_VERSION_MISMATCH');
  });
});
