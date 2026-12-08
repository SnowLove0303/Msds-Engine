# Proposal: S3 Sequence Preservation Across Stage A/B & Symmetrical S2 Grounding Parity

## Why
After fixing `[ISSUE-37..39]` and running end-to-end `PA-3395` production + grounding checks, two real Class D engine defects blocked clean delivery:
1. **`[ISSUE-41]` Systematic sequence loss (`3.1` / `3.2`) and `3.2 -> 3.1` renumbering corruption across `Stage A -> Context 2 -> Stage B`**:
   - All 4 active formal templates and `PA-3395` source contain sequenced Section 3 pre-grid labels (`3.1 产品类型：` / `3.2 成分` in CN; `3.1 Product type:` / `3.2 Ingredients` in EN).
   - However, `topology-classification-schema.js` (`UNIFIED_ROLE_KEYS` / `ROLE_ALIAS_MAP`) lacked `'MIGRATED_TO_S2'`, so Stage A (`production-orchestrator.js`) silently downgraded Section 3's migrated trailing note (`role: 'MIGRATED_TO_S2'`) to `roleParamsKey: 'VALUE_LINE'` and omitted `item.seq` when building `unifiedNodes`.
   - In Stage B, `isRowSectionRestructuredByAgent` (`context2-row-restructure.js`) excluded `'MIGRATED_TO_S2'` from `existingBodyCount` (`7`) while counting the downgraded `'VALUE_LINE'` node in `submittedBodyCount` (`8`), falsely triggering `materializeRestructuredRowItems` on Section 3. Because `node.seq` was missing and `labelCn` holds the seq-stripped label (`"产品类型："`, `"成分："`), `materializeRestructuredRowItems` wiped `item.seq` to `null`. Meanwhile non-restructured merge (`production-orchestrator.js:934-961`) lacked a guard protecting `MIGRATED_TO_S2` and `item.seq`.
   - As a result, CN deliverables lost both `3.1` and `3.2`, while EN deliverables dropped `3.1` on `Product type:` (whose TM entry omitted `3.1`) and `ooxml-io.js` `renumberRecord` collapsed orphaned `3.2 Ingredients` down to `3.1\tIngredients`. Additionally, `topology-matcher.js` `preGridHeaderItem` write did not prepend `item.seq` if omitted from label text.
2. **`[ISSUE-40]` `[LINT-S2-01]` false positive on `2.0%` & ungrounded hardcoded note-stripping in `web/scripts/lint_source_grounding.mjs`**:
   - When `srcIsNonHaz` is true, `LINT-S2-01` stripped hardcoded English note phrases using lookahead `(?=GHS pictograms|Signal word|2\.\d|$)`. Inside `PA-3395`'s `"mass concentration < 2.0%"`, bare `2.\d` matched `2.0`, truncating stripping right before `H226 / H332 / H312 / H314 / H335` and triggering a false-positive `[LINT-S2-01]` failure.
   - Conversely, relying on a fixed H-code subset (`H412|H315|H332|H317`) and blind regex phrase stripping created a False-Negative gap (hallucinated codes like `H302`/`H314`, or fake H-codes tucked inside a spoofed `"Please note..."` paragraph when the source contained zero H-codes, passed silently).

