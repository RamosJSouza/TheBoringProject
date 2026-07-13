declare module 'fast-formula-parser' {
  export interface CellRef {
    row: number;
    col: number;
    sheet?: string;
  }

  export interface RangeRef {
    from: { row: number; col: number };
    to: { row: number; col: number };
    sheet?: string;
  }

  export type DependencyRef = CellRef | RangeRef;

  export interface VariableRef {
    from?: { row: number; col: number };
    to?: { row: number; col: number };
    row?: number;
    col?: number;
    sheet?: string;
  }

  export interface DepParserOptions {
    onVariable?: (variable: string) => VariableRef | null;
  }

  export interface ParserPosition {
    row: number;
    col: number;
    sheet: string;
  }

  export class DepParser {
    constructor(options?: DepParserOptions);
    parse(formula: string, position: ParserPosition): DependencyRef[];
  }
}
