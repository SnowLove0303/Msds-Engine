# Design: 预设字段解析与非空覆写设计

## 1. 三元分账与四维通用性论证（Axiom 84 / 85）
- **归类**：`[Engine Core]`（`web/src/universal-editor-primitives.js` `Class D`），仅做通用结构字段读取（`fieldOverrides` / `headerFooter`）与非空守卫，0 业务词、0 章节分支。
- **双清单**：
  - 拟变范围：`web/src/universal-editor-primitives.js`（`bindEntityPresetToDocument`）、重跑 `test-outputs/4902-blind/` 成品。
  - 保持现状：其余 L1/L2/L3 模块及 `test-outputs/4902/` Baseline 保持不变。
