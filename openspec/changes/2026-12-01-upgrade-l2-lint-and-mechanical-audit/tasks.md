# Tasks

- [x] 1. Upgrade `web/scripts/lint_code_invariants.mjs` and `web/scripts/lint_blocklist.json` with `template-editor.js` pure-layer coverage, `LINT-L2-NO-SECTION-HARDCODE` extension, `LINT-L2-NO-MAGIC-LAYOUT`, and `LINT-L2-NO-HARDCODED-LOCALE`.
- [x] 2. Upgrade `web/src/universal-mechanical-audit.js` with `auditStructureAndLayoutHealth` (`STRUCT_ORPHAN_SUBLABEL_UNSTYLED`, `STRUCT_GRID_ALIGN_DRIFT`, `LAYOUT_EXCESSIVE_ROW_HEIGHT`, `LAYOUT_WRAP_RISK`, `LAYOUT_HEADER_SPLIT_RISK`) and wire it into `auditDocxDeliverables`.
- [x] 3. Add unit tests in `web/tests/test_universal_mechanical_audit.mjs` covering positive catches and multi-paragraph/atLeast exemptions.
- [x] 4. Run `npm run lint`, `test_universal_mechanical_audit.mjs`, `test_zero_hardcoding_e2e.mjs`, `npm run build`, and `run_pa4902_v19.mjs` to verify 0 regressions.
