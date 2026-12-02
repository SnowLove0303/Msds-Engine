# PA-4902 Context 2 结构化标注与覆写治理资产

> **生成时间**：2026-12-02T00:43:39.690Z
> **数据阶段**：`CONTEXT_2_STRUCTURED_GOVERNED` (100% 溯源 Context 1，已启用标准化表格拓扑 + 全量英译零中文残留门禁)
> **产品型号**：`PA-4902` | **GHS 判定**：非危险化学品 (未分类)

## 一、 全局治理与英文翻译门禁摘要
- **Section 1 品名/分类**：`水溶性羟基丙烯酸树脂` / `水溶性丙烯酸聚合物树脂` （EN: `Water-soluble hydroxy acrylic resin PA-4902`）
- **Section 2 防外生虚增**：非危品通栏模式，严禁虚增象形图/信号词；已将 S3 聚合物免责与成盐附注迁移归位至 S2
- **Section 11 毒理学范式**：`PARADIGM_1_FULL_WIDTH_MERGED`
- **全量逐句英译门禁**：❌ 尚有 **28** 项含中文待 Agent 逐句补译 (`isValid=false`，严禁跳过进入写盘)
- **编辑器调度意图总数**：19 项（全章节前置值格清零 + 动态拓扑渲染 + 激光标尺投影）

## 🔴 机械无法处理 / 标红警告清单（Agent 必须逐条裁决并标记 resolvedByAgent: true）
| 节 | 级别 | 异常类型 | 涉及内容 | 机械告警原因与建议 |
| :---: | :---: | :--- | :--- | :--- |
| S2 | 🔴 RED_WARNING | `UNANCHORED_MIGRATED_NOTE` | 羟基丙烯酸酯聚合物GHS危险性分类：不适用 \| 请注意以下物质：N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于1.0% \| GHS分类： \| 依然液体3 H226 \| 急性毒性4 吸入性 H332 \| 急性毒性4 经皮H312 | 存在 9 条跨节迁移附注被追加至末尾，机械不擅自硬编码归位，请 Agent 结合上下文归位至对应子节 |
| S8 | 🟠 REVIEW | `CANDIDATE_KV_WITH_SEMICOLON` | 厚度≥0.4 mm；穿透时间≥480 min | 需 Agent 裁决 |
| S8 | 🟠 REVIEW | `CANDIDATE_KV_WITH_SEMICOLON` | 厚度≥0.5 mm；穿透时间≥480 min | 需 Agent 裁决 |
| S8 | 🟠 REVIEW | `CANDIDATE_KV_WITH_SEMICOLON` | 厚度≥0.35 mm；穿透时间≥480 min | 需 Agent 裁决 |
| S9 | 🟠 REVIEW | `PUNCTUATION_MIXED_COLON` | 7-9 （按1:10的比例用水稀释） | 需 Agent 裁决 |

