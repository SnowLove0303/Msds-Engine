# Context2 Role-Based Governance Specification

## ADDED Requirements

### Requirement: Universal Content-Role Policy Engine
`web/src/context-universal-governor.js` MUST define deterministic universal content roles (`SECTION_HEADER`, `KV_PAIR`, `SUB_LABEL_KV`, `CONCEPT_HIERARCHY`, `PACKED_MULTI_RECORD`, `PROSE_SENTENCE_BLOCK`, `NOTE_ROW`, `MULTI_COL_TABLE_ROW`) and apply role-specific normalization, punctuation, and numeric/CAS fingerprint protection without any hardcoded business dictionaries.

#### Scenario: Role policy normalizes content independently of section number
- **WHEN** `governByContentRole({ role, label, value })` is called for any section
- **THEN** it applies the deterministic policy for that role and returns extracted numeric/CAS fingerprints.

### Requirement: Zero-User-Data Cold-Start Governance Action Ledger
When `user_config.db` and optional domain packs are empty, `context-universal-governor.js` and `context-governor.js` MUST emit an actionable `actionLedger` containing `[GAP-TM]`, `[DECISION]`, `[CONFLICT]`, and `[FINGERPRINT]` entries for Human + Agent governance.

#### Scenario: Cold-start governance with empty user DB and empty domain pack
- **WHEN** `buildStructuredContext2` runs with empty `user_config.db` and an empty `domainPack`
- **THEN** `actionLedger` MUST enumerate untranslated items, empty-value pruning decisions, and numeric/CAS fingerprints instead of silently failing downstream.

### Requirement: Complete Externalization of Remaining Domain Maps and Scenario Policies
`web/src/context-governor.js` MUST NOT embed `STANDARD_SECTION_TITLE_EN`, `labelEnMap`, `translateSection3Notes` chemical regexes, or hardcoded disposal/transport fallback prose; all such data and policy flags MUST come from `msds-chemical-domain-pack.json` or `user_config.db`.

#### Scenario: Expanded static lint verifies zero remaining domain maps in context-governor.js
- **WHEN** `npm run lint --prefix web` runs
- **THEN** `LINT-CTX2-ADAPTER-PURE-01` MUST pass with 0 violations.
