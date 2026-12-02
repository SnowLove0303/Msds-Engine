# Proposal: 构建 `01-2 / 02-2 / 06-3` 源文件与重写产出物内容及参数对照库

## 1. 背景与目标
在 `算法训练材料` 中，大类 `01-2`（HPU，6 型号）、`02-2`（PA，14 型号）、`06-3`（OS，5 型号）共 25 个型号的源文件与重写版产物均已通过验收。为系统性提炼**内容治理方法（L2 通用规则 vs L1 用户策略）**与**拓扑排版参数规律**，需构建持久化、可查询的「源文件 + 重写产出物（CN/EN）」内容与参数对照库，并基于全量 25 型号产出量化分析报告，指导通用层优化。

## 2. 核心设计（含双清单）
- **持久化存储**：在 `web/data/benchmark_corpus.db`（SQLite）建立标准化对照库，包含：
  - `corpus_models`：25 个型号的元数据与源/产物路径索引；
  - `corpus_documents`：源文档与重写产出物（CN/EN，冠志/国彩）的文档级拓扑画像（`docDefaults`、`typographyProfile`、`completenessCheck`）；
  - `corpus_section_pairs`：源章节与产物章节（1–16 节）逐节对齐记录；
  - `corpus_row_diffs`：逐行/逐段内容转换动作（`EXACT_KEEP`、`SPLIT_KV`、`MERGE_PARAS`、`BREAK_P_CODES`、`NORMALIZE_PUNCT`、`ADD_MISSING`、`PRUNE` 等）+ **源/产物完整拓扑参数对比**（`gridType`、`indentDxa`、`hangingDxa`、`tabStops`、`bold`、`font`、`sz`、`lineSpacing`、`lineRule`、`vAlign`）。
- **分析产出**：生成基于 25 型号实测数据的量化分析报告（涵盖 Section 2 结构/P值对齐规律、四位数序号与短序号制表位宽度规律、杂乱源文件清洗动作频次、L2 通用层 vs L1 用户策略优化建议）。

### 拟变范围清单（因果角色）
| 文件路径 | 因果角色 | 变更目的 |
| :--- | :--- | :--- |
| `web/scripts/build_benchmark_corpus.mjs` | 新增独立构建与分析脚本 | 扫描 `01-2/02-2/06-3` 25 型号，复用既有识别器抽取内容与参数并写入 `web/data/benchmark_corpus.db` 与分析报告 |
| `web/data/benchmark_corpus.db` | 新增对照库持久化文件 | 存储 25 型号源文件与重写产物的内容及拓扑参数对照数据 |
| `web/data/benchmark_corpus_analysis.md` | 新增量化分析报告 | 汇总内容处理动作分布、参数规律及通用层优化建议 |

### 保持现状承诺
- **不修改任何现有业务运行源码**（`web/src/*.js`、`web/src/api-server.mjs`、`web/data/user_config.db`、`web/data/msds_repo.db` 均保持只读不改）。
- 不改动 `算法训练材料/` 下任何原始文件或重写产出物。
