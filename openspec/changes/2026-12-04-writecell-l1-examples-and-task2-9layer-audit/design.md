# Design: Multi-Col writeCell, L1 Examples & 9-Layer Task 2 Topology Audit

## 1. Multi-Col `writeCell` vs Full-Width Outline
- `writeCell` operates on `gridType: '2_col_kv'` (`isOutline: false`). It MUST NOT apply `full_width` outline `indentStepDxa * 2` or hanging indents.
- `template-editor.js` `writeCellValueToSession` accepts `bold`, `roleParamsKey`, `gridType`, and resolves `resolveUnifiedRoleParam` against `session.topologyProfile` to apply `expectedBold`, `fontSize`, `fontFamily`, and multi-col value `0 dxa` alignment.

## 2. L1 `user_classification_examples`
- Stored in `user_config.db` with anonymized structural `bad_input_json` -> `good_output_json` pairs (`merge_broken_line`, `split_sticky_kv`, `unswallow_label`, `rebucket_group`).
- Exposed via `resolveUserGovernanceContext` and `/api/msds/classification-examples`, and injected into `context2_review.md` when `RED_WARNING` or review items are present.

## 3. 9-Layer Task 2 Audit & 4-Tier Compliance Adjudication
- Compares all DOCX + PDF deliverables in `targetDir` against `EffectiveTopology` (with `provenance`: `from_template` vs `overridden_by_policy`).
- Explicitly permits `PARENT_LABEL` and `SUB_LABEL` to share `fontFamily`/`fontSize` when `EffectiveTopology` resolves them identically.
- Checks `cantSplit`, `docGrid/snapToGrid`, `tblGrid`, `indentLeft`/`indentHanging` (`<= 20 dxa` tolerance), `bold`, and PDF `pageCount`/empty-last-page/page-inflation.
