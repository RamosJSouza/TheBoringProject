import type { ColumnDataType, SampleCellValue } from '@/database/schema/application-schema.types';

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

function looksLikeDate(value: string): boolean {
  return ISO_DATE_PATTERN.test(value) && !Number.isNaN(Date.parse(value));
}

export function inferColumnType(values: SampleCellValue[]): ColumnDataType {
  const nonNull = values.filter((v): v is string | number | boolean => v !== null);
  if (nonNull.length === 0) return 'string';

  let numbers = 0;
  let booleans = 0;
  let dates = 0;

  for (const value of nonNull) {
    if (typeof value === 'number') {
      numbers++;
    } else if (typeof value === 'boolean') {
      booleans++;
    } else if (looksLikeDate(value)) {
      dates++;
    }
  }

  const total = nonNull.length;
  if (dates / total >= 0.5) return 'date';
  if (numbers / total >= 0.5) return 'number';
  if (booleans / total >= 0.5) return 'boolean';
  return 'string';
}

export function sanitizeTableName(sheetName: string): string {
  return (
    sheetName
      .trim()
      .replace(/[^a-zA-Z0-9_]/g, '_')
      .replace(/_+/g, '_')
      .replace(/^_|_$/g, '') || 'sheet'
  );
}
