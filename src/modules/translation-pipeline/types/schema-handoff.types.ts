export interface SchemaHandoff {
  tableNames: string[];
  columnMap: Record<string, string[]>;
}

export function toSchemaHandoff(tables: Array<{ name: string; columns: Array<{ name: string }> }>): SchemaHandoff {
  return {
    tableNames: tables.map((t) => t.name),
    columnMap: Object.fromEntries(tables.map((t) => [t.name, t.columns.map((c) => c.name)])),
  };
}
