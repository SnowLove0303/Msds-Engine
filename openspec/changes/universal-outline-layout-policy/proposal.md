# Change: universal-outline-layout-policy

## Why
原版 Section 2 通栏排版在 `context-governor.js` 与 `docx-engine.js` 中存在多处领域词表与固定像素硬编码：
1. **左对齐白名单硬编码**：仅对 3 个固定关键词注入 `w:jc="left"`，其余长句受样式表 `both` 影响易出现词间距拉大。
2. **缩进阶梯硬编码**：写死中文 `480/840/1200`、英文 `317/677/1037` 与 3 级深度，未由 `Context2` 抽象层级与目标拓扑阶梯/动态前缀宽度驱动。
3. **父子标签与加粗词表硬编码**：依赖几十条中英化学正则区分父标题、子标签与值行，无法通用迁移至新模板或非特定行业文档。

## What Changes
- **纯形式大纲结构分类器 (`classifyOutlineHierarchy`)**：在 `web/src/context-universal-governor.js` 中新增通用结构状态机，仅凭**序号前缀**、**有效冒号边界**与**悬空分组栈**推导出每行的 `hierarchyLevel`（0..N）、`outlineRole`（`PARENT_HEADER` / `GROUP_HEADER` / `KV_INLINE` / `VALUE_LINE`）、`boldLabel` 与 `boldValue`（零行业词表硬编码，仍支持可选 `roleOverrides`）。
- **可配置 `OutlineLayoutPolicy`**：支持 `alignMode`（`hang_with_parent_prefix` | `topology_tiers` | `flat`）、`fullWidthAlign`（默认 `left`，全通栏统一对齐）、`indentTiersDxa`、`indentStepDxa`、`spaceBeforeDxa`。
- **渲染器参数化改造**：
  - `context-governor.js` 为 `FULL_WIDTH_STRUCTURED` 行标注通用 `hierarchyLevel` 与 `outlineRole`；
  - `docx-engine.js` `renderFullWidthRow` 优先消费 `lineMeta.hierarchyLevel` 与 `outlinePolicy`（全行统一 `jc="left"`、按动态前缀宽度或拓扑阶梯计算缩进、按 `boldLabel` 通用切分冒号加粗）。
- **补充单测并用 `PA-4902` 实测验证渲染效果**。

## Impact
- **Affected specs**: `outline-layout-policy`
- **Affected code**:
  - `web/src/context-universal-governor.js`
  - `web/src/context-governor.js`
  - `web/src/template-editor.js`
  - `web/src/docx-engine.js`
  - `web/tests/outline-layout-policy.test.mjs` (new)
