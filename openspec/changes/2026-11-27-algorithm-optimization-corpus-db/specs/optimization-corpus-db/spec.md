# Specification: 算法优化与黄金回归标本库

## Requirement 1: 三层全链路快照采集（Raw Source / Recognition / Output Topology）
- **SHALL**: 系统必须提供确定性采集命令，对任意已验收或待排查型号，自动采集并写入三层互不混杂的快照：
  1. `raw_source_snapshots`：直接解析原始 `.docx` XML（不经过 `recognition-engine.js`），记录每节每行每格的原始文本、段落数、合并状态（`gridSpan`/`vMerge`）、原始列宽/行高、粗体/上下标与绘图节点数；
  2. `recognition_snapshots`：记录 `recognizeSourceDocx()`（Context 1）与 `governContext2()`（Context 2）的完整结构输出、范式判定与关键指标；
  3. `output_topology_snapshots`：对已产出的 CN/EN DOCX 再次运行识别与拓扑扫描，记录各节行数、角色分布、`tcW`、`trHeight`、`w:left` 缩进分布、`badWidths`、加粗异常与 PDF 页数。

## Requirement 2: 已验收正确项冻结契约（Frozen Contracts）
- **SHALL**: 系统必须支持为每个标杆型号注册多条不可退化断言（`frozen_contracts`），例如：`S11_PARADIGM`、`S8_OEL_4COL`、`S2_NON_HAZ`、`S2_SALT_EXEMPT`、`NO_CHS_TYPO`、`MODEL_CODE_PRESERVED`、`BILINGUAL_FIDELITY_PASS`。
- **WHEN**: 运行一键全库回归门禁时。
- **THEN**: 逐条校验当前算法对每个标本的产出是否 100% 满足其 `frozen_contracts`；任意一条被破坏或分类漂移，必须立即返回非 `0` 退出码并输出冲突对比。

## Requirement 3: 历史故障台账与权威变体规则库
- **SHALL**: 系统必须记录历史典型故障根因（`defect_incidents`）与权威同义变体规则（`canonical_variant_rules`），并在每次回归后写入 `regression_runs` 留痕。
