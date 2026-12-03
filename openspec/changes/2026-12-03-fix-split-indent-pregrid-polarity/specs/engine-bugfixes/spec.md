## ADDED Requirements

### Requirement: Split-Node Value Paragraph Audit Matching
In `FULL_WIDTH` multi-paragraph cells, the mechanical auditor SHALL match paragraphs against both label text (`textCn`/`textEn`/`labelText`) and split value text (`valueCn`/`valueEn`/`valueText`) of `unifiedNodes`, resolving split value paragraphs to `VALUE_LINE` (at `hierarchyLevel + 1`) rather than falling back to `EXPLANATION`.

#### Scenario: Split node produces SUB_LABEL + VALUE_LINE paragraphs
- **WHEN** a `hasSplitParts` node is rendered as two paragraphs (`SUB_LABEL` followed by `VALUE_LINE`)
- **THEN** the auditor matches the second paragraph to `VALUE_LINE` and validates its indent against `EffectiveTopology` without false `CLASSIFICATION_INDENT_MISMATCH`.

### Requirement: Language-Strict Pre-Grid Header Selection
`compileTopologyOps` SHALL select `preGridHeaderItem` text strictly from the target language fields (`cellsEn` / `labelEn` for `en`, `cellsCn` / `labelCn` for `zh`) and SHALL NOT fall back to `cellsCn[0]` for non-Chinese deliverables.

#### Scenario: English deliverable with multi-column pre-grid sequenced header
- **WHEN** `preGridHeaderItem` is a multi-column row with `cellsEn[0]` populated and `textEn` unset
- **THEN** the English deliverable writes `cellsEn[0]` and has zero CJK leakage.

### Requirement: Generic Prohibition Polarity & Outline Sibling Consistency
The bilingual fidelity checker SHALL recognize standard English prohibition verbs (`prevent*`, `ban*`, `restrict*`, `without`, etc.), and outline hierarchy classification SHALL keep `KV_INLINE` sibling items after `lastWasValueLine` at `currentGroupLevel` instead of nesting an extra level.

#### Scenario: Prohibition verb and sibling inline KV classification
- **WHEN** a source prohibition sentence is translated using `Prevent ...` or an inline `Label: Value` sibling follows a hanging group's value lines
- **THEN** polarity validation passes and the sibling `KV_INLINE` item stays at `currentGroupLevel`.
