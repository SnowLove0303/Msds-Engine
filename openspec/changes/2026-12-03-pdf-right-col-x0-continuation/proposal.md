# Change: Preserve PDF Right-Column Continuation Lines via Physical X0 Geometry

## Why
When PyMuPDF `find_tables()` extracts borderless two-column PDF tables, `t.extract()` discards each line's physical `x0` coordinate and flattens multi-line cells into plain `\n`-delimited text. Downstream `isNewLogicalTableLine` in `web/src/pdf-converter.js` splits whenever the previous line ends with sentence-ending punctuation (`。；;！!？?`), turning right-column continuation paragraphs (such as in Sections 5, 6, 7, and 14) into standalone single-column `<w:gridSpan>` rows, which `msds-source-semantic-adapter.js` then classifies as `EXPLANATION` (`说明行`).

## What Changes
- **L3 ACL (`web/src/pdf-converter.js`)**:
  - Extract per-line physical `x0` coordinates from PyMuPDF `page.get_text("dict")` alongside table/paragraph extraction.
  - In `healAndExpandTableRows`, dynamically derive the table's label-column baseline `x0` and column-gap threshold from the extracted lines/page width.
  - Keep right-column-aligned continuation lines (without new numbered-label/colon-label/P-code/CAS prefixes) inside the preceding 2-column row's right cell (`\n` -> separate `<w:p>` after sentence-ending punctuation; `joinWrappedLine` for mid-sentence wraps) instead of emitting standalone single-column rows.
- **Tests (`web/tests/test_pdf_source_normalization.mjs`)**:
  - Assert that `PU-1008` converted DOCX keeps S5 (`5.3`/`5.4`), S6 (`6.1`), S7 (`7.1`), and S14 (`14.4`) continuation paragraphs inside their 2-column right cells without `<w:gridSpan>` standalone rows.
- **L2 Core**: Zero changes.
