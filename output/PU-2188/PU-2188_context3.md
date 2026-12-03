# PU-2188 Context 3 中英文合并识别与内容审计报告（Agent 审计任务 1）

> **生成时间**：2026-12-02T07:32:44.424Z
> **适用阶段**：最终工作流 · Agent 审计任务 1（内容审计）
> **审计原则**：内容来源于源文件、源文件内容继承（兼顾底层硬性规定白名单）
> **源文件 (Context 1)**：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\源文件材料\01-1 单组份水性聚氨酯树脂 PU\PU-2188\PU-2188 msds_CN 冠志.docx`
> **中文产出物 (Context 3 CN)**：`F:\App Location\MSDS-Engine 1.0旧版\output\PU-2188\PU-2188 msds_CN 冠志.docx`
> **英文产出物 (Context 3 EN)**：`F:\App Location\MSDS-Engine 1.0旧版\output\PU-2188\PU-2188 msds_EN Guanzhi.docx`

## 一、识别无损指纹汇总

| 资产维度 | 源文件文件名 | 非空段落数 | 章节覆盖 | 未匹配段落 | 无损判定 |
| :--- | :--- | :---: | :---: | :---: | :---: |
| **Context 1 (源文)** | `PU-2188 msds_CN 冠志.docx` | 240 | 16/16 | 0 | PASS |
| **Context 3 (CN)** | `PU-2188 msds_CN 冠志.docx` | 231 | 16/16 | 0 | PASS |
| **Context 3 (EN)** | `PU-2188 msds_EN Guanzhi.docx` | 230 | 16/16 | 0 | PASS |

## 二、Context 1 vs Context 3 (CN & EN) 16 章节三方对照总览表

> **底层硬性规定白名单（合规调整不判 FAIL）**：
> 1. **Section 8 规范子节顺序**：底层强制 `8.1 暴露控制 / Exposure controls` 先于 `8.2 控制参数 / Control parameters`；
> 2. **企业主体预设绑定**：Section 1 企业名称、注册地址（如黄埔区）、电话/传真随主体预设更新；
> 3. **非危险品防虚增去重**：`!isHazardous` 时剔除冗余 `GHS-象形图` / `信号词` / 重复非危声明；
> 4. **结构与符号规范化**：Section 3 / Section 14 合并行拆行，`°C` / `≥` 等符号标准化。

| 章节 | Context 1 (源文行数/字符) | Context 3 CN (行数/字符) | Context 3 EN (行数/字符) | 对照要点与硬规判定提示 |
| :---: | :---: | :---: | :---: | :--- |
| **Section 1** | 10 行 / 227 | 10 行 / 228 | 9 行 / 599 | 核查品名/型号/企业预设地址与联系方式 |
| **Section 2** | 18 行 / 355 | 18 行 / 359 | 18 行 / 912 | 非危品允许去重冗余象形图/信号词，核查 2.1/2.3 保全 |
| **Section 3** | 7 行 / 176 | 7 行 / 178 | 7 行 / 297 | 允许单格多行拆分为独立组分行，组分/CAS/浓度 100% 守恒 |
| **Section 4** | 6 行 / 189 | 6 行 / 189 | 6 行 / 664 | 核查内容继承与双语一致 |
| **Section 5** | 5 行 / 180 | 5 行 / 178 | 5 行 / 564 | 核查内容继承与双语一致 |
| **Section 6** | 4 行 / 123 | 4 行 / 122 | 4 行 / 406 | 核查内容继承与双语一致 |
| **Section 7** | 3 行 / 141 | 3 行 / 143 | 3 行 / 485 | 核查内容继承与双语一致 |
| **Section 8** | 11 行 / 208 | 11 行 / 213 | 11 行 / 597 | ⚠️ 核查 8.1 暴露控制 -> 8.2 控制参数硬规顺序 |
| **Section 9** | 24 行 / 381 | 24 行 / 385 | 24 行 / 1044 | 核查内容继承与双语一致 |
| **Section 10** | 4 行 / 90 | 4 行 / 93 | 4 行 / 290 | 核查内容继承与双语一致 |
| **Section 11** | 13 行 / 514 | 13 行 / 527 | 13 行 / 1353 | 核查毒理端点完整继承、加粗分层与 OECD 导则号 |
| **Section 12** | 7 行 / 221 | 6 行 / 228 | 6 行 / 398 | 核查内容继承与双语一致 |
| **Section 13** | 3 行 / 162 | 3 行 / 159 | 3 行 / 584 | 核查内容继承与双语一致 |
| **Section 14** | 5 行 / 119 | 5 行 / 119 | 5 行 / 404 | 允许合并运输行拆分为 14.1~14.4 独立行 |
| **Section 15** | 9 行 / 166 | 9 行 / 166 | 9 行 / 581 | 核查内容继承与双语一致 |
| **Section 16** | 2 行 / 160 | 2 行 / 160 | 2 行 / 548 | 核查内容继承与双语一致 |

---

## 三、中文产出物 Context 3 全量识别内容

##### PU-2188 Context 3（中文产出物）识别全量视图

> **生成时间**：2026-12-02T07:32:44.389Z
> **输入源文件**：`PU-2188 msds_CN 冠志.docx`
> **提取特征指纹**：型号 `PU-2188` | 品名 `水性聚氨酯分散体PU-2188`
> **GHS 危害性判定**：危险化学品

#### 一、核心元数据清单 (Metadata)

| 属性字段 | 提取事实值 | 判定依据 |
| :--- | :--- | :--- |
| **产品型号 (Model Code)** | `PU-2188` | Section 1 行 1 匹配提取 |
| **产品中文品名 (Product Name)** | `水性聚氨酯分散体PU-2188` | Section 1 行 2 匹配提取 |
| **化学品分类 (Chemical Category)** | `水性聚氨酯分散体PU-2188` | Section 1 匹配提取 |
| **GHS 危害性分类** | **危险化学品** | Section 2 载明 GHS 危险性分类/警示信息 |
| **CAS 组分数量** | 3 个组分 | Section 3 表格提取 |
| **理化参数项数** | 24 项原始指标 | Section 9 提取 |

#### 二、Section 3 组分明细事实表 (Composition Facts)

| 组分名称 | CAS 登记号 | 质量百分比 (wt%) | 结构列数 |
| :--- | :--- | :--- | :---: |
| 聚氨酯分散体 | 9009-54-5 | 28.0~31.0% | 3 |
| 去离子水 | 7732-18-5 | 65.0~68.5% | 3 |
| N-乙基吡咯烷酮（NEP） | 2687-91-4 | 3.5~4.0% | 3 |

#### 三、Section 9 理化特性提取清单 (Physical Properties)

| 序号 | 属性指标 (Label) | 原始数值 (Value) |
| :---: | :--- | :--- |
| 1 | 未命名 | 9. 物理和化学特性 |
| 2 | 9.1 外观 | 半透明至乳白色液体 |
| 3 | 9.2 嗅觉阀值 | 无数据 |
| 4 | 9.3 pH值（1%水溶液） | 7-9 |
| 5 | 9.4 离子性 | 阴离子 |
| 6 | 9.5 初沸点 | 约100℃ |
| 7 | 9.6 闪点 | 不适用 |
| 8 | 9.7 蒸发速率 | 无数据 |
| 9 | 9.8 可燃性（固态、气态） | 不适用 |
| 10 | 9.9 燃烧值 | 不适用 |
| 11 | 9.10 饱和蒸气压 | 约130 hPa在50℃ |
| 12 | 9.11 相对蒸气密度 | 无数据 |
| 13 | 9.12 密度 | 1.0-1.1 g/cm3 |
| 14 | 9.13 水溶性 | 完全混溶 |
| 15 | 9.14 表面张力 | 无数据 |
| 16 | 9.15 辛醇/水分配系数对数值 | 无数据 |
| 17 | 9.16 自燃温度 | 不适用 |
| 18 | 9.17 引燃温度 | 无数据 |
| 19 | 9.18 分解温度 | 无数据 |
| 20 | 9.19 动力粘度 | ＜250 mPa.s |
| 21 | 9.20 爆炸特性 | 无数据 |
| 22 | 9.21 粉尘爆炸级别 | 不适用 |
| 23 | 9.22 固体含量 | 30±2%（150℃，30 min） |
| 24 | 9.23 其他信息 | 上述数据非产品指标，产品指标请参见产品技术信息表。 |

#### 四、16 章节全量原始网格与段落结构 (16 Sections Raw Grid & Text)

##### 第 1 部分：1.物料及供应商标识

- **行数统计**: 共 10 行
- **结构形态**: 2列标准行: 9 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 1.物料及供应商标识 | — |
| 1 | `序号标签` | 1.1 产品名称： | — |
| 2 | `子标签` | 中文名称： | 水性聚氨酯分散体PU-2188 |
| 3 | `子标签` | 化学品分类： | 改性聚氨酯树脂水分散体 |
| 4 | `序号标签` | 1.2	产品使用建议和使用限制： | 应用于皮革涂饰，对部分PVC 革有一定的附着力，也适用于包装薄膜上，如PET（需电晕）、TPU 膜上做涂层。 |
| 5 | `序号标签` | 1.3 供应商信息： | — |
| 6 | `子标签` | 供应商名称： | 广州冠志新材料科技有限公司 |
| 7 | `子标签` | 供应商地址： | 广州市黄埔区科学城掬泉路3号广州国际企业孵化器A区1106室 |
| 8 | `子标签` | 电话： | 86-20-82567990 |
| 9 | `子标签` | 传真： | 86-20-32214789 |

##### 第 2 部分：2.危险性概述

- **行数统计**: 共 18 行
- **结构形态**: 2列标准行: 0 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 2.危险性概述 | — |
| 1 | `子标签` | 2.1 GHS危险性类别： | 严重眼睛损伤/眼睛刺激性，类别1（H318） |
| 2 | `说明行` | — | 生殖毒性物质，类别1B（H360） |
| 3 | `子标签` | 2.2 GHS标签要素： | GHS象形图： |
| 4 | `说明行` | — | [象形图] |
| 5 | `说明行` | — | 信号词：危险 |
| 6 | `子标签` | 危险性说明： | H318造成严重眼损伤。 |
| 7 | `说明行` | — | H360可能对生育能力或胎儿造成伤害。 |
| 8 | `子标签` | 防范说明： | 预防措施： |
| 9 | `说明行` | — | P201 在使用前获取特别指示。 |
| 10 | `说明行` | — | P202 在阅读并了解所有安全预防措施之前，切勿操作与处置。 |
| 11 | `说明行` | — | P280 戴防护手套/穿防护服/戴防护眼罩/戴防护面具。 |
| 12 | `子标签` | 事故响应： | P305+P351+P338 如果进入眼睛：用水小心地冲洗几分钟。如简便易行， |
| 13 | `说明行` | — | 摘除隐形眼镜，继续冲洗。 |
| 14 | `说明行` | — | P308+P313如果接触到或有疑虑：求医/就诊。 |
| 15 | `子标签` | 安全储存： | P405 储存处须加锁。 |
| 16 | `子标签` | 废弃处置： | P501 处置内装物/容器按照当地规章。 |
| 17 | `说明行` | — | 2.3 其他危险：无适用资料。 |

##### 第 3 部分：3.成分/组成资料

- **行数统计**: 共 7 行
- **结构形态**: 2列标准行: 1 | 通栏行: 1 | 多列网格: 5 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 3.成分/组成资料 | — |
| 1 | `序号标签` | 3.1	产品类型： | 混合物 |
| 2 | `组分数据` | 3.2	成分 | CAS: — \| 浓度: — |
| 3 | `表头` | 化学品名称 \| CAS编号 \| 含量%（w/w） | — |
| 4 | `组分数据` | 聚氨酯分散体 | CAS: 9009-54-5 \| 浓度: 28.0~31.0 |
| 5 | `组分数据` | 去离子水 | CAS: 7732-18-5 \| 浓度: 65.0~68.5 |
| 6 | `组分数据` | N-乙基吡咯烷酮（NEP） | CAS: 2687-91-4 \| 浓度: 3.5~4.0 |

##### 第 4 部分：4.急救措施

- **行数统计**: 共 6 行
- **结构形态**: 2列标准行: 5 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 4.急救措施 | — |
| 1 | `序号标签` | 4.1	一般措施： | 立即脱掉所有被污染的衣物。 |
| 2 | `序号标签` | 4.2	误服： | 若意外吞食，不要催吐，立即就医。无意识时，不要经口喂食任何食物。 |
| 3 | `序号标签` | 4.3	接触眼睛： | 立即翻起上下眼睑用大量缓和流动的水清洗眼睛至少20 分钟。且将头倾斜，避免化学品流入另一只未受污染的眼睛，并立即就医。 |
| 4 | `序号标签` | 4.4	接触皮肤： | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医。 |
| 5 | `序号标签` | 4.5	吸入： | 一旦吸入，如有不适，就医。 |

##### 第 5 部分：5.消防措施

- **行数统计**: 共 5 行
- **结构形态**: 2列标准行: 4 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 5.消防措施 | — |
| 1 | `序号标签` | 5.1	合适的灭火剂： | 二氧化碳（CO2），耐醇泡沫，化学干粉。大火时应用水喷洒。 |
| 2 | `序号标签` | 5.2	不合适的灭火剂： | 高流量的水喷射。 |
| 3 | `序号标签` | 5.3	物质或混合物的特殊危害： | 燃烧时释放一氧化碳、二氧化碳、氮氧化物等。<br>在着火或爆炸情况下，不要吸进烟尘。 |
| 4 | `序号标签` | 5.4	消防预防措施和保护设备： | 消防人员必须佩戴自供气式呼吸器。<br>禁止污染的灭火用水流入土壤，地下水或地表水中。 |

##### 第 6 部分：6.意外泄漏措施

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 3 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 6.意外泄漏措施 | — |
| 1 | `序号标签` | 6.1	个人预防措施、应急程序： | 戴防护设备。确保充分的通风/排气。<br>令未授权人员离开。 |
| 2 | `序号标签` | 6.2	环境保护措施： | 禁止排入下水道，废水或土壤中。 |
| 3 | `序号标签` | 6.3	污染物收集和清除的方法： | 用化学品吸收材料或必要时用干沙收集，并储存与密闭容器中。 |

##### 第 7 部分：7.操作和储存

- **行数统计**: 共 3 行
- **结构形态**: 2列标准行: 2 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 7.操作和储存 | — |
| 1 | `序号标签` | 7.1	安全操作防范： | 在具有适当排气通风的场所使用。避免与皮肤和眼睛接触。不要呼吸蒸气或喷雾。远离食物，饮料和烟草，休息前及工作结束及时洗手。更换被污染或浸湿的衣物。 |
| 2 | `序号标签` | 7.2	安全储存条件： | 容器保持紧闭，存储在凉爽通风处。为保证产品质量，必须遵守我们产品信息表的储存条件。 |

##### 第 8 部分：8.接触控制/个人防护

- **行数统计**: 共 11 行
- **结构形态**: 2列标准行: 9 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 1

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 8.接触控制/个人防护 | — |
| 1 | `序号标签` | 8.1 暴露控制： | — |
| 2 | `子标签` | 呼吸系统防护： | 喷涂过程中要求有呼吸防护设备。 |
| 3 | `父级标签` | 手部防护： | 建议戴上防护手套。 |
| 4 | `子标签` | 防护手套的合适材料： | EN 374-3 |
| 5 | `子标签` | 氟化橡胶 –FKM: | 厚度≥0.4 mm；穿透时间≥480 min |
| 6 | `子标签` | 丁基橡胶 –IIR： | 厚度≥0.5 mm；穿透时间≥480 min |
| 7 | `子标签` | 丁腈橡胶 – NBR： | 厚度≥0.35 mm；穿透时间≥480 min |
| 8 | `父级标签` | 建议： | 污染的手套应废弃。 |
| 9 | `子标签` | 眼睛防护： | 戴护目镜/面罩。 |
| 10 | `子标签` | 身体防护： | 穿着适当的防护服。 |

##### 第 9 部分：9.物理和化学特性

- **行数统计**: 共 24 行
- **结构形态**: 2列标准行: 23 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 9.物理和化学特性 | — |
| 1 | `序号标签` | 9.1	外观： | 半透明至乳白色液体 |
| 2 | `序号标签` | 9.2	嗅觉阀值： | 无数据 |
| 3 | `序号标签` | 9.3	pH值（1%水溶液）： | 7-9 |
| 4 | `序号标签` | 9.4	离子性： | 阴离子 |
| 5 | `序号标签` | 9.5	初沸点： | 约100℃ |
| 6 | `序号标签` | 9.6	闪点： | 不适用 |
| 7 | `序号标签` | 9.7	蒸发速率： | 无数据 |
| 8 | `序号标签` | 9.8	可燃性（固态、气态）： | 不适用 |
| 9 | `序号标签` | 9.9	燃烧值： | 不适用 |
| 10 | `序号标签` | 9.10	饱和蒸气压： | 约130 hPa在50℃ |
| 11 | `序号标签` | 9.11	相对蒸气密度： | 无数据 |
| 12 | `序号标签` | 9.12	密度： | 1.0-1.1 g/cm3 |
| 13 | `序号标签` | 9.13	水溶性： | 完全混溶 |
| 14 | `序号标签` | 9.14	表面张力： | 无数据 |
| 15 | `序号标签` | 9.15	辛醇/水分配系数对数值： | 无数据 |
| 16 | `序号标签` | 9.16	自燃温度： | 不适用 |
| 17 | `序号标签` | 9.17	引燃温度： | 无数据 |
| 18 | `序号标签` | 9.18	分解温度： | 无数据 |
| 19 | `序号标签` | 9.19	动力粘度： | ＜250 mPa.s |
| 20 | `序号标签` | 9.20	爆炸特性： | 无数据 |
| 21 | `序号标签` | 9.21	粉尘爆炸级别： | 不适用 |
| 22 | `序号标签` | 9.22	固体含量： | 30±2%（150℃，30 min） |
| 23 | `序号标签` | 9.23	其他信息 | 上述数据非产品指标，产品指标请参见产品技术信息表。 |

##### 第 10 部分：10.稳定性和反应性

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 3 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 10.稳定性和反应性 | — |
| 1 | `序号标签` | 10.1	化学稳定性： | 根据规范使用，不会发生分解。 |
| 2 | `序号标签` | 10.2	危险分解产物： | 涂料在干燥/固化时，释放出中和剂。 |
| 3 | `序号标签` | 10.3	可能的危害反应： | 正确储存或操作时，无危害反应。 |

##### 第 11 部分：11.毒性资料

- **行数统计**: 共 13 行
- **结构形态**: 2列标准行: 10 | 通栏行: 2 | 多列网格: 0 | 提示说明行: 1

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 11.毒性资料 | — |
| 1 | `说明行` | — | 该产品无可用的毒理学研究。 |
| 2 | `说明行` | — | 以下是N-乙基吡咯烷酮毒理学数据： |
| 3 | `序号标签` | 11.1	急性毒性： | 经口：半数致死剂量（LD50）/大鼠：3,200 mg/kg<br>吸入：半数致死浓度（LC50）/4h/大鼠：＞5.1 mg/l<br>经皮：半数致死剂量（LD50）/大鼠：＞2,000 mg/kg |
| 4 | `序号标签` | 11.2	主要皮肤刺激性： | 物种：兔子<br>分类：不是刺激皮肤物质<br>结果：未引起实验室动物皮肤刺激 |
| 5 | `序号标签` | 11.3	主要粘膜刺激性： | 物种：兔子<br>分类：刺激眼睛<br>结果：可对眼睛造成严重损伤 |
| 6 | `序号标签` | 11.4	致敏性： | 物种：小鼠<br>分类：不是皮肤过敏物质<br>结果：未引起实验室动物过敏 |
| 7 | `序号标签` | 11.5	致突变性： | 在细菌细胞培养中没有引起基因损害。在哺乳类细胞培养中没有引起基因损害。 |
| 8 | `序号标签` | 11.6	致癌性： | 在动物试验中未见致癌影响。 |
| 9 | `序号标签` | 11.7	生殖毒性： | 根据动物试验，有一些对生长发育有影响的证据。动物试验表明仅在非常高剂量的情况下，此物质才有降低生育能力的风险。 |
| 10 | `序号标签` | 11.8	特异性靶器官系统毒性（一次接触/反复接触）： | 无数据资料。 |
| 11 | `序号标签` | 11.9	吸入危险： | 无数据资料。 |
| 12 | `序号标签` | 11.10	附加信息： | 吸入可能有害，可能引起呼吸道刺激。<br>吞咽可能有害。<br>通过皮肤吸收可能有害，可能引起皮肤刺激。<br>引起眼睛灼伤。 |

##### 第 12 部分：12.生态信息

- **行数统计**: 共 6 行
- **结构形态**: 2列标准行: 3 | 通栏行: 3 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 12.生态信息 | — |
| 1 | `说明行` | — | 该产品无可用的生态毒理学研究。 |
| 2 | `说明行` | — | 以下是N-乙基吡咯烷酮生态毒理学数据 |
| 3 | `序号标签` | 12.1	生态毒性： | 对鱼类的毒性:<br>半数致死浓度（LC50）/96h/斑马鱼: ＞464-999 mg/l<br>其他: <br>半数致死有效浓度（EC50）/72h/藻类: ＞101 mg/l<br>半数致死有效浓度（EC50）/48h/大型溞: ＞104 mg/l |
| 4 | `序号标签` | 12.2	持久性和降解性： | 生物降解性: 90-100%，28 d，即快速生物降解。 |
| 5 | `序号标签` | 12.3	其他不利的影响： | 无数据资料。 |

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
| 1 | `序号标签` | 14.1	公路和铁路运输： | 非危险品陆运输方式。 |
| 2 | `序号标签` | 14.2	海上运输： | 非危险品海运方式。 |
| 3 | `序号标签` | 14.3	空运： | 非危险品运输方式。 |
| 4 | `序号标签` | 14.4	用户特殊注意事项： | 非危险货物。<br>避免温度高于+35℃，温度不可低于+5℃。<br>远离食物、酸和碱。 |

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
- **原始非空段落数**: 231
- **原始字符数 / 提取字符数**: 3196 / 3328 (守恒率: 104.13%)
- **16 章节覆盖**: 16/16 (空缺: 无)
- **未匹配原始段落数**: 0
- **无损判定**: PASS (100% 无损)

---

## 四、英文产出物 Context 3 全量识别内容

##### PU-2188 Context 3（英文产出物）识别全量视图

> **生成时间**：2026-12-02T07:32:44.385Z
> **输入源文件**：`PU-2188 msds_EN Guanzhi.docx`
> **提取特征指纹**：型号 `PU-2188` | 品名 `Polyurethane dispersion PU-2188`
> **GHS 危害性判定**：危险化学品

#### 一、核心元数据清单 (Metadata)

| 属性字段 | 提取事实值 | 判定依据 |
| :--- | :--- | :--- |
| **产品型号 (Model Code)** | `PU-2188` | Section 1 行 1 匹配提取 |
| **产品中文品名 (Product Name)** | `Polyurethane dispersion PU-2188` | Section 1 行 2 匹配提取 |
| **化学品分类 (Chemical Category)** | `Polyurethane dispersion PU-2188` | Section 1 匹配提取 |
| **GHS 危害性分类** | **危险化学品** | Section 2 载明 GHS 危险性分类/警示信息 |
| **CAS 组分数量** | 3 个组分 | Section 3 表格提取 |
| **理化参数项数** | 24 项原始指标 | Section 9 提取 |

#### 二、Section 3 组分明细事实表 (Composition Facts)

| 组分名称 | CAS 登记号 | 质量百分比 (wt%) | 结构列数 |
| :--- | :--- | :--- | :---: |
| Polyurethane dispersion | 9009-54-5 | 28.0~31.0% | 3 |
| Deionized water | 7732-18-5 | 65.0~68.5% | 3 |
| 1-Ethylpyrrolidin-2-one (NEP) | 2687-91-4 | 3.5~4.0% | 3 |

#### 三、Section 9 理化特性提取清单 (Physical Properties)

| 序号 | 属性指标 (Label) | 原始数值 (Value) |
| :---: | :--- | :--- |
| 1 | 未命名 | 9. Physical and chemical properties |
| 2 | 9.1 Appearance | Translucent to milky white liquid |
| 3 | 9.2 Odor threshold | No data available |
| 4 | 9.3 pH (1% aqueous solution) | 7-9 |
| 5 | 9.4 Ionicity | Anionic |
| 6 | 9.5 Initial boiling point | Approx. 100 °C |
| 7 | 9.6 Flash point | Not applicable |
| 8 | 9.7 Evaporation rate | No data available |
| 9 | 9.8 Flammability (solid, gas) | Not applicable |
| 10 | 9.9 Combustion value | Not applicable |
| 11 | 9.10 Vapor pressure | Approx. 130 hPa at 50 °C |
| 12 | 9.11 Relative vapor density | No data available |
| 13 | 9.12 Density | 1.0-1.1 g/cm3 |
| 14 | 9.13 Water solubility | Completely miscible |
| 15 | 9.14 Surface tension | No data available |
| 16 | 9.15 Log Kow (octanol/water partition coefficient) | No data available |
| 17 | 9.16 Auto-ignition temperature | Not applicable |
| 18 | 9.17 Ignition temperature | No data available |
| 19 | 9.18 Decomposition temperature | No data available |
| 20 | 9.19 Dynamic viscosity | <250 mPa·s |
| 21 | 9.20 Explosive properties | No data available |
| 22 | 9.21 Dust explosion class | Not applicable |
| 23 | 9.22 Solid content | 30±2% (150 °C, 30 min) |
| 24 | 9.23 Other information | The above data are not product specifications. For specifications, please refer to the technical data sheet. |

#### 四、16 章节全量原始网格与段落结构 (16 Sections Raw Grid & Text)

##### 第 1 部分：1.Identification

- **行数统计**: 共 9 行
- **结构形态**: 2列标准行: 8 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 1.Identification | — |
| 1 | `序号标签` | 1.1	Product name: | Polyurethane dispersion PU-2188 |
| 2 | `子标签` | Chemical category: | Modified polyurethane resin aqueous dispersion |
| 3 | `序号标签` | 1.2	Recommended use & restrictions: | Used for leather finishing, with certain adhesion to some PVC leather, and also suitable for coating on packaging films such as PET (corona-treated) and TPU films. |
| 4 | `序号标签` | 1.3 Supplier information： | — |
| 5 | `子标签` | Name of supplier: | Guangzhou Guanzhi New Material Technology Co., Ltd. |
| 6 | `子标签` | Supplier address: | Room 1106, Area A, Guangzhou International Enterprise Incubator, No. 3 Juquan Road, Science City, Huangpu District, Guangzhou |
| 7 | `子标签` | Tel: | 86-20-82567990 |
| 8 | `子标签` | Fax: | 86-20-32214789 |

##### 第 2 部分：2.Hazards Identification

- **行数统计**: 共 18 行
- **结构形态**: 2列标准行: 0 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 2.Hazards Identification | — |
| 1 | `子标签` | 2.1 GHS Hazard Categories: | Serious eye damage/eye irritation, Category 1 (H318) |
| 2 | `说明行` | — | Reproductive toxicity, Category 1B (H360) |
| 3 | `子标签` | 2.2 GHS Label elements: | GHS Pictograms: |
| 4 | `说明行` | — | [象形图] |
| 5 | `说明行` | — | Signal word: Danger |
| 6 | `子标签` | Hazard statements: | H318: Causes serious eye damage. |
| 7 | `说明行` | — | H360 May damage fertility or the unborn child. |
| 8 | `子标签` | Precautionary statements: | Prevention: |
| 9 | `说明行` | — | P201 Obtain special instructions before use. |
| 10 | `说明行` | — | P202 Do not handle until all safety precautions have been read and understood. |
| 11 | `说明行` | — | P280 Wear protective gloves/protective clothing/eye protection/face protection. |
| 12 | `子标签` | Response: | P305+P351+P338 IF IN EYES: Rinse cautiously with water for several minutes. Remove contact lenses, if present and easy to do. |
| 13 | `说明行` | — | Continue rinsing. |
| 14 | `说明行` | — | P308+P313 IF exposed or concerned: Get medical advice/attention. |
| 15 | `子标签` | Storage: | P405 Store locked up. |
| 16 | `子标签` | Disposal: | P501 Dispose of contents/container in accordance with local regulations. |
| 17 | `说明行` | — | 2.3 Other hazards: No applicable data. |

##### 第 3 部分：3.Composition/Information on Ingredients

- **行数统计**: 共 7 行
- **结构形态**: 2列标准行: 1 | 通栏行: 1 | 多列网格: 5 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 3.Composition/Information on Ingredients | — |
| 1 | `序号标签` | 3.1	Product type: | Mixture |
| 2 | `组分数据` | 3.2	Ingredients | CAS: — \| 浓度: — |
| 3 | `表头` | Chemical name \| CAS NO. \| Concentration % (w/w) | — |
| 4 | `组分数据` | Polyurethane dispersion | CAS: 9009-54-5 \| 浓度: 28.0~31.0 |
| 5 | `组分数据` | Deionized water | CAS: 7732-18-5 \| 浓度: 65.0~68.5 |
| 6 | `组分数据` | 1-Ethylpyrrolidin-2-one (NEP) | CAS: 2687-91-4 \| 浓度: 3.5~4.0 |

##### 第 4 部分：4.First aid measures

- **行数统计**: 共 6 行
- **结构形态**: 2列标准行: 5 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 4.First aid measures | — |
| 1 | `序号标签` | 4.1	General measures: | Remove all contaminated clothing immediately. |
| 2 | `序号标签` | 4.2	Ingestion: | If swallowed accidentally, do not induce vomiting and seek medical attention immediately. Never give anything by mouth to an unconscious person. |
| 3 | `序号标签` | 4.3	Eye contact: | Immediately lift the upper and lower eyelids and flush eyes with plenty of gently flowing water for at least 20 minutes. Tilt the head to avoid chemical flowing into the unaffected eye, and seek medical attention immediately. |
| 4 | `序号标签` | 4.4	Skin contact: | Wash immediately with soap and plenty of water. If skin reaction occurs, seek medical advice. |
| 5 | `序号标签` | 4.5	Inhalation: | If inhaled, seek medical attention if feeling unwell. |

##### 第 5 部分：5.Fire fighting measures

- **行数统计**: 共 5 行
- **结构形态**: 2列标准行: 4 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 5.Fire fighting measures | — |
| 1 | `序号标签` | 5.1	Suitable extinguishing media: | Carbon dioxide (CO2), alcohol-resistant foam, dry chemical powder. For large fires, use water spray. |
| 2 | `序号标签` | 5.2	Unsuitable extinguishing media: | High-volume water jet. |
| 3 | `序号标签` | 5.3	Special hazards of mixture: | Releases carbon monoxide, carbon dioxide, nitrogen oxides, etc. during combustion.<br>In case of fire or explosion, do not breathe fumes. |
| 4 | `序号标签` | 5.4	Firefighting precautions & PPE: | Firefighters must wear self-contained breathing apparatus.<br>Prevent contaminated firefighting water from entering soil, groundwater, or surface water. |

##### 第 6 部分：6.Accidental Release Measures

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 3 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 6.Accidental Release Measures | — |
| 1 | `序号标签` | 6.1	Personal precautions & emergency procedures: | Wear protective equipment. Ensure adequate ventilation and/or exhaust ventilation. Keep unauthorized persons away. |
| 2 | `序号标签` | 6.2	Environmental precautions: | Do not discharge into drains, wastewater, or soil. |
| 3 | `序号标签` | 6.3	Containment & clean-up methods: | Collect with chemical absorbent material or dry sand if necessary, and store in a closed container. |

##### 第 7 部分：7.Handling and Storage

- **行数统计**: 共 3 行
- **结构形态**: 2列标准行: 2 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 7.Handling and Storage | — |
| 1 | `序号标签` | 7.1	Safe handling precautions: | Use in areas with adequate exhaust ventilation. Avoid contact with skin and eyes. Do not breathe vapors or spray. Keep away from food, drink and tobacco; wash hands before breaks and at the end of work. Change contaminated or soaked clothing. |
| 2 | `序号标签` | 7.2	Safe storage conditions: | Keep container tightly closed and store in a cool, well-ventilated place. To maintain product quality, observe the storage conditions in our technical data sheet. |

##### 第 8 部分：8.Exposure control / personal protection

- **行数统计**: 共 11 行
- **结构形态**: 2列标准行: 9 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 1

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 8.Exposure control / personal protection | — |
| 1 | `序号标签` | 8.1 Exposure controls： | — |
| 2 | `子标签` | Respiratory protection: | Respiratory protection equipment is required during spraying. |
| 3 | `子标签` | Hand protection: | Protective gloves are recommended. |
| 4 | `子标签` | Suitable material for protective gloves: | EN 374-3 |
| 5 | `子标签` | Fluororubber – FKM: | Thickness ≥ 0.4 mm; breakthrough time ≥ 480 min. |
| 6 | `子标签` | Butyl rubber – IIR: | Thickness ≥ 0.5 mm; breakthrough time ≥ 480 min. |
| 7 | `子标签` | Nitrile rubber – NBR: | Thickness ≥ 0.35 mm; breakthrough time ≥ 480 min. |
| 8 | `子标签` | Recommendation: | Discard contaminated gloves. |
| 9 | `子标签` | Eye protection: | Wear protective goggles/face shield. |
| 10 | `子标签` | Body protection: | Wear appropriate protective clothing. |

##### 第 9 部分：9.Physical and chemical properties

- **行数统计**: 共 24 行
- **结构形态**: 2列标准行: 23 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 9.Physical and chemical properties | — |
| 1 | `序号标签` | 9.1	Appearance: | Translucent to milky white liquid |
| 2 | `序号标签` | 9.2	Odor threshold: | No data available |
| 3 | `序号标签` | 9.3	pH (1% aqueous solution): | 7-9 |
| 4 | `序号标签` | 9.4	Ionicity: | Anionic |
| 5 | `序号标签` | 9.5	Initial boiling point: | Approx. 100 °C |
| 6 | `序号标签` | 9.6	Flash point: | Not applicable |
| 7 | `序号标签` | 9.7	Evaporation rate: | No data available |
| 8 | `序号标签` | 9.8	Flammability (solid, gas): | Not applicable |
| 9 | `序号标签` | 9.9	Combustion value: | Not applicable |
| 10 | `序号标签` | 9.10	Vapor pressure: | Approx. 130 hPa at 50 °C |
| 11 | `序号标签` | 9.11	Relative vapor density: | No data available |
| 12 | `序号标签` | 9.12	Density: | 1.0-1.1 g/cm3 |
| 13 | `序号标签` | 9.13	Water solubility: | Completely miscible |
| 14 | `序号标签` | 9.14	Surface tension: | No data available |
| 15 | `序号标签` | 9.15	Log Kow (octanol/water partition coefficient): | No data available |
| 16 | `序号标签` | 9.16	Auto-ignition temperature: | Not applicable |
| 17 | `序号标签` | 9.17	Ignition temperature: | No data available |
| 18 | `序号标签` | 9.18	Decomposition temperature: | No data available |
| 19 | `序号标签` | 9.19	Dynamic viscosity: | <250 mPa·s |
| 20 | `序号标签` | 9.20	Explosive properties: | No data available |
| 21 | `序号标签` | 9.21	Dust explosion class: | Not applicable |
| 22 | `序号标签` | 9.22	Solid content: | 30±2% (150 °C, 30 min) |
| 23 | `序号标签` | 9.23	Other information: | The above data are not product specifications. For specifications, please refer to the technical data sheet. |

##### 第 10 部分：10.Stability and reactivity

- **行数统计**: 共 4 行
- **结构形态**: 2列标准行: 3 | 通栏行: 1 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 10.Stability and reactivity | — |
| 1 | `序号标签` | 10.1	Chemical stability: | No decomposition if used according to specifications. |
| 2 | `序号标签` | 10.2	Hazardous decomposition products: | Neutralizing agent is released during drying/curing of the coating. |
| 3 | `序号标签` | 10.3	Hazardous reactions: | No hazardous reactions when stored or handled properly. |

##### 第 11 部分：11.Toxicological Information

- **行数统计**: 共 13 行
- **结构形态**: 2列标准行: 10 | 通栏行: 3 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 11.Toxicological Information | — |
| 1 | `说明行` | — | No toxicological studies are available on the product. |
| 2 | `说明行` | — | 1-Ethylpyrrolidin-2-one (NEP) |
| 3 | `序号标签` | 11.1	Acute toxicity: | Oral: LD50 (Rat): 3,200 mg/kg<br>Inhalation: LC50 (4 h, Rat): >5.1 mg/L<br>Dermal: LD50 (Rat): >2,000 mg/kg |
| 4 | `序号标签` | 11.2	Primary skin irritation: | Species: Rabbit<br>Classification: Not a skin irritant<br>Result: Did not cause skin irritation in laboratory animals |
| 5 | `序号标签` | 11.3	Primary mucosal irritation: | Species: Rabbit<br>Classification: Eye irritant<br>Result: May cause serious eye damage |
| 6 | `序号标签` | 11.4	Sensitization: | Species: Mouse<br>Classification: Not a skin sensitizer<br>Result: Did not cause sensitization in laboratory animals |
| 7 | `序号标签` | 11.5	Mutagenicity: | Did not cause genetic damage in bacterial cell cultures. Did not cause genetic damage in mammalian cell cultures. |
| 8 | `序号标签` | 11.6	Carcinogenicity: | No carcinogenic effects observed in animal studies. |
| 9 | `序号标签` | 11.7	Reproductive toxicity: | Based on animal testing, there is some evidence of effects on growth and development. Animal testing indicates a risk of reduced fertility only at very high doses. |
| 10 | `序号标签` | 11.8	Specific target organ toxicity (single/repeated exposure): | No data available. |
| 11 | `序号标签` | 11.9	Aspiration hazard: | No data available. |
| 12 | `序号标签` | 11.10	Additional information: | May be harmful if inhaled; may cause respiratory tract irritation.<br>May be harmful if swallowed.<br>May be harmful if absorbed through skin; may cause skin irritation.<br>Causes eye burns. |

##### 第 12 部分：12.Ecological information

- **行数统计**: 共 6 行
- **结构形态**: 2列标准行: 3 | 通栏行: 3 | 多列网格: 0 | 提示说明行: 0

| 行号 | 属性 | 标签/题头 | 数据值/内容 |
| :---: | :---: | :--- | :--- |
| 0 | `章节标题` | 12.Ecological information | — |
| 1 | `说明行` | — | No ecotoxicological studies are available on this product. |
| 2 | `说明行` | — | 1-Ethylpyrrolidin-2-one (NEP) |
| 3 | `序号标签` | 12.1	Ecotoxicity: | Toxicity to fish:<br>LC50 (96 h, Zebrafish): >464-999 mg/L<br>Other:<br>EC50 (72 h, Algae): >101 mg/L<br>EC50 (48 h, Daphnia magna): >104 mg/L |
| 4 | `序号标签` | 12.2	Persistence & degradability: | Biodegradability: 90-100% in 28 d (readily biodegradable). |
| 5 | `序号标签` | 12.3	Other adverse effects: | No data available. |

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
| 1 | `序号标签` | 14.1	Road and rail transport: | Not classified as dangerous goods for land transport. |
| 2 | `序号标签` | 14.2	Maritime transport: | Not classified as dangerous goods for sea transport (IMDG). |
| 3 | `序号标签` | 14.3	Air transport: | Not classified as dangerous goods for air transport. |
| 4 | `序号标签` | 14.4	User precautions: | Not classified as dangerous goods.<br>Avoid temperatures above +35 °C and below +5 °C.<br>Keep away from food, acids and bases. |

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
- **原始非空段落数**: 230
- **原始字符数 / 提取字符数**: 8460 / 8863 (守恒率: 104.76%)
- **16 章节覆盖**: 16/16 (空缺: 无)
- **未匹配原始段落数**: 0
- **无损判定**: PASS (100% 无损)
