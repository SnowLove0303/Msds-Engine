# error-logs-observability-and-feedback Specification

## Purpose
Ensure `user_error_logs` works end-to-end across host and Docker bind mounts (cross-OS `DELETE` journal mode with leak-free initialization), extracts concrete rule codes, persists all audit verification blocks (`AUDIT_DEFECTS_OPEN`), and feeds recent error summaries back into Stage A cognitive handoffs.

## Requirements

### Requirement: Bind-Mount Resilient SQLite Journal Initialization
`web/src/user-config-db.js` **SHALL** configure `PRAGMA busy_timeout = 5000` and attempt `PRAGMA journal_mode = WAL`; when the underlying filesystem (such as a Docker host bind mount) rejects WAL locks, it **SHALL** log a warning and fall back cleanly to `PRAGMA journal_mode = DELETE` so all container `/api/msds/*` endpoints remain operational (`HTTP 200`).

#### Scenario: Docker container serves /api/msds/error-logs over Windows bind mount
- **WHEN** the container mounts `./web/data:/app/web/data` and receives `GET /api/msds/error-logs`
- **THEN** `getUserConfigDb` opens `user_config.db` cleanly without throwing `unable to open database file`
- **AND** the API responds with `HTTP 200` and persisted error log entries.

### Requirement: Full-Lifecycle Error Persistence and Specific Rule Code Extraction
`normalizeErrorDiagnostics` **SHALL** extract concrete bracketed error codes and Stage 06 rule IDs (such as `PDF_HALF_PAGE_BLANK_RISK` or `AUDIT_DEFECTS_OPEN`) rather than collapsing them to generic `PIPELINE_ERROR`. All `--verifyAuditReports` non-zero blocks **SHALL** persist a structured record to `user_error_logs` before exiting.

#### Scenario: BLOCKED audit report persists AUDIT_DEFECTS_OPEN into user_error_logs
- **WHEN** `--verifyAuditReports` blocks a `BLOCKED` final audit report
- **THEN** it persists an error log entry with `primaryCode: 'AUDIT_DEFECTS_OPEN'` and `stage: 'AUDIT_VERIFICATION'` before exiting with code `1`.

### Requirement: Stage A Recent Error Feedback into Cognitive Handoff
Stage A (`--prepareOnly`) **SHALL** query recent `user_error_logs` entries for the current document (or recent workspace failures) and include a compact `recentErrorHints` summary inside `stageAHandoffContract` and its terminal banner so the calling Agent sees prior recurring errors before governing Context 2.

#### Scenario: Prior failure on a model is surfaced automatically on next Stage A run
- **WHEN** `user_error_logs` contains recent error entries for a model and Stage A runs
- **THEN** `stageAHandoffContract.recentErrorHints` and the printed handoff banner display those recent error codes and summaries.
