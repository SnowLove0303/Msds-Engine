# l2-ooxml-pdf-acl-isolation Specification

## Purpose
Enforce read/write orthogonality in `ooxml-io`, cleanly separate pure L2 DOCX-to-PDF conversion from L3 source PDF/DOC normalization, eliminate global regex XML corruption and `pCount >= 10` heuristics, and externalize header/footer/border formatting rules to L1/EffectiveTopology.

## Requirements

### Requirement: Non-Destructive Read Paths & Externalized OOXML Policies (`[ISSUE-04]`, `[ISSUE-12]`, `[ISSUE-17]`)
`loadDocx()` and inspection helpers MUST preserve all source `<w:b>`, `<w:numPr>`, drawing nodes, and font sizes untouched; deprecated template-specific mutation helpers (`suppressOversizedRowHeights`, `formatSection9LabelCell`, legacy `renderFullWidthRow`) MUST NOT execute during core reads/writes or live inside purified L2 primitives; and header/footer replacement layouts, borders, placeholder tokens, and non-colon exceptions MUST consume injected L1 schemas and `EffectiveTopology`.

#### Scenario: Non-MSDS document load/save retains native headings, numbering, drawings, and double borders
- **WHEN** an ISO 17025 English calibration DOCX with `18pt` short headings, engineer signature images, `<w:numPr>` lists, and `double` outer borders passes through `loadDocx()`, generic session operations, and export with zero MSDS L1 overrides
- **THEN** zero `<w:numPr>` elements are stripped during read, headings are never shrunk from `18pt` to `12pt`, drawings are never labeled `'[象形图]'`, `'MATERIAL SAFETY DATA SHEET'` / `'-MSDS'` headers are never injected, and `double` borders remain intact.

---

### Requirement: L3 Boundary Isolation for Source Format Normalization & DOM-Safe PDF Export (`[ISSUE-14]`, `[ISSUE-19]`)
Source `.doc`/`.pdf` reverse conversion and table row recovery (`source-doc-normalizer.js`) MUST live strictly in an isolated L3 ACL module with L1-injectable column/pattern rules, balanced `tcW` widths across dynamic column counts, and preserved post-table prose paragraphs, while L2 `pdf-converter.js` MUST eliminate `pCount >= 10`, forced `vAlign="center"`, and cross-document negative lookahead regexes.

#### Scenario: PDF source extraction handles non-MSDS codes and multi-column tables cleanly
- **WHEN** a procurement BOM PDF containing `'Bracket 1000-01-2 Steel'`, 4-column tables, and trailing body paragraphs enters `normalizeWordBufferToDocx`
- **THEN** part codes are not forcibly split into 3 columns by hardcoded CAS regexes, trailing paragraphs remain outside the table, cell widths sum cleanly to table width, and `writer_pdf_import` fallback executes reliably if `pymupdf` fails.
