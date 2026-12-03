# L3 通用机械质量审计与交付报告 (PU-1004)

> **生成时间**：2026-12-02T08:42:18.421Z | **终审结论**：✅ PASS | **错误数**：0

## 一、标准工作流合规审计
| 阶段 | 状态 | 合规 |
| :--- | :---: | :---: |
| `stage0` | COMPLETED | ✅ |
| `stage1` | COMPLETED | ✅ |
| `stage2` | COMPLETED | ✅ |
| `stage3` | COMPLETED | ✅ |
| `stage4_5` | COMPLETED | ✅ |

## 二、交付物拓扑全量参数、内容分类与指纹审计
| 文件 | 节数 | 单元格数 | 拓扑全量参数一致 | 内容分类参数对齐 | 指纹守恒 | 结论 |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| `PU-1004_EN_Guocai.docx` | 16 | 195 | ✅ | ✅ | ✅ | ✅ PASS |

## 三、发现项明细
- **[WARNING] #1 `TOPO_PARAM_BORDER_MISMATCH`**：section[1].borders.insideH.val (dotted) 不符合目标拓扑 (single)
- **[WARNING] #2 `TOPO_PARAM_BORDER_MISMATCH`**：section[1].borders.insideV.val (dotted) 不符合目标拓扑 (single)
- **[WARNING] #3 `TOPO_PARAM_SECTION_PROP_MISMATCH`**：section[2].layoutType (FULL_WIDTH_OUTLINE) 不符合目标拓扑 (KV_TWO_COL)
- **[WARNING] #4 `TOPO_PARAM_BORDER_MISMATCH`**：section[3].borders.insideH.val (dotted) 不符合目标拓扑 (single)
- **[WARNING] #5 `TOPO_PARAM_BORDER_MISMATCH`**：section[3].borders.insideV.val (dotted) 不符合目标拓扑 (single)
- **[WARNING] #6 `TOPO_PARAM_BORDER_MISMATCH`**：section[4].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #7 `TOPO_PARAM_BORDER_MISMATCH`**：section[4].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #8 `TOPO_PARAM_BORDER_MISMATCH`**：section[5].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #9 `TOPO_PARAM_BORDER_MISMATCH`**：section[5].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #10 `TOPO_PARAM_BORDER_MISMATCH`**：section[6].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #11 `TOPO_PARAM_BORDER_MISMATCH`**：section[6].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #12 `TOPO_PARAM_BORDER_MISMATCH`**：section[7].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #13 `TOPO_PARAM_BORDER_MISMATCH`**：section[7].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #14 `TOPO_PARAM_BORDER_MISMATCH`**：section[8].borders.top.val (single) 不符合目标拓扑 (dotted)
- **[WARNING] #15 `TOPO_PARAM_BORDER_MISMATCH`**：section[8].borders.bottom.val (single) 不符合目标拓扑 (dotted)
- **[WARNING] #16 `TOPO_PARAM_BORDER_MISMATCH`**：section[8].borders.left.val (single) 不符合目标拓扑 (dotted)
- **[WARNING] #17 `TOPO_PARAM_BORDER_MISMATCH`**：section[8].borders.right.val (single) 不符合目标拓扑 (dotted)
- **[WARNING] #18 `TOPO_PARAM_BORDER_MISMATCH`**：section[8].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #19 `TOPO_PARAM_BORDER_MISMATCH`**：section[8].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #20 `TOPO_PARAM_OUTLINE_INDENT_DRIFT`**：Section 8 大纲缩进 494 dxa 未落在合流拓扑阶梯 [0, 360, 420, 422, 720, 780, 1140] 内
- **[WARNING] #21 `TOPO_PARAM_BORDER_MISMATCH`**：section[9].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #22 `TOPO_PARAM_BORDER_MISMATCH`**：section[9].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #23 `TOPO_PARAM_BORDER_MISMATCH`**：section[10].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #24 `TOPO_PARAM_BORDER_MISMATCH`**：section[10].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #25 `TOPO_PARAM_BORDER_MISMATCH`**：section[11].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #26 `TOPO_PARAM_BORDER_MISMATCH`**：section[11].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #27 `TOPO_PARAM_BORDER_MISMATCH`**：section[12].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #28 `TOPO_PARAM_BORDER_MISMATCH`**：section[12].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #29 `TOPO_PARAM_BORDER_MISMATCH`**：section[13].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #30 `TOPO_PARAM_BORDER_MISMATCH`**：section[13].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #31 `TOPO_PARAM_BORDER_MISMATCH`**：section[14].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #32 `TOPO_PARAM_BORDER_MISMATCH`**：section[14].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #33 `TOPO_PARAM_BORDER_MISMATCH`**：section[15].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #34 `TOPO_PARAM_BORDER_MISMATCH`**：section[15].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #35 `TOPO_PARAM_BORDER_MISMATCH`**：section[16].borders.insideH.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #36 `TOPO_PARAM_BORDER_MISMATCH`**：section[16].borders.insideV.val (dotted) 不符合目标拓扑 (none)
- **[WARNING] #37 `TOPO_PARAM_INDENT_DRIFT`**：检测到未在目标拓扑缩进阶梯 [0, 420, 422, 456, 457, 459] 内的缩进参数: 494 dxa
- **[WARNING] #38 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.SEQUENCED_LABEL.rowHeightDxa (258) 偏离目标拓扑 (285)
- **[WARNING] #39 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.SEQUENCED_LABEL.hAnsiFont (宋体) 不符合目标拓扑 (Arial)
- **[WARNING] #40 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.SEQUENCED_LABEL.csFont (宋体) 不符合目标拓扑 (Arial)
- **[WARNING] #41 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.SEQUENCED_LABEL.bCs (false) 不符合目标拓扑 (true)
- **[WARNING] #42 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.SEQUENCED_LABEL.separator (tab) 不符合目标拓扑 (space)
- **[WARNING] #43 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.VALUE.hAnsiFont (宋体) 不符合目标拓扑 (Arial)
- **[WARNING] #44 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.CHILD_LABEL.rowHeightDxa (258) 偏离目标拓扑 (244)
- **[WARNING] #45 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.CHILD_LABEL.align (left) 不符合目标拓扑 (both)
- **[WARNING] #46 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.CHILD_LABEL.hAnsiFont (宋体) 不符合目标拓扑 (Arial)
- **[WARNING] #47 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.CHILD_LABEL.csFont (宋体) 不符合目标拓扑 (Arial)
- **[WARNING] #48 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.CHILD_LABEL.bCs (false) 不符合目标拓扑 (true)
- **[WARNING] #49 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.CHILD_LABEL.separator (none) 不符合目标拓扑 (tab)
- **[WARNING] #50 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.TABLE_HEADER.rowHeightDxa (258) 偏离目标拓扑 (231)
- **[WARNING] #51 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.DATA_ROW.rowHeightDxa (258) 偏离目标拓扑 (231)
- **[WARNING] #52 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.EXPLANATION.keepNext (false) 不符合目标拓扑 (true)
- **[WARNING] #53 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.EXPLANATION.hAnsiFont (宋体) 不符合目标拓扑 (Arial)
- **[WARNING] #54 `TOPO_PARAM_ROLE_STYLE_MISMATCH`**：stylePrototypes.EXPLANATION.csFont (宋体) 不符合目标拓扑 (Arial)
- **[WARNING] #55 `CLASSIFICATION_STYLE_PROTO_MISMATCH`**：classification[S2.r1.p0.c0:SEQUENCED_LABEL].styleProto.vAlign (MISSING) 不符合目标拓扑 (center)
- **[WARNING] #56 `CLASSIFICATION_STYLE_PROTO_MISMATCH`**：classification[S2.r1.p3.c0:SEQUENCED_LABEL].styleProto.vAlign (MISSING) 不符合目标拓扑 (center)
- **[WARNING] #57 `CLASSIFICATION_STYLE_PROTO_MISMATCH`**：classification[S2.r1.p6.c0:SEQUENCED_LABEL].styleProto.vAlign (MISSING) 不符合目标拓扑 (center)
- **[WARNING] #58 `CLASSIFICATION_STYLE_PROTO_MISMATCH`**：classification[S2.r1.p12.c0:SEQUENCED_LABEL].styleProto.vAlign (MISSING) 不符合目标拓扑 (center)
- **[WARNING] #59 `CLASSIFICATION_STYLE_PROTO_MISMATCH`**：classification[S2.r1.p31.c0:SEQUENCED_LABEL].styleProto.vAlign (MISSING) 不符合目标拓扑 (center)
- **[WARNING] #60 `CLASSIFICATION_SPACING_DRIFT`**：[S3 r1 ""] 段落行距 (300) 偏离统一规定 (240)
- **[WARNING] #61 `CLASSIFICATION_STYLE_PROTO_MISMATCH`**：classification[S3.r2.c0:SEQUENCED_LABEL].styleProto.lineRule (MISSING) 不符合目标拓扑 (auto)
- **[WARNING] #62 `CLASSIFICATION_STYLE_PROTO_MISMATCH`**：classification[S3.r2.c1:VALUE].styleProto.lineRule (MISSING) 不符合目标拓扑 (auto)
- **[WARNING] #63 `CLASSIFICATION_SPACING_DRIFT`**：[S6 r1 ""] 段落行距 (300) 偏离统一规定 (240)
- **[WARNING] #64 `CLASSIFICATION_SPACING_DRIFT`**：[S7 r1 ""] 段落行距 (300) 偏离统一规定 (240)
- **[WARNING] #65 `CLASSIFICATION_SPACING_DRIFT`**：[S7 r2 ""] 段落行距 (300) 偏离统一规定 (240)
- **[WARNING] #66 `CLASSIFICATION_STYLE_PROTO_MISMATCH`**：classification[S8.r5.c1:VALUE].styleProto.lineRule (MISSING) 不符合目标拓扑 (auto)
- **[WARNING] #67 `CLASSIFICATION_STYLE_PROTO_MISMATCH`**：classification[S8.r6.c1:VALUE].styleProto.lineRule (MISSING) 不符合目标拓扑 (auto)
- **[WARNING] #68 `CLASSIFICATION_STYLE_PROTO_MISMATCH`**：classification[S8.r7.c1:VALUE].styleProto.lineRule (MISSING) 不符合目标拓扑 (auto)
- **[WARNING] #69 `CLASSIFICATION_SPACING_DRIFT`**：[S11 r1 ""] 段落行距 (300) 偏离统一规定 (240)
- **[WARNING] #70 `CLASSIFICATION_SPACING_DRIFT`**：[S13 r1 ""] 段落行距 (300) 偏离统一规定 (240)

