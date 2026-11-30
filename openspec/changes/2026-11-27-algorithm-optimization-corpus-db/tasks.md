# Tasks: MSDS 算法优化与黄金回归标本库

- [ ] 1. 创建 `web/src/optimization-corpus-db.js`（8 张表 Schema 与读写接口，确保不破坏浏览器边界）
  - 验证：`npm run lint:browser` 与 `npm run lint` 退出码 `0`
- [ ] 2. 创建 `web/scripts/capture_optimization_specimen.mjs`（支持自动采集 Raw Source、Recognition Context1/2、Output Recognition & Topology Params，并初始化 `defect_incidents` 与 `canonical_variant_rules`）
  - 验证：成功采集首批标杆型号并入库 `web/data/msds_optimization_corpus.db`
- [ ] 3. 创建 `web/scripts/run_corpus_regression.mjs` 与 `web/scripts/query_optimization_corpus.mjs`（实现一键跨型号回归门禁与 Raw-vs-Context-vs-Output 差异诊断）
  - 验证：全库回归退出码 `0`，且人工注入破坏测试用例可 100% 拦截
- [ ] 4. 首批标杆入库与全库回归基线验收（覆盖 `01-1`/`01-2`/`02-1`/`02-2`/`02-4` 代表性型号）
  - 验证：`run_corpus_regression.mjs` 全部标本 `PASS`
