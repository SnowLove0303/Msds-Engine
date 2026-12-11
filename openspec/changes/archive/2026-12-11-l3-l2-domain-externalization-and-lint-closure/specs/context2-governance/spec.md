## ADDED Requirements

### Requirement: L3 语义解析、分类、识别与交接适配层规则全量 L1 外部化（`[ISSUE-01]`, `[ISSUE-02]`）
`web/src/governance/source-semantic-classifier.js`、`source-semantic-recognizer.js`、`source-semantic-parsers.js` 与 `web/src/msds-handoff.js` MUST 将章节标题关键词（`SECTION_KEYWORDS`）、多行大纲触发正则、Section 2 解析正则、Context 1 Markdown 标签、槽位同义词分组（`SECTION_ALIAS_GROUPS`）、缺失值模式与附注分类规则全部外置至 L1 `msds-chemical-domain-pack.json`，并支持通过参数显式注入或清空覆盖；当显式注入盲域（非 MSDS）配置包或空规则 `{}` 时，L3 适配器 MUST 零残留执行通用结构/注入规则匹配，同时对未显式传参的历史调用方通过 L1 默认领域包加载器保持向后兼容。

#### Scenario: 零源码改动切换为非 MSDS 盲域规则包
- **WHEN** 向 `detectSectionHeaderInText`、`canonicalSlotId`、`extractSourceFacts` 与 `parseSection2` 显式注入工业电池 BOM / 医疗器械说明书等盲域 L1 配置或空规则 `{}`
- **THEN** L3 适配器按注入规则完成章节识别、槽位归一化与事实提取，不再命中被替换掉的 MSDS 行业正则或同义词表；使用默认 MSDS 领域包时 62 型号语料回放与既有一致性测试 100% 保持绿灯。

---

### Requirement: L2 治理渲染兜底、审计术语标签外部化与静态门禁防复发（`[ISSUE-03]`, `[ISSUE-04]`）
`web/src/governance/section-pipeline-builders.js`、`context2-markdown.js`、`content-role-policy.js`、`web/src/audit/four-layer-content-audit.js`、`web/src/error-diagnostics.js` 与 `web/src/orchestrator/stage-audit-runner.js` MUST 移除硬编码业务兜底字符串（如 `'非危险货物'`）与耦合特定化学概念的显示标签，改为读取 L1 注入策略或采用领域中立的通用结构/强标识符描述；`web/scripts/lint_code_invariants.mjs` MUST 同步扩展静态门禁覆盖上述适配器与治理/审计模块中的内嵌同义词字典及行业字面量回流。

#### Scenario: 无领域包注入时 L2 输出纯结构化中性文案且静态门禁零违规
- **WHEN** 在不注入化学领域术语映射的条件下运行 `serializeContext2ToMarkdown`、`buildFourLayerAuditMatrix`、`collectContext2Diagnostics` 与 `auditExogenousInjection`，并执行 `npm run lint`
- **THEN** 输出文案使用通用结构与强标识符表述（注入 L1 `domainTermMap`/`markdownLabels` 时自动渲染为领域可读术语），且 `npm run lint`、`npm run test:regression`、`test_zero_hardcoding_e2e.mjs` 与 `corpus:monitor` 全部零违规通过。
