# outline-container-nesting Specification

## Purpose
Provide generic, L1-policy-driven container note consolidation, stack-based outline nesting (`openGroupsByLevel`), conditional parent-label gating, and duplicate suppression across multi-section structured documents without domain-specific literals.

## Requirements

### Requirement: Generic Nested Container Header Hierarchy & Sibling Popping (`[ISSUE-01]`, `[ISSUE-04]`)
`classifyOutlineHierarchy` and outline parent-preservation logic MUST preserve declared multi-child container headers against premature single-value folding, promote a declared nested child `GROUP_HEADER` appearing after a container's `VALUE_LINE` to `hierarchyLevel = parentGroupLevel + 1` (e.g. `L2`) with its following child values at `L3`, and pop back to the outer sibling level (`L1`) for subsequent non-child headers without hardcoding any domain literals or section numbers.

#### Scenario: Nested substance note container preserves parent L1, nests description L2 + GHS Classification L2 -> hazards L3, and pops back on unrelated headers
- **WHEN** an outline under `2.1` contains `请注意以下物质：` (declared container), followed by description `VALUE_LINE`, followed by `GHS分类：` (declared child under `请注意以下物质：`), followed by 5 hazard items, followed by `2.2 标签要素` or an unrelated sibling header
- **THEN** `请注意以下物质：` stays un-folded at `hierarchyLevel = 1` (`SUB_LABEL`, bold), the description sits at `hierarchyLevel = 2` (`VALUE_LINE`), `GHS分类：` sits at `hierarchyLevel = 2` (`SUB_LABEL`, bold), all 5 hazard items sit at `hierarchyLevel = 3` (`VALUE_LINE`), and subsequent headers reset cleanly to `0`/`1`.

#### Scenario: Section 2.4 hanging siblings remain equal at L1 (Negative / FP Guard)
- **WHEN** a numbered section contains two un-nested hanging sibling headers separated by `VALUE_LINE`s (such as `2.4` -> `预防措施：` -> safety items -> `事故响应：`)
- **THEN** `事故响应：` MUST remain at `hierarchyLevel = 1` (never promoted to `L2` under `预防措施：`).

---

### Requirement: L1-Driven Container Note Consolidation & Ordered Threshold Placement (`[ISSUE-02]`, `[ISSUE-03]`)
The pure L2 primitive `consolidateOutlineNoteBlocks` MUST consume L1 declarative `noteConsolidationRules` to merge matching modifier/threshold clauses onto the primary block description line prior to declared child sub-group lists and omit duplicate trailing items already covered inside a sibling child sub-group within the same block, while leaving blocks without matching modifiers/sub-groups untouched.

#### Scenario: DMEA salt note merges specific concentration limit before GHS Classification without repeating H335 (CN & EN)
- **WHEN** migrated Section 3 footnotes contain `请注意以下物质：`, `N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于2.0%`, `GHS分类：...；特异性靶器官系统毒性（一次接触）3 H335`, `特定阈值浓度≥5%`, and trailing `特异性靶器官系统毒性（一次接触）3 H335`
- **THEN** `consolidateOutlineNoteBlocks` emits `[ "请注意以下物质：", "N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于2.0%，特定阈值浓度≥5%；", "GHS分类：依然液体3 H226；急性毒性4 吸入性 H332；急性毒性4 经皮H312；皮肤腐蚀1B H314；特异性靶器官系统毒性（一次接触）3 H335" ]`
- **AND** `buildStructuredContext2` translates cleanly into English (`Please note the following substance:`, `N,N-Dimethylethanolamine, neutralizing agent, chemically bound as a salt, mass concentration < 2.0%, specific concentration limit ≥ 5%;`, `GHS Classification:`) with zero duplicate lines and zero Chinese residue in EN output.

#### Scenario: Single-line substance note without threshold or child group remains untouched (Boundary Guard)
- **WHEN** a source note contains only `请注意以下物质：` + `组件X < 2.0%` without any `特定阈值浓度` or `GHS分类：` child lines
- **THEN** `consolidateOutlineNoteBlocks` performs zero mutation and standard outline rules apply unchanged.

---

### Requirement: Domain-Agnostic Non-MSDS Blind Execution & PA-3395 Re-Production Integrity
All L2 outline changes (`outline-parity-primitives.js`, `context-universal-governor.js`, `context-governor.js`) MUST pass `lint_code_invariants.mjs` (`0` violations), pass blind non-MSDS L1 rule swapping with `L2 git diff == 0`, keep all runtime DOCX writer modules untouched (`git diff == 0`), and re-produce verified `PA-3395` CN/EN deliverables cleanly.

#### Scenario: Blind Electronics BOM RoHS notice passes L1->L2+L2->L3 nesting and sibling pop with zero L2 edits
- **WHEN** an Electronics BOM domain supplies L1 `noteConsolidationRules` (`Restriction Notice:` -> plasticizer limit + exemption threshold + `Hazard Endpoints:` -> 3 items + trailing duplicate)
- **THEN** the engine nests `L1 -> L2 + L2 -> L3` with threshold consolidated cleanly before `Hazard Endpoints:`, suppresses only the block duplicate, and passes Stage A/B without any code changes.
