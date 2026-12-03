# Design: Unified All-Stage Error Logging, User DB Persistence & Docker Default Integration

## 1. Tri-Partite Accounting & L0–L4 Boundary
- **L1 (`web/src/user-config-db.js`)**: Owns `user_error_logs` schema and CRUD (`saveUserErrorLog`, `listUserErrorLogs`, `getUserErrorLogById`).
- **L2 (`web/src/error-diagnostics.js`, `web/src/production-orchestrator.js`)**: Pure error normalization, `.log` file writer, and IoC call `_l1ConfigProvider?.saveUserErrorLog?.(...)` — zero direct SQLite import in L2.
- **L4 (`web/src/msds-api-controller.js`, `Kit/run_standard_production.mjs`, `Kit/README_FOR_AGENT.md`)**: HTTP endpoints `/api/msds/error-logs`, Docker default `apiBase`, `--listErrorLogs`, and top-level CLI error capture.
- **Classification**: **Class D (Universal Infrastructure / Observability Primitive)** — zero business literals.

## 2. Axiom 85 Four-Dimensional Universality Proof
1. **Context Stripping**: Error log schema and orchestrator boundary store generic `docId`, `stage`, `primaryCode`, `diagnostics[]`, `logText`, `logPath` — zero product/company/section hardcoding.
2. **Non-Externalizable Core**: Stage-wide `try/catch` boundary must wrap `produceStandardDeliverables` in L2; DB table must live in L1 `user-config-db.js`.
3. **Universal Invariant**: `Any pipeline/CLI error -> Write .log + Save to L1 user_error_logs + Mirror to Docker /api/msds/error-logs -> Re-throw (fail-closed)`.
4. **>= 2 Orthogonal Variants**:
   - **Positive Example**: Stage B `[TOPOLOGY_COMPILE_BLOCKED]` or Stage 06 `[STAGE-06 FATAL]` writes `.log`, inserts `user_error_logs`, and appears in `--listErrorLogs` & `docker logs`.
   - **Orthogonal Variant**: Stage 0 missing `--presets` or `--source` file not found in CLI runner writes `.log` and persists to `user_error_logs` even before orchestrator runs.
   - **Boundary / Negative Example**: Clean `--prepareOnly` pause (`AWAITING_AGENT_PROOFREAD`) is NOT treated as an error and writes zero error logs.
