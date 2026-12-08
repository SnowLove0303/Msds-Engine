# Design: L1-Driven Unmatched Child Identity Folding for EN Section 1

## 1. L0–L4 Tri-Account & Class A–D Classification (Axiom 84 / 97)
| Artifact Category | Layer | Files | Responsibility |
| :--- | :--- | :--- | :--- |
| **Pluggable Schema / L1 Policy** | `L1` | `web/data/user_config.db` (`ugp_lang_en_standard`), `web/src/user-config-db.js` (seed + ID-keyed scope merge) | Declare `unmatchedChildFoldRules` (`fold_local_name_into_product_name`: parent/child regex anchors, `replaceableParentValuePatterns`, `emptyValuePatterns`, `composeOrder: "child_then_parent"`, `separator: " "`, `dedupeContainedToken: true`, `onFullParentConflict: "keep_parent_suppress_child"`, `suppressEmptyMatchedChild: true`); preserve multi-scope override (`global < language < template < preset`) and HTTP API configurability (`/api/msds/user-policies`). |
| **New Cohesive L2 Engine Primitive** | `L2` | `web/src/unmatched-child-folding.js` | Pure domain-agnostic `foldUnmatchedChildItems`: template slot yield check (both `normAnchor` equality and `childAnchorPatterns` regex check), `[FIX-02]` protection of `EXPLANATION`/`REGULATION_ITEM`/`1_COL_MERGED`, bounded parent-block lookahead (`!item.seq`), deterministic value precedence (`empty` -> `containsTokenOrPhrase` -> `replaceableParentValuePatterns` -> `onFullParentConflict`), channel-aware output (`valueEn`/`valueCn`). |
| **Thin Integration Glue (<= 10 lines/site)** | `L2` | `web/src/topology-matcher.js`, `web/scripts/lint_code_invariants.mjs` | Replace inline `foldEmptySeqParentWithUnmatchedChild` block (`L516-550`) with cohesive call to `foldUnmatchedChildItems`; register `unmatched-child-folding.js` in `PURE_MODULES` & `PURIFIED_L2_CORE`. |
| **Sample Fixtures / Regression Tests** | `L1` Test Corpus | `web/tests/test_universal_outline_s1_s8_parity.mjs`, `web/tests/test_zero_hardcoding_e2e.mjs` | Positive EN Guanzhi/Guocai (`PA-3395` model+name compose), CN yield (`INV-S1-01`), duplicate-token guard, `"None"`/`"-"` placeholder guard, `[FIX-02]` `EXPLANATION` preservation, sample-free blank template FN test, and blind non-MSDS battery BOM test. |

- **Class A–D Triage**: **Class D (incomplete generic folding mechanism) + L1 Policy Configuration**:
  - `foldEmptySeqParentWithUnmatchedChild` assumed a parent sequenced slot must be empty (`!trim()`) to absorb a matching unmatched subordinate slot. That engine blindspot broke all documents whose `1.1` slot starts with a bare identifier code (like `PA-3395`, `PA-4821A`).
  - All anchors, code-token patterns, empty placeholders, separator, and compose direction live strictly in L1 `user_governance_policies`. Zero CN/EN business words, brand names, or section numbers appear in L2 (`web/src/unmatched-child-folding.js` or `topology-matcher.js`).
  - Monolith discipline (`AGENTS.md` §4): Extraction reduces `topology-matcher.js` line count while keeping the new primitive small and single-purpose (~130–160 lines).
- **Blind Schema-Swap Acceptance**: Deleting `PA-3395` and all MSDS fixtures while supplying an orthogonal 1-table non-MSDS spec (`1.1 Part code: BAT-900` + `Local designation: High-rate LFP cell`) with L1 `unmatchedChildFoldRules` passes with `git diff == 0` in `L2`.

---

## 2. Axiom 85 4-Dimensional Universality Proof, Q3 `if` & Adversarial Probes

