# Tasks: Universal Fixes for Split Metadata, Multi-Col Sync & Audit, and Unit Boundary

- [x] 1.1 Preserve `hasSplitParts` and split value metadata during `ctx2Structured.unifiedNodes` rebuild, and sync non-`FULL_WIDTH_STRUCTURED` classification edits from `activeSubmission` to `ctx2Structured.sections[].items` in `web/src/production-orchestrator.js` (`[ISSUE-01]`, `[ISSUE-03]`).
- [x] 1.2 Harden 3+ column `TABLE_HEADER` vs `DATA_ROW` recognition in `web/src/template-topology-recognizer.js` (`[ISSUE-03]`).
- [x] 1.3 Add generic multi-column data row count conservation audit (`MULTI_COL_DATA_ROW_LOSS`) in `web/src/universal-mechanical-audit.js` (`[ISSUE-03]`).
- [x] 1.4 Tighten bare `C -> °C` normalization regex to exclude alphanumeric/hyphenated model codes in `web/src/context-governor.js` and `web/src/production-orchestrator.js` (`[ISSUE-04]`).
- [x] 1.5 Update Kit docs (`README_FOR_AGENT.md`, `Kit/skill/SKILL.md`, `.agents/skills/msds-studio/SKILL.md`) for `1:N` node-split translation key coupling (`[ISSUE-02]`).
- [x] 1.6 Add unit tests (`web/tests/test_universal_fixes_pu202c.mjs`), run `npm run lint`, `npm run test:smoke`, `openspec validate --strict`, rebuild Kit zip, update Docker container, and push `msds-engine-v3.0` / `main`.
