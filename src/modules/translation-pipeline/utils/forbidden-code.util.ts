import type { LogicTranslatorOutput } from '../types/agent-output.types';

export const FORBIDDEN_CODE =
  /\b(eval|Function|require|process(?:\.|\[)|child_process|fs\.|vm\.|globalThis|Deno|Bun|Worker)\b|import\s*\(|^\s*import\s+/m;

export function assertSafeGeneratedCode(output: LogicTranslatorOutput): void {
  for (const fn of output.functions) {
    if (FORBIDDEN_CODE.test(fn.code)) {
      throw new Error(`Unsafe generated code in ${fn.ruleId}`);
    }
  }
}
