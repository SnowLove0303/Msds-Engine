# Design: Outline Container Nesting & L1-Driven Note Consolidation

## 1. Tri-Partite Allocation (`Engine Primitives` / `Pluggable Schema` / `Sample Fixtures`)

| Category | Layer | Paths | Responsibility & Strict Boundary |
| :--- | :--- | :--- | :--- |
| **Engine Primitives** | `L2` Core | `web/src/outline-parity-primitives.js` (primary new pure fns), `web/src/context-universal-governor.js` (wiring) | Zero business literals, zero section numbers. Implements `consolidateOutlineNoteBlocks(lines, rules)` & `buildOutlineGroupHierarchyHints(mappings, rules)`; extends `classifyOutlineHierarchy` with generic parent-stack nesting (`options.nestedGroupParents`). |
| **ACL Boundary** | `L3` ACL | `web/src/context-governor.js` | Passes `s2Mappings`-derived `preserveHangingLabelPattern` (incl. `parentGroup` stems), `nestedGroupParents`, and `l1Policy.noteConsolidationRules`; fixes `activeTopGroup` propagation so child value lines immediately following a mapped `SUB_LABEL` stay in the mapped bucket rather than stale `sourceParentGroup`. |
| **Pluggable Schema & User Data** | `L1` Data/Policy | `web/src/packs/msds-chemical-domain-pack.json`, `web/src/user-config-db.js`, `web/data/user_config.db` | Declarative `noteConsolidationRules` (regex anchors, `appendToDescPatterns`, separators, `dedupeTrailingWithinBlock`), `user_label_mappings` seeds (`请注意以下物质：` under `2.1` @ `L1`, `GHS分类：` under `请注意以下物质：` @ `L2`), and EN TM entries (`特定阈值浓度≥5%` combined note). |
| **Sample Fixtures & Verification** | Tests / Deliverables | `web/tests/test_universal_outline_s1_s8_parity.mjs`, `PA-3395` output/archive | Positive CN/EN parity, Section 2.4 sibling FP guard, blind non-MSDS Electronics BOM swap (`L2 git diff == 0`), and `PA-3395` 8-file Stage A->B re-production + `--verifyAuditReports` + 150 DPI PNG inspection. |

## 2. Class A–D Classification & Monolith Prevention
- **Class B (Policy/Taxonomy Mapping)**: Whether `"请注意以下物质："` is a container in `2.1`, whether `"GHS分类："` nests under `"请注意以下物质："` rather than `"2.1"`, and how `"特定阈值浓度≥5%"` combines with `"N,N-二甲基乙醇胺..."` before `"GHS分类："` are strictly domain/business layout policies -> **solved declaratively in L1**.
- **Class D (Missing Universal Mechanism in L2)**:
  1. `classifyOutlineHierarchy` lacked a structural parent stack allowing declared child `GROUP_HEADER` (`L2`) to nest under an open `L1` container after a `VALUE_LINE` (without conflating with sibling `L1` headers like `2.4` `事故响应：`), and lacked clean pop behavior back to `L1`.
  2. `L2` lacked a pure regex/structure-driven `consolidateOutlineNoteBlocks` operator for assembling multi-line container notes, and `context-governor.js` lacked `activeTopGroup` tracking for plain value children beneath mapped hanging subheaders.
- **No Monolith Stacking (`AGENTS.md §4`)**: Non-trivial pure algorithms (`consolidateOutlineNoteBlocks`, `buildOutlineGroupHierarchyHints`, active group hint normalization) reside cleanly in the `14 KB` module `web/src/outline-parity-primitives.js`; `context-governor.js` / `context-universal-governor.js` only receive compact orchestration wiring. All DOCX writer modules (`template-editor.js`, `ooxml-io.js`, `universal-editor-primitives.js`, `topology-matcher.js`, `universal-mechanical-audit.js`, `topology-audit-primitives.js`) remain **`git diff == 0`**.

