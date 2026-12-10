# benchmark-corpus Specification

## Purpose
Govern paired ingestion of canonical 01-2, 02-2, and 06-3 MSDS sources and rewritten deliverables into `benchmark_corpus.db` to collect full 16-section content and OOXML topology telemetry for data-driven L1/L2 improvement analysis.

## Requirements

### Requirement: 1:1 源文档与已验收产物配对索引
系统 MUST 支持通过可配置全量清单（`--manifest`）或默认目录配置，覆盖全部已验收产品大类（`01-1`, `01-2`, `02-1`, `02-2`, `02-4`, `04-1`, `04-2`, `06-1`, `06-2`, `06-3`, `07` 等 11 类共 62 个型号）建立 1:1 源文档与最新 4 变体产物索引（并保留原有 `_源文件留存.docx` > `*.docx` > `*.doc` 源文档优先序），严格执行非字母数字精确型号边界匹配、排除 `旧版`/`源文件留存`/`测试` 子目录与临时锁文件，并在同型号多目录存在完整 4 变体时以最新修改时间（`mtime`）选定权威版本（如 `PU-1004`、`PU-1008`、`PU-218A` 等）；源文档支持 `.docx`/`.doc`/`.pdf` 统一经 `normalizeWordBufferToDocx` 归一化解析。

#### Scenario: 存在 `_源文件留存.docx` 与普通 `.doc/.docx` 并存时
- **WHEN** `PA-4000` 同时存在 `PA-4000 msds_CN 冠志.doc`、`PA-4000 msds_CN 冠志.docx`、`PA-4000 msds_CN 冠志_源文件留存.docx`
- **THEN** 优先选择 `PA-4000 msds_CN 冠志_源文件留存.docx` 作为源文档，其余候选路径记录于备选列表，不重复入库。

#### Scenario: 精确型号边界与多目录最新时间选型（含未归档及前缀近似型号）
- **WHEN** 磁盘同时存在 `PU-6088` 与 `PU-6088E`、`OS-8503` 与 `OS-8503DMM`（mtime 更新），且 `PU-218A` 在 `MSDS_Studio_Agent_Test_Kit/output/PU-218A` 存在比 `TDS MSDS 重写版` 更新的完整 4 变体，`PU-1004`/`PU-1008` 分别位于 `test-outputs/pu-1004-blind` 与 `output/PU-1008`
- **THEN** 解析器 MUST 各自独立精准匹配到自身型号（零跨型号前缀串扰），自动忽略 `旧版*` 并按最新完整 4 变体 `mtime` 锁定唯一权威路径。

---

### Requirement: 逐节逐行内容与拓扑参数全量采集
系统 MUST 复用 `normalizeWordBufferToDocx`、`recognizeSourceDocx` 与 `recognizeTemplateTopology` 对全量 62 个型号的源文档与已验收交付物提取 1–16 节内容及转换特征，支持 `--allRoles` 扫描全四变体（CN/EN × 冠志/国彩）并将细粒度内容清洗模式（`SPLIT_SINGLE_COL_KV`、单格多行拆表、粘连/重复标签前缀剥离、内嵌 KV 拆解、PDF/DOC 提取噪音修复、跨行合并、空值/废止条款处置与双语译文配对）写入 `web/data/benchmark_corpus.db`，且不得因历史已验收文件拓扑不符合新标准而中断采集。

#### Scenario: 源文档单列杂乱格拆分为产物双列 KV
- **WHEN** 源文档某行仅 1 列且内容为 `标签：\n值`（如 S12 `其他：\r\n无数据资料。`），产物对应行变为 2 列 KV
- **THEN** 对照库记录转换动作 `SPLIT_SINGLE_COL_KV`，并同时保存源参数（`cols=1, bold=false`）与产物参数（`cols=2, c0.bold=true, c1.bold=false`）。

#### Scenario: 全量 62 型号跨格式（.doc/.pdf/.docx）内容对照采集
- **WHEN** `build_benchmark_corpus.mjs --manifest web/data/accepted_corpus_manifest.json` 运行于包含 `.pdf`（`PU-1008`）、`.doc`（`PU-1004`、`PA-4853`、`PA-4910`、`PA-4911`、`PA-4913`）及 `.docx` 源文件的全量 62 型号清单
- **THEN** 所有 62 个型号均成功完成源文与产物对齐并写入 `corpus_models`、`corpus_documents`、`corpus_section_pairs` 与 `corpus_row_diffs`，生成覆盖全部 11 大类内容处理模式的 `web/data/benchmark_corpus_analysis.md`。

