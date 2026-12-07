# Technical Design & Axiom 85 Universality Proof

## 1. Class A–D Layering & Axiom 85 4-Part Universality Justification

### L2 Changes (Class D — Missing Universal Primitives)
1. **`web/src/context-universal-governor.js`**:
   - **Primitive A (`detectPunctuationMixedIssues` structural separation)**:
     - Separates `COMPOUND_MULTI_KV_LINE` (2+ valid `shortLabel:` boundaries inside a single line, excluding ratios `\d+:\d+`, URLs `https?:`, and times) from formatting-only `PUNCTUATION_MIXED_COLON` (single ASCII colon in CJK text).
   - **Primitive B (`detectCompoundRegisteredLabels(text, labelMappings, sectionHint)`)**:
     - Pure set-matching primitive consuming L1 `user_label_mappings` injected via parameter. Emits `COMPOUND_SIBLING_LABELS_UNSPLIT` when >= 2 distinct enabled mapping IDs match within a single node's text. Zero hardcoded label strings in L2.
   - **Primitive C (`computeStructuralSkeletonDigest` & `verifyAgentContext2Submission` anti-bypass check)**:
     - Normalizes punctuation (`:↔：`, `;↔；`, `(↔（`, `)↔）`, whitespace) before hashing node count, role, hierarchyLevel, split label/value text, and `gridType`.
     - If a section carries structural `RED_WARNING`s (`COMPOUND_MULTI_KV_LINE`, `COMPOUND_SIBLING_LABELS_UNSPLIT`, `SEQUENCE_GAP_DETECTED`, `MIGRATED_NOTE_UNPLACED`) and `curSkeletonDigest === origSkeletonDigest`, blocks with `CONTEXT2_RED_WARNING_PUNCTUATION_ONLY_BYPASS` unless explicit per-warning `structuralAuditResolution` is provided.
   - **Axiom 85 Proof**:
     1. *De-fixture*: Holds even if `PA-4821A` is deleted; relies purely on colon-boundary grammar, injected L1 label registries, and structural digest comparison.
     2. *Non-externalizable*: Structural validation and anti-bypass digest gating are core invariants of the Context 2 state machine and cannot live solely in prose or config.
     3. *Universal invariant*: A punctuation-only edit cannot resolve a multi-KV or multi-label structural jam; L1-registered sibling labels fused in one node always require cognitive split review.
     4. *>= 2 Orthogonal Scenarios*:
        - `PA-4821A` S2 (two fused L1 labels without colons) & S11 (multi-substance jammed KV lines);
        - Any other SDS (`PU-1008`, `HPU-7651`, arbitrary supplier PDF) where PDF extraction glues two L1 headers or multiple `K:V` pairs onto one line.

2. **`web/src/production-orchestrator.js`**:
   - **Primitive D (Universal Row-Section Agent Restructure Sync)**:
     - After `buildStructuredContext2` builds mechanical `ctx2Structured.sections[s].items`, when `activeSubmission.unifiedNodes[s]` represents an Agent structural rewrite (either `node.restructuredByAgent === true` / section-level rewrite flag, OR non-`FULL_WIDTH_STRUCTURED` node count/text diverges from mechanical items while every submitted node supplies structured fields `roleParamsKey`/`role` + `labelText`/`labelCn` or `textCn`), rebuild `ctx2Structured.sections[s].items` directly from the Agent's `unifiedNodes[s]` (retaining `SECTION_HEADER` row 0, preserving `placement.gridType` = `'2_COL_KV'` / `'1_COL_MERGED'` / `'MULTI_COL_TABLE'`, and preserving `\n` multiline values).
     - Resolve `labelEn` / `valueEn` / `textEn` for every materialized item via `resolveTranslationWithPriority` (supporting explicit `n.labelEn`/`n.valueEn`/`n.textEn`, `translations.json` exact/normalized lookup, `userGov.tmMap`, and multiline `\n` per-line resolution fallback so multiline right cells translate line-by-line cleanly!).
     - Re-run bilingual zero-CJK & numeric/CAS fingerprint validation on updated sections so `ctx2Structured.validation` remains 100% authoritative.
     - Wire `userGovernance.labelMappings` into `buildMechanicalClassificationProposal` in Stage A (`prepareOnly`) so `COMPOUND_SIBLING_LABELS_UNSPLIT` automatically triggers for any L1-registered label pair, and persist `sectionSkeletonDigests` in `__review_meta__`.
   - **Axiom 85 Proof**:
     1. *De-fixture*: Works for ANY section (S1–S16) of ANY MSDS whenever an Agent restructures a row-based section in `classification.json`.
     2. *Non-externalizable*: Connecting Agent `unifiedNodes[s]` output to `ctx2Structured.sections[s].items` is a core data-flow contract in the orchestrator.
     3. *Universal invariant*: Context 2 is the single cognitive editing plane for ALL sections, not just `FULL_WIDTH_STRUCTURED` sections.
     4. *>= 2 Orthogonal Scenarios*:
        - `PA-4821A` S11 (111 raw multi-substance rows -> ~18 clean 2-col unified-endpoint KV rows);
        - Any future S8/S11/S12/S15 messy tabular section where an Agent merges broken rows or splits packed rows.

