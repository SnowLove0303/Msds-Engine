# l3-dual-parameterization Specification

## Purpose
Drive L3/ACL governance, source extraction, and handoff purely through EffectiveTopology parameters and self-describing L1 user policies via universal operators, eliminating hardcoded section branches and layout magic numbers.

## Requirements

### Requirement: Zero-Pointer Policy Discovery & Universal Operator Execution
`context-governor.js` and `msds-source-semantic-adapter.js` SHALL NOT contain hardcoded section-number branches (`s === 1/2/3/8/9/11`), layout magic numbers (`420`/`560`), or explicit 1:1 pointers to named L1 rules. Instead, they SHALL:
1. Load active self-describing `l1Policies[]` (`{ id, stage, priority, match, op, params }`);
2. Compare each unit's runtime/topology state against `policy.match` to automatically discover applicable user policies;
3. Execute purely via `UNIVERSAL_OPERATORS[policy.op](unit, policy.params, effectiveTopology)`.

#### Scenario: Standard MSDS governance parity via auto-discovered L1 policies
- **WHEN** running `governContext` and `recognizeSourceDocx` on standard 16-section MSDS input with `l1Policies[]` loaded from L1
- **THEN** typo/header normalization, polymer note migration, 8.1/8.2 ordering & OEL splitting, and hand-protection aggregation SHALL be auto-discovered and executed with equivalent output to pre-refactor behavior.

#### Scenario: Adding a new L1 policy requires zero execution-layer code edits
- **WHEN** a new self-describing rule using an existing universal operator (e.g., `text_replace` or `block_reorder`) is added to `l1Policies[]` for a heterogeneous non-16-section template
- **THEN** the execution layer SHALL auto-discover and apply it with `git diff == 0` in L2/L3 source files.

### Requirement: Dynamic Handoff Boundaries in msds-handoff.js
`msds-handoff.js` SHALL validate section bounds against dynamic `templateTopology.sectionsCount` (when provided) instead of hardcoded `16`, and SHALL separate regular KV rows from multi-column record rows by resolved header row position rather than hardcoded `row.index >= 3`.

#### Scenario: Multi-column component table starting after row 3
- **WHEN** a source table has preamble rows pushing the component header row to `row.index === 4`
- **THEN** `msds-handoff.js` SHALL extract regular KV facts before the header row and component rows after the header row without truncating at `row.index >= 3`.
