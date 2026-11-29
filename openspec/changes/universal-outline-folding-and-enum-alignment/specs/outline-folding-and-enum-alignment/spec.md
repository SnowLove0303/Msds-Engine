## ADDED Requirements

### Requirement: 通用大纲折叠与分号枚举拆行策略（零硬编码）
`normalizeOutlineLines(lines, policy)` MUST 仅依据纯形式信号执行三项可配置排版归一化：
- `foldRedundantChildLabel`：当序号父标题去除编号后的标签文本与紧随其后的子键值标签名相同时，合并为单行 `seq\tLabel：Value`；
- `foldSingleValueGroup`：当悬空分组头下仅有一条短值行（非枚举且长度 `<= maxSingleValueFoldChars`）时，合并为单行 `Label：Value`；
- `splitSemicolonEnumThreshold`：当行内键值的值部分含 `>= threshold` 条分号并列子句时，拆分为独立 `Label：` 组头与多条独立 `VALUE_LINE`，与后续同级值行共享同一缩进阶梯。

#### Scenario: 父子同名折叠、单值折叠与分号枚举拆行对齐
- **WHEN** 输入包含 `"2.2\tSection B"` 后跟 `"Section B: None"`、`"Note:"` 后跟单行短值、以及 `"Details: A; B; C"` 后跟 `"D"`
- **THEN** `"2.2\tSection B"` 与 `"Section B: None"` 折叠为 `"2.2\tSection B: None"`；`"Note:"` 与短值折叠为单行；`"Details:"` 拆出 `A`、`B`、`C` 三条独立 `VALUE_LINE` 并与 `D` 处于同一 `hierarchyLevel`。
