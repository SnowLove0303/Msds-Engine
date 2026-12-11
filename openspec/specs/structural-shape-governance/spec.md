# structural-shape-governance Specification

## Purpose
Defines the zero-hardcoding L1-driven structural-shape branching mechanism (`branch_kv_sequence_by_shape`) and post-section `formatLaserTabs` emission so heterogeneous section geometries (preamble + single KV vs. parallel titled KVs vs. pure prose) are normalized without hardcoded section IDs or domain literals.

## Requirements

### Requirement: L1-Driven Structural-Shape KV Sequence Branching
The governance engine SHALL provide a generic `post_section_items` operator `branch_kv_sequence_by_shape` that branches solely on structural geometry (`leadingExplanationCount` and `parallelKvCount`) and L1 parameters (`maxLeadingExplanations`, `minParallelKvItems`, `targetRole`), without hardcoding section numbers or domain literals.

#### Scenario: Shape A (Leading Explanation + Single KV) Remains Unsequenced
- **WHEN** a section has `leadingExplanationCount > maxLeadingExplanations` (e.g., 1+ leading `EXPLANATION` paragraphs followed by `处理方法：`)
- **THEN** `branch_kv_sequence_by_shape` returns `NOOP` and preserves existing `SUB_LABEL` roles without adding sequence prefixes.

#### Scenario: Shape B (Zero Leading Explanation + Parallel KVs) Promotes to Sequenced Labels
- **WHEN** a section has `leadingExplanationCount <= maxLeadingExplanations` (0) and `parallelKvCount >= minParallelKvItems` (e.g., 2 parallel `2_COL_KV` `SUB_LABEL` items `Waste Disposal Method` and `Empty Container Precautions`)
- **THEN** `branch_kv_sequence_by_shape` promotes each parallel KV item to `SEQ_LABEL` with `${sectionNumber}.${index}` prefixes (`13.1`, `13.2`), preserves `2_COL_KV` placement, and sets `indentDxa` from `effectiveTopology.typographyProfile.docMultiColTabDxa`.

#### Scenario: Shape C (Pure Prose / Below Threshold) Does Not Fabricate Labels
- **WHEN** a section has `parallelKvCount < minParallelKvItems` (e.g., pure `EXPLANATION` paragraphs or a single `SUB_LABEL`)
- **THEN** `branch_kv_sequence_by_shape` returns `NOOP` without fabricating labels or sequence numbers.

### Requirement: Dynamic Laser Tab Formatting After Post-Section Promotion
When a `post_section_items` policy dynamically updates a section to contain `SEQ_LABEL` items, `structured-context-rows.js` SHALL emit `formatLaserTabs` even if the static template's `effectiveTopology.sections[s].hasSequencedKv` was `false`.

#### Scenario: Template Without Sequenced S13 Still Receives Laser Tab Alignment on Shape B
- **WHEN** `effectiveTopology.sections[13].hasSequencedKv` is `false` (template is Shape A) and `branch_kv_sequence_by_shape` promotes S13 items to `SEQ_LABEL`
- **THEN** `editorOps` includes `{ op: 'formatLaserTabs', sectionNumber: 13, rulerDxa }`.
