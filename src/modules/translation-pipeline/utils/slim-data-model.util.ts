import type { ApplicationSchema } from '@/database/schema/application-schema.types';

export function slimDataModel(
  dataModel: ApplicationSchema['dataModel'],
  maxSampleRows: number,
): ApplicationSchema['dataModel'] {
  return {
    inferredTables: dataModel.inferredTables.map((t) => ({
      tableName: t.tableName,
      columns: t.columns,
      sampleData: t.sampleData.slice(0, maxSampleRows),
    })),
  };
}
