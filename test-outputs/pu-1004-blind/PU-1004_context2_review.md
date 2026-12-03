# PU-1004 Context 2 结构化标注与覆写治理资产

> **生成时间**：2026-12-02T01:02:29.234Z
> **数据阶段**：`CONTEXT_2_STRUCTURED_GOVERNED` (100% 溯源 Context 1，已启用标准化表格拓扑 + 全量英译零中文残留门禁)
> **产品型号**：`PU-1004` | **GHS 判定**：非危险化学品 (未分类)

## 一、 全局治理与英文翻译门禁摘要
- **Section 1 品名/分类**：`水性聚氨酯光亮剂树脂PU-1004` / `水性聚氨酯树脂分散体` （EN: `Waterborne polyurethane PU-1004`）
- **Section 2 防外生虚增**：非危品通栏模式，严禁虚增象形图/信号词；已将 S3 聚合物免责与成盐附注迁移归位至 S2
- **Section 11 毒理学范式**：`PARADIGM_2_STANDARD_SLOTS`
- **全量逐句英译门禁**：❌ 尚有 **73** 项含中文待 Agent 逐句补译 (`isValid=false`，严禁跳过进入写盘)
- **编辑器调度意图总数**：18 项（全章节前置值格清零 + 动态拓扑渲染 + 激光标尺投影）

## 🔴 机械无法处理 / 标红警告清单（Agent 必须逐条裁决并标记 resolvedByAgent: true）
| 节 | 级别 | 异常类型 | 涉及内容 | 机械告警原因与建议 |
| :---: | :---: | :--- | :--- | :--- |
| S2 | 🔴 RED_WARNING | `SEQUENCE_GAP_DETECTED` | 2.1 GHS 危险性分类： 未被分类 -> 2.3 危险性说明 | 检测到编号序列断层（缺失 2.2），需 Agent 核实是否遗漏父级编号或存在未归位分组 |
| S2 | 🔴 RED_WARNING | `SEQUENCE_GAP_DETECTED` | 2.2 GHS标签要素： -> 2.4 防范说明 | 检测到编号序列断层（缺失 2.3），需 Agent 核实是否遗漏父级编号或存在未归位分组 |
| S2 | 🟠 REVIEW | `CANDIDATE_KV_WITH_SEMICOLON` | 可能引起轻微的皮肤刺激；可能引起眼睛刺激、发红、流泪、视力模糊；正常使用时只有轻微的摄入危害，可能引起胃不适导致呕吐引起胃损伤。 | 需 Agent 裁决 |
| S8 | 🟠 REVIEW | `CANDIDATE_KV_WITH_SEMICOLON` | 厚度≥0.4 mm；穿透时间≥480 min | 需 Agent 裁决 |
| S8 | 🟠 REVIEW | `CANDIDATE_KV_WITH_SEMICOLON` | 厚度≥0.5 mm；穿透时间≥480 min | 需 Agent 裁决 |
| S8 | 🟠 REVIEW | `CANDIDATE_KV_WITH_SEMICOLON` | 厚度≥0.35 mm；穿透时间≥480 min | 需 Agent 裁决 |

