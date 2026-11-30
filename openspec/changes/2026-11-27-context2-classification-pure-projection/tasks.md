# Tasks: 2026-11-27-context2-classification-pure-projection

- [x] **T1**: 更新 `web/src/context-governor.js`（支持 `classifications` 覆盖，修复 S2 `标签要素`/`危害性说明` 默认归类与 S11 拆行/序号保护）
- [x] **T2**: 更新 `web/src/docx-engine.js`（S2 严格优先按 `lineMeta.role` 赋缩进与 `SUB_LABEL_KV` 冒号拆分粗细，消除整段全加粗）
- [x] **T3**: 更新 `web/src/topology-matcher.js`（修复 S11 `2-Butoxyethanol` 序号误删边界与多物质块间空行）
- [x] **T4**: 更新 `web/src/production-orchestrator.js` 与 `Test_Kit/run_standard_production.mjs`（导出并透传 `--classifications=<json>`）
- [x] **T5**: 刷新 `FROZEN_PROGRAM_OBJECTS.json`、更新 `CHANGELOG.md`、运行 `npm run lint --prefix web` 与 `run_corpus_regression.mjs` 全部退出码 `0`