### Q3 `if` Universality & Adversarial FP/FN Probe
- **Check 1 (`COMPOUND_MULTI_KV_LINE`)**:
  - Condition: Count distinct non-ratio, non-URL `shortLabel[：:]` segments in a single line; trigger if count >= 2.
  - FP probe: `6-8 （按1:10的比例用水稀释）` -> `1:10` excluded by digit-colon-digit rule -> NOT flagged (0 FP). `物种: 家兔` -> count = 1 -> only `PUNCTUATION_MIXED_COLON` (formatting), NOT `COMPOUND_MULTI_KV_LINE` (0 FP).
  - FN probe: `结果: 无刺激 分类: 无皮肤刺激` -> count = 2 -> flagged! `3,592 mg/kg 方法: OECD化学品测试指南401` inside `valueText` where `labelText` already has a colon -> full `textCn` has 2 colons -> flagged!
- **Check 2 (`COMPOUND_SIBLING_LABELS_UNSPLIT`)**:
  - Condition: Match enabled L1 `user_label_mappings` (scoped by section or global) using non-overlapping boundary spans; trigger if >= 2 distinct mapping `id`s match in one node.
  - FP probe: A single label whose alias is a substring of another alias of the SAME mapping `id` -> deduplicated by mapping `id` + longest non-overlapping match -> NOT flagged (0 FP). `2.1 物质或混合物的分类` -> matches only 1 mapping `id` -> NOT flagged (0 FP).
  - FN probe: `GHS-象形图 必须列在标签上的有害成份 轻质芳香烃石脑油...` -> matches 2 distinct mapping `id`s (`ulm_s2_ghs_pictogram` + `ulm_s2_hazardous_label_components`) -> flagged!
- **Check 3 (Row-section structural rewrite trigger)**:
  - Condition: `isAgentRowRestructure = !fw && nonFwUnified.length > 0 && (hasExplicitRestructureFlag || countChanged || hasStructuredLabelValueEdit)` where `countChanged` compares body row count (excluding `SECTION_HEADER`) against mechanical items.
  - FP probe: Unmodified `PU-218A` S11 where Agent only sets `confirmedByAgent: true` without altering row count or adding `restructuredByAgent`/`labelCn`/`valueCn` edits -> `isAgentRowRestructure === false` -> preserves existing in-place path (0 regression).
  - FN probe: `PA-4821A` S11 restructured from 111 rows to 18 rows -> `countChanged === true` and `restructuredByAgent === true` -> triggers full materialization cleanly.

---

## 2. L1 Data Updates (Class B — `web/data/user_config.db`)
1. `user_label_mappings`:
   - `ulm_s2_ghs_pictogram`: `source_label='GHS-象形图'`, aliases `["GHS-象形图","GHS象形图","象形图","GHS pictograms","Pictograms"]`, `target_label='GHS-象形图：'`, `parent_group='2.2 标签要素'`, `target_role='SUB_LABEL'`, `hierarchy_level=1`.
   - `ulm_s2_hazardous_label_components`: `source_label='必须列在标签上的有害成份'`, aliases `["必须列在标签上的有害成份","必须列在标签上的有害成分","Hazardous ingredients which must be listed on the label","Hazardous components to be listed on the label"]`, `target_label='必须列在标签上的有害成份：'`, `parent_group='2.2 标签要素'`, `target_role='SUB_LABEL'`, `hierarchy_level=1`.
2. `user_classification_examples`:
   - `ex_s2_sibling_labels_and_empty_pictogram`: Concrete bad->good example for S2 `2.2` unsplit `GHS-象形图` (value `无`/`None`) + sibling `必须列在标签上的有害成份：` + 2 `VALUE_LINE` components (clarifying boundary: fill `无`/`None` when source explicitly has the pictogram label without graphic; never fabricate when source omits the label).
   - `ex_s11_multi_substance_unified_kv`: Concrete bad->good example for multi-substance Section 11 unified-endpoint 2-col KV restructuring with explicit per-substance `\n` line breaks.
3. `user_translation_memory`:
   - Register standard bilingual pairs for S2 `GHS-象形图：无` / `必须列在标签上的有害成份：` and S11 unified endpoint labels.

---

## 3. L4 SOP & Incident Log Updates
1. Update both `C:\Users\Administrator\.agents\skills\msds-production-sop\SKILL.md` and `体系交接文档/MSDS_Studio_Agent_Test_Kit/skill/msds-production-sop/SKILL.md`:
   - Add explicit prohibition against punctuation-only "fake governance" on `RED_WARNING` sections;
   - Add mandatory cognitive governance checklist for S2 (`2.2` sibling label separation & multi-component lines) and S11 (multi-substance unified-endpoint 2-col KV with explicit per-substance `\n` line breaks).
2. Append full incident record to `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md` per SOP §五 format.
