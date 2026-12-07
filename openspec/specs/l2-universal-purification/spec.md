# l2-universal-purification Specification

## Purpose
Enforce zero business literals, zero brand defaults, zero magic layout constants, zero hardcoded section arrays, and zero silent catch blocks across all purified L2 universal modules (`ooxml-io.js`, `topology-matcher.js`, `context-universal-governor.js`, `source-language-primitives.js`, `pdf-converter.js`, `annotation-engine.js`, `context-governor.js`, `msds-api-controller.js`), backed by L1 declarative domain-pack migration and upgraded static lint guards.

## Requirements

### Requirement: Domain-Agnostic L2 Universal Core Modules
Purified L2 core modules (`ooxml-io.js`, `topology-matcher.js`, `context-universal-governor.js`, `source-language-primitives.js`, `pdf-converter.js`, `annotation-engine.js`) SHALL contain zero hardcoded chemical/GHS/MSDS business literals, zero hardcoded company/brand defaults, zero magic layout constants (`420`/`560` dxa), and zero silent `catch {}` blocks; any domain-specific synonyms, label normalizations, unit lists, or subheader patterns SHALL be injected from L1 configuration packs.

#### Scenario: L2 core operates with empty or custom L1 rules
- **WHEN** `normAnchor`, `isTranslatableProseForReverseZh`, `ReviewSession`, and `ooxml-io` section/label helpers are invoked without MSDS domain packs
- **THEN** they perform purely structural operations without referencing chemical names, GHS H-codes, brand identifiers (`guanzhi`/`guocai`), or section-number arrays.

### Requirement: L1-Driven Context Governance Without Magic Numbers or Section Arrays
`context-governor.js` SHALL derive sequence indentation dynamically from `effectiveTopology` / `tplTabStops` (never hardcoded `420`), SHALL derive section numbers dynamically from the active section index `s` (never literal `2`, `11`, or `[4, 5, 6, 7, 10, 12, 13]`), and SHALL load chemical/hazard/temperature/dilution/parent-child rules exclusively from the L1 domain pack.

#### Scenario: Context governance preserves 100% behavioral parity via L1 pack
- **WHEN** `buildStructuredContext2` and `governContext` process Chinese (`PA-4821A` / `PU-218A`) and English (`PA-4300F`) sources with `msds-chemical-domain-pack.json`
- **THEN** all 12 regression suites pass identically with zero hardcoded business regexes or magic numbers inside `context-governor.js`.

### Requirement: Comprehensive Static Anti-Hardcoding Lint Guard
`web/scripts/lint_code_invariants.mjs` SHALL enforce zero-hardcoding invariants across all purified L2 core modules and `msds-api-controller.js`, blocking brand defaults, ternary `420`/`560` magic layout values, hardcoded section-number arrays, and banned domain literals with non-zero exit code.

#### Scenario: Static lint catches regression attempts
- **WHEN** `npm run lint` runs after L2 purification
- **THEN** `lint_code_invariants.mjs` scans the expanded purified L2 module set and exits with `0` violations.
