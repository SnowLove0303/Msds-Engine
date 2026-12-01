# Proposal: 清理 render-utils.js 残留未定义变量 isSec15

## Why
在提交 `f13fbc2` 去硬编码清理时，移除了 `web/src/render-utils.js` 中的 `const isSec15 = record?.sectionNumber === 15;` 声明，但遗漏了第 152、158、179 行对 `isSec15` 的 3 处残余引用，导致 `npm run test:smoke` 抛出 `ReferenceError: isSec15 is not defined`。

## What Changes
- **L3 前端渲染模块**：彻底移除 `web/src/render-utils.js` 中 3 处残留的 `isSec15` 分支引用，保持纯结构信号渲染（`isTableHeader` / `isValueOnly` / `isFirstColumn` / `classifyLabelTier`），零章节号硬编码。
