# Design: Error Log Governance & Auto-Ingestion

## 1. 数据表扩展设计 (`web/data/user_exec_logs.db` — 向后兼容保留既有表)

在保留原有 `users`、`execution_runs`、`workflow_errors`、`audit_findings` 的基础上新增两张聚合与追溯表：
1. **`error_signatures`**：
   - `error_signature TEXT PRIMARY KEY`
   - `taxonomy_code TEXT NOT NULL`（关联 `msds_optimization_corpus.db` `error_taxonomy`）
   - `phase TEXT NOT NULL`
   - `rule_id TEXT DEFAULT ''`
   - `normalized_pattern TEXT NOT NULL`
   - `occurrence_count INTEGER NOT NULL DEFAULT 1`
   - `affected_models_json TEXT NOT NULL DEFAULT '[]'`
   - `status TEXT NOT NULL DEFAULT 'OPEN'`（`OPEN | DIAGNOSED | RESOLVED | FALSE_POSITIVE`）
   - `false_positive_reason TEXT DEFAULT ''`
   - `resolution_note TEXT DEFAULT ''`
   - `first_seen_at TEXT NOT NULL`
   - `last_seen_at TEXT NOT NULL`
2. **`error_occurrences`**：
   - `id INTEGER PRIMARY KEY AUTOINCREMENT`
   - `error_signature TEXT NOT NULL`
   - `run_id TEXT DEFAULT ''`
   - `model_code TEXT DEFAULT ''`
   - `phase TEXT NOT NULL`
   - `taxonomy_code TEXT NOT NULL`
   - `raw_message TEXT NOT NULL`
   - `context_snapshot_json TEXT DEFAULT '{}'`
   - `is_regression INTEGER NOT NULL DEFAULT 0`
   - `exempted_as_false_positive INTEGER NOT NULL DEFAULT 0`
   - `created_at TEXT NOT NULL`

## 2. 跨型号去噪指纹算法 (`computeErrorSignature`)
- 先剥离型号代码（如 `PA-4840`、`PU-202C`、`HPU-7651`）、Windows/POSIX 绝对文件路径与时间戳数字，保留规则 ID（`P5_*`、`G-*`）、阶段与核心错误句式，计算 SHA-256 前 16 位作为稳定指纹。
