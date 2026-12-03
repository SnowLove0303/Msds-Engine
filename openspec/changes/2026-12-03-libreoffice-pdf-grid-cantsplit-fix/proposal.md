# Change: Normalize Temp DOCX Copy Before LibreOffice PDF Export

## Why
1. `[ISSUE-PDF-LO-01]`: When LibreOffice Writer exports DOCX files containing `<w:docGrid w:type="lines" w:linePitch="312"/>` and table paragraphs without `<w:snapToGrid w:val="0"/>`, it snaps 12pt lines to multiples of 312 dxa (jumping to 624 dxa double-spacing) and inflates a 7-page MSDS to 12 pages.
2. `[ISSUE-PDF-LO-02]`: Table data rows lacking `<w:cantSplit/>` get split mid-row across page breaks by LibreOffice (e.g., row `4.3` clipped at the bottom of page 4).

## What Changes
- **L3 ACL (`web/src/pdf-converter.js`)**: Before invoking `convertViaLibreOffice`, preprocess the temporary `.docx` copies in `tmpDir` via `normalizeDocxForLibreOfficePdf` (never modifying original `.docx` deliverables):
  - Remove `<w:docGrid .../>` `lines` snapping in `word/document.xml` and inject `<w:snapToGrid w:val="0"/>` on table cell paragraphs (`<w:pPr>`) when missing.
  - Inject `<w:cantSplit/>` on normal table rows (`<w:trPr>`) that do not already have it and contain fewer than 10 `<w:p>` elements (preserving flow across pages for huge multi-paragraph outline rows like Section 2).
- **Tests (`web/tests/test_pdf_source_normalization.mjs`)**: Verify `convertDocxToPdf` on `PU-1008_ZH_冠志.docx` produces `<= 8` pages when LibreOffice is used.
- **L2 Core**: Zero changes.