### ⚠️ 待 Agent 逐句全量英译清单（需补齐后通过 `--translations` 回填验证）
| 节 | 行/槽位 | 字段 | 原文 (CN) | 当前值 (含中文) |
| :---: | :---: | :--- | :--- | :--- |
| S2 | L2 | `textEn` | GHS危险性类别：无 | GHS危险性类别:无 |
| S2 | L3 | `textEn` | 2.2 标签要素：无 | 2.2 标签要素:无 |
| S2 | L5 | `textEn` | 2.3 危险性说明 | 2.3 危险性说明 |
| S2 | L6 | `textEn` | 危害性说明：没有明显的已知作用或严重危险。 | 危害性说明:没有明显的已知作用或严重危险。 |
| S2 | L7 | `textEn` | 2.4 防范说明 | 2.4 防范说明 |
| S2 | L15 | `textEn` | 眼睛、皮肤接触：使用肥皂、清水等清洗即可。如有不适感，就医。 | 眼睛、皮肤接触:使用肥皂、清水等清洗即可。如有不适感，就医。 |
| S2 | L19 | `textEn` | 安全存储： | 安全存储: |
| S2 | L23 | `textEn` | 2.3 危险性说明 | 2.3 危险性说明 |
| S2 | L28 | `textEn` | 请注意以下物质：N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于1.0% | 请注意以下物质:N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于1.0% |
| S2 | L30 | `textEn` | 依然液体3 H226 | 依然液体3 H226 |
| S2 | L31 | `textEn` | 急性毒性4 吸入性 H332 | 急性毒性4 吸入性 H332 |
| S2 | L32 | `textEn` | 急性毒性4 经皮H312 | 急性毒性4 经皮H312 |
| S2 | L33 | `textEn` | 皮肤腐蚀1B H314 | 皮肤腐蚀1B H314 |
| S2 | L34 | `textEn` | 特异性靶器官系统毒性（一次接触）3 H335 | 特异性靶器官系统毒性 (一次接触)3 H335 |
| S2 | L35 | `textEn` | 特定阈值浓度≥5% | 特定阈值浓度≥5% |
| S4 | 1 | `valueEn` | 立即脱掉所有被污染的衣物。 | 立即脱掉所有被污染的衣物。 |
| S4 | 2 | `valueEn` | 禁止催吐，须就医。 | 禁止催吐，须就医。 |
| S4 | 3 | `valueEn` | 撑开眼睑，用温水长时间冲洗（至少10分钟），就诊眼科医生。 | 撑开眼睑，用温水长时间冲洗 (至少10分钟)，就诊眼科医生。 |
| S4 | 4 | `valueEn` | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医 | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医 |
| S9 | 1 | `valueEn` | 透明装液体 | 透明装液体 |
| S9 | 4 | `valueEn` | 约120℃ | 约120°C |
| S11 | L2 | `textEn` | 毒性：无资料 | 毒性:无资料 |
| S11 | L3 | `textEn` | 刺激性：无资料 | 刺激性:无资料 |
| S11 | L4 | `textEn` | 乙二醇丁醚： | 乙二醇丁醚: |
| S11 | L5 | `textEn` | 毒性：经皮（鼠）LD50：＞2000 mg/kg | 毒性:经皮 (鼠)LD50:>2000 mg/kg |
| S11 | L6 | `textEn` | 吸入（鼠）LD50：＞1997.718 mg/l/8hE | 吸入 (鼠)LD50:>1997.718 mg/l/8hE |
| S11 | L7 | `textEn` | 经口（鼠）LD50：＞2000 mg/kg | 经口 (鼠)LD50:>2000 mg/kg |
| S11 | L8 | `textEn` | 刺激性：无资料 | 刺激性:无资料 |

## 二、 16 章节标准化表格结构与逐格定位清单

