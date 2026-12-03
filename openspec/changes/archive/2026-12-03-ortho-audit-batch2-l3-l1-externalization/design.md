# Design: OrthoAudit Batch 2 — Zero-Pointer Universal Operators + Self-Describing L1 Policies

## 1. 核心架构：三步协同自动判断（零规则指向）
为杜绝“L1 每加一条新规则，执行层就要写一个 `if (l1.xxxRule)` 指向”的耦合爆炸，执行层严格遵循三步协同流：
1. **检测 L1 参数策略**：从 L1（`user_config.db` / `packs/msds-chemical-domain-pack.json`）拉取自描述策略数组 `l1Policies[]`，每条结构为 `{ id, stage, priority, match, op, params }`，同时读取 `EffectiveTopology`。
2. **与通用层自动比对**：通用引擎内置 `discoverMatchingPolicies(stage, unit, l1Policies, context)`，将当前处理单元的**拓扑特征 + 内容特征**与 `policy.match` 自动比对，产出命中列表（无需执行层知道任何业务规则名）。
3. **通用算子执行**：按 `policy.op` 分发至 `UNIVERSAL_OPERATORS`（`skip_slot`、`text_replace_and_split`、`mark_migrated`、`flat_to_table`、`inline_kv_split`、`reorder_and_merge_groups`、`append_model_if_missing`、`format_tabs_by_topology`），算子只认入参与 `EffectiveTopology`。

## 2. 三元分账与 Class A–D 边界
- **`[Engine Core]` (L2)**：`web/src/context-universal-governor.js` 提供纯通用 `matchPolicyCondition`、`discoverMatchingPolicies` 与 `UNIVERSAL_OPERATORS`（Class D 通用原语，零业务字面量）。
- **`[Pluggable Schema]` (L1)**：`web/src/packs/msds-chemical-domain-pack.json` 承载所有自描述 `l1Policies[]`（Class A/B）。
- **`[ACL]` (L3)**：`context-governor.js`、`msds-source-semantic-adapter.js`、`msds-handoff.js` 消除 `s === N`、`420/560`、`row.index >= 3`、`1..16` 与封印夹带，改为调用通用算子总线与动态拓扑参数。

## 3. Axiom 85 四维通用性论证
1. **情境剥离成立性**：剥离所有 MSDS 章节号与化工词表后，算子总线与 `l1Policies[]` 自描述匹配机制完全成立。
2. **不可外部化理由**：条件比对器与算子状态机属于通用控制流原语，无法放在 JSON 中执行。
3. **通用不变量**：零 `s === N` 分支、零 `420/560` 魔数、零显式 L1 规则名指针、零 `row.index >= 3` 截断。
4. **$\ge 2$ 正交场景**：① 标准 16 节 MSDS Parity 等价；② 在 `l1Policies[]` 新增自定义规则跑异构非 16 节 + 偏移表头（`row.index === 4`）模板，L2/L3 源码 `git diff == 0`。

## 4. 双清单（拟变范围 vs 保持现状承诺）
- **拟变范围清单**：
  1. `web/src/context-universal-governor.js`（新增通用 `discoverMatchingPolicies` 与 `UNIVERSAL_OPERATORS`）
  2. `web/src/packs/msds-chemical-domain-pack.json`（外置自描述 `l1Policies[]`）
  3. `web/src/context-governor.js`（改为调用通用算子总线 + 拓扑标尺参数）
  4. `web/src/msds-source-semantic-adapter.js`（改为消费自描述提取策略）
  5. `web/src/msds-handoff.js`（改为动态章节数与表头行定位切分）
  6. `web/scripts/lint_code_invariants.mjs`（纳管 Batch 2 三文件防回流守卫）
  7. `web/tests/test_l3_l1_externalization_parity_and_heterogeneous.mjs`（Parity + 异构零改码双测）
- **保持现状承诺清单**：
  - 本批次不修改 L4 门面层（`mcp-server.js`、`msds-api-controller.js`、`main.js`）及 `universal-editor-primitives.js`。
