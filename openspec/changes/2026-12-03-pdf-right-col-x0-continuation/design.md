# Design: Universal X0-Aware Right-Column Continuation in L3 PDF Converter

1. **Coordinate Extraction (Python / PyMuPDF)**:
   - On each page, extract all text lines via `page.get_text("dict")` as `{ x0, y0, x1, y1, text }`.
   - For each table cell or `para` block, match each non-empty line to its corresponding page line `x0` (matching normalized text in reading order) and attach `lineX0s` alongside `rows`, plus `pageWidth` for scale-independent column gap computation.
2. **Dynamic Geometry Derivation (JS)**:
   - Compute `labelX0` as the minimum/modal `x0` among lines with `^\d+\.\d+` or colon-label prefixes in the table (fallback: minimum `x0` in the table).
   - Compute `rightColThreshold` dynamically from observed multi-span/2-col value `x0` or `labelX0 + Math.max(80, pageWidth * 0.15)` (zero hardcoded magic layout numbers).
3. **Merge vs Split Decision**:
   - If `u.isSingle` has `x0 >= rightColThreshold` AND `prevRow.length >= 2` AND `line` is not a new logical label/header/P-code/CAS row:
     - If `prevText` ends with sentence-ending punctuation (`/[。；;！!？?]$/`), append `\n${line}` to `prevRow[prevNonEmptyIdx]` so `buildParagraphXml` emits a clean second `<w:p>` inside the same right-hand `<w:tc>`.
     - Otherwise, join with `joinWrappedLine(prevText, line)`.
