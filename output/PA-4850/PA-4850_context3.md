# PA-4850 Context 3 中英文合并识别与内容审计报告（Agent 审计任务 1）

> **生成时间**：2026-12-01T01:24:44.238Z
> **适用阶段**：最终工作流 · Agent 审计任务 1（内容审计）
> **审计原则**：内容来源于源文件、源文件内容继承（兼顾底层硬性规定白名单）
> **源文件 (Context 1)**：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\源文件材料\02-1 单组份水性丙烯酸乳液 PA\PA-4850\PA-4850 msds_CN 冠志.docx`
> **中文产出物 (Context 3 CN)**：`F:\App Location\MSDS-Engine 1.0旧版\output\PA-4850\PA-4850 msds_CN 冠志.docx`
> **英文产出物 (Context 3 EN)**：`F:\App Location\MSDS-Engine 1.0旧版\output\PA-4850\PA-4850 msds_EN Guanzhi.docx`

## 一、识别无损指纹汇总

| 资产维度 | 源文件文件名 | 非空段落数 | 章节覆盖 | 未匹配段落 | 无损判定 |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Context 1 (源文)** | `PA-4850 msds_CN 冠志.docx` | 192 | 16/16 | 1 | WARN |
| **Context 3 (CN)** | `PA-4850 msds_CN 冠志.docx` | 185 | 16/16 | 0 | PASS |
| **Context 3 (EN)** | `PA-4850 msds_EN Guanzhi.docx` | 183 | 16/16 | 0 | PASS |

## 二、Context 1 vs Context 3 (CN & EN) 16 章节三方对照总览表

> **底层硬性规定白名单（合规调整不判 FAIL）**：
> 1. **Section 8 规范子节顺序**：底层强制 `8.1 暴露控制 / Exposure controls` 先于 `8.2 控制参数 / Control parameters`；
> 2. **企业主体预设绑定**：Section 1 企业名称、注册地址（如黄埔区）、电话/传真随主体预设更新；
> 3. **非危险品防虚增去重**：`!isHazardous` 时剔除冗余 `GHS-象形图` / `信号词` / 重复非危声明；
> 4. **结构与符号规范化**：Section 3 / Section 14 合并行拆行，`°C` / `≥` 等符号标准化。

| 章节 | Context 1 (源文行数/字符) | Context 3 CN (行数/字符) | Context 3 EN (行数/字符) | 对照要点与硬规判定提示 |
| :---: | :---: | :---: | :---: | :--- |
| **Section 1** | 10 行 / 176 | 10 行 / 186 | 9 行 / 446 | 核查品名/型号/企业预设地址与联系方式 |
| **Section 2** | 4 行 / 52 | 4 行 / 57 | 4 行 / 218 | 非危品允许去重冗余象形图/信号词，核查 2.1/2.3 保全 |
| **Section 3** | 5 行 / 117 | 6 行 / 127 | 6 行 / 222 | 允许单格多行拆分为独立组分行，组分/CAS/浓度 100% 守恒 |
| **Section 4** | 6 行 / 132 | 6 行 / 132 | 6 行 / 449 | 核查内容继承与双语一致 |
| **Section 5** | 6 行 / 180 | 5 行 / 182 | 5 行 / 580 | 核查内容继承与双语一致 |
| **Section 6** | 4 行 / 123 | 4 行 / 122 | 4 行 / 406 | 核查内容继承与双语一致 |
| **Section 7** | 3 行 / 144 | 3 行 / 145 | 3 行 / 487 | 核查内容继承与双语一致 |
| **Section 8** | 13 行 / 236 | 12 行 / 241 | 12 行 / 661 | ✅ 硬规顺序：8.1 暴露控制 -> 8.2 控制参数 |
| **Section 9** | 22 行 / 322 | 22 行 / 342 | 22 行 / 931 | 核查内容继承与双语一致 |
| **Section 10** | 4 行 / 89 | 4 行 / 92 | 4 行 / 291 | 核查内容继承与双语一致 |
| **Section 11** | 8 行 / 142 | 8 行 / 148 | 8 行 / 378 | 核查毒理端点完整继承、加粗分层与 OECD 导则号 |
| **Section 12** | 4 行 / 103 | 4 行 / 106 | 4 行 / 329 | 核查内容继承与双语一致 |
| **Section 13** | 4 行 / 161 | 3 行 / 159 | 3 行 / 584 | 核查内容继承与双语一致 |
| **Section 14** | 5 行 / 143 | 5 行 / 145 | 5 行 / 521 | 允许合并运输行拆分为 14.1~14.4 独立行 |
| **Section 15** | 9 行 / 166 | 9 行 / 166 | 9 行 / 581 | 核查内容继承与双语一致 |
| **Section 16** | 2 行 / 160 | 2 行 / 160 | 2 行 / 548 | 核查内容继承与双语一致 |

---

## 三、中文产出物 Context 3 全量识别内容

##### PA-4850 Context 3（中文产出物）识别全量视图

> **生成时间**：2026-12-01T01:24:44.206Z
> **输入源文件**：`PA-4850 msds_CN 冠志.docx`
> **提取特征指纹**：型号 `PA-4850` | 品名 `水性苯乙烯-丙烯酸乳液 PA-4850`
> **GHS 危害性判定**：非危险化学品 (未分类 / Non-hazardous)

#### 一、核心元数据清单 (Metadata)

| 属性字段 | 提取事实值 | 判定依据 |
| :--- | :--- | :--- |
| **产品型号 (Model Code)** | `PA-4850` | Section 1 行 1 匹配提取 |
| **产品中文品名 (Product Name)** | `水性苯乙烯-丙烯酸乳液 PA-4850` | Section 1 行 2 匹配提取 |
| **化学品分类 (Chemical Category)** | `水性苯乙烯-丙烯酸乳液 PA-4850` | Section 1 匹配提取 |
| **GHS 危害性分类** | **非危险化学品 (未分类 / Non-hazardous)** | Section 2 明示非危险品，无象形图/信号词 |
| **CAS 组分数量** | 2 个组分 | Section 3 表格提取 |
| **理化参数项数** | 22 项原始指标 | Section 9 提取 |

#### 二、Section 3 组分明细事实表 (Composition Facts)

| 组分名称 | CAS 登记号 | 质量百分比 (wt%) | 结构列数 |
| :--- | :--- | :--- | :---: |
| 丙烯酸聚合物 | 9003-01-4 | 40±1% | 3 |
| 去离子水 | 7732-18-5 | 60±1% | 3 |

#### 三、Section 9 理化特性提取清单 (Physical Properties)

| 序号 | 属性指标 (Label) | 原始数值 (Value) |
| :---: | :--- | :--- |
| 1 | 未命名 | 9. 物理和化学特性 |
| 2 | 9.1 外观 | 乳白色液体 |
| 3 | 9.2 嗅觉阀值 | 无数据 |
| 4 | 9.3 pH值（1%水溶液） | 7-9 |
| 5 | 9.4 离子性 | 阴离子 |
| 6 | 9.5 初沸点 | 约100℃ |
| 7 | 9.6 闪点 | 不适用 |
| 8 | 9.7 蒸发速率 | 无数据 |
| 9 | 9.8 可燃性（固态、气态） | 不适用 |
| 10 | 9.9 燃烧值 | 不适用 |
| 11 | 9.10 相对蒸气密度 | 无数据 |
| 12 | 9.11 密度 | 1.0-1.1 g/cm3 |
| 13 | 9.12 水溶性 | 完全混溶 |
| 14 | 9.13 表面张力 | 无数据 |
| 15 | 9.14 辛醇/水分配系数的对数值 | 无数据 |
| 16 | 9.15 自燃温度 | 不适用 |
| 17 | 9.16 引燃温度 | 无数据 |
| 18 | 9.17 动力粘度 | ＜500 mPa.s |
| 19 | 9.18 最低成膜温度MFFT/℃ | 43 |
| 20 | 9.19 玻璃化温度Tg/℃ | 45 |
| 21 | 9.20 固体含量 | 40±1% |
| 22 | 9.21 其他信息 | 上述数据非产品指标，产品指标请参见产品技术信息表。 |

#### 四、16 章节全量原始网格与段落结构 (16 Sections Raw Grid & Text)

##### 第 1 部分：1.物料及供应商标识

- **行数统计**: 共 10 行
- **结构形态**: 2列标准行: 9 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 1.物料及供应商标识 | — |
| 1 | `序号标签` | 1.1	产品名称： | PA-4850 |
| 2 | `子标签` | 中文名称： | 水性苯乙烯-丙烯酸乳液 PA-4850 |
| 3 | `子标签` | 化学品分类： | 改性丙烯酸乳液 |
| 4 | `序号标签` | 1.2	产品使用建议和使用限制： | 粘合剂、涂料 |
| 5 | `序号标签` | 1.3 供应商信息： | — |
| 6 | `子标签` | 供应商名称： | 广州冠志新材料科技有限公司 |
| 7 | `子标签` | 供应商地址： | 广州市黄埔区科学城掬泉路3号广州国际企业孵化器A区1106室 |
| 8 | `子标签` | 电话： | 86-20-82567990 |
| 9 | `子标签` | 传真： | 86-20-32214789 |

##### 第 2 部分：2.危险性概述

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 0 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 2.危险性概述 | — |
| 1 | `说明行` | — | 2.1 物质或混合物的分类 |
| 2 | `子标签` | GHS分类： | 根据GHS不属于危险物 |
| 3 | `子标签` | GHS象形图： | 根据GHS不属于危险物 |

##### 第 3 部分：3.成分/组成资料

- **行数统计**: 共 6 行
- **结构形态**: 2列标准行: 1 | 通栏行: 1 | 多列网格: 4 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 3.成分/组成资料 | — |
| 1 | `序号标签` | 3.1	产品类型： | 混合物 |
| 2 | `组分数据` | 3.2	成分 | CAS: — \| 浓度: — |
| 3 | `表头` | 化学品名称 \| CAS编号 \| 含量%（w/w） | — |
| 4 | `组分数据` | 丙烯酸聚合物 | CAS: 9003-01-4 \| 浓度: 40±1 |
| 5 | `组分数据` | 去离子水 | CAS: 7732-18-5 \| 浓度: 60±1 |

##### 第 4 部分：4.急救措施

- **行数统计**: 共 6 行
- **结构形态**: 2列标准行: 5 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 4.急救措施 | — |
| 1 | `序号标签` | 4.1	一般措施： | 立即脱掉所有被污染的衣物。 |
| 2 | `序号标签` | 4.2	误服： | 禁止催吐，须就医。 |
| 3 | `序号标签` | 4.3	接触眼睛： | 撑开眼睑，用温水长时间冲洗（至少10分钟），就诊眼科医生。 |
| 4 | `序号标签` | 4.4	接触皮肤： | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医 |
| 5 | `序号标签` | 4.5	吸入： | 若刺激呼吸道，就医。 |

##### 第 5 部分：5.消防措施

- **行数统计**: 共 5 行
- **结构形态**: 2列标准行: 4 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 5.消防措施 | — |
| 1 | `序号标签` | 5.1	合适的灭火剂： | 二氧化碳（CO2），泡沫，灭火粉末，大火时应用喷洒水。 |
| 2 | `序号标签` | 5.2	不合适的灭火剂： | 高流量的水喷射。 |
| 3 | `序号标签` | 5.3	物质或混合物的特殊危害： | 燃烧时释放一氧化碳、二氧化碳、氮氧化物和少量的氰化氢。<br>在着火或爆炸情况下，不要吸进烟尘。 |
| 4 | `序号标签` | 5.4	消防预防措施和保护设备： | 消防人员必须佩戴自供气式呼吸器。<br>禁止污染的灭火用水流入土壤，地下水或地表水中。 |

##### 第 6 部分：6.意外泄漏措施

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 3 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 6.意外泄漏措施 | — |
| 1 | `序号标签` | 6.1	个人预防措施、应急程序： | 戴防护设备。<br>确保充分的通风/排气。令未授权人员离开。 |
| 2 | `序号标签` | 6.2	环境保护措施： | 禁止排入下水道，废水或土壤中。 |
| 3 | `序号标签` | 6.3	污染物收集和清除的方法： | 用化学品吸收材料或必要时用干沙收集，并储存与密闭容器中。 |

##### 第 7 部分：7.操作和储存

- **行数统计**: 共 3 行
- **结构形态**: 2列标准行: 2 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 7.操作和储存 | — |
| 1 | `序号标签` | 7.1	安全操作防范： | 操作时遵守化学品的常见预防措施。避免与皮肤和眼睛接触。<br>远离食物、饮料和烟草。休息以前和工作结束时洗手。将工作服单独存放。<br>更换被污染或浸湿的衣物。 |
| 2 | `序号标签` | 7.2	安全储存条件： | 容器保持紧闭，存储在干燥通风处。为保持产品质量，必须遵守我们产品信息表的储存条件。 |

##### 第 8 部分：8.接触控制/个人防护

- **行数统计**: 共 12 行
- **结构形态**: 2列标准行: 9 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 2

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 8.接触控制/个人防护 | — |
| 1 | `序号标签` | 8.1 暴露控制： | — |
| 2 | `子标签` | 呼吸系统防护： | 喷涂过程中要求有呼吸防护设备。 |
| 3 | `父级标签` | 手部防护： | — |
| 4 | `子标签` | 防护手套的合适材料： | EN 374-3 |
| 5 | `子标签` | 氟化橡胶 –FKM: | 厚度≥0.4 mm；穿透时间≥480 min |
| 6 | `子标签` | 丁基橡胶 –IIR： | 厚度≥0.5 mm；穿透时间≥480 min |
| 7 | `子标签` | 丁腈橡胶 – NBR： | 厚度≥0.35 mm；穿透时间≥480 min |
| 8 | `父级标签` | 建议： | 污染的手套应废弃。 |
| 9 | `子标签` | 眼睛防护： | 戴眼罩/面罩。 |
| 10 | `子标签` | 身体防护： | 穿着适当的防护服。 |
| 11 | `序号标签` | 8.2	控制参数： | 根据EC指令2006/121/EG,无可用的接触限值信息 |

##### 第 9 部分：9.物理和化学特性

- **行数统计**: 共 22 行
- **结构形态**: 2列标准行: 21 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 9.物理和化学特性 | — |
| 1 | `序号标签` | 9.1	外观： | 乳白色液体 |
| 2 | `序号标签` | 9.2	嗅觉阀值： | 无数据 |
| 3 | `序号标签` | 9.3	pH值（1%水溶液）： | 7-9 |
| 4 | `序号标签` | 9.4	离子性： | 阴离子 |
| 5 | `序号标签` | 9.5	初沸点： | 约100℃ |
| 6 | `序号标签` | 9.6	闪点： | 不适用 |
| 7 | `序号标签` | 9.7	蒸发速率： | 无数据 |
| 8 | `序号标签` | 9.8	可燃性（固态、气态）： | 不适用 |
| 9 | `序号标签` | 9.9	燃烧值： | 不适用 |
| 10 | `序号标签` | 9.10	相对蒸气密度： | 无数据 |
| 11 | `序号标签` | 9.11	密度： | 1.0-1.1 g/cm3 |
| 12 | `序号标签` | 9.12	水溶性： | 完全混溶 |
| 13 | `序号标签` | 9.13	表面张力： | 无数据 |
| 14 | `序号标签` | 9.14	辛醇/水分配系数的对数值： | 无数据 |
| 15 | `序号标签` | 9.15	自燃温度： | 不适用 |
| 16 | `序号标签` | 9.16	引燃温度： | 无数据 |
| 17 | `序号标签` | 9.17	动力粘度： | ＜500 mPa.s |
| 18 | `序号标签` | 9.18	最低成膜温度MFFT/℃： | 43 |
| 19 | `序号标签` | 9.19	玻璃化温度Tg/℃： | 45 |
| 20 | `序号标签` | 9.20	固体含量： | 40±1% |
| 21 | `序号标签` | 9.21	其他信息 | 上述数据非产品指标，产品指标请参见产品技术信息表。 |

##### 第 10 部分：10.稳定性和反应性

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 3 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 10.稳定性和反应性 | — |
| 1 | `序号标签` | 10.1	化学稳定性： | 根据规范使用，不会发生分解。 |
| 2 | `序号标签` | 10.2	危险分解产物： | 在热分解过程中生成易燃有害气体。 |
| 3 | `序号标签` | 10.3	可能的危害反应： | 正确储存或操作时，无危害反应。 |

##### 第 11 部分：11.毒性资料

- **行数统计**: 共 8 行
- **结构形态**: 2列标准行: 5 | 通栏行: 2 | 多列网格: 0 | 提示说明行: 1

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 11.毒性资料 | — |
| 1 | `说明行` | — | 该产品无可用的毒理学研究。 |
| 2 | `说明行` | — | 类似产品的风险评估数据： |
| 3 | `序号标签` | 11.1	急性毒性： | 经口：半数致死剂量（LD50）大鼠：＞2，000 mg/kg |
| 4 | `序号标签` | 11.2	主要皮肤刺激性： | 无刺激 |
| 5 | `序号标签` | 11.3	主要粘膜刺激性： | 轻微刺激 |
| 6 | `序号标签` | 11.4	致敏性： | 皮肤接触不致敏 |
| 7 | `序号标签` | 11.5	致突变性： | 在AMES试验中无致突变性。 |

##### 第 12 部分：12.生态信息

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 3 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 12.生态信息 | — |
| 1 | `序号标签` | 12.1	生态毒性： | 该产品无可用的生态毒理学研究。禁止排入下水道，废水或土壤中。 |
| 2 | `序号标签` | 12.2	持久性和降解性： | 该产品不易生物降解。 |
| 3 | `序号标签` | 12.3	其他： | 根据生态毒理学资料，该产品被划分为对鱼类和水蚤无害类。 |

##### 第 13 部分：13.处理注意事项

- **行数统计**: 共 3 行
- **结构形态**: 2列标准行: 1 | 通栏行: 2 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 13.处理注意事项 | — |
| 1 | `说明行` | — | 必需遵守适用的国标、国家或当地法规进行废弃。<br>在欧盟领域内废弃，应根据欧洲废弃物分类（EWC）的适当法规。 |
| 2 | `子标签` | 处理方法： | 尽可能将容器倒空（例如经倾倒，刮擦或排干直至“滴干”）<br>可根据化学工业现存的回收方案送往适当的收集点处理。<br>容器应按照国家法令和环境相关法规进行回收。<br>不能将废弃物通过废水排放。 |

##### 第 14 部分：14.运输信息

- **行数统计**: 共 5 行
- **结构形态**: 2列标准行: 4 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 14.运输信息 | — |
| 1 | `序号标签` | 14.1	公路和铁路运输： | 非危险品陆运输方式，符合ADG准则。 |
| 2 | `序号标签` | 14.2	海上运输： | 非危险品海运方式，符合IMDG准则。 |
| 3 | `序号标签` | 14.3	空运： | 非危险品运输方式，符合IATA准则。 |
| 4 | `序号标签` | 14.4	用户特殊注意事项： | 非危险货物。<br>温度不可高于+50℃，温度不可低于－5℃。<br>远离食物、酸和碱。 |

##### 第 15 部分：15.法规信息

- **行数统计**: 共 9 行
- **结构形态**: 2列标准行: 0 | 通栏行: 7 | 多列网格: 0 | 提示说明行: 2

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 15.法规信息 | — |
| 1 | `说明行` | — | 物质或混合物的相关安全、健康和环保法律法规 |
| 2 | `说明行` | — | 其它的规定： |
| 3 | `说明行` | — | 符合下列法规要求： |
| 4 | `数据值` | — | 危险化学品安全管理条例，国务院令591号 |
| 5 | `数据值` | — | GB/T 16483 化学品安全技术说明书内容和项目顺序 |
| 6 | `数据值` | — | GB 13690 化学品分类和危险性公示通则 |
| 7 | `数据值` | — | GB 30000.2-29 化学品分类和标签规范 |
| 8 | `数据值` | — | GB 15258 化学品安全标签编写规定 |

##### 第 16 部分：16.其他信息

- **行数统计**: 共 2 行
- **结构形态**: 2列标准行: 0 | 通栏行: 2 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 16.其他信息 | — |
| 1 | `说明行` | — | 就我们所掌握的知识信息，截止本安全技术说明书发布之日，它提供的资料是正确的。所提供的信息仅仅作为安全处理，使用，生产，储存，运输，处置和排放的指导书，而不是一份担保或品质说明书。本资料只针对所指定的具体物料，而对这种物料与其它物料混合使用或在其它制程中使用的情况，则未必有效（除非在文本中有特别说明）。 |



##### MCP 统一入口调用与物理无损自检指纹
- **MCP 工具**: `msds_recognize_source` (via `web/scripts/msds_mcp_gateway.mjs`)
- **原始非空段落数**: 185
- **原始字符数 / 提取字符数**: 2340 / 2467 (守恒率: 105.43%)
- **16 章节覆盖**: 16/16 (空缺: 无)
- **未匹配原始段落数**: 0
- **无损判定**: PASS (100% 无损)

---

## 四、英文产出物 Context 3 全量识别内容

##### PA-4850 Context 3（英文产出物）识别全量视图

> **生成时间**：2026-12-01T01:24:44.190Z
> **输入源文件**：`PA-4850 msds_EN Guanzhi.docx`
> **提取特征指纹**：型号 `PA-4850` | 品名 `Waterborne styrene-acrylic emulsion PA-4850`
> **GHS 危害性判定**：危险化学品

#### 一、核心元数据清单 (Metadata)

| 属性字段 | 提取事实值 | 判定依据 |
| :--- | :--- | :--- |
| **产品型号 (Model Code)** | `PA-4850` | Section 1 行 1 匹配提取 |
| **产品中文品名 (Product Name)** | `Waterborne styrene-acrylic emulsion PA-4850` | Section 1 行 2 匹配提取 |
| **化学品分类 (Chemical Category)** | `Waterborne styrene-acrylic emulsion PA-4850` | Section 1 匹配提取 |
| **GHS 危害性分类** | **危险化学品** | Section 2 载明 GHS 危险性分类/警示信息 |
| **CAS 组分数量** | 2 个组分 | Section 3 表格提取 |
| **理化参数项数** | 22 项原始指标 | Section 9 提取 |

#### 二、Section 3 组分明细事实表 (Composition Facts)

| 组分名称 | CAS 登记号 | 质量百分比 (wt%) | 结构列数 |
| :--- | :--- | :--- | :---: |
| Acrylic polymer | 9003-01-4 | 40±1% | 3 |
| Deionized water | 7732-18-5 | 60±1% | 3 |

#### 三、Section 9 理化特性提取清单 (Physical Properties)

| 序号 | 属性指标 (Label) | 原始数值 (Value) |
| :---: | :--- | :--- |
| 1 | 未命名 | 9. Physical and chemical properties |
| 2 | 9.1 Appearance | Milky white liquid |
| 3 | 9.2 Odor threshold | No data available |
| 4 | 9.3 pH (1% aqueous solution) | 7-9 |
| 5 | 9.4 Ionicity | Anionic |
| 6 | 9.5 Initial boiling point | Approx. 100 °C |
| 7 | 9.6 Flash point | Not applicable |
| 8 | 9.7 Evaporation rate | No data available |
| 9 | 9.8 Flammability (solid, gas) | Not applicable |
| 10 | 9.9 Combustion value | Not applicable |
| 11 | 9.10 Relative vapor density | No data available |
| 12 | 9.11 Density | 1.0-1.1 g/cm3 |
| 13 | 9.12 Water solubility | Completely miscible |
| 14 | 9.13 Surface tension | No data available |
| 15 | 9.14 Log Kow (octanol/water partition coefficient) | No data available |
| 16 | 9.15 Auto-ignition temperature | Not applicable |
| 17 | 9.16 Ignition temperature | No data available |
| 18 | 9.17 Dynamic viscosity | <500 mPa·s |
| 19 | 9.18 Minimum film-forming temperature (MFFT)/°C | 43 |
| 20 | 9.19 Glass transition temperature (Tg)/°C | 45 |
| 21 | 9.20 Solid content | 40±1% |
| 22 | 9.21 Other information | The above data are not product specifications. For specifications, please refer to the technical data sheet. |

#### 四、16 章节全量原始网格与段落结构 (16 Sections Raw Grid & Text)

##### 第 1 部分：1.Identification

- **行数统计**: 共 9 行
- **结构形态**: 2列标准行: 8 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 1.Identification | — |
| 1 | `序号标签` | 1.1	Product name: | Waterborne styrene-acrylic emulsion PA-4850 |
| 2 | `子标签` | Chemical category: | Modified acrylic emulsion |
| 3 | `序号标签` | 1.2	Recommended use & restrictions: | Adhesives, coatings |
| 4 | `序号标签` | 1.3 Supplier information： | — |
| 5 | `子标签` | Name of supplier: | Guangzhou Guanzhi New Material Technology Co., Ltd. |
| 6 | `子标签` | Supplier address: | Room 1106, Area A, Guangzhou International Enterprise Incubator, No. 3 Juquan Road, Science City, Huangpu District, Guangzhou |
| 7 | `子标签` | Tel: | 86-20-82567990 |
| 8 | `子标签` | Fax: | 86-20-32214789 |

##### 第 2 部分：2.Hazards Identification

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 0 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 2.Hazards Identification | — |
| 1 | `说明行` | — | 2.1 Classification of the substance or mixture |
| 2 | `子标签` | GHS Classification: | Not classified as a hazardous chemical according to GHS. |
| 3 | `子标签` | GHS Pictograms: | Not classified as a hazardous chemical according to GHS. |

##### 第 3 部分：3.Composition/Information on Ingredients

- **行数统计**: 共 6 行
- **结构形态**: 2列标准行: 1 | 通栏行: 1 | 多列网格: 4 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 3.Composition/Information on Ingredients | — |
| 1 | `序号标签` | 3.1	Product type: | Mixture |
| 2 | `组分数据` | 3.2	Ingredients | CAS: — \| 浓度: — |
| 3 | `表头` | Chemical name \| CAS NO. \| Concentration % (w/w) | — |
| 4 | `组分数据` | Acrylic polymer | CAS: 9003-01-4 \| 浓度: 40±1 |
| 5 | `组分数据` | Deionized water | CAS: 7732-18-5 \| 浓度: 60±1 |

##### 第 4 部分：4.First aid measures

- **行数统计**: 共 6 行
- **结构形态**: 2列标准行: 5 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 4.First aid measures | — |
| 1 | `序号标签` | 4.1	General measures: | Remove all contaminated clothing immediately. |
| 2 | `序号标签` | 4.2	Ingestion: | Do NOT induce vomiting. Seek medical attention. |
| 3 | `序号标签` | 4.3	Eye contact: | Hold eyelids open and flush with plenty of warm water for at least 10 minutes. Consult an ophthalmologist. |
| 4 | `序号标签` | 4.4	Skin contact: | Wash immediately with soap and plenty of water. If skin reaction occurs, seek medical advice. |
| 5 | `序号标签` | 4.5	Inhalation: | If respiratory irritation occurs, seek medical advice. |

##### 第 5 部分：5.Fire fighting measures

- **行数统计**: 共 5 行
- **结构形态**: 2列标准行: 4 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 5.Fire fighting measures | — |
| 1 | `序号标签` | 5.1	Suitable extinguishing media: | Carbon dioxide (CO2), foam, extinguishing powder. For large fires, use water spray. |
| 2 | `序号标签` | 5.2	Unsuitable extinguishing media: | High-volume water jet. |
| 3 | `序号标签` | 5.3	Special hazards of mixture: | Releases carbon monoxide, carbon dioxide, nitrogen oxides, and small amounts of hydrogen cyanide during combustion.<br>In case of fire or explosion, do not breathe fumes. |
| 4 | `序号标签` | 5.4	Firefighting precautions & PPE: | Firefighters must wear self-contained breathing apparatus.<br>Prevent contaminated firefighting water from entering soil, groundwater, or surface water. |

##### 第 6 部分：6.Accidental Release Measures

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 3 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 6.Accidental Release Measures | — |
| 1 | `序号标签` | 6.1	Personal precautions & emergency procedures: | Wear protective equipment.<br>Ensure adequate ventilation and/or exhaust ventilation. Keep unauthorized persons away. |
| 2 | `序号标签` | 6.2	Environmental precautions: | Do not discharge into drains, wastewater, or soil. |
| 3 | `序号标签` | 6.3	Containment & clean-up methods: | Collect with chemical absorbent material or dry sand if necessary, and store in a closed container. |

##### 第 7 部分：7.Handling and Storage

- **行数统计**: 共 3 行
- **结构形态**: 2列标准行: 2 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 7.Handling and Storage | — |
| 1 | `序号标签` | 7.1	Safe handling precautions: | Observe usual precautions for handling chemicals. Avoid contact with skin and eyes.<br>Keep away from food, drink, and tobacco. Wash hands before breaks and at the end of work. Store work clothing separately.<br>Change contaminated or soaked clothing. |
| 2 | `序号标签` | 7.2	Safe storage conditions: | Keep container tightly closed and store in a dry, well-ventilated place. To maintain product quality, observe the storage conditions in our technical data sheet. |

##### 第 8 部分：8.Exposure control / personal protection

- **行数统计**: 共 12 行
- **结构形态**: 2列标准行: 9 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 2

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 8.Exposure control / personal protection | — |
| 1 | `序号标签` | 8.1 Exposure controls： | — |
| 2 | `子标签` | Respiratory protection: | Respiratory protection equipment is required during spraying. |
| 3 | `子标签` | Hand protection: | — |
| 4 | `子标签` | Suitable material for protective gloves: | EN 374-3 |
| 5 | `子标签` | Fluororubber – FKM: | Thickness ≥ 0.4 mm; breakthrough time ≥ 480 min. |
| 6 | `子标签` | Butyl rubber – IIR: | Thickness ≥ 0.5 mm; breakthrough time ≥ 480 min. |
| 7 | `子标签` | Nitrile rubber – NBR: | Thickness ≥ 0.35 mm; breakthrough time ≥ 480 min. |
| 8 | `子标签` | Recommendation: | Discard contaminated gloves. |
| 9 | `子标签` | Eye protection: | Wear protective goggles/face shield. |
| 10 | `子标签` | Body protection: | Wear appropriate protective clothing. |
| 11 | `序号标签` | 8.2	Control parameters: | No exposure limit information is available under EC Directive 2006/121/EC. |

##### 第 9 部分：9.Physical and chemical properties

- **行数统计**: 共 22 行
- **结构形态**: 2列标准行: 21 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 9.Physical and chemical properties | — |
| 1 | `序号标签` | 9.1	Appearance: | Milky white liquid |
| 2 | `序号标签` | 9.2	Odor threshold: | No data available |
| 3 | `序号标签` | 9.3	pH (1% aqueous solution): | 7-9 |
| 4 | `序号标签` | 9.4	Ionicity: | Anionic |
| 5 | `序号标签` | 9.5	Initial boiling point: | Approx. 100 °C |
| 6 | `序号标签` | 9.6	Flash point: | Not applicable |
| 7 | `序号标签` | 9.7	Evaporation rate: | No data available |
| 8 | `序号标签` | 9.8	Flammability (solid, gas): | Not applicable |
| 9 | `序号标签` | 9.9	Combustion value: | Not applicable |
| 10 | `序号标签` | 9.10	Relative vapor density: | No data available |
| 11 | `序号标签` | 9.11	Density: | 1.0-1.1 g/cm3 |
| 12 | `序号标签` | 9.12	Water solubility: | Completely miscible |
| 13 | `序号标签` | 9.13	Surface tension: | No data available |
| 14 | `序号标签` | 9.14	Log Kow (octanol/water partition coefficient): | No data available |
| 15 | `序号标签` | 9.15	Auto-ignition temperature: | Not applicable |
| 16 | `序号标签` | 9.16	Ignition temperature: | No data available |
| 17 | `序号标签` | 9.17	Dynamic viscosity: | <500 mPa·s |
| 18 | `序号标签` | 9.18	Minimum film-forming temperature (MFFT)/°C: | 43 |
| 19 | `序号标签` | 9.19	Glass transition temperature (Tg)/°C: | 45 |
| 20 | `序号标签` | 9.20	Solid content: | 40±1% |
| 21 | `序号标签` | 9.21	Other information: | The above data are not product specifications. For specifications, please refer to the technical data sheet. |

##### 第 10 部分：10.Stability and reactivity

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 3 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 10.Stability and reactivity | — |
| 1 | `序号标签` | 10.1	Chemical stability: | No decomposition if used according to specifications. |
| 2 | `序号标签` | 10.2	Hazardous decomposition products: | Flammable and harmful gases are formed during thermal decomposition. |
| 3 | `序号标签` | 10.3	Hazardous reactions: | No hazardous reactions when stored or handled properly. |

##### 第 11 部分：11.Toxicological Information

- **行数统计**: 共 8 行
- **结构形态**: 2列标准行: 5 | 通栏行: 2 | 多列网格: 0 | 提示说明行: 1

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 11.Toxicological Information | — |
| 1 | `说明行` | — | No toxicological studies are available on the product. |
| 2 | `说明行` | — | Risk assessment data from similar products: |
| 3 | `序号标签` | 11.1	Acute toxicity: | Oral: LD50 (Rat): > 2,000 mg/kg |
| 4 | `序号标签` | 11.2	Primary skin irritation: | Non-irritating |
| 5 | `序号标签` | 11.3	Primary mucosal irritation: | Slightly irritating |
| 6 | `序号标签` | 11.4	Sensitization: | Non-sensitizing in contact with skin. |
| 7 | `序号标签` | 11.5	Mutagenicity: | Non-mutagenic in the Ames test. |

##### 第 12 部分：12.Ecological information

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 3 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 12.Ecological information | — |
| 1 | `序号标签` | 12.1	Ecotoxicity: | No ecotoxicological studies are available on this product. Do not discharge into drains, wastewater, or soil. |
| 2 | `序号标签` | 12.2	Persistence & degradability: | This product is not readily biodegradable. |
| 3 | `序号标签` | 12.3	Other: | Based on ecotoxicological data, this product is classified as harmless to fish and Daphnia. |

##### 第 13 部分：13.Disposal Considerations

- **行数统计**: 共 3 行
- **结构形态**: 2列标准行: 1 | 通栏行: 2 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 13.Disposal Considerations | — |
| 1 | `说明行` | — | Dispose of in accordance with applicable national standards and national or local regulations.<br>Within the EU, dispose of in accordance with the European Waste Catalogue (EWC) regulations. |
| 2 | `子标签` | Disposal methods: | Empty containers as completely as possible (e.g., by pouring, scraping, or draining until 'drip-free').<br>May be disposed of at appropriate collection points according to existing chemical industry recycling schemes.<br>Containers should be recycled in accordance with national decrees and environmental regulations.<br>Do not discharge waste into wastewater. |

##### 第 14 部分：14.Transport Information

- **行数统计**: 共 5 行
- **结构形态**: 2列标准行: 4 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 14.Transport Information | — |
| 1 | `序号标签` | 14.1	Road and rail transport: | Not classified as dangerous goods for land transport, in accordance with the ADG Code. |
| 2 | `序号标签` | 14.2	Maritime transport: | Not classified as dangerous goods for sea transport, in accordance with IMDG regulations. |
| 3 | `序号标签` | 14.3	Air transport: | Not classified as dangerous goods for air transport, in accordance with IATA regulations. |
| 4 | `序号标签` | 14.4	User precautions: | Not classified as dangerous goods. Temperature must not exceed +50 °C and must not fall below -5 °C.<br>Keep away from food, acids and bases. |

##### 第 15 部分：15.Regulatory information

- **行数统计**: 共 9 行
- **结构形态**: 2列标准行: 0 | 通栏行: 8 | 多列网格: 0 | 提示说明行: 1

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 15.Regulatory information | — |
| 1 | `说明行` | — | Relevant safety, health and environmental regulations for the substance or mixture. |
| 2 | `说明行` | — | Other provisions: |
| 3 | `说明行` | — | Complies with the following regulatory requirements: |
| 4 | `说明行` | — | Regulations on the Safety Management of Hazardous Chemicals, State Council Decree No. 591. |
| 5 | `数据值` | — | GB/T 16483 Safety data sheet for chemical products - Content and order of sections. |
| 6 | `数据值` | — | GB 13690 General rules for classification and hazard communication of chemicals. |
| 7 | `数据值` | — | GB 30000.2-29 Rules for classification and labelling of chemicals. |
| 8 | `数据值` | — | GB 15258 General rules for preparation of precautionary label for chemicals. |

##### 第 16 部分：16.Other information

- **行数统计**: 共 2 行
- **结构形态**: 2列标准行: 0 | 通栏行: 2 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 16.Other information | — |
| 1 | `说明行` | — | To the best of our knowledge, the information provided herein is accurate as of the date of publication of this SDS. The information is intended solely as a guide for safe handling, use, processing, storage, transportation, disposal, and release, and is not to be considered a warranty or quality specification. This information relates only to the specific material designated and may not be valid for such material used in combination with any other materials or in any other process, unless otherwise specified in the text. |



##### MCP 统一入口调用与物理无损自检指纹
- **MCP 工具**: `msds_recognize_source` (via `web/scripts/msds_mcp_gateway.mjs`)
- **原始非空段落数**: 183
- **原始字符数 / 提取字符数**: 6666 / 7064 (守恒率: 105.97%)
- **16 章节覆盖**: 16/16 (空缺: 无)
- **未匹配原始段落数**: 0
- **无损判定**: PASS (100% 无损)
