# Tasks: Context 2 协同分类器与 Agent 正式回传硬门禁

- [x] 1. 增强 `web/src/context-universal-governor.js`：实现 `buildMechanicalClassificationProposal` 协同提案器与 `verifyAgentContext2Submission` 双形态回传校验器。
- [x] 2. 更新 `web/src/production-orchestrator.js`：Stage A 导出带逐项确认状态的协同预处理包；Stage B 强制拦截未经 Agent 逐项确认的机械预处理结果，支持 `Context2.md + 参数` 与正式 `Context2` JSON 双形态流入编辑器。
- [x] 3. 同步优化 Kit 工作流包：`run_standard_production.mjs` 新增 `--verifyContext2` / `--context2Md` 支持，更新 `README_FOR_AGENT.md` 与 `skill/SKILL.md`。
- [x] 4. 新增单元测试 `web/tests/test_context2_collaborative_gate.mjs`（覆盖预处理阻断、未逐项确认拦截、形态 A `Context2.md` 放行、形态 B 正式 JSON 放行）。
- [x] 5. 运行测试与 `npm run lint`，并同步更新云端 Xmind 导图 `TiZ88opP`。
