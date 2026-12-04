# Tasks: Multi-Col writeCell, L1 Examples & 9-Layer Task 2 Topology Audit

- [x] 1.1 Propagate `bold` and `roleParamsKey` (`2_col_kv`, `isOutline: false`) from `topology-matcher.js` to `template-editor.js` `writeCellValueToSession` (`REQ-01`).
- [x] 1.2 Add `user_classification_examples` table, seeded generic examples, and API/context injection in `user-config-db.js`, `msds-api-controller.js`, and `production-orchestrator.js` (`REQ-02`).
- [x] 1.3 Create `web/src/audit/nine-layer-topology-audit.js` implementing 9-layer + L1 provenance comparison and 4-tier compliance adjudication across all DOCX + PDF deliverables (`REQ-03`).
- [x] 1.4 Wire 9-layer topology matrix into `Kit/run_three_task_audit_prep.mjs`, add Task 2 deliverable coverage check in `Kit/run_standard_production.mjs`, and update `Kit/AUDIT_REPORT_TEMPLATES.md` + `docs/AGENT_TASK2_TOPOLOGY_AUDIT_METHODOLOGY.md` (`REQ-03`).
- [x] 1.5 Add unit tests (`web/tests/test_writecell_l1_examples_task2_9layer.mjs`), run `npm run lint`, `npm run test:smoke --prefix web`, `openspec validate --strict`, rebuild Kit zip & Docker, and push.
