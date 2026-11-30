# OS-8030 Agent 介入审计速查包 (免通读 Pipeline 源码)

> **生成时间**：2026-11-24T04:24:27.433Z
> **审计定位**：本文件专为 **Agent 非机械介入审计（纯语义/内容核销）** 服务，已浓缩核心业务契约、Preset 接管声明、跨章节危化逻辑摘要及 16 章节逐节对照快照。

## 一、 Pipeline + 全局/局部规范终审速查契约 (1 分钟核销清单)

1. **内容来源与继承铁律**：产出内容必须 100% 源自源文件，严禁外部基准库捏造理化或毒理端点；源文中测试条件（如 `1:1稀释`、`+40°C/+5°C`）不可截断丢失。
2. **Section 2 防外生虚增 (`INV-ZERO-EXOGENOUS`)**：非危险化学品严禁出现 `GHS象形图：无` / `信号词：无`；危险品保留完整 H/P 分类且通栏无内横虚线。
3. **Section 1.1 & 1.3 双主体隔离**：CN 产品中文名称需含型号；冠志（广州 020）与国彩（清远英德 0763）公司名、地址、电话、传真及页眉页脚零串扰。
4. **Section 3 & 8 & 11 拓扑形态**：S3 组分名称/CAS/浓度 1:1 对齐且无附注残余；S8 区分 OEL 多列表与手套参数；S11 中英文行数严格对称。
5. **双语一致性与零中文残留**：EN 版不得残留中文、全角 `℃` 或直译错误（如中文“不适用”错译为“No data available”）。

## 二、 双主体页眉页脚实测提取核对

