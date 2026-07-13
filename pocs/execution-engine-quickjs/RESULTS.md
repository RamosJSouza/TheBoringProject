# POCs QuickJS — Results (2026-07-12)

**Node:** v24.0.0 (Program Files) + also verified Wasm load on v20 path  
**Package:** `quickjs-emscripten@0.32.x` (resolved from `^0.31.0`)  
**Host:** Windows 10

## Summary

| POC | Status | Detail |
|-----|--------|--------|
| POC-1 dispose / leak | **GO** | DEBUG_SYNC 200 cycles: no handle leaks; release 1000 cycles RSS 162→164 MB (Δ1.2%) |
| POC-2 timeout / OOM | **GO** | `TIMEOUT` (interrupted), `MEMORY` (out of memory), `SCRIPT_ERROR` (syntax) — process alive |
| POC-3 gRPC roundtrip | **GO** | p95=**10ms** over 50 samples (`WasmExecutionService`) |
| POC-4 artifact `calc_*` | **GO** | `calc_A1` → 9; `typeof process` → `undefined` |
| POC-5 DAG | **GO** | bundle A→B → 20 (Modo B validated; v1 still Modo A) |
| POC-6 concurrency | **GO** | K=12, N=50, p95=**81ms**, RSS 47→62 MB |

## Locked decisions for production

1. Use `QuickJS.newContext()` + `context.runtime.setMemoryLimit` / `setInterruptHandler` (compatible with `DEBUG_SYNC` leak checks).
2. Arm interrupt handler **after** `INPUTS` injection.
3. `context.dump(error)` returns objects — map via `.message` / `.name`.
4. Default limits: `timeout_ms=100`, `memory_limit_mb=8`.
5. Concurrency K=**12** acceptable for v1.
6. No native bindings; Node 20 and 24 both work.

## Gate

**POCs 1–4 = GO → Fase 1 (produção) authorized.**
