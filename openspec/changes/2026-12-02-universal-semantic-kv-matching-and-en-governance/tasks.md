# Tasks

- [x] 1. Fix `[ISSUE-01]` `[ISSUE-02]` `[ISSUE-03]`: Refactor `compileTopologyOps` in `web/src/topology-matcher.js` to run semantic-anchor matching before positional slot reuse, pass `isSemanticMatch` to `resolveCell0Label`, reject CJK/dirty `rawTplLabel` in non-ZH mode, and normalize `c0` whitespace/newlines.
- [x] 2. Fix `[ISSUE-05]`: Strip stray `\r` in `web/src/context-universal-governor.js` (`healTargetSpacing`) and `web/src/context-governor.js` (`sanitizeDegreeAndPunctuation`).
- [x] 3. Fix `[ISSUE-04]`: Unify `SEQ_NUM` font/size with `LABEL` in `web/src/template-editor.js` (`applyTopologyTypographyLock`) when `seqFontSize`/`seqAsciiFontFamily` would split style within the same cell.
- [x] 4. Fix `[ISSUE-06]`: Add `CJK_LEAKAGE_IN_NON_ZH_DELIVERABLE` (`ERROR`) and `LABEL_VALUE_SEMANTIC_MISMATCH` (`ERROR`) to `web/src/universal-mechanical-audit.js`.
- [x] 5. Regenerate `PU-1004` Guanzhi EN (`PU-1004_EN_Guanzhi.docx/.pdf`) & Guocai EN (`PU-1004_EN_Guocai.docx/.pdf`) using WPS COM (`MSDS_PDF_FORCE_COM=1`) and run full 16-section audit (`0 ERROR`).
- [x] 6. Run `lint`, `test_universal_mechanical_audit.mjs`, `test_zero_hardcoding_e2e.mjs`, `test_universal_full_width_and_subscript.mjs`, `build`, `openspec validate --all --strict`, and `/ortho-audit`.