### ⚠️ 待 Agent 逐句全量英译清单（需补齐后通过 `--translations` 回填验证）
| 节 | 行/槽位 | 字段 | 原文 (CN) | 当前值 (含中文) |
| :---: | :---: | :--- | :--- | :--- |
| S1 | 4 | `valueEn` | 应用于服装革、鞋面革、箱包革、柔韧纺织品及塑料的表面涂层，纤维等上浆、纸张印刷、皮边油等行业。 | 应用于服装革、鞋面革、箱包革、柔韧纺织品及塑料的表面涂层，纤维等上浆、纸张印刷、皮边油等行业。 |
| S2 | L1 | `textEn` | 2.1 GHS 危险性分类： 未被分类 | 2.1 GHS 危险性分类: 未被分类 |
| S2 | L2 | `textEn` | 物理危险：未被分类 | 物理危险:未被分类 |
| S2 | L3 | `textEn` | 2.3 危险性说明 | 2.3 危险性说明 |
| S2 | L4 | `textEn` | 健康危害：未被分类 | 健康危害:未被分类 |
| S2 | L5 | `textEn` | 环境危害：未被分类 | 环境危害:未被分类 |
| S2 | L6 | `textEn` | 根据GB 12268《危险货物品名表》，未分类为危险货物。 | 根据GB 12268《危险货物品名表》，未分类为危险货物。 |
| S2 | L7 | `textEn` | 2.2 GHS标签要素： | 2.2 GHS标签要素: |
| S2 | L8 | `textEn` | 警示词：          无信号词 | 警示词: 无信号词 |
| S2 | L9 | `textEn` | 象形图：          无危险的象形图警示性说明： | 象形图: 无危险的象形图警示性说明: |
| S2 | L10 | `textEn` | 可能引起轻微的皮肤刺激；可能引起眼睛刺激、发红、流泪、视力模糊；正常使用时只有轻微的摄入危害，可能引起胃不适导致呕吐引起胃损伤。 | 可能引起轻微的皮肤刺激；可能引起眼睛刺激、发红、流泪、视力模糊；正常使用时只有轻微的摄入危害，可能引起胃不适导致呕吐引起胃损伤。 |
| S2 | L11 | `textEn` | 2.4 防范说明 | 2.4 防范说明 |
| S2 | L13 | `textEn` | P201 在使用前获取特别指示。 | P201 在使用前获取特别指示。 |
| S2 | L14 | `textEn` | P202 在阅读并了解所有安全预防措施之前，切勿操作与处置。 | P202 在阅读并了解所有安全预防措施之前，切勿操作与处置。 |
| S2 | L15 | `textEn` | P260不要吸入粉尘/烟/气体/气雾/蒸气/喷雾。 | P260不要吸入粉尘/烟/气体/气雾/蒸气/喷雾。 |
| S2 | L16 | `textEn` | P264操作后彻底清洗双手。 | P264操作后彻底清洗双手。 |
| S2 | L17 | `textEn` | P270使用本产品时不要进食、饮水或吸烟。 | P270使用本产品时不要进食、饮水或吸烟。 |
| S2 | L18 | `textEn` | P271只能在室外或通风良好处使用。 | P271只能在室外或通风良好处使用。 |
| S2 | L19 | `textEn` | P280 戴防护手套/穿防护服/戴防护眼罩/戴防护面具。 | P280 戴防护手套/穿防护服/戴防护眼罩/戴防护面具。 |
| S2 | L21 | `textEn` | P304+P340如误吸入：将人转移到空气新鲜处，保持呼吸舒适体位。 | P304+P340如误吸入:将人转移到空气新鲜处，保持呼吸舒适体位。 |
| S2 | L22 | `textEn` | P305+P351+P338 如果进入眼睛：用水小心地冲洗几分钟。如简便易行， | P305+P351+P338 如果进入眼睛:用水小心地冲洗几分钟。如简便易行， |
| S2 | L23 | `textEn` | 摘除隐形眼镜，继续冲洗。 | 摘除隐形眼镜，继续冲洗。 |
| S2 | L24 | `textEn` | P308+P313如果接触到或有疑虑：求医/就诊。 | P308+P313如果接触到或有疑虑:求医/就诊。 |
| S2 | L25 | `textEn` | P337+P313如眼刺激持续不退：求医/就诊。 | P337+P313如眼刺激持续不退:求医/就诊。 |
| S2 | L26 | `textEn` | P370+P378火灾时：使用泡沫，干粉灭火器或二氧化碳灭火。 | P370+P378火灾时:使用泡沫，干粉灭火器或二氧化碳灭火。 |
| S2 | L27 | `textEn` | 安全储存：P405 储存处须加锁。 | 安全储存:P405 储存处须加锁。 |
| S2 | L28 | `textEn` | 废弃处置：P501 处置内装物/容器按照当地规章。 | 废弃处置:P501 处置内装物/容器按照当地规章。 |
| S2 | L29 | `textEn` | 其他危险：无适用资料。 | 其他危险:无适用资料。 |
| S4 | 1 | `valueEn` | 立即脱掉所有被污染的衣物。 | 立即脱掉所有被污染的衣物。 |
| S4 | 2 | `valueEn` | 若意外吞食，不要催吐，立即就医。无意识时，不要经口喂食任何食物。 | 若意外吞食，不要催吐，立即就医。无意识时，不要经口喂食任何食物。 |
| S4 | 3 | `valueEn` | 立即翻起上下眼睑用大量缓和流动的水清洗眼睛至少20 分钟。且将头倾斜，避免化学品流入另一只未受污染的眼睛，并立即就医。 | 立即翻起上下眼睑用大量缓和流动的水清洗眼睛至少20 分钟。且将头倾斜，避免化学品流入另一只未受污染的眼睛，并立即就医。 |
| S4 | 4 | `valueEn` | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医。 | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医。 |
| S4 | 5 | `valueEn` | 一旦吸入，如有不适，就医。 | 一旦吸入，如有不适，就医。 |
| S5 | 1 | `valueEn` | 二氧化碳（CO2），耐醇泡沫，化学干粉。大火时应用水喷洒。 | 二氧化碳 (CO2)，耐醇泡沫，化学干粉。大火时应用水喷洒。 |
| S5 | 3 | `valueEn` | 燃烧时释放一氧化碳、二氧化碳、氮氧化物等。 ↵ 在着火或爆炸情况下，不要吸进烟尘。 | 燃烧时释放一氧化碳、二氧化碳、氮氧化物等。 ↵ 在着火或爆炸情况下，不要吸进烟尘。 |
| S7 | 1 | `valueEn` | 在具有适当排气通风的场所使用。避免与皮肤和眼睛接触。不要呼吸蒸气或喷雾。远离食物，饮料和烟草，休息前及工作结束及时洗手。更换被污染或浸湿的衣物。 | 在具有适当排气通风的场所使用。避免与皮肤和眼睛接触。不要呼吸蒸气或喷雾。远离食物，饮料和烟草，休息前及工作结束及时洗手。更换被污染或浸湿的衣物。 |
| S7 | 2 | `valueEn` | 容器保持紧闭，存储在凉爽通风处。为保证产品质量，必须遵守我们产品信息表的储存条件。 | 容器保持紧闭，存储在凉爽通风处。为保证产品质量，必须遵守我们产品信息表的储存条件。 |
| S8 | 3 | `labelEn` | 手部防护： 	喷涂过程中要求有呼吸防护设备。 | 手部防护 喷涂过程中要求有呼吸防护设备。: |
| S8 | 3 | `valueEn` | 建议戴上防护手套。 | 建议戴上防护手套。 |
| S8 | 9 | `valueEn` | 戴护目镜/面罩。 | 戴护目镜/面罩。 |
| S9 | 1 | `valueEn` | 蓝光半透明液体 | 蓝光半透明液体 |
| S9 | 10 | `labelEn` | 饱和蒸气压： | 9.10 饱和蒸气压: |
| S9 | 10 | `valueEn` | 约130 hPa在50℃ | 约130 hPa在50°C |
| S9 | 15 | `labelEn` | 辛醇/水分配系数对数值： | 9.15 辛醇/水分配系数对数值: |
| S10 | 2 | `valueEn` | 涂料在干燥/固化时，释放出中和剂。 | 涂料在干燥/固化时，释放出中和剂。 |
| S11 | 3 | `valueEn` | 无数据资料。 | 无数据资料。 |
| S11 | 4 | `valueEn` | 无数据资料。 | 无数据资料。 |
| S11 | 5 | `valueEn` | 无数据资料。 | 无数据资料。 |
| S11 | 6 | `valueEn` | 无数据资料。 | 无数据资料。 |
| S11 | 7 | `textEn` | 无数据资料。 | 无数据资料。 |
| S11 | 8 | `valueEn` | 无数据资料。 | 无数据资料。 |
| S11 | 9 | `valueEn` | 无数据资料。 | 无数据资料。 |
| S11 | 10 | `labelEn` | 11.7 生殖毒性： | 11.7 生殖毒性: |
| S11 | 10 | `valueEn` | 无数据资料。 | 无数据资料。 |
| S11 | 11 | `labelEn` | 11.8 特异性靶器官系统毒性（一次接触/反复接触）： | 11.8 特异性靶器官系统毒性 (一次接触/反复接触): |
| S11 | 11 | `valueEn` | 无数据资料。 | 无数据资料。 |
| S11 | 12 | `labelEn` | 11.9 吸入危险： | 11.9 吸入危险: |
| S11 | 12 | `valueEn` | 无数据资料。 | 无数据资料。 |
| S11 | 13 | `labelEn` | 11.10 附加信息： | 11.10 附加信息: |
| S11 | 13 | `valueEn` | 无数据资料。 | 无数据资料。 |

