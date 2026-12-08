# s3-sequence-preservation-and-s2-grounding-parity Specification

## Purpose
Ensure deterministic preservation of hierarchical subsection sequence numbers (`X.Y`) and cross-section migrated-row state across `Stage A -> Context 2 -> Stage B -> Topology Matcher` pipelines, and enforce symmetrical source-grounded verification for non-hazardous Section 2 hazard/H-code disclosures without brittle regex heuristics or false positives.

## Requirements

### Requirement: End-to-End Preservation of Item Sequence and Migrated Role Identity Across Stage A and Stage B
`UnifiedClassificationNode` serialization, Stage B restructure detection (`isRowSectionRestructuredByAgent`), row materialization (`materializeRestructuredRowItems`), non-restructured submission merge, and pre-grid header matching MUST preserve explicit `seq` metadata and `MIGRATED_TO_S2` role identity across CN and EN deliverables.

#### Scenario: Migrated trailing note in multi-column section does not trigger false restructure or erase sequence numbers
- **WHEN** a 3-column table section contains sequenced pre-grid items (`seq: "3.1"`, `seq: "3.2"`) and a cross-section migrated row (`role: "MIGRATED_TO_S2"`)
- **THEN** Stage A exports `seq: "3.1"`, `seq: "3.2"`, and `roleParamsKey: "MIGRATED_TO_S2"` in `unifiedNodes`
- **AND** Stage B `isRowSectionRestructuredByAgent` excludes migrated rows from `submittedBodyCount` so unchanged sections are not falsely marked restructured
- **AND** even if a pre-fix submission downgraded the migrated row to `VALUE_LINE` or omitted `node.seq`, Stage B preserves `MIGRATED_TO_S2` and recovers `seq` (`"3.1"`, `"3.2"`), rendering `3.1` and `3.2` consistently in both CN and EN deliverables without renumbering `3.2` down to `3.1`.

#### Scenario: Orthogonal blind domain section with sequenced KV rows and migrated note preserves structure cleanly
- **WHEN** a generic BOM specification section (`sectionNumber: 5`) carries `5.1 Scope`, `5.2 Parts list`, a 3-column grid, and a migrated note (`MIGRATED_TO_S2`)
- **THEN** Stage A -> Context 2 -> Stage B preserves `5.1` and `5.2` prefixes in both source and translated outputs without triggering false restructure.

---

### Requirement: Pre-Grid Sequenced Label Prefix Preservation
`compileTopologyOps` MUST preserve `preGridHeaderItem.seq` (`${seq}\t`) when emitting a `writeCell` operation on `reservedPreHdrRow` whenever the resolved label text does not already start with `\d+\.\d+`, while preserving explicit inline numbering (e.g., `"3.2 Ingredients"`).

#### Scenario: Pre-grid subheader with separate seq and un-prefixed label retains sequence number
- **WHEN** `preGridHeaderItem` has `seq: "3.2"` and `labelCn: "成分："` without an inline `3.2` prefix
- **THEN** the compiled `writeCell` operation writes `"3.2\t成分："`
- **AND** if `cellsEn[0]` already reads `"3.2 Ingredients"`, the existing `"3.2 Ingredients"` prefix is kept intact.

---

### Requirement: Source-Grounded Symmetrical Verification for Non-Hazardous Section 2 Disclosures
`lintSourceGrounding` (`[LINT-S2-01]` and `[LINT-S2-02]`) MUST validate non-hazardous product deliverables by comparing all H/EUH codes, product-level GHS classification statements, and line-anchored component disclosure blocks directly against Source Ground Truth (Source Section 2 + Section 3) rather than stripping hardcoded note phrases with unanchored `2.\d` boundaries.

#### Scenario: Non-hazardous mixture with S3 component neutralizer H-codes and percentage 2.0% passes grounding parity
- **WHEN** a non-hazardous product source carries S3 component neutralizer notes citing `< 2.0%` and `H226/H332/H312/H314/H335` migrated identically into CN S2 and EN S2
- **THEN** `[LINT-S2-01]` and `[LINT-S2-02]` recognize `2.0%` is not an outline heading and verify all EN/CN S2 H-codes match the source-grounded set `{H226, H332, H312, H314, H335}`, passing with 0 violations.

#### Scenario: Invented H-code or positive product-level GHS category fails `[LINT-S2-01]` even inside note phrasing
- **WHEN** EN S2 emits an H-code not present in the source (such as `H412` when source only has `H332`, or `H302`/`H314` when source has zero H-codes — even wrapped in `"Please note..."`) OR emits a positive product-level `GHS hazard category: Category 3`
- **THEN** `lintSourceGrounding` reports `[LINT-S2-01]` and returns `false`.
