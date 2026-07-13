const COMPUTE_E2E = process.env.EXECUTION_E2E === '1';

(COMPUTE_E2E ? describe : describe.skip)('Execution E2E (requires compute-node)', () => {
  it('placeholder — start apps/compute-node then set EXECUTION_E2E=1', () => {
    expect(COMPUTE_E2E).toBe(true);
  });
});
