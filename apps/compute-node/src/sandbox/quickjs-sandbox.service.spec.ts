import { QuickJSSandboxService } from './quickjs-sandbox.service';

describe('QuickJSSandboxService', () => {
  let service: QuickJSSandboxService;

  beforeAll(async () => {
    service = new QuickJSSandboxService();
    await service.onModuleInit();
  });

  it('evaluates 1+2', async () => {
    const out = await service.execute({
      scriptSource: 'JSON.stringify(1+2)',
      payloadJson: '{}',
      timeoutMs: 200,
      memoryLimitMb: 8,
    });
    expect(out.success).toBe(true);
    if (out.success) expect(out.resultJson).toBe('3');
  });

  it('injects INPUTS and runs wrapped calc', async () => {
    const out = await service.execute({
      scriptSource:
        'const calc_A1 = (ctx) => Math.max(...ctx.values); JSON.stringify(calc_A1(INPUTS));',
      payloadJson: JSON.stringify({ values: [3, 9] }),
      timeoutMs: 200,
      memoryLimitMb: 8,
    });
    expect(out.success).toBe(true);
    if (out.success) expect(out.resultJson).toBe('9');
  });

  it('maps infinite loop to TIMEOUT', async () => {
    const out = await service.execute({
      scriptSource: 'while(true){}',
      payloadJson: '{}',
      timeoutMs: 50,
      memoryLimitMb: 8,
    });
    expect(out.success).toBe(false);
    if (!out.success) expect(out.errorCode).toBe('TIMEOUT');
  });

  it('rejects oversize script', async () => {
    const out = await service.execute({
      scriptSource: ' '.repeat(300 * 1024),
      payloadJson: '{}',
      timeoutMs: 100,
      memoryLimitMb: 8,
    });
    expect(out.success).toBe(false);
    if (!out.success) expect(out.errorCode).toBe('INVALID_REQUEST');
  });
});
