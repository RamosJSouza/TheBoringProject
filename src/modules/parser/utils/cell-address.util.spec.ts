import { columnIndexToLetter, letterToColumnIndex, toA1, expandDependency, normalizeExcelRef, parseA1Ref } from './cell-address.util';

describe('cell-address.util', () => {
  describe('columnIndexToLetter', () => {
    it('converts 0-based indices to A1 letters', () => {
      expect(columnIndexToLetter(0)).toBe('A');
      expect(columnIndexToLetter(25)).toBe('Z');
      expect(columnIndexToLetter(26)).toBe('AA');
      expect(columnIndexToLetter(27)).toBe('AB');
      expect(columnIndexToLetter(701)).toBe('ZZ');
    });
  });

  describe('letterToColumnIndex', () => {
    it('converts A1 letters to 0-based indices', () => {
      expect(letterToColumnIndex('A')).toBe(0);
      expect(letterToColumnIndex('Z')).toBe(25);
      expect(letterToColumnIndex('AA')).toBe(26);
      expect(letterToColumnIndex('ZZ')).toBe(701);
    });
  });

  describe('toA1', () => {
    it('builds A1 addresses from 1-based row/col', () => {
      expect(toA1(1, 1)).toBe('A1');
      expect(toA1(2, 3)).toBe('C2');
      expect(toA1(5, 27, 'Sheet1')).toBe('Sheet1!AA5');
    });
  });

  describe('normalizeExcelRef', () => {
    it('strips $ absolute markers', () => {
      expect(normalizeExcelRef('$A$1:$B$2')).toBe('A1:B2');
      expect(normalizeExcelRef('Sheet1!$A$1:$A$3')).toBe('Sheet1!A1:A3');
    });

    it('unwraps quoted sheet names', () => {
      expect(normalizeExcelRef("'My Sheet'!$A$1")).toBe('My Sheet!A1');
      expect(normalizeExcelRef("'O''Brien'!B2")).toBe("O'Brien!B2");
    });

    it('is applied by parseA1Ref before parsing', () => {
      expect(parseA1Ref('Sheet1!$B$2')).toEqual({ row: 2, col: 2, sheet: 'Sheet1' });
    });
  });

  describe('expandDependency', () => {
    it('expands a single cell ref', () => {
      expect(expandDependency({ row: 1, col: 1, sheet: 'Sheet1' })).toEqual(['Sheet1!A1']);
    });

    it('expands a range ref into all cells', () => {
      expect(
        expandDependency({
          from: { row: 1, col: 1 },
          to: { row: 2, col: 2 },
          sheet: 'Sheet1',
        }),
      ).toEqual(['Sheet1!A1', 'Sheet1!B1', 'Sheet1!A2', 'Sheet1!B2']);
    });

    it('expands a range without sheet', () => {
      expect(expandDependency({ from: { row: 1, col: 1 }, to: { row: 1, col: 3 } })).toEqual(['A1', 'B1', 'C1']);
    });
  });
});
