# l2-topology-editor-ssot Specification

## Purpose
Purify `template-editor`, `universal-editor-primitives`, `template-topology-recognizer`, `topology-classification-schema`, `topology-matcher`, `recognition-engine`, and sibling L2 primitives via strict IoC (no DB imports), unified typography/tab/border/pagination SSOT, zero surface heuristics, and purified lock regions.

## Requirements

### Requirement: Strict L1 IoC, Buffer Topology Parity & Safe Cell/Tab Mechanics (`[ISSUE-13]`, `[ISSUE-14]`, `[ISSUE-16]`, `[ISSUE-21]`)
`template-editor.js` MUST fail closed when `l1ConfigProvider` is unregistered (with L4 entrypoints explicitly registering providers), extract topology identically for disk and in-memory DOCX buffers without `detectTemplateProfile`, detect language via explicit boolean/metadata rather than `.includes('en')`, preserve 3-column `w:vMerge` continuation cells cleanly, unify `<w:tabs>` handling across generator and validator, and consolidate typography projection + semantic recognition into single SSOT functions.

#### Scenario: In-memory `Calibri` template named `Contract_Document_CN.docx` with `vMerge` preserves columns and tabs cleanly
- **WHEN** `createWorkSession({ docxBuffer, templateName: 'Contract_Document_CN.docx' })` executes with an explicit `l1ConfigProvider`, 3-column vertically merged rows, and outline tabs
- **THEN** `templateName.includes('en')` does not flip language to English, full 9-layer topology is recognized from the buffer, zero `vMerge` empty continuation cells are deleted, and `validateTopologicalInvariants` passes cleanly alongside `applyGlobalTypographyProjection`.

---

### Requirement: Heuristic Elimination & Lock Purification (`[ISSUE-17]`, `[ISSUE-18]`)
L2 core (`universal-editor-primitives`, `topology-matcher`, `topology-classification-schema`, `template-topology-recognizer`, `recognition-engine`, `source-language-primitives`, `topology-border-primitives`, `topology-audit-primitives`, `topology-pagination-primitives`) MUST eliminate all sample-fitted blacklists (`4984` footer rewrite, `sz != '24'`, `'Times New Roman'`), business literals inside lock regions (`Other information`, `其他信息`, `(mm|min)`, GHS/CAS/`MIGRATED_TO_S2`/`OEL_ROW`/`COMPONENT_ROW`), `lang !== 'zh' && CJK` template label drops, and surface-feature guessing (`sz <= 20`, length+colon cutoffs, `40/4/20`), consuming L1 policies and structural prototypes (`hasExternalTitle`, `hasInlineValue`, `fontMetrics`, `headerFooterLayoutPolicy`, `formulaSuperSubRules`, `identitySlotPolicies`).

#### Scenario: Japanese medical device IFU and European ISO 9001 reports pass L2 recognition, matching, and editing untouched
- **WHEN** arbitrary L1 `ja` / `de` / non-MSDS schemas supply `ja` kanji headers, `1`-row external-titled tables, `'ISO 9001:2015'` headings, and `Calibri` `'M3 bolt'` data cells
- **THEN** `topology-matcher` preserves kanji headers and 1-row external-titled tables, `topology-classification-schema` computes tab stops without `sz <= 20`, `topology-pagination-primitives` binds `w:keepNext` strictly by structural `hasInlineValue`, and `'M3 bolt'` avoids erroneous `M³` superscripting.
