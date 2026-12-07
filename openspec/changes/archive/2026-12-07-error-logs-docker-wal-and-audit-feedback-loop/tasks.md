# Tasks: 2026-12-07-error-logs-docker-wal-and-audit-feedback-loop

- [x] **T-01**: Make `initUserConfigSchema` in `web/src/user-config-db.js` safely fall back from `WAL` to `DELETE` journal mode on bind-mounted filesystems (with `busy_timeout = 5000` and observable `console.warn`).
- [x] **T-02**: Upgrade `normalizeErrorDiagnostics` in `web/src/error-diagnostics.js` to extract concrete Stage 06 / bracketed rule codes instead of collapsing to generic `PIPELINE_ERROR`.
- [x] **T-03**: Route all `--verifyAuditReports` gate failures in `run_standard_production.mjs` through a unified `persistCliErrorLog` helper so audit defects and verification failures are persisted into `user_error_logs` before exiting non-zero `1`.
- [x] **T-04**: Surface compact `recentErrorHints` from `user_error_logs` in Stage A `stageAHandoffContract` (`web/src/agent-handshake-protocol.js` + `web/src/production-orchestrator.js`).
- [x] **T-05**: Extend `web/tests/test_agent_handshake_and_audit_loop.mjs`, pass `npm run test:regression`, pass `/ortho-audit` (`APPROVED`), rebuild Docker & verify live `GET /api/msds/error-logs` returns `HTTP 200`, repack Kit zip (`npm run kit:pack`), archive OpenSpec, and commit/push.
