# Proposal: Fix Split-Node Metadata Propagation, Multi-Col Header/Sync/Conservation & Unit Regex Boundary

## Why
New unresolved items (`[ISSUE-01]`..`[ISSUE-04]`, log items 5–8) in `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md` from `PU-202A` and `PU-202C` exposed 4 issues:
1. `[ISSUE-01]` (Class D): When `production-orchestrator.js` rebuilds `ctx2Structured.unifiedNodes` from `ctx2Structured.sections`, it drops `hasSplitParts`, `labelText`, `valueText`, `valueCn`, `valueEn`, and `valueRole`, causing Stage 06 `universal-mechanical-audit.js` to fall back to `EXPLANATION` (`0 dxa`) on split `VALUE_LINE` paragraphs.
2. `[ISSUE-02]` (Kit/SOP guidance): Splitting a `hasSplitParts` node (`1:N`) in `classification.json` requires adding the corresponding split sub-keys in `translations.json`; Kit docs should explicitly warn Agents about this coupling.
3. `[ISSUE-03]` (Class D, 3 orthogonal L2 defects):
   - `template-topology-recognizer.js` classifies any 3+ column row with `bold` or `shadingFill` as `TABLE_HEADER`, misclassifying bold/shaded component/data rows (e.g., hazardous ingredients like `DMAC`) as a second `TABLE_HEADER`.
   - `production-orchestrator.js` syncs `activeSubmission.sections` only for `FULL_WIDTH_STRUCTURED` (`fw.lines`), ignoring non-full-width / multi-column items, so Agent role corrections on multi-column rows never reach `topology-matcher.js`.
   - `universal-mechanical-audit.js` checks only `EMPTY_DELIVERABLE_SECTION` and does not verify multi-column data row count conservation between `ctx2Structured` and rendered DOCX tables, allowing silent row drops to pass Stage 06.
4. `[ISSUE-04]` (Class D): `context-governor.js` and `production-orchestrator.js` use bare `/(\d+)\s*C\b/g` for Celsius normalization, corrupting alphanumeric model/code identifiers such as `PU-202C` into `PU-202 °C`.

## What Changes
- Preserve `hasSplitParts` and split value/label metadata when rebuilding `ctx2Structured.unifiedNodes` in `web/src/production-orchestrator.js`.
- Sync non-`FULL_WIDTH_STRUCTURED` role/bold/hierarchy edits from `activeSubmission` back into `ctx2Structured.sections[s].items` in `web/src/production-orchestrator.js`.
- Fix 3+ column `TABLE_HEADER` detection in `web/src/template-topology-recognizer.js` using structural/data-row guards (CAS/numeric concentration/first-header awareness) instead of blind `bold`/`shadingFill`.
- Add generic multi-column data row conservation check (`MULTI_COL_DATA_ROW_LOSS`) in `web/src/universal-mechanical-audit.js`.
- Tighten bare `C -> °C` normalization regex in `web/src/context-governor.js` and `web/src/production-orchestrator.js` to exclude alphanumeric/hyphenated model/code suffixes.
- Document `1:N` node-split translation key coupling in Kit docs (`README_FOR_AGENT.md`, `Kit/skill/SKILL.md`, `.agents/skills/msds-studio/SKILL.md`).

## Impact
- Affected L2 files: `web/src/production-orchestrator.js`, `web/src/template-topology-recognizer.js`, `web/src/universal-mechanical-audit.js`, `web/src/context-governor.js`.
- Affected L4 docs: `体系交接文档/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md`, `体系交接文档/MSDS_Studio_Agent_Test_Kit/skill/SKILL.md`, `.agents/skills/msds-studio/SKILL.md`.
- Zero business/CAS/model hardcoding; all fixes are generic structural/regex primitives.
