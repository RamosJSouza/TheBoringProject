import { z } from 'zod';

export const codeValidatorOutputSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  issues: z.array(
    z.object({
      ruleId: z.string().min(1),
      severity: z.enum(['error', 'warning']),
      category: z.enum(['syntax', 'infinite_loop', 'code_injection', 'undeclared_variable', 'type_error']),
      message: z.string().min(1),
      suggestedFix: z.string().optional(),
    }),
  ),
  approvedFunctions: z.array(z.string()),
});

export type CodeValidatorOutput = z.infer<typeof codeValidatorOutputSchema>;
