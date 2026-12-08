# Change: L1-Driven Unmatched Child Identity Folding for EN Section 1 (`[ISSUE-01]`)

## Why
1. **Written Enterprise Rule vs Current Deliverable Defect**: Enterprise constraints (`OW-080`, `INV-S1-02` in `web/src/audit/legal-invariants-oracle.json`) and both formal EN templates (`tpl_guanzhi_en_formal`, `tpl_guocai_en_formal`) forbid an independent `Product Chinese name:` row in English MSDS Section 1 and require the English product name + model code (e.g., `"Hydroxy acrylic dispersion PA-3395"`) to reside directly in `1.1 Product name:`.
2. **Root Cause in L2 Folding Guard**: Commit `1123249` replaced earlier hardcoded `s === 1 && lang === 'en'` suppression with L1 policy `ugp_lang_en_standard.foldEmptySeqParentWithUnmatchedChild: true` (`web/src/topology-matcher.js:516-550`). However, its predicate `!String(curTexts.value || '').trim()` only folds when the sequenced parent row is completely empty. Sources whose `1.1` carries a standalone model code (`PA-3395`, `PA-4821A`) fail `!trim()`, leaving `Product Chinese name: | Hydroxy acrylic dispersion` unmatched against EN templates and inserted via `unmatchedRegular` as an unintended extra row (10 rows instead of the template's 9 rows).
3. **Class A–D Triage**: Solving via L1 user governance policy (`unmatchedChildFoldRules` in `user_governance_policies`) paired with a domain-agnostic L2 composition/folding primitive preserves zero hardcoding across CN (`INV-S1-01` 10 rows) and EN (`INV-S1-02` 9 rows) as well as orthogonal non-MSDS domains.

## What Changes
- **L1 Governance Policy (`web/data/user_config.db` & `web/src/user-config-db.js`)**:
  - Extend `ugp_lang_en_standard` (`scope_type='language', scope_id='en'`) idempotently via `initUserConfigSchema` with declarative `unmatchedChildFoldRules` (defining `parentAnchorPatterns`, `childAnchorPatterns`, `replaceableParentValuePatterns`, `emptyValuePatterns`, `composeOrder`, `separator`, `dedupeContainedToken`, `onFullParentConflict`, `suppressEmptyMatchedChild`).
  - Support ID-keyed merge / array-clear semantics for `unmatchedChildFoldRules` in `resolveUserGovernanceContext` so higher scopes (`template`, `preset`) and HTTP API callers (`/api/msds/user-policies`) can override or disable rules per template/preset without touching code.
- **L2 Cohesive Primitive & Thin Delegation (`web/src/unmatched-child-folding.js` & `web/src/topology-matcher.js`)**:
  - Extract a new cohesive, zero-hardcoding L2 module `web/src/unmatched-child-folding.js` exporting `foldUnmatchedChildItems` and register it in `web/scripts/lint_code_invariants.mjs` (`PURE_MODULES` & `PURIFIED_L2_CORE`).
  - Handle both legacy `foldEmptySeqParentWithUnmatchedChild` fallback and L1-configured `unmatchedChildFoldRules` with strict template yield (`!nxtHasTplSlot`, template child pattern match, empty-group-header guard on non-rule fallback), precedence rules (empty parent/child placeholders, duplicate token/phrase containment guard, replaceable short/code pattern composition `[child] + [sep] + [parent]`, fuller parent preservation), and parent-block lookahead bounded before the next `seq` item while preserving `[FIX-02]` protection of `EXPLANATION` / `REGULATION_ITEM` / `1_COL_MERGED`.
  - Replace inline lines `516-550` in `web/src/topology-matcher.js` with a compact delegation call to `foldUnmatchedChildItems`.
- **Verification & PA-3395 EN Re-Delivery**:
  - Add MSDS (Guanzhi/Guocai EN & CN parity) + blind non-MSDS orthogonal unit tests and negative FP/FN tests in `web/tests/test_universal_outline_s1_s8_parity.mjs` and `web/tests/test_zero_hardcoding_e2e.mjs`.
  - Run `/ortho-audit` independent review, full regression suite, `kit:pack`, Docker container rebuild, and re-produce + audit + visually verify + archive `PA-3395` EN 4 deliverables (`msds_EN Guanzhi/Guocai.{docx,pdf}`), leaving CN 4 deliverables, 13 `*tds*` files, and `msds_repo.db` `BENCHMARK_APPROVED` `PA-4821A` historical baseline untouched.

## Impact
- **Affected L1**: `web/data/user_config.db` (`ugp_lang_en_standard` in `user_governance_policies`), `PA-3395` EN 4 deliverables (`算法训练材料/TDS MSDS 重写版/...`).
- **Affected L2**: `web/src/unmatched-child-folding.js` (new cohesive module), minimal delegation glue in `web/src/topology-matcher.js`, idempotent seeding/merge in `web/src/user-config-db.js`, lint registration in `web/scripts/lint_code_invariants.mjs`.
- **Non-Breaking Invariants**: CN templates (`INV-S1-01` 10 rows), Section 11 `EXPLANATION` preservation (`[FIX-02]`), unrelated sibling rows (`Chemical category:`), and `PA-4821A` `BENCHMARK_APPROVED` SHA-256 baseline remain unaffected.