### 第 1 节：1.物料及供应商标识

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 1.物料及供应商标识 | *(Merged)* | 1. Identification of the Substance/Mixture and of the Company/Undertaking |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 1.1 | 产品名称： | PA-4902 | 1.1 Product name: | PA-4902 |
| 2 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 中文名称： | 水溶性羟基丙烯酸树脂 | Product Chinese name: | Water-soluble hydroxy acrylic resin |
| 3 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 化学品分类： | 水溶性丙烯酸聚合物树脂 | Chemical category: | Water-soluble acrylic polymer resin |
| 4 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 1.2 | 产品使用建议和使用限制： | 涂料 | 1.2 Recommended use & restrictions: | Coatings |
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
| L1 | `父级分组标题` | 标签加粗 | 2.1 物质或混合物的分类 | 2.1 Classification of the substance or mixture |
| L2 | `通栏子标签键值` | 标签加粗 | GHS危险性类别：无 | GHS危险性类别:无 |
| L3 | `父级分组标题` | 标签加粗 | 2.2 标签要素：无 | 2.2 标签要素:无 |
| L4 | `通栏子标签键值` | 标签加粗 | 警告词：警告 | Signal word: Warning |
| L5 | `父级分组标题` | 标签加粗 | 2.3 危险性说明 | 2.3 危险性说明 |
| L6 | `通栏子标签键值` | 标签加粗 | 危害性说明：没有明显的已知作用或严重危险。 | 危害性说明:没有明显的已知作用或严重危险。 |
| L7 | `父级分组标题` | 标签加粗 | 2.4 防范说明 | 2.4 防范说明 |
| L8 | `通栏子标签键值` | 标签加粗 | 预防措施： | Prevention: |
| L9 | `通栏纯值延续行` | 常规 | 操作时穿戴必要的防护用品（手套、防护镜、工作服等）。 | Wear necessary personal protective equipment (gloves, goggles, work clothing, etc.) during handling. |
| L10 | `通栏纯值延续行` | 常规 | 操作后彻底清洗身体接触部位。 | Wash contact areas thoroughly after handling. |
| L11 | `通栏纯值延续行` | 常规 | 作业场所不得进食，饮水或吸烟。 | Do not eat, drink, or smoke in work areas. |
| L12 | `通栏纯值延续行` | 常规 | 在室外或通风良好处操作。 | Use only outdoors or in a well-ventilated area. |
| L13 | `通栏子标签键值` | 标签加粗 | 事故响应： | Response: |
| L14 | `通栏子标签键值` | 标签加粗 | 吸入：一旦吸入，如有不适，就医。 | Inhalation: If inhaled and feeling unwell, seek medical attention. |
| L15 | `通栏子标签键值` | 标签加粗 | 眼睛、皮肤接触：使用肥皂、清水等清洗即可。如有不适感，就医。 | 眼睛、皮肤接触:使用肥皂、清水等清洗即可。如有不适感，就医。 |
| L16 | `通栏子标签键值` | 标签加粗 | 食入：立即漱口，禁止催吐，立即就医诊治。 | Ingestion: Rinse mouth immediately. Do not induce vomiting. Seek immediate medical attention. |
| L17 | `通栏子标签键值` | 标签加粗 | 泄露：收集泄漏物。 | Spill: Collect spillage. |
| L18 | `通栏子标签键值` | 标签加粗 | 灭火：火灾时，使用干粉、泡沫、二氧化碳灭火。 | Fire: In case of fire, use dry powder, foam, or carbon dioxide to extinguish. |
| L19 | `通栏子标签键值` | 标签加粗 | 安全存储： | 安全存储: |
| L20 | `通栏纯值延续行` | 常规 | 请置于避光、阴凉干燥处存放，存储温度应保持在5-35℃，避免霜冻，保持产品包装完整。每次取用之后立即密封，打开包装后尽快使用完毕。 | Store in a dark, cool, dry place. Maintain storage temperature between 5-35 °C, avoid freezing, and keep container intact. Reseal container immediately after use; use promptly once opened. |
| L21 | `通栏子标签键值` | 标签加粗 | 废弃处置： | Disposal: |
| L22 | `通栏纯值延续行` | 常规 | 使用后的空桶未经无害化处理前，不得存储食物及其他物品，以免对人体、环境造成危害；包装物的回收、利用、处置应符合国家及当地相关法律、法规规定，因包装物处置不当造成的危害及损失，由处置方承担。 | Empty drums must not be used to store food or other items before proper decontamination, to prevent hazard to humans and environment; recycling, utilization, and disposal of packaging must comply with national and local regulations; liability for improper disposal rests with the disposer. |
| L23 | `父级分组标题` | 标签加粗 | 2.3 危险性说明 | 2.3 危险性说明 |
| L24 | `通栏子标签键值` | 标签加粗 | 物理化学危险：对水体、土壤可造成一定的污染。 | Physical & chemical hazards: May cause some contamination to water bodies and soil. |
| L25 | `通栏子标签键值` | 标签加粗 | 健康危害：无 | Health hazards: None. |
| L26 | `通栏子标签键值` | 标签加粗 | 环境危害：无危险物质释放，防止进入下水道，以防聚合物沉积阻塞下水道。 | Environmental hazards: No hazardous substances released. Prevent entry into sewers to prevent polymer deposition and clogging. |
| L27 | `通栏子标签键值` | 标签加粗 | 羟基丙烯酸酯聚合物GHS危险性分类：不适用 | Hydroxy acrylic polymer GHS classification: Not applicable; |
| L28 | `通栏子标签键值` | 标签加粗 | 请注意以下物质：N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于1.0% | 请注意以下物质:N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于1.0% |
| L29 | `通栏子标签键值` | 标签加粗 | GHS分类： | GHS Classification: |
| L30 | `通栏纯值延续行` | 常规 | 依然液体3 H226 | 依然液体3 H226 |
| L31 | `通栏纯值延续行` | 常规 | 急性毒性4 吸入性 H332 | 急性毒性4 吸入性 H332 |
| L32 | `通栏纯值延续行` | 常规 | 急性毒性4 经皮H312 | 急性毒性4 经皮H312 |
| L33 | `通栏纯值延续行` | 常规 | 皮肤腐蚀1B H314 | 皮肤腐蚀1B H314 |
| L34 | `通栏纯值延续行` | 常规 | 特异性靶器官系统毒性（一次接触）3 H335 | 特异性靶器官系统毒性 (一次接触)3 H335 |
| L35 | `通栏纯值延续行` | 常规 | 特定阈值浓度≥5% | 特定阈值浓度≥5% |

