# Change Proposal: Agent Cognitive Governance Channel, Anti-Bypass Gate & S2/S11 Restructuring

> **Change ID**: `2026-12-07-agent-cognitive-governance-s2-s11`
> **Date**: `2026-12-07`
> **Route**: `bug-fix` + `feature` (`Ps-openspec` Dual-Gate)

---

## 1. Why (Root-Cause & Problem Ledger)

In `PA-4821A`, the production Agent failed at both cognitive governance responsibilities (Section 2 `2.2` and Section 11), exposing three compounding systemic gaps verified during Step 1 codebase exploration:

1. **`[ISSUE-01]` S2 `2.2` 无冒号双同级标签粘连漏报与治理缺失**：
   - Source line `GHS-象形图 必须列在标签上的有害成份 轻质芳香烃石脑油 （苯含量低于 0.1%）` + `1-丁氧基-2-丙醇` had no colon; neither `GHS-象形图` nor `必须列在标签上的有害成份` was registered in L1 `user_label_mappings`, and L2 had no generic check detecting multiple distinct registered L1 labels fused in a single node.
2. **`[ISSUE-02]` 行表格/混排章节缺少 Agent 结构重组回写通道（核心底座缺口）**：
   - `web/src/production-orchestrator.js` (lines 791–854) only replaced `fw.lines` for `FULL_WIDTH_STRUCTURED` sections (e.g., S2). For row-based/hybrid sections (e.g., S11), it only patched `role`/`hierarchyLevel`/`bold` in-place onto the old mechanically parsed `items`, completely discarding Agent row splits, merges, regroupings, `labelCn`/`valueCn`/`textCn` edits, and `placement.gridType` transitions (`2_COL_KV` vs `1_COL_MERGED`).
3. **`[ISSUE-03]` 标红门禁可被“纯改标点”绕过，且 L1 正反例与 SOP 缺失**：
   - `verifyAgentContext2Submission` (`web/src/context-universal-governor.js`) compared raw text hashes (`sectionDigests`). Replacing ASCII `:` with full-width `：` changed the raw hash without changing structure, allowing 46 `RED_WARNING`s in S11 to pass with zero structural reorganization.
   - `detectPunctuationMixedIssues` / `buildMechanicalClassificationProposal` also conflated single-colon punctuation normalization (`物种: 家兔`) with multi-KV jammed structural chaos (`结果: 无刺激 分类: 无皮肤刺激`).
   - L1 `user_classification_examples` lacked examples for (a) unsplit sibling labels without colons + empty-value completion (`无`/`None`) + multi-component split, and (b) multi-substance Section 11 unified-endpoint 2-col KV restructuring with explicit per-substance line breaks (`\n`).
4. **`[ISSUE-04]` `PA-4821A` 源文 S11 原稿断行粘连与局部笔误口径**：
   - Break glued headings/substances cleanly onto proper slots, preserve source facts and numeric/CAS fingerprints 100%, unify `1-丁氧基-2-丙醇` prefix consistency where truncated in source, and provide accurate professional English translations while preserving CN fidelity.

---

## 2. 1:1 Requirements Traceability Matrix (RTM)

| RTM ID | Problem IDs | Requirement | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **RTM-01** | `[ISSUE-01]` | S2 `2.2` sibling label separation (`GHS-象形图：` -> `无`/`None`; `必须列在标签上的有害成份：` -> 2 components on separate lines) + generic L1-driven multi-label fusion detection | Stage A detects `>= 2` distinct L1 `user_label_mappings` labels fused on one line as `RED_WARNING: COMPOUND_SIBLING_LABELS_UNSPLIT`; `PA-4821A` CN/EN deliverables render both sibling labels bold at L1 with clean value lines and explicit line breaks. |
| **RTM-02** | `[ISSUE-02]`, `[ISSUE-04]` | Universal row-based section Agent restructure channel + `PA-4821A` S11 unified-endpoint 2-col KV restructuring with explicit per-substance line breaks (`\n`) | `production-orchestrator.js` accepts Agent-submitted `unifiedNodes[s]` full row restructuring (`restructuredByAgent: true` or explicit `labelCn`/`valueCn`/`textCn`/`placement`) for any non-`FULL_WIDTH_STRUCTURED` section, re-resolving EN translations and preserving numeric/CAS conservation; `PA-4821A` S11 compiles cleanly into ~16–18 structured rows (1 preamble + `11.1` header + unified endpoint 2-col KV rows with per-substance `\n` breaks) across all 4 DOCX + 4 PDF deliverables. |
| **RTM-03** | `[ISSUE-03]` | Anti-bypass structural skeleton digest gate + L1 examples + SOP hardening + full physical verification | `verifyAgentContext2Submission` blocks punctuation-only edits on sections carrying structural `RED_WARNING`s (`COMPOUND_MULTI_KV_LINE`, `COMPOUND_SIBLING_LABELS_UNSPLIT`, `SEQUENCE_GAP_DETECTED`, `MIGRATED_NOTE_UNPLACED`); L1 DB seeds S2 & S11 examples and label mappings; `msds-production-sop` Skill and project issue log updated; `PA-4821A` and `PU-218A` pass lint, smoke, Docker rebuild, Stage 06 audit, XML + rendered PDF visual verification, and independent `/ortho-audit`. |

---

## 3. Three-Way Ledger (Engine L2 / Schema L1 / Fixture & SOP)

| Layer | Class | Assets | Rationale |
| :--- | :---: | :--- | :--- |
| **L2 Engine** | **Class D** | `web/src/context-universal-governor.js`, `web/src/production-orchestrator.js` | Missing universal primitives: (1) punctuation-invariant structural skeleton digest + multi-KV / L1-driven multi-label structural warning classifier; (2) generic row-section `unifiedNodes[s]` structural rewrite channel with automatic translation resolution. Zero business literals. |
| **L1 Schema & User Data** | **Class B** | `web/data/user_config.db` (`user_label_mappings`, `user_classification_examples`, `user_translation_memory`) | Register `GHS-象形图` & `必须列在标签上的有害成份` label mappings; seed S2 compound-sibling-label & S11 multi-substance 2-col unified-endpoint examples + clean EN translations. |
| **L4 Workflow / SOP / Fixtures** | **Class A/B** | `.agents/skills/msds-production-sop/SKILL.md`, `体系交接文档/MSDS_Studio_Agent_Test_Kit/skill/msds-production-sop/SKILL.md`, `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md`, `PA-4821A` Context 2 & deliverables, `PU-218A` regression | Document mandatory cognitive governance rules, record incident in project log, re-govern and verify `PA-4821A` + `PU-218A` deliverables. |
