# Change Proposal: Topology-Layer Anti-Blank Pagination, S11 Continuous Numbering & Multi-Paragraph Value Line Breaks

> **Change ID**: `2026-12-07-topology-pagination-s11-seq-and-value-breaks`
> **Date**: `2026-12-07`
> **Route**: `bug-fix` (`Ps-openspec` Dual-Gate, Axiom 88 Systemic Anti-Recurrence)

---

## Why

Three recurrent, user-escalated defects were forensically confirmed across `PA-4821A` and `PU-218A` deliverables:

1. **`[ISSUE-01]` Half-Page Blank on Page 1 (61%–64% Blank) & Mid-Document S11 Pages (38% Blank) — Topology Pagination Regression**:
   - `PA-4821A` CN/EN Page 1 had only 36.1% / 39.2% body fill (61%–64% dead whitespace) and `PU-218A` CN Page 1 had 39.0% fill because:
     1. `topology-matcher.js` collapsed all `FULL_WIDTH_OUTLINE` blocks (`2.1`–`2.5`) into one monolithic `<w:tr>` (`R1`), regressing `420cd6f` (`REQ-01`);
     2. `universal-editor-primitives.js` attached `<w:keepNext/>` even to inline-KV `SUB_LABEL`s (`GHS危险性类别：...`, `GHS-象形图：无`), chaining 7+ paragraphs across groups into an unbreakable block, and retained `<w:vAlign w:val="center"/>` on multi-paragraph outline cells;
     3. `template-editor.js:2380` used the `AGENTS.md` §4-forbidden heuristic `rowPCount >= 10` to force `<w:cantSplit/>` onto tall multi-line body rows whose lines were encoded as `<w:br/>` inside 1 `<w:p>` (`rowPCount === 2`), kicking tall S11 rows off Page 7 and leaving 38% blank;
     4. `universal-mechanical-audit.js` `auditPdfDeliverables` checked only `%PDF-`/`%%EOF` and had zero non-final page fill-ratio detection.
2. **`[ISSUE-02]` Section 11 Continuous Sequence Numbers (`11.1`–`11.N`) Repeatedly Dropped**:
   - Locked templates (`tpl_guanzhi_en_formal` Table 10: `11.1`–`11.16`; `tpl_guanzhi_cn_formal` Table 10: `11.1`–`11.10`) and archived benchmarks (`PU-2346A`, `HPU-7651`, `PU-218A`) explicitly number Section 11 2-col KV toxicological endpoints continuously (`11.1`, `11.2`, ..., `11.N`).
   - Re-governed `PA-4821A` S11 left 17 endpoint rows completely unnumbered (`SUB_LABEL`), L1 `ex_s11_multi_substance_unified_kv` omitted sequence numbers, and Stage 06 lacked a topology-level guard checking that sequenced template sections retain `S.1..S.N` sequence numbers on 2-col endpoint rows.
3. **`[ISSUE-03]` Section 11 Right-Column Value Line Breaks Regressed (Semicolon Run-Ons & `<w:br/>` Instead of True `<w:p>` Paragraphs)**:
   - Gold-standard benchmarks (`PU-2346A`, `HPU-7651`) and `tpl_guanzhi_en_formal` format every toxicological sub-attribute (`物种：`, `结果：`, `分类：`, `方法：`, study note) on its own **true `<w:p>` paragraph**, with a blank separator paragraph (`\n\n`) between distinct substances.
   - `ooxml-io.js` `replaceCellValueContent` emitted `<w:br/>` inside one `<w:p>` instead of true `<w:p>` paragraphs, `PA-4821A` S11 packed multiple `K：V` attributes onto semicolon run-on lines, and Stage 06 lacked a guard catching jammed multi-KV value paragraphs.

---

## What Changes

### 1:1 Requirements Traceability Matrix (RTM)

| RTM ID | Problem IDs | Requirement | Acceptance Criteria |
| :--- | :--- | :--- | :--- |
| **RTM-01** | `[ISSUE-01]` | Topology-driven anti-blank pagination: decompose `FULL_WIDTH_OUTLINE` by top-level sequenced blocks into seamless `<w:tr>` rows; scope `<w:keepNext/>` strictly to empty-value headings; replace forbidden `rowPCount >= 10` heuristic with L1 visual-line `cantSplit` policy; add Stage 06 PDF non-final page blank-space audit gate | `PA-4821A` (CN/EN) & `PU-218A` (CN/EN) Page 1 body fill rises from 36%–39% to >= 70%; zero non-final PDF page has `< 50%` fill; Stage 06 flags `PDF_HALF_PAGE_BLANK_RISK` on regression. |
| **RTM-02** | `[ISSUE-02]` | Section 11 continuous endpoint numbering (`11.1`–`11.17`) + Stage 06 sequenced-section numbering guard + L1 example update | `PA-4821A` S11 compiles cleanly into `11.1`–`11.17` sequenced 2-col KV rows (auto-aligned 4-digit tab stop across document); Stage 06 enforces `SEQUENCED_SECTION_MISSING_NUMBERS` against target template topology. |
| **RTM-03** | `[ISSUE-03]` | True `<w:p>` paragraph rendering for multiline cell values + gold-standard per-attribute `\n` & per-substance `\n\n` breaks in S11 + Stage 06 unbroken multi-KV value guard | `ooxml-io.js` writes multiline cell values (`\n` / `\n\n`) as true `<w:p>` paragraphs; `PA-4821A` S11 matches `PU-2346A`/`HPU-7651`/`tpl_guanzhi_en_formal` multi-paragraph readability; Stage 06 enforces `VALUE_CELL_MULTI_KV_UNBROKEN`; `PA-4821A` & `PU-218A` pass XML + full-page PDF visual inspection. |

### Three-Way Ledger (Engine L2 / Schema L1 / Fixture & SOP)

| Layer | Class | Assets | Rationale |
| :--- | :---: | :--- | :--- |
| **L2 Engine** | **Class D** | `web/src/topology-pagination-primitives.js` (new cohesive module), `web/src/topology-matcher.js`, `web/src/universal-editor-primitives.js`, `web/src/ooxml-io.js`, `web/src/template-editor.js`, `web/src/universal-mechanical-audit.js` | Universal topology-level pagination, true `<w:p>` multiline value writer, visual-line `cantSplit` policy replacing forbidden `rowPCount >= 10`, and 3 permanent Stage 06 anti-recurrence gates. Zero business literals. |
| **L1 Schema & Data** | **Class B** | `web/data/user_config.db` (`user_governance_policies.paginationPolicy`, `user_classification_examples`, `user_translation_memory`) | Store configurable thresholds (`maxCantSplitVisualLines: 4`, `minNonFinalPageFillRatio: 0.50`, `decomposeFullWidthOutlineByTopLevelSeq: true`) and updated S11 gold-standard sequenced + multi-paragraph example. |
| **L4 SOP & Fixtures** | **Class A/B** | `.agents/skills/msds-production-sop/SKILL.md` (+ Test Kit mirror), `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md`, `PA-4821A` & `PU-218A` deliverables | Persist anti-recurrence checklist & incident record; re-produce, visually inspect ALL pages, and re-archive verified deliverables. |
