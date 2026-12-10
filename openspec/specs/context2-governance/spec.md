# context2-governance Specification

## Purpose
Govern Context 2 sequence preservation and continuation, orthogonal separation of labels, values, and roles, Section 3 multi-column classification and empty-row pruning, Section 11 placeholder elimination, and Section 2 coded sentence line merging.

## Requirements

### Requirement: 通用序号保留与自动顺延（ISSUE-01）
`buildStructuredContext2` 与 `serializeContext2ToMarkdown` SHALL 100% 保留源文子序号，并对同节内重复或逆序子序号执行通用顺延重编。

#### Scenario: 同节重复子序号自动顺延
- **WHEN** 同一章节出现重复子序号（如连续两条 `9.20`）
- **THEN** 后继序号自动顺延递增（`9.20` → `9.21`），并同步更新对应英文标签前缀

### Requirement: 标签、值与角色正交分离（ISSUE-02）
Context 2 Markdown SHALL 按 `定位 | 角色 | 序号 | 中文标签 | 中文值 | EN Col 0 | EN Col 1` 分列输出，多列表格按单元格分格输出。

#### Scenario: 分列输出与多列表格拆分
- **WHEN** 调用 `serializeContext2ToMarkdown` 导出 Context 2 交付文档
- **THEN** 标签、值、序号与角色各自独立成列，多列表格独立分列展示

### Requirement: Section 3 多列行精确分类与空行剪枝（ISSUE-03）
3 列及以上行在进入 `COMPONENT_ROW` 前 SHALL 过滤全空行并将仅首列含序号/冒号的标题行归类为 `SEQ_LABEL` / `SUB_LABEL`。

#### Scenario: 成分表空行与小节标题过滤
- **WHEN** 第 3 节存在 3 列全空行或 `3.2成分 | |` 小节标题行
- **THEN** 全空行被跳过，`3.2成分` 归类为 `SEQ_LABEL` 且不进入 `COMPONENT_ROW`

### Requirement: Section 11 禁用 `—` 占位符与 `rowspan` “无数据”说明行折叠（ISSUE-04, ISSUE-05）
源表全空间隔行 SHALL 被直接跳过，紧随有效条目后的单列重复“无数据/无数据资料” `rowspan` 续行 SHALL 被折叠去重，且禁用 `'—'` 占位符。

#### Scenario: S11 空白间隔行与 rowspan 重复续行清理
- **WHEN** 第 11 节存在 `&nbsp;` 空行或 `rowspan` 展开的重复 `无数据资料。` 单列续行
- **THEN** 空白行与重复续行均被过滤折叠，且不输出 `—` 占位符或孤立 `EXPLANATION`

### Requirement: Section 2 编码陈述句非标签判定与断行合并（ISSUE-06, ISSUE-07）
以 `P/H/EUH` 编码开头的陈述句 SHALL 归类为 `VALUE_LINE`（常规）而非 `KV_INLINE`（标签加粗）；`resolveTranslationWithPriority` SHALL 支持去空白归一化回退匹配。

#### Scenario: 带条件冒号的 P 码陈述句归类与译文回退
- **WHEN** 第 2 节包含 `P304+P340如误吸入：...` 或文本经空格清洗后的条目
- **THEN** 编码陈述句归类为 `VALUE_LINE`（`boldLabel: false`），且译文查找通过归一化回退命中

### Requirement: REQ-01: 多样本 Context 1 -> Context 2 全链路实测检验
- **SHALL**: 系统 MUST 提供自动化多样本检验能力，覆盖不少于 8 个跨品类（水溶性丙烯酸、水性聚氨酯、无水环氧、水性助剂、丙烯酸分散体等）与跨版式（危险品/非危品、单栏/多栏、Paradigm 1/Paradigm 2）的真实 MSDS 源文档。
- **WHEN**: 运行多样本测试套件时，
- **THEN**: 每个样本 MUST 依次通过 `Context 1` 识别与 `Context 2` 治理，输出逐章节结构化校验结果，并统计缺失节数、分类异常数与事实继承率。

#### Scenario: REQ-01: 多样本 Context 1 -> Context 2 全链路实测检验 verified
- **WHEN** validating behavior governed by `REQ-01: 多样本 Context 1 -> Context 2 全链路实测检验`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: REQ-02: 机械辅助分类逻辑补强与工作流纠偏
- **SHALL**: `buildStructuredContext2` MUST 对 `Context 1` 全 16 章节的每一行执行确定性机械重分类，纠正 `Context 1` 中将带点号序号（`4.1.`）、无冒号组分题头、通栏复合行、底部附注误归为 `说明行` 或 `未命名` 的错误。
- **WHEN**: 处理包含嵌套标签、多段通栏（Section 2/11）、表格表头与组分网格（Section 3/8）、运输条款（Section 14）及法规清单（Section 15）的 `Context 1` 数据时，
- **THEN**: 每行产出 MUST 显式携带 `role`（`SECTION_HEADER` / `SEQ_LABEL` / `SUB_LABEL` / `EXPLANATION` / `TABLE_HEADER` / `COMPONENT_ROW` / `FULL_WIDTH_STRUCTURED` / `MIGRATED_TO_S2`）、`boldLabel`、`boldValue` 与 `indentDxa`（420/560 dxa 自适应）。

