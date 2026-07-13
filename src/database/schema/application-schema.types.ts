export type ColumnDataType = 'string' | 'number' | 'date' | 'boolean';
export type SampleCellValue = string | number | boolean | null;

export interface InferredColumn {
  name: string;
  type: ColumnDataType;
}

export interface InferredTable {
  tableName: string;
  columns: InferredColumn[];
  sampleData: Record<string, SampleCellValue>[];
}

export interface FormulaEntry {
  cell: string;
  rawExpression: string;
  dependencies: string[];
}

export interface ApplicationSchema {
  metadata: {
    originalFilename: string;
    sheetNames: string[];
    namedRanges: Record<string, string>;
    truncated?: boolean;
  };
  dataModel: {
    inferredTables: InferredTable[];
  };
  businessLogic: {
    formulas: FormulaEntry[];
  };
}
