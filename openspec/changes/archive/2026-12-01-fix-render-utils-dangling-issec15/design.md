# Design: 清理 render-utils.js 残留 isSec15 引用

## 1. 三元分账与四维通用性论证（Axiom 84 / 85）
- **归类**：`[L3 Presentation]`（`web/src/render-utils.js`），**Class D**（删除遗留未定义分支，不引入任何业务词或章节号）。
- **Q1 剥离测试**：仅保留 `isTableHeader`、`isValueOnly`、`isFirstColumn` 与 `classifyLabelTier` 纯结构判定，0 业务词、0 章节号。
- **双清单**：
  - 拟变范围：`web/src/render-utils.js`（第 150–188 行移除 3 处 `isSec15` 残留引用）。
  - 保持现状：`web/src/legacy/`、其余 L1/L2 模块与测试夹具保持不变。
