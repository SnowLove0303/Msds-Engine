# Change: EffectiveTopology & Mechanical Audit SSOT Parity (`2026-12-08`)

## Why

Live mechanical 9-layer topology conformance audits (`auditTopologyParameterConformance` and `auditContentClassificationConformance`) currently compare delivered DOCX files against raw, pre-policy / pre-writer-normalization template artifacts (`RawTemplateTopology`) instead of a complete `EffectiveTopology` Audit Baseline:

1. **False-positive `WARNING` storm (`229` total across the `PA-3395` 4-DOCX suite: `CN 冠志 54`, `CN 国彩 61`, `EN Guanzhi 17`, `EN Guocai 97`)** obscures genuine layout or formatting regressions behind ~`97%` comparator noise, while non-blocking status still leaves real minor diffs (`S7.r2` `375/atLeast`, Guocai `S3.r2.c0` missing `vAlign`) undistinguished from phantom bugs.
2. **Runtime output MUST NOT change (`Zero Output Regression`)**: Because `template-editor.js` reads `session.topology.stylePrototypes` (`rowHeightDxa`, `vAlign`, `lineSpacing`, `SECTION_HEADER.sz`) during document formatting, projecting audit baselines via an explicit immutable pure L2 audit-projection module (`web/src/topology-audit-primitives.js`) avoids any risk of altering DOCX/PDF deliverables across settled baselines (`PA-3395`, `PA-4821A`, `PA-4300F`) while keeping the `>50 KB` `universal-mechanical-audit.js` monolith free of ad-hoc patches (`AGENTS.md §4`).

## Problem Ledger (1:1 Atomic Issues)

| Issue ID | Rule ID(s) Triggered | Observed Baseline Count (`PA-3395`) | Root Cause (Verified in Engine / Auditor) |
| :--- | :--- | :---: | :--- |
| `[ISSUE-01]` | `TOPO_PARAM_TYPOGRAPHY_MISMATCH` | `2` (`EN GZ 1`, `EN GC 1`) | `extractTypographyProfileFromPrototypes` (`template-topology-recognizer.js`) omits `headerAsciiFontFamily`, while `buildEffectiveTopology` projects it from L1 policy, causing `(MISSING) != fontFamily`. |
| `[ISSUE-02]` | `TOPO_PARAM_ROLE_STYLE_MISMATCH` | `75` (`CN GZ 18`, `CN GC 14`, `EN GZ 7`, `EN GC 36`) | Raw `stylePrototypes` misses L1 `fontFamily`/`fontSize` cascade (incl. `SECTION_HEADER` font), ignores OOXML unified run cleanup (`hAnsiFont`/`csFont`/`szCs`/`bCs`), writer-enforced role norms (`SECTION_HEADER.vAlign=center`, `TABLE_HEADER`/`DATA_ROW` `align=center`/`vAlign=center`, `SEQUENCED_LABEL.separator=tab`, `both->left`), raw cell artifacts (`u`/`keepNext`/`keepLines` on body roles, non-seq `separator`), and shared-`<w:tr>` `VALUE.rowHeightDxa`. |
| `[ISSUE-03]` | `TOPO_PARAM_SECTION_PROP_MISMATCH` | `8` (`CN GZ 4`, `CN GC 2`, `EN GC 2`) | Auditor checks static pre-adaptation `rawSection.layoutType` instead of Context2 / capability-bounded adapted `layoutType` (`FULL_WIDTH_OUTLINE`, or pruned optional multi-col grids degrading cleanly to `HYBRID`/`KV_TWO_COL`). |
| `[ISSUE-04]` | `TOPO_PARAM_BORDER_MISMATCH` | `24` (`CN GZ 8`, `CN GC 8`, `EN GC 8`) | Auditor hardcodes `hasSemanticOutline: false` and `bodyRows: []` into `resolveRuntimeTableBorderPolicy`, rejects `{ val: 'none', sz: 0|null }` symmetry, and ignores `enforceTableStandardBorders`'s solid `single` perimeter box over raw dotted outer edge typos. |
| `[ISSUE-05]` | `CLASSIFICATION_STYLE_PROTO_MISMATCH` + `CLASSIFICATION_SPACING_DRIFT` | `112` (`64` proto + `48` spacing; `106` noise + `6` real minor diffs preserved) | Auditor copies cell `vAlign` onto paragraph-level `<w:p>` samples (`16` impossible `MISSING != top` alerts), forces outline `vAlign='top'` onto `SECTION_HEADER`, and reads fragmented raw per-section `vAlign`/`lineSpacing`/`lineRule` instead of `EffectiveTopology` role/modal norms (`S4/S9/S10/S16/S13`, `EN Guocai SEQUENCED_LABEL: 240`). Note: genuine physical XML diffs (`S7.r2.c1 375/atLeast` x4 in CN, `S3.r2.c0 vAlign=MISSING` x2 in Guocai) MUST remain honestly reported! |
| `[ISSUE-06]` | `CLASSIFICATION_ALIGN_MISMATCH` | `8` (`2` per doc across all 4) | Empty placeholder cells (`text=""`) in multi-column group-subheader rows (`[SEQUENCED_LABEL, "", ""]`) are tagged `DATA_ROW` and penalized for `left != center` despite zero printable content, whereas populated `DATA_ROW` cells must remain strictly centered. |