1. **Context Stripping**: Never mentions `Section 1`, `Product name`, `Product Chinese name`, `PA-3395`, `Hydroxy acrylic dispersion`, `"无"`, or `"None"`. Every match relies exclusively on injected regex rules from L1 `userPolicy.unmatchedChildFoldRules` and structural item/template properties (`item.seq`, `item.role`, `item.placement?.gridType`, `tplRegularRows`).
2. **Non-Externalizable**: Deciding *whether* and *how* to collapse an unmatched child item requires joint runtime awareness of source parent-child sequence boundaries, target template slot availability (`tplRegularRows`), channel text selection (`getItemTexts`), and token deduplication across L1 regex rules — none of which can execute purely inside a static dictionary or pre-template extraction step (`Context 1` / `Context 2` must stay template-agnostic so the same `Context 2` feeds both 10-row CN and 9-row EN templates!).
3. **Universal Invariant**: When a source emits a sequenced parent node followed within its unsequenced sibling block by a child node matching a declarative `unmatchedChildFoldRule`, and the target template contains the parent slot without any slot matching the child, folding writes the policy-precedence resolved value into the parent's target language channel (never duplicating contained tokens, never concatenating empty placeholders, never truncating fuller parent text, and never swallowing `EXPLANATION`/`REGULATION_ITEM`/`1_COL_MERGED`).
4. **>=2 Orthogonal Scenarios**:
   - **Positive Example (`PA-3395` -> EN Guanzhi / EN Guocai)**: `1.1 Product name: PA-3395` + `Product Chinese name: Hydroxy acrylic dispersion` -> `"Hydroxy acrylic dispersion PA-3395"` in `1.1 Product name:`, 9 rows in EN Section 1.
   - **Positive Empty-Parent Example (`PU-202A` / `EC-1804` -> EN)**: `1.1 Product name: ""` + `Product Chinese name: Polyurethane dispersion PU-202A` -> `"Polyurethane dispersion PU-202A"` in `1.1 Product name:`, 9 rows.
   - **Heterogeneous Orthogonal Example (Non-MSDS Battery Spec)**: `1.1 Model code: LFP-280K` + `Native designation: Prismatic Lithium Iron Phosphate Cell` + `Nominal voltage: 3.2V` (template lacks `Native designation`) -> `"Prismatic Lithium Iron Phosphate Cell LFP-280K"` in `1.1 Model code:`, `Nominal voltage: 3.2V` untouched.
   - **Counter-Examples / FP & FN Guards**:
     - CN target template (`中文名称：` slot exists -> `nxtHasTplSlot === true`) -> yields cleanly; no folding (`INV-S1-01`).
     - Parent `"PA-3395"` + child `"Hydroxy acrylic dispersion PA-3395"` -> `containsTokenOrPhrase` yields `"Hydroxy acrylic dispersion PA-3395"` (no double suffix).
     - Parent `"PA-3395"` + child `"None"` -> `emptyRegexes` suppresses `"None"` while keeping `"PA-3395"`.
     - Parent `"Hydroxy acrylic dispersion PA-3395"` + child `"Hydroxy acrylic dispersion"` -> keeps full parent without truncation.
     - Unmatched sibling `"Chemical category: Acrylic polymer dispersion"` -> does not match `childAnchorPatterns`; never folded into non-empty `1.1`.
     - Sample-free blank EN template where `1.1` template cell[1] is `""` -> `compiledRule` folds when `!nxtHasTplSlot` (whereas unconfigured generic fallback still respects `curTplIsEmptyGroupHeader` for group headers like `1.3`).
     - `11.1` followed by `role: "EXPLANATION"` (`PA-4821A` `[FIX-02]`) -> skipped unconditionally.

### Q3 `if` Audit Summary
- `if (!foldEmptySeq && rules.length === 0) return ...`: opt-in configuration gate; zero side effects when policy disabled.
- `if (curTplRow && !nxtHasTplSlot)` (with generic fallback adding `!curTplIsEmptyGroupHeader`): invariant template-slot existence check — holds regardless of domain/language.
- `if (isEmpty(childVal)) ... else if (isEmpty(parentVal)) ... else if (contains(child, parent)) ... else if (contains(parent, child)) ... else if (isReplaceableParent) ...`: pure structural/policy precedence ladder; zero ad-hoc length/punctuation guessing.

---

## 3. Agent-Proxy Equivalence, Downstream Grounding & Operational Scope
- **L1 Manageability**: `ugp_lang_en_standard` is automatically backfilled idempotently via `initUserConfigSchema` ONLY when `unmatchedChildFoldRules === undefined` (so any user or Agent customization via `POST /api/msds/user-policies` is preserved rather than clobbered). Higher-priority `template` / `preset` policies can override rule objects by `id` or pass `unmatchedChildFoldRules: []` to disable folding.
- **Golden Corpus Stability**: `PA-4821A` stored in `web/data/msds_repo.db` (`BENCHMARK_APPROVED`) stays untouched by default so `test_golden_corpus_benchmark.mjs` SHA-256 baseline stays green.
- **Delivery Scope**: Rebuild `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`, rebuild/health-check Docker `msds-engine`, re-produce `PA-3395` EN 4 deliverables (`PA-3395 msds_EN Guanzhi.{docx,pdf}`, `PA-3395 msds_EN Guocai.{docx,pdf}`) via standard Stage B `--approveContext2` (no `--skipAudit`), verify `lint_source_grounding` (0 violations), `run_three_task_audit_prep`, 150 DPI PDF PNG visual inspection (Section 1: `Hydroxy acrylic dispersion PA-3395`, zero `Product Chinese name`, 9 rows; CN 4 & 13 `*tds*` untouched), `--verifyAuditReports`, and update archival outputs + OpenSpec archive.
