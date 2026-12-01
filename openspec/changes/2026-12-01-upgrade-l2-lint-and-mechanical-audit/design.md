# Design: Upgrade L2 Static Lint & Universal Mechanical Audit

## 1. Code-Side L2 Static Lint (`lint_code_invariants.mjs` + `lint_blocklist.json`)
- Expand `PURE_MODULES` & `PURIFIED_L2_CORE` to include `template-editor.js`.
- Extend `LINT-L2-NO-SECTION-HARDCODE` regex to cover `secNum`, `sectionNumber`, `record?.sectionNumber`, `s` with `===` / `!==` `\d+`.
- Add `LINT-L2-NO-MAGIC-LAYOUT` scanning `PURIFIED_L2_CORE` for standalone magic geometry fallbacks (`\b(?:9781|9579|3519|6262)\b` or `\*\s*1\.33\b`).
- Add `LINT-L2-NO-HARDCODED-LOCALE` scanning `template-editor.js`, `universal-editor-primitives.js`, `context-universal-governor.js` for hardcoded font fallback ternaries/literals (`['"](?:Arial|宋体|Times New Roman)['"]`) except read-only template font-probing helpers (`template-topology-recognizer.js` / `detectTemplateProfile`).
- Add `template-editor.js` business-word regex patterns to `lint_blocklist.json`.

## 2. Deliverable-Side Universal Mechanical Audit (`universal-mechanical-audit.js`)
- Inside `auditContentClassificationConformance` (or a dedicated `auditStructureAndLayoutHealth` helper called alongside it in `auditDocxDeliverables`):
  - **Structure-First Checks** (consuming only `oSec.rows`, `row.cellsCount`, `cell.text`, `cell.styleProto`):
    - Skip `rowIndex === 0` (section title).
    - If `(cells.length === 1 && pCount <= 1) || (cells.length === 2 && cIdx === 0)`: when `/[：:]$/.test(txt)` and `txt.length > 0 && txt.length <= 45` and `!/^\d+(?:\.\d+)+/.test(txt)`, verify `indentLeft > 0` (when `targetIndent > 0`), `bold === true`, and `align !== 'center'` -> emit `STRUCT_ORPHAN_SUBLABEL_UNSTYLED` (`ERROR`) on mismatch.
    - If `cells.length >= 3` and `nonEmptyCount >= 2` and `!isGroupRow`: verify `align === 'center'` -> emit `STRUCT_GRID_ALIGN_DRIFT` (`WARNING`) on mismatch.
  - **Layout Health Warnings** (always `WARNING`, never false-fail `ERROR`):
    - `LAYOUT_EXCESSIVE_ROW_HEIGHT`: `cells.length === 2`, `!valTxt.includes('\n') && valTxt.length < 60`, `rowHeightDxa > 450 && hRule !== 'atLeast'`.
    - `LAYOUT_WRAP_RISK`: `widthTwips > 0`, longest non-whitespace ASCII/token run > `Math.floor(widthTwips / 110)` and `>= 24` chars.
    - `LAYOUT_HEADER_SPLIT_RISK`: `rowIndex === 0 && !row.cantSplit`.
