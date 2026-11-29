# Context Governor Purity Specification

## ADDED Requirements

### Requirement: Externalized Optional Domain Pack for Context2
All concrete chemical/transport translation dictionaries, UN proper shipping name tables, default fallback prose, and scenario-specific term replacement rules MUST be stored in `web/src/packs/msds-chemical-domain-pack.json` (or `user_config.db`) rather than hardcoded inline inside `web/src/context-governor.js`.

#### Scenario: Custom domain pack overrides default terms without code changes
- **WHEN** `governContext` or `buildStructuredContext2` is invoked with a custom `domainPack` or SQLite `user_config.db` entries
- **THEN** term translation and scenario rules MUST resolve from the provided data pack and SQLite user rules rather than hardcoded branches.

### Requirement: Static Purity Guard for context-governor.js
`web/scripts/lint_code_invariants.mjs` MUST enforce `LINT-CTX2-ADAPTER-PURE-01` on `web/src/context-governor.js` to block inline chemical heuristic regexes, hardcoded product codes, or company names.

#### Scenario: Lint verifies context-governor.js purity
- **WHEN** `npm run lint --prefix web` executes
- **THEN** `LINT-CTX2-ADAPTER-PURE-01` MUST report 0 violations on `web/src/context-governor.js`.
