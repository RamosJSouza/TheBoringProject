import { dataArchitectOutputSchema } from './data-architect.schema';
import { logicTranslatorOutputSchema } from './logic-translator.schema';

describe('dataArchitectOutputSchema', () => {
  it('rejects table names that are not snake_case', () => {
    const result = dataArchitectOutputSchema.safeParse({
      tables: [
        {
          name: 'Orders; DROP',
          sourceSheet: 'Orders',
          columns: [{ name: 'id', tsType: 'uuid', isPrimaryKey: true, isNullable: false, isIndexed: true }],
          indexes: [],
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('accepts a valid minimal schema', () => {
    const result = dataArchitectOutputSchema.safeParse({
      tables: [
        {
          name: 'orders',
          sourceSheet: 'Orders',
          columns: [{ name: 'id', tsType: 'uuid', isPrimaryKey: true, isNullable: false, isIndexed: true }],
          indexes: [{ name: 'orders_pk', columns: ['id'], unique: true }],
        },
      ],
    });
    expect(result.success).toBe(true);
  });
});

describe('logicTranslatorOutputSchema', () => {
  it('rejects code containing eval', () => {
    const result = logicTranslatorOutputSchema.safeParse({
      functions: [
        {
          ruleId: 'Sheet1!A1',
          name: 'calc_Sheet1_A1',
          code: 'export const calc_Sheet1_A1 = () => eval("1");',
          inputParameters: [{ name: 'ctx', tsType: 'Ctx' }],
          dependsOn: [],
        },
      ],
    });
    expect(result.success).toBe(false);
  });

  it('rejects function names without calc_ prefix', () => {
    const result = logicTranslatorOutputSchema.safeParse({
      functions: [
        {
          ruleId: 'Sheet1!A1',
          name: 'doStuff',
          code: 'export const doStuff = (ctx: Ctx) => 1;',
          inputParameters: [{ name: 'ctx', tsType: 'Ctx' }],
          dependsOn: [],
        },
      ],
    });
    expect(result.success).toBe(false);
  });
});
