# 已验收历史成品规则库监控与 Context 2 实测体检报告

- **生成时间**：`2026-12-10T06:29:44.495Z`
- **清单路径**：`web/data/accepted_corpus_manifest.json`
- **回放模式**：`all-formats (docx/doc/pdf)`

## 1. 清单完整度与三库资产不变量
- 清单申报型号：**62** 个 | 物理文件缺失：**0** 处
- 交付物仓库（`msds_repo.db`）：基准 `BENCHMARK_APPROVED` = **4**，已验收 `USER_ACCEPTED` = **248**，缓存预览 DOCX = **296**
- 源-产物对照库（`benchmark_corpus.db`）：型号 = **62**，文档 = **310**，节对 = **3968**，行差分 = **36585**
- 用户策略规则库（`user_config.db`）：示例 = **11** 条，标签映射 = **93** 条，翻译记忆 = **175** 条

## 2. Context 1 -> Context 2 全量实测回放遥测
- 回放型号数：**62** | 成功：**62** | 异常：**0**
- 结构红灯（`RED_WARNING`）：**14** | 常规提示（`WARNING`）：**124**
- Section 2 混合冒号告警（`S2:PUNCTUATION_MIXED_COLON`）：**0**
- 未译条目累计（`untranslatedItems`）：**644**

### 告警与审校类型分布 Top 20
| 章节与类型 | 命中次数 |
| :--- | ---: |
| `S15:HISTORICAL_REGULATION_ADVISORY` | 65 |
| `S15:REPEALED_REGULATION_ADVISORY` | 52 |
| `S2:SEQUENCE_GAP_DETECTED` | 13 |
| `S11:COMPOUND_MULTI_KV_LINE` | 4 |
| `S2:CANDIDATE_KV_WITH_SEMICOLON` | 2 |
| `S2:UNANCHORED_MIGRATED_NOTE` | 1 |
| `S9:PUNCTUATION_MIXED_COLON` | 1 |

### 待沉淀高频未译候选词条 Top 25（仅供人工/L1 审校参考，不自动写库）
| 章节 | 原文片段 | 覆盖型号数 | 出现总次数 |
| :---: | :--- | ---: | ---: |
| S9 | No data | 3 | 15 |
| S12 | No data. | 3 | 6 |
| S2 | P260不要吸入粉尘/烟/气体/气雾/蒸气/喷雾。 | 3 | 3 |
| S2 | P264操作后彻底清洗双手。 | 3 | 3 |
| S2 | P270使用本产品时不要进食、饮水或吸烟。 | 3 | 3 |
| S2 | P271只能在室外或通风良好处使用。 | 3 | 3 |
| S2 | P304+P340如误吸入：将人转移到空气新鲜处，保持呼吸舒适体位。 | 3 | 3 |
| S2 | P305+P351+P338 如果进入眼睛：用水小心地冲洗几分钟。如简便易行，摘除隐形眼镜，继续冲洗。 | 3 | 3 |
| S2 | P308+P313如果接触到或有疑虑：求医/就诊。 | 3 | 3 |
| S2 | P337+P313如眼刺激持续不退：求医/就诊。 | 3 | 3 |
| S2 | P370+P378火灾时：使用泡沫，干粉灭火器或二氧化碳灭火。 | 3 | 3 |
| S5 | 二氧化碳（CO2），耐醇泡沫，化学干粉。大火时应用水喷洒。 | 3 | 3 |
| S11 | 在动物试验中未见致癌影响。 | 3 | 3 |
| S1 | Product use suggestions and restrictions: | 3 | 3 |
| S1 | Raw material for coatings | 3 | 3 |
| S1 | Yingde Guocai Fine Chemical Co., Ltd | 3 | 3 |
| S1 | Kaidi Industrial Park, genggukeng, Taiping Village, Baisha Town, Yingde City, Guangdong Province | 3 | 3 |
| S2 | This product is not classified as hazardous according to OSHA HazCom 2012 (29 CFR 1910.1200). | 3 | 3 |
| S3 | CAS Number | 3 | 3 |
| S4 | Not expected to cause adverse acute health effects. | 3 | 3 |
| S4 | Mistakenly taken: | 3 | 3 |
| S4 | It is forbidden to induce vomiting and medical treatment is required. | 3 | 3 |
| S4 | In case of contact, flush eyes with plenty of lukewarm water. Get medical attention if irritation develops. | 3 | 3 |
| S4 | Contact with skin: | 3 | 3 |
| S4 | If inhaled, remove to fresh air. If breathing is difficult, give oxygen. Get medical attention if irritation develops. | 3 | 3 |
