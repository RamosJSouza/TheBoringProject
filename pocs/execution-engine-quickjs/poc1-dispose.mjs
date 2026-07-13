import { runInSandbox } from './lib/sandbox.mjs';
import { rssMb, printResult } from './lib/stats.mjs';

const DEBUG_ITERS = 200;
const RSS_ITERS = 1000;

console.log(`POC-1a: DEBUG_SYNC leak check (${DEBUG_ITERS} cycles)...`);
for (let i = 0; i < DEBUG_ITERS; i++) {
  const out = await runInSandbox({
    scriptSource: 'JSON.stringify(1+1)',
    payloadJson: '{}',
    debug: true,
  });
  if (!out.success) {
    printResult('POC-1', false, `DEBUG leak/run failed at i=${i}: ${out.errorMessage}`);
    process.exit(1);
  }
}
console.log('POC-1a: no handle leaks detected');

console.log(`POC-1b: release RSS stability (${RSS_ITERS} cycles)...`);
const rssStart = rssMb();
for (let i = 0; i < RSS_ITERS; i++) {
  const out = await runInSandbox({
    scriptSource: 'JSON.stringify(1+1)',
    payloadJson: '{}',
    debug: false,
  });
  if (!out.success) {
    printResult('POC-1', false, `release run failed at i=${i}: ${out.errorMessage}`);
    process.exit(1);
  }
}
if (global.gc) global.gc();
await new Promise((r) => setTimeout(r, 100));
if (global.gc) global.gc();

const rssEnd = rssMb();
const deltaPct = ((rssEnd - rssStart) / Math.max(rssStart, 1)) * 100;
const rssOk = deltaPct < 50;
const go = rssOk;
printResult(
  'POC-1',
  go,
  `DEBUG ${DEBUG_ITERS} ok; release RSS ${rssStart}→${rssEnd} MB (Δ${deltaPct.toFixed(1)}%)`,
);
process.exit(go ? 0 : 1);
