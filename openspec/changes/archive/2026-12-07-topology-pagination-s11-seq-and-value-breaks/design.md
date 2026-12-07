# Technical Design & Axiom 85 Universality Proof

## 1. Cohesive Module Architecture (Axiom 97 & `AGENTS.md` §4)
To avoid monolith stacking on `template-editor.js` / `topology-matcher.js` / `universal-mechanical-audit.js`, extract pure L2 geometric pagination & decomposition primitives into a dedicated zero-I/O module:
- **`web/src/topology-pagination-primitives.js`** (new cohesive L2 module):
  1. `splitOutlineLinesIntoTopLevelBlocks(lines, lineMetas)`: splits any sequenced full-width outline into top-level blocks (`hierarchyLevel === 0` or `/^\d+(?:\.\d+)+/`). Returns `[{ content, lineMetas, position: 'single' | 'first' | 'middle' | 'last' }]`.
  2. `estimateRowVisualLines(trNode, { defaultColWidthDxa, defaultFontSizeHalfPt })`: inspects actual `<w:tc>` widths, `<w:p>` paragraphs, `<w:br/>` breaks, and CJK/ASCII character widths to estimate exact visual line height of any table row.
  3. `shouldApplyRowCantSplit(trNode, { rowIndex, maxCantSplitVisualLines = 4 })`: returns `true` for `rowIndex === 0` or rows with `estimatedVisualLines <= maxCantSplitVisualLines`, and `false` for tall multi-line body rows (replacing forbidden `rowPCount >= 10`).
  4. `isEmptyHeadingParagraph(trimmedText, roleKey, lineMeta)`: pure structural predicate returning `true` ONLY when an outline heading/sub-label carries no inline value (so `<w:keepNext/>` never chains inline-KV rows into unbreakable blocks).

## 2. Targeted Wiring in Existing Modules
1. **`web/src/topology-matcher.js` (`FULL_WIDTH_OUTLINE` branch, lines 248–263)**:
   - Calls `splitOutlineLinesIntoTopLevelBlocks`. When `blocks.length >= 2` and `options.userPolicy?.paginationPolicy?.decomposeFullWidthOutlineByTopLevelSeq !== false`:
     - Ensures `1 + blocks.length` rows exist (cloning `R1` via `insertRowAfter` if template has fewer rows, or deleting excess rows `> blocks.length` if template has more);
     - Emits `morphToFullWidth` for each row `1..blocks.length` with `isFullWidthOutline: true`, its slice of `lineMetas`, and `seamlessOutlinePosition: 'first' | 'middle' | 'last'`.
2. **`web/src/universal-editor-primitives.js` (`renderUniversalFullWidthRow`)**:
   - Uses `isEmptyHeadingParagraph` to scope `<w:keepNext/>` strictly to empty-value headings;
   - Sets `<w:vAlign w:val="top"/>` on full-width outline cells (`tcPr`) so Word/WPS never stalls pagination on vertically centered multi-paragraph cells;
   - Applies seamless horizontal borders when `options.seamlessOutlinePosition` is set (`first`: keep top, `bottom="none"`; `middle`: `top="none"`, `bottom="none"`; `last`: `top="none"`, keep bottom).
3. **`web/src/ooxml-io.js` (`replaceCellValueContent`)**:
   - When `valStr` contains `\n` and cell is a value cell (not inline-label cell with `labelNodes.length > 0` in the same paragraph), splits `valStr.split('\n')` into separate `<w:p>` elements, cloning `destinationParagraph`'s `<w:pPr>` and `destinationRun`'s `<w:rPr>` for each line (preserving blank separator `<w:p>` for `\n\n`), and updates `cell.paragraphs`.
   - Zero regression for single-line values or mixed label+value paragraphs!
4. **`web/src/template-editor.js` (`applyTopologyTypographyLock` lines 2377–2395)**:
   - Replaces `rowPCount >= 10` with `shouldApplyRowCantSplit(bTr, { rowIndex: bIdx, maxCantSplitVisualLines })` consuming L1 `paginationPolicy.maxCantSplitVisualLines` (default `4`).
5. **`web/src/universal-mechanical-audit.js`**:
   - Line 851: when `isOutlineSec` is true and `lineNodes` filtered by `rowIndex` is empty (because `FULL_WIDTH_OUTLINE` was decomposed across `R1..Rk`), fall back to all `gridType === 'full_width'` `declaredNodes` so every decomposed outline row is still 100% audited!
   - Add `SEQUENCED_SECTION_MISSING_NUMBERS` check in `auditStructureAndLayoutHealth` (comparing `targetTopology` sequenced 2-col sections against output DOCX 2-col KV rows);
   - Add `VALUE_CELL_MULTI_KV_UNBROKEN` check in `auditStructureAndLayoutHealth` using SSOT `countStructuredKvColonBoundaries` on 2-col KV value-cell paragraphs;
   - Enhance `auditPdfDeliverables` with non-final page body fill inspection (`PDF_HALF_PAGE_BLANK_RISK`) using `pdftotext -bbox` (available in Docker Linux runner) or `pymupdf` (Windows host fallback), honoring L1 `paginationPolicy.minNonFinalPageFillRatio` (default `0.50`) and strictly exempting the final page.

## 3. Axiom 85 4-Part Proof & Q3 `if` FP/FN Probes
- **De-fixture**: Every primitive operates purely on OOXML geometry (`tcW`, `<w:p>`, `<w:tr>`), sequence prefixes (`\d+\.\d+`), colon boundaries, and PDF page bounding boxes — zero product/section/term hardcoding.
- **Orthogonal Scenarios (>= 2)**:
  1. `PA-4821A` (multi-substance S11 `11.1–11.17` + S2 `2.1–2.5` Page 1 flow);
  2. `PU-218A` (single-substance S11 `11.1–11.10` + 40-line S2 Page 1 flow).
- **FP/FN Probes**:
  - `PDF_HALF_PAGE_BLANK_RISK`: Final page explicitly exempted (0 FP on S16 ending pages); Page 1 at 36.1% fill caught immediately (0 FN).
  - `SEQUENCED_SECTION_MISSING_NUMBERS`: S1 (`1.1..1.3` with unnumbered child rows `中文名称`, `供应商名称`) — counts top-level numbered ratio or requires `>= 1` numbered row when template has `>= 3` sequenced rows (`S1` has 3 numbered rows -> 0 FP; S11 with 0 numbered rows across 17 endpoints -> caught! Wait: let's check S8 too: S8 template has `8.1`, `8.2` = 2 numbered rows < 3, so `>= 3` template sequenced rows cleanly distinguishes `S4/S5/S6/S9/S10/S11/S12/S14` without ever false-positiving on `S1`/`S8`/`S13`/`S15`! And requiring `outSeqCount === 0` when `outTwoColCount >= 3` or `outSeqCount < Math.ceil(outTwoColCount * 0.5)` on sections where template itself has `tplSeqRatio >= 0.7` guarantees 0 FP on S1/S8 and 0 FN on S11!).
  - `VALUE_CELL_MULTI_KV_UNBROKEN`: Uses `countStructuredKvColonBoundaries` (excludes `1:10` ratios and URLs -> 0 FP on `9.3 pH 6-8 (按1:10...)` and normal sentences; catches `物种：家兔；结果：无刺激；分类：无皮肤刺激` -> 0 FN).
