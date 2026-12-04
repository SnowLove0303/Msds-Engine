## ADDED Requirements

### Requirement: Multi-Column writeCell Role Parameter Alignment
`topology-matcher.js` and `template-editor.js` SHALL propagate `roleParamsKey`, `bold`, and `gridType: '2_col_kv'` (`isOutline: false`) for `writeCell` operations, applying multi-column role parameters without mixing in `full_width` outline indentation rules.

#### Scenario: Context 2 assigns label role to 2-column cell
- **WHEN** `writeCell` writes a 2-column cell with `roleParamsKey: 'SUB_LABEL'` or `'SEQUENCED_LABEL'`
- **THEN** `writeCellValueToSession` applies the multi-column `expectedBold`, `fontSize`, and `fontFamily` from `EffectiveTopology` without applying `full_width` outline nesting.

### Requirement: L1 Classification Examples Persistence and Review Injection
`user-config-db.js` SHALL persist `user_classification_examples` in L1 storage, expose them via `resolveUserGovernanceContext` and `/api/msds/classification-examples`, and `production-orchestrator.js` SHALL inject relevant examples into `context2_review.md`.

#### Scenario: Stage A generates context2_review.md with L1 examples
- **WHEN** `produceStandardDeliverables` runs `--prepareOnly`
- **THEN** `context2_review.md` includes L1 positive/negative structural examples from `userGovernance.classificationExamples`.

### Requirement: Nine-Layer Task 2 Topology Audit with 4-Tier Adjudication
`web/src/audit/nine-layer-topology-audit.js` SHALL compare all DOCX and PDF deliverables in `targetDir` against `EffectiveTopology` (including `provenance`) across Layers 1–9, applying 4-tier adjudication (`FAIL`, `PASS` including `overridden_by_policy` and shared `PARENT_LABEL`/`SUB_LABEL` font/size, `PASS_WITH_NOTE`, and PDF rendering checks), and `--verifyAuditReports` SHALL verify Task 2 report deliverable coverage.

#### Scenario: Full-matrix 9-layer topology audit on targetDir
- **WHEN** `run_three_task_audit_prep.mjs` runs with `--targetDir`
- **THEN** `<MODEL>_topology_matrix.md` is generated covering all DOCX and PDF deliverables across all 9 layers and L1 provenance.
