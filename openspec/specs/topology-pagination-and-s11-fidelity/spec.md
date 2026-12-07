# topology-pagination-and-s11-fidelity Specification

## Purpose
Define L2 topology-layer anti-blank pagination primitives (seamless top-level block decomposition, LibreOffice-safe `keepNext` scoping, L1 visual-line `cantSplit` policy), true `<w:p>` multiline value rendering, and Stage 06 anti-recurrence gates (`PDF_HALF_PAGE_BLANK_RISK`, `SEQUENCED_SECTION_MISSING_NUMBERS`, `VALUE_CELL_MULTI_KV_UNBROKEN`) so half-page blanks, dropped section sequence numbers, and unbroken multi-KV value cells cannot recur across any MSDS/SDS deliverable.

## Requirements

### Requirement: Seamless Top-Level Block Decomposition for Full-Width Outline Tables
`web/src/topology-pagination-primitives.js` and `web/src/topology-matcher.js` **SHALL** decompose any `FULL_WIDTH_OUTLINE` section containing two or more top-level sequenced blocks (e.g., `2.1`, `2.2`, `2.3`, `2.4`, `2.5`) into separate table rows (`R1..Rk`), preserving seamless outer borders (`insideH="none"` between outline body rows) and `vAlign="top"`, when L1 `paginationPolicy.decomposeFullWidthOutlineByTopLevelSeq !== false`.

#### Scenario: Multi-block full-width outline flows across Page 1 without half-page blank
- **WHEN** a document contains a 5-block full-width outline section following Section 1 on Page 1
- **THEN** the engine emits 5 seamless table rows (`R1..R5`) beneath header row `R0` (`tblHeader`)
- **AND** Word/WPS flows the leading blocks onto the lower half of Page 1, eliminating the 60%+ Page 1 blank gap while preserving seamless outer table borders.

### Requirement: Visual-Line Topology Pagination Policy & Scoped `keepNext`
`web/src/topology-pagination-primitives.js`, `web/src/template-editor.js`, and `web/src/universal-editor-primitives.js` **SHALL** govern row splitting and heading cohesion purely via geometric visual-line estimation and L1 `paginationPolicy` (eliminating the forbidden `rowPCount >= 10` heuristic):
1. Header rows (`rowIndex === 0`) **SHALL** always retain `<w:cantSplit/>`, `<w:tblHeader/>`, and `<w:keepNext/>`;
2. Body rows (`rowIndex >= 1`) **SHALL** compute estimated visual line count across cells using cell width (`tcW`), font size, paragraph count, and line wrap; rows exceeding L1 `paginationPolicy.maxCantSplitVisualLines` (default `4`) **SHALL** omit `<w:cantSplit/>` so tall multi-paragraph cells split cleanly at paragraph boundaries across pages;
3. In `renderUniversalFullWidthRow`, `<w:keepNext/>` **SHALL** only be emitted on empty-value heading/sub-label paragraphs (no inline value after colon), never on inline-KV paragraphs that already carry their own value.

#### Scenario: Tall multi-paragraph KV row splits cleanly while short rows stay atomic
- **WHEN** a body row has 1–4 estimated visual lines
- **THEN** it retains `<w:cantSplit/>` so short entries do not tear mid-row;
- **WHEN** a body row has 5+ estimated visual lines (e.g., multi-substance toxicology row)
- **THEN** `<w:cantSplit/>` is omitted so Word/WPS breaks cleanly between paragraphs instead of leaving a half-page blank gap.

#### Scenario: Inline-KV sub-label does not chain `keepNext` to next sibling heading
- **WHEN** an outline paragraph is an inline KV (`Label: Value`)
- **THEN** `renderUniversalFullWidthRow` does NOT emit `<w:keepNext/>` on that paragraph, preventing unbreakable multi-group paragraph chains.

### Requirement: True Paragraph Materialization for Multiline Cell Values
`web/src/ooxml-io.js` (`replaceCellValueContent`) **SHALL** split `\n`-delimited value text into separate `<w:p>` paragraphs (preserving empty separator paragraphs for `\n\n` and cloning paragraph/run formatting cleanly) instead of collapsing all lines into a single `<w:p>` with `<w:br/>`.

#### Scenario: Multiline multi-substance value cell emits true OOXML paragraphs
- **WHEN** a 2-column KV cell value contains multiple lines (`\n`) and blank-line substance separators (`\n\n`)
- **THEN** `replaceCellValueContent` emits one `<w:p>` per line (including clean blank separator `<w:p>` between substances), enabling paragraph-level pagination and uniform left-aligned typography.

### Requirement: Stage 06 Anti-Recurrence Gates (PDF Blank Page, Sequenced Section Numbering & Unbroken Multi-KV Values)
`web/src/universal-mechanical-audit.js` **SHALL** enforce three generic anti-recurrence gates (zero business literals):
1. `PDF_HALF_PAGE_BLANK_RISK`: For every **non-final** PDF page, compute vertical body fill ratio from page text-block bounding boxes; if fill ratio is below L1 `paginationPolicy.minNonFinalPageFillRatio` (default `0.50`), report an audit error;
2. `SEQUENCED_SECTION_MISSING_NUMBERS`: When target template topology shows a section's 2-column KV body rows are sequenced (`>= 3` body rows starting with `S.\d+`), verify that the output DOCX's 2-column KV body rows in that section carry `S.\d+` sequence numbers (fail if `>= 3` 2-col KV rows exist and fewer than half are numbered);
3. `VALUE_CELL_MULTI_KV_UNBROKEN`: In 2-column KV value cells (`cellIndex === 1`), inspect each `<w:p>` paragraph with `countStructuredKvColonBoundaries(pText)`; if any single paragraph jams `>= 2` distinct `Key: Value` pairs without line breaks, report an audit error.

#### Scenario: Unnumbered S11 endpoints or jammed semicolon value paragraphs or 64% Page 1 blank are blocked
- **WHEN** an output DOCX drops `11.1..11.N` sequence numbers on a sequenced template section, or jams `物种：家兔；结果：无刺激；分类：无皮肤刺激` on one paragraph, or produces a PDF with a non-final page below 50% fill
- **THEN** Stage 06 mechanical audit fails with `SEQUENCED_SECTION_MISSING_NUMBERS`, `VALUE_CELL_MULTI_KV_UNBROKEN`, or `PDF_HALF_PAGE_BLANK_RISK`.
