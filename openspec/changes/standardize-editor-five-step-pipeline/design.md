# Design: Editor Five-Step Pipeline & Universal Unpacking

## Decisions
1. **Pure Structure-Driven Unpacking (`web/src/context-universal-governor.js`)**:
   - `unpackMultiSeqKvRow(labelCell, valueCell)`: Splits when `labelCell` has >=2 `\d+\.\d+` prefixes and `valueCell` has matching line/whitespace segments.
   - `unpackMultiColPackedRow(cells)`: Uses the column with validated CAS/numeric anchor count `N >= 2` to split multi-record packed rows into `N` clean rows.
   - `projectColonTextToTopologyRow(text, targetGridType)`: When `targetGridType === '2_COL_KV'`, splits single-cell `Label: Value` on the first colon (`:` / `：`).
2. **Five-Step Editor Pipeline (`web/src/template-editor.js`)**:
   - `executeFiveStepEditorPipeline(session, { operations, context2, outputPath, typographyProfile })`:
     1. **Clear**: Ensure `clearTemplateValues` / `clearSectionValues` runs first if not already in `operations`.
     2. **Inject**: Execute value/preset write operations (`writeCell`, `writeFullWidth`, `applyPreset`, etc.).
     3. **Reshape**: Execute structural row/column/merge/prune operations (`insertRow`, `deleteRow`, `mergeCells`).
     4. **Project**: Apply `applyTopologyTypographyLock(session, typographyProfile || session.topology?.typographyProfile || null)`.
     5. **Save & Verify**: Run `verifyFactFingerprints(context2, sessionSerializedText)` (when `context2` provided) and `saveSession(session, outputPath)`.
3. **User Preset Priority**:
   - `applyCompanyPreset` checks `getUserPresetById` / `listUserPresets` first, falling back to legacy `msds-db.js`.
   - `production-orchestrator.js` resolves `tplKey = templatePath || matchedPreset.targetTemplateId || matchedPreset.targetTemplate || resolveDefaultTemplate(lang)`.
