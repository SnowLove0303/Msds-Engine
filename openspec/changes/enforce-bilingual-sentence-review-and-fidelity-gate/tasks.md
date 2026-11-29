# Tasks: enforce-bilingual-sentence-review-and-fidelity-gate

- [x] 1. 创建 OpenSpec 变更提案、规格与设计文档
- [x] 2. 在 `web/src/context-universal-governor.js` 与 `web/src/context-governor.js` 实现双向逐句保真校验与 `bilingualReviewLedger`
- [x] 3. 在 `web/src/production-orchestrator.js` 与 `web/src/universal-mechanical-audit.js` 落地 `__review_meta__` 签核门禁与“任务 1”逐句对照报告章节
- [x] 4. 更新 `SKILL.md`、`README_FOR_AGENT.md`，新增 `web/tests/bilingual-fidelity-gate.test.mjs` 并运行全量测试、lint 与 `openspec validate --strict`
- [x] 5. 使用独立 SubAgent 重新运行 `PA-4902` 完整逐段审校与生产流程，验证门禁拦截、全量签核通过及报告输出
