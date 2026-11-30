# Tasks: 2026-11-27-section2-hierarchy-topology-audit-fix

- [ ] **T1**: 更新 `web/src/context-governor.js`（补全 `2.1`/`2.2`/`2.3`、保留显式 `无` 值行、`GHS分类` 归 `SUB_SUB_KV`、CN 全角冒号归一化）
- [ ] **T2**: 更新 `web/src/docx-engine.js`（`SUB_SUB_KV` 缩进与拆分、`事故响应` 5 子标签加粗拆分）
- [ ] **T3**: 同步 `web/scripts/run_master_msds_audit.mjs` 与 `web/src/staged-mechanical-audit.js` S2 四级缩进校验
- [ ] **T4**: 刷新 `FROZEN_PROGRAM_OBJECTS.json`、更新 `CHANGELOG.md`、运行 `npm run lint --prefix web` 与 `run_corpus_regression.mjs` 全部退出码 `0`
