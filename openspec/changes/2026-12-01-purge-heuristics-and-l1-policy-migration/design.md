# Design: Purge Universal-Layer Heuristics & Migrate Policies to L1

## Batch 1: `template-editor.js` + `universal-mechanical-audit.js`
- `executeFiveStepEditorPipeline`: attach `context2` and `userGovernanceContext` (if provided or resolved) onto `session` before calling `applyTopologyTypographyLock`.
- `resolveSingleColSubLabel(session, secNum, rIdx, rawCellText, context2)`:
  1. Check `context2` (`unifiedNodes[secNum]` or `classificationSections[secNum]` or `sections[secNum]`) for matching row/text with `roleKey === 'SUB_LABEL'` or `roleParamsKey === 'SUB_LABEL'` or `boldLabel === true && role !== 'EXPLANATION'`.
  2. Check `session.topology?.sections` for matching `secNum` and text whose template `styleProto?.bold === true` (and `cellsCount === 1`).
  3. Check `session.userPolicy?.subLabelPatterns` / `userLabelMappings`.
- `pruneRowsSafely`: replace `parentHeaderRegex` with structural/Context2/L1 check (text ends with `:` / `：` or `role === 'PARENT_LABEL'` or `styleProto?.bold === true`, followed by surviving child rows).
- `auditStructureAndLayoutHealth(outputTopology, effectiveTopology, ctx2Structured)`: check `STRUCT_ORPHAN_SUBLABEL_UNSTYLED` only when `effectiveTopology` (template slot) or `ctx2Structured` declares the row as `SUB_LABEL` (zero colon/length heuristic).

## Batch 2: `user-config-db.js` + `msds-source-semantic-adapter.js` + `context-governor.js` + `lint_code_invariants.mjs`
- Seed default `sourceAdapterRules` inside `ugp_global_msds_standard` in `user_config.db` (`preamblePatterns`, `parentHeaderPatterns`, `valuePatterns`, `narrativePatterns`, `boldLabelPatterns`, `emptyHeaderMergeRule`).
- `msds-source-semantic-adapter.js` & `context-governor.js` consume `resolveUserGovernanceContext()` rules; when absent, fall back purely to `typography.isBold`, `cellCount`, `\d+\.\d+`, and `effectiveTopology` dynamic `tabStops`.
