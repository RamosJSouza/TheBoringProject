# POCs — Execution Engine QuickJS (Fase 4)

Provas de conceito Go/No-Go para o Compute Plane com `quickjs-emscripten` (WebAssembly).

## Prerequisites

- Node.js >= 20 (testado em 20.19.3)
- Sem `node-gyp` / bindings nativos

## Setup

```bash
cd pocs/execution-engine-quickjs
npm install
```

## Run

```bash
npm run poc1   # dispose / leak (DEBUG_SYNC)
npm run poc2   # timeout + OOM + syntax
npm run poc3   # gRPC WasmExecutionService roundtrip
npm run poc4   # artefato calc_* real
npm run poc5   # DAG Modo B (opcional v1)
npm run poc6   # concorrência K=12
npm run all    # sequencial; aborta se POC-1..4 falhar
```

## Go/No-Go

Ver `RESULTS.md` após `npm run all`.
