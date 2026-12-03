# Tasks: OrthoAudit Batch 1 — L2 Purification & Anti-Regression

- [x] 1.1 `[ISSUE-10]` 对齐根目录 `AGENTS.md` 的 L0–L4 五层定义、Class A–D 红绿灯及与项目治理 Skill 的映射关系
- [x] 1.2 `[ISSUE-01]` 硬化 `web/scripts/lint_code_invariants.mjs`（纳管全量 L2 核心文件，拦截型号字面量、几何魔数与静默 `catch`）
- [x] 1.3 `[ISSUE-02]` 净化 `web/src/ooxml-io.js`：参数化 `updateHeaderFooterData` 占位符替换与 `extractProductModelFromEngine` 槽位匹配
- [x] 1.4 `[ISSUE-03]` 净化 `web/src/template-editor.js`：`writeFullWidthSection` 媒体迁移改为消费 `mediaSlotRules`
- [x] 1.5 `[ISSUE-04]` 解耦 `web/src/audit-planner.js` 与 `web/src/production-orchestrator.js`：移除专有脚本与 DB 直接 `import`，改为 IoC 注入，移除固定常数与静默 `catch`
- [x] 1.6 `[ISSUE-05]` 净化 `web/src/universal-mechanical-audit.js`：L715/L736 移除 `560` 魔数，改用动态拓扑缩进上限
- [x] 1.7 `[ISSUE-09]` 新增 `web/tests/test_l2_purification_parity_and_heterogeneous.mjs` 并跑通 `npm run lint`、`npm run build`、`npm run test:smoke` 与全量验证
