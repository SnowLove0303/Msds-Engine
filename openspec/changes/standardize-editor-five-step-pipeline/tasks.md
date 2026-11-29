## 1. L2 Universal Unpacking & Spacing Normalization
- [x] 1.1 Add `unpackMultiSeqKvRow`, `unpackMultiColPackedRow`, `projectColonTextToTopologyRow`, and `≧/≦`/unit-spacing normalization in `web/src/context-universal-governor.js`.

## 2. Five-Step Editor Pipeline & User Preset Priority
- [x] 2.1 Prioritize `user-config-db.js` (`user_presets`) in `applyCompanyPreset` and implement `executeFiveStepEditorPipeline` in `web/src/template-editor.js`.
- [x] 2.2 Wire `msds_execute_editor_ops` in `web/src/mcp-server.js` and `targetTemplateId` priority in `web/src/production-orchestrator.js`.

## 3. Verification
- [x] 3.1 Add `web/tests/test_editor_five_step_pipeline.mjs` verifying universal unpacking, `user_presets` priority, and 5-step DOCX generation + fingerprint check.
- [x] 3.2 Run full test suite, `npm run lint --prefix web`, and `openspec validate standardize-editor-five-step-pipeline --strict`.
