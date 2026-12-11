# Proposal: L1-Driven Structural-Shape Branching (`branch_kv_sequence_by_shape`)

## 1. Problem Statement
In MSDS documents (e.g., Section 13), different source documents exhibit fundamentally different structural topologies:
- **Shape A (Preamble + Single Disposal KV)** — seen in golden templates (`PA-4821A`, `PU-202C`, `template_guanzhi_cn`): leading `EXPLANATION` paragraph(s) followed by a single `2_COL_KV` item (`处理方法：` as `SUB_LABEL`, no sequence prefix).
- **Shape B (Parallel Titled KV Items without Preamble)** — seen in `PU-8112`: `0` leading `EXPLANATION` paragraphs and `>= 2` parallel titled `2_COL_KV` items (`Waste Disposal Method`, `Empty Container Precautions`). Currently, these remain unsequenced `SUB_LABEL` items, causing inconsistent hierarchy and missing `13.1` / `13.2` sequence alignment.
- **Shape C (Pure Prose / Boundary)** — `EXPLANATION` only (0 or 1 non-parallel items), where no labels or sequence numbers should be fabricated.

## 2. Proposed Solution
Introduce a **zero-hardcoding L2 structural-shape operator** `branch_kv_sequence_by_shape` in `governance-policy-engine.js`, declared and parameterized entirely in **L1** (`msds-chemical-domain-pack.json` `l1Policies`), and ensure `structured-context-rows.js` triggers `formatLaserTabs` whenever a `post_section_items` policy dynamically promotes `SUB_LABEL` items to `SEQ_LABEL`.

## 3. Scope & Constraints
- **L2**: Pure structural-shape algorithm (`leadingExplanationCount`, `parallelKvCount`, `effectiveTopology.typographyProfile.docMultiColTabDxa`); zero hardcoded section numbers or domain literals.
- **L1**: Declarative policy `msds_s13_structural_shape_branching` in `msds-chemical-domain-pack.json`.
- **Verification**: Independent `/ortho-audit`, regression test suite (`npm run test:regression`), unit test covering Shape A/B/C + FP/FN probes, and `PU-8112` regeneration + physical verification.
