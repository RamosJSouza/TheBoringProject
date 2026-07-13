import { z } from 'zod';
import { FORBIDDEN_CODE } from '../utils/forbidden-code.util';

const IDENT = /^[a-zA-Z_][a-zA-Z0-9_]*$/;

export const logicTranslatorOutputSchema = z.object({
  functions: z
    .array(
      z.object({
        ruleId: z.string().min(1).max(128),
        name: z.string().regex(/^calc_[a-zA-Z0-9_]+$/, 'Function name must start with calc_'),
        code: z
          .string()
          .min(1)
          .max(8_000)
          .refine((c) => !FORBIDDEN_CODE.test(c), 'Forbidden API in generated code'),
        inputParameters: z
          .array(
            z.object({
              name: z.string().regex(IDENT).max(64),
              tsType: z.enum(['string', 'number', 'boolean', 'Date', 'unknown', 'Ctx']),
            }),
          )
          .max(32),
        dependsOn: z.array(z.string().max(128)).max(64),
      }),
    )
    .max(500),
});

export type LogicTranslatorOutput = z.infer<typeof logicTranslatorOutputSchema>;
export type LogicTranslatorFunction = LogicTranslatorOutput['functions'][number];
