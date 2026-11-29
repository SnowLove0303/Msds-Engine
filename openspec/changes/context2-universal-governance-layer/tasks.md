## 1. L1 User Data & Policy Persistence
- [x] 1.1 Add `user_translation_memory`, `user_field_mappings`, and `user_governance_policies` tables and CRUD helpers in `web/src/user-config-db.js`.
- [x] 1.2 Expose `/api/msds/user-tm`, `/api/msds/user-mappings`, and `/api/msds/user-policies` CRUD endpoints in `web/src/msds-api-controller.js`.

## 2. L2 Pure Universal Content Governance Core
- [x] 2.1 Create `web/src/context-universal-governor.js` with pure deterministic normalization, sentence-count fidelity verification, zero-exogenous validation, 4-tier priority resolver, and pending-gap collector.
- [x] 2.2 Add `LINT-CTX2-PURE-01` static purity guard in `web/scripts/lint_code_invariants.mjs`.

## 3. L3 Context2 Adapter & Orchestrator Wiring
- [x] 3.1 Refactor `web/src/context-governor.js` to delegate pure invariants to `context-universal-governor.js` and load user TM/mappings/policies from `user-config-db.js` using the 4-tier priority chain.
- [x] 3.2 Pass active `presetId`, `templateId`, and `targetLang` context into `governContext` and `buildStructuredContext2` inside `web/src/production-orchestrator.js`.

## 4. Verification
- [x] 4.1 Add `web/tests/test_context2_governance_layer.mjs` verifying 4-tier priority (`overrides > user_config.db > domainPack > pending gap`), sentence fidelity, and zero-exogenous invariants.
- [x] 4.2 Run full test suite, `npm run lint --prefix web`, and `openspec validate context2-universal-governance-layer --strict`.
