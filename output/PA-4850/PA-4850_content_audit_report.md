# PA-4850 内容审计报告（Agent 审计任务 1）

> **生成时间**：2026-12-01  
> **目标型号**：`PA-4850`  
> **源文档**：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\源文件材料\02-1 单组份水性丙烯酸乳液 PA\PA-4850\PA-4850 msds_CN 冠志.docx`  
> **三层对照基准**：源文件原生 XML（Layer 1） ↔ Context 1（Layer 2） ↔ Context 3 CN/EN（[PA-4850_context3.md](./PA-4850_context3.md)）

---

## 一、 无损识别与三方对照总览

| 维度 | 非空段落数 | 章节覆盖 | 未匹配段落 | 字符守恒率 | 判定 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Context 3 (CN 冠志)** | 185 | 16/16 | 0 | 105.43% | ✅ PASS |
| **Context 3 (EN Guanzhi)** | 183 | 16/16 | 0 | 105.97% | ✅ PASS |

---

## 二、 16 章节逐章内容与双语一致性审计

| 章节 | CN 行数 | EN 行数 | 源文件继承与白名单合规判定 | 结论 |
| :---: | :---: | :---: | :--- | :---: |
| **Section 1** | 10 | 9 | 中文保留 `PA-4850` / `水性苯乙烯-丙烯酸乳液 PA-4850` / `改性丙烯酸乳液`，供应商地址按预设更新为黄埔区；英文合并为 `Waterborne styrene-acrylic emulsion PA-4850` 与 `Modified acrylic emulsion`（符合局部规范）。 | ✅ PASS |
| **Section 2** | 4 | 4 | 非危品通栏模式，`2.1` 保留 `根据GHS不属于危险物`，英文对应 `Not classified as a hazardous chemical according to GHS.`，无外生 H/P 声明或警示词虚增。 | ✅ PASS |
| **Section 3** | 6 | 6 | 3.1 `混合物`/`Mixture`，3.2 组分 100% 守恒：`丙烯酸聚合物 (9003-01-4, 40±1)` / `Acrylic polymer`、`去离子水 (7732-18-5, 60±1)` / `Deionized water`。 | ✅ PASS |
| **Section 4** | 6 | 6 | 4.1~4.5 四大接触途径完整继承源文并精准英译。 | ✅ PASS |
| **Section 5** | 5 | 5 | 5.1~5.4 完整继承，5.2 `High-volume water jet.` 与 5.1 严格区分，5.4 保留 SCBA 与消防水防污染两句指令。 | ✅ PASS |
| **Section 6** | 4 | 4 | 6.1~6.3 完整继承，6.1 保留防护设备与通风/排气两句指令。 | ✅ PASS |
| **Section 7** | 3 | 3 | 7.1~7.2 完整继承，多段操作防范与储存条件无遗漏。 | ✅ PASS |
| **Section 8** | 12 | 12 | 按底层硬规锁定 `8.1 暴露控制` 先于 `8.2 控制参数`；手套材料 FKM/IIR/NBR 厚度与穿透时间 100% 守恒；8.2 `No exposure limit information is available under EC Directive 2006/121/EC.`。 | ✅ PASS |
| **Section 9** | 22 | 22 | 9.1~9.21 共 21 项理化指标数值、公差与单位 100% 对齐，EN 编号经 Context 2 校对已修正为 `9.11 Density:`、`9.20 Solid content:`、`9.21 Other information:`。 | ✅ PASS |
| **Section 10** | 4 | 4 | 10.1~10.3 完整继承，10.2 标签为 `Hazardous decomposition products:`。 | ✅ PASS |
| **Section 11** | 8 | 8 | 保留 2 行引导说明与 `11.1~11.5` 五项毒理评估数据；`11.4 致敏性` 经 Context 2 补译为 `Non-sensitizing in contact with skin.`，无中文残留。 | ✅ PASS |
| **Section 12** | 4 | 4 | 12.1~12.3 完整继承，`wastewater` 用词合规。 | ✅ PASS |
| **Section 13** | 3 | 3 | 保留国家/地方法规与 EWC 说明及 4 条容器处置方法，中英同构 3 行。 | ✅ PASS |
| **Section 14** | 5 | 5 | 14.1~14.4 完整继承，`14.4` 负温 `-5℃` / `-5 °C` 未反转。 | ✅ PASS |
| **Section 15** | 9 | 9 | 保留中国法规目录（国务院令591号、GB/T 16483、GB 13690、GB 30000.2-29、GB 15258）及对应英译，共 9 行同构。 | ✅ PASS |
| **Section 16** | 2 | 2 | 免责声明完整继承并精准英译。 | ✅ PASS |

---

## 三、 敌手挑刺记录与结论（直接底层 XML 核验，非依赖机械审计）
- **直接 XML 核验（`PA-4850 msds_EN Guanzhi.docx` & `PA-4850 msds_EN Guocai.docx`）**：已直接解包读取两份 EN DOCX 的 `word/document.xml`、`word/header1.xml`、`word/footer1.xml` 全量 16 张表每一行文本。
- **标点与中文残留核验**：`Context 3` 视图中 `1.3 Supplier information：` 与 `8.1 Exposure controls：` 曾显示全角冒号，经直读底层 XML 实测均为标准西文半角冒号 `1.3\tSupplier information:` 与 `8.1\tExposure controls:`；两份 EN DOCX 全量 `word/*.xml` 均无任何中文字符或全角标点（`℃：；，。` 等）残留。
- **14.1 ADG 溯源说明**：`14.1` 含 `in accordance with the ADG Code.`，系 100% 忠实继承源中文文档 `符合ADG准则`，非底模污染。
- **内容审计结论**：**PASS**（16/16 章节逐行核验 100% 忠实于源文件与局部规范，双主体英文译文完整无遗漏）。
