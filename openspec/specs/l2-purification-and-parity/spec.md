# l2-purification-and-parity Specification

## Purpose
Enforce zero-hardcoding purity across L2 core modules with hardened static gates, IoC decoupling, capability-preserving parameterization, and parity/heterogeneous regression verification.

## Requirements

### Requirement: L2 Zero-Hardcoding Static Gate Coverage
The static invariant linter (`web/scripts/lint_code_invariants.mjs`) SHALL cover all purified L2 core modules (`ooxml-io.js`, `template-editor.js`, `audit-planner.js`, `production-orchestrator.js`, `universal-mechanical-audit.js`, etc.) and SHALL block hardcoded product model literals, fixed section-number branches, layout magic numbers (`420`, `560`, `80.28`), and silent `catch {}` blocks.

#### Scenario: Linter rejects hardcoded model literal or silent catch in L2
- **WHEN** an L2 core module contains a hardcoded model regex (e.g., `/PEA-4139/`) or an empty/silent `catch (e) {}`
- **THEN** `npm run lint:code` SHALL exit with non-zero code and report the exact file and line violation.

### Requirement: Capability-Preserving Parameterization for L2 Primitives
L2 primitives SHALL replace hardcoded business tokens and constants with parameterized contracts fed by `EffectiveTopology` or L1 domain packs without losing production behavior:
1. `ooxml-io.js` SHALL replace template placeholder model tokens using caller/topology-provided `placeholderTokens` and extract product models using injected `slotMatchers`.
2. `template-editor.js` SHALL migrate `<w:drawing>` nodes using caller/L1-provided `mediaSlotRules` rather than hardcoded `[象形图|Pictogram]`.
3. `audit-planner.js` and `production-orchestrator.js` SHALL accept injected `domainAuditors` and `l1ConfigProvider` via IoC, derive geometry/row expectations from `EffectiveTopology` and L1 policy, and surface PDF page check errors explicitly instead of silent `catch`.
4. `universal-mechanical-audit.js` SHALL derive valid indent tier upper bounds dynamically from `EffectiveTopology` instead of hardcoding `560`.

#### Scenario: Standard MSDS parity preserved after L2 purification
- **WHEN** running a standard 16-section MSDS production with L1 domain pack / topology parameters injected
- **THEN** header/footer placeholder replacement, pictogram drawing migration, indent audit, and bilingual fidelity audit SHALL produce equivalent results to pre-refactor behavior.

#### Scenario: Heterogeneous non-16-section template succeeds with zero L2 diff
- **WHEN** running an 8-section or custom-indent (> 560 dxa) template with its own L1 profile
- **THEN** L2 core modules SHALL execute without modifying any L2 source file (`git diff == 0` in L2).
