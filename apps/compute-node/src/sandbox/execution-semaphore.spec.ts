import { ExecutionSemaphore } from './execution-semaphore';

describe('ExecutionSemaphore', () => {
  it('limits concurrency to K', async () => {
    const sem = new ExecutionSemaphore(2);
    let active = 0;
    let maxActive = 0;
    const track = async () => {
      active++;
      maxActive = Math.max(maxActive, active);
      await new Promise((r) => setTimeout(r, 20));
      active--;
    };
    await Promise.all(Array.from({ length: 6 }, () => sem.run(track)));
    expect(maxActive).toBe(2);
  });
});
