## Purpose
Enrich Context 2 content governance in L1 (`user_config.db` classification examples, cross-section `user_label_mappings`, conflict-free translation memory, domain pack, and domain-agnostic classification skill) from verified 62-model Source-vs-Delivered transformations, paired with a pure L1-driven row label lookup primitive in L2.

## ADDED Requirements

### Requirement: L1 全 16 章节标签映射、五类典型内容治理正反例与术语补全
系统 MUST 基于 62 型号全量真物源文-产出对照实证，在 `web/data/user_config.db` 及领域包中无冲突扩充：
1. 新增 5 条 `user_classification_examples`（覆盖 S3 多行打包单元拆解为单行组分、S8 脏复制前缀剥离与空 `8.1` 剪枝重排、S11 单格内嵌组分/分号 KV 拆解、PDF/DOC 提取粘连与跨行续写清理、S2 黏连分类值与国标说明行拆分及冗余父标题去重）；
2. 将 `user_label_mappings` 从仅覆盖 Section 2 扩展至 S1–S15 全部主要章节，登记高频标准标签及其容错别名（含仅针对无歧义排版/错别字如 `外 观`→`外观：`、`使用限 制`→`产品使用建议和使用限制：`、`避免接触的条件`→`应避免的条件：` 的规范化映射，及保留并行标准写法的同级多标签粘连检测条目）；
3. 无冲突补全已验证 CN→EN 术语至 `user_translation_memory` 与 `msds-chemical-domain-pack.json`，严禁写入历史错别字/残缺文本或覆盖既有用户策略/模板；
4. 同步更新 `context2-content-classification/SKILL.md`（保持零领域硬编码纯结构描述），纳入多行打包格拆表、前缀串行剥离与提取噪音清洗通用判定规则。

#### Scenario: L1 动态指导摘要与全章节多同级标签粘连检测激活
- **WHEN** Agent 发起 Stage A 握手处理包含 S3 换行打包成分、S8 复制污染前缀或 S9/S12 同级标签黏连的源文档
- **THEN** `l1GuidanceManifest` 携带更新后的全部 L1 正反例与全 16 节标签映射，`detectCompoundRegisteredLabels` 在对应章节触发 `COMPOUND_SIBLING_LABELS_UNSPLIT` 告警，且不干扰既有高优先级用户策略与模板拓扑。

---

### Requirement: L2 表驱动双列行标签查表原语（`resolveRowLabelMapping`）
`web/src/governance/outline-normalizer.js` MUST 导出纯无状态查表函数 `resolveRowLabelMapping(rawLabel, labelMappings, sectionHint, options)` 并在 `web/src/governance/structured-context-rows.js` 标准双列 KV 构造阶段复用，仅当外部注入的 `labelMappings` 在对应 `sectionHint` 下明确命中规范化键值且未配置跳过当前源语种时执行标签规范化并完整保留原有小节序号与冒号规则，严禁任何业务词或章节号硬编码。

#### Scenario: 双列 KV 标签经外部 L1 映射规范化并跨领域保持通用
- **WHEN** 向 `resolveRowLabelMapping` 与 `buildStructuredContext2` 传入带内部空格的历史标签（如 `"9.1 外 观："`）或跨领域盲域样本（如校准报告 `"2.1 Temp / Hum :"`）及对应 `labelMappings`
- **THEN** 函数精确返回带原序号的标准标签（`"9.1 外观："` / `"2.1 Ambient Conditions:"`），而在 `labelMappings` 为空或跨章节（如 Section 11 组分名）时保持原值 100% 透传。
