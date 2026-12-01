# Design: smoke.mjs 动态 Template Profile 契约重构

## 1. 三元分账与四维通用性论证（Axiom 84 / 85）
- **归类**：`[Fixture/Test]`（`web/tests/smoke.mjs`），**0 修改 Engine Core 源码**。
- **双清单**：
  - 拟变范围：`web/tests/smoke.mjs`（引入 `recognizeTemplateTopology`，将第 115 行硬编码 `'24'` 替换为动态 `Template Profile` 契约校验）。
  - 保持现状：`web/src/` 全量源码、`web/data/user_config.db` 与所有母版文件保持只读不变。
