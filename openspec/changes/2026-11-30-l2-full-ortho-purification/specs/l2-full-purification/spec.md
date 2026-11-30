# Spec: L2 通用层全量净化不变量

## Requirement: L2 Zero-Hardcoding & Pure Primitive Naming
- All L2 core modules MUST have 0 `sectionNumber === N`, 0 magic width/indent constants (`420`, `480`, `9579` derived from fontSize/geometryProfile), 0 brand literals, and 0 domain-numbered primitive names (`formatSection3Grid` -> `formatMultiColGrid`).
- `lint_code_invariants.mjs` MUST enforce these invariants across all purified L2 modules.
