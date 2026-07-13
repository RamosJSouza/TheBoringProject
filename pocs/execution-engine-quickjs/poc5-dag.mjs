import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { stripTypes, stripExportKeyword } from './lib/wrap.mjs';
import { runInSandbox } from './lib/sandbox.mjs';
import { printResult } from './lib/stats.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ts = readFileSync(join(__dirname, 'fixtures/calc-dag.ts'), 'utf8');
const body = stripExportKeyword(stripTypes(ts));
const script = `${body}
const __a = calc_A1(INPUTS);
const __b = calc_B1({ a: __a });
JSON.stringify(__b);`;

const out = await runInSandbox({
  scriptSource: script,
  payloadJson: JSON.stringify({ x: 5 }),
});
const go = out.success && JSON.parse(out.resultJson) === 20;
printResult('POC-5', go, `result=${out.resultJson}`);
process.exit(go ? 0 : 1);
