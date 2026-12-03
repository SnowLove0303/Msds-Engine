# Change: Universal Semantic KV Matching, Dirty-Template Guard & EN Governance

## 1. Problem Ledger (1:1 Tracking)
- **[ISSUE-01]**: Blind positional/sequence zipping in `compileTopologyOps` (`preserveSourceOrder !== false` / `tplCursor++`) combined with `preserveTemplateMatchedLabels` caused 10+ rows in Guanzhi EN S8 & S9 and Guocai EN S11/S12 to keep unrelated template labels while injecting shifted source values.
- **[ISSUE-02]**: In Guocai EN S1 (`PEA-4139_MSDS_EN_国彩.docx`), template numbering (`1.2 Category / 1.3 Use / 1.4 Supplier`) differs from source (`1.2 Use / 1.3 Supplier`). Raw-sequence matching overrode semantic anchor matching, scrambling S1 rows and bypassing supplier preset replacement.
- **[ISSUE-03]**: Dirty template `cell0` text (e.g., Guocai EN S8 `Hand protection:\t喷涂过程中要求有呼吸防护设备。`, S9 `9.18\tDecomposition\n temperature:`) leaked CJK and internal newlines into non-ZH deliverables via `resolveCell0Label`.
- **[ISSUE-04]**: In `PEA-4139_MSDS_EN_国彩.docx`, `seqFontSize` (`21`) and `seqAsciiFontFamily` (`Times New Roman`) diverged from `labelFontSize`/`valueFontSize` (`24`, `宋体`), splitting font/size inside the same cell.
- **[ISSUE-05]**: Stray `\r` characters survived into EN S13 (`"regulations.\r // Disposal..."`).
- **[ISSUE-06]**: `universal-mechanical-audit.js` lacked L2 `ERROR` gates for (a) non-ZH CJK leakage and (b) output `cell0` vs Context 2 semantic label mismatch.

## 2. Architecture Ledger (L1 / L2 / L3)
- **L1 (`user_config.db`)**: No business literals in L2; EN language/preset policies & templates live in L1.
- **L2 (`topology-matcher.js`, `template-editor.js`, `context-universal-governor.js`, `universal-mechanical-audit.js`)**:
  - Universal two-phase KV matching: Semantic Anchor (`normAnchor`) ALWAYS precedes positional/unused-slot reuse; non-semantic slot reuse MUST overwrite `cell0` with Context 2's target-language label (`seqPrefixLabel`), never keeping unrelated template labels.
  - `resolveCell0Label` rejects `rawTplLabel` if `lang !== 'zh'` and `rawTplLabel` contains CJK, or if `!isSemanticMatch`; normalizes whitespace/newlines to single space.
  - `SEQ_NUM` run style inherits `profile.labelFontSize` & `profile.asciiFontFamily` when `seqFontSize` diverges from `labelFontSize` under `unifySeqTypography` or uniform-cell rule.
  - Mechanical audit enforces `CJK_LEAKAGE_IN_NON_ZH_DELIVERABLE` (`ERROR`) and `LABEL_VALUE_SEMANTIC_MISMATCH` (`ERROR`).
- **L3 (`context-governor.js` / `healTargetSpacing`)**: Strips stray `\r` during boundary text normalization.
