import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { startServer } from './grpc-app.mjs';
import { percentile, roundMs, printResult } from '../lib/stats.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROTO = join(__dirname, '../proto/execution.proto');
const PORT = 50051;
const SAMPLES = 50;

const packageDef = protoLoader.loadSync(PROTO, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const proto = grpc.loadPackageDefinition(packageDef).execution;

const server = await startServer(PORT);
await new Promise((r) => setTimeout(r, 200));

const client = new proto.WasmExecutionService(`127.0.0.1:${PORT}`, grpc.credentials.createInsecure());
const executeCode = (req) =>
  new Promise((resolve, reject) => {
    client.ExecuteCode(req, (err, res) => (err ? reject(err) : resolve(res)));
  });

const latencies = [];
try {
  for (let i = 0; i < SAMPLES; i++) {
    const t0 = performance.now();
    const res = await executeCode({
      script_source: 'JSON.stringify(1+1)',
      payload_json: '{}',
      timeout_ms: 100,
      memory_limit_mb: 8,
      runtime_version: '1',
    });
    latencies.push(performance.now() - t0);
    if (!res.success || res.result_json !== '2') {
      printResult('POC-3', false, `bad response: ${JSON.stringify(res)}`);
      server.forceShutdown();
      process.exit(1);
    }
  }
} catch (err) {
  printResult('POC-3', false, err instanceof Error ? err.message : String(err));
  server.forceShutdown();
  process.exit(1);
}

latencies.sort((a, b) => a - b);
const p95 = roundMs(percentile(latencies, 95));
const go = p95 < 30;
printResult('POC-3', go, `p95=${p95}ms over ${SAMPLES} samples`);
server.forceShutdown();
process.exit(go ? 0 : 1);
