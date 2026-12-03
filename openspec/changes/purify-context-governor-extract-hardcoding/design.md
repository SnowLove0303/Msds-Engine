# Design: Extract Hardcoding from context-governor.js

## Context
- `web/src/context-universal-governor.js` is the frozen L2 universal core.
- `web/src/context-governor.js` acts as the L3 Context2 execution adapter; moving all concrete dictionaries, fallback prose, and scenario-specific regex rules out into `web/src/packs/msds-chemical-domain-pack.json` ensures `context-governor.js` contains pure orchestration/dispatch logic rather than business data.

## Decisions
1. **Optional Domain Pack JSON (`web/src/packs/msds-chemical-domain-pack.json`)**:
   - Holds `chemicalDict`, `unProperShippingNames`, `transportMap`, `standardSectionTitlesEn`, `defaultFallbacks`, and `regexTermRules` (declarative `{ pattern, flags, replacement }` rules), plus `scenarioPostRules` (such as conditional anhydrous/epoxy normalization) as data rather than imperative `if` branches.
   - Loaded once via `loadDomainPack(customPackPath)` and overridable by `options.domainPack` or `user_config.db` (`user_translation_memory`, `user_field_mappings`, `user_governance_policies`).
2. **Backward-Compatible Exports**:
   - `CHEMICAL_TRANSLATION_DICT`, `UN_PROPER_SHIPPING_NAMES`, and `TRANSPORT_TRANSLATION_MAP` remain exported from `context-governor.js` as frozen views backed by the loaded domain pack so existing scripts do not break.
3. **Static Lint Guard (`LINT-CTX2-ADAPTER-PURE-01`)**:
   - Guard `web/src/context-governor.js` against hardcoded product prefixes, company names, or inline chemical regex heuristics (`羟基聚氨酯`, `聚氨酯分散体`, `环氧.*丙烯酸`, `无水.*epoxy`).
