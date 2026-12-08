# Tasks: Context 1 -> Agent Context1.md -> 机械确认闭环

- [x] 1. 增强 `web/src/recognition-engine.js`：补充 run 级加粗、缩进、编号（`numPr` + 前缀）与段间距提取，并实现 `verifyContext1Markdown` 机械确认引擎。
- [x] 2. 更新 `web/src/production-orchestrator.js`：接入 `Context1.md` 回传机械确认门禁与核销凭证落盘，未通过时阻断 Stage B。
- [x] 3. 同步优化 Kit 工作流包：`标准化流程/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs` 新增 `--verifyContext1` / `--context1Md` 支持，同步更新 `README_FOR_AGENT.md` 与 `skill/SKILL.md`。
- [x] 4. 新增单元测试 `web/tests/test_context1_md_gate.mjs`（覆盖完整通过、漏段拦截、加粗丢失拦截、序号丢失拦截）。
- [x] 5. 运行测试与 `npm run lint`（零警告绿灯），并同步更新云端 Xmind 导图 `TiZ88opP`。
