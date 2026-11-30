# Proposal: Align run_master_msds_audit.mjs with Source-Fidelity & 4-Level S2 Hierarchy

## 1. 根因
`EC-1840` MSDS 触发的 5 项阻断均来自旧版 `web/scripts/run_master_msds_audit.mjs` 的两个历史滞后规则，而非引擎生成错误：
1. **Section 15 外生篡改硬编码（lines 1540–1576）**：旧审计强行禁止 `344 号令` / `GB 20576` 并要求 `591 号令` / `GB 30000`，违背“**严格继承源文件内容**”最高公理（`staged-mechanical-audit.js` 已无此错误规则）。
2. **Section 2 旧版两级缩进预期（lines 661–714）**：旧 `checkS2Indentation` 仍将 `危害性说明`/`防范说明` 视作 `left=0` 一级标题，与引擎及 `staged-mechanical-audit.js` (`P5_S2_INDENT_HIERARCHY`) 已落地的四级阶梯缩进（`2.1/2.2` `0` → `危害性说明/防范说明` `480/317` → `预防措施/废弃处置` `840/677` → `P 码` `1200/1037`）冲突。

## 2. 1:1 RTM
- **R1**：将 `run_master_msds_audit.mjs` 的 `checkS2Indentation` 对齐至当前引擎与 `P5_S2_INDENT_HIERARCHY` 四级缩进规范。
- **R2**：移除 `run_master_msds_audit.mjs` 中强制篡改 Section 15 法规的 `344/591/20576/30000` 外生断言，改为严格尊重源文件继承（100% Source Fidelity）。
- **R3**：`npm run lint` 全绿后，由生产专员重跑 `EC-1840` MSDS 达到全绿产出（4 DOCX + 4 PDF）。
