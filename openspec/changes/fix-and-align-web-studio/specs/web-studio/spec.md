# Specification: Web Studio Modernization & Browser-Server Boundary

## Requirement: Browser Bundle Isolation (R1, P4)
- **SHALL**: Any module reachable from `web/src/main.js` MUST NOT statically or transitively import `node:*` built-ins (`node:fs`, `node:path`, `node:url`, `node:sqlite`, etc.) or Node-only modules (`msds-db.js`).
- **WHEN** `harmonizeWithBenchmarkDatabase` in `smart-matching.js` runs in a Node.js server/CLI context, **THEN** it SHALL resolve benchmark specs via an injectable/registered provider (defaulting to no-op in browser and bound to `getBenchmarkSpecsByCategory` in Node controllers/pipelines).
- **WHEN** `npm run build --prefix web` runs, **THEN** Vite SHALL exit with code `0` and zero bundle-externalization errors.

## Requirement: Dynamic Templates & Presets Alignment (R2, P2)
- **SHALL**: Web Studio SHALL load available templates dynamically from `GET /api/msds/templates` (with `TEMPLATE_OPTIONS` retained only as offline fallback) and inspect template topology via `POST /api/msds/templates/inspect`.
- **SHALL**: Web Studio SHALL synchronize company presets (list, create/update, delete, set default) with `/api/msds/presets*` APIs so UI state matches SQLite `msds-db.js`.

## Requirement: Context 2 Proofread Gate & Staged Mechanical Audit Visibility (R2, P1, P3)
- **SHALL**: `msds-api-controller.js` SHALL expose endpoints to inspect/approve `agent_context_2_proofread.json` and to run/query `auditPhase5DocxFiles` / `auditPhase6PdfFiles` mechanical audit summaries.
- **SHALL**: Web Studio SHALL provide a clean workspace panel/modal to view & confirm Context 2 proofread payloads and inspect 16-section mechanical audit pass/fail results.