## 二、 16 章节标准化表格结构与逐格定位清单

### 第 1 节：1.物料及供应商标识

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 1.物料及供应商标识 | *(Merged)* | 1. Identification of the Substance/Mixture and of the Company/Undertaking |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 1.1 | 产品名称： |  | 1.1 Product name: |  |
| 2 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 中文名称： | 水性聚氨酯光亮剂树脂PU-1004 | Product Chinese name: | Waterborne polyurethane |
| 3 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 化学品分类： | 水性聚氨酯树脂分散体 | Chemical category: | Polyurethane dispersion |
| 4 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 1.2 | 产品使用建议和使用限制： | 应用于服装革、鞋面革、箱包革、柔韧纺织品及塑料的表面涂层，纤维等上浆、纸张印刷、皮边油等行业。 | 1.2 Recommended use & restrictions: | 应用于服装革、鞋面革、箱包革、柔韧纺织品及塑料的表面涂层，纤维等上浆、纸张印刷、皮边油等行业。 |
| 5 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 1.3 | 供应商信息： |  | 1.3 Supplier information: |  |
| 6 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 供应商名称： | 广州冠志新材料科技有限公司 | Name of supplier: | Guangzhou Guanzhi New Material Technology Co., Ltd. |
| 7 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 供应商地址： | 广州市萝岗区科学城掬泉路3号广州国际企业孵化器A区1106室 | Supplier address: | Room 1106, Area A, Guangzhou International Business Incubator, No. 3 Juquan Road, Science City, Luogang District, Guangzhou, China |
| 8 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 电话： | 86-20-82567990 | Tel: | 86-20-82567990 |
| 9 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 传真： | 86-20-32214789 | Fax: | 86-20-32214789 |

