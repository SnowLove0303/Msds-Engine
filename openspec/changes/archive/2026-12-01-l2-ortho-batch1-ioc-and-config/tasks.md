# Tasks: L2 OrthoAudit 清零 Batch 1

- [x] 1. 在 `user-config-db.js` 与 `template-editor.js` 中将 `entitySlotMatchers` 注入打通，并重构 `universal-editor-primitives.js` 消除供应商字段硬编码与空 `catch (e) {}`
- [x] 2. 重构 `audit-planner.js` 消除 `冠志`/`国彩` 8 格式清单与 `'9795'` 硬编码
- [x] 3. 重构 `mcp-server.js` 消除 `CN_Guanzhi` 默认硬编码、`s === 2` 章节分支与静默 `catch`，并在 `lint_blocklist.json` 纳入守卫
- [x] 4. 运行 `npm run lint`、`npm run build`、`npm run test:smoke`、`test_universal_full_width_and_subscript.mjs`，重跑 `PA-4902` 校验产出无异，并执行 `/ortho-audit` 复审与 OpenSpec 归档
