# Tasks: OrthoAudit Batch 3 — L4 Configuration & Typography Fallback

- [x] 3.1 `[ISSUE-08B]` 创建 `web/public/templates/templates.manifest.json` 并改造 `web/src/msds-api-controller.js` 模板/主体/明细表动态化
- [x] 3.2 `[ISSUE-08A]` 在 `web/src/packs/msds-chemical-domain-pack.json` 增加 `factualFidelityRules[]` 并改造 `web/src/mcp-server.js` 动态章节与规则核查
- [x] 3.3 `[ISSUE-08C]` 改造 `web/src/main.js`：动态模板与企业选项、动态章节数文案、移除 `PEA-4139` 硬编码示例
- [x] 3.4 `[ISSUE-08D]` 净化 `web/src/universal-editor-primitives.js`：移除误导注释，优先从 `docDefaults` 继承字阶
- [x] 3.5 `[ISSUE-08]` 新增 `web/tests/test_l4_config_and_typography_fallback.mjs` 并跑通 `npm run lint`、`npm run build`、`npm run test:smoke` 与全量验证
