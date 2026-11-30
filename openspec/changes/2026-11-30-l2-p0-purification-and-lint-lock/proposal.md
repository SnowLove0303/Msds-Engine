# Proposal: L2 通用层 P0 净化与静态防硬编码锁

## 1. 背景
OrthoAudit 审计发现 `topology-matcher.js`、`render-utils.js`、`annotation-engine.js` 中仍残留 `sectionNumber === X`、`冠志` 企业名及中文业务词正则。

## 2. 目标与范围（P0）
1. 净化 `web/src/topology-matcher.js`：消除 `s === 2` / `s === 11` / `sectionNumber: 3` 与中文表头正则，改为基于 `item.role` / `gridType` / 拓扑角色动态判定。
2. 净化 `web/src/render-utils.js`：消除 `sectionNumber === 3/8/13/15` 与中文正则，统一消费 `cell.role` / `fontRole` / `row.cells.length`。
3. 净化 `web/src/annotation-engine.js`：移除 `'CN 冠志'` 与 `'msds_CN 冠志.docx'` 默认硬编码，改由参数或 L1 命名规则注入。
4. 升级 `web/scripts/lint_code_invariants.mjs`：对已净化的 9 个 L2 纯净核心模块启用 `LINT-L2-NO-SECTION-HARDCODE` 静态硬阻断，以后严禁写入 `sectionNumber === <n>` 或企业品牌字面量。
