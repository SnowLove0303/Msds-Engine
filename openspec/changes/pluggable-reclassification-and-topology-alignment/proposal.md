# Change: pluggable-reclassification-and-topology-alignment

## Why
1. **内容重分类属于用户数据（L1 策略层），不应污染通用层（L2）**：对于如 `PA-4902` 这类源文无 `2.X` 序号的大纲段落，用户可通过可插拔重分类策略在 `Context1 -> Context2` 阶段将分散条目重归类到标准序号标签下；当未提供重分类策略时，通用层应保持源文自身层级（无 `2.X` 时顶级无序号标签顶格 `0` 对齐，不强行空降缩进）。
2. **类与参数映射 & 拓扑兜底对齐**：`Context2` 分好类（`SEQUENCED_LABEL`、`PARENT_LABEL`、`SUB_LABEL`、`VALUE_LINE`）后，写入编辑器时由**拓扑**规定各角色对应的对齐、缩进与序号间隔参数——模板有提供统一参数则优先继承模板，模板未提供时由拓扑按字体字号与序号悬挂首字对齐公理兜底生成（如 `中文名称：` 与 `1.1 产品名称：` 的“产”字垂直对齐，序号与标签固定 `\t` 间隔）。

## What Changes
- **可插拔内容重分类算子 (`applyContentReclassificationStrategy`)**：在 `web/src/context-universal-governor.js` 中新增纯算子，供 `context-governor.js` 在 `Context1 -> Context2` 阶段读取 L1 `userGov.policy.contentReclassification`（或运行时 `options.reclassificationStrategy`）执行声明式重分组；无策略时零修改透传。
- **修正 `classifyOutlineHierarchy` 无序号源文基准**：当区段内不存在任何 `SEQUENCED_LABEL`（如 `2.X`）时，顶级无序号标签 `hierarchyLevel = 0`（彼此顶格垂直对齐），其下子标签 `level = 1`、值 `level = 2`；存在 `SEQUENCED_LABEL` 时，序号标签 `level = 0`、无序号子标签 `level = 1`、深层子标签/值 `level = 2/3`。
- **拓扑兜底对齐与角色参数映射**：在 `web/src/template-topology-recognizer.js` 中为 `typographyProfile` 补充 `outlineAlignmentPolicy`（模板有 `tiers` 则继承，缺失则按字号动态合成 `indentTiersDxa`、`seqSeparator: '\t'` 及 `roleMappings`），并在 `template-editor.js` / `docx-engine.js` 中按角色消费对应参数。

## Impact
- **Affected specs**: `pluggable-reclassification`, `topology-alignment-fallback`
- **Affected code**:
  - `web/src/context-universal-governor.js`
  - `web/src/context-governor.js`
  - `web/src/template-topology-recognizer.js`
  - `web/src/template-editor.js`
  - `web/src/docx-engine.js`
  - `web/tests/pluggable-reclassification.test.mjs` (new)
