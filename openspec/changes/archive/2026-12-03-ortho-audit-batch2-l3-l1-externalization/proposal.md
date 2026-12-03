# Change: OrthoAudit Batch 2 — L3/ACL 规则全量外置 L1（双参数驱动：拓扑参数 + 用户规定参数）

## Why
1. `web/src/context-governor.js`、`web/src/msds-source-semantic-adapter.js` 与 `web/src/msds-handoff.js` 中仍存在大量固定章节号分支（`s === 1/2/3/8/9/11`）、标尺魔数（`420/560 dxa`）、固定行号截断（`row.index >= 3`）、`1..16` 边界以及 `@ANTIGRAVITY_INVARIANT_LOCK` 封印夹带。
2. 遵循系统核心工程原则：**机械处理只消费“拓扑参数（EffectiveTopology）”与“用户规定参数（L1 用户数据/领域包）”两个外部参数，通用层零硬编码**。

## What Changes
- **`[ISSUE-06]` 外置领域规则至 L1 并算子化 `context-governor.js` & `msds-source-semantic-adapter.js`**：
  - 将 S2 错字纠偏/粘连拆解/父级补全、S3 跨节备注剥离、S8 平铺 OEL 拆表/手套拆分/`8.1-8.2` 重排权重、S1 型号追加槽位、非危跳槽、GHS 提取与手部防护跨行聚合规则全部下沉至 `web/src/packs/msds-chemical-domain-pack.json`（可被 `user_config.db` 覆盖）；
  - `context-governor.js` 消除 `420/560 dxa`、`s === 1/2/3/8/9/11`、封印夹带与 `COMPONENT_ROW/OEL_ROW` 枚举，改由 `EffectiveTopology` 与 `l1Policy` 双参数驱动。
- **`[ISSUE-07]` 泛化 `msds-handoff.js`**：
  - 消除 `1..16` 章节上限与 `row.index >= 3` 硬截断，改为消费模板实际章节数与动态表头行位置；列名映射与排重规则外置至 L1。
- **门禁与回归**：在 `web/tests/` 新增 Batch 2 Parity + 异构验证测试，并在 `lint_code_invariants.mjs` 纳入 `context-governor.js`、`msds-source-semantic-adapter.js`、`msds-handoff.js` 的章节号与 `420/560` 防回流守卫。

## Non-Goals
- 本批次不修改 L4 门面层（`mcp-server.js`、`msds-api-controller.js`、`main.js`）与 `universal-editor-primitives.js`（留待 Batch 3）。
