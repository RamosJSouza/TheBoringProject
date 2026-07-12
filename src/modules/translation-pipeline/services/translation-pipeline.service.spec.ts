import { TranslationPipelineService } from './translation-pipeline.service';
import { DataArchitectAgent } from '../agents/data-architect.agent';
import { LogicTranslatorAgent } from '../agents/logic-translator.agent';
import { CodeValidatorAgent } from '../agents/code-validator.agent';
import { TranslationPersistenceService } from './translation-persistence.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { ApplicationSchema } from '@/database/schema/application-schema.types';

const ast: ApplicationSchema = {
  metadata: { originalFilename: 'f.xlsx', sheetNames: ['S'], namedRanges: {} },
  dataModel: {
    inferredTables: [{ tableName: 'T', columns: [{ name: 'id', type: 'string' }], sampleData: [] }],
  },
  businessLogic: {
    formulas: [{ cell: 'Sheet1!A1', rawExpression: '1', dependencies: [] }],
  },
};

const safeFn = {
  ruleId: 'Sheet1!A1',
  name: 'calc_Sheet1_A1',
  code: 'export const calc_Sheet1_A1 = (ctx: Ctx) => 1;',
  inputParameters: [{ name: 'ctx', tsType: 'Ctx' as const }],
  dependsOn: [] as string[],
};

const schemaOut = {
  tables: [
    {
      name: 'orders',
      sourceSheet: 'T',
      columns: [{ name: 'id', tsType: 'uuid' as const, isPrimaryKey: true, isNullable: false, isIndexed: true }],
      indexes: [],
    },
  ],
};

