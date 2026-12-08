# Proposal: Universal Grid-vs-Outline Isolation, Grouped Parent Deduplication & Grounding Unit Parity

## Why
When executing `PA-3395` under the verified v3.0 production pipeline, two structural mechanisms and one verification script edge case blocked clean end-to-end delivery:
1. **`[ISSUE-37]` Multi-column section hijacked by unscoped `pre_outline` rule & blocked from Stage B row-restructure override**: A multi-column ingredient table containing a merged footnote with `"GHS"` matched `msds_s2_outline_sanitize_and_normalize` (`stage: "pre_outline"`), flattening the 3-column table into 28 vertical lines (`FULL_WIDTH_STRUCTURED`), while Stage B's `if (!fw && isRowSectionRestructuredByAgent(...))` guard skipped explicit Agent `unifiedNodes` row restructuring whenever `fw` was present.
2. **`[ISSUE-38]` Duplicate numbered parent headers inside grouped outline buckets**: Out-of-order sub-labels in Section 2 caused `applyLabelMappingsAndParentRestore` to emit repeated `2.3` / `2.4` headings before entering `context-governor`'s bucket grouping, and `emitBucket` only suppressed duplicate `!e.isParent` headings rather than deduplicating standalone duplicate parent entries within the same bucket `bKey`.
3. **`[ISSUE-39]` Grounding script false-positive on Unicode temperature symbols**: `web/scripts/lint_source_grounding.mjs` (`[LINT-S9-02]`) compared raw `℃` tokens against engine-normalized `°C` deliverables literally without unit-symbol equivalence normalization.

## What Changes
- **Pluggable L1 Schema (`web/src/packs/msds-chemical-domain-pack.json`)**: Scope `msds_s2_outline_sanitize_and_normalize` declaratively with `match.excludeMultiCol: true`, `match.maxCellCount: 2`, and `match.allowedSections: [2]`.
- **L2 Pure Policy Matcher (`web/src/context-universal-governor.js`)**: Support structural `excludeMultiCol`, `maxCellCount`, and `allowedSections` predicates inside `matchPolicyCondition` with zero business/section literals.
- **L2/L3 Section Governor (`web/src/context-governor.js`)**: Pass `sectionNumber`, `cellCount`, and `hasMultiCol` structural metadata to `discoverMatchingPolicies('pre_outline', ...)`; enforce idempotent single-parent emission inside `emitBucket(bKey)` for standalone headings matching the active bucket.
- **L2 Row-Restructure Arbiter (`web/src/context2-row-restructure.js` & thin delegation in `web/src/production-orchestrator.js`)**: Add pure `shouldAllowRowRestructureOverride` helper allowing explicit Agent row restructuring in `unifiedNodes[s]` (`fwSubNodes.length === 0 && (restructuredSections / restructuredByAgent / multi-col)`) even if mechanical preprocessing marked the section `FULL_WIDTH_STRUCTURED`.
- **L2 Grounding Verifier (`web/scripts/lint_source_grounding.mjs`)**: Extract cohesive `normalizeUnitGroundingStr` normalizing `℃`/`° C` -> `°C`, `mPa·s` -> `mPa.s`, and `³` -> `3` on both compared operands.
- **Regression Verification (`web/tests/test_universal_outline_s1_s8_parity.mjs` or new targeted assertions)**: Cover multi-domain orthogonal blind cases (generic 3-col BOM/spec table with outline keyword notes, out-of-order sub-groups, Agent override of `fw`, and grounding temperature equivalence + numeric mismatch failure).

## Dual-List Authorization (`Ps-openspec` Gate 2)

### A. Proposed Changes & Causal Roles
| Layer | Artifact | Causal Role |
| :--- | :--- | :--- |
| L1 Pack Schema | `web/src/packs/msds-chemical-domain-pack.json` | `[ISSUE-37]` Declare `excludeMultiCol: true`, `maxCellCount: 2`, `allowedSections: [2]` on `msds_s2_outline_sanitize_and_normalize` |
| L2 Matcher | `web/src/context-universal-governor.js` | `[ISSUE-37]` Evaluate `excludeMultiCol`, `maxCellCount`, `allowedSections` generically in `matchPolicyCondition` |
| L2/L3 Governor | `web/src/context-governor.js` | `[ISSUE-37,38]` Pass tabular structural fields to `pre_outline` matching; emit each bucket's standalone top parent heading once in `emitBucket` |
| L2 Restructure | `web/src/context2-row-restructure.js`, `web/src/production-orchestrator.js` | `[ISSUE-37]` Cohesive `shouldAllowRowRestructureOverride` helper + 3-line delegation replacing rigid `!fw` lock |
| L2 Lint | `web/scripts/lint_source_grounding.mjs` | `[ISSUE-39]` Normalize equivalent unit symbols (`℃`/`°C`, `mPa·s`/`mPa.s`, `³`/`3`) cleanly before numeric comparison |
| Verification | `web/tests/test_universal_outline_s1_s8_parity.mjs` | `[ISSUE-37,38,39]` Multi-domain orthogonal + FP/FN regression assertions |

### B. Commitments to Preserve Existing Behavior
1. **Strict Source Preservation (`保持原文原貌`)**: Zero modification to `PA-3395 msds_CN 冠志.docx` or any source/benchmark files; typos/numbering/cross-section substance text in source remain faithfully inherited in CN outputs and audited rather than fabricated.
2. **Zero Monolith Stacking**: Keep `production-orchestrator.js` change to a single pure helper delegation into `context2-row-restructure.js`; zero changes to `template-editor.js`, `ooxml-io.js`, or `universal-mechanical-audit.js`.
3. **Outline Behavior Parity**: Genuine Section 2 outlines (`maxCellCount <= 2`, `hasMultiCol: false`) and Section 11 single-column toxic text walls remain cleanly governed without regression on `PA-4821A` and `PA-4300F`.
