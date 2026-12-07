# Design: Resilient SQLite Journal Mode, Full-Lifecycle Error Logging & Stage A Feedback

1. **Docker Bind-Mount SQLite Compatibility (`web/src/user-config-db.js`)**:
   - Execute `PRAGMA busy_timeout = 5000;` first, then attempt `PRAGMA journal_mode = WAL;` inside a `try/catch`; if the filesystem rejects WAL (e.g., Windows Docker Desktop bind mounts raising `unable to open database file`), log an explicit warning (`console.warn`) and switch cleanly to `PRAGMA journal_mode = DELETE;` + `PRAGMA synchronous = NORMAL;`.
2. **Accurate Error Code Extraction (`web/src/error-diagnostics.js`)**:
   - When normalizing an `Error`, parse specific rule IDs from `[STAGE-06 FATAL] ...: <RULE_ID>:` or leading `[ERROR_CODE]` prefixes (e.g., `AUDIT_DEFECTS_OPEN`, `PDF_HALF_PAGE_BLANK_RISK`, `DELIVERABLE_AUDIT_GATE_FAILED`) instead of collapsing them to generic `PIPELINE_ERROR`.
3. **Full Audit-Phase Error Persistence (`run_standard_production.mjs`)**:
   - Extract a single cohesive `persistCliErrorLog({ docId, outDir, stage, err, sourcePath, apiBase })` helper called by both `--verifyAuditReports` failures and `main().catch(...)`, ensuring every audit gate block (`AUDIT_DEFECTS_OPEN`, `DELIVERABLE_AUDIT_GATE_FAILED`, `STALE_AUDIT_REAUDIT_REQUIRED`) is persisted into `user_error_logs` before exiting with code `1`.
4. **Read-Back Feedback in Stage A (`agent-handshake-protocol.js` + `production-orchestrator.js`)**:
   - Stage A queries `_l1ConfigProvider.listUserErrorLogs({ docId: effectiveModel, limit: 5 })` (plus recent 5 global logs if doc-specific is empty), compacts them into `recentErrorHints` (`[{ docId, stage, primaryCode, errorCount, summary }]`), and renders them inside the Axiom 98 Stage A handoff banner so the Agent is proactively warned about prior failures before editing Context 2.
