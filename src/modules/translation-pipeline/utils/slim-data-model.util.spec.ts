import { slimDataModel } from './slim-data-model.util';
import type { ApplicationSchema } from '@/database/schema/application-schema.types';

describe('slimDataModel', () => {
  it('truncates sampleData to maxRows', () => {
    const dataModel: ApplicationSchema['dataModel'] = {
      inferredTables: [
        {
          tableName: 'T',
          columns: [{ name: 'id', type: 'string' }],
          sampleData: Array.from({ length: 20 }, (_, i) => ({ id: String(i) })),
        },
      ],
    };
    const slim = slimDataModel(dataModel, 5);
    expect(slim.inferredTables[0].sampleData).toHaveLength(5);
    expect(dataModel.inferredTables[0].sampleData).toHaveLength(20);
  });
});
