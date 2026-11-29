# Design: enforce-bilingual-sentence-review-and-fidelity-gate

## 1. `auditBilingualSegmentFidelity`（通用逐句校验器）
在 `web/src/context-universal-governor.js` 导出 `auditBilingualSegmentFidelity(cnText, enText)`：
- 漏翻：检测 CJK 字符；提取 `cnText` 与 `enText` 数值/CAS 集合，校验 `CN -> EN` 守恒。
- 多翻：校验 `EN -> CN` 逆向数值/CAS/GHS 编码（`\b[HP]\d{3}(?:\+[HP]\d{3})*\b`）守恒；若 `cnText` 匹配纯否定短语 `^(?:无|无资料|无适用资料|不适用|未分类)[。.:：]?$` 且 `enText.length > 80`，判定 `OVER_TRANSLATION_EXOGENOUS`。
- 错翻：若 `cnText` 含 `禁止|严禁|切勿|不得|不可` 且 `enText` 不含 `\b(no|none|not|never|do\s+not|don't|prohibit|forbid|avoid|must\s+not|shall\s+not|cannot)\b`，判定 `MISTRANSLATION_POLARITY_LOSS`。

## 2. `Context2` 全量审校台账与 Stage B 签核门禁
- `buildStructuredContext2` 在 `validation` 中新增 `bilingualReviewLedger`、`fidelityIssues` 与 `fidelityOk`。
- `production-orchestrator.js`：
  - Stage A 输出 `*_context2_translations.json` 时写入 `__review_meta__`（`requireFullSegmentReview: true`, `allSegmentsReviewed: false`, `tmDraftCount`, `untranslatedCount`），并在传给 `buildStructuredContext2` 前剥离 `__review_meta__` 避免污染译文表。
  - Stage B 当 `confirmedReq.languages.includes('en')` 且传入的 `--translations` JSON 含 `__review_meta__` 时，若 `allSegmentsReviewed !== true`，直接抛出 `[CONTEXT2_FULL_REVIEW_REQUIRED]`。

## 3. L3 报告还原“Agent 审计任务 1”
`runUniversalDeliverableAudit` 将 `ctx2Structured.validation.bilingualReviewLedger` 传入 `generateUniversalAuditReport`，并在 Markdown 报告输出《三、中英双语逐句逐段翻译对账审计（Agent 审计任务 1）》。
