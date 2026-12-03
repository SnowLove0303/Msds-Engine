# Change: Test Kit V2.0 IoC 对接、防绕过门禁加固与多文件批量并发产出

## Why
1. `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs` 尚未向已解耦的 `production-orchestrator.js` 注入 `userConfigDb` 与领域审计器，导致离线预设查询与专项审计不可用。
2. `run_standard_production.mjs` 允许 `--approveContext2` 与 `--skipAudit` 共存，且缺少终审 4 份 `.md` 审计报告落盘校验；`README_FOR_AGENT.md` 与 `skill/SKILL.md` 仍残留旧版命令与旧路径口径。
3. 生产入口仅支持单 `--source`，缺乏 `--sourceDir` 多源文件受控并发产出能力。

## What Changes
- **`[ISSUE-KIT-01]` IoC 对接**：`run_standard_production.mjs` 入口自动调用 `registerOrchestratorL1Provider(userConfigDb)`，并在启用 `--legacy8FormatAudit` 时按需注入领域审计器。
- **`[ISSUE-KIT-02]` 文档与技能同步**：更新 `README_FOR_AGENT.md` 与 `skill/SKILL.md` 的示例命令、路径（`web/public/templates/`）及 V2.0 通用口径。
- **`[ISSUE-KIT-03]` 防绕过加固**：硬阻断 `--approveContext2` 与 `--skipAudit` 联用；新增 `--verifyAuditReports` 校验 4 份 `.md` 审计报告存在性并联动 `lint_audit_false_positives.mjs`。
- **`[ISSUE-KIT-04]` 多文件批量产出**：新增 `--sourceDir` 与 `--concurrency` 支持多源文件隔离目录并发处理与汇总输出。
