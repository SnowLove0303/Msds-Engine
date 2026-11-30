# OpenSpec Proposal: Context 2 Agent 自主分类定稿与写入层纯按分类赋参升级

- **Change ID**: `2026-11-27-context2-classification-pure-projection`
- **Status**: Proposed (Gate 2 Pending User Approval — 申请解锁 5 项受保护底层文件)
- **Author**: Antigravity (Coordinator)
- **Date**: 2026-11-27

---

## 1. 核心架构问题与 1:1 RTM 对账矩阵

1. **REQ-1（Context 2 分类向 Agent 全面开放）**：`--prepareOnly` 同步导出 `<MODEL>_context2_classifications.json`，支持 `--approveContext2 --classifications=<json>` 由 Agent 自主修正每行 `role`、`boldLabel`、`label`/`value` 拆分与块间空行，不再受制于脚本正则误判。
2. **REQ-2（写入层纯按 Context 2 分类赋参）**：`docx-engine.js` S2 优先无条件消费 `lineMeta.role` 与 `lineMeta.boldLabel`——`SUB_LABEL_KV` 按冒号拆分“标签粗+值细”，彻底消除 L3905 跌落导致的整段全加粗与 `标签要素：无` 缩进错位。
3. **REQ-3（修复 S11 `2-Butoxyethanol` 截断与多物质空行分隔）**：修复序号剥离逻辑误删 `2-Butoxyethanol` 首字 `"2"` 的 P0 缺陷，并在 `topology-matcher.js` S11 `2_COL_KV` 路径支持多物质块间空行分隔。
4. **REQ-4（机械防复发验证）**：运行 `npm run lint --prefix web`（含更新后 47 项 `FROZEN_PROGRAM_OBJECTS.json` 校验）与 `run_corpus_regression.mjs` 全绿，再继续基于 `PA-4902` 审计报告逐项核销。

---

## 2. 双清单门禁（申请解锁 5 项冻结文件）

### A. 拟变范围清单
1. `[申请解锁 1/5]` `web/src/context-governor.js` — 支持 `classifications` 覆盖注入，完善 S2 `标签要素`/`危害性说明` 与 S11 拆行/序号保护。
2. `[申请解锁 2/5]` `web/src/docx-engine.js` — S2 状态机优先严格按 `lineMeta.role` 赋缩进与 `LABEL(Bold)+VALUE(Regular)` 分离（消除 L3905 整段加粗）。
3. `[申请解锁 3/5]` `web/src/topology-matcher.js` — 修复序号正则防止误删 `2-Butoxyethanol` 首字 `"2"`，并支持 S11 多物质 `2_COL_KV` 块间空行。
4. `[申请解锁 4/5]` `web/src/production-orchestrator.js` — `--prepareOnly` 导出 `_context2_classifications.json`，阶段 B 透传 `facts.classifications`。
5. `[申请解锁 5/5]` `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs` — 支持 `--classifications=<json>` 参数透传。
6. `[Manifest & Ledger]` 完成后刷新 `FROZEN_PROGRAM_OBJECTS.json` 并更新 `CHANGELOG.md`。

### B. 保持现状承诺清单
- 其余 42 项受保护程序对象、`msds_optimization_corpus.db`、所有 `.docx` 母版及训练材料 100% 保持原样。
