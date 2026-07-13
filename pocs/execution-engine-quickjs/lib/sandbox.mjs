import {
  getQuickJS,
  shouldInterruptAfterDeadline,
  newQuickJSWASMModule,
  TestQuickJSWASMModule,
  DEBUG_SYNC,
} from 'quickjs-emscripten';

const MAX_SCRIPT_BYTES = 256 * 1024;
const MAX_PAYLOAD_BYTES = 256 * 1024;

let releaseModulePromise = null;
let debugModulePromise = null;

function getWasmModule({ debug = false } = {}) {
  if (debug) {
    if (!debugModulePromise) {
      debugModulePromise = newQuickJSWASMModule(DEBUG_SYNC).then((m) => new TestQuickJSWASMModule(m));
    }
    return debugModulePromise;
  }
  if (!releaseModulePromise) {
    releaseModulePromise = getQuickJS();
  }
  return releaseModulePromise;
}

export async function runInSandbox({
  scriptSource,
  payloadJson = '{}',
  timeoutMs = 100,
  memoryLimitMb = 8,
  debug = false,
}) {
  const started = performance.now();
  if (Buffer.byteLength(scriptSource, 'utf8') > MAX_SCRIPT_BYTES) {
    return fail('INVALID_REQUEST', 'script_source exceeds 256 KiB', started);
  }
  if (Buffer.byteLength(payloadJson, 'utf8') > MAX_PAYLOAD_BYTES) {
    return fail('INVALID_REQUEST', 'payload_json exceeds 256 KiB', started);
  }

  let inputs;
  try {
    inputs = JSON.parse(payloadJson);
  } catch {
    return fail('INVALID_REQUEST', 'payload_json is not valid JSON', started);
  }

  const QuickJS = await getWasmModule({ debug });
  const context = QuickJS.newContext();
  context.runtime.setMemoryLimit(memoryLimitMb * 1024 * 1024);

  try {
    const injectResult = context.evalCode(`var INPUTS = ${JSON.stringify(inputs)};`);
    if (injectResult.error) {
      return mapEvalError(context, injectResult.error, started);
    }
    disposeHandle(injectResult.value);

    context.runtime.setInterruptHandler(shouldInterruptAfterDeadline(Date.now() + timeoutMs));

    const evalResult = context.evalCode(scriptSource);
    if (evalResult.error) {
      return mapEvalError(context, evalResult.error, started);
    }

    const dumped = context.dump(evalResult.value);
    disposeHandle(evalResult.value);
    const resultJson = typeof dumped === 'string' ? dumped : JSON.stringify(dumped);
    return { success: true, resultJson, executionTimeMs: elapsed(started) };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return fail('INTERNAL', message, started);
  } finally {
    try {
      if (context.alive) context.dispose();
    } catch {}
    if (debug && typeof QuickJS.assertNoMemoryAllocated === 'function') {
      QuickJS.assertNoMemoryAllocated();
    }
  }
}

function mapEvalError(context, errorHandle, started) {
  const dumped = context.dump(errorHandle);
  disposeHandle(errorHandle);
  const message =
    dumped && typeof dumped === 'object'
      ? String(dumped.message ?? dumped.name ?? JSON.stringify(dumped))
      : String(dumped);
  const name = dumped && typeof dumped === 'object' ? String(dumped.name ?? '') : '';
  return fail(classifyError(name, message), message || name || 'script error', started);
}

function classifyError(name, message) {
  const lower = `${name} ${message}`.toLowerCase();
  if (lower.includes('interrupted') || lower.includes('timeout')) return 'TIMEOUT';
  if (lower.includes('memory') || lower.includes('allocation') || lower.includes('out of memory')) {
    return 'MEMORY';
  }
  return 'SCRIPT_ERROR';
}

function disposeHandle(handle) {
  try {
    handle?.dispose();
  } catch {}
}

function fail(errorCode, errorMessage, started) {
  return { success: false, errorCode, errorMessage, executionTimeMs: elapsed(started) };
}

function elapsed(started) {
  return Math.round(performance.now() - started);
}
