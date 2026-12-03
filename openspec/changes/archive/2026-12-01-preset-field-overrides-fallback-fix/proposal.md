# Proposal: 兼容 L1 预设 fieldOverrides/headerFooter 并保护无预设源值不被清空

## Why
`user_config.db` 中的预设（如 `preset_guanzhi_cn`）将供应商信息存储在 `fieldOverrides.{supplier_name, supplier_address, phone, fax, emergency_phone}` 与 `headerFooter.{company, title, version}` 中，而 `bindEntityPresetToDocument` 仅读取顶层扁平属性且在值为空串 `""` 时仍强行覆写单元格，导致：
1. 供应商名称错误回退为预设显示名 `preset.name`，地址/电话/传真被写为空串；
2. 当未提供预设或预设某字段为空时，原有源文件内容会被空串覆写丢失。

## What Changes
- **`universal-editor-primitives.js`（`bindEntityPresetToDocument`）**：
  - 兼容读取 `preset.fieldOverrides` 与 `preset.headerFooter`；
  - `setVal` 仅在覆写值非空时执行强制覆盖，未配置/空值字段保留源文件已有内容；
  - 页眉/页脚标题与版本同步消费 `preset.headerFooter?.title` 与 `preset.headerFooter?.version`。
