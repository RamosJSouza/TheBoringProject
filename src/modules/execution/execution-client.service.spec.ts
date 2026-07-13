import { ExecutionClientService } from './execution-client.service';
import { CodePrepService } from './code-prep/code-prep.service';
import { InputValidatorService } from './code-prep/input-validator.service';
import type { ClientGrpc } from '@nestjs/microservices';
import { of } from 'rxjs';

describe('ExecutionClientService', () => {
  function build(grpcResponse?: {
    success: boolean;
    result_json: string;
    error_message: string;
    error_code: string;
    execution_time_ms: string;
  }) {
    const executeMock = jest.fn(() =>
      of(
        grpcResponse ?? {
          success: true,
          result_json: '9',
          error_message: '',
          error_code: '',
          execution_time_ms: '5',
        },
      ),
    );
    const clientGrpc = { getService: () => ({ ExecuteCode: executeMock }) } as unknown as ClientGrpc;
    const persistence = {
      loadGeneratedFunctions: jest.fn(async () => ({
        functions: [
          {
            ruleId: 'Sheet1!A1',
            name: 'calc_A1',
            code: 'export const calc_A1 = (ctx: { values: number[] }) => Math.max(...ctx.values);',
            inputParameters: [{ name: 'values', tsType: 'unknown' as const }],
            dependsOn: [],
          },
        ],
      })),
    } as unknown as import('@/modules/translation-pipeline/services/translation-persistence.service').TranslationPersistenceService;
    const service = new ExecutionClientService(
      persistence,
      new CodePrepService(),
      new InputValidatorService(),
      clientGrpc,
      { timeoutMs: 100, memoryMb: 8 },
    );
    service.onModuleInit();
    return { service, executeMock, persistence };
  }

  it('loads artifact, wraps, calls WasmExecutionService', async () => {
    const { service, executeMock, persistence } = build();
    const out = await service.executeRule('org-1', 'app-1', 'Sheet1!A1', { values: [1, 9, 3] });
    expect(persistence.loadGeneratedFunctions).toHaveBeenCalledWith('app-1', 'org-1');
    expect(executeMock).toHaveBeenCalled();
    const callArgs = executeMock.mock.calls[0] as unknown as [{ runtime_version: string }];
    expect(callArgs[0].runtime_version).toBe('1');
    expect(out.success).toBe(true);
    if (out.success) expect(out.result).toBe(9);
  });

  it('returns NOT_FOUND when ruleId absent', async () => {
    const { service } = build();
    const out = await service.executeRule('org-1', 'app-1', 'Sheet1!Z9', {});
    expect(out.success).toBe(false);
    expect(out).toMatchObject({ errorCode: 'NOT_FOUND' });
  });

  it('rejects invalid inputs before RPC', async () => {
    const { service, executeMock } = build();
    const out = await service.executeRule('org-1', 'app-1', 'Sheet1!A1', { extra: 1 });
    expect(executeMock).not.toHaveBeenCalled();
    expect(out.success).toBe(false);
    expect(out).toMatchObject({ errorCode: 'VALIDATION' });
  });

  it('maps gRPC TIMEOUT to client errorCode', async () => {
    const { service } = build({
      success: false,
      result_json: '',
      error_message: 'interrupted',
      error_code: 'TIMEOUT',
      execution_time_ms: '50',
    });
    const out = await service.executeRule('org-1', 'app-1', 'Sheet1!A1', { values: [1] });
    expect(out.success).toBe(false);
    expect(out).toMatchObject({ errorCode: 'TIMEOUT' });
  });
});