- **CN 冠志**：[footer1.xml] 广州冠志新材料科技有限公司 OS-8030-MSDS 修订日期：2026年11月24日 PAGE 3 / NUMPAGES 5 \| [header1.xml] 物料安全数据表 Version：V1.0 OS-8030
- **CN 国彩**：[footer1.xml] 英德市国彩新材料有限公司 OS-8030-MSDS 修订日期：2026年11月24日 PAGE 3 / NUMPAGES 5 \| [header1.xml] 物料安全数据表 Version：V1.0 OS-8030
- **EN Guanzhi**：[footer1.xml] Guangzhou Guanzhi New Material Technology Co., Ltd. OS-8030-MSDS Revision Date: 2026-11-24 PAGE 3 / NUMPAGES 5 \| [header1.xml
- **EN Guocai**：[footer1.xml] Yingde Guocai New Material Co., Ltd. OS-8030-MSDS Revision Date: 2026-11-24 PAGE 3 / NUMPAGES 5 \| [header1.xml] MATERIAL SAFE

## 三、 Preset 覆盖槽位声明清单 (合法接管，非篡改源文)

- **冠志版 S1.3 供应商槽位**：1.物料及供应商标识 / 1.3	供应商信息： / 供应商名称： 广州冠志新材料科技有限公司 / 供应商地址： 广州市萝岗区科学城掬泉路3号广州国际企业孵化器A区1106室 / 电话： 86-20-82567990 / 传真： 86-20-32214789
- **国彩版 S1.3 供应商槽位**：1.物料及供应商标识 / 1.3	供应商信息： / 供应商名称： 英德市国彩精细化工有限公司 / 供应商地址： 广东省英德市白沙镇太平村更古坑凯迪工业园区 / 电话： 86-763-2811205 / 传真： 86-763-2811024

## 四、 跨章节危化逻辑与 CN/EN 位置对称摘要 (S2 vs S3 vs S14 & S7/S8/S15)

- **S2 危险性概述 (CN)**：2.1 紧急情况概述 根据GHS分类不属于危害化学品。 2.2 物质或混合物的分类 GHS危险性类别： 根据GHS不属于危害化学品。 2.3 标签要素 GHS-象形图 根据GHS不属于危害化学品。 2.4 其他危险 无适用资料。
- **S3 成分/组成 (CN)**：3.1	产品类型： : 混合物 / 3.2	成分 / 化学品名称 : CAS编号 : 含量%（w/w） / 脂肪族聚碳化二亚胺 : 商业机密 : 35-45 / 水 : 7732-18-5 : 55-65
- **S14 运输信息 (CN)**：14.1	公路和铁路运输： : 非危险品陆运输方式，符合ADG准则。 / 14.2	海上运输： : 非危险品海运方式，符合IMDG准则。 / 14.3	空运： : 非危险品运输方式，符合IATA准则。 / 14.4	用户特殊注意事项： : 非危险货物。
- **S7/S8/S15 CN vs EN 行数对称**：S7(3/3) | S8(12/12) | S15(8/8)

## 五、 16 章节源文件 vs 中文产出 vs 英文产出对照快照

| 节 | 源行数 | CN行数 | EN行数 | 源文件摘要 (Ground Truth) | 中文产出摘要 (CN) | 英文产出摘要 (EN) |
| :---: | :---: | :---: | :---: | :--- | :--- | :--- |
| S1 | 10 | 10 | 10 | 1.1产品名称： : OS-8030 / 中文名称： : 水性碳化二亚胺交联剂 / 化学品分类： : 聚碳化二亚胺 / 1.2产品使用建议和使用限制： : 涂料用添加剂 / 1.3供应商信息： / 供应商名称： : 广州冠志新材料科技有限公司 / 供应商地址： : 广州市萝岗区科 | 1.1	产品名称： : OS-8030 / 中文名称： : 水性碳化二亚胺交联剂 OS-8030 / 化学品分类： : 聚碳化二亚胺 / 1.2	产品使用建议和使用限制： : 涂料用添加剂 / 1.3	供应商信息： / 供应商名称： : 广州冠志新材料科技有限公司 / 供应商地址 | 1.1	Product name: : OS-8030 / Chemical category: : Polycarbodiimide / 1.2	Supplier information: / Name of supplier: : Guangzhou Guanzhi New  |
| S2 | 2 | 2 | 2 | 2.0 紧急情况概述 根据GHS分类不属于危害化学品。 2.1 物质或混合物的分类 GHS危险性类别： 根据GHS不属于危害化学品。 2.2 标签要素 GHS-象形图 根据GHS不属于危害化学品。 2.3 其他危险 无适用资料。 | 2.1 紧急情况概述 根据GHS分类不属于危害化学品。 2.2 物质或混合物的分类 GHS危险性类别： 根据GHS不属于危害化学品。 2.3 标签要素 GHS-象形图 根据GHS不属于危害化学品。 2.4 其他危险 无适用资料。 | 2.1 Emergency overview Not classified as hazardous chemical according to GHS. 2.2 Classification of the substance or mixture GHS Hazard Cate |
| S3 | 5 | 6 | 6 | 3.1产品类型： : 混合物 / 3.2成分 / 化学品名称 : CAS编号 : %（w/w） / 脂肪族聚碳化二亚胺 水 : 商业机密 7732-18-5 : 35-45 55-65 | 3.1	产品类型： : 混合物 / 3.2	成分 / 化学品名称 : CAS编号 : 含量%（w/w） / 脂肪族聚碳化二亚胺 : 商业机密 : 35-45 / 水 : 7732-18-5 : 55-65 | 3.1	Product type: : Mixture / 3.2	Ingredients / Chemical name : CAS NO. : Concentration % (w/w) / Aliphatic polycarbodiimide : Trade secret  |
| S4 | 6 | 6 | 6 | 4.1.一般措施： : 立即脱掉所有被污染的衣物。 / 4.2.误服： : 禁止催吐，须就医。 / 4.3.接触眼睛： : 撑开眼睑，用温水长时间冲洗（至少10分钟），就诊眼科医生。 / 4.4.接触皮肤： : 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医 / 4.5.吸入：  | 4.1	一般措施： : 立即脱掉所有被污染的衣物。 / 4.2	误服： : 禁止催吐，须就医。 / 4.3	接触眼睛： : 撑开眼睑，用温水长时间冲洗（至少10分钟），就诊眼科医生。 / 4.4	接触皮肤： : 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医 / 4.5	吸入：  | 4.1	General measures: : Remove all contaminated clothing immediately. / 4.2	Ingestion: : Do NOT induce vomiting. Seek medical attention. / 4 |
| S5 | 6 | 5 | 5 | 5.1.合适的灭火剂： : 二氧化碳（CO2），泡沫，灭火粉末，大火时应用喷洒水 / 5.2.不合适的灭火剂： : 高流量的水喷射 / 5.3.物质或混合物的特殊危害： : 燃烧时释放一氧化碳、二氧化碳、氮氧化物和少量的氰化氢 / 在着火或爆炸情况下，不要吸进烟尘。 / 5.4. | 5.1	合适的灭火剂： : 二氧化碳（CO2），泡沫，灭火粉末，大火时应用喷洒水。 / 5.2	不合适的灭火剂： : 高流量的水喷射。 / 5.3	物质或混合物的特殊危害： : 燃烧时释放一氧化碳、二氧化碳、氮氧化物和少量的氰化氢。 在着火或爆炸情况下，不要吸进烟尘。 / 5.4 | 5.1	Suitable extinguishing media: : Carbon dioxide (CO2), foam, extinguishing powder. For large fires, use water spray. / 5.2	Unsuitable ext |
| S6 | 4 | 4 | 4 | 6.1.个人预防措施、应急程序： : 戴防护设备。 确保充分的通风/排气。令未授权人员离开。 / 6.2.环境保护措施： : 禁止排入下水道，废水或土壤中。 / 6.3.污染物收集和清除的方法： : 用化学品吸收材料或必要时用干沙收集，并储存与密闭容器中。 | 6.1	个人预防措施、应急程序： : 戴防护设备。 确保充分的通风/排气。令未授权人员离开。 / 6.2	环境保护措施： : 禁止排入下水道，废水或土壤中。 / 6.3	污染物收集和清除的方法： : 用化学品吸收材料或必要时用干沙收集，并储存与密闭容器中。 | 6.1	Personal precautions & emergency procedures: : Wear protective equipment. Ensure adequate ventilation. Keep unauthorized persons away. / |
| S7 | 3 | 3 | 3 | 7.1安全操作防范： : 操作时遵守化学品的常见预防措施。避免与皮肤和眼睛接触。 远离食物、饮料和烟草。休息以前和工作结束时洗手。将工作服单独存放。 更换被污染或浸湿的衣物 / 7.2安全储存条件： : 容器保持紧闭，存储在干燥通风处。为保持产品质量，必须遵守我们产品信息表的储存 | 7.1	安全操作防范： : 操作时遵守化学品的常见预防措施。避免与皮肤和眼睛接触。 远离食物、饮料和烟草。休息以前和工作结束时洗手。将工作服单独存放。 更换被污染或浸湿的衣物。 / 7.2	安全储存条件： : 容器保持紧闭，存储在干燥通风处。为保持产品质量，必须遵守我们产品信息表 | 7.1	Safe handling precautions: : Observe usual precautions for handling chemicals. Avoid contact with skin and eyes. Keep away from food, dr |
| S8 | 13 | 12 | 12 | 8.1控制参数 / 不含有职业接触限值的物质 / 8.2暴露控制 / 呼吸系统防护： : 喷涂过程中要求有呼吸防护设备。 / 手部防护： / 防护手套的合适材料： : EN 374-3 / 氟化橡胶 –FKM:厚度≧0.4mm；穿透时间≧480min. / 丁基橡胶 –IIR：厚 | 8.1	暴露控制： / 呼吸系统防护： : 喷涂过程中要求有呼吸防护设备。 / 手部防护： / 防护手套的合适材料： : EN 374-3 / 氟化橡胶 –FKM: : 厚度≥0.4 mm；穿透时间≥480 min / 丁基橡胶 –IIR： : 厚度≥0.5 mm；穿透时间≥48 | 8.1	Exposure controls: / Respiratory protection: : Respiratory protection equipment is required during spraying. / Hand protection: / Suitab |
| S9 | 13 | 15 | 15 | 9.1外观： : 乳白至淡黄色液体 / 9.2嗅觉阀值： : 无数据 / 9.3PH值： : 7-11 / 9.4可燃性（固态、气态）： : 不适用 / 9.5水溶性： 9.6粘度/25℃： : 可混溶的 ＜1000 mPa·s / 9.7自燃温度： 9.8闪点（闭口）： : 无 | 9.1	外观： : 乳白至淡黄色液体 / 9.2	嗅觉阀值： : 无数据 / 9.3	PH值： : 7-11 / 9.4	可燃性（固态、气态）： : 不适用 / 9.5	水溶性： : 可混溶的 / 9.6	粘度/25℃： : ＜1000 mPa·s / 9.7	自燃温度： : 无 | 9.1	Appearance: : Milky white to pale yellow liquid / 9.2	Odor threshold: : No data available / 9.3	pH value: : 7-11 / 9.4	Flammability (sol |
| S10 | 4 | 4 | 4 | 10.1化学稳定性： : 根据规范使用，不会发生分解。 / 10.2危险分解产物： : 在热分解过程中生成易燃有害气体。 / 10.3可能的危害反应： : 正确储存或操作时，无危害反应。 | 10.1	化学稳定性： : 根据规范使用，不会发生分解。 / 10.2	危险分解产物： : 在热分解过程中生成易燃有害气体。 / 10.3	可能的危害反应： : 正确储存或操作时，无危害反应。 | 10.1	Chemical stability: : No decomposition if used according to specifications. / 10.2	Hazardous decomposition: : Flammable and harmful gas |
| S11 | 8 | 8 | 8 | 该产品无可用的毒理学研究。 / 类似产品的风险评估数据： / 11.1急性毒性： : 经口：半数致死剂量（LD50）大鼠：＞2，000mg/kg / 11.2主要皮肤刺激性： : 基于现有数据，未满足分类标准。 / 11.3主要粘膜刺激性： : 无刺激 / 11.4致敏性： :  | 该产品无可用的毒理学研究。 / 类似产品的风险评估数据： / 11.1	急性毒性： : 经口：半数致死剂量（LD50）大鼠：＞2，000 mg/kg / 11.2	主要皮肤刺激性： : 基于现有数据，未满足分类标准。 / 11.3	主要粘膜刺激性： : 无刺激 / 11.4	致敏 | No toxicological studies are available on the product. / Risk assessment data from similar products: / 11.1	Acute toxicity: : Oral: LD50 (Ra |
| S12 | 4 | 4 | 4 | 12.1生态毒性： : 该产品无可用的生态毒理学研究。禁止排入下水道，废水或土壤中。 / 12.2持久性和降解性： : 该产品不易生物降解。 / 12.3其他： : 根据生态毒理学资料，该产品被划分为对鱼类和水蚤无害类。 | 12.1	生态毒性： : 该产品无可用的生态毒理学研究。禁止排入下水道，废水或土壤中。 / 12.2	持久性和降解性： : 该产品不易生物降解。 / 12.3	其他： : 根据生态毒理学资料，该产品被划分为对鱼类和水蚤无害类。 | 12.1	Ecotoxicity: : No ecotoxicological studies are available on this product. Do not discharge into drains, wastewater, or soil. / 12.2	Per |
| S13 | 4 | 3 | 3 | 必需遵守适用的国标、国家或当地法规进行废弃。 / 在欧盟领域内废弃，应根据欧洲废弃物分类（EWC）的适当法规。 / 处理方法： : 尽可能将容器倒空（例如经倾倒，刮擦或排干直至“滴干”） 可根据化学工业现存的回收方案送往适当的收集点处理。 容器应按照国家法令和环境相关法规进行回收 | 必需遵守适用的国标、国家或当地法规进行废弃。 在欧盟领域内废弃，应根据欧洲废弃物分类（EWC）的适当法规。 / 处理方法： : 尽可能将容器倒空（例如经倾倒，刮擦或排干直至“滴干”） 可根据化学工业现存的回收方案送往适当的收集点处理。 容器应按照国家法令和环境相关法规进行回收。  | Dispose of in accordance with applicable national or local regulations. Within the EU, dispose of in accordance with the European Waste Cata |
| S14 | 5 | 5 | 5 | 14.1公路和铁路运输： : 非危险品陆运输方式，符合ADG准则。 / 14.2海上运输： : 非危险品海运方式，符合IMDG准则。 / 14.3空运： : 非危险品运输方式，符合IATA准则。 / 14.4用户特殊注意事项： : 非危险货物。 | 14.1	公路和铁路运输： : 非危险品陆运输方式，符合ADG准则。 / 14.2	海上运输： : 非危险品海运方式，符合IMDG准则。 / 14.3	空运： : 非危险品运输方式，符合IATA准则。 / 14.4	用户特殊注意事项： : 非危险货物。 | 14.1	Road and rail transport: : Not classified as dangerous goods for land transport, in accordance with the ADG Code. / 14.2	Maritime trans |
| S15 | 8 | 8 | 8 | 物质或混合物的相关安全、健康和环保法律法规 / 其它的规定： / 符合下列法规要求： / 危险化学品安全管理条例，国务院令344号 / GB/T 16483-2008 化学品安全技术说明书内容和项目顺序 / GB 13690-2009 化学品分类和危险性公示通则 / GB 205 | 物质或混合物的相关安全、健康和环保法律法规 / 其它的规定： / 符合下列法规要求： / 危险化学品安全管理条例，国务院令344号 / GB/T 16483-2008 化学品安全技术说明书内容和项目顺序 / GB 13690-2009 化学品分类和危险性公示通则 / GB 205 | Relevant safety, health and environmental regulations for the substance or mixture. / Other provisions: / Complies with the following regula |
| S16 | 2 | 2 | 2 | 就我们所掌握的知识信息，截止本安全技术说明书发布之日，它提供的资料是正确的。所提供的信息仅仅作为安全处理，使用，生产，储存，运输，处置和排放的指导书，而不是一份担保或品质说明书。本资料只针对所指定的具体物料，而对这种物料与其它物料混合使用或在其它制程中使用的情况，则未必有效（除非 | 就我们所掌握的知识信息，截止本安全技术说明书发布之日，它提供的资料是正确的。所提供的信息仅仅作为安全处理，使用，生产，储存，运输，处置和排放的指导书，而不是一份担保或品质说明书。本资料只针对所指定的具体物料，而对这种物料与其它物料混合使用或在其它制程中使用的情况，则未必有效（除非 | To the best of our knowledge, the information provided herein is accurate as of the date of publication of this SDS. The information is inte |

## 六、 Agent 介入审计结论核销栏
- [ ] **源事实继承与零虚增**：核验 S1~S16 内容均忠实源自源文件，无外生捏造或遗漏。
- [ ] **双语语义与专业术语**：核验 EN 版逐句语义地道准确、无直译错译或条件丢失。
- [ ] **跨章节逻辑自洽与双主体**：核验 S2/S3/S14 危化逻辑一致，冠志/国彩 Preset 合法隔离。
