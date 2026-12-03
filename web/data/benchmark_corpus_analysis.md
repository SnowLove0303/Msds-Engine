# `01-2 / 02-2 / 06-3` 内容与拓扑参数对照库量化分析报告

- **入库型号数**：25 个（`01-2` HPU 6 个、`02-2` PA 14 个、`06-3` OS 5 个）
- **数据库路径**：`web/data/benchmark_corpus.db`

## 1. 全量内容转换动作统计
| 目标角色 | 转换动作 | 行数 |
| :--- | :--- | ---: |
| cn_guanzhi | EXACT_KEEP | 927 |
| cn_guanzhi | FORMAT_COLON_OR_SPACE | 900 |
| cn_guanzhi | PRUNED_OR_MIGRATED | 621 |
| cn_guanzhi | REWRITE_OR_TRANSLATE | 527 |
| cn_guanzhi | ADDED_IN_DELIVERABLE | 216 |
| cn_guanzhi | GRID_COLS_RESTRUCTURE | 163 |
| cn_guanzhi | FOLD_PARAGRAPHS | 26 |
| cn_guanzhi | EXPAND_PARAGRAPHS | 10 |
| en_guanzhi | REWRITE_OR_TRANSLATE | 1977 |
| en_guanzhi | PRUNED_OR_MIGRATED | 1002 |
| en_guanzhi | ADDED_IN_DELIVERABLE | 545 |
| en_guanzhi | GRID_COLS_RESTRUCTURE | 137 |
| en_guanzhi | FOLD_PARAGRAPHS | 28 |
| en_guanzhi | FORMAT_COLON_OR_SPACE | 18 |
| en_guanzhi | EXPAND_PARAGRAPHS | 10 |
| en_guanzhi | EXACT_KEEP | 2 |

## 2. 序号长度与制表位/悬挂缩进 (`tabStops` / `hangingDxa`) 参数分布
| 序号长度分档 | 实际参数组合 | 命中行数 |
| :--- | ---: |
| `3-char(e.g.9.1)|tab=|hang=0|ind=0` | 775 |
| `4-char(e.g.9.10/11.1)|tab=|hang=0|ind=0` | 651 |
| `5+char(e.g.11.10)|tab=|hang=0|ind=0` | 42 |

## 3. Section 2 容器拓扑与排版规律
| 源 Section 2 布局 | 产物 Section 2 布局 | 型号数 |
| :--- | :--- | ---: |
| FULL_WIDTH_OUTLINE | FULL_WIDTH_OUTLINE | 25 |

### 标杆样本 `HPU-7651` Section 2 逐行实测参数
| rIdx | cols | paraCount | bold | indent / hang / tab | 内容摘要 |
| ---: | ---: | ---: | :--- | :--- | :--- |
| 0 | 1 | 1 | true | 0/0/[] | 2.危险性概述 |
| 1 | 1 | 7 | true | 0/0/[] | 2.1 物质或混合物的分类 |
| 2 | - | 1 | false | 0/0/[] | GHS危险性类别: | 根据GHS不属于危害化学品 |
| 3 | - | 1 | false | 0/0/[] | 2.2 标签要素 |
| 4 | - | 1 | false | 0/0/[] | GHS-象形图 |
| 5 | - | 1 | false | 0/0/[] | 根据GHS不属于危害化学品 |
| 6 | - | 1 | false | 0/0/[] | 2.3 其他危险：无适用资料。 |

## 4. 杂乱源文件「单列拆双列 KV」实测样本 (`SPLIT_SINGLE_COL_KV`)
- 本批 25 型号中未命中单列硬换行伪 KV 样本（或已在源文件层面规整）。