## ADDED Requirements

### Requirement: 通用比值与关系比较条款告警精准过滤（`[ISSUE-01]`, `[ISSUE-02]`）
`web/src/governance/outline-normalizer.js` 中 `detectPunctuationMixedIssues` MUST 通过共享 L0 保护片段脱敏原语 `stripProtectedColonSpans` 豁免数学比值与时间戳（`\b\d{1,4}:\d{1,4}(?::\d{1,4})?\b`）及 URI（`\b(?:https?|ftp):\/\/\S*`），且 `CANDIDATE_KV_WITH_SEMICOLON` 判定 MUST 排除左半段已包含关系比较/等式操作符（`[=<>≤≥≈~～]`）或命中外部 L1 `nonKvSemicolonHeadPattern` 的完整对比命题，同时严格保留真实混合冒号（如 `]:7.0%`、`Boiling point：100 °C`）与真正无冒号键值分号错用及多键值挤行检测。

#### Scenario: 稀释比与防渗条款不再误报而真实冒号/分号缺陷仍精准命中
- **WHEN** `detectPunctuationMixedIssues` 与 `buildStructuredContext2` 处理 `"7-9 （按1:10的比例用水稀释）"`、`"厚度≥0.4 mm；穿透时间≥480 min"` 与盲域 `"Voltage>=5V; Current<=2A"`，以及真实缺陷 `"爆炸上限（丙二醇甲醚醋酸酯）[％(V/V)]:7.0%"`、`"闪点；闭杯大于60摄氏度"`、`"毒性：无资料；刺激性：无资料"`
- **THEN** 稀释比 `1:10` 与关系比较句式产生 `0` 条误报，同时真实混合冒号、分号错用 KV 与 `COMPOUND_MULTI_KV_LINE` 仍 100% 检出。

---

### Requirement: 声明式 L1 参数化模板与原子组合翻译原语（`[ISSUE-05]`, `[ISSUE-06]`）
`web/src/governance/unit-rule-ops.js` MUST 提供纯表驱动原语 `applyPatternTranslationRules` 并在 `resolveTranslationWithPriority` 中按「精确/归一化字典 → 注入 L1 `patternTranslationRules` → 原子多行/主冒号键值(`parseOutlineKv`)/句末分句组合拆解 → 安全兜底/缺口记录」次序求译，且由 `structured-context-builder.js` 与 `structured-context-outline.js` 经 L1 `scriptConstraints`（`resolveDisallowedScriptRegex`）统一透传驱动；组合与模板求译 MUST 保持空白策略 `{}` 零改写、Fail-Closed 正则校验与全有或全无原子承诺（任一子段残留禁止目标字符集时不输出半残混译）。

#### Scenario: 参数化动态数值与跨模块复合 KV 在化工及盲域中无硬编码通过
- **WHEN** 向 `resolveTranslationWithPriority` 与 `buildStructuredContext2` 注入动态 `patternTranslationRules`（如 `约1.08 g/cm³`、`约95 hPa在40℃`、`Mass 4.2 kg`）或仅含半句词条的复合 `Key:Value`/多行条目（如 `GHS分类：根据GHS不属于危险物`、`Line1\nLine2`、`Spannung：24V`）
- **THEN** 全字段（含 S2 大纲 `SUB_LABEL_KV` 与 S4/S5/S7/S9/S11/S13/S14 行/格）精准合成洁净目标译文；对含未入库半句的输入则整条回退 `PENDING_TRANSLATION`，严禁半汉半英拼接或篡改 URL/时间冒号。

---

### Requirement: 62 型号已验收高覆盖标准词条与参数化规则 L1 沉淀（`[ISSUE-07]`）
系统 MUST 基于 `web/data/benchmark_corpus.db` 与 62 份已验收成品对照实证，在 L1 `user_config.db`（`ugp_global_msds_standard.patternTranslationRules` 与 `user_translation_memory`，配合 `user-config-db.js` 的 `mergeNamedPolicyRules` 支持）与领域包 `msds-chemical-domain-pack.json` 无冲突补充经过 1:1 双语核验的高复用参数化模式规则（`约{数量}{单位}`、`约{数量}在{温度}`、储存温限、GHS 动态类别）及高频（覆盖 $\ge 4$ 个型号）稳定原子短语（含 S2/P/H、S4/S5/S7/S8/S9/S11/S13/S14 常用句），严禁写入特定产品型号或动态数值硬编码字面量，并保留既有 `S2`/`S15` 安全告警与用户策略优先级不变。

#### Scenario: 62 型号体检未译数与误报告警显著收敛且既有规则不退化
- **WHEN** 在 L1 补全与 L2 原语上线后全量运行 `npm run corpus:monitor`
- **THEN** 62 个型号 `ok === 62`、`err === 0`、`s2MixedColonCount === 0`、`S9:PUNCTUATION_MIXED_COLON` 清除 `1:10` 误报（从 `8` 降至 `<= 1`）、`S8:CANDIDATE_KV_WITH_SEMICOLON` 清除防渗条款误报（从 `171` 降至 `0`），`totalUntranslated` 较 `1116` 大幅下降，同时 `S2:SEQUENCE_GAP_DETECTED` 与 `S15` 法规告警完整保留。