## 3. Axiom 85 4-Dimensional Universality Justification
1. **Context Stripping**: No hardcoded `"请注意以下物质"`, `"二甲基乙醇胺"`, `"特定阈值浓度"`, `"GHS分类"`, `"H335"`, `"PA-3395"`, or section number `"2"` exists in `outline-parity-primitives.js` or `context-universal-governor.js`. Every pattern and join delimiter is injected from L1.
2. **Why Not Solvable Exclusively in L1**: L1 mappings alone cannot execute nested `GROUP_HEADER` depth transitions (`L1 -> L2(desc) + L2(subGroup) -> L3(values)`), prevent `normalizeOutlineLines` Pass 2 from collapsing a declared parent container with its first child value, merge declared out-of-order clauses prior to sub-lists, or carry mapped `activeTopGroup` across child `VALUE_LINE`s.
3. **Universal Invariant**: Any L1-declared multi-child container header remains hanging (`L1`), merges any declared modifier lines into its lead value line (`L2`) before child groups, nests declared child sub-headers (`L2`) with their items (`L3`), pops non-child siblings back to `L1`, and omits only intra-block duplicate trailing lines already emitted under a sibling child group.
4. **$\ge 2$ Orthogonal Scenarios + Adversarial Probes (FP & FN)**:
   - Scenario 1: `PA-3395` CN & EN `2.1` (`420 -> 780 -> 1140 -> 1500 dxa` CN; `420 -> 705 -> 990 -> 1275 dxa` EN) + `2.4` sibling preservation (`事故响应：` stays `L1`).
   - Scenario 2 (Blind Non-MSDS): Synthetic Electronics RoHS container notice (`L2 git diff == 0`, custom L1 rule + mappings) -> `L1 -> L2 + L2 -> L3`, threshold merged before `Hazard Endpoints:`, duplicate `Item 3` dropped once, sibling `Disposal:` popped back to `L1`.
   - FP Probe: Simple un-nested `请注意以下物质：` + single value line without threshold/child group continues folding normally; un-declared `GROUP_HEADER`s after `VALUE_LINE` (`预防措施：` -> val -> `事故响应：`) stay siblings at `L1`.
   - FN Probe: Output keeping `特定阈值浓度` in `L3` under `GHS分类:` or repeating `H335` fails structural & block assertions.

## 4. Concrete Input -> Determination -> Output Examples

### Positive Example (`PA-3395` CN / EN)
- **Input (Migrated Notes)**:
  `请注意以下物质：` / `N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于2.0%` / `GHS分类：依然液体3 H226；急性毒性4 吸入性 H332；急性毒性4 经皮H312；皮肤腐蚀1B H314；特异性靶器官系统毒性（一次接触）3 H335` / `特定阈值浓度≥5%` / `特异性靶器官系统毒性（一次接触）3 H335`
- **Output (`PA-3395` DOCX / Context 2)**:
  - `[L1 | bold]` `请注意以下物质：` / `Please note the following substance:`
  - `[L2 | regular]` `N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于2.0%，特定阈值浓度≥5%；` / `N,N-Dimethylethanolamine, neutralizing agent, chemically bound as a salt, mass concentration < 2.0%, specific concentration limit ≥ 5%;`
  - `[L2 | bold]` `GHS分类：` / `GHS Classification:`
  - `[L3 | regular]` `依然液体3 H226` / `Flammable liquid 3 H226` ... `特异性靶器官系统毒性（一次接触）3 H335` / `Specific target organ toxicity (single exposure) 3 H335` (once only).

## 5. Planned Changes & Freeze Commitment Lists (Gate 2 Dual Lists)
- **Planned Modifications**:
  - `web/src/outline-parity-primitives.js` (cohesive pure primitives)
  - `web/src/context-universal-governor.js` (wiring `nestedGroupParents` & stack tracking in `classifyOutlineHierarchy`)
  - `web/src/context-governor.js` (wiring `consolidateOutlineNoteBlocks`, `parentGroup` in `preserveHangingLabelPattern`, `activeTopGroup` in bucket routing)
  - `web/src/packs/msds-chemical-domain-pack.json`, `web/src/user-config-db.js`, `web/data/user_config.db` (L1 declarative `noteConsolidationRules`, `user_label_mappings` seeds, EN TM rule refinement)
  - `web/tests/test_universal_outline_s1_s8_parity.mjs` (unit + blind non-MSDS + FP/FN verification)
  - `PA-3395` production outputs + archives (`MSDS` 8 deliverables only), `CHANGELOG.md`, `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md`, `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`, Docker container.
- **Keep-Untouched Freeze Commitment**:
  - All DOCX XML writers & topology auditors: `template-editor.js`, `ooxml-io.js`, `universal-editor-primitives.js`, `topology-matcher.js`, `topology-audit-primitives.js`, `universal-mechanical-audit.js` -> **`git diff == 0`**.
  - Existing `PA-3395` `*tds*` 13 files & settled historical baselines (`PA-4821A`, `PA-4300F`, `PA-4902` archives) -> **0 bytes modified**.
