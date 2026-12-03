## 1. L2 Universal Content-Role Policy Engine & Action Ledger
- [x] 1.1 Define `UNIVERSAL_CONTENT_ROLES`, `UNIVERSAL_ROLE_POLICIES`, `governByContentRole`, `extractNumericAndCasFingerprints`, `verifyFactFingerprints`, and `buildGovernanceActionLedger` in `web/src/context-universal-governor.js`.

## 2. Externalize Remaining Hardcoding from context-governor.js
- [x] 2.1 Move `STANDARD_SECTION_TITLE_EN`, `labelEnMap`, `section3NotesRules`, and CN/EN `defaultFallbacks` into `web/src/packs/msds-chemical-domain-pack.json`.
- [x] 2.2 Refactor `web/src/context-governor.js` to consume role policies, pack-backed maps/fallbacks, policy switches (`appendModelToProductName`, etc.), and emit `actionLedger`.

## 3. Static Guard & Verification
- [x] 3.1 Expand `LINT-CTX2-ADAPTER-PURE-01` in `web/scripts/lint_code_invariants.mjs`.
- [x] 3.2 Extend `web/tests/test_context2_governance_layer.mjs` to test role policies, numeric/CAS fingerprint verification, and zero-user-data cold-start `actionLedger`, then run full tests, lint, and `openspec validate context2-role-policy-and-bootstrap --strict`.
