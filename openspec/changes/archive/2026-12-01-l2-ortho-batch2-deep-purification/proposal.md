# Proposal: L2 通用层 OrthoAudit 清零 Batch 2（深水区去章节化、去样本词表与 IoC 解耦）

## Why
基于 [2026-12-01-l2-universal-layer-ortho-audit-report.md](../../../docs/2026-12-01-l2-universal-layer-ortho-audit-report.md)，Batch 1 已清零 `universal-editor-primitives.js`、`audit-planner.js` 与 `mcp-server.js` 的债务。Batch 2 继续治理深水区 L2 模块：
1. `ooxml-io.js` 残留样本型号 `PEA-4139`、特定章节分支（`isSection2`/`isSection11`/`sectionNumber === 2`）与硬编码中文毒理/成分词表；
2. `msds-source-semantic-adapter.js` 残留 `currentSecNum === 2` 与固定 `1..16` 节循环；
3. `template-editor.js` 顶部静态 `import user-config-db.js`（IoC 违例）与 `isSection2` 透传；
4. `lint_blocklist.json` 纳入 `ooxml-io.js` 守卫。

## What Changes
- **`ooxml-io.js`**：移除 `PEA-4139` 样本特判，将 `renderFullWidthRow` 中的 `isSection2`/`isSection11`/`sectionNumber === 2` 与中文成分/毒理词表替换为纯结构选项（`borderMode`、`paragraphSpacingBeforeDxa`、通用 `K:V` 冒号切分）。
- **`msds-source-semantic-adapter.js`**：移除 `currentSecNum === 2` 分支，将 `1..16` 硬编码循环改为动态遍历 `secRawRowsMap.keys()`。
- **`template-editor.js` & `production-orchestrator.js`**：移除 `template-editor.js` 静态 `import user-config-db.js`，改为 `l1Provider` 注入机制（由编排层注入，兼容单测/CLI）；`morphToFullWidth` 改传结构参数 `borderMode`。
- **`lint_blocklist.json`**：新增 `ooxml-io.js` 样本与业务词表守卫。