### 第 3 节：3.成分/组成资料

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=3`) | `章节主标题` | — | *(通栏合并)* | 3. 成分/组成资料 | *(Merged)* | 3. Composition/Information on Ingredients |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 3.1 | 产品类型： | 混合物 | Product type: | Mixture |
| 5 | 已迁移至 S2 | `跨节迁移项` | — | — | 羟基丙烯酸酯聚合物GHS危险性分类：不适用 ↵ 请注意以下物质： ↵ N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于1.0% ↵ GHS分类：依然液体3 H226；急性毒性4 吸入性 H332；急性毒性4 经皮H312；皮肤腐蚀1B H314；特异性靶器官系统毒性（一次接触）3 H335 ↵ 特定阈值浓度≥5% ↵ 特异性靶器官系统毒性（一次接触）3 H335 | — | *(迁移至 Section 2)* |

**多行多列表格 (3 列分格写入)**：

| 行 | 角色 | Col 0 (CN) | Col 1 (CN) | Col 2 (CN) | Col 0 (EN) | Col 1 (EN) | Col 2 (EN) |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| 2 | `多列数据行` | 3.2成分 |  |  | 3.2 Ingredients |  |  |
| 3 | `多列表格表头` | 化学品名称 | CAS编号 | %（w/w） | Chemical name | CAS NO. | Concentration % (w/w) |
| 4.1 | `多列数据行` | 羟基丙烯酸酯聚合物 | 26985-11-5 | ＞48 | Hydroxy acrylic polymer | 26985-11-5 | >48 |
| 4.2 | `多列数据行` | 水 | 7732-18-5 | ＞20 | Water | 7732-18-5 | >20 |
| 4.3 | `多列数据行` | 乙二醇丁醚 | 111-76-2 | 20 | 2-Butoxyethanol | 111-76-2 | 20 |
| 4.4 | `多列数据行` | N,N二甲基乙醇胺 | 108-01-0 | 3-4 | N,N-Dimethylethanolamine | 108-01-0 | 3-4 |

### 第 4 节：4.急救措施

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 4.急救措施 | *(Merged)* | 4. First Aid Measures |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 4.1 | 一般措施： | 立即脱掉所有被污染的衣物。 | 4.1 General measures: | 立即脱掉所有被污染的衣物。 |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 4.2 | 误服： | 禁止催吐，须就医。 | 4.2 Ingestion: | 禁止催吐，须就医。 |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 4.3 | 接触眼睛： | 撑开眼睑，用温水长时间冲洗（至少10分钟），就诊眼科医生。 | 4.3 Eye contact: | 撑开眼睑，用温水长时间冲洗 (至少10分钟)，就诊眼科医生。 |
| 4 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 4.4 | 接触皮肤： | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医 | 4.4 Skin contact: | 立即用肥皂和大量的水冲洗。若发生皮肤反应，就医 |
| 5 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 4.5 | 吸入： | 若刺激呼吸道，就医。 | 4.5 Inhalation: | If respiratory irritation occurs, seek medical advice. |

### 第 5 节：5.消防措施

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 5.消防措施 | *(Merged)* | 5. Firefighting Measures |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 5.1 | 合适的灭火剂： | 二氧化碳（CO2），泡沫，灭火粉末，大火时应用喷洒水。 | 5.1 Suitable extinguishing media: | Carbon dioxide (CO2), foam, extinguishing powder. For large fires, use water spray. |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 5.2 | 不合适的灭火剂： | 高流量的水喷射。 | 5.2 Unsuitable extinguishing media: | High-volume water jet. |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 5.3 | 物质或混合物的特殊危害： | 燃烧时释放一氧化碳、二氧化碳、氮氧化物和少量的氰化氢。 ↵ 在着火或爆炸情况下，不要吸进烟尘。 | 5.3 Special hazards of mixture: | Releases carbon monoxide, carbon dioxide, nitrogen oxides, and small amounts of hydrogen cyanide during combustion. ↵ In case of fire or explosion, do not breathe fumes. |
| 5 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 5.4 | 消防预防措施和保护设备： | 消防人员必须佩戴自供气式呼吸器。 ↵ 禁止污染的灭火用水流入土壤，地下水或地表水中。 | 5.4 Firefighting precautions & PPE: | Firefighters must wear self-contained breathing apparatus. ↵ Prevent contaminated firefighting water from entering soil, groundwater, or surface water. |

### 第 6 节：6.意外泄漏措施

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 6.意外泄漏措施 | *(Merged)* | 6. Accidental Release Measures |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 6.1 | 个人预防措施、应急程序： | 戴防护设备。远离火源。 ↵ 确保充分的通风/排气。令未授权人员离开。 | 6.1 Personal precautions & emergency procedures: | Wear protective equipment. Keep away from sources of ignition. ↵ Ensure adequate ventilation and/or exhaust ventilation. Keep unauthorized persons away. |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 6.2 | 环境保护措施： | 禁止排入下水道，废水或土壤中。 | 6.2 Environmental precautions: | Do not discharge into drains, wastewater, or soil. |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 6.3 | 污染物收集和清除的方法： | 用化学品吸收材料或必要时用干沙收集，并储存与密闭容器中。 | 6.3 Containment & clean-up methods: | Collect with chemical absorbent material or dry sand if necessary, and store in a closed container. |

### 第 7 节：7.操作和储存

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 7.操作和储存 | *(Merged)* | 7. Handling and Storage |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 7.1 | 安全操作防范： | 操作时遵守化学品的常见预防措施。避免与皮肤和眼睛接触。 ↵ 远离食物、饮料和烟草。休息以前和工作结束时洗手。将工作服单独存放。 ↵ 更换被污染或浸湿的衣物。 | 7.1 Safe handling precautions: | Observe usual precautions for handling chemicals. Avoid contact with skin and eyes. ↵ Keep away from food, drink, and tobacco. Wash hands before breaks and at the end of work. Store work clothing separately. ↵ Change contaminated or soaked clothing. |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 7.2 | 安全储存条件： | 容器保持紧闭，存储在干燥通风处。为保持产品质量，必须遵守我们产品信息表的储存条件。 | 7.2 Safe storage conditions: | Keep container tightly closed and store in a dry, well-ventilated place. To maintain product quality, observe the storage conditions in our technical data sheet. |

### 第 8 节：8.接触控制/个人防护

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 8.接触控制/个人防护 | *(Merged)* | 8. Exposure Controls/Personal Protection |
| 3 | 通栏合并 (`colSpan=2`) | `序号键值对` | 8.1 | *(通栏合并)* | 8.1 暴露控制： | *(Merged)* | 8.1 Exposure controls: |
| 4 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 呼吸系统防护： | 喷涂过程中要求有呼吸防护设备。 | Respiratory protection: | Respiratory protection equipment is required during spraying. |
| 5 | 通栏合并 (`colSpan=2`) | `无序号键值对` | — | *(通栏合并)* | 手部防护： | *(Merged)* | Hand protection: |
| 6 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 防护手套的合适材料： | EN 374-3 | Suitable glove material: | EN 374-3 |
| 7 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 氟化橡胶 –FKM： | 厚度≥0.4 mm；穿透时间≥480 min | Fluororubber – FKM: | Thickness >= 0.4 mm; breakthrough time >= 480 min |
| 8 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 丁基橡胶 –IIR： | 厚度≥0.5 mm；穿透时间≥480 min | Butyl rubber (IIR): | Thickness >= 0.5 mm; breakthrough time >= 480 min |
| 9 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 丁腈橡胶 – NBR： | 厚度≥0.35 mm；穿透时间≥480 min | Nitrile rubber (NBR): | Thickness >= 0.35 mm; breakthrough time >= 480 min |
| 10 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 建议： | 污染的手套应废弃。 | Recommendation: | Discard contaminated gloves. |
| 11 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 眼睛防护： | 戴眼罩/面罩。 | Eye protection: | Wear protective goggles/face shield. |
| 12 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 身体防护： | 穿着适当的防护服。 | Body protection: | Wear appropriate protective clothing. |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 8.2 | 8.2 控制参数： | 根据EC指令2006/121/EG,无可用的接触限值信息 | 8.2 Control parameters: | No exposure limit information is available under EC Directive 2006/121/EC. |

### 第 9 节：9.物理和化学特性

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 9. 物理和化学特性 | *(Merged)* | 9. Physical and Chemical Properties |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.1 | 外 观： | 透明装液体 | Appearance: | 透明装液体 |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.2 | 嗅觉阀值： | 无数据 | Odor threshold: | No data available |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.3 | pH值： | 7-9 （按1:10的比例用水稀释） | pH: | 7-9 (diluted with water at a ratio of 1:10) |
| 4 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.4 | 初沸点： | 约120℃ | Initial boiling point: | 约120°C |
| 5 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.5 | 闪点： | 63℃ | Flash point: | 63°C |
| 6 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.6 | 蒸发速率： | 无数据 | Evaporation rate: | No data available |
| 7 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.7 | 可燃性（固态、气态）： | 不适用 | Flammability (solid, gas): | Not applicable |
| 8 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.8 | 燃烧值： | 不适用 | Combustion value: | Not applicable |
| 9 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.9 | 相对蒸气密度： | 无数据 | Relative vapor density: | No data available |
| 10 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.10 | 相对密度： | 约1.06 g/cm3 | Relative density: | Approx. 1.06 g/cm³ |
| 11 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.11 | 水溶性： | 可混溶 | Water solubility: | Miscible |
| 12 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.12 | 表面张力： | 无数据 | Surface tension: | No data available |
| 13 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.13 | 辛醇/水分配系数的对数值： | 无数据 | Log Kow (octanol/water partition coefficient): | No data available |
| 14 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.14 | 自燃温度： | 不适用 | Auto-ignition temperature: | Not applicable |
| 15 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.15 | 引燃温度： | 无数据 | Ignition temperature: | No data available |
| 16 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.17 | 动力粘度： | 5000-20000 mPa.s（25℃） | Dynamic viscosity: | 5000-20000 mPa·s (25°C) |
| 17 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.18 | 固体含量： | 50±2% | Solid content: | 50±2% |
| 18 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 9.19 | 其他信息： | 上述数据非产品指标，产品指标请参见产品技术信息表。 | Other information: | The above data are not product specifications. For specifications, please refer to the technical data sheet. |

### 第 10 节：10.稳定性和反应性

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 10.稳定性和反应性 | *(Merged)* | 10. Stability and Reactivity |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 10.1 | 化学稳定性： | 根据规范使用，不会发生分解。 | 10.1 Chemical stability: | No decomposition if used according to specifications. |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 10.2 | 危险分解产物： | 在热分解过程中生成易燃有害气体。 | 10.2 Hazardous decomposition products: | Flammable and harmful gases are formed during thermal decomposition. |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 10.3 | 可能的危害反应： | 正确储存或操作时，无危害反应。 | 10.3 Hazardous reactions: | No hazardous reactions when stored or handled properly. |

### 第 11 节：11.毒性资料

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 11.毒性资料 | *(Merged)* | 11. Toxicological Information |
| 1 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 该产品无可用的毒理学研究。 | *(Merged)* | No toxicological studies are available on the product. |
| 2 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 下面是这些成分的毒理学数据。 | *(Merged)* | The following is toxicological data for these ingredients: |

**通栏合并大纲正文 (`colSpan=2`, 行 3)**：

| 段落行 | 层级角色 | 缩进/粗细 | 通栏合并正文 (CN, Col 0..1) | 通栏合并正文 (EN, Col 0..1) |
| :---: | :--- | :---: | :--- | :--- |
| L1 | `COMPONENT_HEADER` | 标签加粗 | 水溶性羟基聚丙烯酸酯 | Hydroxy acrylic polymer |
| L2 | `ENDPOINT_KV` | 标签加粗 | 毒性：无资料 | 毒性:无资料 |
| L3 | `ENDPOINT_KV` | 标签加粗 | 刺激性：无资料 | 刺激性:无资料 |
| L4 | `COMPONENT_HEADER` | 标签加粗 | 乙二醇丁醚： | 乙二醇丁醚: |
| L5 | `ENDPOINT_KV` | 标签加粗 | 毒性：经皮（鼠）LD50：＞2000 mg/kg | 毒性:经皮 (鼠)LD50:>2000 mg/kg |
| L6 | `ENDPOINT_KV` | 标签加粗 | 吸入（鼠）LD50：＞1997.718 mg/l/8hE | 吸入 (鼠)LD50:>1997.718 mg/l/8hE |
| L7 | `ENDPOINT_KV` | 标签加粗 | 经口（鼠）LD50：＞2000 mg/kg | 经口 (鼠)LD50:>2000 mg/kg |
| L8 | `ENDPOINT_KV` | 标签加粗 | 刺激性：无资料 | 刺激性:无资料 |

### 第 12 节：12.生态信息

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 12.生态信息 | *(Merged)* | 12. Ecological Information |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 12.1 | 生态毒性： | 该产品无可用的生态毒理学研究。禁止排入下水道，废水或土壤中。 | 12.1 Ecotoxicity: | No ecotoxicological studies are available on this product. Do not discharge into drains, wastewater, or soil. |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 12.2 | 持久性和降解性： | 该产品不易生物降解。 | 12.2 Persistence & degradability: | This product is not readily biodegradable. |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 12.3 | 其他： | 根据生态毒理学资料，该产品被划分为对鱼类和水蚤无害类。 | Other: | Based on ecotoxicological data, this product is classified as harmless to fish and Daphnia. |

### 第 13 节：13.处理注意事项

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 13. 处理注意事项 | *(Merged)* | 13. Disposal Considerations |
| 1 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 必需遵守适用的国标、国家或当地法规进行废弃。 | *(Merged)* | Dispose of in accordance with applicable national standards and national or local regulations. |
| 2 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 在欧盟领域内废弃，应根据欧洲废弃物分类（EWC）的适当法规。 | *(Merged)* | Within the EU, dispose of in accordance with the European Waste Catalogue (EWC) regulations. |
| 3 | 双列 (`Col 0` \| `Col 1`) | `无序号键值对` | — | 处理方法： | 尽可能将容器倒空（例如经倾倒，刮擦或排干直至“滴干”） ↵ 可根据化学工业现存的回收方案送往适当的收集点处理。 ↵ 容器应按照国家法令和环境相关法规进行回收。 ↵ 不能将废弃物通过废水排放。 | Disposal methods: | Empty containers as completely as possible (e. g., by pouring, scraping, or draining until 'drip-free'). ↵ May be disposed of at appropriate collection points according to existing chemical industry recycling schemes. ↵ Containers should be recycled in accordance with national decrees and environmental regulations. ↵ Do not discharge waste into wastewater. |

### 第 14 节：14.运输信息

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 14. 运输信息 | *(Merged)* | 14. Transport Information |
| 1 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 14.1 | 公路和铁路运输： | 非危险品陆运输方式，符合ADG准则。 | 14.1 Road and rail transport: | Not classified as dangerous goods for land transport, in accordance with the ADG Code. |
| 2 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 14.2 | 海上运输： | 非危险品海运方式，符合IMDG准则。 | 14.2 Maritime transport: | Not classified as dangerous goods for sea transport, in accordance with IMDG regulations. |
| 3 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 14.3 | 空运： | 非危险品运输方式，符合IATA准则。 | 14.3 Air transport: | Not classified as dangerous goods for air transport, in accordance with IATA regulations. |
| 4 | 双列 (`Col 0` \| `Col 1`) | `序号键值对` | 14.4 | 用户特殊注意事项： | 非危险货物。 ↵ 温度不可高于+50℃，温度不可低于－5℃。 ↵ 远离食物、酸和碱。 | 14.4 User precautions: | Not classified as dangerous goods. Temperature must not exceed +50°C and must not fall below -5°C. ↵ Keep away from food, acids and bases. |

### 第 15 节：15.法规信息

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 15. 法规信息 | *(Merged)* | 15. Regulatory Information |
| 1 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 物质或混合物的相关安全、健康和环保法律法规 | *(Merged)* | Relevant safety, health and environmental regulations for the substance or mixture. |
| 2 | 通栏合并 (`colSpan=2`) | `无序号键值对` | — | *(通栏合并)* | 其它的规定： | *(Merged)* | Other provisions: |
| 3 | 通栏合并 (`colSpan=2`) | `无序号键值对` | — | *(通栏合并)* | 符合下列法规要求： | *(Merged)* | Complies with the following regulatory requirements: |
| 4 | 通栏合并 (`colSpan=2`) | `法规条款行` | — | *(通栏合并)* | 危险化学品安全管理条例，国务院令344号 | *(Merged)* | Regulations on the Safety Management of Hazardous Chemicals, State Council Decree No. 344. |
| 5 | 通栏合并 (`colSpan=2`) | `法规条款行` | — | *(通栏合并)* | GB/T 16483-2008 化学品安全技术说明书内容和项目顺序 | *(Merged)* | GB/T 16483-2008 Safety data sheet for chemical products - Content and order of sections. |
| 6 | 通栏合并 (`colSpan=2`) | `法规条款行` | — | *(通栏合并)* | GB 13690-2009 化学品分类和危险性公示通则 | *(Merged)* | GB 13690-2009 General rules for classification and hazard communication of chemicals. |
| 7 | 通栏合并 (`colSpan=2`) | `法规条款行` | — | *(通栏合并)* | GB 20576- GB20598 化学品分类，警示标签和警示性说明安全规范 | *(Merged)* | GB 20576-GB 20598 Safety rules for classification, precautionary labelling and precautionary statements of chemicals. |

### 第 16 节：16.其他信息

| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |
| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |
| 0 | 通栏合并 (`colSpan=2`) | `章节主标题` | — | *(通栏合并)* | 16. 其他信息 | *(Merged)* | 16. Other Information |
| 1 | 通栏合并 (`colSpan=2`) | `通栏说明行` | — | *(通栏合并)* | 就我们所掌握的知识信息，截止本安全技术说明书发布之日，它提供的资料是正确的。所提供的信息仅仅作为安全处理，使用，生产，储存，运输，处置和排放的指导书，而不是一份担保或品质说明书。本资料只针对所指定的具体物料，而对这种物料与其它物料混合使用或在其它制程中使用的情况，则未必有效（除非在文本中有特别说明）。 | *(Merged)* | To the best of our knowledge, the information provided herein is accurate as of the date of publication of this SDS. The information is intended solely as a guide for safe handling, use, processing, storage, transportation, disposal, and release, and is not to be considered a warranty or quality specification. This information relates only to the specific material designated and may not be valid for such material used in combination with any other materials or in any other process, unless otherwise specified in the text. |