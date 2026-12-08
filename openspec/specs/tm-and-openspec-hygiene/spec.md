# tm-and-openspec-hygiene Specification

## Purpose
Enforce explicit separation between dispersion product names (`羟基丙烯酸分散体` -> `Hydroxy acrylic dispersion`) and acrylic polymer constituents (`羟基丙烯酸酯聚合物` -> `Hydroxy acrylic polymer`) inside L1 lexicon assets while maintaining repository-wide `openspec validate --all --strict` zero-failure compliance.

## Requirements

### Requirement: Distinction Between Dispersion Product Names and Acrylic Polymer Constituents in L1 Lexicon
The L1 domain pack (`web/src/packs/msds-chemical-domain-pack.json`) and L1 translation memory (`web/src/translation-memory.json`) **SHALL** explicitly map `"羟基丙烯酸分散体"` (`Hydroxy acrylic dispersion`) and its waterborne variants cleanly without shadowing Section 3 polymer constituents (`"羟基丙烯酸酯聚合物"` -> `Hydroxy acrylic polymer`), and any generic regex fallback rule in `regexTermRules` MUST NOT precede more specific dispersion regex patterns.

#### Scenario: Section 1 dispersion name and Section 3 acrylic polymer translate distinctly
- **WHEN** `translateChemicalTerm` or Stage A translation lookup resolves `"羟基丙烯酸分散体"` alongside `"羟基丙烯酸酯聚合物"`
- **THEN** `"羟基丙烯酸分散体"` resolves to `"Hydroxy acrylic dispersion"` (matching Golden Benchmark `PA-4821A`)
- **AND** `"羟基丙烯酸酯聚合物"` preserves `"Hydroxy acrylic polymer"`.

#### Scenario: Orthogonal non-dispersion acrylic compound continues matching existing term
- **WHEN** a formulation declares `"羟基丙烯酸酯聚合物"` or `"环氧改性丙烯酸聚合物"`
- **THEN** L1 translation lookup continues resolving `"Hydroxy acrylic polymer"` and `"Epoxy modified acrylic polymer"` with zero regression.

### Requirement: Repository-Wide OpenSpec Strict Validation Hygiene
All archived capability specifications in `openspec/specs/` **SHALL** carry meaningful non-placeholder `## Purpose` summaries (>= 50 characters), and all change directories under `openspec/changes/` **SHALL** either define valid delta specs (`## ADDED/MODIFIED/REMOVED Requirements` with `#### Scenario:` blocks) or set `skip_specs: true` in `.openspec.yaml` with non-delta notes stored outside `specs/`, ensuring `npx openspec validate --all --strict` passes with zero errors and zero strict warnings.

#### Scenario: Strict validation runs across entire repository
- **WHEN** an operator or CI runs `npx openspec validate --all --strict`
- **THEN** all active changes and archived specs pass validation (`failed === 0`, exit code `0`) without deleting historical specification or audit notes.
