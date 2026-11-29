## ADDED Requirements

### Requirement: 双向逐句保真校验（防漏翻 / 多翻 / 错翻）
`auditBilingualSegmentFidelity(cnText, enText)` MUST 对任意中英双语句对执行机械校验：
- **防漏翻**：英文含中文字符或丢失源文数字/CAS 时返回 `OMISSION_CHINESE_RESIDUE` 或 `OMISSION_FACT_LOSS`；
- **防多翻**：英文出现源文不存在的数字、CAS 或 GHS H/P 编码，或源文为纯否定短语（如“无”“不适用”）而英文出现长篇外生内容时返回 `OVER_TRANSLATION_EXOGENOUS`；
- **防错翻**：源文包含明确禁止/否定词（如 `禁止`、`严禁`、`不得`）而英文缺失否定极性词时返回 `MISTRANSLATION_POLARITY_LOSS`。

#### Scenario: 映射库或人工译文丢失否定词或编造外生编码
- **WHEN** `cnText` 为 `"禁止催吐，须就医。"` 而 `enText` 为 `"Induce vomiting and seek medical attention."`
- **THEN** `auditBilingualSegmentFidelity` 返回 `ok: false` 且包含 `MISTRANSLATION_POLARITY_LOSS`。

#### Scenario: 英文译文出现源文不存在的 H 编码
- **WHEN** `cnText` 为 `"无"` 而 `enText` 为 `"H226 Flammable liquid"`
- **THEN** `auditBilingualSegmentFidelity` 返回 `ok: false` 且包含 `OVER_TRANSLATION_EXOGENOUS`。

### Requirement: Context2 全量逐段审校签核门禁
Stage A 导出的 `*_context2_translations.json` MUST 附带 `__review_meta__`（含 `requireFullSegmentReview: true`、`allSegmentsReviewed: false`），禁止仅依赖映射库免检跳过；Stage B 在启用英文产出时 MUST 校验 `__review_meta__.allSegmentsReviewed === true`（当 `__review_meta__` 存在时），否则抛出 `[CONTEXT2_FULL_REVIEW_REQUIRED]` 阻断写盘。

#### Scenario: 未签核映射库草稿直接运行 Stage B
- **WHEN** `*_context2_translations.json` 中 `__review_meta__.allSegmentsReviewed` 仍为 `false`
- **THEN** Stage B 抛出 `[CONTEXT2_FULL_REVIEW_REQUIRED]` 并阻断写盘。

### Requirement: L3 审计报告逐句逐段中英对照（任务 1）
`generateUniversalAuditReport` MUST 在生成英文交付物时输出《中英双语逐句逐段翻译对账审计》章节，逐节逐行记录 `cnSource`、`enTarget` 与双向保真判定。

#### Scenario: 生成英文交付物后产出 L3 审计报告
- **WHEN** `generateUniversalAuditReport` 接收 `bilingualReviewLedger`
- **THEN** 报告包含 `中英双语逐句逐段翻译对账审计（Agent 审计任务 1）` 表格与逐条判定结果。
