# Design: 内容与参数对照库构建及分析流水线

## 1. 架构定位
纯只读抽取 + 独立 SQLite 存储，完全隔离于现网业务代码：
- **输入**：`算法训练材料/源文件材料/{01-2,02-2,06-3}` 与 `算法训练材料/TDS MSDS 重写版/Word/{01-2,02-2,06-3}`
- **解析复用**：
  - `.doc` 转 `.docx`：复用 `normalizeWordBufferToDocx`（`web/src/pdf-converter.js`）
  - 章节与文本语义：复用 `recognizeSourceDocx`（`web/src/msds-source-semantic-adapter.js`）
  - 9 层拓扑与段落参数：复用 `recognizeTemplateTopology`（`web/src/template-topology-recognizer.js`）
- **输出**：
  - `web/data/benchmark_corpus.db`（SQLite）
  - `web/data/benchmark_corpus_analysis.md`（量化分析报告）

## 2. 数据库表结构 (`web/data/benchmark_corpus.db`)
1. `corpus_models(model_code PRIMARY KEY, category_code, category_name, source_path, source_kind, cn_guanzhi_path, en_guanzhi_path, cn_guocai_path, en_guocai_path, created_at)`
2. `corpus_documents(doc_id PRIMARY KEY, model_code, doc_role, language, entity, file_path, sections_count, doc_defaults_json, typography_profile_json, completeness_json)`
3. `corpus_section_pairs(id PRIMARY KEY, model_code, target_role, section_number, src_layout, tgt_layout, src_rows_count, tgt_rows_count, diff_summary_json)`
4. `corpus_row_diffs(id PRIMARY KEY, model_code, target_role, section_number, src_row_index, tgt_row_index, seq_no, transform_action, src_text, tgt_text, src_params_json, tgt_params_json)`

## 3. 行对齐与转换动作判定
在每一节内，优先按**规范序号**（`1.1`, `2.3`, `11.10` 等）对齐，其次按**去标点归一化标签**对齐，再次按行内语义包含/相似度对齐，未对齐项显式标记为 `PRUNED_OR_MIGRATED` 或 `ADDED_IN_DELIVERABLE`。
每条对齐记录计算结构化动作标记（如 `EXACT_KEEP`、`SPLIT_SINGLE_COL_KV`、`FORMAT_COLON_OR_SPACE`、`PARAGRAPH_SPLIT`、`BREAK_P_CODES`、`MULTI_COL_ALIGN`、`REWRITE_TEXT`），并保留完整 `src_params_json` 与 `tgt_params_json`。
