import { runInSandbox } from './lib/sandbox.mjs';
import { printResult } from './lib/stats.mjs';

const timeoutOut = await runInSandbox({
  scriptSource: 'while (true) {}',
  payloadJson: '{}',
  timeoutMs: 100,
  memoryLimitMb: 8,
});
const timeoutOk = !timeoutOut.success && timeoutOut.errorCode === 'TIMEOUT';

const memoryOut = await runInSandbox({
  scriptSource: `const a=[]; const c=1024*512; while(true){ a.push(new Uint8Array(c)); }`,
  payloadJson: '{}',
  timeoutMs: 5000,
  memoryLimitMb: 8,
});
const memoryOk = !memoryOut.success && ['MEMORY', 'TIMEOUT'].includes(memoryOut.errorCode);

const syntaxOut = await runInSandbox({
  scriptSource: 'const x =',
  payloadJson: '{}',
});
const syntaxOk = !syntaxOut.success && syntaxOut.errorCode === 'SCRIPT_ERROR';

const go = timeoutOk && memoryOk && syntaxOk;
printResult(
  'POC-2',
  go,
  `timeout=${timeoutOut.errorCode} memory=${memoryOut.errorCode} syntax=${syntaxOut.errorCode}`,
);
process.exit(go ? 0 : 1);
