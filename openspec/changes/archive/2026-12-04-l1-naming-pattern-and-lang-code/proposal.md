# OpenSpec Change: 2026-12-04-l1-naming-pattern-and-lang-code

## 1. 需求追溯 (RTM)
- 将默认产出物命名策略从 L1 用户策略层调整为 `{docId} msds_{lang} {preset}`（参考 `PU-6088 msds_CN 冠志.pdf`、`PU-6088 msds_EN Guanzhi.pdf`）。
- L1 治理策略提供 `namingLangLabels`（如 `{ zh: 'CN', cn: 'CN', en: 'EN' }`），L2 `formatDeliverableBaseName` 仅消费注入的 `langLabels` 映射，不在 L2 硬编码语种别名。
- 编排器在未显式传入 `outputNamePattern` / `namingPatternId` 时自动读取 L1 默认命名策略（`is_default = 1`）。

## 2. L0–L4 分账
- **L1**：`web/src/user-config-db.js` — 预置并默认启用 `msds_standard`（`{docId} msds_{lang} {preset}`），保留 `default_standard`（`is_default = 0`）；在 `ugp_global_msds_standard` 注入 `namingLangLabels`。
- **L2**：`web/src/production-orchestrator.js` — `formatDeliverableBaseName` 支持 `langLabels` 参数，未传 `namingPatternId` 时回落至 L1 `isDefault` 策略。
