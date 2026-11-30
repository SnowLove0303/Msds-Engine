# Tasks: 2026-11-27-error-log-governance

- [x] **T1**: 创建 `web/src/error-governance.js`（分类映射、跨型号稳定指纹、自动入库聚合、`[REGRESSION]` 复发检测、`FALSE_POSITIVE` 豁免、故障报告生成）
- [x] **T2**: 创建 `web/scripts/query_error_logs.mjs`（支持 `--top`、`--open`、`--regressions`、`--model=`、`--mark-false-positive=`、`--mark-resolved=`、`--report=`、`--self-test`）
- [x] **T3**: 在 `web/src/production-orchestrator.js` 与 `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs` 挂载自动报错入库钩子
- [x] **T4**: 运行 `node web/scripts/query_error_logs.mjs --self-test`、`npm run lint --prefix web`（同步更新 `FROZEN_PROGRAM_OBJECTS.json` 后全绿）与 `run_corpus_regression.mjs`，全部退出码 `0`
- [x] **T5**: 更新 `CHANGELOG.md` 并完成 1:1 核销交付
