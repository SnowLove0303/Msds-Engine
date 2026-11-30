# Tasks: 2026-11-27-production-freeze-lockdown

- [x] **T1**: 创建根目录受保护程序对象清单 `FROZEN_PROGRAM_OBJECTS.json` 与校验脚本 `web/scripts/verify_frozen_objects.mjs`（先生成脚本与初始清单，验证退出码 0）
- [x] **T2**: 更新 `web/package.json`，添加 `"lint:freeze"` 并串联至 `"lint"`
- [x] **T3**: 更新 `AGENTS.md` 与 `PROJECT_CONSTITUTION.md`，写入【全封闭生产冻结】【禁止改动的程序对象清单】【标准七流程唯一性】【阻塞停机汇报协议】
- [x] **T4**: 更新 `MAINTENANCE_GUIDE.md` 与 `体系交接文档/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md`，固化冻结清单索引、SHA-256 校验指令与《生产阻塞详细故障报告》标准模板（联动 `error_taxonomy`）
- [x] **T5**: 更新 `CHANGELOG.md` 并运行全量验证（`npm run lint --prefix web`、`node web/scripts/verify_frozen_objects.mjs`、`node web/scripts/run_corpus_regression.mjs`）均退出码 `0`
