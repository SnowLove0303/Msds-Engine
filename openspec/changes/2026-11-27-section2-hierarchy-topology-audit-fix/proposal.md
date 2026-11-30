# OpenSpec Proposal: Section 2 序号、四级父子层级、加粗分离与审计全链路底层修复

- **Change ID**: `2026-11-27-section2-hierarchy-topology-audit-fix`
- **Status**: Proposed (Gate 2 Pending User Approval — 申请解锁 4 项受保护底层文件)
- **Author**: Antigravity (Coordinator)
- **Date**: 2026-11-27

---

## 1. 1:1 需求与缺陷对账矩阵 (RTM)

| 编号 | 修复目标 | 责任层 | 验收充要条件 |
| :--- | :--- | :--- | :--- |
| **REQ-S2-01** | 源文缺失 `2.1`/`2.2`/`2.3` 时自动补全一级父标题序号（含非危品），`indent=0` 加粗 | `context-governor.js` | `PA-4902` S2 完整出现 `2.1 物质或混合物的分类`、`2.2 标签要素`、`2.3 其他危害`（CN/EN 同构） |
| **REQ-S2-02** | 保留源文显式非危声明（如 `危险象形标记：无`），禁止误删 | `context-governor.js` | `危险象形标记：无` / `Hazard pictograms: None` 在 4 DOCX + 4 PDF 完整保留 |
| **REQ-S2-03** | 成盐附注 `请注意以下物质：` 下属 `GHS分类：...` 归为 L3 `SUB_SUB_KV`（`840/677`），不跳回产品级 `480/317` | `context-governor.js`、`docx-engine.js`、`run_master_msds_audit.mjs`、`staged-mechanical-audit.js` | `GHS分类：` 缩进 `840/677`，且 `[B]标签 + [R]值` 分离 |
| **REQ-S2-04** | `事故响应：` 下 5 项短标签（`吸入：`、`眼睛、皮肤接触；`、`食入：`、`泄露：`、`灭火：` 及 EN 对应）标签加粗 + 正文常规 | `docx-engine.js` | 5 项子标签在 CN/EN DOCX 均为 `bold=true`，正文为 `bold=false` |
| **REQ-S2-05** | S2 中文标签冒号统一为全角 `：` | `context-governor.js` | S2 中文标签无残留半角 `:` |

---

## 2. 双清单门禁（申请解锁 4 项冻结文件）

### A. 拟变范围清单
1. `[申请解锁 1/4]` `web/src/context-governor.js` — 补全 `2.1`/`2.2`/`2.3` 父标题、保留源文显式 `无` 值行、`请注意以下物质` 下 `GHS分类` 归为 `SUB_SUB_KV`、S2 中文标签全角冒号归一化。
2. `[申请解锁 2/4]` `web/src/docx-engine.js` — S2 状态机支持 `SUB_SUB_KV`（`840/677` + 冒号拆分粗细）与 `事故响应` 下 5 项短标签加粗拆分。
3. `[申请解锁 3/4]` `web/scripts/run_master_msds_audit.mjs` — 同步 `checkS2Indentation` 对 `请注意以下物质` 下 `GHS分类` 的 L3（`840/677`）识别。
4. `[申请解锁 4/4]` `web/src/staged-mechanical-audit.js` — 同步 `P5_S2_INDENT_HIERARCHY` 对 `请注意以下物质` 下 `GHS分类` 的 L3（`840/677`）识别。
5. `[Manifest & Ledger]` 完成后刷新 `FROZEN_PROGRAM_OBJECTS.json` 并登记 `CHANGELOG.md`。

### B. 保持现状承诺清单
- 其余 43 项受保护程序对象（暂不动 S11/页眉页脚/PDF 分页，聚焦先将 Section 2 全链路修通）、`msds_optimization_corpus.db`、所有 `.docx` 母版及训练材料 100% 保持原样。
