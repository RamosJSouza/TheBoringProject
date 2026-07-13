# Execution Module (Control Plane)

Cliente gRPC da API Core para o Compute Plane QuickJS (`WasmExecutionService`).

## Endpoint

`POST /workspace-apps/:id/execute`

```json
{ "ruleId": "Sheet1!A1", "inputs": { "values": [1, 9, 3] } }
```

Guards: JWT + Tenant. Throttle: 30 req/min.

## Contrato `runtime_version=1` (Modo A)

1. Control Plane carrega `generatedFunctions` sob tenant.
2. Strip TS + remove `export` (`CodePrepService`).
3. Wrap:

```js
const calc_X = (ctx) => /* ... */;
const __result = calc_X(INPUTS);
JSON.stringify(__result === undefined ? null : __result);
```

4. Compute injeta `var INPUTS = {...};` e avalia o script.

## Env

- `COMPUTE_NODE_URL` (default `127.0.0.1:50051`)
- `EXECUTION_TIMEOUT_MS` (default `100`, max `1000`)
- `EXECUTION_MEMORY_MB` (default `8`, max `64`)

## E2E

```bash
# terminal 1
cd apps/compute-node && npm start

# terminal 2
EXECUTION_E2E=1 npx jest src/modules/execution/execution.e2e.spec.ts
```