describe('TranslationPipelineService', () => {
  function buildPersistence() {
    const persistence = {
      loadSchemaAst: jest.fn(async () => ast),
      markTranslating: jest.fn(async () => undefined),
      saveArtifacts: jest.fn(async () => undefined),
      markFailed: jest.fn(async () => undefined),
    };
    return [persistence, persistence] as const;
  }

  it('persists only approvedFunctions and passes schema handoff to translator', async () => {
    const [persistence, persistenceSpy] = buildPersistence();
    const architect = { run: async () => schemaOut } as unknown as DataArchitectAgent;
    let handoffArg: unknown;
    const translator = {
      run: async (_bl: unknown, _repair?: string, handoff?: unknown) => {
        handoffArg = handoff;
        return {
          functions: [
            safeFn,
            {
              ...safeFn,
              ruleId: 'Sheet1!B2',
              name: 'calc_Sheet1_B2',
              code: 'export const calc_Sheet1_B2 = (ctx: Ctx) => 2;',
            },
          ],
        };
      },
    } as unknown as LogicTranslatorAgent;
    const validator = {
      run: async () => ({ status: 'approved' as const, issues: [], approvedFunctions: ['Sheet1!A1'] }),
    } as unknown as CodeValidatorAgent;
    const emitter = { emit: jest.fn() } as unknown as EventEmitter2;
    const service = new TranslationPipelineService(
      architect,
      translator,
      validator,
      persistence as unknown as TranslationPersistenceService,
      emitter,
      { maxRepairAttempts: 3 },
    );

    await service.run('app-1', 'org-1');

    expect(handoffArg).toEqual({ tableNames: ['orders'], columnMap: { orders: ['id'] } });
    expect(persistenceSpy.saveArtifacts).toHaveBeenCalledWith(
      'app-1',
      'org-1',
      schemaOut,
      { functions: [expect.objectContaining({ ruleId: 'Sheet1!A1' })] },
    );
    const saved = (persistenceSpy.saveArtifacts.mock.calls[0] as unknown[])[3] as {
      functions: unknown[];
    };
    expect(saved.functions).toHaveLength(1);
    expect(emitter.emit).toHaveBeenCalled();
  });

  it('fails when approvedFunctions is empty even if status is approved', async () => {
    const [persistence, persistenceSpy] = buildPersistence();
    const architect = { run: async () => schemaOut } as unknown as DataArchitectAgent;
    const translator = { run: async () => ({ functions: [safeFn] }) } as unknown as LogicTranslatorAgent;
    const validator = {
      run: async () => ({ status: 'approved' as const, issues: [], approvedFunctions: [] }),
    } as unknown as CodeValidatorAgent;
    const emitter = { emit: jest.fn() } as unknown as EventEmitter2;
    const service = new TranslationPipelineService(
      architect,
      translator,
      validator,
      persistence as unknown as TranslationPersistenceService,
      emitter,
      { maxRepairAttempts: 1 },
    );

    await expect(service.run('app-1', 'org-1')).rejects.toThrow(/zero functions/i);
    expect(persistenceSpy.saveArtifacts).not.toHaveBeenCalled();
    expect(persistenceSpy.markFailed).toHaveBeenCalled();
  });

  it('fails when generated code contains forbidden APIs after approval', async () => {
    const [persistence, persistenceSpy] = buildPersistence();
    const architect = { run: async () => schemaOut } as unknown as DataArchitectAgent;
    const translator = {
      run: async () => ({
        functions: [{ ...safeFn, code: 'export const calc_Sheet1_A1 = () => eval("1");' }],
      }),
    } as unknown as LogicTranslatorAgent;
    const validator = {
      run: async () => ({ status: 'approved' as const, issues: [], approvedFunctions: ['Sheet1!A1'] }),
    } as unknown as CodeValidatorAgent;
    const emitter = { emit: jest.fn() } as unknown as EventEmitter2;
    const service = new TranslationPipelineService(
      architect,
      translator,
      validator,
      persistence as unknown as TranslationPersistenceService,
      emitter,
      { maxRepairAttempts: 1 },
    );

    await expect(service.run('app-1', 'org-1')).rejects.toThrow(/Unsafe generated code/);
    expect(persistenceSpy.saveArtifacts).not.toHaveBeenCalled();
  });

  it('re-runs translator + validator up to maxRepairAttempts when rejected', async () => {
    const [persistence] = buildPersistence();
    const architect = { run: async () => schemaOut } as unknown as DataArchitectAgent;
    const translatorRuns: string[] = [];
    const translator = {
      run: async (_bl: unknown, repair?: string) => {
        translatorRuns.push(repair ?? 'initial');
        return { functions: [safeFn] };
      },
    } as unknown as LogicTranslatorAgent;
    let calls = 0;
    const validator = {
      run: async () => {
        calls += 1;
        return calls <= 2
          ? {
              status: 'rejected' as const,
              issues: [{ ruleId: 'Sheet1!A1', severity: 'error' as const, category: 'syntax' as const, message: 'bad' }],
              approvedFunctions: [],
            }
          : { status: 'approved' as const, issues: [], approvedFunctions: ['Sheet1!A1'] };
      },
    } as unknown as CodeValidatorAgent;
    const emitter = { emit: jest.fn() } as unknown as EventEmitter2;
    const service = new TranslationPipelineService(
      architect,
      translator,
      validator,
      persistence as unknown as TranslationPersistenceService,
      emitter,
      { maxRepairAttempts: 3 },
    );

    await service.run('app-1', 'org-1');

    expect(translatorRuns).toHaveLength(3);
    expect(translatorRuns[0]).toBe('initial');
    expect(translatorRuns[1]).toContain('ruleId=Sheet1!A1');
    expect(calls).toBe(3);
    expect(persistence.saveArtifacts).toHaveBeenCalled();
  });

  it('skips repair LLM call when repair context is empty', async () => {
    const [persistence, persistenceSpy] = buildPersistence();
    const architect = { run: async () => schemaOut } as unknown as DataArchitectAgent;
    let translatorCalls = 0;
    const translator = {
      run: async () => {
        translatorCalls += 1;
        return { functions: [safeFn] };
      },
    } as unknown as LogicTranslatorAgent;
    const validator = {
      run: async () => ({
        status: 'rejected' as const,
        issues: [{ ruleId: 'Sheet1!A1', severity: 'warning' as const, category: 'type_error' as const, message: 'soft' }],
        approvedFunctions: [],
      }),
    } as unknown as CodeValidatorAgent;
    const emitter = { emit: jest.fn() } as unknown as EventEmitter2;
    const service = new TranslationPipelineService(
      architect,
      translator,
      validator,
      persistence as unknown as TranslationPersistenceService,
      emitter,
      { maxRepairAttempts: 2 },
    );

    await expect(service.run('app-1', 'org-1')).rejects.toThrow();
    expect(translatorCalls).toBe(1);
    expect(persistenceSpy.saveArtifacts).not.toHaveBeenCalled();
  });
});
