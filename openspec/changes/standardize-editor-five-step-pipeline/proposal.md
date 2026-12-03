# Change: Standardize Editor Five-Step Pipeline & Universal Unpacking

## Why
Comparing original sources against accepted deliverables (`F:\MSDS覆写` `OS-8000 / OS-8030 / OS-8501`) and tracing `Context1 -> Context2 -> topology-matcher -> template-editor -> final DOCX` reveals four high-leverage universal improvements needed for Object 4 (L2 Topology Slot + Editor Session):
1. **Universal Unpacking & Colon-to-KV Projection**: Multi-sequence packed KV rows (e.g., `9.5 / 9.6`, `14.3 / 14.4`), multi-record packed multi-column rows, and single-cell `Label: Value` rows targeted at `2_COL_KV` slots need pure structure-driven L2 unpack/projection helpers and unit/symbol spacing normalization (`≧ -> ≥`, `9.1外观 -> 9.1 外观`, `0.4mm -> 0.4 mm`).
2. **Formal Five-Step Editor Execution Contract**: `template-editor.js` and `mcp-server.js` (`msds_execute_editor_ops`) lack a unified five-step execution wrapper (`clear -> inject facts/presets -> reshape rows/cols -> project typography -> save & verify numeric/CAS fingerprints`).
3. **User Config DB Preset Priority in Editor & Orchestrator**: `applyCompanyPreset` in `web/src/template-editor.js` still queries legacy `msds-db.js` first instead of `user-config-db.js` (`user_presets`), and `production-orchestrator.js` should prefer `matchedPreset.targetTemplateId` before `matchedPreset.targetTemplate`.

## What Changes
- **Universal Unpacking & Normalization (`web/src/context-universal-governor.js`)**: Add `unpackMultiSeqKvRow`, `unpackMultiColPackedRow`, `projectColonTextToTopologyRow`, and enhance `sanitizeDegreeAndPunctuation` / `healTargetSpacing` for `≧/≦`, sequence-label spacing, and physical unit spacing.
- **Five-Step Editor Pipeline & Preset Wiring (`web/src/template-editor.js`, `web/src/mcp-server.js`, `web/src/production-orchestrator.js`)**:
  - Prioritize `user-config-db.js` (`getUserPresetById`, `listUserPresets`) in `applyCompanyPreset`.
  - Add `executeFiveStepEditorPipeline(session, { operations, context2, outputPath, typographyProfile })` enforcing the 5 steps + pre-save `verifyFactFingerprints(context2, sessionText)` check (surfaced in `msds_execute_editor_ops` result).
  - Prefer `matchedPreset.targetTemplateId || matchedPreset.targetTemplate` in `production-orchestrator.js`.
- **Verification (`web/tests/test_editor_five_step_pipeline.mjs`)**: Add dedicated unit/E2E tests covering universal unpacking, `user_presets` binding, 5-step execution, and fingerprint preservation.

## Impact
- Affected specs: `editor-five-step-pipeline`
- Affected code: `web/src/context-universal-governor.js`, `web/src/template-editor.js`, `web/src/mcp-server.js`, `web/src/production-orchestrator.js`, `web/tests/test_editor_five_step_pipeline.mjs` (new)
- Preserved as stable/unchanged: `web/src/recognition-engine.js`, `web/src/template-topology-recognizer.js`, `web/src/docx-engine.js`, `web/src/user-config-db.js`
