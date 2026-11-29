# Tasks: unify-template-resolver-and-cli-contract

- [x] 1. 创建 OpenSpec 变更提案、规格与设计文档
- [x] 2. 在 `web/src/template-editor.js` 中抽取通用 `resolveTemplateSource` 统一 `inspectTemplateSchema`、`createWorkSession` 与 `restoreSectionInSession`，消除静默回退
- [x] 3. 对齐 `run_standard_production.mjs`、`production-orchestrator.js` 与 `README_FOR_AGENT.md` 中的 `--confirmRequirements` 参数解析与示例
- [x] 4. 新增 `web/tests/template-resolver-consistency.test.mjs` 并运行全量测试、lint 与 `openspec validate --strict`
- [x] 5. 使用独立 SubAgent 对新源文件 `PA-4902msds_CN 冠志__.docx` 执行两阶段全流程稳定性验证
