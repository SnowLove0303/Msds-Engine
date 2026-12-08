# s11-content-and-typography Specification

## Purpose
Enforce zero redundant label prefix duplication in value cells (G-33), lossless preservation of all source toxicological endpoints (G-34), and local formatting conventions for Section 11 blocks.
## Requirements

### Requirement: G-33 值格零标签前缀叠词公理
流水线在向值单元格注入文本时，SHALL 自动剔除与当前行标签或当前章节子标签完全重合的前缀字符串。

#### Scenario: 剔除吸入与致癌性等值列首部叠词
- **WHEN**: 目标单元格属于 Value Cell，且文本以 `(?:(?:11\.\d+\s*)?(?:吸入|致癌性|特异性靶器官系统毒性(?:（一次接触[\/／]反复接触）)?)[：:])` 开头时；
- **THEN**: 系统 SHALL 将该匹配前缀剥离，仅保留核心测试数据与事实结论。

### Requirement: G-34 源文件实测化学端点零损耗保全公理
当源文档 Section 11 中包含多项急性毒性端点（经口、吸入、经皮）时，装配引擎 SHALL 为每个端点保留或生成独立的表格行，禁止截断或合并丢失经皮数据。

#### Scenario: 保全经皮毒性与吸入双浓度端点
- **WHEN**: 检测到单组分危险品且源文件包含经皮测试值（如 `<940mg/kg`）时；
- **THEN**: 中文版与英文版均 SHALL 包含独立的 Dermal / 经皮行，表格行数自适应收敛为 15 行。

### Requirement: L-S11 Section 11 局部专属规约
Section 11 分列表格 SHALL 严格遵循 15 行同构与源文件术语对齐规范。

#### Scenario: 11.2 标签术语与排版格式对齐
- **WHEN**: 装配 PU-202A Section 11 分列表格时；
- **THEN**: 11.2 标签 SHALL 优先继承源文件法律用语“11.2  主要皮肤刺激性:”，吸入毒性 SHALL 完整保留 1h 与 4h 两个测试浓度事实，且值单元格内加粗数严格等于 0。