## What Changes

- **Recognizer Symmetry (`template-topology-recognizer.js`)**: Add `headerAsciiFontFamily` extraction alongside `headerFontFamily` in `extractTypographyProfileFromPrototypes`.
- **New Pure L2 Audit Projection Module (`web/src/topology-audit-primitives.js`)**: Extract cohesive pure SSOT audit-baseline & section-adaptation primitives (`projectAuditRolePrototypes`, `projectAuditTargetTopology`, `resolveAuditSectionExpectation`, `resolveEffectiveContentRoleExpectation`, `isEmptyGroupPlaceholderCell`) with zero business literals, zero section numbers, zero brand/font strings.
- **Mechanical Audit Alignment (`web/src/universal-mechanical-audit.js` & `web/src/audit/nine-layer-topology-audit.js`)**: Delegate baseline projection and per-section / per-cell expectation resolution to `topology-audit-primitives.js` with minimal wiring edits (`universal-mechanical-audit.js`), preserving every negative guard (`TOPO_PARAM_*`, `CLASSIFICATION_*`, `STRUCT_*`, `LAYOUT_*`).
- **Invariant Governance (`web/scripts/lint_code_invariants.mjs`)**: Register `topology-audit-primitives.js` in `PURE_MODULES` and `PURIFIED_L2_CORE`.
- **Comprehensive Unit + Adversarial + Cross-Domain Tests (`web/tests/test_effective_topology_audit_ssot.mjs` + `npm run test:regression`)**: Verify positive parity, negative FP/FN guards (bad fonts, dropped borders, bad outline `vAlign`, misaligned non-empty `DATA_ROW`, bad line spacing `< 260` or drift), blind non-MSDS domains (`Electronics BOM`, `Employee HR Roster`), and zero DOCX/PDF runtime output delta.

## Impact

- **Engine Primitives (`L2`)**: `web/src/topology-audit-primitives.js` (new), `web/src/template-topology-recognizer.js` (1-line recognizer symmetry fix), `web/src/universal-mechanical-audit.js` (delegation), `web/src/audit/nine-layer-topology-audit.js` (delegation if applicable).
- **Zero Writer Mutation**: `template-editor.js`, `ooxml-io.js`, `universal-editor-primitives.js`, `context-governor.js`, `topology-matcher.js` remain **100% untouched (`git diff == 0`)**, ensuring zero output regression across all deliverables.
- **L1 Schema & User DB**: Zero schema migration or hardcoded L1 rule additions needed; consumes existing L1 `outlineAlignment` / `paginationPolicy` / `standardInsideBorders` policies dynamically.
- **Fixtures & Tests**: New isolated test suite `web/tests/test_effective_topology_audit_ssot.mjs` integrated cleanly alongside existing `web/tests/test_universal_mechanical_audit.mjs` & `web/tests/test_universal_outline_s1_s8_parity.mjs`.
