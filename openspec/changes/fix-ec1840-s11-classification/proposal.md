# Proposal: Section 11 Content Classification, 2-Column Split & Source Fidelity (EC-1840)

## 1. 业务裁定与不变量边界（1:1 全量覆盖 EC-ISSUE-01..07）
- **`EC-ISSUE-04`（S2）**：
  - `预防措施：` / `废弃处置：` 子标题：属于系统拓扑硬规（拓扑要求 ＞ 内容要求），保持现状；
  - `EN Hazard statements` 缺冒号 `:`：**纳入修复**，统一补全为 `Hazard statements:`；
  - `GHS-象形图` / `GHS Pictograms` 空行：源文 S2 明确列出 `GHS-象形图`，遵循源文继承保留。
- **`EC-ISSUE-05`（PDF 跨页分页）**：在审计层默认归为正常分页范畴，不强行改动分页。
- **`EC-ISSUE-07`（通用微瑕）**：`S2–S16` 标题格式与 EN S6/S7/S11/S13 标题由模板/源文决定保持现状；`EC-1840_context3.md` 仅报告展示 `商业机密`（实际 EN DOCX 已正确输出为 `Trade secret`）。

## 2. 1:1 RTM 需求清单
- **R1 (`EC-ISSUE-01`)**：移除 `context-governor.js` S11 `isParadigm1` 无条件注入“该产品无可用的毒理学研究。/ 下面是这些成分的毒理学数据。”的行为，仅当源文实际包含时才生成。
- **R2 (`EC-ISSUE-02`)**：当 S11 不存在 `>= 2` 种成分条件时，严禁使用 `PARADIGM_1_FULL_WIDTH_MERGED` 通栏；必须将单列内容分类为**说明行 (`EXPLANATION`)**、**子标签 (`SUB_LABEL`)** 与**标签+值 (`2_COL_KV`)** 并走标准 2 列分列。同时收紧 `docx-engine.js` `isComponentHeader`，禁止长叙述句误加粗。
- **R3 (`EC-ISSUE-03`)**：清洗源文隐藏零宽字符 `[\u200B-\u200D\uFEFF]`（ZWNJ `\u200C`）。
- **R4 (`EC-ISSUE-06`)**：在 `healEnSpacing` 中补齐数字与 `°C` 间的空格（`+40°C` → `+40 °C`）。
- **R5**：通过 `npm run lint --prefix web` 并重产 `EC-1840` 全套 8 份交付物（4 DOCX + 4 PDF）。
