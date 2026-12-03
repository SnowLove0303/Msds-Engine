# Tasks: L2 OrthoAudit 清零 Batch 2

- [x] 1. 重构 `ooxml-io.js`：移除 `PEA-4139`、清理 `renderFullWidthRow` 中的 `isSection2`/`isSection11`/`sectionNumber === 2` 与中文毒理/成分词表，并在 `lint_blocklist.json` 纳入守卫
- [x] 2. 重构 `msds-source-semantic-adapter.js`：移除 `currentSecNum === 2` 分支，将固定 `1..16` 循环替换为动态章节键集合遍历
- [x] 3. 重构 `template-editor.js` 与 `production-orchestrator.js`：解除 `template-editor.js` 对 `user-config-db.js` 的静态 `import`（改为 `l1Provider` 注入），并将 `morphToFullWidth` 改为结构参数 `borderMode`
- [x] 4. 运行 `npm run lint`、`npm run build`、`npm run test:smoke`、`test_universal_full_width_and_subscript.mjs`，重跑 `PA-4902` 校验 215/215 段落完全无异，并执行 `/ortho-audit` 复审与 OpenSpec 归档
