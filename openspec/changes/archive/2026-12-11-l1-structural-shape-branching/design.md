# Design: L1-Driven Structural-Shape Branching

## 1. Three-Way Architecture Split (Engine / Schema / Fixture)
- **Engine (L2 — `governance-policy-engine.js`, `structured-context-rows.js`)**:
  - `UNIVERSAL_OPERATORS.branch_kv_sequence_by_shape(unit, params, effectiveTopology, context)`: pure structural-shape primitive. Zero section IDs, zero business words.
  - `structured-context-rows.js`: passes `sectionNumber: Number(s)` inside `unit` to `post_section_items` operators and tracks `hasPostSectionUpdate` so `formatLaserTabs` is emitted whenever `post_section_items` promotes items to `SEQ_LABEL`.
- **Schema (L1 — `packs/msds-chemical-domain-pack.json`)**:
  - Adds policy `msds_s13_structural_shape_branching` under `l1Policies` (`stage: "post_section_items"`, `match: { allowedSections: [13] }`, `op: "branch_kv_sequence_by_shape"`, `params: { maxLeadingExplanations: 0, minParallelKvItems: 2, targetRole: "SEQ_LABEL", preserveExistingSeq: true }`).
- **Fixture (Regression & Unit Tests)**:
  - Unit tests covering Shape A (`PA-4821A` style), Shape B (`PU-8112` style), Shape C (pure prose), plus FP/FN adversarial probes, and `PU-8112` end-to-end production.

## 2. Class A–D Classification & Axiom 85 4-Part Universality Proof
- **Class D (Missing Universal Structural Primitive)** + **Class B (L1 Section Policy)**:
  1. **Context Stripping**: `branch_kv_sequence_by_shape` contains zero `"13"`, `"处理方法"`, `"废弃"`, or `"PU-8112"` literals; it operates solely on `EXPLANATION` vs `2_COL_KV` item counts.
  2. **Non-Externalizability**: Structural promotion of `items` requires mutating `item.role`, `item.seq`, `item.labelCn`, `item.labelEn`, `item.indentDxa` and triggering `formatLaserTabs` in the pipeline.
  3. **Universal Invariant**: In any structured document section, a section with no leading prose preamble and `N >= minParallelKvItems` parallel `2_COL_KV` titled blocks is a multi-subitem outline that requires consistent `${sec}.${i}` sequencing, whereas a section with a leading prose preamble or `< minParallelKvItems` KV blocks must preserve its existing hierarchy.
  4. **>= 2 Orthogonal Scenarios**:
     - Scenario 1: MSDS Section 13 (`PU-8112` parallel disposal/container headings vs `PA-4821A` preamble + single disposal KV).
     - Scenario 2: Any other structured section (e.g., Section 4 First-Aid or Section 10 Stability) configured via L1 `allowedSections` where some sources use a prose preamble + single KV while others use `>= 2` parallel unnumbered KV headings.

## 3. Q3 `if` Check & Bidirectional Adversarial Probes
- **Condition**: `leadingExplanationCount <= maxLeadingExplanations && kvItems.length >= minParallelKvItems`
  - **FP Probe**: `PA-4821A` S13 has 1 leading `EXPLANATION` + 1 `2_COL_KV` (`处理方法：`). Both conditions fail (`1 > 0` and `1 < 2`) -> `NOOP` (no false-positive `13.1` added).
  - **FN Probe**: `PU-8112` S13 has 0 leading `EXPLANATION` + 2 `2_COL_KV` (`Waste Disposal Method`, `Empty Container Precautions`). Both conditions pass (`0 <= 0` and `2 >= 2`) -> `UPDATED` to `13.1` and `13.2` `SEQ_LABEL`.
  - **Already-Sequenced Probe**: If items already have `seq` (e.g., `13.1`, `13.2`) and `preserveExistingSeq: true`, existing `seq` is preserved without double-prefixing (`13.1 13.1 ...`).