### 第 2 节：2.危险性概述

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 2.危险性概述 | *(Merged)* | 2. Hazards Identification |

**通栏合并大纲正文 (`colSpan=2`, 行 1)**：

| 段落行 | 层级角色 | 缩进/粗细 | 通栏合并正文 (CN, Col 0..1) | 通栏合并正文 (EN, Col 0..1) |
| :---: | :--- | :---: | :--- | :--- |
| L1 | `父级分组标题` | 标签加粗 | 2.1 GHS 危险性分类： 未被分类 | 2.1 GHS 危险性分类: 未被分类 |
| L2 | `通栏子标签键值` | 标签加粗 | 物理危险：未被分类 | 物理危险:未被分类 |
| L3 | `父级分组标题` | 标签加粗 | 2.3 危险性说明 | 2.3 危险性说明 |
| L4 | `通栏子标签键值` | 标签加粗 | 健康危害：未被分类 | 健康危害:未被分类 |
| L5 | `通栏子标签键值` | 标签加粗 | 环境危害：未被分类 | 环境危害:未被分类 |
| L6 | `通栏纯值延续行` | 常规 | 根据GB 12268《危险货物品名表》，未分类为危险货物。 | 根据GB 12268《危险货物品名表》，未分类为危险货物。 |
| L7 | `父级分组标题` | 标签加粗 | 2.2 GHS标签要素： | 2.2 GHS标签要素: |
| L8 | `通栏子标签键值` | 标签加粗 | 警示词：          无信号词 | 警示词: 无信号词 |
| L9 | `通栏子标签键值` | 标签加粗 | 象形图：          无危险的象形图警示性说明： | 象形图: 无危险的象形图警示性说明: |
| L10 | `通栏纯值延续行` | 常规 | 可能引起轻微的皮肤刺激；可能引起眼睛刺激、发红、流泪、视力模糊；正常使用时只有轻微的摄入危害，可能引起胃不适导致呕吐引起胃损伤。 | 可能引起轻微的皮肤刺激；可能引起眼睛刺激、发红、流泪、视力模糊；正常使用时只有轻微的摄入危害，可能引起胃不适导致呕吐引起胃损伤。 |
| L11 | `父级分组标题` | 标签加粗 | 2.4 防范说明 | 2.4 防范说明 |
| L12 | `通栏子标签键值` | 标签加粗 | 预防措施： | Prevention: |
| L13 | `通栏纯值延续行` | 常规 | P201 在使用前获取特别指示。 | P201 在使用前获取特别指示。 |
| L14 | `通栏纯值延续行` | 常规 | P202 在阅读并了解所有安全预防措施之前，切勿操作与处置。 | P202 在阅读并了解所有安全预防措施之前，切勿操作与处置。 |
| L15 | `通栏纯值延续行` | 常规 | P260不要吸入粉尘/烟/气体/气雾/蒸气/喷雾。 | P260不要吸入粉尘/烟/气体/气雾/蒸气/喷雾。 |
| L16 | `通栏纯值延续行` | 常规 | P264操作后彻底清洗双手。 | P264操作后彻底清洗双手。 |
| L17 | `通栏纯值延续行` | 常规 | P270使用本产品时不要进食、饮水或吸烟。 | P270使用本产品时不要进食、饮水或吸烟。 |
| L18 | `通栏纯值延续行` | 常规 | P271只能在室外或通风良好处使用。 | P271只能在室外或通风良好处使用。 |
| L19 | `通栏纯值延续行` | 常规 | P280 戴防护手套/穿防护服/戴防护眼罩/戴防护面具。 | P280 戴防护手套/穿防护服/戴防护眼罩/戴防护面具。 |
| L20 | `通栏子标签键值` | 标签加粗 | 事故响应： | Response: |
| L21 | `通栏子标签键值` | 标签加粗 | P304+P340如误吸入：将人转移到空气新鲜处，保持呼吸舒适体位。 | P304+P340如误吸入:将人转移到空气新鲜处，保持呼吸舒适体位。 |
| L22 | `通栏子标签键值` | 标签加粗 | P305+P351+P338 如果进入眼睛：用水小心地冲洗几分钟。如简便易行， | P305+P351+P338 如果进入眼睛:用水小心地冲洗几分钟。如简便易行， |
| L23 | `通栏纯值延续行` | 常规 | 摘除隐形眼镜，继续冲洗。 | 摘除隐形眼镜，继续冲洗。 |
| L24 | `通栏子标签键值` | 标签加粗 | P308+P313如果接触到或有疑虑：求医/就诊。 | P308+P313如果接触到或有疑虑:求医/就诊。 |
| L25 | `通栏子标签键值` | 标签加粗 | P337+P313如眼刺激持续不退：求医/就诊。 | P337+P313如眼刺激持续不退:求医/就诊。 |
| L26 | `通栏子标签键值` | 标签加粗 | P370+P378火灾时：使用泡沫，干粉灭火器或二氧化碳灭火。 | P370+P378火灾时:使用泡沫，干粉灭火器或二氧化碳灭火。 |
| L27 | `通栏子标签键值` | 标签加粗 | 安全储存：P405 储存处须加锁。 | 安全储存:P405 储存处须加锁。 |
| L28 | `通栏子标签键值` | 标签加粗 | 废弃处置：P501 处置内装物/容器按照当地规章。 | 废弃处置:P501 处置内装物/容器按照当地规章。 |
| L29 | `通栏子标签键值` | 标签加粗 | 其他危险：无适用资料。 | 其他危险:无适用资料。 |

