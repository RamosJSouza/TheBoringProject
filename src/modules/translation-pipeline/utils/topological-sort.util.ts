import type { FormulaEntry } from '@/database/schema/application-schema.types';

export function topologicalSortFormulas(formulas: FormulaEntry[]): FormulaEntry[] {
  const nodes = new Map<string, FormulaEntry>();
  for (const formula of formulas) nodes.set(formula.cell, formula);

  const adjacency = new Map<string, Set<string>>();
  for (const formula of formulas) {
    const deps = new Set<string>();
    for (const dep of formula.dependencies) {
      if (nodes.has(dep)) deps.add(dep);
    }
    adjacency.set(formula.cell, deps);
  }

  const sorted: FormulaEntry[] = [];
  const visiting = new Set<string>();
  const visited = new Set<string>();

  const visit = (cell: string): void => {
    if (visited.has(cell)) return;
    if (visiting.has(cell)) return;
    visiting.add(cell);
    for (const dep of adjacency.get(cell) ?? []) visit(dep);
    visiting.delete(cell);
    visited.add(cell);
    sorted.push(nodes.get(cell)!);
  };

  for (const cell of nodes.keys()) visit(cell);
  return sorted;
}
