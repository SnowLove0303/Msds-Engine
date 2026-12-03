# Tasks: OrthoAudit Batch 2 — Zero-Pointer Universal Operators + L1 Policies

- [x] 2.1 `[ISSUE-06]` 在 `web/src/context-universal-governor.js` 实现通用 `discoverMatchingPolicies` 与 `UNIVERSAL_OPERATORS`（零业务词、零规则指针）
- [x] 2.2 `[ISSUE-06]` 将 `context-governor.js` 与 `msds-source-semantic-adapter.js` 的具体要求事项以自描述 `l1Policies[]` 沉入 `web/src/packs/msds-chemical-domain-pack.json`
- [x] 2.3 `[ISSUE-06]` 改造 `web/src/context-governor.js`：消除 `s === 1/2/3/8/9/11`、`420/560 dxa`、封印夹带与业务角色枚举，改为三步协同算子调度
- [x] 2.4 `[ISSUE-06]` 改造 `web/src/msds-source-semantic-adapter.js`：多列表头、GHS、成分过滤、S5.3 与手部防护跨行提取改为消费自描述 L1 提取策略
- [x] 2.5 `[ISSUE-07]` 改造 `web/src/msds-handoff.js`：消除 `1..16` 与 `row.index >= 3` 硬截断，改为动态章节上限与表头行定位切分
- [x] 2.6 `[ISSUE-06, 07]` 更新 `web/scripts/lint_code_invariants.mjs` 纳管 Batch 2 三文件，新增 `web/tests/test_l3_l1_externalization_parity_and_heterogeneous.mjs` 并跑通全量验证
