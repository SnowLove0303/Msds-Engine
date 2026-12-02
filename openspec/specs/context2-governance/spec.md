# context2-governance Specification

## Purpose
TBD - created by archiving change 2026-12-02-context2-seq-role-separation-and-s11-cleanup. Update Purpose after archive.

## Requirements

### Requirement: 通用序号保留与自动顺延（ISSUE-01）
`buildStructuredContext2` 与 `serializeContext2ToMarkdown` SHALL 100% 保留源文子序号，并对同节内重复或逆序子序号执行通用顺延重编。

#### Scenario: 同节重复子序号自动顺延
- **WHEN** 同一章节出现重复子序号（如连续两条 `9.20`）
- **THEN** 后继序号自动顺延递增（`9.20` → `9.21`），并同步更新对应英文标签前缀

### Requirement: 标签、值与角色正交分离（ISSUE-02）
Context 2 Markdown SHALL 按 `定位 | 角色 | 序号 | 中文标签 | 中文值 | EN Col 0 | EN Col 1` 分列输出，多列表格按单元格分格输出。

#### Scenario: 分列输出与多列表格拆分
- **WHEN** 调用 `serializeContext2ToMarkdown` 导出 Context 2 交付文档
- **THEN** 标签、值、序号与角色各自独立成列，多列表格独立分列展示

### Requirement: Section 3 多列行精确分类与空行剪枝（ISSUE-03）
3 列及以上行在进入 `COMPONENT_ROW` 前 SHALL 过滤全空行并将仅首列含序号/冒号的标题行归类为 `SEQ_LABEL` / `SUB_LABEL`。

#### Scenario: 成分表空行与小节标题过滤
- **WHEN** 第 3 节存在 3 列全空行或 `3.2成分 | |` 小节标题行
- **THEN** 全空行被跳过，`3.2成分` 归类为 `SEQ_LABEL` 且不进入 `COMPONENT_ROW`

### Requirement: Section 11 禁用 `—` 占位符与 `rowspan` “无数据”说明行折叠（ISSUE-04, ISSUE-05）
源表全空间隔行 SHALL 被直接跳过，紧随有效条目后的单列重复“无数据/无数据资料” `rowspan` 续行 SHALL 被折叠去重，且禁用 `'—'` 占位符。

#### Scenario: S11 空白间隔行与 rowspan 重复续行清理
- **WHEN** 第 11 节存在 `&nbsp;` 空行或 `rowspan` 展开的重复 `无数据资料。` 单列续行
- **THEN** 空白行与重复续行均被过滤折叠，且不输出 `—` 占位符或孤立 `EXPLANATION`

### Requirement: Section 2 编码陈述句非标签判定与断行合并（ISSUE-06, ISSUE-07）
以 `P/H/EUH` 编码开头的陈述句 SHALL 归类为 `VALUE_LINE`（常规）而非 `KV_INLINE`（标签加粗）；`resolveTranslationWithPriority` SHALL 支持去空白归一化回退匹配。

#### Scenario: 带条件冒号的 P 码陈述句归类与译文回退
- **WHEN** 第 2 节包含 `P304+P340如误吸入：...` 或文本经空格清洗后的条目
- **THEN** 编码陈述句归类为 `VALUE_LINE`（`boldLabel: false`），且译文查找通过归一化回退命中
