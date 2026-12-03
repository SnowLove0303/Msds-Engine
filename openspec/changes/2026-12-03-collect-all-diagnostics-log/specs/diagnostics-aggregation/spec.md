## ADDED Requirements

### Requirement: Collect-All Validation and Topology Compilation Diagnostics
The L2 orchestrator and topology compiler SHALL collect all Context 2 validation issues (`untranslatedItems`, `numericMismatches`, `casMismatches`, `fidelityIssues`, empty sections, fact fingerprint failures) and all per-target (`preset × language`) topology compilation / editor execution errors in a single pass before failing, rather than aborting on the first issue with count-only summaries.

#### Scenario: Multiple Context 2 and target compilation errors present
- **WHEN** Context 2 has multiple `fidelityIssues` / `untranslatedItems` / `numericMismatches` or multiple targets fail topology compilation
- **THEN** all issues are aggregated into a single diagnostic report, `<DOC_ID>_error_diagnostics.log` is written in `targetDir`, and the thrown error lists the itemized failures along with the `.log` path while keeping Exit Code != 0.

### Requirement: Structured Fine-Grained Error Details
Each aggregated diagnostic entry SHALL expose structured fields: `code` (or `ruleId`), `stage`, `target` (preset/language), `sectionNumber`, `slotId` (or `rowIndex`), `role`, `reason`, `sourceText` vs `currentValue`, and an actionable `remedyHint` with zero business-specific hardcoding.

#### Scenario: Bilingual fidelity issue details surfaced
- **WHEN** `context2.validation.fidelityIssues` contains one or more entries
- **THEN** the error message and `.log` file show each entry's `ruleId`, `sectionNumber`, `slotId`, `role`, `cnSource`, `currentEn`, reason, and where to fix it in `<DOC_ID>_context2_translations.json`.
