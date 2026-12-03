## ADDED Requirements

### Requirement: Agent 可编辑的 Context2 分类台账与 Stage B 直通消费
Stage A (`--prepareOnly`) MUST 导出 `*_context2_classification.json`，列出结构化大纲区块每行的 `textCn`、`roleParamsKey`、`hierarchyLevel`、`boldLabel` 与 `boldValue`；当 Stage B 接收到 Agent 审定后的 `classification` 数据时，`buildStructuredContext2` MUST 直接采纳 Agent 指定的分类与层级，不得被启发式状态机覆盖。

#### Scenario: Agent 在分类台账中调整子条目层级并传入 Stage B
- **WHEN** Agent 将某行 `hierarchyLevel` 从 `1` 调整为 `2`、`roleParamsKey` 调整为 `SUB_LABEL` 并传入 `buildStructuredContext2`
- **THEN** 输出的 `Context2` 中该行精确保持 `hierarchyLevel === 2` 与 `roleParamsKey === 'SUB_LABEL'`。

### Requirement: 悬空分组下 KV_INLINE 默认缩进下一级
在 `classifyOutlineHierarchy` 的 `hasSequencedParents === true` 模式下，处于 `GROUP_HEADER`（`currentGroupLevel >= 1`）内的 `KV_INLINE` MUST 分配 `currentGroupLevel + 1` 层级。

#### Scenario: 2.4 分组下的子组与带冒号子条目
- **WHEN** 输入 `"2.4\tGroup"` → `"SubGroup:"` → `"ItemA: ValueA"`
- **THEN** `"SubGroup:"` 为 `hierarchyLevel: 1`，`"ItemA: ValueA"` 为 `hierarchyLevel: 2`。
