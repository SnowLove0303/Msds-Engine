## ADDED Requirements

### Requirement: Split-Node Metadata Preservation on UnifiedNodes Rebuild
When `production-orchestrator.js` reconstructs `ctx2Structured.unifiedNodes` from `ctx2Structured.sections`, it SHALL preserve `hasSplitParts`, `labelText`, `valueText`, `valueCn`, `valueEn`, and `valueRole` on split nodes so Stage 06 audit retains split-value matching capability.

#### Scenario: Active submission rebuilds unifiedNodes with split nodes
- **WHEN** `activeSubmission.sections` triggers reconstruction of `ctx2Structured.unifiedNodes`
- **THEN** split nodes retain `hasSplitParts: true` and `valueCn`/`valueEn`/`valueText`, preventing false `EXPLANATION` (`0 dxa`) mismatches.

### Requirement: Non-Full-Width Classification Sync and Multi-Col Header/Row Conservation
The engine SHALL:
1. Classify 3+ column rows in `template-topology-recognizer.js` as `DATA_ROW` (not `TABLE_HEADER`) when trailing columns contain CAS or numeric/percentage data patterns unless `tblHeader` is explicitly set;
2. Propagate non-`FULL_WIDTH_STRUCTURED` role/hierarchy edits from `activeSubmission` into `ctx2Structured.sections[].items`;
3. Fail Stage 06 (`MULTI_COL_DATA_ROW_LOSS`) whenever rendered multi-column data rows in a section are fewer than expected multi-column data rows in `ctx2Structured.sections[].items`.

#### Scenario: Bold hazardous component row and Agent role correction
- **WHEN** a 3-column component row has bold formatting or is corrected from `TABLE_HEADER` to `DATA_ROW` in `classification.json`
- **THEN** the row is emitted as `COMPONENT_ROW`/`MULTI_COL_DATA` in all deliverables, and any dropped data row is caught by Stage 06.

### Requirement: Model-Code-Safe Celsius Normalization
Bare `C` to `°C` unit normalization in `context-governor.js` and `production-orchestrator.js` SHALL NOT alter alphanumeric or hyphenated model/code identifiers (such as `PU-202C` or `A100C`).

#### Scenario: Product model ending with digits and C
- **WHEN** Section 1 or text fields contain `PU-202C` alongside genuine temperatures like `100C` or `-20C`
- **THEN** `PU-202C` remains `PU-202C` while `100C` and `-20C` normalize to `100 °C` and `-20 °C`.
