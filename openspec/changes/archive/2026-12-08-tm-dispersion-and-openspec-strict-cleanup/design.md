# Technical Design: L1 Dispersion TM Separation & OpenSpec Backlog Remediation

## 1. Three-Layer Allocation (L1 / L2 / Test Fixture)
- **L2 Core Engine**: **0 modifications** (`web/src/context-governor.js` `translateChemicalTerm` already executes `chemDict[trimmed]` exact lookup before `termPatternRules` and `regexTermRules` sequentially).
- **L1 Data & Policy (`msds-chemical-domain-pack.json`, `translation-memory.json`)**:
  - Preserve ingredient identity: `"羟基丙烯酸酯聚合物"` (`Section 3` constituent) stays mapped to `"Hydroxy acrylic polymer"`.
  - Add exact dispersion keys in `.chemicalDict`: `"羟基丙烯酸分散体": "Hydroxy acrylic dispersion"`, `"水性羟基丙烯酸分散体": "Waterborne hydroxy acrylic dispersion"`, `"水性羟基丙烯酸二级分散体": "Waterborne hydroxy acrylic secondary dispersion"`.
  - Insert specific dispersion `.regexTermRules` ahead of `"羟基.*丙烯酸"` (`-> "Hydroxy acrylic polymer"`) so compound dispersion phrases never collapse into `polymer`, while non-dispersion `"羟基丙烯酸酯聚合物"` or `"羟基丙烯酸"` continue matching `Hydroxy acrylic polymer`.
- **OpenSpec Hygiene (L1 Governance Assets)**:
  - **55 Specs**: Parse existing `### Requirement:` titles & bodies in each of the 55 failing `openspec/specs/*/spec.md` files and author accurate, spec-specific `## Purpose` paragraphs (>= 60 chars, non-placeholder, non-TBD).
  - **35 Changes**:
    1. *Capability changes already implementing valid system rules* (missing only `## ADDED Requirements` or `#### Scenario:`): restore delta section header and concrete `#### Scenario:` blocks, and archive those with `pending === 0` (`npx openspec archive --yes`), or leave incomplete ones valid in `openspec/changes/`.
    2. *Per-model production / audit / maintenance notes with non-delta text in `specs/`*: relocate raw notes intact to `notes/` inside the same change folder (so zero historical content is lost), add `.openspec.yaml` (`schema: spec-driven`, `skip_specs: true`), and archive completed ones (`pending === 0`) via `npx openspec archive --skip-specs --yes` so `openspec/specs/` stays unpolluted by one-off run logs while `npx openspec validate --all --strict` hits 100% pass.

## 2. Verification Plan
- `node web/tests/test_golden_corpus_benchmark.mjs` & `npm run test:regression --prefix web` (confirming `PA-4821A` golden benchmark compatibility & zero L2 invariants broken).
- `PA-3395` Stage A -> B (`Hydroxy acrylic dispersion` verified in S1 of `PA-3395 msds_EN Guanzhi/Guocai` DOCX + PNG + `PA-3395_context3.md`, S3 constituent kept `Hydroxy acrylic polymer`), `lint:grounding`, `--verifyAuditReports`, and SHA-256 overwrite of the 4 EN archive deliverables (preserving all existing `*tds*` and CN files).
- `npx openspec validate --all --strict` -> **Exit `0` (`failed === 0`)**.
