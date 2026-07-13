import { ForbiddenException } from '@nestjs/common';
import { ExecutionController } from './execution.controller';
import { ExecutionClientService } from './execution-client.service';
import { RequestContext } from '@/logger/request-context';

describe('ExecutionController', () => {
  function build(result: import('./execution-result').ExecutionClientResult) {
    const client = { executeRule: jest.fn(async () => result) } as unknown as ExecutionClientService;
    return { controller: new ExecutionController(client), client };
  }

  it('returns success result', async () => {
    jest.spyOn(RequestContext, 'getOrganizationId').mockReturnValue('org-1');
    const { controller, client } = build({ success: true, result: 42, executionTimeMs: 5 });
    const res = await controller.execute('app-1', { ruleId: 'Sheet1!A1', inputs: { x: 1 } });
    expect(client.executeRule).toHaveBeenCalledWith('org-1', 'app-1', 'Sheet1!A1', { x: 1 });
    expect(res.success).toBe(true);
    expect(res.result).toBe(42);
  });

  it('returns errorCode on failure without throwing', async () => {
    jest.spyOn(RequestContext, 'getOrganizationId').mockReturnValue('org-1');
    const { controller } = build({
      success: false,
      errorCode: 'TIMEOUT',
      errorMessage: 'interrupted',
      executionTimeMs: 50,
    });
    const res = await controller.execute('app-1', { ruleId: 'Sheet1!A1', inputs: {} });
    expect(res.success).toBe(false);
    expect(res.errorCode).toBe('TIMEOUT');
    expect(res.errorMessage).toBe('Execution timed out');
  });

  it('throws when tenant missing', async () => {
    jest.spyOn(RequestContext, 'getOrganizationId').mockReturnValue(undefined);
    const { controller } = build({ success: true, result: 1, executionTimeMs: 1 });
    await expect(controller.execute('app-1', { ruleId: 'A', inputs: {} })).rejects.toBeInstanceOf(
      ForbiddenException,
    );
  });
});
