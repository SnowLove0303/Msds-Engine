# preset-field-overrides Specification

## Purpose
Ensure nested `fieldOverrides` and `headerFooter` structures inside company presets are uniformly merged and non-empty override values strictly take precedence without silent partial loss.
## Requirements

### Requirement: 兼容嵌套 fieldOverrides/headerFooter 与非空强制覆盖 [ISSUE-01]
`bindEntityPresetToDocument` SHALL 同时支持扁平预设字段与 `fieldOverrides` / `headerFooter` 嵌套结构；仅当覆写值非空时强制覆盖目标单元格，空值或无预设时 SHALL 保留源文件原有内容。

#### Scenario: 使用 user_config.db 预设强制覆盖（正例）
- **WHEN** 传入 `preset_guanzhi_cn`（含 `fieldOverrides.supplier_name`、`supplier_address`、`phone`、`fax`、`emergency_phone`）
- **THEN** Section 1 对应单元格被强制覆盖为预设真实公司名称、地址、电话、传真，而非预设显示名或空串。

#### Scenario: 预设某字段为空或无预设时保留源值（边界例）
- **WHEN** 某槽位在预设中未配置或值为空串 `""`
- **THEN** `setVal` 不覆写该单元格，保留源文件识别/写入的原值。
