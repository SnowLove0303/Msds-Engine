# Tasks: 重构 tests/smoke.mjs 为动态 Template Profile 契约校验

- [x] 1. **[ISSUE-01]** 在 `web/tests/smoke.mjs` 引入 `recognizeTemplateTopology` 并将硬编码 `'24'` 断言替换为动态 `Template Profile` 契约校验
- [x] 2. 运行 `npm run test:smoke`、`npm run lint`、`npm run build` 验证退出码 0，执行 `OrthoAudit` 并归档 OpenSpec 变更
