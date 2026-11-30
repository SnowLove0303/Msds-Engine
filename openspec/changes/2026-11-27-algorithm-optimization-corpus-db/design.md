# Design: `msds_optimization_corpus.db` 表结构与采集/回归闭环

## 1. 数据库 Schema（SQLite `web/data/msds_optimization_corpus.db`）
1. `specimens`：标杆型号主表（`model_code` PK, `category_code`, `source_path`, `cn_output_path`, `en_output_path`, `feature_tags_json`, `status`, `accepted_at`）
2. `raw_source_snapshots`：原材料真实 XML 结构快照（不经识别模块：`tables_count`, `sections_raw_json`, `source_sha256`, `captured_at`）
3. `recognition_snapshots`：识别与治理中间态快照（`context1_json`, `context2_summary_json`, `s2_lines_json`, `s8_structure_json`, `s11_structure_json`, `captured_at`）
4. `output_topology_snapshots`：产出 DOCX 再识别与拓扑参数快照（`variant` CN/EN, `output_sha256`, `section_metrics_json`, `topology_params_json`, `audit_summary_json`, `captured_at`）
5. `frozen_contracts`：已验收正确项冻结契约表（`contract_id` PK, `model_code`, `section_number`, `rule_key`, `assertion_type`, `expected_json`, `reason`, `is_active`）
6. `defect_incidents`：历史故障与 5-Whys 根因台账（`incident_id` PK, `model_code`, `stage`, `symptom`, `root_cause`, `fix_ref`, `regression_contract_id`, `created_at`）
7. `canonical_variant_rules`：权威同义变体规则表（`rule_id` PK, `section_number`, `category`, `canonical_value`, `variants_json`, `description`）
8. `regression_runs`：跨版本全库回归测试运行记录（`run_id` PK, `total_specimens`, `passed_count`, `failed_count`, `details_json`, `ran_at`）

## 2. 模块拆分
- `web/src/optimization-corpus-db.js`：SQLite 初始化、8 张表建表、快照读写与查询接口（Node-only，不进入浏览器 bundle）；
- `web/scripts/capture_optimization_specimen.mjs`：单型号/批量全链路快照采集与冻结契约注入脚本；
- `web/scripts/run_corpus_regression.mjs`：一键跨型号回归门禁（重跑 Context 2 + 拓扑/审计比对 + `frozen_contracts` 校验），写入 `regression_runs`；
- `web/scripts/query_optimization_corpus.mjs`：查询标本对比（Raw vs Context 1/2 vs Output）、历史故障与契约状态。
