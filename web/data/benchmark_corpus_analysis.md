# 全量已验收型号「源文件 vs 交付物」内容治理与结构对照分析报告

- **入库型号数**：62 个（覆盖 11 个产品大类）
- **数据库路径**：`web/data/benchmark_corpus.db`

## 0. 大类覆盖清单
| 大类编码 | 大类名称 | 型号数 |
| :--- | :--- | ---: |
| 01-1 | 单组份水性聚氨酯树脂 PU | 8 |
| 01-2 | 水性羟基聚氨酯树脂 HPU | 6 |
| 02-1 | 单组份水性丙烯酸乳液 PA | 9 |
| 02-2 | 水性羟基丙烯酸乳液 PA | 14 |
| 02-4 | 水溶性丙烯酸树脂 PA | 6 |
| 04-1 | 水性环氧树脂 EP | 5 |
| 04-2 | 水性环氧固化剂 EC | 5 |
| 06-1 | 水分散型异氰酸酯固化剂 OS | 1 |
| 06-2 | 水性封闭型异氰酸酯固化剂 BL | 1 |
| 06-3 | 水性聚碳化二亚胺交联剂 OS | 5 |
| 07 | 水性助剂 OS等 | 2 |

## 1. 全量内容转换动作统计
| 目标角色 | 转换动作 | 行数 |
| :--- | :--- | ---: |
| cn_guanzhi | EXACT_KEEP | 2384 |
| cn_guanzhi | FORMAT_COLON_OR_SPACE | 2076 |
| cn_guanzhi | REWRITE_OR_TRANSLATE | 1388 |
| cn_guanzhi | PRUNED_OR_MIGRATED | 1370 |
| cn_guanzhi | ADDED_IN_DELIVERABLE | 783 |
| cn_guanzhi | GRID_COLS_RESTRUCTURE | 412 |
| cn_guanzhi | FOLD_PARAGRAPHS | 56 |
| cn_guanzhi | EXPAND_PARAGRAPHS | 38 |
| cn_guanzhi | SYMBOL_UNIT_NORM | 32 |
| cn_guanzhi | TYPO_OR_SPACE_CLEAN | 25 |
| cn_guanzhi | STRIP_DUP_LABEL_PREFIX | 6 |
| cn_guocai | EXACT_KEEP | 2197 |
| cn_guocai | FORMAT_COLON_OR_SPACE | 2076 |
| cn_guocai | REWRITE_OR_TRANSLATE | 1575 |
| cn_guocai | PRUNED_OR_MIGRATED | 1370 |
| cn_guocai | ADDED_IN_DELIVERABLE | 783 |
| cn_guocai | GRID_COLS_RESTRUCTURE | 412 |
| cn_guocai | FOLD_PARAGRAPHS | 56 |
| cn_guocai | EXPAND_PARAGRAPHS | 38 |
| cn_guocai | SYMBOL_UNIT_NORM | 32 |
| cn_guocai | TYPO_OR_SPACE_CLEAN | 25 |
| cn_guocai | STRIP_DUP_LABEL_PREFIX | 6 |
| en_guanzhi | REWRITE_OR_TRANSLATE | 4624 |
| en_guanzhi | PRUNED_OR_MIGRATED | 2606 |
| en_guanzhi | ADDED_IN_DELIVERABLE | 1941 |
| en_guanzhi | GRID_COLS_RESTRUCTURE | 288 |
| en_guanzhi | SYMBOL_UNIT_NORM | 108 |
| en_guanzhi | FOLD_PARAGRAPHS | 53 |
| en_guanzhi | TYPO_OR_SPACE_CLEAN | 34 |
| en_guanzhi | EXPAND_PARAGRAPHS | 30 |
| en_guanzhi | FORMAT_COLON_OR_SPACE | 22 |
| en_guanzhi | EXACT_KEEP | 22 |
| en_guocai | REWRITE_OR_TRANSLATE | 4621 |
| en_guocai | PRUNED_OR_MIGRATED | 2599 |
| en_guocai | ADDED_IN_DELIVERABLE | 1930 |
| en_guocai | GRID_COLS_RESTRUCTURE | 288 |
| en_guocai | SYMBOL_UNIT_NORM | 109 |
| en_guocai | FOLD_PARAGRAPHS | 53 |
| en_guocai | TYPO_OR_SPACE_CLEAN | 34 |
| en_guocai | EXPAND_PARAGRAPHS | 33 |
| en_guocai | FORMAT_COLON_OR_SPACE | 28 |
| en_guocai | EXACT_KEEP | 22 |