#### Scenario: REQ-02: 机械辅助分类逻辑补强与工作流纠偏 verified
- **WHEN** validating behavior governed by `REQ-02: 机械辅助分类逻辑补强与工作流纠偏`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: REQ-03: “内容来源于源文件 + 源文件内容继承”与规范化加工边界
- **SHALL**: Context 2 MUST 100% 继承 Context 1 中的源文件化学事实（CAS、含量、理化参数与条件、毒理数值、运输限制），严禁凭空捏造或无故截断；同时 MUST 依据已确认的全局与局部规范执行规范化加工：
  1. **Section 1.1 CN 版产品中文名称标准写法**：当 `中文名称` 缺失或未携带产品型号时，依据 `<中文品名> <modelCode>` 规范补齐（如 `水溶性羟基丙烯酸树脂 PA-4902`），`产品名称` 保留纯净型号；
  2. **Section 2/3 合规迁移与防外生虚增**：非危品严禁虚增无关象形图/信号词，并将 Section 3 底部的聚合物分类与成盐附注完整迁移至 Section 2；
  3. **Section 4~16 完整英文专业映射**：Context 2 英文分支不得残留未翻译的中文常规陈述。
- **WHEN**: 任意合规的 `Context 1` 输入进入 `Context 2` 治理器时，
- **THEN**: 产出物在保留 100% 源化学事实的同时，完全符合上述规范写法与双语镜像标准。

#### Scenario: REQ-03: “内容来源于源文件 + 源文件内容继承”与规范化加工边界 verified
- **WHEN** validating behavior governed by `REQ-03: “内容来源于源文件 + 源文件内容继承”与规范化加工边界`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: REQ-04: 统一调用链与 Agent 提速降耗
- **SHALL**: 所有识别与治理操作 MUST 收敛至 `web/scripts/msds_mcp_gateway.mjs` 单一标准入口，支持一步输出或无缝衔接 `Context 1 -> Context 2` 标准 Markdown 与 JSON 资产。
- **WHEN**: Agent 依据 `msds-studio` 工作流执行任务时，
- **THEN**: Agent MUST NOT 需要读取 `web/src/*.js` 源码或自写临时转换脚本，直接通过统一网关命令即可在秒级获得带有结构标注与自检结果的 `Context 2` 资产。

#### Scenario: REQ-04: 统一调用链与 Agent 提速降耗 verified
- **WHEN** validating behavior governed by `REQ-04: 统一调用链与 Agent 提速降耗`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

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

### Requirement: 通道感知的主键值冒号与大纲重组标点一致性 (`[ISSUE-01]`)
`applyGovernancePolicyToText`、`normalizeOutlineLines` 与 `buildPreOutlineSectionItems` MUST 依据活动文本自身语种通道（如源文中文 `textCn` 使用 `sourceLanguage`）并通过 SSOT 渠道解析（`kvColonByLang` / `kvValueSeparatorByLang` / `resolveChannelMapEntry`）执行边界冒号规范化，严禁因 `targetLang` 覆盖导致中文大纲退化为半角 `:`，且严禁在 L2 核心控制流中硬编码具体语种或冒号字面量；未注入标点策略的盲域输入必须 100% 保持原样，且不得破坏值内的 URL (`https://`) 或时间数值 (`12:30:00`)。

#### Scenario: 双语 CN->EN 生产保留中文大纲全角冒号且盲域/URL 零误伤
- **WHEN** 处理含 `"2.1 GHS危险性类别:"`、`"GHS-象形图: [象形图]"`、`"参考: https://example.com/a:b"` 的中文源大纲且外部传入 `targetLang: "en"` 混合治理上下文，或向 `applyGovernancePolicyToText` 注入空策略 `{}`
- **THEN** 仅当外部标点策略生效时按源语种通道（`zh` → `：`）规范边界主冒号、折叠后不再回退为 `:`（保留值内 `https://...`），且空策略盲域输入逐字符原样保留。

### Requirement: 多语种本地化父级表渠道规范化与显式跳过名单尊重 (`[ISSUE-02]`)
`buildPreOutlineSectionItems` MUST 通过 `resolveChannelMapEntry` 解析 `parentTitlesByLang` 与 `parentTitlesEn`（禁止使用 `'*'`/`'default'` 通配回退误匹配非目标语种），且仅豁免默认 `allowedSourceLanguages` 白名单拦截，同时严格尊重显式配置的 `labelMappingSkipSourceLanguages`（优先阻断对应语种的映射与分组覆写）。

#### Scenario: 区域变体命中本地化分组与显式 skipSourceLanguages 优先生效
- **WHEN** 传入 `sourceLanguage: "en-US"` 配有 `parentTitlesEn` 或 `sourceLanguage: "fr-FR"` 配有 `parentTitlesByLang: { FR: ... }` 且未设跳过名单时，与传入 `sourceLanguage: "en"` 且显式声明 `labelMappingSkipSourceLanguages: ["en"]` 时对比
- **THEN** 前者正确匹配对应本地化父级标题并完成结构分组，后者严格跳过标签映射及父级改写保持源文原貌。

### Requirement: 通用序号拆分兼容 Unicode 首字母大写黏连标题 (`[ISSUE-03]`)
`splitLabelSequencePrefix` 与 `LABEL_SEQ_PREFIX_RE` MUST 使用 Unicode 模式 `\p{Lu}\p{Ll}{2,}` 识别紧贴序号后的非 ASCII 拉丁首字母大写词头（如 `1.2État physique:`、`1.2Überblick:`），同时继续免疫所有物理量词、单字母代码及无点号数值前缀（`3.5mm`、`3.5MPa`、`2.5D`、`10%`、`50 mg/kg`、`2-Phase Input`）。

#### Scenario: 非 ASCII 拉丁黏连序号正确剥离且量词前缀不误拆
- **WHEN** 分别传入 `"1.2État physique:"`、`"1.2Überblick:"` 与 `"3.5mm Thickness"`、`"3.5MPa Pressure"`、`"2.5D Display"`
- **THEN** 前两者精确拆出序号 `"1.2"` 与词干（并保留在映射输出中），后三者保持未拆分原串。
