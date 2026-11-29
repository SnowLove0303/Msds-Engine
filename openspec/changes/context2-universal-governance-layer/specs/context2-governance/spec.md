# Context2 Governance Specification

## ADDED Requirements

### Requirement: Pure Universal Context2 Governance Core
The universal Context2 governance module (`web/src/context-universal-governor.js`) MUST perform deterministic, source-agnostic normalization, sentence-count fidelity verification, zero-exogenous checks, and gap collection without containing any hardcoded business dictionaries, company names, or product-specific rules.

#### Scenario: Missing translation is surfaced without fabrication
- **WHEN** a source phrase has no entry in runtime overrides, SQLite user translation memory, or optional domain packs
- **THEN** the universal governor MUST record it in the pending translation gap list instead of fabricating or substituting an unrelated phrase.

### Requirement: SQLite User Data & Policy Layer for Context2
`web/src/user-config-db.js` MUST persist user-adjustable translation memory (`user_translation_memory`), field/ACL mappings (`user_field_mappings`), and governance policies (`user_governance_policies`) scoped by `global`, `preset`, or `template`, and expose CRUD APIs in `web/src/msds-api-controller.js`.

#### Scenario: User mapping overrides domain pack without touching universal code
- **WHEN** a user saves a custom term mapping or governance policy into `user_config.db` for a preset or template
- **THEN** `governContext` and `buildStructuredContext2` MUST apply the user-configured rule over any optional domain pack.

### Requirement: Static Purity Guard for Universal Context2 Core
`web/scripts/lint_code_invariants.mjs` MUST enforce `LINT-CTX2-PURE-01` on `web/src/context-universal-governor.js` to block any hardcoded company names, product codes, or static business translation dictionaries.

#### Scenario: Lint rejects hardcoded dictionary or company name in universal core
- **WHEN** `npm run lint --prefix web` runs
- **THEN** `LINT-CTX2-PURE-01` MUST report 0 violations on `web/src/context-universal-governor.js`.