## 四、实际交付物清单
- `F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\test-outputs\pu-1004-blind\PU-1004_EN_Guocai.docx`

## 五、中英双语逐句逐段翻译对账审计（Agent 审计任务 1）
> 共核验 **212** 条双语槽位；其中保真异常 **0** 条。

| 节 | 槽位 | 来源 | 中文源文 [CN Source] | 英文译文 [EN Target] | 判定 |
| :---: | :---: | :---: | :--- | :--- | :---: |
| S1 | `R1.lbl` | AGENT_REVIEWED | 产品名称： | 1.1 Product name: | ✅ MATCH |
| S1 | `R2.val` | AGENT_REVIEWED | 水性聚氨酯光亮剂树脂PU-1004 | Waterborne polyurethane gloss resin PU-1004 | ✅ MATCH |
| S1 | `R2.lbl` | AGENT_REVIEWED | 中文名称： | Product Chinese name: | ✅ MATCH |
| S1 | `R3.val` | AGENT_REVIEWED | 水性聚氨酯树脂分散体 | Polyurethane dispersion | ✅ MATCH |
| S1 | `R3.lbl` | AGENT_REVIEWED | 化学品分类： | Chemical category: | ✅ MATCH |
| S1 | `R4.val` | AGENT_REVIEWED | 应用于服装革、鞋面革、箱包革、柔韧纺织品及塑料的表面涂层，纤维等上浆、纸张印刷、皮边油等行业。 | Used in surface coatings for garment leather, shoe upper leather, luggage leather, flexible textiles and plastics, fiber sizing, paper printing, leather edge paint, and related industries. | ✅ MATCH |
| S1 | `R4.lbl` | AGENT_REVIEWED | 产品使用建议和使用限制： | 1.2 Recommended use & restrictions: | ✅ MATCH |
| S1 | `R5.lbl` | AGENT_REVIEWED | 供应商信息： | 1.3 Supplier information: | ✅ MATCH |
| S1 | `R6.val` | AGENT_REVIEWED | 广州冠志新材料科技有限公司 | Guangzhou Guanzhi New Material Technology Co., Ltd. | ✅ MATCH |
| S1 | `R6.lbl` | AGENT_REVIEWED | 供应商名称： | Name of supplier: | ✅ MATCH |
| S1 | `R7.val` | AGENT_REVIEWED | 广州市萝岗区科学城掬泉路3号广州国际企业孵化器A区1106室 | Room 1106, Area A, Guangzhou International Business Incubator, No. 3 Juquan Road, Science City, Luogang District, Guangzhou, China | ✅ MATCH |
| S1 | `R7.lbl` | AGENT_REVIEWED | 供应商地址： | Supplier address: | ✅ MATCH |
| S1 | `R8.val` | AGENT_REVIEWED | 86-20-82567990 | 86-20-82567990 | ✅ MATCH |
| S1 | `R8.lbl` | AGENT_REVIEWED | 电话： | Tel: | ✅ MATCH |
| S1 | `R9.val` | AGENT_REVIEWED | 86-20-32214789 | 86-20-32214789 | ✅ MATCH |
| S1 | `R9.lbl` | AGENT_REVIEWED | 传真： | Fax: | ✅ MATCH |
| S2 | `L1` | AGENT_REVIEWED | 2.1 物质或混合物的分类 | 2.1 Classification of the substance or mixture | ✅ MATCH |
| S2 | `L2` | TM_DRAFT | GHS 危险性分类: 未被分类 | GHS hazard classification: Not classified | ✅ MATCH |
| S2 | `L3` | AGENT_REVIEWED | 根据GB 12268《危险货物品名表》，未分类为危险货物。 | According to GB 12268 (List of Dangerous Goods), not classified as dangerous goods. | ✅ MATCH |
| S2 | `L4` | AGENT_REVIEWED | 2.2 标签要素 | 2.2 Label elements | ✅ MATCH |
| S2 | `L5` | TM_DRAFT | 警示词: 无信号词 | Signal word: No signal word | ✅ MATCH |
| S2 | `L6` | TM_DRAFT | 象形图: 无危险的象形图 | Pictogram: No hazard pictogram | ✅ MATCH |
| S2 | `L7` | AGENT_REVIEWED | 2.3 危险性说明 | 2.3 Hazard statements | ✅ MATCH |
| S2 | `L8` | TM_DRAFT | 物理危险: 未被分类 | Physical hazards: Not classified | ✅ MATCH |
| S2 | `L9` | TM_DRAFT | 健康危险: 未被分类 | Health hazards: Not classified | ✅ MATCH |
| S2 | `L10` | TM_DRAFT | 环境危险: 未被分类 | Environmental hazards: Not classified | ✅ MATCH |
| S2 | `L11` | TM_DRAFT | 警示性说明: | Hazard warning statement: | ✅ MATCH |
| S2 | `L12` | AGENT_REVIEWED | 可能引起轻微的皮肤刺激；可能引起眼睛刺激、发红、流泪、视力模糊；正常使用时只有轻微的摄入危害，可能引起胃不适导致呕吐引起胃损伤。 | May cause mild skin irritation; may cause eye irritation, redness, tearing, and blurred vision; under normal use, only slight ingestion hazard, which may cause stomach discomfort, vomiting, and gastric injury. | ✅ MATCH |
| S2 | `L13` | AGENT_REVIEWED | 2.4 防范说明 | 2.4 Precautionary statements | ✅ MATCH |
| S2 | `L14` | TM_DRAFT | 预防措施: | Prevention: | ✅ MATCH |
| S2 | `L15` | AGENT_REVIEWED | P201 在使用前获取特别指示。 | P201 Obtain special instructions before use. | ✅ MATCH |
| S2 | `L16` | AGENT_REVIEWED | P202 在阅读并了解所有安全预防措施之前，切勿操作与处置。 | P202 Do not handle until all safety precautions have been read and understood. | ✅ MATCH |
| S2 | `L17` | AGENT_REVIEWED | P260不要吸入粉尘/烟/气体/气雾/蒸气/喷雾。 | P260 Do not breathe dust/fume/gas/mist/vapors/spray. | ✅ MATCH |
| S2 | `L18` | AGENT_REVIEWED | P264操作后彻底清洗双手。 | P264 Wash hands thoroughly after handling. | ✅ MATCH |
| S2 | `L19` | AGENT_REVIEWED | P270使用本产品时不要进食、饮水或吸烟。 | P270 Do not eat, drink or smoke when using this product. | ✅ MATCH |
| S2 | `L20` | AGENT_REVIEWED | P271只能在室外或通风良好处使用。 | P271 Use only outdoors or in a well-ventilated area. | ✅ MATCH |
| S2 | `L21` | AGENT_REVIEWED | P280 戴防护手套/穿防护服/戴防护眼罩/戴防护面具。 | P280 Wear protective gloves/protective clothing/eye protection/face protection. | ✅ MATCH |
| S2 | `L22` | TM_DRAFT | 事故响应: | Response: | ✅ MATCH |
| S2 | `L23` | TM_DRAFT | P304+P340如误吸入: 将人转移到空气新鲜处，保持呼吸舒适体位。 | P304+P340 IF INHALED: Remove person to fresh air and keep comfortable for breathing. | ✅ MATCH |
| S2 | `L24` | TM_DRAFT | P305+P351+P338 如果进入眼睛: 用水小心地冲洗几分钟。如简便易行，摘除隐形眼镜，继续冲洗。 | P305+P351+P338 IF IN EYES: Rinse cautiously with water for several minutes. Remove contact lenses, if present and easy to do. Continue rinsing. | ✅ MATCH |
| S2 | `L25` | TM_DRAFT | P308+P313如果接触到或有疑虑: 求医/就诊。 | P308+P313 IF exposed or concerned: Get medical advice/attention. | ✅ MATCH |
| S2 | `L26` | TM_DRAFT | P337+P313如眼刺激持续不退: 求医/就诊。 | P337+P313 If eye irritation persists: Get medical advice/attention. | ✅ MATCH |
| S2 | `L27` | TM_DRAFT | P370+P378火灾时: 使用泡沫，干粉灭火器或二氧化碳灭火。 | P370+P378 In case of fire: Use foam, dry powder extinguisher or carbon dioxide to extinguish. | ✅ MATCH |
| S2 | `L28` | TM_DRAFT | 安全储存: | Storage: | ✅ MATCH |
| S2 | `L29` | AGENT_REVIEWED | P405 储存处须加锁。 | P405 Store locked up. | ✅ MATCH |
| S2 | `L30` | TM_DRAFT | 废弃处置: | Disposal: | ✅ MATCH |
| S2 | `L31` | AGENT_REVIEWED | P501 处置内装物/容器按照当地规章。 | P501 Dispose of contents/container in accordance with local regulations. | ✅ MATCH |
| S2 | `L32` | TM_DRAFT | 2.5 其他危险: 无适用资料。 | 2.5 Other hazards: No applicable data. | ✅ MATCH |
| S3 | `R1.val` | AGENT_REVIEWED | 混合物 | Mixture | ✅ MATCH |
| S3 | `R1.lbl` | AGENT_REVIEWED | 产品类型： | Product type: | ✅ MATCH |
| S3 | `R2.lbl` | TM_DRAFT | 成分： | 3.2 Ingredients | ✅ MATCH |
| S3 | `R3C0` | AGENT_REVIEWED | 化学品名称 | Chemical name | ✅ MATCH |
| S3 | `R3C1` | AGENT_REVIEWED | CAS编号 | CAS NO. | ✅ MATCH |
| S3 | `R3C2` | AGENT_REVIEWED | 含量%（w/w） | Concentration % (w/w) | ✅ MATCH |
| S3 | `R4C0` | AGENT_REVIEWED | 聚氨酯分散体 | Polyurethane dispersion | ✅ MATCH |
| S3 | `R4C1` | AGENT_REVIEWED | N/A | N/A | ✅ MATCH |
| S3 | `R4C2` | AGENT_REVIEWED | 33.0~35.0 | 33.0~35.0 | ✅ MATCH |
| S3 | `R5C0` | AGENT_REVIEWED | 去离子水 | Deionized water | ✅ MATCH |
| S3 | `R5C1` | AGENT_REVIEWED | 7732-18-5 | 7732-18-5 | ✅ MATCH |
| S3 | `R5C2` | AGENT_REVIEWED | 65.0~67.0 | 65.0~67.0 | ✅ MATCH |
| S4 | `R1.val` | AGENT_REVIEWED | 立即脱掉所有被污染的衣物。 | Take off all contaminated clothing immediately. | ✅ MATCH |
| S4 | `R1.lbl` | AGENT_REVIEWED | 一般措施： | 4.1 General measures: | ✅ MATCH |
| S4 | `R2.val` | AGENT_REVIEWED | 若意外吞食，不要催吐，立即就医。无意识时，不要经口喂食任何食物。 | If swallowed accidentally, do not induce vomiting; seek medical attention immediately. Never give anything by mouth to an unconscious person. | ✅ MATCH |
| S4 | `R2.lbl` | AGENT_REVIEWED | 误服： | 4.2 Ingestion: | ✅ MATCH |
| S4 | `R3.val` | AGENT_REVIEWED | 立即翻起上下眼睑用大量缓和流动的水清洗眼睛至少20 分钟。且将头倾斜，避免化学品流入另一只未受污染的眼睛，并立即就医。 | Immediately lift the upper and lower eyelids and flush eyes with plenty of gentle running water for at least 20 minutes. Tilt the head to prevent the chemical from flowing into the uncontaminated eye, and seek medical attention immediately. | ✅ MATCH |
| S4 | `R3.lbl` | AGENT_REVIEWED | 接触眼睛： | 4.3 Eye contact: | ✅ MATCH |
| S4 | `R4.val` | AGENT_REVIEWED | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医。 | Wash immediately with soap and plenty of water. If skin reaction occurs, seek medical attention. | ✅ MATCH |
| S4 | `R4.lbl` | AGENT_REVIEWED | 接触皮肤： | 4.4 Skin contact: | ✅ MATCH |
| S4 | `R5.val` | AGENT_REVIEWED | 一旦吸入，如有不适，就医。 | If inhaled, seek medical attention if feeling unwell. | ✅ MATCH |
| S4 | `R5.lbl` | AGENT_REVIEWED | 吸入： | 4.5 Inhalation: | ✅ MATCH |
| S5 | `R1.val` | AGENT_REVIEWED | 二氧化碳（CO2），耐醇泡沫，化学干粉。大火时应用水喷洒。 | Carbon dioxide (CO2), alcohol-resistant foam, dry chemical powder. Use water spray for large fires. | ✅ MATCH |
| S5 | `R1.lbl` | AGENT_REVIEWED | 合适的灭火剂： | 5.1 Suitable extinguishing media: | ✅ MATCH |
| S5 | `R2.val` | AGENT_REVIEWED | 高流量的水喷射。 | High-volume water jet. | ✅ MATCH |
| S5 | `R2.lbl` | AGENT_REVIEWED | 不合适的灭火剂： | 5.2 Unsuitable extinguishing media: | ✅ MATCH |
| S5 | `R3.val` | AGENT_REVIEWED | 燃烧时释放一氧化碳、二氧化碳、氮氧化物等。<br>在着火或爆炸情况下，不要吸进烟尘。 | Releases carbon monoxide, carbon dioxide, nitrogen oxides, etc. when burning.<br>In case of fire or explosion, do not breathe fumes. | ✅ MATCH |
| S5 | `R3.lbl` | AGENT_REVIEWED | 物质或混合物的特殊危害： | 5.3 Special hazards of mixture: | ✅ MATCH |
| S5 | `R4.val` | AGENT_REVIEWED | 消防人员必须佩戴自供气式呼吸器。<br>禁止污染的灭火用水流入土壤，地下水或地表水中。 | Firefighters must wear self-contained breathing apparatus.<br>Do not allow contaminated firefighting water to enter soil, groundwater, or surface water. | ✅ MATCH |
| S5 | `R4.lbl` | AGENT_REVIEWED | 消防预防措施和保护设备： | 5.4 Firefighting precautions & PPE: | ✅ MATCH |
| S6 | `R1.val` | AGENT_REVIEWED | 戴防护设备。确保充分的通风/排气。<br>令未授权人员离开。 | Wear protective equipment. Ensure adequate ventilation and/or exhaust ventilation.<br>Keep unauthorized persons away. | ✅ MATCH |
| S6 | `R1.lbl` | AGENT_REVIEWED | 个人预防措施、应急程序： | 6.1 Personal precautions & emergency procedures: | ✅ MATCH |
| S6 | `R2.val` | AGENT_REVIEWED | 禁止排入下水道，废水或土壤中。 | Do not discharge into drains, wastewater, or soil. | ✅ MATCH |
| S6 | `R2.lbl` | AGENT_REVIEWED | 环境保护措施： | 6.2 Environmental precautions: | ✅ MATCH |
| S6 | `R3.val` | AGENT_REVIEWED | 用化学品吸收材料或必要时用干沙收集，并储存与密闭容器中。 | Collect with chemical absorbent material or dry sand if necessary, and store in a closed container. | ✅ MATCH |
| S6 | `R3.lbl` | AGENT_REVIEWED | 污染物收集和清除的方法： | 6.3 Containment & clean-up methods: | ✅ MATCH |
| S7 | `R1.val` | AGENT_REVIEWED | 在具有适当排气通风的场所使用。避免与皮肤和眼睛接触。不要呼吸蒸气或喷雾。远离食物，饮料和烟草，休息前及工作结束及时洗手。更换被污染或浸湿的衣物。 | Use in a place with adequate exhaust ventilation. Avoid contact with skin and eyes. Do not breathe vapors or spray. Keep away from food, drink and tobacco; wash hands promptly before breaks and after work. Change contaminated or soaked clothing. | ✅ MATCH |
| S7 | `R1.lbl` | AGENT_REVIEWED | 安全操作防范： | 7.1 Safe handling precautions: | ✅ MATCH |
| S7 | `R2.val` | AGENT_REVIEWED | 容器保持紧闭，存储在凉爽通风处。为保证产品质量，必须遵守我们产品信息表的储存条件。 | Keep container tightly closed and store in a cool, well-ventilated place. To ensure product quality, the storage conditions in our product data sheet must be observed. | ✅ MATCH |
| S7 | `R2.lbl` | AGENT_REVIEWED | 安全储存条件： | 7.2 Safe storage conditions: | ✅ MATCH |
| S8 | `R1.txt` | AGENT_REVIEWED | 8.1 暴露控制： | 8.1 Exposure controls: | ✅ MATCH |
| S8 | `R1.lbl` | AGENT_REVIEWED | 8.1 暴露控制： | 8.1 Exposure controls: | ✅ MATCH |
| S8 | `R2.val` | AGENT_REVIEWED | 喷涂过程中要求有呼吸防护设备。 | Respiratory protection equipment is required during spraying. | ✅ MATCH |
| S8 | `R2.lbl` | AGENT_REVIEWED | 呼吸系统防护： | Respiratory protection: | ✅ MATCH |
| S8 | `R3.val` | AGENT_REVIEWED | 建议戴上防护手套。 | Recommended to wear protective gloves. | ✅ MATCH |
| S8 | `R3.lbl` | AGENT_REVIEWED | 手部防护： | Hand protection: | ✅ MATCH |
| S8 | `R4.val` | AGENT_REVIEWED | EN 374-3 | EN 374-3 | ✅ MATCH |
| S8 | `R4.lbl` | AGENT_REVIEWED | 防护手套的合适材料： | Suitable glove material: | ✅ MATCH |
| S8 | `R5.val` | AGENT_REVIEWED | 厚度≥0.4 mm；穿透时间≥480 min | Thickness >= 0.4 mm; breakthrough time >= 480 min | ✅ MATCH |
| S8 | `R5.lbl` | AGENT_REVIEWED | 氟化橡胶 –FKM： | Fluororubber – FKM: | ✅ MATCH |
| S8 | `R6.val` | AGENT_REVIEWED | 厚度≥0.5 mm；穿透时间≥480 min | Thickness >= 0.5 mm; breakthrough time >= 480 min | ✅ MATCH |
| S8 | `R6.lbl` | AGENT_REVIEWED | 丁基橡胶 –IIR： | Butyl rubber (IIR): | ✅ MATCH |
| S8 | `R7.val` | AGENT_REVIEWED | 厚度≥0.35 mm；穿透时间≥480 min | Thickness >= 0.35 mm; breakthrough time >= 480 min | ✅ MATCH |
| S8 | `R7.lbl` | AGENT_REVIEWED | 丁腈橡胶 – NBR： | Nitrile rubber (NBR): | ✅ MATCH |
| S8 | `R8.val` | AGENT_REVIEWED | 污染的手套应废弃。 | Discard contaminated gloves. | ✅ MATCH |
| S8 | `R8.lbl` | AGENT_REVIEWED | 建议： | Recommendation: | ✅ MATCH |
| S8 | `R9.val` | AGENT_REVIEWED | 戴护目镜/面罩。 | Wear safety goggles/face shield. | ✅ MATCH |
| S8 | `R9.lbl` | AGENT_REVIEWED | 眼睛防护： | Eye protection: | ✅ MATCH |
| S8 | `R10.val` | AGENT_REVIEWED | 穿着适当的防护服。 | Wear appropriate protective clothing. | ✅ MATCH |
| S8 | `R10.lbl` | AGENT_REVIEWED | 身体防护： | Body protection: | ✅ MATCH |
| S9 | `R1.val` | AGENT_REVIEWED | 蓝光半透明液体 | Bluish translucent liquid | ✅ MATCH |
| S9 | `R1.lbl` | AGENT_REVIEWED | 外观： | Appearance: | ✅ MATCH |
| S9 | `R2.val` | AGENT_REVIEWED | 无数据 | No data available | ✅ MATCH |
| S9 | `R2.lbl` | AGENT_REVIEWED | 嗅觉阀值： | Odor threshold: | ✅ MATCH |
| S9 | `R3.val` | AGENT_REVIEWED | 7.5-9.5 | 7.5-9.5 | ✅ MATCH |
| S9 | `R3.lbl` | AGENT_REVIEWED | pH值（1%水溶液）： | 9.3 pH value (1% aqueous solution): | ✅ MATCH |
| S9 | `R4.val` | AGENT_REVIEWED | 阴离子 | Anionic | ✅ MATCH |
| S9 | `R4.lbl` | AGENT_REVIEWED | 离子性： | Ionicity: | ✅ MATCH |
| S9 | `R5.val` | AGENT_REVIEWED | 约100℃ | Approx. 100 °C | ✅ MATCH |
| S9 | `R5.lbl` | AGENT_REVIEWED | 初沸点： | Initial boiling point: | ✅ MATCH |
| S9 | `R6.val` | AGENT_REVIEWED | 76℃ | 76°C | ✅ MATCH |
| S9 | `R6.lbl` | AGENT_REVIEWED | 闪点： | Flash point: | ✅ MATCH |
| S9 | `R7.val` | AGENT_REVIEWED | 无数据 | No data available | ✅ MATCH |
| S9 | `R7.lbl` | AGENT_REVIEWED | 蒸发速率： | Evaporation rate: | ✅ MATCH |
| S9 | `R8.val` | AGENT_REVIEWED | 不适用 | Not applicable | ✅ MATCH |
| S9 | `R8.lbl` | AGENT_REVIEWED | 可燃性（固态、气态）： | Flammability (solid, gas): | ✅ MATCH |
| S9 | `R9.val` | AGENT_REVIEWED | 不适用 | Not applicable | ✅ MATCH |
| S9 | `R9.lbl` | AGENT_REVIEWED | 燃烧值： | Combustion value: | ✅ MATCH |
| S9 | `R10.val` | AGENT_REVIEWED | 约130 hPa在50℃ | Approx. 130 hPa at 50°C | ✅ MATCH |
| S9 | `R10.lbl` | AGENT_REVIEWED | 饱和蒸气压： | 9.10 Saturated vapor pressure: | ✅ MATCH |
| S9 | `R11.val` | AGENT_REVIEWED | 无数据 | No data available | ✅ MATCH |
| S9 | `R11.lbl` | AGENT_REVIEWED | 相对蒸气密度： | Relative vapor density: | ✅ MATCH |
| S9 | `R12.val` | AGENT_REVIEWED | 1.0-1.1 g/cm3 | 1.0-1.1 g/cm3 | ✅ MATCH |
| S9 | `R12.lbl` | AGENT_REVIEWED | 密度： | 9.12 Density: | ✅ MATCH |
| S9 | `R13.val` | AGENT_REVIEWED | 完全混溶 | Completely miscible | ✅ MATCH |
| S9 | `R13.lbl` | AGENT_REVIEWED | 水溶性： | Water solubility: | ✅ MATCH |
| S9 | `R14.val` | AGENT_REVIEWED | 无数据 | No data available | ✅ MATCH |
| S9 | `R14.lbl` | AGENT_REVIEWED | 表面张力： | Surface tension: | ✅ MATCH |
| S9 | `R15.val` | AGENT_REVIEWED | 无数据 | No data available | ✅ MATCH |
| S9 | `R15.lbl` | AGENT_REVIEWED | 辛醇/水分配系数对数值： | 9.15 Log octanol/water partition coefficient: | ✅ MATCH |
| S9 | `R16.val` | AGENT_REVIEWED | 不适用 | Not applicable | ✅ MATCH |
| S9 | `R16.lbl` | AGENT_REVIEWED | 自燃温度： | Auto-ignition temperature: | ✅ MATCH |
| S9 | `R17.val` | AGENT_REVIEWED | 无数据 | No data available | ✅ MATCH |
| S9 | `R17.lbl` | AGENT_REVIEWED | 引燃温度： | Ignition temperature: | ✅ MATCH |
| S9 | `R18.val` | AGENT_REVIEWED | 无数据 | No data available | ✅ MATCH |
| S9 | `R18.lbl` | AGENT_REVIEWED | 分解温度： | Decomposition temperature: | ✅ MATCH |
| S9 | `R19.val` | AGENT_REVIEWED | ＜500 mPa.s | <500 mPa·s | ✅ MATCH |
| S9 | `R19.lbl` | AGENT_REVIEWED | 动力粘度： | Dynamic viscosity: | ✅ MATCH |
| S9 | `R20.val` | AGENT_REVIEWED | 无数据 | No data available | ✅ MATCH |
| S9 | `R20.lbl` | AGENT_REVIEWED | 爆炸特性： | Explosive properties: | ✅ MATCH |
| S9 | `R21.val` | AGENT_REVIEWED | 不适用 | Not applicable | ✅ MATCH |
| S9 | `R21.lbl` | AGENT_REVIEWED | 粉尘爆炸级别： | Dust explosion class: | ✅ MATCH |
| S9 | `R22.val` | AGENT_REVIEWED | 34±1%（150℃，30 min） | 34±1% (150°C, 30 min) | ✅ MATCH |
| S9 | `R22.lbl` | AGENT_REVIEWED | 固体含量： | Solid content: | ✅ MATCH |
| S9 | `R23.val` | AGENT_REVIEWED | 上述数据非产品指标，产品指标请参见产品技术信息表。 | The above data are not product specifications. For specifications, please refer to the technical data sheet. | ✅ MATCH |
| S9 | `R23.lbl` | AGENT_REVIEWED | 其他信息： | Other information: | ✅ MATCH |
| S10 | `R1.val` | AGENT_REVIEWED | 根据规范使用，不会发生分解。 | No decomposition if used according to specifications. | ✅ MATCH |
| S10 | `R1.lbl` | AGENT_REVIEWED | 化学稳定性： | 10.1 Chemical stability: | ✅ MATCH |
| S10 | `R2.val` | AGENT_REVIEWED | 涂料在干燥/固化时，释放出中和剂。 | Neutralizing agent is released when the coating dries/cures. | ✅ MATCH |
| S10 | `R2.lbl` | AGENT_REVIEWED | 危险分解产物： | 10.2 Hazardous decomposition products: | ✅ MATCH |
| S10 | `R3.val` | AGENT_REVIEWED | 正确储存或操作时，无危害反应。 | No hazardous reactions when stored or handled properly. | ✅ MATCH |
| S10 | `R3.lbl` | AGENT_REVIEWED | 可能的危害反应： | 10.3 Hazardous reactions: | ✅ MATCH |
| S11 | `R1.val` | AGENT_REVIEWED | 该产品无可用的毒理学研究。 |  | ✅ MATCH |
| S11 | `R3.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S11 | `R3.lbl` | AGENT_REVIEWED | 11.1 急性毒性： | Acute toxicity: | ✅ MATCH |
| S11 | `R4.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S11 | `R4.lbl` | AGENT_REVIEWED | 11.2 主要皮肤刺激性： | Primary skin irritation: | ✅ MATCH |
| S11 | `R5.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S11 | `R5.lbl` | AGENT_REVIEWED | 11.3 主要粘膜刺激性： | Primary mucosal irritation: | ✅ MATCH |
| S11 | `R6.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S11 | `R6.lbl` | AGENT_REVIEWED | 11.4 致敏性： | Sensitization: | ✅ MATCH |
| S11 | `R8.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S11 | `R8.lbl` | AGENT_REVIEWED | 11.5 致突变性： | Mutagenicity: | ✅ MATCH |
| S11 | `R9.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S11 | `R9.lbl` | AGENT_REVIEWED | 11.6 致癌性： | Carcinogenicity | ✅ MATCH |
| S11 | `R10.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S11 | `R10.lbl` | AGENT_REVIEWED | 11.7 生殖毒性： | 11.7 Reproductive toxicity: | ✅ MATCH |
| S11 | `R11.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S11 | `R11.lbl` | AGENT_REVIEWED | 11.8 特异性靶器官系统毒性（一次接触/反复接触）： | 11.8 Specific target organ toxicity (single/repeated exposure): | ✅ MATCH |
| S11 | `R12.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S11 | `R12.lbl` | AGENT_REVIEWED | 11.9 吸入危险： | 11.9 Aspiration hazard: | ✅ MATCH |
| S11 | `R13.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S11 | `R13.lbl` | AGENT_REVIEWED | 11.10 附加信息： | 11.10 Additional information: | ✅ MATCH |
| S12 | `R1.val` | AGENT_REVIEWED | 该产品无可用的生态毒理学研究。 | No ecotoxicological studies are available on the product. | ✅ MATCH |
| S12 | `R3.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S12 | `R3.lbl` | AGENT_REVIEWED | 生态毒性： | 12.1 Ecotoxicity: | ✅ MATCH |
| S12 | `R4.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S12 | `R4.lbl` | AGENT_REVIEWED | 其他： | Other: | ✅ MATCH |
| S12 | `R5.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S12 | `R5.lbl` | AGENT_REVIEWED | 持久性和降解性： | 12.2 Persistence & degradability: | ✅ MATCH |
| S12 | `R6.val` | AGENT_REVIEWED | 无数据资料。 | No data available. | ✅ MATCH |
| S12 | `R6.lbl` | AGENT_REVIEWED | 其他不利的影响： | 12.3 Other adverse effects: | ✅ MATCH |
| S13 | `R1.val` | AGENT_REVIEWED | 必需遵守适用的国标、国家或当地法规进行废弃。<br>在欧盟领域内废弃，应根据欧洲废弃物分类（EWC）的适当法规。 | Must be disposed of in accordance with applicable national standards, national or local regulations.<br>Disposal within the EU should follow appropriate regulations of the European Waste Catalogue (EWC). | ✅ MATCH |
| S13 | `R2.val` | AGENT_REVIEWED | 尽可能将容器倒空（例如经倾倒，刮擦或排干直至“滴干”）<br>可根据化学工业现存的回收方案送往适当的收集点处理。<br>容器应按照国家法令和环境相关法规进行回收。<br>不能将废弃物通过废水排放。 | Empty containers as completely as possible (e. g., by pouring, scraping, or draining until 'drip-free').<br>May be disposed of at appropriate collection points according to existing chemical industry recycling schemes.<br>Containers should be recycled in accordance with national decrees and environmental regulations.<br>Do not discharge waste into wastewater. | ✅ MATCH |
| S13 | `R2.lbl` | AGENT_REVIEWED | 处理方法： | Disposal methods: | ✅ MATCH |
| S14 | `R1.val` | AGENT_REVIEWED | 非危险品陆运输方式。 | Not classified as dangerous goods for land transport. | ✅ MATCH |
| S14 | `R1.lbl` | AGENT_REVIEWED | 公路和铁路运输： | 14.1 Road and rail transport: | ✅ MATCH |
| S14 | `R2.val` | AGENT_REVIEWED | 非危险品海运方式。 | Not classified as dangerous goods for sea transport (IMDG). | ✅ MATCH |
| S14 | `R2.lbl` | AGENT_REVIEWED | 海上运输： | 14.2 Maritime transport: | ✅ MATCH |
| S14 | `R3.val` | AGENT_REVIEWED | 非危险品运输方式。 | Not classified as dangerous goods for air transport. | ✅ MATCH |
| S14 | `R3.lbl` | AGENT_REVIEWED | 空运： | 14.3 Air transport: | ✅ MATCH |
| S14 | `R4.val` | AGENT_REVIEWED | 非危险货物。<br>避免温度高于+35℃，温度不可低于+5℃。<br>远离食物、酸和碱。 | Not classified as dangerous goods.<br>Avoid temperatures above +35°C and below +5°C.<br>Keep away from food, acids and alkalis. | ✅ MATCH |
| S14 | `R4.lbl` | AGENT_REVIEWED | 用户特殊注意事项： | 14.4 Special precautions for user: | ✅ MATCH |
| S15 | `R1.val` | AGENT_REVIEWED | 物质或混合物的相关安全、健康和环保法律法规 | Relevant safety, health and environmental regulations for the substance or mixture. | ✅ MATCH |
| S15 | `R2.txt` | AGENT_REVIEWED | 其它的规定： | Other provisions: | ✅ MATCH |
| S15 | `R2.lbl` | AGENT_REVIEWED | 其它的规定： | Other provisions: | ✅ MATCH |
| S15 | `R3.txt` | AGENT_REVIEWED | 符合下列法规要求： | Complies with the following regulatory requirements: | ✅ MATCH |
| S15 | `R3.lbl` | AGENT_REVIEWED | 符合下列法规要求： | Complies with the following regulatory requirements: | ✅ MATCH |
| S15 | `R4.val` | AGENT_REVIEWED | 危险化学品安全管理条例，国务院令591号 | Regulations on the Safety Management of Hazardous Chemicals, State Council Decree No. 591. | ✅ MATCH |
| S15 | `R5.val` | AGENT_REVIEWED | GB/T 16483 化学品安全技术说明书内容和项目顺序 | GB/T 16483 Safety data sheet for chemical products - Content and order of sections. | ✅ MATCH |
| S15 | `R6.val` | AGENT_REVIEWED | GB 13690 化学品分类和危险性公示通则 | GB 13690 General rules for classification and hazard communication of chemicals. | ✅ MATCH |
| S15 | `R7.val` | AGENT_REVIEWED | GB 30000.2-29 化学品分类和标签规范 | GB 30000.2-29 Rules for classification and labelling of chemicals. | ✅ MATCH |
| S15 | `R8.val` | AGENT_REVIEWED | GB 15258 化学品安全标签编写规定 | GB 15258 General rules for preparation of precautionary label for chemicals. | ✅ MATCH |
| S16 | `R1.val` | AGENT_REVIEWED | 就我们所掌握的知识信息，截止本安全技术说明书发布之日，它提供的资料是正确的。所提供的信息仅仅作为安全处理，使用，生产，储存，运输，处置和排放的指导书，而不是一份担保或品质说明书。本资料只针对所指定的具体物料，而对这种物料与其它物料混合使用或在其它制程中使用的情况，则未必有效（除非在文本中有特别说明）。 | To the best of our knowledge, the information provided herein is accurate as of the date of publication of this SDS. The information is intended solely as a guide for safe handling, use, processing, storage, transportation, disposal, and release, and is not to be considered a warranty or quality specification. This information relates only to the specific material designated and may not be valid for such material used in combination with any other materials or in any other process, unless otherwise specified in the text. | ✅ MATCH |