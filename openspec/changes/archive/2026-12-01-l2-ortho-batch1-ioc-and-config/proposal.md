# Proposal: L2 通用层 OrthoAudit 清零 Batch 1（解耦、L1 配置化与静默吞错治理）

## Why
基于 [2026-12-01-l2-universal-layer-ortho-audit-report.md](../../../docs/2026-12-01-l2-universal-layer-ortho-audit-report.md) 的 `OrthoAudit` 全链审计结论，Batch 1 优先治理不改变核心渲染/解析主路径、可严格保证与优化前 `PA-4902` 产出物 100% 等价的 4 项债务：
1. `universal-editor-primitives.js` 供应商字段硬编码正则与空 `catch (e) {}`；
2. `audit-planner.js` 写死 `冠志`/`国彩` 8 格式清单与 `9795` 魔数；
3. `mcp-server.js` 写死 `CN_Guanzhi` 默认模板、`s === 2` 动作建议与静默 `catch`；
4. `lint_blocklist.json` 对 `audit-planner.js` 与 `mcp-server.js` 的静态门禁扩容。

## What Changes
- **L2 通用原语**：`universal-editor-primitives.js`（`bindEntityPresetToDocument`）改由入参 `slotMatchers` 驱动字段匹配，消除空 `catch {}`。
- **L1/调用侧**：`user-config-db.js` 默认全局策略提供 `entitySlotMatchers`，`template-editor.js`（`applyCompanyPreset`）向 `bindEntityPresetToDocument` 注入 `slotMatchers` 以保证功能 100% 等价。
- **L3 规划与 MCP 入口**：`audit-planner.js` 改为动态消费 `expectedFiles` / `namingPatterns` / `effectiveTopology`；`mcp-server.js` 改为动态查询 `getDefaultUserTemplate()` 并按 `layoutType` 给出动作建议；`lint_blocklist.json` 纳入 `audit-planner.js` 与 `mcp-server.js` 守卫。
