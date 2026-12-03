## ADDED Requirements

### Requirement: Per-Role Topology RowHeight and Vertical Alignment Projection
The template editor MUST project `w:trHeight` and `w:vAlign` from the recognized template topology's per-role `stylePrototypes` (including `SECTION_HEADER` at `rIdx = 0` and baseline paragraph `line="300"`) rather than flattening all rows to a single scalar height or omitting header `vAlign`.

#### Scenario: EN MSDS rendered through LibreOffice PDF
- **WHEN** `template-editor.js` projects topology styles and `pdf-converter.js` normalizes a temp `.docx` copy for LibreOffice
- **THEN** `SECTION_HEADER` and data rows SHALL preserve vertical centering (`vAlign="center"`) and comfortable breathing space without reverting to 12-page double-spacing.
