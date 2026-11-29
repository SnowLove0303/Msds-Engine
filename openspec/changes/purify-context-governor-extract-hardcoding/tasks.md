## 1. Externalize Domain Dictionaries & Scenario Rules
- [x] 1.1 Create `web/src/packs/msds-chemical-domain-pack.json` containing `chemicalDict`, `unProperShippingNames`, `transportMap`, `standardSectionTitlesEn`, `defaultFallbacks`, and declarative `regexTermRules` / `scenarioPostRules`.

## 2. Purify context-governor.js
- [x] 2.1 Refactor `web/src/context-governor.js` to load dictionaries, fallbacks, and declarative rules from `msds-chemical-domain-pack.json` (overridable via `options.domainPack` and `user_config.db`) and remove inline chemical/scenario `if/regex` hardcoding.

## 3. Static Guard & Verification
- [x] 3.1 Add `LINT-CTX2-ADAPTER-PURE-01` in `web/scripts/lint_code_invariants.mjs`.
- [x] 3.2 Extend `web/tests/test_context2_governance_layer.mjs` to test custom `domainPack` injection & declarative rule execution, then run full tests, lint, and `openspec validate purify-context-governor-extract-hardcoding --strict`.
