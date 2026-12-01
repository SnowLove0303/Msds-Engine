# Design: Batch 1 功能等价设计与四维通用性论证

## 1. 三元分账与四维通用性论证（Axiom 84 / 85）
- **归类**：
  - `universal-editor-primitives.js`（`[Engine Core]` Class D）：移除业务词正则，改为遍历 `slotMatchers` 数组；移除空 `catch {}`。
  - `audit-planner.js` & `mcp-server.js`（`[L3/Interface]`）：动态读取 L1 模板/命名配置，按 `layoutType` 分流。
  - `user-config-db.js`（`[User Data / L1]`）：在 `resolveUserGovernanceContext` 默认策略中沉淀 `entitySlotMatchers`，保证历史调用方 100% 继承原有功能。
- **Q1 剥离测试**：`universal-editor-primitives.js` 删除所有样本与中文业务字段名后仍 100% 成立。
- **功能等价性保证**：优化后立即重跑 `PA-4902` 全链路并与 `0b4c86c` 基线产物逐表逐段比对，确保零退化。

## 2. 双清单
- **拟变范围**：`web/src/universal-editor-primitives.js`、`web/src/template-editor.js`（`applyCompanyPreset` 注入 `slotMatchers`）、`web/src/user-config-db.js`、`web/src/audit-planner.js`、`web/src/mcp-server.js`、`web/scripts/lint_blocklist.json`。
- **保持现状**：`PA-4902` Baseline、Batch 2 模块（`ooxml-io.js`、`context-governor.js`、`msds-source-semantic-adapter.js`）本批不改动。