---

### Requirement: 量化统计与通用层优化提炼报告
系统 MUST 基于 `benchmark_corpus.db` 25 个型号的真实统计结果生成 `web/data/benchmark_corpus_analysis.md`，严禁虚构或采样替代全量统计，输出：
1. 序号长度（3 位 vs 4 位如 `9.10`/`11.10`）与 `tabStops`/`hangingDxa` 的实际分布；
2. Section 2 子标签平级、P 值换行/同行处理方式、以及冒号/缩进/加粗参数分布；
3. 高频内容治理动作清单及对应「L2 通用层 vs L1 用户策略层」优化建议。

#### Scenario: 全量对照库分析报告生成
- **WHEN** `build_benchmark_corpus.mjs` 完成 25 个型号的数据库入库与参数采样统计
- **THEN** `web/data/benchmark_corpus_analysis.md` SHALL 输出完整的序号分布、S2 大纲策略及 L1/L2 分层优化建议。

### Requirement: 已验收交付物入库与基准记录隔离（`USER_ACCEPTED` vs `BENCHMARK_APPROVED`）
`scripts/ingest_benchmark_model.mjs` MUST 支持 `--manifest <json>`、`--status <status>`、`--skipExistingModels <csv>` 与 `--cacheDocs`，将 62 个已验收型号共 248 份交付物以 `status = 'USER_ACCEPTED'` 与 `ACCEPTED-<MODEL>-<VARIANT>` 主键幂等写入 `web/data/msds_repo.db` 并同步将 `.docx` 实体写入 `web/data/docs/<id>.docx`，同时完全保留既有 `BENCHMARK_APPROVED` 基准记录（`PA-4821A`）及其严格拓扑回归测试兼容性。

#### Scenario: 保留既有基准库同时使全部 252 条仓库记录支持 API/UI 预览
- **WHEN** 执行批量入库脚本导入 62 个 Notion 已验收型号并跳过 `PA-4821A` 覆写
- **THEN** `web/data/msds_repo.db` 包含 `4` 条完整保留的 `BENCHMARK_APPROVED` 记录与 `248` 条 `USER_ACCEPTED` 记录，`GET /api/msds/repo/records` 返回 252 条记录且各记录 `/docx` 预览接口返回 HTTP 200，同时 `test_golden_corpus_benchmark.mjs` 继续 100% 通过。

### Requirement: 自动化只读语料监控与规则覆盖率体检入口 (`REQ-04`)
系统 MUST 提供独立纯只读 L4 监控脚本 `web/scripts/monitor_accepted_corpus.mjs` 及统一命令 `npm run corpus:monitor`，支持通过可配置参数（`--manifest`、`--repoDb`、`--corpusDb`、`--configDb`、`--reportPath`、`--onlyDocx`、`--limit`、`--json`、`--maxErrorModels`、`--maxRedWarnings`）在不修改任何数据库或交付文档的前提下，自动化校验已验收清单文件完整度、`msds_repo.db`/`benchmark_corpus.db`/`user_config.db` 资产不变量，并对已验收源文档执行 `Context 1 -> Context 2` 全量回放，输出包含失败数、`RED_WARNING`/通用告警分布（重点追踪 `S2:PUNCTUATION_MIXED_COLON`）及高频未译词条 Top 榜单的 JSON 遥测与 Markdown 巡检报告（默认写入 `web/data/accepted_corpus_monitor_report.md`）。

#### Scenario: 一键运行只读语料监控生成结构化指标与 Markdown 报告
- **WHEN** 执行 `node web/scripts/monitor_accepted_corpus.mjs --onlyDocx --limit 5 --json` 或 `npm run corpus:monitor`
- **THEN** 命令在退出码 `0` 下返回完整 JSON 遥测并在指定工程目录生成巡检报告，全程不修改任何 SQLite 数据库记录、模板或历史交付物，且超阈值参数（如 `--maxErrorModels`）可在存在异常时精确返回非零退出码。
