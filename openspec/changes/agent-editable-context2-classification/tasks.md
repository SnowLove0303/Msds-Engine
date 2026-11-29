# Tasks: agent-editable-context2-classification

- [x] 1. 创建 OpenSpec 变更提案、规格与设计文档
- [x] 2. 修复 `web/src/context-universal-governor.js` 中 `KV_INLINE` 嵌套层级并在 `web/src/context-governor.js` 支持消费 Agent 审定分类
- [x] 3. 在 `web/src/production-orchestrator.js` 与 `run_standard_production.mjs` 导出及加载 `*_context2_classification.json`
- [x] 4. 新增 `web/tests/agent-classification-override.test.mjs` 并运行全量测试、lint 与 `openspec validate --strict`
- [x] 5. 重新运行 `PA-4902_reclassified` 验证 `事故响应：` 下全量子条目缩进 `840/677` 与 Agent 分类接管效果
