# smoke-dynamic-contract Specification

## Purpose
Decouple smoke test font-size assertions from hardcoded constants so typographic checks derive expected point sizes dynamically from the active template profile.
## Requirements

### Requirement: 冒烟测试字号断言由动态 Template Profile 驱动 [ISSUE-01]
`web/tests/smoke.mjs` SHALL 通过 `recognizeTemplateTopology` 动态提取目标模板的 `typographyProfile` 作为字号与结构契约基准，禁止硬编码特定模板字号常数（如 `'24'`）。

#### Scenario: 跨母版运行冒烟测试（正例）
- **WHEN** `npm run test:smoke` 对 `正式模板_MSDS_CN_冠志(1).docx` 与 `正式模板_MSDS_EN_冠志(1).docx` 执行契约校验
- **THEN** 动态校验 `engine.roleStyles.label.sizeHalfPoints` 为有效正数值且模板拓扑 `completenessCheck` 完备，`npm run test:smoke` 退出码为 `0`。
