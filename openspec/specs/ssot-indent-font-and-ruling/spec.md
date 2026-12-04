# ssot-indent-font-and-ruling Specification

## Purpose
Ensure L1 language policy conflict rulings, full-document font projection, and writer/auditor outline indent parameters share a single source of truth (SSOT) across bilingual MSDS production and Stage 06 mechanical audit.

## Requirements

### Requirement: L1 Language Policy Conflict Resolutions and Per-Target Audit Binding
The system SHALL persist explicit `conflictResolutions` in L1 language policies when a user rules that policy typography overrides raw template topology, and Stage 06 mechanical audit SHALL evaluate each deliverable against its own language-scoped `userPolicy` and `conflictResolutions`.

#### Scenario: English policy overrides raw template font without triggering unruled conflict
- **WHEN** `ugp_lang_en_standard` specifies `fontFamily: "Arial"`, `fontSize: 19`, and `conflictResolutions: { fontFamily: "user_policy", fontSize: "user_policy" }`, and the raw EN template reports `宋体 / 24`
- **THEN** Stage 06 `detectTopologyPolicyConflicts` SHALL pass with 0 `POLICY_TOPOLOGY_CONFLICT_REQUIRES_RULING` errors for those ruled fields.

### Requirement: Single Source of Truth for Outline Indent and Full-Document Typography
The editor pipeline SHALL derive `tabStops`, `seqFontSize`, `indentStepDxa`, and `fontFamily` from the merged `effectiveTopology` (`session.topology`), ensuring all table runs use the target `fontFamily` and all outline/KV indents match Stage 06 `auditContentClassificationConformance` without drift.

#### Scenario: Writer and auditor agree on indent tiers and font across CN and EN deliverables
- **WHEN** a bilingual batch (CN + EN with `Arial 19` and `indentStepChars: 1.5`) runs through Stage B and Stage 06
- **THEN** EN deliverables SHALL contain zero residual `宋体` runs in `outputTopology`, and both CN and EN deliverables SHALL produce zero `CLASSIFICATION_INDENT_MISMATCH` and zero `CLASSIFICATION_HANGING_MISMATCH` errors.
