import { DataArchitectAgent } from './data-architect.agent';
import type { ILlmClient } from '../ports/llm-client.port';
import type { ApplicationSchema } from '@/database/schema/application-schema.types';

describe('DataArchitectAgent', () => {
  it('returns the LLM-generated structured schema', async () => {
    const fixedOutput = {
      tables: [
        {
          name: 'orders',
          sourceSheet: 'Orders',
          columns: [
            { name: 'id', tsType: 'uuid' as const, isPrimaryKey: true, isNullable: false, isIndexed: true },
            {
              name: 'customer_id',
              tsType: 'uuid' as const,
              isPrimaryKey: false,
              isNullable: false,
              isIndexed: true,
              foreignKey: { referencesTable: 'customers', referencesColumn: 'id' },
            },
          ],
          indexes: [{ name: 'orders_pk', columns: ['id'], unique: true }],
        },
      ],
    };
    const llm = {
      async generateObject() {
        return { object: fixedOutput, totalTokens: 10, promptTokens: 5, completionTokens: 5 };
      },
    } as ILlmClient;
    const agent = new DataArchitectAgent(llm);

    const dataModel: ApplicationSchema['dataModel'] = {
      inferredTables: [
        {
          tableName: 'Orders',
          columns: [
            { name: 'id', type: 'string' },
            { name: 'customer_id', type: 'string' },
          ],
          sampleData: [],
        },
      ],
    };

    await expect(agent.run(dataModel)).resolves.toEqual(fixedOutput);
  });
});
