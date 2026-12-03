# Change: enforce-bilingual-sentence-review-and-fidelity-gate

## Why
当前 `Context2` 门禁仅校验英文译文是否“含中文残留（`untranslatedCount`）”与“正向数字/CAS 守恒”，由 `translation-memory.json` 自动填充的条目直接跳过 Agent/人工逐句审校，存在以下风险：
1. **强依赖映射库盲区**：映射库中的历史误译、语义偏移或极性丢失不会被审校。
2. **缺少防多翻与防错翻机械门禁**：仅查 `CN -> EN` 漏数字，未反向检查 `EN -> CN` 外生数字/GHS 编码（多翻）及否定/禁用极性词丢失（错翻）。
3. **缺少原版“Agent 审计任务 1”全量逐句对照表**：L3 通用审计报告尚未输出逐节逐行的中英双语翻译对账明细。

## What Changes
- **双向逐句保真校验 (`auditBilingualSegmentFidelity`)**：在 `web/src/context-universal-governor.js` 中新增通用双向逐句保真校验器，机械拦截：
  - **漏翻**：英文含中文字符或缺失源文数字/CAS；
  - **多翻**：英文出现源文不存在的数字、CAS 或 GHS H/P 编码，或源文为纯否定/无资料却出现长篇外生描述；
  - **错翻**：源文含否定/禁用极性词（`禁止/严禁/无/不/不得` 等）而译文丢失对应英文否定词。
- **全量逐段审校门禁 (`__review_meta__.allSegmentsReviewed`)**：
  - `buildStructuredContext2` 为全部双语槽位生成 `bilingualReviewLedger` 与 `fidelityIssues`。
  - Stage A (`--prepareOnly`) 导出的 `*_context2_review.md` 与 `*_context2_translations.json` 携带 `__review_meta__`（`allSegmentsReviewed: false`、`tmDraftCount`、`untranslatedCount`），强制 Agent 逐段核验映射库草稿与待译项后显式签核 `allSegmentsReviewed: true` 方可通过 Stage B。
- **L3 审计报告还原“Agent 审计任务 1”**：在 `web/src/universal-mechanical-audit.js` 的交付报告中新增《中英双语逐句逐段翻译对账审计》章节，逐节逐行展示中文源文、英文译文、保真校验状态，并将双向保真错误纳入 L3 阻断门禁。
- **同步更新规范**：更新 `.agents/skills/context2-content-classification/SKILL.md` 与 `README_FOR_AGENT.md`。

## Impact
- **Affected specs**: `bilingual-sentence-review-gate`, `universal-fidelity-audit-task1`
- **Affected code**:
  - `web/src/context-universal-governor.js`
  - `web/src/context-governor.js`
  - `web/src/production-orchestrator.js`
  - `web/src/universal-mechanical-audit.js`
  - `.agents/skills/context2-content-classification/SKILL.md`
  - `标准化流程/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md`
  - `web/tests/bilingual-fidelity-gate.test.mjs` (new)
