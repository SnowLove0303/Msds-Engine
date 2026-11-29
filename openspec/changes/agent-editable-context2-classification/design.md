# Design: agent-editable-context2-classification

## 1. `classifyOutlineHierarchy` 修复
`const kvLevel = shouldResetToTop ? 0 : (currentGroupLevel + 1);`
- 当 `currentGroupLevel === 0`（直接位于 `2.X` 序号父标题下）：`kvLevel = 1`。
- 当 `currentGroupLevel === 1`（位于 `GROUP_HEADER` 下）：`kvLevel = 2`。

## 2. `*_context2_classification.json` 导出与消费
- Stage A (`--prepareOnly`)：从 `ctx2Structured.sections` 中提取含 `FULL_WIDTH_STRUCTURED` 的区块（如 S2），将每行导出为 `{ lineIndex, textCn, roleParamsKey, hierarchyLevel, boldLabel, boldValue }` 写入 `<model>_context2_classification.json`。
- Stage B (`--approveContext2`)：`run_standard_production.mjs` 支持 `--classification=<path>`（默认若未显式传入且同目录存在 `<model>_context2_classification.json`，自动加载其 `sections`），通过 `facts.classification` 传入 `buildStructuredContext2(context1, { ..., classification })`。
- `buildStructuredContext2` 若检测到 `options.classification?.[2]`（数组），直接使用 Agent 审定后的行序列与层级/加粗属性，跳过黑盒猜想。
