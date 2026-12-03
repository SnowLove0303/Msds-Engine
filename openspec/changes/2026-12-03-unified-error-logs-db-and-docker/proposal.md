# Proposal: Unified All-Stage Error Logging, User DB Persistence & Docker Default Integration

## Why
Currently:
1. `writeDiagnosticsLog` only executes on Stage B precheck/compile errors, leaving Stage 0/A gate rejections, PDF conversion errors, Stage 06 `[STAGE-06 FATAL]` errors, and CLI top-level errors without `.log` files.
2. Diagnostic logs are only written to per-task `--targetDir` files and are not persisted to `user_config.db`, preventing centralized querying by doc ID or timestamp.
3. `run_standard_production.mjs` runs locally without defaulting `--apiBase` to Docker (`http://127.0.0.1:5173/api/msds`) or forwarding error logs to Docker, leaving `docker logs` empty during Kit runs.

## What Changes
- **L1 User DB (`web/src/user-config-db.js`)**: Add `user_error_logs` table (`doc_id`, `stage`, `primary_code`, `error_count`, `summary`, `diagnostics_json`, `log_text`, `log_path`, `source_path`, `execution_mode`, `created_at`) plus `saveUserErrorLog`, `listUserErrorLogs`, `getUserErrorLogById`.
- **L2 All-Stage Error Capture (`web/src/production-orchestrator.js`, `web/src/error-diagnostics.js`)**: Wrap `produceStandardDeliverables` in a unified error boundary that writes `<DOC_ID>_error_diagnostics.log` (both to `targetDir` and centralized `logs/`), persists via IoC `_l1ConfigProvider.saveUserErrorLog`, and forwards to `apiBase/error-logs` when available.
- **L4 API & Kit Runner (`web/src/msds-api-controller.js`, `Kit/run_standard_production.mjs`, `Kit/README_FOR_AGENT.md`)**:
  - Expose `GET /api/msds/error-logs` and `POST /api/msds/error-logs` (persisting to `user_config.db` and logging to Docker stdout/stderr).
  - Default `apiBase` in `run_standard_production.mjs` to `http://127.0.0.1:5173/api/msds` (with `--localOnly` opt-out), add `--listErrorLogs`, and ensure `main().catch` persists any uncaught CLI errors to `.log` + DB + Docker API.

## Impact
- Affected L1: `web/src/user-config-db.js`
- Affected L2: `web/src/error-diagnostics.js`, `web/src/production-orchestrator.js`
- Affected L4: `web/src/msds-api-controller.js`, `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs`, `体系交接文档/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md`
- Tests: `web/tests/test_error_logs_db_and_all_stages.mjs`
