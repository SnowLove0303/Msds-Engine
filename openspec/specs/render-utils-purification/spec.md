# render-utils-purification Specification

## Purpose
Remove residual hardcoded section numbers from `renderParagraph` in L2 OOXML rendering utilities, ensuring paragraph styling relies strictly on explicit semantic roles and layout parameters.
## Requirements

### Requirement: renderParagraph 纯结构分支无残留章节引用 [ISSUE-01]
`web/src/render-utils.js` 的 `renderParagraph` SHALL 仅依据 `isTableHeader`、`isValueOnly`、`isFirstColumn` 与 `classifyLabelTier` 等纯结构信号决定段落层级与字符样式，不得引用未定义或硬编码章节变量。

#### Scenario: 执行 test:smoke 渲染表格（正例）
- **WHEN** `tests/smoke.mjs` 调用 `renderEditorTable` / `renderParagraph` 渲染任意章节段落
- **THEN** 正常返回 HTML 片段，不抛出 `ReferenceError: isSec15 is not defined`，`npm run test:smoke` 退出码为 `0`。
