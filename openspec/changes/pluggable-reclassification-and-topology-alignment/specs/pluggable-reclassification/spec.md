## ADDED Requirements

### Requirement: L1 可插拔内容重分类策略（不影响 L2 通用层）
`applyContentReclassificationStrategy(lines, strategy)` MUST 在 `Context1 -> Context2` 阶段根据用户传入的声明式策略将无序号条目重归类到目标 `SEQUENCED_LABEL` 分组下；当 `strategy` 为空或未启用时 MUST 保持源文原样结构，零硬编码注入。

#### Scenario: 提供 L1 重分类策略 vs 不提供策略
- **WHEN** 传入 `PA-4902` 无序号 Section 2 行列表且不传策略时
- **THEN** `classifyOutlineHierarchy` 将顶级无序号标签归为 `PARENT_LABEL`（`hierarchyLevel: 0`），不凭空注入 `2.X`；当传入 L1 重分类策略时，各条目按策略归入对应 `2.X` 序号父级下（`2.X` 为 `level 0`，无序号子标签为 `level 1`）。

### Requirement: 拓扑驱动的角色参数与兜底对齐策略
`extractTypographyProfileFromPrototypes` MUST 在模板缺少统一缩进/对齐参数时由拓扑合成 `outlineAlignmentPolicy`（含 `indentTiersDxa`、`seqSeparator` 与 `roleMappings`）；模板已提供时 MUST 优先继承模板参数。写入编辑器时，`SEQUENCED_LABEL`、`PARENT_LABEL`、`SUB_LABEL` 与 `VALUE_LINE` MUST 按各自角色从拓扑参数查表应用缩进、对齐与序号间隔。

#### Scenario: 模板缺失缩进阶梯时由拓扑兜底
- **WHEN** 目标模板未提供 `tiers` 缩进数组
- **THEN** 拓扑根据基准字号自动合成 `outlineAlignmentPolicy.indentTiersDxa` 与 `seqSeparator: "\t"`，使子标签首字与父级序号标签正文首字垂直对齐。
