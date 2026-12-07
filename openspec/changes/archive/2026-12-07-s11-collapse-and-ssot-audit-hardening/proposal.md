# Proposal: 2026-12-07-s11-collapse-and-ssot-audit-hardening

## Why
三阶段独立挑刺审计在 `PA-4821A` 交付物中检出多项被既有产线放行的系统性缺陷：
1. `topology-matcher.js` 中 `tplSingleColCount === 1` 聚合分支将所有 `EXPLANATION` 抽离并堆叠至首行 `r1`，导致 `EN Guanzhi` 第 11 节（`S11`）43 段小标题坍塌、`w:cantSplit` 缺失及 `LD50 > 5,000 mg/kg` 数据丢失（`[ISSUE-01]`）；
2. `EN Guocai` `S11` 漏行（`r3` 缺失 `Polyacrylate dispersion`）、模板残留 `11.2`/`11.3` 错挂至无序号项、以及 `SECTION_HEADER` 未同步 `Context 2` 译文导致第 6/7/11/13 节退化为模板直译（`[ISSUE-02]`, `[ISSUE-04]`, `[ISSUE-07]`）；
3. 中文版 S1 未按 `INV-S1-01` 留空 `1.1` 并拼接型号至 `1.2`（`[ISSUE-03]`）；
4. `EN` S2 丢失 `2.4`、段落行距 `240/300` 混用、`S6` 缺 `w:tblHeader`、以及 `run_standard_production.mjs` 三任务锁 `deliverables: []` 为空导致门禁失效（`[ISSUE-05]`, `[ISSUE-06]`, `[ISSUE-08]`）。

## What Changes
- **Engine (`L2` 通用层)**：
  - 修复 `web/src/topology-matcher.js`：取消跨 KV 行的 `EXPLANATION` 全局重排聚合（仅在无交错 KV 行时允许聚合），修正 `resolveCell0Label` 禁止模板虚增序号覆盖无序号节点，支持 `SECTION_HEADER` 同步写入 `Context 2` 译文；
  - 修复 `web/src/template-editor.js`：统一段落行距锁定至目标拓扑基准（消除 `240/300` 混用）、强制所有节首行注入 `w:tblHeader` 与 `w:cantSplit` 兜底、并补齐页眉 `w:rFonts` `ascii` 属性；
  - 修复 `web/src/universal-mechanical-audit.js` / `web/src/audit/`：新增通用 `S11` 跨语种结构行数/关键实体对称性校验与 `context3.md` 元数据一致性修复。
- **L1 Schema / DB & Test Kit (`L1` / `L4`)**：
  - 在 `web/data/user_config.db` 沉淀 `6.意外泄漏措施`、`7.操作和储存`、`11.毒性资料`、`13. 处理注意事项` 等标题翻译记忆与 S1 `INV-S1-01` 策略；
  - 修复 `体系交接文档\MSDS_Studio_Agent_Test_Kit\run_standard_production.mjs` 中 `three_task_audit_lock.json` `deliverables` 空数组漏洞与 `warningCount` 披露校验。
