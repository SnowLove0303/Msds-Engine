# Tasks: Upgrade Agent Task 1 to Four-Layer Content Audit

- [x] 1.1 Create `web/src/audit/four-layer-content-audit.js` with lossless 4-layer extraction, generic entity conservation (`CAS`, `H/P`, `modelCode`, char ratio, CJK residue), and report deliverable-coverage check.
- [x] 1.2 Upgrade `web/scripts/generate_context3_report.mjs` and `Kit/run_three_task_audit_prep.mjs` to support `--targetDir` full-matrix discovery (keeping `--cn`/`--en` compatibility) and dynamic Oracle references.
- [x] 1.3 Upgrade `Kit/run_standard_production.mjs` (`--verifyAuditReports`) to verify full deliverable filename coverage in Task 1 & Task 3 reports.
- [x] 1.4 Update `Kit/AUDIT_REPORT_TEMPLATES.md` and `docs/AGENT_TASK1_CONTENT_AUDIT_METHODOLOGY.md` for 4-layer comparison and L1/L2-authorized orchestration rules.
- [x] 1.5 Add unit tests (`web/tests/test_four_layer_content_audit.mjs`), run `npm run lint`, `npm run test:smoke --prefix web`, `openspec validate --strict`, rebuild Kit zip & Docker, and push.
