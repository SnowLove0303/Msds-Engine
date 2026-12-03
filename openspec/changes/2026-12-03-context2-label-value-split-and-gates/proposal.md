# Change: Context 2 Label/Value Split, S2/S11 Fixes, and Enforced Cognitive Gates

## Why
1. `[ISSUE-GOV-08]`: `s2Mappings` ran after `normalizeOutlineLines`, leaving single-value dangling labels like `GHS 危险性分类:` + `未被分类` unfolded.
2. `[ISSUE-GOV-09]`: `警示性说明：` was placed at `hierarchyLevel=2` while its 3 values were `lvl=3`, collapsing both to `left=1220 dxa`.
3. `[ISSUE-GOV-10]`: `useLabelMappingsGrouping` switched `activeGroup` on mapped child items (`物理/健康/环境`) and accidentally pulled subsequent unmapped source lines (`根据GB 12268...`) into `2.3` instead of keeping them in their original source parent (`2.1`).
4. `[ISSUE-GOV-11]`: `pdf-converter.js` only merged parenthetical label suffixes when `prevRow.length === 1`, leaving `11.8` `(一次接触/反复接触)：` as a separate row when `prevRow.length === 2`.
5. `[ISSUE-GOV-12]`: Context 2 classification bundled `label + value` into a single `SUB_LABEL`/`SEQUENCED_LABEL` node instead of explicitly separating `label` (role=`SUB_LABEL`/`SEQUENCED_LABEL`) and `value` (role=`VALUE_LINE`/`DATA_ROW`).
6. Cognitive gates for Context 2 and Three-Task Audit must enforce structural & semantic checks (preventing folded-indent collapse, unsplit label/value nodes, or stale/superficial audit reports).

## What Changes
- **L3 (`web/src/pdf-converter.js`)**: Merge parenthetical label suffixes onto `prevRow[0]` even when `prevRow.length >= 2` and `prevRow[0]` is a numbered label without trailing colon.
- **L2 (`web/src/context-governor.js`, `web/src/context-universal-governor.js`)**:
  - Track `sourceParentGroup` independently of `mappingParentGroup` in `useLabelMappingsGrouping` so unmapped lines remain in their true source parent section (`2.1`).
  - Run `normalizeOutlineLines` single-value folding after `s2Mappings` so single values (`GHS 危险性分类：未被分类`) fold onto one line.
  - Explicitly split `label` and `value` roles in Context 2 classification (`labelText`/`labelRole` + `valueText`/`valueRole` and separate `VALUE_LINE` child entries where applicable), never bundling a non-empty value into a label-only role.
  - Add Context 2 gate checks for `SUB_LABEL` -> child `VALUE_LINE` level separation (`child.hierarchyLevel === parent.hierarchyLevel + 1`) and label/value role purity.
- **Test Kit (`run_standard_production.mjs`)**: Enforce deliverable structural checks in `--verifyAuditReports` (e.g. verifying S2/S11 integrity & audit report alignment before unlocking `VERIFIED`).