## 2. 重点内容清洗模式实测 (`CN_GUANZHI`)
| 内容治理模式 | 命中行数 | 典型案例 (`源文件 -> 交付物`) |
| :--- | ---: | :--- |
| `DOT_SEQ_NORMALIZED` | 714 | PU-202C S4: `4.1.一般措施： \| 立即脱掉所有被污染的衣物。` → `4.1	一般措施： \| 立即脱掉所有被污染的衣物。` |
| `SYMBOL_UNIT_NORM` | 58 | PU-202C S8: `氟化橡胶 –FKM:厚度≧0.4mm；穿透时间≧480min.` → `氟化橡胶 –FKM： \| 厚度≥0.4 mm；穿透时间≥480 min` |
| `STRIP_GARBAGE_SEQ_PREFIX` | 42 | PU-2346A S1: `v1.物料及供应商标识` → `1.物料及供应商标识` |
| `DEDUPE_OR_SPLIT_GLUED_TEXT` | 24 | PU-1008 S2: `象形图： \| 无危险的象形图警示性说明：可能引起轻微的皮肤刺激；可能引起眼睛刺激、发红、流` → `象形图： \| 无` |
| `HANZI_INTERNAL_SPACE_CLEAN` | 22 | PU-1008 S3: `3.2 成分化学品名称 CAS 编号 含量%（w/w）` → `3.2	成分：` |
| `TYPO_NORMALIZED` | 14 | PU-1008 S9: `9.2 嗅觉阀值： \| 无数据` → `9.2	嗅觉阈值： \| 无数据` |
| `STRIP_DUP_LABEL_PREFIX` | 6 | PU-202C S8: `手部防护： 	喷涂过程中要求有呼吸防护设备。 \| 建议戴上防护手套。` → `手部防护： \| 建议戴上防护手套。` |

## 3. 行数重塑幅度最大的章节（拆分 / 合并 / 剪枝实证 Top 25）
| 型号 | 节 | 源行数 | 交付行数 | 变化幅度 |
| :--- | :---: | ---: | ---: | ---: |
| PA-4840 | S11 | 103 | 19 | -84 |
| PU-2346A | S11 | 93 | 19 | -74 |
| PU-6088E | S11 | 88 | 18 | -70 |
| HPU-7651 | S11 | 88 | 18 | -70 |
| HPU-7660 | S11 | 88 | 18 | -70 |
| HPU-7700 | S11 | 88 | 18 | -70 |
| HPU-7710 | S11 | 88 | 18 | -70 |
| HPU-7711A | S11 | 88 | 18 | -70 |
| HPU-7790 | S11 | 88 | 18 | -70 |
| PU-6013Bio | S11 | 88 | 19 | -69 |
| PU-218A | S2 | 39 | 12 | -27 |
| PU-2346A | S2 | 23 | 9 | -14 |
| PA-4772 | S8 | 2 | 13 | +11 |
| PA-4862 | S8 | 2 | 12 | +10 |
| PA-4864 | S8 | 2 | 12 | +10 |
| PA-4902 | S11 | 2 | 10 | +8 |
| PA-3653 | S8 | 5 | 12 | +7 |
| PA-3654 | S8 | 5 | 12 | +7 |
| PU-1008 | S2 | 29 | 35 | +6 |
| PA-3653 | S15 | 5 | 11 | +6 |
| PA-4862 | S9 | 15 | 21 | +6 |
| PA-4864 | S9 | 15 | 21 | +6 |
| PA-4772 | S9 | 15 | 20 | +5 |
| PA-4910 | S2 | 44 | 49 | +5 |
| PA-4911 | S2 | 44 | 49 | +5 |

## 4. 序号长度与制表位/悬挂缩进 (`tabStops` / `hangingDxa`) 参数分布
| 序号长度分档 | 实际参数组合 | 命中行数 |
| :--- | :--- | ---: |
| `3-char(e.g.9.1)|tab=|hang=0|ind=0` | 1919 |
| `4-char(e.g.9.10/11.1)|tab=|hang=0|ind=0` | 1580 |
| `5+char(e.g.11.10)|tab=|hang=0|ind=0` | 76 |

## 5. Section 2 容器拓扑分布（仅供对照统计，不强求历史旧件对齐新标准）
| 源 Section 2 布局 | 产物 Section 2 布局 | 型号数 |
| :--- | :--- | ---: |
| null | FULL_WIDTH_OUTLINE | 2 |
| FULL_WIDTH_OUTLINE | FULL_WIDTH_OUTLINE | 59 |
| HYBRID | FULL_WIDTH_OUTLINE | 1 |

### 样本 `BEK-750` Section 2 行摘要
| rIdx | cols | paraCount | bold | indent / hang / tab | 内容摘要 |
| ---: | ---: | ---: | :--- | :--- | :--- |
| 0 | 1 | 1 | true | 0/0/[] | 2.危险性概述 |
| 1 | 1 | 5 | true | 0/0/[] | 2.1 物质或混合物的分类 |
| 2 | - | 1 | false | 0/0/[] | GHS分类： \| 根据GHS不属于危险物 |
| 3 | - | 1 | false | 0/0/[] | GHS象形图： \| 根据GHS不属于危险物 |

## 6. 单列拆双列 KV 样本 (`SPLIT_SINGLE_COL_KV`)
- 本批样本中单列硬换行拆双列未单独计入 `SPLIT_SINGLE_COL_KV`，更多表现为 `UNPACK_MULTILINE_TABLE` 与结构拆分。