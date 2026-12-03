## ADDED Requirements

### Requirement: All-Stage Error Log Persistence to File and User DB
Every failure across all pipeline stages (Stage 0/A gates, Context 1/2 validation, topology compile, editor ops, PDF conversion, Stage 06 audit, and CLI runner top-level errors) SHALL write `<DOC_ID>_error_diagnostics.log` and persist a structured record into L1 `user_error_logs` via IoC (never direct DB import in L2).

#### Scenario: Stage 06 or CLI failure occurs
- **WHEN** `produceStandardDeliverables` fails at Stage 06 or `run_standard_production.mjs` fails before Stage B
- **THEN** `<DOC_ID>_error_diagnostics.log` is written and a `user_error_logs` row is saved in `user_config.db`.

### Requirement: Docker-Default API Integration & Error Log Querying
`msds-api-controller.js` SHALL expose `GET /api/msds/error-logs` and `POST /api/msds/error-logs` (mirroring errors to Docker logs), and `run_standard_production.mjs` SHALL default `apiBase` to Docker (`http://127.0.0.1:5173/api/msds`) and provide `--listErrorLogs` for querying persisted errors.

#### Scenario: Querying persisted error logs by document ID
- **WHEN** an Agent or maintainer runs `node run_standard_production.mjs --listErrorLogs --model=<DOC_ID>` or `GET /api/msds/error-logs?docId=<DOC_ID>`
- **THEN** persisted error records with `stage`, `primaryCode`, `diagnostics`, `logPath`, and `createdAt` are returned.
