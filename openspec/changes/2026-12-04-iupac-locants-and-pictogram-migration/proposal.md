# Proposal: Exempt IUPAC Chemical Locants from Exogenous Number Check & Wire GHS Pictogram Media Migration

## Why
Items 11–13 in `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md` exposed two L2/L1 gaps:
1. `[ISSUE-01]` (`PU-202B` / `PU-218A`): `auditBilingualSegmentFidelity` flags standard English IUPAC locant digits (e.g., `N-Methyl-2-pyrrolidone`, `1-Ethylpyrrolidin-2-one`) as `OVER_TRANSLATION_EXOGENOUS` when Chinese common names omit locant numbers.
2. `[ISSUE-02]` (`PU-202A`): Source PNG pictograms (`<w:drawing>` / `word/media/*`) in Section 2 are lost and replaced with text `[象形图]` / `[Pictogram]` because `executeEditorOps` does not preload `sourceEngine`, `morphToFullWidth` + `renderUniversalFullWidthRow` do not extract/render drawings, and L1 `userGovernance.policy` lacks default `mediaSlotRules`.
3. `PROP-01`: Task 1 four-layer audit matrix (`four-layer-content-audit.js`) should also compare `word/media/*` counts when Layer 1 source contains images.

## What Changes
- Strip hyphenated IUPAC chemical-name locant digits (preserving physical units/durations) before exogenous number comparison in `web/src/context-universal-governor.js`.
- Add default `mediaSlotRules` in `web/src/user-config-db.js` `resolveUserGovernanceContext`.
- Preload `session.sourceEngine` in `executeEditorOps` (`web/src/template-editor.js`), share drawing extraction helper between `writeFullWidthSection` and `morphToFullWidth`, and render `{ isDrawing: true }` via `transferDrawingNodesToParagraph` in `web/src/universal-editor-primitives.js`.
- Track `mediaCount` conservation in `web/src/audit/four-layer-content-audit.js`.
