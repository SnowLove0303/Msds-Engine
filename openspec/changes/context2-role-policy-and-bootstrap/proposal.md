# Change: Context2 Universal Content-Role Policy & Zero-User-Data Bootstrap

## Why
1. **Universal Content-Role Governance**: Currently, `context-governor.js` still applies rules via hardcoded section numbers (`if (s === 2)`, `if (s === 8)`, `if (s === 11)`), inline label maps (`STANDARD_SECTION_TITLE_EN`, `labelEnMap`), and hardcoded fallback prose (`dispose`, `road/sea/air`). Instead, Context2 universal governance should classify content by **universal structural/semantic roles** (title, label, KV value, concept hierarchy, packed multi-record, prose block, note/preamble row, multi-col table row, prunable empty value) and apply deterministic role-based parameters aligned with the target `StandardTopology`.
2. **Zero-User-Data Cold Start**: When `user_config.db` and external packs are completely empty, the universal layer alone MUST still produce a cleaned, fingerprint-locked Context2 plus a self-explanatory **Human + Agent Governance Action Ledger** (`[GAP-TM]`, `[DECISION]`, `[CONFLICT]`, `[FINGERPRINT]`) instead of silently passing untranslated text into failing audits.
3. **Pluggable Public Scenario Pack**: Remaining cleaned chemical/GHS/section rules in `context-governor.js` (`translateSection3Notes`, `STANDARD_SECTION_TITLE_EN`, `labelEnMap`, `defaultFallbacks`) should move into the pluggable domain pack (`web/src/packs/msds-chemical-domain-pack.json`), leaving `context-governor.js` completely free of inline business dictionaries and hardcoded fallbacks.

## What Changes
- **Universal Role Policy Engine (`web/src/context-universal-governor.js`)**:
  - Define `UNIVERSAL_CONTENT_ROLES` and `UNIVERSAL_ROLE_POLICIES` (role -> deterministic normalization, tokenization, fingerprint extraction, and pruning/gap strategy).
  - Add `extractNumericAndCasFingerprints(fact)` & `verifyFactFingerprints(src, dst)` to enforce zero numeric/CAS drift across all roles.
  - Add `buildGovernanceActionLedger({ context1, governed, gaps, decisions, conflicts })` for zero-user-data Human + Agent bootstrap.
- **Purify Remaining Hardcoding in `web/src/context-governor.js`**:
  - Move `STANDARD_SECTION_TITLE_EN`, `labelEnMap`, `translateSection3Notes` patterns, and `governContext` default fallback prose out into `web/src/packs/msds-chemical-domain-pack.json` (overridable by `user_config.db` `user_governance_policies`).
  - Gate `s === 1` model-code appending and `s === 8 / s === 11` ordering/pruning behaviors behind declarative policy flags (`user_governance_policies` / pack policy defaults).
  - Emit `actionLedger` on `governContext` and `buildStructuredContext2` outputs.
- **Tighten Static Guard (`web/scripts/lint_code_invariants.mjs`)**:
  - Expand `LINT-CTX2-ADAPTER-PURE-01` to block inline `STANDARD_SECTION_TITLE_EN`, `labelEnMap`, `translateSection3Notes` chemical regexes, and hardcoded Chinese fallback prose in `context-governor.js`.

## Impact
- Affected specs: `context2-role-governance`
- Affected code: `web/src/context-universal-governor.js`, `web/src/packs/msds-chemical-domain-pack.json`, `web/src/context-governor.js`, `web/scripts/lint_code_invariants.mjs`, `web/tests/test_context2_governance_layer.mjs`
- Preserved as stable/unchanged: `web/src/recognition-engine.js`, `web/src/template-topology-recognizer.js`, `web/src/topology-plugin-slot.js`, `web/src/docx-engine.js`, `web/src/user-config-db.js`
