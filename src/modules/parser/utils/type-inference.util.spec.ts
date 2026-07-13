import { inferColumnType, sanitizeTableName } from './type-inference.util';

describe('type-inference.util', () => {
  describe('inferColumnType', () => {
    it('returns string for empty columns', () => {
      expect(inferColumnType([])).toBe('string');
      expect(inferColumnType([null, null])).toBe('string');
    });

    it('infers number when majority are numbers', () => {
      expect(inferColumnType([1, 2, 3, null])).toBe('number');
      expect(inferColumnType([1, 2, '3', null])).toBe('number');
    });

    it('infers boolean when majority are booleans', () => {
      expect(inferColumnType([true, false, true, null])).toBe('boolean');
    });

    it('infers date when majority are ISO date strings', () => {
      expect(inferColumnType(['2026-07-11', '2026-07-12', '2026-07-13'])).toBe('date');
      expect(inferColumnType(['2026-07-11T10:30:00Z', '2026-07-12T10:30:00Z'])).toBe('date');
    });

    it('infers string for mixed text', () => {
      expect(inferColumnType(['hello', 'world', 'foo'])).toBe('string');
    });

    it('does not treat arbitrary text as date', () => {
      expect(inferColumnType(['hello', '12345', 'world'])).toBe('string');
    });
  });

  describe('sanitizeTableName', () => {
    it('sanitizes sheet names into valid table names', () => {
      expect(sanitizeTableName('My Sheet 1')).toBe('My_Sheet_1');
      expect(sanitizeTableName('Sheet #2!')).toBe('Sheet_2');
      expect(sanitizeTableName('   ')).toBe('sheet');
    });
  });
});
