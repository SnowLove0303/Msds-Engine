# Context 2 数据资产与编辑器写入意图清单: EP-1501 (EN)

> **生成机制**: 匹配引擎拓扑映射 + Agent 全局/局部规范二次打磨 (Ps-openspec)
> **产品型号**: EP-1501 | **语言版本**: EN | **GHS属性**: 危险化学品
> **生成时间**: 2026-11-13T02:30:43.138Z

---

### Section 1 Chemical Product and Company Identification (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `1.1_product_name` | Product name | 水性环氧乳液 | `CHILD_LABEL` | `source_grounded` |
| `1.1_model_code` | Model code | EP-1501 | `CHILD_LABEL` | `source_grounded` |
| `1.1_recommended_use` | Recommended use | 工业涂料用树脂 | `CHILD_LABEL` | `source_grounded` |
| `1.2_company_name` | Manufacturer/Supplier | 广州市冠志新材料科技有限公司 | `CHILD_LABEL` | `source_grounded` |
| `1.2_emergency_phone` | Emergency telephone | 020-82001201 | `CHILD_LABEL` | `source_grounded` |

### Section 2 Hazards Identification (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `2.1_ghs_classification` | GHS classification |  | `CHILD_LABEL` | `source_grounded` |
| `2.2_hazard_statements` | Hazard statements | [object Object]；[object Object] | `CHILD_LABEL` | `source_grounded` |
| `2.2_precautionary_statements` | Precautionary statements | [object Object]；[object Object] | `CHILD_LABEL` | `source_grounded` |

### Section 3 Composition/Information on Ingredients (排版网格: MULTI_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `3.1_chemical_nature` | Chemical nature | Mixture | `HEADER` | `template_grounded` |
| `3.2_component_1` | Modified epoxy polymer | Trade secret | `VALUE` | `source_grounded` |
| `3.2_component_2` | Water | CAS: 7732-18-5 \| 浓度: 35-45 | `VALUE` | `source_grounded` |

### Section 4 First Aid Measures (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `4.1_title` | title | 4.急救措施 | `CHILD_LABEL` | `source_grounded` |

### Section 5 Fire Fighting Measures (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `5.1_title` | title | 5.消防措施 | `CHILD_LABEL` | `source_grounded` |

### Section 6 Accidental Release Measures (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `6.1_title` | title | 6.意外泄漏措施 | `CHILD_LABEL` | `source_grounded` |

### Section 7 Handling and Storage (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `7.1_title` | title | 7.操作和储存 | `CHILD_LABEL` | `source_grounded` |

### Section 8 Exposure Controls/Personal Protection (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `8.1_control_parameters` | Control parameters | 未制定职业接触限值。 | `PARENT_LABEL` | `source_grounded` |
| `8.2_engineering_controls` | Engineering controls | 作业场所应保持良好通风。 | `CHILD_LABEL` | `source_grounded` |
| `8.2_personal_protection` | Personal protective equipment | 佩戴防渗透化学品手套。 | `CHILD_LABEL` | `source_grounded` |

### Section 9 Physical and Chemical Properties (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `9.1_外观与性状` | 外观与性状 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.2_pH值` | pH值 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.3_熔点/凝固点` | 熔点/凝固点 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.4_初沸点和沸程` | 初沸点和沸程 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.5_闪点` | 闪点 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.6_蒸发速率` | 蒸发速率 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.7_易燃性(固体、气体)` | 易燃性(固体、气体) | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.8_燃烧上限/下限或爆炸上限/下限` | 燃烧上限/下限或爆炸上限/下限 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.9_蒸气压` | 蒸气压 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.10_蒸气密度` | 蒸气密度 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.11_相对密度(水=1)` | 相对密度(水=1) | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.12_溶解性` | 溶解性 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.13_正辛醇/水分配系数` | 正辛醇/水分配系数 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.14_自燃温度` | 自燃温度 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.15_分解温度` | 分解温度 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.16_黏度` | 黏度 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.17_爆炸特性` | 爆炸特性 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.18_氧化性` | 氧化性 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.19_固含量` | 固含量 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |
| `9.20_离子性` | 离子性 | 9. 物理和化学特性 | `CHILD_LABEL` | `source_grounded` |

### Section 10 Stability and Reactivity (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `10.1_title` | title | 10.稳定性和反应性 | `CHILD_LABEL` | `source_grounded` |

### Section 11 Toxicological Information (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `11.1_acute_toxicity` | Acute toxicity | 经口 LD50 > 5000 mg/kg（大鼠，基于成分评估）。 | `CHILD_LABEL` | `source_grounded` |
| `11.1_skin_corrosion` | Skin corrosion/irritation | 无刺激性（基于成分评估）。 | `CHILD_LABEL` | `source_grounded` |
| `11.1_serious_eye_damage` | Serious eye damage/irritation | 可能引起轻微暂时性眼刺激。 | `CHILD_LABEL` | `source_grounded` |

### Section 12 Ecological Information (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `12.1_ecotoxicity` | Ecotoxicity | 未见水生生物毒性数据。 | `CHILD_LABEL` | `source_grounded` |
| `12.2_persistence_degradability` | Persistence and degradability | 部分成分在环境中可生物降解。 | `CHILD_LABEL` | `source_grounded` |

### Section 13 Disposal Considerations (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `13.1_title` | title | 13.处理注意事项 | `CHILD_LABEL` | `source_grounded` |

### Section 14 Transport Information (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `14.1_un_number` | UN number | — | `CHILD_LABEL` | `source_grounded` |
| `14.2_shipping_name` | UN proper shipping name | — | `CHILD_LABEL` | `source_grounded` |
| `14.3_transport_hazard_class` | Transport hazard class | — | `CHILD_LABEL` | `source_grounded` |
| `14.4_packing_group` | Packing group | — | `CHILD_LABEL` | `source_grounded` |

### Section 15 Regulatory Information (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `15.1_title` | title | 15.法规信息 | `CHILD_LABEL` | `source_grounded` |

### Section 16 Other Information (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `16.1_title` | title | 16.其他信息 | `CHILD_LABEL` | `source_grounded` |

