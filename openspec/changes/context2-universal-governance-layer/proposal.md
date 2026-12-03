# Change: Context2 Universal Governance Layer (Pure Core + User Data Layer)

## Why
Currently `web/src/context-governor.js` mixes universal content-governance algorithms (immutability, punctuation/degree normalization, sentence-count fidelity, zero-exogenous checks) with hardcoded chemical dictionaries (`CHEMICAL_TRANSLATION_DICT`, `UN_PROPER_SHIPPING_NAMES`, `TRANSPORT_TRANSLATION_MAP`), single-file `translation-memory.json`, and product/customer-specific heuristics. Real-world production tasks require frequent adjustments to term mappings, dictionaries, field overrides, and pruning/fallback policies—all such adjustments MUST live exclusively in the **User Data Layer** (`user_config.db`), while the **Universal Content Layer** remains frozen unless a change passes a formal **Generality Proof**.

## What Changes
- **L2 Pure Universal Content Governance (`web/src/context-universal-governor.js`)**: Extract pure, deterministic, company/product/dictionary-agnostic governance primitives (deep clone & provenance, degree/punctuation sanitization, sentence-level fidelity via `sentence-translator.js`, zero-exogenous validation, `PRUNED`/`PENDING_TRANSLATION` gap detection). Guarded by `LINT-CTX2-PURE-01` in `web/scripts/lint_code_invariants.mjs`.
- **L1 User Data & Policy Layer (`web/src/user-config-db.js` + `web/src/msds-api-controller.js`)**: Extend `user_config.db` with `user_translation_memory`, `user_field_mappings`, and `user_governance_policies` tables (scoped by `global` / `preset` / `template` / `lang`), plus CRUD HTTP endpoints under `/api/msds/user-tm`, `/api/msds/user-mappings`, and `/api/msds/user-policies`.
- **L3 Context2 Governance Adapter (`web/src/context-governor.js` + `web/src/production-orchestrator.js`)**: Refactor `governContext`, `buildStructuredContext2`, and `refineContext2WithSpecifications` to merge rules using the 4-tier priority chain: `runtime overrides > user_config.db (TM/mappings/policies) > optional domain pack > L2 universal governance`.
- **Verification & Static Gate (`web/scripts/lint_code_invariants.mjs` + `web/tests/test_context2_governance_layer.mjs`)**: Enforce `LINT-CTX2-PURE-01` and verify priority override, zero-hardcoding purity, and translation gap reporting.

## Impact
- Affected specs: `context2-governance`
- Affected code: `web/src/context-universal-governor.js` (new), `web/src/user-config-db.js`, `web/src/msds-api-controller.js`, `web/src/context-governor.js`, `web/src/production-orchestrator.js`, `web/scripts/lint_code_invariants.mjs`, `web/tests/test_context2_governance_layer.mjs` (new)
- Preserved as stable/unchanged: `web/src/recognition-engine.js`, `web/src/template-topology-recognizer.js`, `web/src/topology-plugin-slot.js`, `web/src/docx-engine.js`
