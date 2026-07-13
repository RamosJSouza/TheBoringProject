const A1_CELL = /^([A-Za-z]+)(\d+)$/;

export function columnIndexToLetter(col: number): string {
  let letters = '';
  let c = col;
  while (c >= 0) {
    letters = String.fromCharCode(65 + (c % 26)) + letters;
    c = Math.floor(c / 26) - 1;
  }
  return letters;
}

export function letterToColumnIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i++) {
    index = index * 26 + (letters.charCodeAt(i) - 64);
  }
  return index - 1;
}

interface CellRef {
  row: number;
  col: number;
  sheet?: string;
}

interface RangeRef {
  from: { row: number; col: number };
  to: { row: number; col: number };
  sheet?: string;
}

export type ParsedDependency = CellRef | RangeRef;

export function isRangeRef(ref: ParsedDependency): ref is RangeRef {
  return 'from' in ref && 'to' in ref;
}

interface RangeBounds {
  minRow: number;
  maxRow: number;
  minCol: number;
  maxCol: number;
  cellCount: number;
}

export function rangeBounds(ref: RangeRef): RangeBounds {
  const minRow = Math.min(ref.from.row, ref.to.row);
  const maxRow = Math.max(ref.from.row, ref.to.row);
  const minCol = Math.min(ref.from.col, ref.to.col);
  const maxCol = Math.max(ref.from.col, ref.to.col);
  return { minRow, maxRow, minCol, maxCol, cellCount: (maxRow - minRow + 1) * (maxCol - minCol + 1) };
}

export function toA1(row: number, col: number, sheet?: string): string {
  const address = `${columnIndexToLetter(col - 1)}${row}`;
  return sheet ? `${sheet}!${address}` : address;
}

export function normalizeExcelRef(ref: string): string {
  const trimmed = ref.trim();
  const bang = trimmed.indexOf('!');
  if (bang === -1) {
    return trimmed.replace(/\$/g, '');
  }
  let sheet = trimmed.slice(0, bang);
  const body = trimmed.slice(bang + 1).replace(/\$/g, '');
  if (sheet.startsWith("'") && sheet.endsWith("'")) {
    sheet = sheet.slice(1, -1).replace(/''/g, "'");
  }
  return `${sheet}!${body}`;
}

export function parseA1Ref(text: string): ParsedDependency {
  const normalized = normalizeExcelRef(text);
  const bang = normalized.indexOf('!');
  const sheet = bang === -1 ? undefined : normalized.slice(0, bang) || undefined;
  const body = bang === -1 ? normalized : normalized.slice(bang + 1);

  if (body.includes(':')) {
    const [from, to] = body.split(':');
    const f = A1_CELL.exec(from);
    const t = A1_CELL.exec(to);
    if (!f || !t) throw new Error(`Invalid A1 range: ${text}`);
    return {
      from: { row: parseInt(f[2], 10), col: letterToColumnIndex(f[1].toUpperCase()) + 1 },
      to: { row: parseInt(t[2], 10), col: letterToColumnIndex(t[1].toUpperCase()) + 1 },
      sheet,
    };
  }

  const m = A1_CELL.exec(body);
  if (!m) throw new Error(`Invalid A1 cell: ${text}`);
  return { row: parseInt(m[2], 10), col: letterToColumnIndex(m[1].toUpperCase()) + 1, sheet };
}

export function expandDependency(ref: ParsedDependency): string[] {
  const sheet = ref.sheet;
  if (isRangeRef(ref)) {
    const { minRow, maxRow, minCol, maxCol } = rangeBounds(ref);
    const addresses: string[] = [];
    for (let row = minRow; row <= maxRow; row++) {
      for (let col = minCol; col <= maxCol; col++) {
        addresses.push(toA1(row, col, sheet));
      }
    }
    return addresses;
  }
  return [toA1(ref.row, ref.col, sheet)];
}
