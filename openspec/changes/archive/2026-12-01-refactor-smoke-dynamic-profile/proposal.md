# Proposal: 将 tests/smoke.mjs 硬编码字号断言重构为动态 Template Profile 契约校验

## Why
`web/tests/smoke.mjs` 第 115 行硬编码断言 `engine.roleStyles.label.sizeHalfPoints === '24'`，与 `msds-engine-architecture-governance` 第五节第 2 条（冒烟测试去情景化：基于动态 `Template Profile` 的通用契约测试）冲突，导致 `正式模板_MSDS_CN_冠志(1).docx`（实际提取 `'21'`）失败。

## What Changes
- **测试契约层**：在 `web/tests/smoke.mjs` 引入 `recognizeTemplateTopology`，将硬编码字号 `'24'` 断言替换为动态 `Template Profile` 契约校验（校验模板拓扑提取完整、字号为有效正数且与 `typographyProfile` 一致），保留全部 UI、行保护与结构断言。
