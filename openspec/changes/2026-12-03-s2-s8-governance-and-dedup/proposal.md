# Change: Universal S2 Parent Dedup, Value Preservation, and S8 Right-Column Standard Code Placement

## Why
1. In `web/src/pdf-converter.js`, a regex guard (`/^[A-Z]{2,}\/?[A-Z]*\s+\d+/`) blocked right-column-aligned standard codes (such as `EN 374-3` in Section 8, physically aligned at `x0 = 235.2` on the same row as `防护手套的合适材料：`) from entering `prevRow[1]`, turning them into standalone `<w:gridSpan>` rows (`EXPLANATION`) at the bottom of Section 8.
2. In `web/src/context-universal-governor.js` (`applyLabelMappingsAndParentRestore`) and `web/src/context-governor.js` (`s2Mappings`), parent-group restoration could emit duplicate parent headers (e.g. `危险性说明` repeated 3 times), duplicate negation values (`未被分类`), or drop values when remapping sub-labels.
3. Source-adhesion cases like `象形图：无危险的象形图警示性说明：` are governed at the L1 user policy / Context 2 Agent governance layer (`象形图：无` + sibling `警示性说明：`).

## What Changes
- **L3 ACL (`web/src/pdf-converter.js`, `web/tests/test_pdf_source_normalization.mjs`)**: Allow `isRightColAligned` lines into `prevRow[1]` when `prevRow[1]` is empty; add assertion for `防护手套的合适材料：` + `EN 374-3`.
- **L2 Core (`web/src/context-universal-governor.js`, `web/src/context-governor.js`)**: Deduplicate consecutive/already-present `parentGroup` headers via normalized key comparison (ignoring optional `^\d+\.\d+` prefix) and preserve `: value` payloads across label remapping. Zero business literals.
- **L1 / Context 2 Governance**: Cleanly split `象形图：无` and `警示性说明：` in `PU-1008` Context 2 and verify all 8 deliverables.