### 第 3 节：3.成分/组成资料

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=3`) | `章节主标题` | — | *(通栏合并)* | 3. 成分/组成资料 | *(Merged)* | 3. Composition/Information on Ingredients |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 3.1 | 产品类型： | 混合物 | Product type: | Mixture |

**多行多列表格 (3 列分格写入)**：

| 行 | 角色 | Col 0 (CN) | Col 1 (CN) | Col 2 (CN) | Col 0 (EN) | Col 1 (EN) | Col 2 (EN) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 2 | `多列数据行` | 3.2成分 |  |  | 3.2 Ingredients |  |  |
| 3 | `多列表格表头` | 化学品名称 | CAS编号 | 含量%（w/w） | Chemical name | CAS NO. | Concentration % (w/w) |
| 4 | `多列数据行` | 聚氨酯分散体 | N/A | 33.0~35.0 | Polyurethane dispersion | N/A | 33.0~35.0 |
| 5 | `多列数据行` | 去离子水 | 7732-18-5 | 65.0~67.0 | Deionized water | 7732-18-5 | 65.0~67.0 |
| 6 | `多列数据行` |  |  |  |  |  |  |

### 第 4 节：4.急救措施

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 4.急救措施 | *(Merged)* | 4. First Aid Measures |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 4.1 | 一般措施： | 立即脱掉所有被污染的衣物。 | 4.1 General measures: | 立即脱掉所有被污染的衣物。 |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 4.2 | 误服： | 若意外吞食，不要催吐，立即就医。无意识时，不要经口喂食任何食物。 | 4.2 Ingestion: | 若意外吞食，不要催吐，立即就医。无意识时，不要经口喂食任何食物。 |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 4.3 | 接触眼睛： | 立即翻起上下眼睑用大量缓和流动的水清洗眼睛至少20 分钟。且将头倾斜，避免化学品流入另一只未受污染的眼睛，并立即就医。 | 4.3 Eye contact: | 立即翻起上下眼睑用大量缓和流动的水清洗眼睛至少20 分钟。且将头倾斜，避免化学品流入另一只未受污染的眼睛，并立即就医。 |
| 4 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 4.4 | 接触皮肤： | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医。 | 4.4 Skin contact: | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医。 |
| 5 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 4.5 | 吸入： | 一旦吸入，如有不适，就医。 | 4.5 Inhalation: | 一旦吸入，如有不适，就医。 |

### 第 5 节：5.消防措施

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 5.消防措施 | *(Merged)* | 5. Firefighting Measures |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 5.1 | 合适的灭火剂： | 二氧化碳（CO2），耐醇泡沫，化学干粉。大火时应用水喷洒。 | 5.1 Suitable extinguishing media: | 二氧化碳 (CO2)，耐醇泡沫，化学干粉。大火时应用水喷洒。 |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 5.2 | 不合适的灭火剂： | 高流量的水喷射。 | 5.2 Unsuitable extinguishing media: | High-volume water jet. |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 5.3 | 物质或混合物的特殊危害： | 燃烧时释放一氧化碳、二氧化碳、氮氧化物等。 ↵ 在着火或爆炸情况下，不要吸进烟尘。 | 5.3 Special hazards of mixture: | 燃烧时释放一氧化碳、二氧化碳、氮氧化物等。 ↵ 在着火或爆炸情况下，不要吸进烟尘。 |
| 4 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 5.4 | 消防预防措施和保护设备： | 消防人员必须佩戴自供气式呼吸器。 ↵ 禁止污染的灭火用水流入土壤，地下水或地表水中。 | 5.4 Firefighting precautions & PPE: | Firefighters must wear self-contained breathing apparatus. ↵ Prevent contaminated firefighting water from entering soil, groundwater, or surface water. |

### 第 6 节：6.意外泄漏措施

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 6.意外泄漏措施 | *(Merged)* | 6. Accidental Release Measures |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 6.1 | 个人预防措施、应急程序： | 戴防护设备。确保充分的通风/排气。 ↵ 令未授权人员离开。 | 6.1 Personal precautions & emergency procedures: | Wear protective equipment. Ensure adequate ventilation and/or exhaust ventilation. Keep unauthorized persons away. |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 6.2 | 环境保护措施： | 禁止排入下水道，废水或土壤中。 | 6.2 Environmental precautions: | Do not discharge into drains, wastewater, or soil. |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 6.3 | 污染物收集和清除的方法： | 用化学品吸收材料或必要时用干沙收集，并储存与密闭容器中。 | 6.3 Containment & clean-up methods: | Collect with chemical absorbent material or dry sand if necessary, and store in a closed container. |

### 第 7 节：7.操作和储存

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 7.操作和储存 | *(Merged)* | 7. Handling and Storage |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 7.1 | 安全操作防范： | 在具有适当排气通风的场所使用。避免与皮肤和眼睛接触。不要呼吸蒸气或喷雾。远离食物，饮料和烟草，休息前及工作结束及时洗手。更换被污染或浸湿的衣物。 | 7.1 Safe handling precautions: | 在具有适当排气通风的场所使用。避免与皮肤和眼睛接触。不要呼吸蒸气或喷雾。远离食物，饮料和烟草，休息前及工作结束及时洗手。更换被污染或浸湿的衣物。 |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 7.2 | 安全储存条件： | 容器保持紧闭，存储在凉爽通风处。为保证产品质量，必须遵守我们产品信息表的储存条件。 | 7.2 Safe storage conditions: | 容器保持紧闭，存储在凉爽通风处。为保证产品质量，必须遵守我们产品信息表的储存条件。 |

### 第 8 节：8.接触控制/个人防护

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 8.接触控制/个人防护 | *(Merged)* | 8. Exposure Controls/Personal Protection |
| 1 | 通栏合并 (`colSpan=2`) | `序号键值对` | 8.1 | *(通栏合并)* | 8.1 暴露控制： | *(Merged)* | 8.1 Exposure controls: |
| 2 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 呼吸系统防护： | 喷涂过程中要求有呼吸防护设备。 | Respiratory protection: | Respiratory protection equipment is required during spraying. |
| 3 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 手部防护： 	喷涂过程中要求有呼吸防护设备。 | 建议戴上防护手套。 | 手部防护 喷涂过程中要求有呼吸防护设备。: | 建议戴上防护手套。 |
| 4 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 防护手套的合适材料： | EN 374-3 | Suitable glove material: | EN 374-3 |
| 5 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 氟化橡胶 –FKM： | 厚度≥0.4 mm；穿透时间≥480 min | Fluororubber – FKM: | Thickness >= 0.4 mm; breakthrough time >= 480 min |
| 6 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 丁基橡胶 –IIR： | 厚度≥0.5 mm；穿透时间≥480 min | Butyl rubber (IIR): | Thickness >= 0.5 mm; breakthrough time >= 480 min |
| 7 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 丁腈橡胶 – NBR： | 厚度≥0.35 mm；穿透时间≥480 min | Nitrile rubber (NBR): | Thickness >= 0.35 mm; breakthrough time >= 480 min |
| 8 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 建议： | 污染的手套应废弃。 | Recommendation: | Discard contaminated gloves. |
| 9 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 眼睛防护： | 戴护目镜/面罩。 | Eye protection: | 戴护目镜/面罩。 |
| 10 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 身体防护： | 穿着适当的防护服。 | Body protection: | Wear appropriate protective clothing. |

### 第 9 节：9.物理和化学特性

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 9. 物理和化学特性 | *(Merged)* | 9. Physical and Chemical Properties |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.1 | 外观： | 蓝光半透明液体 | Appearance: | 蓝光半透明液体 |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.2 | 嗅觉阀值： | 无数据 | Odor threshold: | No data available |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.3 | pH值（1%水溶液）： | 7.5-9.5 | 9.3 1 (1% aqueous solution).: | 7.5-9.5 |
| 4 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.4 | 离子性： | 阴离子 | Ionicity: | Anionic |
| 5 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.5 | 初沸点： | 约100℃ | Initial boiling point: | Approx. 100 °C |
| 6 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.6 | 闪点： | 76℃ | Flash point: | 76°C |
| 7 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.7 | 蒸发速率： | 无数据 | Evaporation rate: | No data available |
| 8 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.8 | 可燃性（固态、气态）： | 不适用 | Flammability (solid, gas): | Not applicable |
| 9 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.9 | 燃烧值： | 不适用 | Combustion value: | Not applicable |
| 10 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.10 | 饱和蒸气压： | 约130 hPa在50℃ | 9.10 饱和蒸气压: | 约130 hPa在50°C |
| 11 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.11 | 相对蒸气密度： | 无数据 | Relative vapor density: | No data available |
| 12 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.12 | 密度： | 1.0-1.1 g/cm3 | 9.12 Density: | 1.0-1.1 g/cm3 |
| 13 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.13 | 水溶性： | 完全混溶 | Water solubility: | Completely miscible |
| 14 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.14 | 表面张力： | 无数据 | Surface tension: | No data available |
| 15 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.15 | 辛醇/水分配系数对数值： | 无数据 | 9.15 辛醇/水分配系数对数值: | No data available |
| 16 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.16 | 自燃温度： | 不适用 | Auto-ignition temperature: | Not applicable |
| 17 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.17 | 引燃温度： | 无数据 | Ignition temperature: | No data available |
| 18 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.18 | 分解温度： | 无数据 | Decomposition temperature: | No data available |
| 19 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.19 | 动力粘度： | ＜500 mPa.s | Dynamic viscosity: | <500 mPa·s |
| 20 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.20 | 爆炸特性： | 无数据 | Explosive properties: | No data available |
| 21 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.20 | 粉尘爆炸级别： | 不适用 | Dust explosion class: | Not applicable |
| 22 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.21 | 固体含量： | 34±1%（150℃，30 min） | Solid content: | 34±1% (150°C，30 min) |
| 23 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.22 | 其他信息： | 上述数据非产品指标，产品指标请参见产品技术信息表。 | Other information: | The above data are not product specifications. For specifications, please refer to the technical data sheet. |

### 第 10 节：10.稳定性和反应性

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 10.稳定性和反应性 | *(Merged)* | 10. Stability and Reactivity |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 10.1 | 化学稳定性： | 根据规范使用，不会发生分解。 | 10.1 Chemical stability: | No decomposition if used according to specifications. |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 10.2 | 危险分解产物： | 涂料在干燥/固化时，释放出中和剂。 | 10.2 Hazardous decomposition products: | 涂料在干燥/固化时，释放出中和剂。 |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 10.3 | 可能的危害反应： | 正确储存或操作时，无危害反应。 | 10.3 Hazardous reactions: | No hazardous reactions when stored or handled properly. |

### 第 11 节：11.毒性资料

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 11.毒性资料 | *(Merged)* | 11. Toxicological Information |
| 1 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 该产品无可用的毒理学研究。 | *(Merged)* | No toxicological studies are available on the product. |
| 2 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* |  | *(Merged)* |  |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 11.1 | 11.1 急性毒性： | 无数据资料。 | Acute toxicity: | 无数据资料。 |
| 4 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 11.2 | 11.2 主要皮肤刺激性： | 无数据资料。 | Primary skin irritation: | 无数据资料。 |
| 5 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 11.3 | 11.3 主要粘膜刺激性： | 无数据资料。 | Primary mucosal irritation: | 无数据资料。 |
| 6 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 11.4 | 11.4 致敏性： | 无数据资料。 | Sensitization: | 无数据资料。 |
| 7 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 无数据资料。 | *(Merged)* | 无数据资料。 |
| 8 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 11.5 | 11.5 致突变性： | 无数据资料。 | Mutagenicity: | 无数据资料。 |
| 9 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 11.6 | 11.6 致癌性： | 无数据资料。 | Carcinogenicity | 无数据资料。 |
| 10 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 11.7 | 11.7 生殖毒性： | 无数据资料。 | 11.7 生殖毒性: | 无数据资料。 |
| 11 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 11.8 | 11.8 特异性靶器官系统毒性（一次接触/反复接触）： | 无数据资料。 | 11.8 特异性靶器官系统毒性 (一次接触/反复接触): | 无数据资料。 |
| 12 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 11.9 | 11.9 吸入危险： | 无数据资料。 | 11.9 吸入危险: | 无数据资料。 |
| 13 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 11.10 | 11.10 附加信息： | 无数据资料。 | 11.10 附加信息: | 无数据资料。 |
| 14 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 无数据资料。 | *(Merged)* | 无数据资料。 |
| 15 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 无数据资料。 | *(Merged)* | 无数据资料。 |

### 第 12 节：12.生态信息

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 12.生态信息 | *(Merged)* | 12. Ecological Information |
| 1 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 该产品无可用的生态毒理学研究。 | *(Merged)* | 该产品无可用的生态毒理学研究。 |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 12.1 | 生态毒性： | 无数据资料。 | 12.1 Ecotoxicity: | 无数据资料。 |
| 4 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 其他:  ↵ 无数据资料。 | *(Merged)* | 其他:  ↵ 无数据资料。 |
| 5 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 12.2 | 持久性和降解性： | 无数据资料。 | 12.2 Persistence & degradability: | 无数据资料。 |
| 6 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 12.3 | 其他不利的影响： | 无数据资料。 | 12.3 Other adverse effects: | 无数据资料。 |

### 第 13 节：13.处理注意事项

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 13. 处理注意事项 | *(Merged)* | 13. Disposal Considerations |
| 1 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 必需遵守适用的国标、国家或当地法规进行废弃。 ↵ 在欧盟领域内废弃，应根据欧洲废弃物分类（EWC）的适当法规。 | *(Merged)* | 必需遵守适用的国标、国家或当地法规进行废弃。 ↵ 在欧盟领域内废弃，应根据欧洲废弃物分类 (EWC)的适当法规。 |
| 2 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 处理方法： | 尽可能将容器倒空（例如经倾倒，刮擦或排干直至“滴干”） ↵ 可根据化学工业现存的回收方案送往适当的收集点处理。 ↵ 容器应按照国家法令和环境相关法规进行回收。 ↵ 不能将废弃物通过废水排放。 | Disposal methods: | Empty containers as completely as possible (e. g., by pouring, scraping, or draining until 'drip-free'). ↵ May be disposed of at appropriate collection points according to existing chemical industry recycling schemes. ↵ Containers should be recycled in accordance with national decrees and environmental regulations. ↵ Do not discharge waste into wastewater. |

### 第 14 节：14.运输信息

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 14. 运输信息 | *(Merged)* | 14. Transport Information |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 14.1 | 公路和铁路运输： | 非危险品陆运输方式。 | 14.1 Road and rail transport: | Not classified as dangerous goods for land transport. |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 14.2 | 海上运输： | 非危险品海运方式。 | 14.2 Maritime transport: | Not classified as dangerous goods for sea transport (IMDG). |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 14.3 | 空运： | 非危险品运输方式。 | 14.3 Air transport: | Not classified as dangerous goods. 运输方式。 |
| 4 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 14.4 | 用户特殊注意事项： | 非危险货物。 ↵ 避免温度高于+35℃，温度不可低于+5℃。 ↵ 远离食物、酸和碱。 | 14.4 User precautions: | Not classified as dangerous goods. 避免温度高于+35°C，温度不可低于+5°C。 ↵ Keep away from food, acids and bases. |

### 第 15 节：15.法规信息

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 15. 法规信息 | *(Merged)* | 15. Regulatory Information |
| 1 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 物质或混合物的相关安全、健康和环保法律法规 | *(Merged)* | Relevant safety, health and environmental regulations for the substance or mixture. |
| 2 | 通栏合并 (`colSpan=2`) | `无序号键值对` | — | *(通栏合并)* | 其它的规定： | *(Merged)* | Other provisions: |
| 3 | 通栏合并 (`colSpan=2`) | `无序号键值对` | — | *(通栏合并)* | 符合下列法规要求： | *(Merged)* | Complies with the following regulatory requirements: |
| 4 | 通栏合并 (`colSpan=2`) | `法规条款行` | — | *(通栏合并)* | 危险化学品安全管理条例，国务院令591号 | *(Merged)* | Regulations on the Safety Management of Hazardous Chemicals, State Council Decree No. 591. |
| 5 | 通栏合并 (`colSpan=2`) | `法规条款行` | — | *(通栏合并)* | GB/T 16483 化学品安全技术说明书内容和项目顺序 | *(Merged)* | GB/T 16483 Safety data sheet for chemical products - Content and order of sections. |
| 6 | 通栏合并 (`colSpan=2`) | `法规条款行` | — | *(通栏合并)* | GB 13690 化学品分类和危险性公示通则 | *(Merged)* | GB 13690 General rules for classification and hazard communication of chemicals. |
| 7 | 通栏合并 (`colSpan=2`) | `法规条款行` | — | *(通栏合并)* | GB 30000.2-29 化学品分类和标签规范 | *(Merged)* | GB 30000.2-29 Rules for classification and labelling of chemicals. |
| 8 | 通栏合并 (`colSpan=2`) | `法规条款行` | — | *(通栏合并)* | GB 15258 化学品安全标签编写规定 | *(Merged)* | GB 15258 General rules for preparation of precautionary label for chemicals. |

### 第 16 节：16.其他信息

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 16. 其他信息 | *(Merged)* | 16. Other Information |
| 1 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 就我们所掌握的知识信息，截止本安全技术说明书发布之日，它提供的资料是正确的。所提供的信息仅仅作为安全处理，使用，生产，储存，运输，处置和排放的指导书，而不是一份担保或品质说明书。本资料只针对所指定的具体物料，而对这种物料与其它物料混合使用或在其它制程中使用的情况，则未必有效（除非在文本中有特别说明）。 | *(Merged)* | To the best of our knowledge, the information provided herein is accurate as of the date of publication of this SDS. The information is intended solely as a guide for safe handling, use, processing, storage, transportation, disposal, and release, and is not to be considered a warranty or quality specification. This information relates only to the specific material designated and may not be valid for such material used in combination with any other materials or in any other process, unless otherwise specified in the text. |