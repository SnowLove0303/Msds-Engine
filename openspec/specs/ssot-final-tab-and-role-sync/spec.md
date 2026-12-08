# ssot-final-tab-and-role-sync Specification

## Purpose
Mandate a single source of truth synchronizing sequence tab stop widths and split-paragraph role alignment between the OOXML rendering writer and the mechanical verification auditor.
## Requirements

### Requirement: Single Source of Truth for Sequence Tab Stops and Split-Paragraph Role Alignment
The compiler, final typography lock, and Stage 06 mechanical audit SHALL compute document-wide sequence tab stops exclusively from active content items (excluding pruned template placeholders), SHALL preserve `VALUE_LINE` attribution for auto-split coded statements in full-width outlines, and SHALL honor explicit `EXPLANATION` roles in two-column tables.

#### Scenario: Document without 4-digit sequence numbers aligns consistently at template tierA
- **WHEN** a document whose active content has no 4-digit sequence numbers (such as `PA-4821A`, max `11.9`) is compiled and audited
- **THEN** both full-width outline sections and two-column sections SHALL use the same `tierA` tab stop (`420` / `422 dxa`) and produce zero `CLASSIFICATION_INDENT_MISMATCH` errors.

#### Scenario: Auto-split coded statement and explicit EXPLANATION row pass Stage 06
- **WHEN** a merged node containing a colon-separated coded statement (e.g. `危害性说明：H412 ...`) is split during full-width rendering, or a two-column row is explicitly classified as `EXPLANATION` in `Context 2`
- **THEN** Stage 06 SHALL recognize the split value line as `VALUE_LINE` and the writer SHALL preserve `0 dxa` non-bold styling for explicit `EXPLANATION` rows.
