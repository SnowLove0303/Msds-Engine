# benchmark-corpus Specification

## Purpose
Govern paired ingestion of canonical 01-2, 02-2, and 06-3 MSDS sources and rewritten deliverables into `benchmark_corpus.db` to collect full 16-section content and OOXML topology telemetry for data-driven L1/L2 improvement analysis.
## Requirements

### Requirement: 1:1 源文档与已验收产物配对索引
系统 MUST 扫描 `01-2`、`02-2`、`06-3` 共 25 个型号目录，仅纳入 MSDS 文档（排除 TDS 与 TRAQ 表单），并按优先序（`*_源文件留存.docx` > `*.docx` > `*.doc`）锁定唯一源文档，与 `TDS MSDS 重写版/Word` 下对应产物（`msds_CN 冠志.docx`、`msds_EN Guanzhi.docx` 等）建立 1:1 配对记录。

#### Scenario: 存在 `_源文件留存.docx` 与普通 `.doc/.docx` 并存时
- **WHEN** `PA-4000` 同时存在 `PA-4000 msds_CN 冠志.doc`、`PA-4000 msds_CN 冠志.docx`、`PA-4000 msds_CN 冠志_源文件留存.docx`
- **THEN** 优先选择 `PA-4000 msds_CN 冠志_源文件留存.docx` 作为源文档，其余候选路径记录于备选列表，不重复入库。

### Requirement: 逐节逐行内容与拓扑参数全量采集
系统 MUST 复用 `recognizeSourceDocx` 与 `recognizeTemplateTopology` 对每个配对的源文档与产出物提取 1–16 节内容及全部拓扑参数（`gridType`、`indentDxa`、`hangingDxa`、`tabStops`、`bold`、`font`、`sz`、`lineSpacing`、`lineRule`、`vAlign`），写入 `web/data/benchmark_corpus.db`。

#### Scenario: 源文档单列杂乱格拆分为产物双列 KV
- **WHEN** 源文档某行仅 1 列且内容为 `标签：\n值`（如 S12 `其他：\r\n无数据资料。`），产物对应行变为 2 列 KV
- **THEN** 对照库记录转换动作 `SPLIT_SINGLE_COL_KV`，并同时保存源参数（`cols=1, bold=false`）与产物参数（`cols=2, c0.bold=true, c1.bold=false`）。

### Requirement: 量化统计与通用层优化提炼报告
系统 MUST 基于 `benchmark_corpus.db` 25 个型号的真实统计结果生成 `web/data/benchmark_corpus_analysis.md`，严禁虚构或采样替代全量统计，输出：
1. 序号长度（3 位 vs 4 位如 `9.10`/`11.10`）与 `tabStops`/`hangingDxa` 的实际分布；
2. Section 2 子标签平级、P 值换行/同行处理方式、以及冒号/缩进/加粗参数分布；
3. 高频内容治理动作清单及对应「L2 通用层 vs L1 用户策略层」优化建议。

#### Scenario: 全量对照库分析报告生成
- **WHEN** `build_benchmark_corpus.mjs` 完成 25 个型号的数据库入库与参数采样统计
- **THEN** `web/data/benchmark_corpus_analysis.md` SHALL 输出完整的序号分布、S2 大纲策略及 L1/L2 分层优化建议。
