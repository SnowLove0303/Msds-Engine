# l2-full-purification Specification

## Purpose
Enforce complete elimination of hardcoded section checks, magic layout/indent widths, brand literals, and domain-numbered primitive names across all purified L2 engine modules backed by `lint_code_invariants.mjs`.
## Requirements

### Requirement: L2 Zero-Hardcoding & Pure Primitive Naming
- All L2 core modules MUST have 0 `sectionNumber === N`, 0 magic width/indent constants (`420`, `480`, `9579` derived from fontSize/geometryProfile), 0 brand literals, and 0 domain-numbered primitive names (`formatSection3Grid` -> `formatMultiColGrid`).
- `lint_code_invariants.mjs` MUST enforce these invariants across all purified L2 modules.

#### Scenario: L2 Zero-Hardcoding & Pure Primitive Naming verified
- **WHEN** validating behavior governed by `L2 Zero-Hardcoding & Pure Primitive Naming`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.
