# Design: universal-outline-layout-policy

## 1. 纯形式结构栈 (`classifyOutlineHierarchy`)
- 维护 `parentLevel = 0` 与 `groupStack = [0]`：
  - **序号标题**（如 `2.1 ...`）：重置 `groupStack = [0]`，返回 `hierarchyLevel: 0`, `outlineRole: 'PARENT_HEADER'`, `boldLabel: true`, `boldValue: true`。
  - **短标签+冒号**：首个 `:|：` 位于索引 `1..45` 且冒号前不含句末标点 `[。；！？!?.]` 且非时间/URL（如 `12:30` / `http://`）：
    - 若冒号后为空（悬空分组题头）：若 `groupStack` 仅含 `[0]` 则入栈 `1`；若当前栈顶为 `1` 且紧邻上一个悬空题头则入栈 `2`（支持 `2.4 -> 防范说明： -> 预防措施：` 的三级嵌套，也支持任意二级嵌套）；返回 `hierarchyLevel = stackTop`, `outlineRole: 'GROUP_HEADER'`, `boldLabel: true`, `boldValue: false`。
    - 若冒号后有值（行内键值）：返回 `hierarchyLevel = groupStack[groupStack.length - 1] + 1`（但若栈顶为 `2` 则保持平级或受 `maxLevel` 约束，通常 `level = Math.min(groupStack[groupStack.length - 1] + 1, 2)`，而悬空组下的值行可到 `3`），`outlineRole: 'KV_INLINE'`, `boldLabel: true`, `boldValue: false`。
  - **纯值行**：`hierarchyLevel = groupStack[groupStack.length - 1] + 1`（或紧接在 `KV_INLINE` 之后时挂在其值层级下），`outlineRole: 'VALUE_LINE'`, `boldLabel: false`, `boldValue: false`。

## 2. 渲染端参数化 (`renderFullWidthRow`)
- `fullWidthAlign = outlinePolicy.fullWidthAlign ?? 'left'`：全段落统一写入 `w:jc`。
- `alignMode = outlinePolicy.alignMode ?? 'hang_with_parent_prefix'`：
  - `'flat'`：全部 `0`。
  - `'topology_tiers'`：优先读取 `outlinePolicy.indentTiersDxa`（来自目标模板 `StandardTopology`），按 `hierarchyLevel` 查表。
  - `'hang_with_parent_prefix'`：动态测算文档中父标题序号前缀宽度（如 `"2.1 "` 在当前字号下的 twips 估算值）作为 `tier1`，后续层级按 `indentStepDxa`（默认 `360`）递增。
