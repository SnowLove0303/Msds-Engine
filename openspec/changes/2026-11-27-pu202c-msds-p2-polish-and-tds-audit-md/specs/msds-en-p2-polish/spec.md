# Specification: MSDS 英文 P2 细节规范与 TDS 问题清单

## Requirement 1: 英文符号与标点归一化（REQ-1.1 / REQ-1.3）
- **SHALL**: `context-governor.js` 中的 `healEnSpacing` / `normalizeEnText` 必须将英文文本中的中文全角逗号 `，` 归一化为半角逗号加空格 `, `，并将 ASCII 比较符 `>=`、`<=` 归一化为 `≥`、`≤`。
- **WHEN**: 任意中文源文包含 `150 °C，30 min` 或英文译文包含 `>= 0.4 mm` / `>= 480 min` 时。
- **THEN**: 输出的英文 `labelEn` / `valueEn` / `textEn` 中不得出现全角逗号 `，` 或 `>=` / `<=`，而应输出 `150 °C, 30 min` 与 `≥ 0.4 mm` / `≥ 480 min`。

## Requirement 2: S11 毒理学子项标签冒号统一（REQ-1.2）
- **SHALL**: `context-governor.js` 在生成第 11 部分 `SEQ_LABEL`（`2_COL_KV`）的 `labelEn` 时，无论源文标签或翻译映射末尾是否省略冒号，均应确保英文标签以英文冒号 `:` 结尾。
- **WHEN**: 生成 `11.6 Carcinogenicity` 等 S11 `SEQ_LABEL` 行时。
- **THEN**: `labelEn` 必须为 `"11.6 Carcinogenicity:"`。

## Requirement 3: S11 / S12 R2 引导句完整化（REQ-1.4）
- **SHALL**: 当中文源文为 `以下是N,N－二甲基乙酰胺毒理学数据：` 或 `以下是N,N－二甲基乙酰胺生态毒理学数据：` 时，英文输出应分别完整对应：
  - S11 R2: `The following is toxicological data for N,N-Dimethylacetamide (DMAC):`
  - S12 R2: `The following is ecotoxicological data for N,N-Dimethylacetamide (DMAC):`
- **THEN**: 英文 S11/S12 R2 不再丢弃“以下是……毒理学/生态毒理学数据：”引导语。

## Requirement 4: EN 模板章节大标题 ISO 11014 标准术语投影（REQ-1.5）
- **SHALL**: `template-editor.js` 在 `isEnglish` 模式下执行 `applyTopologyTypographyLock` 时，应将母版中直译的非标准章节标题投影为 ISO 11014 / GHS 标准英文大标题（保持原有 `w:rPr` 字体、字号、加粗与 `keepNext` 格式不变）：
  - S6: `6. Accidental Release Measures`
  - S7: `7. Handling and Storage`
  - S11: `11. Toxicological Information`
  - S13: `13. Disposal Considerations`
  - S14: `14. Transport Information`

## Requirement 5: TDS P2 问题清单 Markdown 输出（REQ-2）
- **SHALL**: 生成独立的 `.md` 文档，基于实测原文完整列出 `PU-202C` TDS 英文版的 3 类 P2 问题（`EN Guocai` 抬头、全角标点、性能表项目名大小写混用），包含文件位置、当前原文、问题说明与建议改法。
