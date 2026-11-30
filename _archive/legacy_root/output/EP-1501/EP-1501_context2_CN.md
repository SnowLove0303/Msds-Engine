# Context 2 数据资产与编辑器写入意图清单: EP-1501 (CN)

> **生成机制**: 匹配引擎拓扑映射 + Agent 全局/局部规范二次打磨 (Ps-openspec)
> **产品型号**: EP-1501 | **语言版本**: CN | **GHS属性**: 危险化学品
> **生成时间**: 2026-11-13T02:30:43.137Z

---

### 第1部分 化学品及企业标识 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `1.1_product_name` | 中文名称 | 水性环氧乳液 | `CHILD_LABEL` | `source_grounded` |
| `1.1_model_code` | 产品型号 | EP-1501 | `CHILD_LABEL` | `source_grounded` |
| `1.1_recommended_use` | 推荐用途 | 工业涂料用树脂 | `CHILD_LABEL` | `source_grounded` |
| `1.2_company_name` | 制造商/供应商名称 | 广州市冠志新材料科技有限公司 | `CHILD_LABEL` | `source_grounded` |
| `1.2_emergency_phone` | 应急咨询电话 | 020-82001201 | `CHILD_LABEL` | `source_grounded` |

### 第2部分 危险性概述 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `2.1_ghs_classification` | GHS危险性类别 |  | `CHILD_LABEL` | `source_grounded` |
| `2.2_hazard_statements` | 危险性说明 | [object Object]；[object Object] | `CHILD_LABEL` | `source_grounded` |
| `2.2_precautionary_statements` | 防范说明 | [object Object]；[object Object] | `CHILD_LABEL` | `source_grounded` |

### 第3部分 成分/组成信息 (排版网格: MULTI_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `3.1_chemical_nature` | 物质/混合物 | 混合物 | `HEADER` | `template_grounded` |
| `3.2_component_1` | 改性环氧聚合物 | CAS: 商业机密 \| 浓度: 55-65 | `VALUE` | `source_grounded` |
| `3.2_component_2` | 水 | CAS: 7732-18-5 \| 浓度: 35-45 | `VALUE` | `source_grounded` |

### 第4部分 急救措施 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `4.1_title` | title | 4.急救措施 | `CHILD_LABEL` | `source_grounded` |

### 第5部分 消防措施 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `5.1_title` | title | 5.消防措施 | `CHILD_LABEL` | `source_grounded` |

### 第6部分 泄漏应急处理 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `6.1_title` | title | 6.意外泄漏措施 | `CHILD_LABEL` | `source_grounded` |

### 第7部分 操作处置与储存 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `7.1_title` | title | 7.操作和储存 | `CHILD_LABEL` | `source_grounded` |

### 第8部分 接触控制/个体防护 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `8.1_control_parameters` | 控制参数 | 未制定职业接触限值。 | `PARENT_LABEL` | `source_grounded` |
| `8.2_engineering_controls` | 工程控制 | 作业场所应保持良好通风。 | `CHILD_LABEL` | `source_grounded` |
| `8.2_personal_protection` | 个体防护装备 | 佩戴防渗透化学品手套。 | `CHILD_LABEL` | `source_grounded` |

### 第9部分 理化特性 (排版网格: TWO_COLUMN)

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

### 第10部分 稳定性和反应性 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `10.1_title` | title | 10.稳定性和反应性 | `CHILD_LABEL` | `source_grounded` |

### 第11部分 毒理学信息 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `11.1_acute_toxicity` | 急性毒性 | 经口 LD50 > 5000 mg/kg（大鼠，基于成分评估）。 | `CHILD_LABEL` | `source_grounded` |
| `11.1_skin_corrosion` | 皮肤腐蚀/刺激 | 无刺激性（基于成分评估）。 | `CHILD_LABEL` | `source_grounded` |
| `11.1_serious_eye_damage` | 严重眼睛损伤/刺激 | 可能引起轻微暂时性眼刺激。 | `CHILD_LABEL` | `source_grounded` |

### 第12部分 生态学信息 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `12.1_ecotoxicity` | 生态毒性 | 未见水生生物毒性数据。 | `CHILD_LABEL` | `source_grounded` |
| `12.2_persistence_degradability` | 持久性和降解性 | 部分成分在环境中可生物降解。 | `CHILD_LABEL` | `source_grounded` |

### 第13部分 废弃处置 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `13.1_title` | title | 13.处理注意事项 | `CHILD_LABEL` | `source_grounded` |

### 第14部分 运输信息 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `14.1_un_number` | 联合国编号(UN号) | — | `CHILD_LABEL` | `source_grounded` |
| `14.2_shipping_name` | 联合国运输名称 | — | `CHILD_LABEL` | `source_grounded` |
| `14.3_transport_hazard_class` | 运输危险类别 | — | `CHILD_LABEL` | `source_grounded` |
| `14.4_packing_group` | 包装类别 | — | `CHILD_LABEL` | `source_grounded` |

### 第15部分 法规信息 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `15.1_title` | title | 15.法规信息 | `CHILD_LABEL` | `source_grounded` |

### 第16部分 其他信息 (排版网格: TWO_COLUMN)

| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |
| :--- | :--- | :--- | :--- | :--- |
| `16.1_title` | title | 16.其他信息 | `CHILD_LABEL` | `source_grounded` |

