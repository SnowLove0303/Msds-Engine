## ADDED Requirements

### Requirement: 自动化只读语料监控与规则覆盖率体检入口 (`REQ-04`)
系统 MUST 提供独立纯只读 L4 监控脚本 `web/scripts/monitor_accepted_corpus.mjs` 及统一命令 `npm run corpus:monitor`，支持通过可配置参数（`--manifest`、`--repoDb`、`--corpusDb`、`--configDb`、`--reportPath`、`--onlyDocx`、`--limit`、`--json`、`--maxErrorModels`、`--maxRedWarnings`）在不修改任何数据库或交付文档的前提下，自动化校验已验收清单文件完整度、`msds_repo.db`/`benchmark_corpus.db`/`user_config.db` 资产不变量，并对已验收源文档执行 `Context 1 -> Context 2` 全量回放，输出包含失败数、`RED_WARNING`/通用告警分布（重点追踪 `S2:PUNCTUATION_MIXED_COLON`）及高频未译词条 Top 榜单的 JSON 遥测与 Markdown 巡检报告（默认写入 `web/data/accepted_corpus_monitor_report.md`）。

#### Scenario: 一键运行只读语料监控生成结构化指标与 Markdown 报告
- **WHEN** 执行 `node web/scripts/monitor_accepted_corpus.mjs --onlyDocx --limit 5 --json` 或 `npm run corpus:monitor`
- **THEN** 命令在退出码 `0` 下返回完整 JSON 遥测并在指定工程目录生成巡检报告，全程不修改任何 SQLite 数据库记录、模板或历史交付物，且超阈值参数（如 `--maxErrorModels`）可在存在异常时精确返回非零退出码。
