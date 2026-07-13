import { Injectable, Logger } from '@nestjs/common';
import * as ExcelJS from 'exceljs';
import type { Readable } from 'stream';
import type { ApplicationSchema, InferredColumn, InferredTable, SampleCellValue } from '@/database/schema/application-schema.types';
import { inferColumnType, sanitizeTableName } from '../utils/type-inference.util';
import { columnIndexToLetter, normalizeExcelRef } from '../utils/cell-address.util';
import { PARSER_MAX_FORMULAS, PARSER_SAMPLE_ROW_LIMIT } from '../parser.constants';

export interface RawFormula {
  cell: string;
  rawExpression: string;
}

interface ExtractionResult {
  metadata: ApplicationSchema['metadata'];
  dataModel: ApplicationSchema['dataModel'];
  rawFormulas: RawFormula[];
}

type ExcelCell = { formula?: string; result?: unknown; error?: string } | SampleCellValue;

function isFormulaValue(value: unknown): value is { formula: string; result?: unknown } {
  return typeof value === 'object' && value !== null && 'formula' in value && typeof value.formula === 'string';
}

function isErrorValue(value: unknown): value is { error: string } {
  return typeof value === 'object' && value !== null && 'error' in value && typeof value.error === 'string';
}

function toSampleValue(value: unknown): SampleCellValue {
  if (value === null || value === undefined) return null;
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'string') return value;
  return null;
}

@Injectable()
export class ExcelExtractorService {
  private readonly logger = new Logger(ExcelExtractorService.name);

  async extract(
    stream: Readable,
    originalFilename: string,
    onSheetComplete?: (sheetIndex: number) => void | Promise<void>,
  ): Promise<ExtractionResult> {
    const sheetNames: string[] = [];
    const inferredTables: InferredTable[] = [];
    const rawFormulas: RawFormula[] = [];
    let formulaCapWarned = false;
    let truncated = false;

    const workbookReader = new ExcelJS.stream.xlsx.WorkbookReader(stream, {
      worksheets: 'emit',
      sharedStrings: 'cache',
      styles: 'ignore',
      hyperlinks: 'ignore',
    });

    for await (const worksheetReader of workbookReader) {
      const sheetName = (worksheetReader as { name?: string }).name ?? `Sheet${sheetNames.length + 1}`;
      sheetNames.push(sheetName);

      const headers: string[] = [];
      const columnSamples: SampleCellValue[][] = [];
      const sampleRows: Record<string, SampleCellValue>[] = [];
      let headerRowSeen = false;

      try {
        for await (const row of worksheetReader) {
          const cells = row.values as ExcelCell[];

          if (!headerRowSeen) {
            for (let i = 1; i < cells.length; i++) {
              const value = cells[i];
              if (isErrorValue(value) || isFormulaValue(value)) {
                headers.push(`column_${i}`);
                continue;
              }
              const headerValue = toSampleValue(value);
              headers.push(headerValue != null ? String(headerValue) : `column_${i}`);
            }
            headerRowSeen = true;
            columnSamples.push(...headers.map((): SampleCellValue[] => []));
            continue;
          }

          const formulasFull = rawFormulas.length >= PARSER_MAX_FORMULAS;
          const samplesFull = sampleRows.length >= PARSER_SAMPLE_ROW_LIMIT;
          if (formulasFull && samplesFull) {
            truncated = true;
            break;
          }

          if (formulasFull) {
            truncated = true;
          } else {
            for (let i = 1; i < cells.length; i++) {
              const value = cells[i];
              if (!isFormulaValue(value)) continue;
              if (rawFormulas.length >= PARSER_MAX_FORMULAS) {
                if (!formulaCapWarned) {
                  this.logger.warn(`Formula cap reached (${PARSER_MAX_FORMULAS}); skipping additional formulas`);
                  formulaCapWarned = true;
                }
                truncated = true;
                break;
              }
              rawFormulas.push({
                cell: `${sheetName}!${columnIndexToLetter(i - 1)}${row.number}`,
                rawExpression: value.formula,
              });
            }
          }

          if (samplesFull) continue;

          const sampleRecord: Record<string, SampleCellValue> = {};
          let filled = 0;
          for (let i = 1; i < cells.length && i <= headers.length; i++) {
            const value = cells[i];
            if (isErrorValue(value) || isFormulaValue(value)) continue;
            const sample = toSampleValue(value);
            columnSamples[i - 1].push(sample);
            sampleRecord[headers[i - 1]] = sample;
            filled++;
          }
          if (filled > 0) sampleRows.push(sampleRecord);
        }
      } catch (err) {
        truncated = true;
        const message = err instanceof Error ? err.message : String(err);
        this.logger.warn(`Failed to fully read sheet "${sheetName}": ${message}`);
      }

      const columns: InferredColumn[] = headers.map((name, i) => ({
        name,
        type: inferColumnType(columnSamples[i] ?? []),
      }));

      inferredTables.push({
        tableName: sanitizeTableName(sheetName),
        columns,
        sampleData: sampleRows,
      });

      await onSheetComplete?.(sheetNames.length);
    }

    return {
      metadata: {
        originalFilename,
        sheetNames,
        namedRanges: this.extractNamedRanges(workbookReader),
        truncated,
      },
      dataModel: { inferredTables },
      rawFormulas,
    };
  }

  private extractNamedRanges(workbookReader: ExcelJS.stream.xlsx.WorkbookReader): Record<string, string> {
    const definedNames = (workbookReader as { model?: { definedNames?: Array<{ name?: string; ranges?: string[] }> } }).model?.definedNames ?? [];
    const namedRanges: Record<string, string> = {};

    for (const entry of definedNames) {
      const name = entry.name?.trim();
      if (!name || name.startsWith('_xlnm.')) continue;
      const range = entry.ranges?.[0];
      if (!range) continue;
      namedRanges[name] = normalizeExcelRef(range);
    }

    return namedRanges;
  }
}
