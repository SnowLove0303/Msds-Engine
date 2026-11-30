# Proposal: MSDS 算法优化与黄金回归标本库 (Optimization & Regression Corpus DB)

## 1. 背景与目标（1:1 RTM）
解决“换型号就爆发同类/变体问题、修新坏旧、已验收正确项被误归错类改动”的循环内耗，构建独立的 SQLite 工程优化数据库 `web/data/msds_optimization_corpus.db` 及配套采集/回归引擎：

| 需求编号 | 核心内容 | 对应数据层 / 能力 |
|---|---|---|
| **REQ-1** | 采集并留存 **原材料真实内容**（绕过识别模块，直接提取原始 XML 单元格/段落/合并/宽度/行高/粗体/绘图） | `specimens` + `raw_source_snapshots` |
| **REQ-2** | 采集并留存 **识别模块内容**（`Context 1` 识别结果与 `Context 2` 治理结构） | `recognition_snapshots` |
| **REQ-3** | 采集并留存 **产出内容识别结果与拓扑参数**（产出 DOCX 的再识别结构、列宽/行高/缩进/字号/加粗/PDF 页数等） | `output_topology_snapshots` |
| **REQ-4** | **补全优化体系 4 大关键支柱**：已验收黄金契约冻结 (`frozen_contracts`)、历史故障根因台账 (`defect_incidents`)、权威同义变体规则库 (`canonical_variant_rules`)、跨版本回归测试记录 (`regression_runs`) | 4 张核心治理表 + 一键回归脚本 |
| **REQ-5** | 首批入库覆盖 `01-1`、`01-2`、`02-1`、`02-2`、`02-4` 已验收代表性标杆型号（含 `PU-202C`、`PA-4862`、`PA-4840`、`PA-4902`、`PA-4910`、`PA-4913`、`PA-4914` 等），并跑通全量回归基线 | CLI 采集与回归命令退出码 `0` |

## 2. 独立库隔离原则
- 采用独立数据库文件 `web/data/msds_optimization_corpus.db`，**不入侵**业务运行库 `web/data/msds_repo.db` 与 `user_exec_logs.db`，确保生产 Web 台与 API 零风险。
