import { z } from 'zod';

const SNAKE = /^[a-z][a-z0-9_]*$/;

export const dataArchitectOutputSchema = z.object({
  tables: z
    .array(
      z.object({
        name: z.string().regex(SNAKE).max(63),
        sourceSheet: z.string().min(1).max(128),
        columns: z
          .array(
            z.object({
              name: z.string().regex(SNAKE).max(63),
              tsType: z.enum(['string', 'number', 'boolean', 'date', 'uuid', 'json']),
              isPrimaryKey: z.boolean(),
              isNullable: z.boolean(),
              isIndexed: z.boolean(),
              foreignKey: z
                .object({
                  referencesTable: z.string().regex(SNAKE).max(63),
                  referencesColumn: z.string().regex(SNAKE).max(63),
                })
                .optional(),
            }),
          )
          .min(1)
          .max(200),
        indexes: z
          .array(
            z.object({
              name: z.string().regex(SNAKE).max(63),
              columns: z.array(z.string().regex(SNAKE).max(63)).min(1).max(16),
              unique: z.boolean(),
            }),
          )
          .max(50),
      }),
    )
    .min(1)
    .max(50),
});

export type DataArchitectOutput = z.infer<typeof dataArchitectOutputSchema>;
