import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { wrapForQuickJS } from './lib/wrap.mjs';
import { runInSandbox } from './lib/sandbox.mjs';
import { printResult } from './lib/stats.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const tsSource = readFileSync(join(__dirname, 'fixtures/calc-max.ts'), 'utf8');

const wrapped = wrapForQuickJS(tsSource, 'calc_A1');
const payload = JSON.stringify({ values: [1, 9, 3, -2] });

const out = await runInSandbox({ scriptSource: wrapped, payloadJson: payload });
if (!out.success) {
  printResult('POC-4', false, out.errorMessage);
  process.exit(1);
}
const result = JSON.parse(out.resultJson);
const valuesOk = result === 9;

const probe = await runInSandbox({
  scriptSource: 'JSON.stringify(typeof process)',
  payloadJson: '{}',
});
const noProcess = probe.success && JSON.parse(probe.resultJson) === 'undefined';

const go = valuesOk && noProcess;
printResult('POC-4', go, `result=${result} noProcess=${noProcess}`);
process.exit(go ? 0 : 1);
