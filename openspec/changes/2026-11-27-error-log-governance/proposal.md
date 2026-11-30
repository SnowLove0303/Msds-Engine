# OpenSpec Proposal: 运行报错机制与报错信息自动入库闭环体系 (Error Log Governance & Auto-Ingestion)

- **Change ID**: `2026-11-27-error-log-governance`
- **Status**: Proposed (Gate 2 Pending User Approval — 涉及解锁并更新受保护程序对象)
- **Author**: Antigravity (Coordinator)
- **Date**: 2026-11-27

---

## 1. 原始需求与 1:1 需求物理对账矩阵 (RTM)

> **用户原始指令（逐字冻结）**：
> “运行报错日志这里很重要，整个流程所有涉及到报错卡点的，你经历了很多了，特别是覆写Agent那里，基本上每个型号产出都会报错，因此要优化好报错机制以及报错信息自动入库机制，目的是防止同一项报错多次发生，以及从根本上解决报错问题，以及防止把正确的归为错误和排查问题所在等等；”

| 需求编号 | 需求描述 | OpenSpec 落点 | 验收充要条件 |
| :--- | :--- | :--- | :--- |
| **REQ-1** | 全流程卡点标准化报错机制（覆写生产 + 三任务审计） | `web/src/error-governance.js`、`web/src/production-orchestrator.js`、`run_standard_production.mjs` | 任意卡点抛错均输出结构化分类编码 `ERR-*`、阶段、指纹与根因提示 |
| **REQ-2** | 报错信息自动入库机制（免人工补录） | `web/src/error-governance.js`（写入 `user_exec_logs.db` `error_signatures` / `error_occurrences` / `workflow_errors`） | 流水线异常中断或审计失败时自动持久化入库，测试验证自动新增记录 |
| **REQ-3** | 防同一项报错多次发生（跨型号稳定指纹聚合 + 回归告警） | `web/src/error-governance.js`（`computeErrorSignature` + `is_regression` 标记） | 相同根因跨型号/多次触发命中同一指纹，`occurrence_count` 递增；若曾标记 `RESOLVED` 则触发 `[REGRESSION]` |
| **REQ-4** | 从根本上定位与排查问题所在（溯源查询与故障报告生成） | `web/scripts/query_error_logs.mjs` | 单条命令支持 `--top`、`--open`、`--regressions`、`--model=`、`--report=` |
| **REQ-5** | 防止把正确的归为错误（`FALSE_POSITIVE` 豁免与白名单联动） | `web/src/error-governance.js`、`web/scripts/query_error_logs.mjs` | 标记 `FALSE_POSITIVE` 后同指纹不再计入真缺陷阻塞，并保留豁免凭据 |
| **EXT-1** | 与全封闭冻结《生产阻塞详细故障报告》打通 | `web/scripts/query_error_logs.mjs --report=<MODEL>` | 一键拉取该型号最新阻塞记录、历史频次与 `error_taxonomy` 详情 |
| **EXT-2** | 双库协同（`user_exec_logs.db` + `msds_optimization_corpus.db`） | `web/src/error-governance.js` | 自动关联 `error_taxonomy` 标准编码与 `defect_incidents` 历史解法 |
| **EXT-3** | 报错生命周期状态机（`OPEN` → `DIAGNOSED` → `RESOLVED` / `FALSE_POSITIVE`） | `web/src/error-governance.js`、`query_error_logs.mjs` | 状态流转留痕可查，禁止静默删库 |

---

## 2. 双清单声明 (Dual-Checklist Gate — 需用户授权解锁 2 项冻结文件)

> **依据《全封闭生产冻结规则》**：本次改动需向您申请**显式解锁并更新以下 2 项受保护对象**，其余 43 项受保护对象保持 100% 冻结不动：

### A. 拟变范围清单
1. `[New Core Module]` `web/src/error-governance.js` — 报错分类编码映射、跨型号稳定指纹生成、自动入库聚合、回归检测（`[REGRESSION]`）、误报豁免（`FALSE_POSITIVE`）与阻塞报告生成引擎。
2. `[New CLI & Test]` `web/scripts/query_error_logs.mjs` — 报错排查 CLI（Top 榜、未闭环、回归、误报标记、故障报告生成）及 `--self-test` 独立隔离库自测。
3. `[Unlock & Minimal Hook]` `web/src/production-orchestrator.js` — 在 `produceStandardDeliverables` 主干与阶段 6 审计失败路径挂载 `captureStructuredError` 自动入库钩子（不改任何识别/排版/审计判定逻辑）。
4. `[Unlock & Minimal Hook]` `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs` — 在 `catch` 异常出口自动调用 `captureStructuredError` 并打印结构化指纹、编码、复发次数与 `--report` 排查命令。
5. `[Freeze Manifest Refresh]` `FROZEN_PROGRAM_OBJECTS.json` & `web/scripts/verify_frozen_objects.mjs` — 完成后将 `error-governance.js` 与 `query_error_logs.mjs` 纳入保护清单，并经您授权刷新 SHA-256。
6. `[Ledger]` `CHANGELOG.md` — 登记本次报错治理闭环升级。

### B. 保持现状承诺清单
- `recognition-engine.js`、`context-governor.js`、`topology-matcher.js`、`docx-engine.js`、`template-editor.js`、`staged-mechanical-audit.js`、`audit_*.mjs`、`lint_*.mjs`、所有 `.docx` 母版、`msds_optimization_corpus.db` 既有数据 **100% 保持原样**。
