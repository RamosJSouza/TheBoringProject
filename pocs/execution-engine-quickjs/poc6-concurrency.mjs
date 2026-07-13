import { runInSandbox } from './lib/sandbox.mjs';
import { percentile, roundMs, rssMb, printResult } from './lib/stats.mjs';

const K = 12;
const N = 50;
let active = 0;
const waiters = [];

async function semRun(fn) {
  if (active >= K) await new Promise((r) => waiters.push(r));
  active++;
  try {
    return await fn();
  } finally {
    active--;
    waiters.shift()?.();
  }
}

const rssStart = rssMb();
const latencies = [];
const tasks = Array.from({ length: N }, () =>
  semRun(async () => {
    const t0 = performance.now();
    const out = await runInSandbox({ scriptSource: 'JSON.stringify(6*7)', payloadJson: '{}' });
    latencies.push(performance.now() - t0);
    return out;
  }),
);

const results = await Promise.all(tasks);
const allOk = results.every((r) => r.success && r.resultJson === '42');
latencies.sort((a, b) => a - b);
const p95 = roundMs(percentile(latencies, 95));
const rssEnd = rssMb();
const go = allOk && p95 < 150 && rssEnd - rssStart < 80;
printResult('POC-6', go, `p95=${p95}ms RSS ${rssStart}→${rssEnd}MB allOk=${allOk}`);
process.exit(go ? 0 : 1);
