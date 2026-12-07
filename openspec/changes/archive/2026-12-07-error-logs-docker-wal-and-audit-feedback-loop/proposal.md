# Change: 2026-12-07-error-logs-docker-wal-and-audit-feedback-loop

## Why
Live inspection revealed 4 concrete failures preventing `user_error_logs` from working end-to-end:
1. `[LOG-01]` Docker API `GET/POST /api/msds/error-logs` (and all container `user_config.db` calls) returns `HTTP 500: unable to open database file` because `PRAGMA journal_mode = WAL` fails on Windows Docker Desktop bind mounts;
2. `[LOG-02]` `--verifyAuditReports` calls `process.exit(1)` directly on `AUDIT_DEFECTS_OPEN` / `DELIVERABLE_AUDIT_GATE_FAILED` / `STALE_AUDIT_REAUDIT_REQUIRED`, bypassing `main().catch()` so zero audit failures ever enter `user_error_logs`;
3. `[LOG-03]` `normalizeErrorDiagnostics` collapses Stage 06 fatal rule codes (e.g., `PDF_HALF_PAGE_BLANK_RISK`, `SEQUENCED_SECTION_MISSING_NUMBERS`) into generic `PIPELINE_ERROR`;
4. `[LOG-04]` `user_error_logs` is write-only during production: Stage A handoff never surfaces recent error summaries for the current `docId` or top recent recurring error codes to prevent repeat mistakes.

## What Changes
- **T-01 (`[LOG-01]`)**: In `web/src/user-config-db.js`, gracefully fallback `PRAGMA journal_mode = WAL` to `PRAGMA journal_mode = DELETE` (with `busy_timeout = 5000` and observable `console.warn`, zero silent `catch {}`) when bind-mounted filesystems reject WAL shared-memory locks.
- **T-02 (`[LOG-03]`)**: In `web/src/error-diagnostics.js`, extract concrete `[ERROR_CODE]` or Stage 06 `RULE_ID:` tokens from thrown error messages before falling back to `PIPELINE_ERROR`.
- **T-03 (`[LOG-02]`)**: In `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs`, route all `--verifyAuditReports` gate failures (`AUDIT_DEFECTS_OPEN`, `DELIVERABLE_AUDIT_GATE_FAILED`, `STALE_AUDIT_REAUDIT_REQUIRED`, `AUDIT_REPORTS_INCOMPLETE`, `AUDIT_REPORT_LINT_FAILED`) through a shared error-logging helper that persists to `user_error_logs` (local DB + Docker API) before exiting non-zero `1`.
- **T-04 (`[LOG-04]`)**: In `web/src/agent-handshake-protocol.js` and `web/src/production-orchestrator.js`, attach compact `recentErrorHints` (recent errors for current `docId` + recent distinct primary codes from `user_error_logs`) into Stage A `stageAHandoffContract` and banner so the calling Agent automatically sees prior pitfalls before editing Context 2.
- **T-05 (Verification, OrthoAudit, Docker Live API `HTTP 200`, Kit Repack & Closure)**: Extend `web/tests/test_agent_handshake_and_audit_loop.mjs`, pass `npm run test:regression`, pass `/ortho-audit` (`APPROVED`), rebuild Docker & verify live `GET http://127.0.0.1:5173/api/msds/error-logs` returns `HTTP 200`, run `npm run kit:pack`, archive OpenSpec, and push.

## Impact
- **Affected specs**: `error-logs-observability-and-feedback` (new capability)
- **Affected code**: `web/src/user-config-db.js`, `web/src/error-diagnostics.js`, `web/src/agent-handshake-protocol.js`, `web/src/production-orchestrator.js`, `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs`, `web/tests/test_agent_handshake_and_audit_loop.mjs`, `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`.
- **Zero business hardcoding**: Pure infrastructure/protocol observability and feedback loop.
