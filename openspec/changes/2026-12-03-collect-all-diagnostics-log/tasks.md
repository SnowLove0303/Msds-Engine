# Tasks: Collect-All Validation Diagnostics & Detailed Error Log

- [x] 1.1 Create `web/src/error-diagnostics.js` implementing generic Context 2 & topology diagnostic extraction, formatting, and `.log` writer (zero business hardcoding).
- [x] 1.2 Update `web/src/topology-matcher.js` (`compileTopologyOps`) to attach `diagnostics` and format itemized error details instead of count-only summaries.
- [x] 1.3 Update `web/src/production-orchestrator.js` to collect all Context 2 and per-(preset × language) compilation/execution errors in one pass, write `<DOC_ID>_error_diagnostics.log`, and throw unified detailed error.
- [x] 1.4 Add `web/tests/test_collect_all_diagnostics.mjs` and run `npm run lint`, `node tests/test_collect_all_diagnostics.mjs`, and `openspec validate --strict`.
