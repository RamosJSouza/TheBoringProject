import { CodePrepService } from './code-prep.service';

describe('CodePrepService', () => {
  const service = new CodePrepService();

  it('strips TS types and removes export keyword', () => {
    const tsSrc = `export interface Ctx { values?: number[] }\nexport const calc_A1 = (ctx: Ctx) => Math.max(...(ctx.values ?? []));`;
    const wrapped = service.wrapSingleFunction(tsSrc, 'calc_A1');
    expect(wrapped).not.toContain('export');
    expect(wrapped).not.toContain('interface Ctx');
    expect(wrapped).toContain('calc_A1');
    expect(wrapped).toContain('INPUTS');
    expect(wrapped).toMatch(/JSON\.stringify/);
  });

  it('calls function with INPUTS and serializes result', () => {
    const tsSrc = `export const calc_A1 = (ctx: { x: number }) => ctx.x * 2;`;
    const wrapped = service.wrapSingleFunction(tsSrc, 'calc_A1');
    expect(wrapped).toContain('const __result = calc_A1(INPUTS)');
  });

  it('throws on empty function name', () => {
    expect(() => service.wrapSingleFunction('const x = 1;', '')).toThrow();
  });
});
