import { GeneratedCodeTypecheckService } from './generated-code-typecheck.service';

describe('GeneratedCodeTypecheckService', () => {
  const service = new GeneratedCodeTypecheckService();

  it('returns no issues for valid Ctx function', () => {
    const issues = service.run({
      functions: [
        {
          ruleId: 'Sheet1!A1',
          name: 'calc_Sheet1_A1',
          code: 'export const calc_Sheet1_A1 = (ctx: Ctx) => 1;',
          inputParameters: [{ name: 'ctx', tsType: 'Ctx' }],
          dependsOn: [],
        },
      ],
    });
    expect(issues).toEqual([]);
  });

  it('reports syntax issues for broken code', () => {
    const issues = service.run({
      functions: [
        {
          ruleId: 'Sheet1!B2',
          name: 'calc_Sheet1_B2',
          code: 'export const calc_Sheet1_B2 = (ctx: Ctx) => {',
          inputParameters: [{ name: 'ctx', tsType: 'Ctx' }],
          dependsOn: [],
        },
      ],
    });
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0].ruleId).toBe('Sheet1!B2');
    expect(issues[0].severity).toBe('error');
    expect(issues[0].category).toBe('syntax');
  });

  it('reports type_error for undeclared identifiers', () => {
    const issues = service.run({
      functions: [
        {
          ruleId: 'Sheet1!C3',
          name: 'calc_Sheet1_C3',
          code: 'export const calc_Sheet1_C3 = (ctx: Ctx) => missingVar;',
          inputParameters: [{ name: 'ctx', tsType: 'Ctx' }],
          dependsOn: [],
        },
      ],
    });
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0].ruleId).toBe('Sheet1!C3');
    expect(issues[0].category).toBe('type_error');
  });

  it('accepts Math and Array methods used by the Logic Translator prompt', () => {
    const issues = service.run({
      functions: [
        {
          ruleId: 'Sheet1!D4',
          name: 'calc_Sheet1_D4',
          code: 'export const calc_Sheet1_D4 = (ctx: Ctx) => Math.max(...((ctx.values as number[]) ?? []).filter((n) => n > 0));',
          inputParameters: [{ name: 'ctx', tsType: 'Ctx' }],
          dependsOn: [],
        },
      ],
    });
    expect(issues).toEqual([]);
  });
});
