# Tasks: 2026-12-07-s11-collapse-and-ssot-audit-hardening

- [x] 1. (`[ISSUE-01]`, `[ISSUE-02]`, `[ISSUE-04]`, `[ISSUE-07]`) 修复 `web/src/topology-matcher.js`：取消混合 KV 章节的 `tplSingleColCount === 1` 全局抽离聚合，禁止 `resolveCell0Label` 继承模板虚增编号，排查 `EN Guocai S11 r3` 漏行根因，并同步写入 `SECTION_HEADER` 标准译文。
- [x] 2. (`[ISSUE-03]`, `[ISSUE-05]`, `[ISSUE-06]`) 修复 `web/src/template-editor.js` / `web/src/universal-editor-primitives.js`：落地中文版 `INV-S1-01`、修正 `S2` `2.4` 与 `2.2` 标签加粗、统一全篇段落行距（消除 `240/300` 混用）、强制补齐 `w:tblHeader` 与页眉 `w:rFonts` `ascii` 属性。
- [x] 3. (`[ISSUE-07]`, `[ISSUE-09]`) 沉淀 `web/data/user_config.db` L1 翻译记忆（第 6/7/11/13 节标题变体）与 S3/格式策略，修正 `PA-4821A` `Context 2` 残留项（`2.4` 前缀、S11 `R72` 顺序）。
- [x] 4. (`[ISSUE-08]`) 修复 `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs` 与 `web/src/audit/`：`three_task_audit_lock.json` `deliverables` 实录、`context3.md` 元数据纠偏、通用 `S11` 跨语种行数/实体对称性检查。
- [x] 5. 运行 `npm run lint`、`npm run test:smoke --prefix web`、独立 `/ortho-audit`、`openspec validate --strict`、重建 Docker 并重跑 `PA-4821A` 与 `PU-218A` 端到端全绿验证。
