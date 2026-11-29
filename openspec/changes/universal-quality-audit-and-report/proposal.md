# Change: Universal L3 Quality Audit Domain & Deliverable Report Closure

## Why
`web/src/staged-mechanical-audit.js` still embeds heavy single-scenario hardcoding: `company_presets.json` fallback, hardcoded `CN_Guanzhi`/`CN_Guocai`/`EN_Guanzhi`/`EN_Guocai` pairs, fixed `4 DOCX + 4 PDF` filename lists, hardcoded phone/brand checks (`020-8256`, `0763`), and hardcoded geometry/typography constants (`9781`, `80.28pt`). Furthermore, mechanical audit needs a pure, topology-parameterized core that verifies:
1. **Standard Workflow Compliance**: Did execution follow the required stages (`Stage 0 -> Context1 -> Context2 -> 5-Step Editor -> Format Conversion`)?
2. **Topology Parameter Conformance ($X$)**: For every content role/label rule $X$ defined in the target `StandardTopology` (table width, column counts, role font/size/bold/indent/alignment), do all matching elements in the output DOCX conform to $X$?
3. **Content Classification & Fact Fingerprint Conservation**: Do all categorized output cells preserve `Context2` CAS/numeric fingerprints with zero exogenous fabrication?
4. **Structured Delivery Report Closure**: Emit a unified JSON + Markdown delivery audit report (optionally persisted to `user_exec_db.js` and output directory).

## What Changes
- **New Pure Universal Mechanical Audit Engine (`web/src/universal-mechanical-audit.js`)**:
  - `auditWorkflowStageCompliance({ stages, approveContext2 })`: verifies standard workflow stage progression.
  - `auditTopologyParameterConformance(outputTopology, targetTopology)`: compares output 9-layer topology against target `StandardTopology` parameter $X$ (section count, column counts, table widths, typography profile, role-level style tokens) with zero hardcoded numbers.
  - `auditDeliverableFingerprintsAndRoles({ outputDocxBuffer, context2 })`: verifies CAS/numeric fingerprint preservation (`verifyFactFingerprints`) and role coverage.
  - `generateUniversalAuditReport({ modelCode, stageAudit, docxAudits, pdfAudits, deliverables, outputDir })`: produces standardized JSON + Markdown delivery report.
- **Purify `web/src/staged-mechanical-audit.js`**:
  - Replace `company_presets.json` fallback in `loadCompanyPresetsRegistry` with `user-config-db.js` (`listUserPresets`).
  - Remove hardcoded `4 DOCX + 4 PDF` filename lists and `CN_Guanzhi`/`CN_Guocai` branches from `auditPhase5DocxFiles` and `auditPhase6PdfFiles`, delegating dynamic file lists & topology-parameterized checks to `universal-mechanical-audit.js`.
- **Wire into `web/src/production-orchestrator.js` & Static Lint (`web/scripts/lint_code_invariants.mjs` / `lint_blocklist.json`)**:
  - Upgrade `runUniversalDeliverableAudit` to run topology parameter conformance + stage compliance + fingerprint checks + emit the unified delivery report.
  - Add `universal-mechanical-audit.js` and `staged-mechanical-audit.js` purity guards to `lint_blocklist.json` / `lint_code_invariants.mjs`.

## Impact
- Affected specs: `universal-audit`
- Affected code: `web/src/universal-mechanical-audit.js` (new), `web/src/staged-mechanical-audit.js`, `web/src/production-orchestrator.js`, `web/scripts/lint_blocklist.json`, `web/scripts/lint_code_invariants.mjs`, `web/tests/test_universal_mechanical_audit.mjs` (new)
- Preserved as stable/unchanged: `web/src/context-universal-governor.js`, `web/src/recognition-engine.js`, `web/src/template-topology-recognizer.js`, `web/src/docx-engine.js`, `web/src/user-config-db.js`
