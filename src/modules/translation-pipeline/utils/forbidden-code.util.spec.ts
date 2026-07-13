import { assertSafeGeneratedCode, FORBIDDEN_CODE } from './forbidden-code.util';
import type { LogicTranslatorOutput } from '../types/agent-output.types';

const fn = (code: string, ruleId = 'Sheet1!A1'): LogicTranslatorOutput => ({
  functions: [
    {
      ruleId,
      name: 'calc_Sheet1_A1',
      code,
      inputParameters: [{ name: 'ctx', tsType: 'Ctx' }],
      dependsOn: [],
    },
  ],
});

describe('FORBIDDEN_CODE', () => {
  it.each([
    'eval(x)',
    'new Function("return 1")',
    'require("fs")',
    'import("fs")',
    "import fs from 'fs'",
    'process.env.SECRET',
    'child_process.exec("ls")',
    'fs.readFileSync("x")',
    'vm.runInNewContext(c)',
    'globalThis["process"]',
    'Deno.readTextFile("x")',
    'Bun.spawn([])',
    'new Worker("x")',
  ])('matches dangerous pattern in %s', (snippet) => {
    expect(FORBIDDEN_CODE.test(snippet)).toBe(true);
  });

  it('does not match pure calc code', () => {
    expect(FORBIDDEN_CODE.test('export const calc_A1 = (ctx: Ctx) => ctx.a + ctx.b;')).toBe(false);
  });
});

describe('assertSafeGeneratedCode', () => {
  it('returns void for safe code', () => {
    expect(() => assertSafeGeneratedCode(fn('export const calc_Sheet1_A1 = (ctx: Ctx) => 1;'))).not.toThrow();
  });

  it('throws naming the ruleId when code is unsafe', () => {
    expect(() => assertSafeGeneratedCode(fn('eval(1)', 'Sheet1!Z9'))).toThrow(/Sheet1!Z9/);
  });
});
