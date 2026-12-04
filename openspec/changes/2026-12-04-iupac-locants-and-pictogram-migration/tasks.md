# Tasks: Exempt IUPAC Locants & Wire GHS Pictogram Migration

- [x] 1.1 Exempt IUPAC chemical-name locant digits in `auditBilingualSegmentFidelity` (`web/src/context-universal-governor.js`).
- [x] 1.2 Add default `mediaSlotRules` in `web/src/user-config-db.js`, preload `session.sourceEngine` in `executeEditorOps`, share drawing extraction in `morphToFullWidth` (`web/src/template-editor.js`), and render `{ isDrawing: true }` via `transferDrawingNodesToParagraph` in `web/src/universal-editor-primitives.js`.
- [x] 1.3 Add `word/media/*` conservation tracking in `web/src/audit/four-layer-content-audit.js` (`PROP-01`).
- [x] 1.4 Add unit tests (`web/tests/test_iupac_and_pictogram_migration.mjs`), update `MSDS_Agent_Issues_And_Mistakes_Log.md`, run `npm run lint`, `npm run test:smoke --prefix web`, `openspec validate --strict`, rebuild Kit zip & Docker, and push.
