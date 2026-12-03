## 1. Pure Universal Mechanical Audit & Report Engine
- [x] 1.1 Create `web/src/universal-mechanical-audit.js` with `auditWorkflowStageCompliance`, `auditTopologyParameterConformance`, `auditDeliverableFingerprintsAndRoles`, and `generateUniversalAuditReport`.

## 2. Purify staged-mechanical-audit.js & Wire Orchestrator
- [x] 2.1 Remove `company_presets.json` fallback, hardcoded `CN_Guanzhi`/`CN_Guocai`/`EN_Guanzhi`/`EN_Guocai` branches, and fixed `4 DOCX / 4 PDF` filename lists in `web/src/staged-mechanical-audit.js`.
- [x] 2.2 Upgrade `runUniversalDeliverableAudit` in `web/src/production-orchestrator.js` to run topology parameter conformance, stage compliance, fingerprint verification, and emit the structured delivery report.

## 3. Static Guard & Verification
- [x] 3.1 Add `universal-mechanical-audit.js` and `staged-mechanical-audit.js` to `PURE_MODULES` / `lint_blocklist.json`.
- [x] 3.2 Add `web/tests/test_universal_mechanical_audit.mjs` testing topology parameter $X$ conformance, stage compliance, fingerprint audit, and delivery report generation, then run full tests, lint, and `openspec validate universal-quality-audit-and-report --strict`.
