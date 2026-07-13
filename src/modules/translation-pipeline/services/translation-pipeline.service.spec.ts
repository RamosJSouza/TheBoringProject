import { TranslationPipelineService } from './translation-pipeline.service';
import { DataArchitectAgent } from '../agents/data-architect.agent';
import { LogicTranslatorAgent } from '../agents/logic-translator.agent';
import { CodeValidatorAgent } from '../agents/code-validator.agent';
import { TranslationPersistenceService } from './translation-persistence.service';
import { GeneratedCodeTypecheckService } from './generated-code-typecheck.service';
import { EventEmitter2 } from '@nestjs/event-emitter';
import type { ApplicationSchema } from '@/database/schema/application-schema.types';
import { TRANSLATION_COMPLETED_EVENT } from '../translation-pipeline.constants';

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
    return {
      loadSchemaAst: jest.fn(async () => ast),
      markTranslating: jest.fn(async () => undefined),
      saveArtifacts: jest.fn(async () => undefined),
      markFailed: jest.fn(async () => undefined),
    };
  }

  function passthroughTypecheck() {
    return { run: () => [] } as unknown as GeneratedCodeTypecheckService;
  }

  function buildService(args: {
    architect?: DataArchitectAgent;
    translator: LogicTranslatorAgent;
    validator: CodeValidatorAgent;
    persistence: ReturnType<typeof buildPersistence>;
    typecheck?: GeneratedCodeTypecheckService;
    emitter?: EventEmitter2;
    maxRepairAttempts?: number;
  }) {
    return new TranslationPipelineService(
      args.architect ?? ({ run: async () => schemaOut } as unknown as DataArchitectAgent),
      args.translator,
      args.validator,
      args.persistence as unknown as TranslationPersistenceService,
      args.typecheck ?? passthroughTypecheck(),
      args.emitter ?? ({ emit: jest.fn() } as unknown as EventEmitter2),
      { maxRepairAttempts: args.maxRepairAttempts ?? 3 },
    );
  }

  it('persists only approvedFunctions and passes schema handoff to translator', async () => {
    const persistence = buildPersistence();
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
    const service = buildService({ translator, validator, persistence, emitter });

    await service.run('app-1', 'org-1', 'corr-1');

    expect(handoffArg).toEqual({ tableNames: ['orders'], columnMap: { orders: ['id'] } });
    expect(persistence.saveArtifacts).toHaveBeenCalledWith('app-1', 'org-1', schemaOut, {
      functions: [expect.objectContaining({ ruleId: 'Sheet1!A1' })],
    });
    const saved = (persistence.saveArtifacts.mock.calls[0] as unknown[])[3] as {
      functions: unknown[];
    };
    expect(saved.functions).toHaveLength(1);
    expect(emitter.emit).toHaveBeenCalledWith(
      TRANSLATION_COMPLETED_EVENT,
      expect.objectContaining({ correlationId: 'corr-1', data: { workspaceAppId: 'app-1' } }),
    );
  });

  it('fails when approvedFunctions is empty even if status is approved', async () => {
    const persistence = buildPersistence();
    const translator = { run: async () => ({ functions: [safeFn] }) } as unknown as LogicTranslatorAgent;
    const validator = {
      run: async () => ({ status: 'approved' as const, issues: [], approvedFunctions: [] }),
    } as unknown as CodeValidatorAgent;
    const service = buildService({ translator, validator, persistence, maxRepairAttempts: 1 });

    await expect(service.run('app-1', 'org-1')).rejects.toThrow(/zero functions/i);
    expect(persistence.saveArtifacts).not.toHaveBeenCalled();
    expect(persistence.markFailed).toHaveBeenCalled();
  });

  it('fails when generated code contains forbidden APIs after approval', async () => {
    const persistence = buildPersistence();
    const translator = {
      run: async () => ({
        functions: [{ ...safeFn, code: 'export const calc_Sheet1_A1 = () => eval("1");' }],
      }),
    } as unknown as LogicTranslatorAgent;
    const validator = {
      run: async () => ({ status: 'approved' as const, issues: [], approvedFunctions: ['Sheet1!A1'] }),
    } as unknown as CodeValidatorAgent;
    const service = buildService({ translator, validator, persistence, maxRepairAttempts: 1 });

    await expect(service.run('app-1', 'org-1')).rejects.toThrow(/Unsafe generated code/);
    expect(persistence.saveArtifacts).not.toHaveBeenCalled();
  });

  it('rejects when typecheck finds errors even if LLM approved', async () => {
    const persistence = buildPersistence();
    const translator = { run: async () => ({ functions: [safeFn] }) } as unknown as LogicTranslatorAgent;
    const validator = {
      run: async () => ({ status: 'approved' as const, issues: [], approvedFunctions: ['Sheet1!A1'] }),
    } as unknown as CodeValidatorAgent;
    const typecheck = {
      run: () => [
        {
          ruleId: 'Sheet1!A1',
          severity: 'error' as const,
          category: 'syntax' as const,
          message: 'broken',
        },
      ],
    } as unknown as GeneratedCodeTypecheckService;
    const service = buildService({ translator, validator, persistence, typecheck, maxRepairAttempts: 0 });

    await expect(service.run('app-1', 'org-1')).rejects.toThrow(/Translation rejected/);
    expect(persistence.saveArtifacts).not.toHaveBeenCalled();
  });

  it('re-runs translator + validator up to maxRepairAttempts when rejected', async () => {
    const persistence = buildPersistence();
    const translatorRuns: string[] = [];
    const translator = {
      run: async (_bl: unknown, repair?: string) => {
        translatorRuns.push(repair ?? 'initial');
        return { functions: [safeFn] };
      },
    } as unknown as LogicTranslatorAgent;
    let calls = 0;
    const validatorPayloads: { functions: { ruleId: string }[] }[] = [];
    const validator = {
      run: async (payload: { functions: { ruleId: string }[] }) => {
        calls += 1;
        validatorPayloads.push(payload);
        return calls <= 2
          ? {
              status: 'rejected' as const,
              issues: [{ ruleId: 'Sheet1!A1', severity: 'error' as const, category: 'syntax' as const, message: 'bad' }],
              approvedFunctions: [],
            }
          : { status: 'approved' as const, issues: [], approvedFunctions: ['Sheet1!A1'] };
      },
    } as unknown as CodeValidatorAgent;
    const service = buildService({ translator, validator, persistence });

    await service.run('app-1', 'org-1');

    expect(translatorRuns).toHaveLength(3);
    expect(translatorRuns[0]).toBe('initial');
    expect(translatorRuns[1]).toContain('ruleId=Sheet1!A1');
    expect(calls).toBe(3);
    expect(validatorPayloads[0].functions.map((f) => f.ruleId)).toEqual(['Sheet1!A1']);
    expect(validatorPayloads[1].functions.map((f) => f.ruleId)).toEqual(['Sheet1!A1']);
    expect(validatorPayloads[2].functions.map((f) => f.ruleId)).toEqual(['Sheet1!A1']);
    expect(persistence.saveArtifacts).toHaveBeenCalled();
  });

  it('validates only repaired functions and merges prior approved verdict', async () => {
    const persistence = buildPersistence();
    const okFn = safeFn;
    const badFn = {
      ...safeFn,
      ruleId: 'Sheet1!B2',
      name: 'calc_Sheet1_B2',
      code: 'export const calc_Sheet1_B2 = (ctx: Ctx) => 2;',
    };
    let translatorCalls = 0;
    const translator = {
      run: async (_bl: unknown, repair?: string) => {
        translatorCalls += 1;
        if (!repair) return { functions: [okFn, badFn] };
        return { functions: [{ ...badFn, code: 'export const calc_Sheet1_B2 = (ctx: Ctx) => 3;' }] };
      },
    } as unknown as LogicTranslatorAgent;
    const validatorPayloads: { functions: { ruleId: string }[] }[] = [];
    let validatorCalls = 0;
    const validator = {
      run: async (payload: { functions: { ruleId: string }[] }) => {
        validatorCalls += 1;
        validatorPayloads.push(payload);
        if (validatorCalls === 1) {
          return {
            status: 'rejected' as const,
            issues: [{ ruleId: 'Sheet1!B2', severity: 'error' as const, category: 'syntax' as const, message: 'bad' }],
            approvedFunctions: ['Sheet1!A1'],
          };
        }
        return { status: 'approved' as const, issues: [], approvedFunctions: ['Sheet1!B2'] };
      },
    } as unknown as CodeValidatorAgent;
    const service = buildService({ translator, validator, persistence, maxRepairAttempts: 2 });

    await service.run('app-1', 'org-1');

    expect(translatorCalls).toBe(2);
    expect(validatorPayloads[1].functions.map((f) => f.ruleId)).toEqual(['Sheet1!B2']);
    expect(persistence.saveArtifacts).toHaveBeenCalledWith(
      'app-1',
      'org-1',
      schemaOut,
      expect.objectContaining({
        functions: expect.arrayContaining([expect.objectContaining({ ruleId: 'Sheet1!A1' }), expect.objectContaining({ ruleId: 'Sheet1!B2' })]),
      }),
    );
    const saved = (persistence.saveArtifacts.mock.calls[0] as unknown[])[3] as {
      functions: { ruleId: string }[];
    };
    expect(saved.functions).toHaveLength(2);
  });

  it('ignores invented ruleIds from repair output and keeps prior approved function', async () => {
    const persistence = buildPersistence();
    const okFn = safeFn;
    const badFn = {
      ...safeFn,
      ruleId: 'Sheet1!B2',
      name: 'calc_Sheet1_B2',
      code: 'export const calc_Sheet1_B2 = (ctx: Ctx) => 2;',
    };
    let translatorCalls = 0;
    const translator = {
      run: async (_bl: unknown, repair?: string) => {
        translatorCalls += 1;
        if (!repair) return { functions: [okFn, badFn] };
        return {
          functions: [
            { ...badFn, code: 'export const calc_Sheet1_B2 = (ctx: Ctx) => 3;' },
            {
              ...safeFn,
              ruleId: 'Sheet1!INVENTED',
              name: 'calc_Sheet1_INVENTED',
              code: 'export const calc_Sheet1_INVENTED = (ctx: Ctx) => 99;',
            },
          ],
        };
      },
    } as unknown as LogicTranslatorAgent;
    let validatorCalls = 0;
    const validator = {
      run: async () => {
        validatorCalls += 1;
        if (validatorCalls === 1) {
          return {
            status: 'rejected' as const,
            issues: [{ ruleId: 'Sheet1!B2', severity: 'error' as const, category: 'syntax' as const, message: 'bad' }],
            approvedFunctions: ['Sheet1!A1'],
          };
        }
        return { status: 'approved' as const, issues: [], approvedFunctions: ['Sheet1!B2'] };
      },
    } as unknown as CodeValidatorAgent;
    const service = buildService({ translator, validator, persistence, maxRepairAttempts: 2 });

    await service.run('app-1', 'org-1');

    expect(translatorCalls).toBe(2);
    const saved = (persistence.saveArtifacts.mock.calls[0] as unknown[])[3] as {
      functions: { ruleId: string; code: string }[];
    };
    expect(saved.functions.map((f) => f.ruleId).sort()).toEqual(['Sheet1!A1', 'Sheet1!B2']);
    expect(saved.functions.find((f) => f.ruleId === 'Sheet1!B2')?.code).toContain('=> 3');
    expect(saved.functions.some((f) => f.ruleId === 'Sheet1!INVENTED')).toBe(false);
  });

  it('skips repair LLM call when repair context is empty', async () => {
    const persistence = buildPersistence();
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
    const service = buildService({ translator, validator, persistence, maxRepairAttempts: 2 });

    await expect(service.run('app-1', 'org-1')).rejects.toThrow();
    expect(translatorCalls).toBe(1);
    expect(persistence.saveArtifacts).not.toHaveBeenCalled();
  });
});
