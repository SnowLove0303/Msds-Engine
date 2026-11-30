# Specification: Section 11 Non-Multi-Component Classification & Source Fidelity

## Requirement: No Full-Width Merging Without Multi-Component Condition (R2)
- **SHALL**: In Section 11, `PARADIGM_1_FULL_WIDTH_MERGED` (通栏) SHALL ONLY be used when `>= 2` components appear under the same test condition (`hasMultiSubstanceBlock`).
- **WHEN** Section 11 has `< 2` components and contains `Label：Value` lines, subheadings, and narrative sentences, **THEN** `buildStructuredContext2` SHALL classify them into:
  - `EXPLANATION` (`1_COL_MERGED`, `boldLabel: false`, `bold: false`) for narrative sentences;
  - `SUB_LABEL` (`1_COL_MERGED`, `boldLabel: true`, empty value) for standalone group subheadings (e.g., `急性毒性` / `Acute toxicity`);
  - `2_COL_KV` (`Col 0` bold label, `Col 1` regular value) for `Label：Value` pairs (e.g., `经口和经皮：`, `LD50数据：`, `吸入风险：`).

## Requirement: Zero Exogenous S11 Ghost Rows & Clean Symbols (R1, R3, R4)
- **SHALL**: `该产品无可用的毒理学研究。` and `下面是这些成分的毒理学数据。` SHALL NOT be injected unless present in the source document.
- **SHALL**: Zero-width characters (`[\u200B-\u200D\uFEFF]`) SHALL be stripped during source text normalization, and `healEnSpacing` SHALL normalize `(\d)\s*°C\b` to `$1 °C`.
