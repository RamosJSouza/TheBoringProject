import { spawnSync } from 'child_process';

const steps = [
  ['POC-1', 'poc1-dispose.mjs', ['--expose-gc']],
  ['POC-2', 'poc2-timeout-oom.mjs', []],
  ['POC-3', 'poc3-grpc/run.mjs', []],
  ['POC-4', 'poc4-artifact.mjs', []],
  ['POC-5', 'poc5-dag.mjs', []],
  ['POC-6', 'poc6-concurrency.mjs', []],
];

for (const [name, script, extraArgs] of steps) {
  console.log(`\n=== ${name} ===`);
  const r = spawnSync(process.execPath, [...extraArgs, script], { stdio: 'inherit' });
  if (r.status !== 0 && ['POC-1', 'POC-2', 'POC-3', 'POC-4'].includes(name)) {
    console.error(`BLOCKING ${name} failed`);
    process.exit(1);
  }
}
console.log('\nAll POCs finished.');