## What Changes
- **L2 Schema & Unified Role Contract (`web/src/topology-classification-schema.js`)**: Register `'MIGRATED_TO_S2'` in `UNIFIED_ROLE_KEYS` / `ROLE_ALIAS_MAP` / `ROLE_GRID_TYPE_MAP` (`gridType: 'migrated'`) and preserve optional `seq` field inside `buildUnifiedClassificationNode`.
- **L2/L3 Orchestration Handshake (`web/src/production-orchestrator.js`)**: Preserve `item.seq` when emitting Stage 3 / Stage A `unifiedNodes`; in Stage B's non-restructured merge (`L934-961`), protect `MIGRATED_TO_S2` items from role overwrite and never clobber existing `item.seq` when `matchedSub.seq` is absent.
- **L2 Row-Restructure Arbiter & Materializer (`web/src/context2-row-restructure.js`)**: Exclude migrated nodes (including legacy `rowIndex`-matched `MIGRATED_TO_S2` nodes downgraded to `VALUE_LINE` without `restructuredByAgent: true`) from `submittedBodyCount` in `isRowSectionRestructuredByAgent`; inside `materializeRestructuredRowItems`, preserve `'MIGRATED_TO_S2'` cleanly and recover `seq` fallback from `matchedExisting.seq` for sequenced label roles when `node.seq` is omitted.
- **L2 Topology Pre-Grid Label Parity (`web/src/topology-matcher.js`)**: Ensure `preGridHeaderItem` prepends `${item.seq}\t` when `item.seq` is set and text lacks an explicit `\d+\.\d+` prefix.
- **L2 Source-Grounding Symmetrical S2 Audit (`web/scripts/lint_source_grounding.mjs`)**: Extract cohesive `auditNonHazS2SourceGrounding` comparing Output CN/EN S2 H/EUH codes (`\b(?:H|EUH)\d{3}[A-Za-z+]*\b`), product-level classification declarations, and anchored S3->S2 component hazard disclosures directly against Source S2+S3 Ground Truth (zero product/polymer literals, anchored line-start heading boundary `2\.\d+(?:\s|$)` instead of unanchored `2.\d`).
- **Verification Suites (`web/tests/test_universal_outline_s1_s8_parity.mjs`, `web/tests/test_stage_ab_e2e_closure.mjs`)**: Add orthogonal & FP/FN tests covering S3/BOM sequence + migrated-row preservation across Stage A/B and symmetrical `[LINT-S2-01]`/`[LINT-S2-02]` verification.

## Dual-List Authorization (`Ps-openspec` Gate 2)

### A. Proposed Changes & Causal Roles
| Issue | Layer | File | Causal Role |
| :--- | :--- | :--- | :--- |
| `[ISSUE-41]` | L2 Schema | `web/src/topology-classification-schema.js` | Preserve `'MIGRATED_TO_S2'` role identity and `seq` in `UnifiedClassificationNode` |
| `[ISSUE-41]` | L2/L3 Bridge | `web/src/production-orchestrator.js` | Serialize `item.seq` into Stage A/3 `unifiedNodes`; protect `MIGRATED_TO_S2` and `item.seq` during Stage B non-restructured merge |
| `[ISSUE-41]` | L2 Engine | `web/src/context2-row-restructure.js` | Ignore migrated nodes in `submittedBodyCount` and preserve `MIGRATED_TO_S2` + `matchedExisting.seq` fallback during materialization |
| `[ISSUE-41]` | L2 Matcher | `web/src/topology-matcher.js` | Ensure `preGridHeaderItem` preserves `item.seq` prefix when text lacks explicit `\d+\.\d+` |
| `[ISSUE-40]` | L2 Grounding | `web/scripts/lint_source_grounding.mjs` | Cohesive source-grounded S2 H-code/category check with line-anchored heading lookahead (fixes `2.0%` truncation & closes FN gap) |
| `[ISSUE-40,41]` | Verification | `web/tests/test_universal_outline_s1_s8_parity.mjs`, `web/tests/test_stage_ab_e2e_closure.mjs` | Orthogonal blind fixtures + FP/FN probes for Stage A->B `seq`/`MIGRATED_TO_S2` and `LINT-S2-01/02` |

### B. Commitments to Preserve Existing Behavior
1. **Strict Source Fidelity (`保持原文原貌`) & Non-Tampering**: Zero edits to source DOCXs, `*tds*` archive files, or template binaries; only `[OBSERVATION-C]` spacing polish (`+50 °C` / `-5 °C` in S14 EN) applies in `PA-3395` L1 runtime translations as explicitly approved (`2.允许微调`).
2. **Preserve `renumberRecord` & Existing `test_renumbering.mjs` / `test_engine_bugfixes_pu202a.mjs`**: Do not weaken gap-closing `renumberRecord` behavior when users delete rows, and keep `"3.2 Ingredients"` pre-grid assertions green without inserting unwanted tabs when `\d+\.\d+` is already present.
3. **Zero Monolith Stacking**: Keep edits in `production-orchestrator.js` to minimal field preservation / guard clauses cleanly aligned with existing helpers; zero edits to `template-editor.js`, `ooxml-io.js`, or `universal-mechanical-audit.js`.
