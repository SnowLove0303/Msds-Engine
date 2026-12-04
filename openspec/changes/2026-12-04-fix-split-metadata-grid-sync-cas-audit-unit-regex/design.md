# Design: Universal Fixes for Split Metadata, Multi-Col Sync & Audit, and Unit Boundary

## 1. Split-Node Metadata Preservation (`[ISSUE-01]`)
In `web/src/production-orchestrator.js`, when `ctx2Structured.unifiedNodes` is reconstructed from `ctx2Structured.sections`:
- Preserve `hasSplitParts`, `labelText`, `valueText`, `valueCn`, `valueEn`, and `valueRole` on full-width line nodes and non-full-width items whenever present on the source line/item.

## 2. Multi-Column Header Recognition, Submission Sync & Row Conservation (`[ISSUE-03]`)
- **Recognition (`web/src/template-topology-recognizer.js`)**: In `totalCols >= 3`, only classify as `TABLE_HEADER` when `styleProto?.tblHeader === true`, OR when `(bold || non-auto shadingFill)` AND the row does NOT contain CAS (`\b\d{2,7}-\d{2}-\d\b`) or numeric percentage/concentration patterns in trailing columns (and is not a highlighted data row).
- **Submission Sync (`web/src/production-orchestrator.js`)**: When `activeSubmission?.sections` (or `activeSubmission?.unifiedNodes`) is applied, in addition to `FULL_WIDTH_STRUCTURED`, match non-full-width submitted nodes to `ctx2Structured.sections[s].items` by `rowIndex` (or normalized `textCn`/`cellsCn`) and propagate `role` / `roleParamsKey` / `hierarchyLevel` / `boldLabel` / `boldValue`. When a submitted multi-col node is corrected from `TABLE_HEADER` to `DATA_ROW` / `COMPONENT_ROW` / `MULTI_COL_DATA`, map `item.role` to `COMPONENT_ROW` (if 3+ cells with CAS) or `MULTI_COL_DATA`.
- **Stage 06 Conservation Audit (`web/src/universal-mechanical-audit.js`)**: In `auditStructureAndLayoutHealth`, for each section compare expected multi-col data rows in `ctx2Structured.sections[sNum].items` (`role` in `COMPONENT_ROW`, `OEL_ROW`, `MULTI_COL_DATA` with non-empty cells) against rendered 3+ col data rows in `oSec.rows` (excluding `TABLE_HEADER`). Emit `ERROR` (`MULTI_COL_DATA_ROW_LOSS`) if rendered < expected.

## 3. Alphanumeric Model/Code-Safe Celsius Normalization (`[ISSUE-04]`)
In `web/src/context-governor.js` and `web/src/production-orchestrator.js`, replace `/(\d+)\s*C\b/g` with `/(?<![A-Za-z0-9_/])(?<![A-Za-z0-9]-)(\d+(?:\.\d+)?)\s*C\b/g` so `PU-202C`, `PU202C`, `A-100C` remain intact while `-20C`, `100C`, `100 C` normalize to `°C`.
