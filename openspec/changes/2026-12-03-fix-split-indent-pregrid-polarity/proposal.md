# Proposal: Fix Split-Node Audit Fallback, PreGrid Non-ZH Leakage, Polarity Check & Outline Sibling Level

## Why
Production run on `PU-202A` (`问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md`) exposed 3 L2 engine bugs and 2 preprocessing/workflow gaps (`[ISSUE-01]`..`[ISSUE-05]`):
1. `[ISSUE-01]`: `universal-mechanical-audit.js` matches multi-paragraph `FULL_WIDTH` cells only against `n.textCn` / `n.textEn` (the label prefix), causing the `valueText` paragraph of split nodes (`hasSplitParts: true`) to fall back to `cell.role = 'EXPLANATION'` (`0 dxa`) and falsely fail `CLASSIFICATION_INDENT_MISMATCH`.
2. `[ISSUE-02]`: `topology-matcher.js#L448` falls back to `preGridHeaderItem.cellsCn?.[0]` before `cellsEn?.[0]` when `getItemTexts(preGridHeaderItem, lang).text` is empty, leaking Chinese text into non-Chinese deliverables (`CJK_LEAKAGE_IN_NON_ZH_DELIVERABLE`).
3. `[ISSUE-03]`: `context-universal-governor.js#L635` polarity regex omits `prevent` (and related prohibition verbs), falsely rejecting valid translations with `MISTRANSLATION_POLARITY_LOSS`.
4. `[ISSUE-04]`: `context-universal-governor.js` assigns `currentGroupLevel + 1` to `KV_INLINE` items after `lastWasValueLine=true`, causing sibling sub-group headers (e.g., `Label: Val` following `Group: \n Value`) to jump from level 1 to level 2; and `production-orchestrator.js` lets sequenced multi-col pre-headers (`^\d+\.\d+` with empty trailing cells) remain `DATA_ROW`.
5. `[ISSUE-05]`: Standard Kit docs did not explicitly instruct Agents to review and confirm both `translations.json` and `classification.json` before `--approveContext2`.

## What Changes
- Fix split-node `valueText` matching in `web/src/universal-mechanical-audit.js`.
- Fix language-aware `preGridHeaderItem` text selection in `web/src/topology-matcher.js`.
- Expand generic English prohibition polarity verbs (`prevent*`, `ban*`, `restrict*`, `without`, etc.) in `web/src/context-universal-governor.js`.
- Fix `KV_INLINE` sibling `hierarchyLevel` calculation after `lastWasValueLine` in `web/src/context-universal-governor.js`, and promote sequenced empty-trailing-cell pre-grid rows to `SEQUENCED_LABEL` in `web/src/production-orchestrator.js`.
- Update `Kit/README_FOR_AGENT.md`, `Kit/skill/SKILL.md`, and `.agents/skills/msds-studio/SKILL.md` to require dual confirmation of `translations.json` + `classification.json`.

## Impact
- Affected L2 files: `web/src/universal-mechanical-audit.js`, `web/src/topology-matcher.js`, `web/src/context-universal-governor.js`, `web/src/production-orchestrator.js`.
- Affected L4 docs: `体系交接文档/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md`, `体系交接文档/MSDS_Studio_Agent_Test_Kit/skill/SKILL.md`, `.agents/skills/msds-studio/SKILL.md`.
- Zero business hardcoding; all changes are pure structural/grammar primitives.
