# PA-4821A Stage 2：九层拓扑、视觉排版与历史标杆对照审计报告

> **审计时间**：2026-12-07 | **审计性质**：独立只读九层拓扑与历史标杆（`PU-218A`）横向对照审计  
> **待审计目录**：`体系交接文档\MSDS_Studio_Agent_Test_Kit\output\PA-4821A\`（4 份 DOCX + 4 份 PDF）  
> **历史标杆**：`算法训练材料\TDS MSDS 重写版\Word\01-1 聚氨酯分散体 PUD\PU-218A\`  
> **总体裁决**：❌ **`FAIL / BLOCKED`**（原报告声称 `0 告警 / missingCantSplitCount=0` 与底层 XML 及 PDF 实测不符）

---

## 一、 严重排版与拓扑缺陷（阻断级）

### `[T-01]` `EN Guanzhi` 第 11 节（`S11`）43 段标题打包进 `r1` 且缺失 `w:cantSplit`
- **DOCX XML 实测**：
  - `CN 冠志`（111 行）、`CN 国彩`（111 行）、`EN Guocai`（110 行）的 `S11` 均按子项逐行拆分，且全表 `missingCantSplit = 0`。
  - `PA-4821A msds_EN Guanzhi.docx` 的 `S11` 仅 **68 行**，其中 **`S11 r1`**（`No toxicological studies are available on the product...`）被塞入 **43 个段落**（含 `Polyacrylate dispersion`、`Toxicological study on similar products`、`1-Butoxy-2-propanol`、`Acute toxicity, dermal - Polyacrylate dispersion` 等全节小标题），全部堆叠在 `11.1 Toxicological effects - Acute toxicity, oral:`（`r2`）上方；导致 `r3..r67` 数据行失去对应物质与毒理终点标题。
  - 同时，`S11 r1` **缺失 `w:cantSplit`**（`noCantSplit = 1`），直接推翻原报告 `missingCantSplitCount = 0` 的声明。
- **PDF 渲染实测**：
  - `PA-4821A msds_EN Guanzhi.pdf` 第 5 页底部起渲染 `S11 r1` 并跨页断行至第 6 页，直到第 6 页中段才出现 `11.1 Toxicological effects - Acute toxicity, oral:`。
- **标杆对照（`PU-218A`）**：`PU-218A msds_EN Guanzhi.docx` 的 `S11` 为 `noCantSplit: []`（0 行缺失 `cantSplit`）。

---

## 二、 中度不一致与 `WARNING` 实锤（843 条告警定性）

1. **`[T-02]` `EN` 两版第 2 节 `p8` 缺失 `2.4` 编号但保留悬挂缩进与制表位（模板遗传缺陷）**
   - `CN` 两版 `S2 r1 p8` 为 `2.4防范说明`（`left=420, hanging=420, tabs=[420]`）；`EN Guanzhi` / `EN Guocai` `S2 r1 p8` 文本为 `Precautionary statements:`（缺失 `2.4\t` 前缀），但 XML 仍保留 `left=420/422, hanging=420/422, tabs=[420/422]`。因缺制表符，首行直接左顶格至 `0 dxa`，破坏 `2.1`–`2.5` 大纲对齐。（`PU-218A` EN 亦存在相同模板遗传问题）。
2. **`[T-03]` `EN Guocai` 段落行距混用（实锤 70 条 `CLASSIFICATION_SPACING_DRIFT`）**
   - `EN Guocai` 全篇 353 段为 `line="300" lineRule="auto"`（1.25 倍），但 `S6 r2-3`、`S8 r11`、`S10 r1-3`、`S11 r105/108`、`S12 r1-3`、`S14 r1-4` 共 **16 个段落**为 `line="240"`（单倍行距）；`EN Guanzhi` 则全部为 `300`。
3. **`[T-04]` `EN Guanzhi` 第 6 节缺失 `w:tblHeader`（`tblHdr=0`）**
   - 4 份 DOCX 共 64 张表中，63 张表标题行均设置 `w:tblHeader`，唯独 `EN Guanzhi` `S6` 缺失，跨页时无法自动重复节标题。
4. **`PA-4821A_universal_audit_report.json` 843 条 `WARNING` 分类定性**：
   - **真问题**：`CLASSIFICATION_SPACING_DRIFT`（70 条，行距 `240` vs `300`）、`TOPO_PARAM_TYPOGRAPHY_MISMATCH`（2 条，页眉 run 缺 `ascii` 字体属性）。
   - **母版固有 / 基线口径误报**：`TOPO_PARAM_ROW_HEIGHT_DRIFT`（502 条，`285/258/244` 混合，与 `PU-218A` 一致）、`TOPO_PARAM_BORDER_MISMATCH`（102 条，4 份 DOCX 边框完全一致且与 `PU-218A` 一致）、`TOPO_PARAM_SECTION_PROP_MISMATCH`（8 条）与 `CLASSIFICATION_ALIGN_MISMATCH`（8 条，`S3 r2` 空单元格）、`TOPO_PARAM_ROLE_STYLE_MISMATCH`（84 条，EN `sz="19"` 符合 L1 策略；CN `1.1–14.4` 编号 `Times New Roman 10.5pt` 为母版遗传）。

---

## 三、 轻微版面建议与 PDF 分页密度实测

- **表格列宽微差**：`CN 冠志` S1–S14（除 S3）两列网格为 `3504 : 6277` dxa，其余 3 份为 `3519 : 6262` dxa；`EN Guocai` S3 三列网格为 `3683 : 2989 : 3109` dxa，其余 3 份为 `3519 : 3153 : 3109` dxa（继承自母版）。
- **页脚字号与标题空格**：PDF 实测 `EN Guanzhi` 页脚 `Revision Date` / 页码为 `TimesNewRomanPSMT 9.0pt`，`EN Guocai` 为 `10.4pt`；`EN Guocai` 节号后均带空格，`EN Guanzhi` 除 `1.` 外均无空格。
- **PDF 页数与密度（整体正常，无空白/纯落款末页）**：
  - `CN 冠志.pdf`：10 页，去空白字符 5813，各页 `[511, 650, 648, 592, 707, 505, 569, 651, 622, 358]`；
  - `CN 国彩.pdf`：10 页，去空白字符 5770，各页 `[495, 647, 645, 589, 704, 502, 566, 648, 619, 355]`；
  - `EN Guanzhi.pdf`：11 页，去空白字符 15132，各页 `[1172, 1368, 1618, 1394, 1461, 1589, 1326, 1152, 1715, 1649, 688]`；
  - `EN Guocai.pdf`：11 页，去空白字符 14913，各页 `[1116, 1352, 1665, 1309, 1478, 1263, 1123, 1492, 1614, 1826, 675]`。
