# l2-audit-ui-l1-and-cohesion Specification

## Purpose
Align all mechanical auditors strictly to `EffectiveTopology` + injected L1 policies, isolate UI rendering/annotation layers from domain packs and in-place mutations, and decompose all 9 oversized (`>50 KB`) modules cleanly with recursive static lint coverage.

## Requirements

### Requirement: Policy-Driven Audit Conformance & UI Layer Isolation (`[ISSUE-16]`, `[ISSUE-18]`, `[ISSUE-20]`, `[ISSUE-21]`)
`universal-mechanical-audit.js` MUST audit alignment, row heights, tolerances, CJK purity, and label equivalence purely from `EffectiveTopology` and injected L1 policies without English stopwords, `0.6` stem overlap, header-based language guessing, or inline disk IO; and `annotation-engine.js` & `render-utils.js` MUST accept injected extractors/styles without static domain imports, SSOT cloning (`normalizedSequence`, `normalizeSlotLabel`), or in-place mutation of rendered `cell` objects.

#### Scenario: BOM alignment & pure UI rendering preserve input immutability and custom topology alignment
- **WHEN** an electronics BOM with left-aligned 4-column tables and `exact` `360 dxa` row height is audited against its `EffectiveTopology`, and rendered in UI editor views with cell editability overrides
- **THEN** mechanical audit reports 0 false `STRUCT_GRID_ALIGN_DRIFT` / `ROW_HEIGHT_DRIFT` errors, `oral` vs `inhalation` slot mismatches are caught cleanly via structural slot/fingerprint comparison, and `renderEditorCell` leaves caller `cell` objects strictly unmutated.

---

### Requirement: Cohesive Modularization (`<= 50 KB`) & Recursive Lint Coverage (`[ISSUE-22]`)
Every non-legacy module in `web/src/` MUST remain under `50 KB` by extracting cohesive submodules per layer (`ooxml/`, `editor/`, `topology/`, `governance/`, `orchestrator/`, `audit/`), while `lint_code_invariants.mjs` MUST recursively verify all non-legacy submodules under `web/src/**` with zero hardcoding/silent-catch violations.

#### Scenario: Automated static guard verifies zero `>50 KB` L2 files and recursively scans all submodules
- **WHEN** `npm run lint` runs after Batch 4 modularization
- **THEN** zero non-legacy L2 modules exceed `50 KB`, all submodules under `web/src/{ooxml,editor,topology,governance,orchestrator,audit}/` pass all L2 invariant checks (`0` violations), and public API facades maintain clean ESM exports for UI, MCP, and API callers.
