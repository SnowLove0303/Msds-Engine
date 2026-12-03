# Design: Test Kit V2.0 IoC, Enforcement & Batch Production

## 1. 拟变范围清单
1. `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs`（IoC 注入、`--approveContext2` 禁 `--skipAudit`、`--verifyAuditReports`、`--sourceDir` 受控并发批量）
2. `体系交接文档/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md`（同步 V2.0 命令、批量用法与通用口径）
3. `体系交接文档/MSDS_Studio_Agent_Test_Kit/skill/SKILL.md`（修复 `web/public/templates/` 路径与 V2.0 口径）
4. `web/tests/test_kit_runner_ioc_and_batch.mjs`（回归测试）

## 2. 保持现状承诺清单
- 不改动 `web/src/*` 核心引擎与 `web/scripts/lint_code_invariants.mjs`。
