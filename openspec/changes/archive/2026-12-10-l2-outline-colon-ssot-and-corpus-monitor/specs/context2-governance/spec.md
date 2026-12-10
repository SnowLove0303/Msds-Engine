## ADDED Requirements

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
