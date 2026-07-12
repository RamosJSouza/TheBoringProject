import { topologicalSortFormulas } from './topological-sort.util';
import type { FormulaEntry } from '@/database/schema/application-schema.types';

const f = (cell: string, dependencies: string[] = []): FormulaEntry => ({
  cell,
  rawExpression: `=${cell}`,
  dependencies,
});

describe('topologicalSortFormulas', () => {
  it('returns formulas unchanged when there are no dependencies', () => {
    const formulas = [f('Sheet1!A1'), f('Sheet1!B1')];
    expect(topologicalSortFormulas(formulas).map((x) => x.cell)).toEqual(['Sheet1!A1', 'Sheet1!B1']);
  });

  it('places a dependency before its dependent', () => {
    const formulas = [f('Sheet1!B2', ['Sheet1!A1']), f('Sheet1!A1')];
    expect(topologicalSortFormulas(formulas).map((x) => x.cell)).toEqual(['Sheet1!A1', 'Sheet1!B2']);
  });

  it('orders a chain transitively', () => {
    const formulas = [f('C', ['B']), f('B', ['A']), f('A')];
    expect(topologicalSortFormulas(formulas).map((x) => x.cell)).toEqual(['A', 'B', 'C']);
  });

  it('breaks a cycle deterministically without throwing', () => {
    const formulas = [f('A', ['B']), f('B', ['A'])];
    const cells = topologicalSortFormulas(formulas).map((x) => x.cell);
    expect(cells).toHaveLength(2);
    expect(new Set(cells)).toEqual(new Set(['A', 'B']));
  });

  it('ignores dependencies that are not themselves formula cells', () => {
    const formulas = [f('Sheet1!B2', ['Sheet1!A1'])];
    expect(topologicalSortFormulas(formulas).map((x) => x.cell)).toEqual(['Sheet1!B2']);
  });
});
