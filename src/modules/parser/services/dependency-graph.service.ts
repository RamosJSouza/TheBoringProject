import { Injectable, Logger } from '@nestjs/common';
import { DepParser } from 'fast-formula-parser';
import type { FormulaEntry } from '@/database/schema/application-schema.types';
import type { RawFormula } from './excel-extractor.service';
import { expandDependency, isRangeRef, parseA1Ref, rangeBounds, toA1, type ParsedDependency } from '../utils/cell-address.util';
import { PARSER_COMPACT_RANGE_THRESHOLD } from '../parser.constants';

const YIELD_INTERVAL = 500;

@Injectable()
export class DependencyGraphService {
  private readonly logger = new Logger(DependencyGraphService.name);

  async buildFormulaEntries(rawFormulas: RawFormula[], namedRanges: Record<string, string>): Promise<FormulaEntry[]> {
    const namedRangeRefs = new Map<string, ParsedDependency>();
    let skippedNamedRanges = 0;
    for (const [name, range] of Object.entries(namedRanges)) {
      try {
        namedRangeRefs.set(name, parseA1Ref(range));
      } catch {
        skippedNamedRanges += 1;
      }
    }
    if (skippedNamedRanges > 0) {
      this.logger.warn(`Skipped ${skippedNamedRanges} invalid named range(s)`);
    }

    const depParser = new DepParser({
      onVariable: (name: string) => namedRangeRefs.get(name) ?? null,
    });

    const entries: FormulaEntry[] = [];
    let parseFailures = 0;
    let compactedRanges = 0;

    for (let i = 0; i < rawFormulas.length; i++) {
      const raw = rawFormulas[i];
      try {
        const ref = parseA1Ref(raw.cell);
        if (isRangeRef(ref)) throw new Error(`Formula cell must be a single cell: ${raw.cell}`);
        const deps = depParser.parse(raw.rawExpression, {
          row: ref.row,
          col: ref.col,
          sheet: ref.sheet || 'Sheet1',
        });
        const { dependencies, compacted } = this.resolveDependencies(deps);
        compactedRanges += compacted;
        entries.push({ cell: raw.cell, rawExpression: raw.rawExpression, dependencies });
      } catch {
        parseFailures += 1;
        entries.push({ cell: raw.cell, rawExpression: raw.rawExpression, dependencies: [] });
      }
      if ((i + 1) % YIELD_INTERVAL === 0) {
        await new Promise<void>((resolve) => setImmediate(resolve));
      }
    }

    if (parseFailures > 0) {
      this.logger.warn(`Failed to parse dependencies for ${parseFailures} formula(s)`);
    }
    if (compactedRanges > 0) {
      this.logger.warn(`Kept compact notation for ${compactedRanges} oversized range(s)`);
    }

    return entries;
  }

  private resolveDependencies(deps: ParsedDependency[]): { dependencies: string[]; compacted: number } {
    const result: string[] = [];
    let compacted = 0;
    for (const dep of deps) {
      if (isRangeRef(dep)) {
        const { cellCount, minRow, maxRow, minCol, maxCol } = rangeBounds(dep);
        if (cellCount > PARSER_COMPACT_RANGE_THRESHOLD) {
          compacted += 1;
          result.push(`${toA1(minRow, minCol, dep.sheet)}:${toA1(maxRow, maxCol, dep.sheet)}`);
          continue;
        }
      }
      result.push(...expandDependency(dep));
    }
    return { dependencies: result, compacted };
  }
}
