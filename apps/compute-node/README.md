# Compute Node (QuickJS / WASM)

Microserviço Nest **apenas gRPC** — sem DB, Redis, S3 ou internet.

## Run

```bash
npm install
npm run build
npm start
# gRPC on :50051
```

## Env

| Variable | Default |
|----------|---------|
| `COMPUTE_NODE_GRPC_PORT` | `50051` |
| `EXECUTION_TIMEOUT_MS` | `100` |
| `EXECUTION_MEMORY_MB` | `8` |
| `COMPUTE_MAX_CONCURRENT` | `12` |

## Sandbox lifecycle

1. `OnModuleInit` → `getQuickJS()` once
2. Per request: `newContext()` → `runtime.setMemoryLimit` → inject `INPUTS` → arm interrupt → `evalCode` → `dump` → `dispose` in `finally`

## Tests

```bash
npm test   # uses --experimental-vm-modules for quickjs-emscripten
```

Node >= 20 (no native bindings).
