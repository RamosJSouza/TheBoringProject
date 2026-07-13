import * as grpc from '@grpc/grpc-js';
import * as protoLoader from '@grpc/proto-loader';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { runInSandbox } from '../lib/sandbox.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const PROTO = join(__dirname, '../proto/execution.proto');

const packageDef = protoLoader.loadSync(PROTO, {
  keepCase: true,
  longs: String,
  enums: String,
  defaults: true,
  oneofs: true,
});
const proto = grpc.loadPackageDefinition(packageDef).execution;

async function executeCode(call, callback) {
  const req = call.request;
  try {
    const out = await runInSandbox({
      scriptSource: req.script_source,
      payloadJson: req.payload_json || '{}',
      timeoutMs: req.timeout_ms || 100,
      memoryLimitMb: req.memory_limit_mb || 8,
    });
    callback(null, {
      success: out.success,
      result_json: out.success ? out.resultJson : '',
      error_message: out.success ? '' : out.errorMessage,
      execution_time_ms: String(out.executionTimeMs),
      error_code: out.success ? '' : out.errorCode,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    callback(null, {
      success: false,
      result_json: '',
      error_message: message,
      execution_time_ms: '0',
      error_code: 'INTERNAL',
    });
  }
}

export function startServer(port = 50051) {
  const server = new grpc.Server();
  server.addService(proto.WasmExecutionService.service, { ExecuteCode: executeCode });
  return new Promise((resolve, reject) => {
    server.bindAsync(`127.0.0.1:${port}`, grpc.ServerCredentials.createInsecure(), (err, bound) => {
      if (err) return reject(err);
      console.log(`POC-3 gRPC server on :${bound}`);
      resolve(server);
    });
  });
}
