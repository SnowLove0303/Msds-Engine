# Tasks: Unified All-Stage Error Logging, User DB Persistence & Docker Default Integration

- [x] 1.1 Add `user_error_logs` table and `saveUserErrorLog` / `listUserErrorLogs` / `getUserErrorLogById` in `web/src/user-config-db.js`.
- [x] 1.2 Add `GET / POST /api/msds/error-logs` routes in `web/src/msds-api-controller.js` (mirroring posted errors to `console.error` for `docker logs`).
- [x] 1.3 Wrap `produceStandardDeliverables` in `web/src/production-orchestrator.js` with all-stage `.log` + IoC L1 DB + `apiBase` error reporting (preserving `err.diagnosticsLogPath` and avoiding duplicate writes).
- [x] 1.4 Update `Kit/run_standard_production.mjs` to default `apiBase` to Docker `http://127.0.0.1:5173/api/msds` (`--localOnly` opt-out), add `--listErrorLogs`, and capture top-level CLI errors into `.log` + DB; update `Kit/README_FOR_AGENT.md`.
- [x] 1.5 Add `web/tests/test_error_logs_db_and_all_stages.mjs` and verify `npm run lint`, unit test, `npm run test:smoke`, and `openspec validate --strict`.
