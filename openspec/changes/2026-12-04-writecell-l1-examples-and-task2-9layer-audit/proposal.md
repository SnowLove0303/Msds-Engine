# Proposal: Multi-Col writeCell Role Alignment, L1 Classification Examples & 9-Layer Task 2 Topology Audit

## Why
1. `topology-matcher.js` + `template-editor.js` (`writeCell`) do not propagate `roleParamsKey` / `bold` / 2-col KV alignment & indent rules from `EffectiveTopology`, causing role edits in `Context 2` for multi-column tables to retain stale template styles.
2. The L1 policy layer (`user_config.db`) lacks a persisted `user_classification_examples` table and runtime injection into `context2_review.md` to guide Agents on chaotic source structures.
3. Agent Audit Task 2 (`topology_audit_report.md`) lacks a 9-layer quantitative parameter comparison matrix (including `docGrid/snapToGrid`, `cantSplit`, `EffectiveTopology.provenance`, shared role params across `PARENT_LABEL`/`SUB_LABEL`, and full-matrix PDF rendering checks).

## What Changes
- **L2 `writeCell` Role Alignment (`REQ-01`)**: Pass `roleParamsKey`, `bold`, and `gridType: '2_col_kv'` from `topology-matcher.js` into `template-editor.js` `writeCellValueToSession`, applying multi-col KV role parameters (distinct from `full_width` outline rules).
- **L1 Classification Examples (`REQ-02`)**: Add `user_classification_examples` table + seeded generic structural examples + CRUD helpers in `user-config-db.js`, expose `/api/msds/classification-examples` & `user-governance-context` in `msds-api-controller.js`, and inject relevant examples into `context2_review.md` in `production-orchestrator.js`.
- **9-Layer Task 2 & Task 3 Audit (`REQ-03`)**: Create `web/src/audit/nine-layer-topology-audit.js` with 4-tier compliance adjudication (`FAIL` / `PASS` / `PASS_WITH_NOTE` / PDF rendering), wire it into `Kit/run_three_task_audit_prep.mjs` and `Kit/run_standard_production.mjs` (`--verifyAuditReports` coverage check on `topology_audit_report.md`), and update `Kit/AUDIT_REPORT_TEMPLATES.md` + `docs/AGENT_TASK2_TOPOLOGY_AUDIT_METHODOLOGY.md`.

## Impact
- L1 DB/API: `web/src/user-config-db.js`, `web/src/msds-api-controller.js`.
- L2 Engine: `web/src/topology-matcher.js`, `web/src/template-editor.js`, `web/src/production-orchestrator.js`.
- Audit/Kit/Docs: `web/src/audit/nine-layer-topology-audit.js`, `Kit/run_three_task_audit_prep.mjs`, `Kit/run_standard_production.mjs`, `Kit/AUDIT_REPORT_TEMPLATES.md`, `docs/AGENT_TASK2_TOPOLOGY_AUDIT_METHODOLOGY.md`.
