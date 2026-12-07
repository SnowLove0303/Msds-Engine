# PA-4821A Stage 1：四层内容与语义挑刺审计报告

> **审计时间**：2026-12-07 | **审计性质**：独立只读敌手挑刺审计（不采信既有报告结论）  
> **原生源文件**：`算法训练材料\源文件材料\02-3 水性羟基丙烯酸二级分散体 PA\PA-4821A\PA-4821A msds_CN 冠志.docx`  
> **交付物目录**：`体系交接文档\MSDS_Studio_Agent_Test_Kit\output\PA-4821A\`（4 份 DOCX + 4 份 PDF）  
> **法定白名单基准**：`web/src/audit/legal-invariants-oracle.json`  
> **总体裁决**：❌ **`FAIL / BLOCKED`**（2 项阻断级致命缺陷 + 5 项中度结构/内容瑕疵 + 若干轻微润色建议）

---

## 一、 致命缺陷（FAIL / 阻断交付）

### `[F-01]` `EN Guanzhi` 第 11 节核心毒理数据丢失与大面积行塌缩
- **涉及文件**：`PA-4821A msds_EN Guanzhi.docx`（总行 162 vs `EN Guocai` 204、`CN` 205）、`PA-4821A msds_EN Guanzhi.pdf`（第 5–9 页）。
- **事实丢失**：原生源文件第 11 节（`急性毒性，经口 -> 聚丙烯酸酯分散体`）的核心数据 **`LD50, Rat: > 5,000 mg/kg`** 在 `EN Guanzhi.docx` 与 `EN Guanzhi.pdf` 中**完全丢失**（`R3` 直接跳至 `Light aromatic naphtha ... 3,592 mg/kg`；而 `EN Guocai` 在 `R74` 正常保留）。
- **结构塌缩错位**：`EN Guanzhi` 将 Section 11 中约 40 个化学品小标题与子端点（`Polyacrylate dispersion`、`Acute toxicity, dermal - Polyacrylate dispersion`、`Acute toxicity, inhalation - Polyacrylate dispersion`、`Primary skin irritation - Polyacrylate dispersion`、`Carcinogenicity`、`Reproductive toxicity / fertility`、`1-Butoxy-2-propanol - In vitro genotoxicity`、`STOT assessment`、`Aspiration hazard`、`CMR assessment` 等）全部挤压堆叠在首行 `R1`（PDF 第 5–6 页通栏），导致下方 `R3–R65` 的 `LD50`、`LC50`、`Species`、`Result`、`Method` 等数据行与对应组分完全脱节。

### `[F-02]` 中文版第 1 节违反法定白名单 `INV-S1-01`
- **涉及文件**：`PA-4821A msds_CN 冠志.docx` / `.pdf` 与 `PA-4821A msds_CN 国彩.docx` / `.pdf`（第 1 节 `R1`–`R2`）。
- **实测文本**：`1.1 产品名称：` 右侧值格填入 `PA-4821A`；`中文名称：` 仅为 `羟基丙烯酸分散体`。
- **违规依据**：`legal-invariants-oracle.json` 的 **`INV-S1-01`** 明确规定：中文版 `1.1 产品名称` 右侧值格按企业法定惯例**必须留空**，产品型号须拼接入 `中文名称`（应为 `羟基丙烯酸分散体 PA-4821A`）。

---

## 二、 中度或结构性瑕疵

1. **`[M-01]` 第 11 节条目错位与虚假子节编号 `11.2`/`11.3`**
   - **CN 版（冠志 & 国彩）**：`R72` `致突变性: | 基于现有数据，未满足分类标准。` 从文末 `CMR 评估 -> 轻质芳香烃石脑油` 错位提前至 `亚急性，亚慢性和延迟毒性`（`R71`）与 `致癌性`（`R73`）之间，导致文末 `CMR 评估`（`R105–R107`）下轻质芳香烃石脑油缺少 `致突变性` 条目。
   - **EN 版**：源文第 11 节仅有 `11.1`，但 `EN Guanzhi`（`R66–R67`，PDF 第 9 页）虚增了 `11.2 Carcinogenicity`、`11.3 Reproductive toxicity (fertility):`；`EN Guocai`（PDF 第 9 页）虚增了 `11.2 Mutagenicity:`、`11.3 Carcinogenicity:`。
2. **`[M-02]` 第 2 节编号断层、跨页孤立及标签未加粗（`INV-BOLD-S2-S15`）**
   - `EN Guanzhi` & `EN Guocai` 第 2 节丢失 `2.4` 节号（仅显示 `Precautionary statements:`，与 `2.1`/`2.2`/`2.3`/`2.5` 断号）；`2.3 Hazard statements` 下紧跟重复子标签 `Hazard statements:`。
   - 两份 `EN PDF` 第 1 页底部 `2.5 Other hazards:` 值格为空，其值 `No applicable data.` 孤立溢出至第 2 页顶部。
   - 第 2 节 `2.2` 中 `GHS-象形图 必须列在标签上的有害成份`（CN）与 `GHS pictograms - Hazardous components to be listed on the label:`（EN）两标签粘连且未按 `INV-BOLD-S2-S15` 加粗。
3. **`[M-03]` 第 3 节单格多行未拆行，PDF 视觉行错位**
   - 4 份 DOCX/PDF 第 3 节（`3.2 成分`）6 个组分挤在同一表格行（`R4`）的三个单元格中。因第 1 列组分名折行（CN PDF 第 2 页折为 7 行，EN PDF 第 2 页前三项连为 1 行共 4 行），与第 2、3 列的 6 行 CAS/浓度**上下不对齐**。
4. **`[M-04]` `EN` 第 1 节地址缺少 `, China` 后缀**
   - `EN Guanzhi` 地址止于 `...Huangpu District, Guangzhou`，`EN Guocai` 地址止于 `...Yingde City, Guangdong Province`，均缺少 `, China`。
5. **`[M-05]` `PA-4821A_context3.md` 前置报告元数据自相矛盾**
   - 第 8 行与第 44 行将 `Context 3 (EN)` 错标为 `PA-4821A msds_CN 国彩.docx`；第 93 行称 `理化参数项数: 0 项原始指标`（实际第 9 节有 19 项参数）。

---

## 三、 轻微语义与格式润色建议（`PASS_WITH_NOTE`）

- `EN Guanzhi` 全篇节标题缺数字点后空格（如 `2.Hazards Identification`、`1.1Product name:`），`EN Guocai` 正常。
- 多处多句合并段落句号后缺空格（如第 5.3、5.4、6.1、7.1、13、14.4 节：`...during combustion.In case of...`、`+40° C` 断行多余空格）；第 13 节 `(e. g., ...)` 建议改为 `(e.g., ...)`。
- 第 9 节 `9.5 Approx. 100 °C` 与 `9.6 65°C` 空格不统一；`EN Guanzhi` 第 8 节 `Butyl rubber – IIR:` 使用 `–` 连接符（`EN Guocai` 为 `(IIR)`）；第 11 节 `mg/l` 建议统一为 `mg/L`。
- 第 13 节标题在输出 DOCX/PDF 中为 `13.Handling precautions`（直译源文 `13. 处理注意事项`），建议统一规范译为 `13. Disposal considerations`。

---

## 四、 已核验通过项（PASS）

- **pH 值**：源文、`Context 1`、`Context 2`、4 份 DOCX 与 4 份 PDF 第 9.3 节均为 `6-8 （按1:10的比例用水稀释）` / `6-8 (diluted with water at a ratio of 1:10)`，100% 一致。
- **第 2 节 GHS 分类与 H/P 码**：`Chronic aquatic hazard, Category 3 (H412)`、`H412`、`P273`、`P501` 全量守恒，无外生象形图/信号词虚增（符合 `INV-S2-01`、`INV-ZERO-EXOGENOUS`）。
- **第 3 节 CAS 与浓度**：全部 6 组组分（含 `商业机密` 及 `7732-18-5`、`64742-95-6`、`5131-66-8`、`108-01-0`、`102-71-6`）与浓度在全量 8 份交付物中 100% 守恒。
- **第 9/12/14/15/16 节**：19 项理化参数、生态毒性、运输及温控（`+5℃ ~ +40℃`）、现行有效法规（含国令 591 号及 GB 30000.2-29，符合 `INV-S15-01`）、修订日期（`2026-12-07`）均 100% 守恒；全篇无极性反转，EN CJK 残留为 `0`，冠志与国彩主体信息严格隔离无串号。
