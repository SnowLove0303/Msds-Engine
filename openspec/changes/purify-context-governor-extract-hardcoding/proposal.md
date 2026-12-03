# Change: Extract Hardcoded Dictionaries and Scenario Branches from context-governor.js

## Why
Although `context-universal-governor.js` (L2) is pure, `web/src/context-governor.js` (L3 orchestrator/adapter) still embeds ~220 lines of frozen chemical/transport dictionaries (`CHEMICAL_TRANSLATION_DICT`, `UN_PROPER_SHIPPING_NAMES`, `TRANSPORT_TRANSLATION_MAP`), chemical-specific regex heuristics (`translateChemicalTerm`), and scenario-specific branches (e.g., `/无水|非水|无溶剂/.test(modelCode) && /epoxy/`, hardcoded disposal/transport fallback prose). Keeping domain data and scenario heuristics inside `context-governor.js` violates the separation between generic governance logic and externalized data/policies.

## What Changes
- **Externalize Domain Pack (`web/src/packs/msds-chemical-domain-pack.json`)**: Move `CHEMICAL_TRANSLATION_DICT`, `UN_PROPER_SHIPPING_NAMES`, `TRANSPORT_TRANSLATION_MAP`, `STANDARD_SECTION_TITLE_EN`, default policy fallbacks, and pattern-based term rules out of `context-governor.js` into an optional pluggable JSON domain pack.
- **Purify `web/src/context-governor.js`**: Replace inline dictionaries and scenario-specific `if/regex` branches with generic pack loading + SQLite `user_config.db` (`user_translation_memory`, `user_field_mappings`, `user_governance_policies`) resolution, while keeping existing exported symbol names (`CHEMICAL_TRANSLATION_DICT`, `UN_PROPER_SHIPPING_NAMES`, `TRANSPORT_TRANSLATION_MAP`, `translateChemicalTerm`) as thin pack-backed views for backward compatibility.
- **Static Purity Guard (`web/scripts/lint_code_invariants.mjs`)**: Add `LINT-CTX2-ADAPTER-PURE-01` guarding `web/src/context-governor.js` against re-introducing inline chemical/product regex branches or hardcoded translation dictionaries.

## Impact
- Affected specs: `context-governor-purity`
- Affected code: `web/src/packs/msds-chemical-domain-pack.json` (new), `web/src/context-governor.js`, `web/scripts/lint_code_invariants.mjs`, `web/tests/test_context2_governance_layer.mjs`
- Preserved as stable/unchanged: `web/src/context-universal-governor.js` (L2 frozen pure core), `web/src/user-config-db.js`, `web/src/recognition-engine.js`, `web/src/template-topology-recognizer.js`, `web/src/docx-engine.js`
