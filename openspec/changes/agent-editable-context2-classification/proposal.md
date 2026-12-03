# Change: agent-editable-context2-classification

## Why
1. **黑盒状态机取代了 Agent 的分类裁决权**：目前 Stage A 仅导出译文补丁 `*_context2_translations.json`，结构层级与角色（`hierarchyLevel`、`roleParamsKey`、`boldLabel`）仍由 `classifyOutlineHierarchy` 在黑盒内自动猜测，Agent 无法在 Stage A 直接审校或修改每行的分类与层级。
2. **有序号父级下嵌套 KV 层级偏差**：在 `hasSequencedParents` 模式下，悬空组（`currentGroupLevel = 1`）内的 `KV_INLINE` 子项被误设为 `currentGroupLevel` 而非 `currentGroupLevel + 1`，导致其与上级分组头平齐。

## What Changes
- **修正 `classifyOutlineHierarchy` 嵌套 KV 层级**：在有序号父级模式下，分组头内的 `KV_INLINE` 默认置为 `currentGroupLevel + 1`，使其正确缩进在分组头之下。
- **Stage A 导出可编辑分类台账 `*_context2_classification.json`**：包含每个大纲/结构化区块逐行的 `textCn`、`roleParamsKey`、`hierarchyLevel`、`boldLabel`、`boldValue` 草稿。
- **Stage B 消费 Agent 审定分类**：支持 `--classification=<path>`（或自动读取输出目录下的 `*_context2_classification.json`），当 Agent 传入审定后的分类数组时，`buildStructuredContext2` 直接采纳 Agent 审定的 `hierarchyLevel`、`roleParamsKey` 与加粗策略，不再被黑盒启发式二次覆盖。

## Impact
- **Affected specs**: `agent-classification-override`
- **Affected code**:
  - `web/src/context-universal-governor.js`
  - `web/src/context-governor.js`
  - `web/src/production-orchestrator.js`
  - `标准化流程/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs`
  - `web/tests/agent-classification-override.test.mjs` (new)
