## ADDED Requirements

### Requirement: 纯形式大纲层级与角色分类（零行业词表硬编码）
`classifyOutlineHierarchy(lines, options)` MUST 仅依据通用形式信号（多级序号前缀、有效冒号边界、悬空分组栈）为任意通栏大纲行分配 `hierarchyLevel`（0..N）、`outlineRole`、`boldLabel` 与 `boldValue`，不得硬编码特定行业名词。

#### Scenario: 任意领域文档的树状嵌套大纲（序号 -> 悬空组 -> 子悬空组 -> 值行）
- **WHEN** 输入包含 `"2.4 Statements:"`、`"Prevention:"`、`"P210 Keep away..."` 的通用大纲行列表
- **THEN** `"2.4 Statements:"` 判为 `PARENT_HEADER`（`hierarchyLevel: 0, boldLabel: true`），`"Prevention:"` 判为 `GROUP_HEADER`（`hierarchyLevel: 1, boldLabel: true`），`"P210 Keep away..."` 判为 `VALUE_LINE`（`hierarchyLevel: 2, boldLabel: false`）。

### Requirement: 可选通用排版策略驱动渲染（全行左对齐 + 动态/拓扑缩进）
`renderFullWidthRow` 在消费 `lineMetas` 与 `outlinePolicy` 时：
- MUST 按 `fullWidthAlign`（默认 `'left'`）统一为全部大纲段落设置水平对齐，禁止仅对硬编码关键词白名单设置左对齐；
- MUST 根据 `hierarchyLevel` 与 `alignMode`（`'flat'` / `'topology_tiers'` / `'hang_with_parent_prefix'`）计算 `w:ind w:left`，支持动态父级序号宽度对齐与模板拓扑阶梯继承。

#### Scenario: 切换 flat 模式与 hang_with_parent_prefix 模式
- **WHEN** `outlinePolicy.alignMode` 设为 `'flat'` 时
- **THEN** 所有层级的 `w:ind w:left` 均为 `0`（或无缩进）；当设为 `'hang_with_parent_prefix'` 时，Level 1 与父级序号后的首字垂直对齐，Level 2/3 按步长递增。
