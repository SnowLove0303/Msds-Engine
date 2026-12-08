# l2-ortho-batch1 Specification

## Purpose
Ensure L2 entity preset binding is driven solely by L1 `slotMatchers` without silent error swallowing, and eliminate brand or template hardcoding from audit planners and MCP entrypoints.
## Requirements

### Requirement: 实体预设绑定由 L1 slotMatchers 驱动且无静默吞错 [REQ-01, REQ-02]
`bindEntityPresetToDocument` SHALL 仅通过入参 `options.slotMatchers` / `preset.slotMatchers` 匹配实体槽位，禁止在 L2 硬编码中文业务字段正则，且捕获异常时 SHALL 显式记录告警日志。

#### Scenario: 注入 L1 slotMatchers 完成实体绑定（正例）
- **WHEN** `applyCompanyPreset` 从 L1 `user_config.db` 读取 `entitySlotMatchers` 并传入 `bindEntityPresetToDocument`
- **THEN** 所有实体槽位（名称、地址、电话、传真、应急电话）与优化前 100% 一致地写入，且 `PA-4902` 产出无差异。

### Requirement: 审计规划器与 MCP 入口零品牌/固定模板硬编码 [REQ-01, REQ-03]
`audit-planner.js` 与 `mcp-server.js` SHALL 动态消费 `expectedFiles` / `getDefaultUserTemplate()` / `layoutType`，禁止硬编码 `冠志`/`国彩`/`CN_Guanzhi` 或固定章节号分支。

#### Scenario: 动态默认模板与预期文件清单（异构例）
- **WHEN** 调用 `planAuditTargets`（传入自定义 `expectedFiles`）或调用 `mcp-server` 未指定 `templateKey`
- **THEN** 分别按传入清单与 L1 默认模板解析，不依赖任何写死品牌名。
