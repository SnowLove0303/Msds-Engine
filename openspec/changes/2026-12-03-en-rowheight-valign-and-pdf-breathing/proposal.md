# Change: Per-Role RowHeight/vAlign Topology Projection and LibreOffice PDF Breathing

## Why
1. `[ISSUE-EN-ROW-01]`: `web/src/template-editor.js` flattened all data rows (`rIdx >= 1`) to a single `stdRowHeightDxa`, ignoring `stylePrototypes[role].rowHeightDxa` (`265`/`258`/`244`/`285`) from the recognized template topology, skipped `rIdx = 0` (`SECTION_HEADER`) `vAlign="center"`, allowed `secTopoVAlign` to overwrite rows to `top`, and left paragraphs without `w:spacing` (`300`, `auto`).
2. `[ISSUE-PDF-LO-03]`: With `docGrid` snapping disabled for LibreOffice PDF export, templates with `tblCellMar top="0" bottom="0"` lost vertical breathing room in LibreOffice PDFs.

## What Changes
- **L2 (`web/src/template-editor.js`)**:
  - Project `trHeight` from `stylePrototypes[rowRole].rowHeightDxa` (fallback `stdRowHeightDxa`) instead of overwriting all rows with a single scalar.
  - Project `vAlign="center"` (or role `vAlign`) on `rIdx = 0` `SECTION_HEADER` and data cells, preventing `NONE`/`top` loss of vertical centering.
  - Ensure table cell paragraphs lacking `w:spacing` or having `< 260` `line` inherit the topology baseline `line="300" lineRule="auto"`.
- **L3 (`web/src/pdf-converter.js`)**:
  - In `normalizeDocxForLibreOfficePdf` (temp copy only), replace `w:top w:w="0"` / `w:bottom w:w="0"` inside `w:tblCellMar` with `45` dxa (`~2.25pt`) breathing padding and default missing `w:vAlign` to `center`.
