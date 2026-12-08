# universal-grid-outline-isolation-and-grounding-parity Specification

## Purpose
Isolate Section 2 pre-outline policy rules from multi-column component grids via declarative L1 geometry predicates, allow explicit Agent row-restructure overrides over stale mechanical `FULL_WIDTH_STRUCTURED` blocks, enforce single-emission parent buckets in outline governance, and normalize equivalent physical unit symbols in bidirectional source grounding lint.

## Requirements

### Requirement: Structural Isolation of Pre-Outline Policies from Multi-Column Grids
`matchPolicyCondition` MUST evaluate declarative structural and section-scope predicates (`excludeMultiCol`, `maxCellCount`, `allowedSections`) without embedded domain or section literals, and section governance MUST supply section number and tabular geometry metadata (`sectionNumber`, `cellCount`, `hasMultiCol`) when discovering `pre_outline` policies so multi-column tables cannot collapse into single-column outlines solely due to footnote keywords.

#### Scenario: Multi-column ingredient table with GHS note preserves 3-column table structure
- **WHEN** a source document contains a 3-column Section 3 ingredient table whose merged trailing footnote mentions `"GHS"`
- **THEN** `discoverMatchingPolicies('pre_outline', ...)` skips `msds_s2_outline_sanitize_and_normalize` because `hasMultiCol === true`, `cellCount > 2`, and `sectionNumber === 3` is outside `allowedSections`
- **AND** `buildStructuredContext2` routes the section to multi-column component parsing (`TABLE_HEADER` + split `COMPONENT_ROW`s + `MIGRATED_TO_S2`), preserving all components, CAS numbers, and concentrations.

#### Scenario: Orthogonal blind non-MSDS 3-column specification table with outline keyword footnote
- **WHEN** an arbitrary BOM/specification section (`sectionNumber: 5`, `hasMultiCol: true`, `cellCount: 3`) carries a footnote mentioning `"Precautionary statements"` under a cloned L1 schema with `excludeMultiCol: true`
- **THEN** `pre_outline` outline sanitization is bypassed purely from tabular geometry (`hasMultiCol`, `cellCount`) with zero code changes.

---

### Requirement: Explicit Agent Row-Restructure Override over Stale FULL_WIDTH_STRUCTURED
Orchestration MUST allow an explicit Agent `unifiedNodes` row-table restructure submission (`restructuredSections`, `restructuredByAgent: true`, or submitted multi-column `cellsCn`/`cellsEn` rows when no `full_width` `lineIndex` edits were supplied) to replace a mechanically generated `FULL_WIDTH_STRUCTURED` item via `materializeRestructuredRowItems`, while leaving standard un-restructured outline sections (`fwSubNodes.length > 0`) untouched.

#### Scenario: Agent submits restructured row nodes replacing mechanical FULL_WIDTH_STRUCTURED block
- **WHEN** mechanical preprocessing emitted a `FULL_WIDTH_STRUCTURED` item for a section and the Agent submits no line-based `sections[s]` edits (`fwSubNodes.length === 0`) alongside explicit row nodes in `unifiedNodes[s]` marked `restructuredByAgent: true`
- **THEN** `shouldAllowRowRestructureOverride` authorizes row materialization and replaces the stale `FULL_WIDTH_STRUCTURED` block with the submitted `2_COL_KV` / `3_COL_TABLE` items.

#### Scenario: Normal outline section edits still preserve FULL_WIDTH_STRUCTURED overlay
- **WHEN** an Agent reviews and submits line-level `sections[2]` outline edits (`fwSubNodes.length > 0`) with untouched `unifiedNodes[2]` header metadata
- **THEN** `shouldAllowRowRestructureOverride` returns `false` and the section continues rendering through `fw.lines` overlay.

---

### Requirement: Idempotent Single-Parent Emission Within Grouped Outline Buckets
Grouped outline bucket assembly in `buildStructuredContext2` MUST emit each top-level bucket's standalone parent heading at most once regardless of repeated or out-of-order sub-label transitions inside the source text, while preserving any parent heading that carries an inline non-empty value.

#### Scenario: Out-of-order sub-labels emit single non-duplicated 2.3 and 2.4 parent headings
- **WHEN** a Section 2 source places sub-labels belonging to bucket `2.3` (`物理化学危险：`) after bucket `2.4` (`安全存储：`), or splits `事故响应：` before `安全存储：`, causing label-mapping restoration to re-insert intermediate `2.3` / `2.4` headings
- **THEN** `emitBucket(bKey)` outputs `2.3 危险性说明` once and `2.4 防范说明` once without mid-bucket duplicate parent headers.

---

### Requirement: Unit-Symbol Equivalence in Source Grounding Lint
`lintSourceGrounding` MUST normalize equivalent metric/temperature Unicode representations (`℃`/`° C` -> `°C`, `mPa·s` -> `mPa.s`, `g/cm³` -> `g/cm3`) identically across extracted source tokens and deliverable text before `[LINT-S9-02]` comparison while still failing on genuine numeric discrepancies.

#### Scenario: Equivalent 65℃ source vs 65 °C deliverable passes while numeric drift fails
- **WHEN** a source document reports `65℃` or `95℃` and the CN deliverable renders `65 °C` or `95 °C`
- **THEN** `[LINT-S9-02]` passes with 0 violations
- **AND** changing deliverable text to `70 °C` still triggers `[LINT-S9-02]` failure.
