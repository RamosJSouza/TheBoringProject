import { DependencyGraphService } from './dependency-graph.service';

describe('DependencyGraphService', () => {
  let service: DependencyGraphService;

  beforeEach(() => {
    service = new DependencyGraphService();
  });

  it('extracts and expands cell dependencies from a range formula', async () => {
    const entries = await service.buildFormulaEntries([{ cell: 'Sheet1!B2', rawExpression: 'SUM(A1:B2)' }], {});
    expect(entries).toHaveLength(1);
    expect(entries[0].cell).toBe('Sheet1!B2');
    expect(entries[0].rawExpression).toBe('SUM(A1:B2)');
    expect(entries[0].dependencies).toEqual(['Sheet1!A1', 'Sheet1!B1', 'Sheet1!A2', 'Sheet1!B2']);
  });

  it('extracts single cell dependencies', async () => {
    const entries = await service.buildFormulaEntries([{ cell: 'Sheet1!C3', rawExpression: 'A1 + B2' }], {});
    expect(entries[0].dependencies).toContain('Sheet1!A1');
    expect(entries[0].dependencies).toContain('Sheet1!B2');
  });

  it('resolves named ranges via onVariable', async () => {
    const entries = await service.buildFormulaEntries([{ cell: 'Sheet1!D4', rawExpression: 'SUM(SALES)' }], { SALES: 'Sheet1!A1:A3' });
    expect(entries[0].dependencies).toEqual(['Sheet1!A1', 'Sheet1!A2', 'Sheet1!A3']);
  });

  it('returns empty dependencies for an unparseable formula without throwing', async () => {
    const entries = await service.buildFormulaEntries([{ cell: 'Sheet1!E5', rawExpression: '(((broken' }], {});
    expect(entries).toHaveLength(1);
    expect(entries[0].dependencies).toEqual([]);
  });

  it('handles an invalid cell address gracefully', async () => {
    const entries = await service.buildFormulaEntries([{ cell: 'not-a-cell', rawExpression: 'A1' }], {});
    expect(entries).toHaveLength(1);
    expect(entries[0].dependencies).toEqual([]);
  });

  it('keeps compact notation for ranges above the compact threshold', async () => {
    const entries = await service.buildFormulaEntries([{ cell: 'Sheet1!B2', rawExpression: 'SUM(A1:A300)' }], {});
    expect(entries[0].dependencies).toEqual(['Sheet1!A1:Sheet1!A300']);
  });
});
