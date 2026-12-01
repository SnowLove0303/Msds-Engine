# Design: Batch 2 深水区通用化与等价回归设计

## 1. 三元分账与四维通用性论证（Axiom 84 / 85）
- **`ooxml-io.js`（`[Engine Core]` Class D）**：以 `borderMode`（`'outer_only'` / `'all'`）替代 `isSection2` / `sectionNumber === 2`；以通用 `K:V` 冒号切分 + `options.headerPatterns` 替代 `isSection11` 中文毒理/成分词表；移除 `PEA-4139`。
- **`msds-source-semantic-adapter.js`（`[ACL]` Class D）**：移除 `currentSecNum === 2`，以 `Array.from(secRawRowsMap.keys()).sort((a, b) => a - b)` 替代固定 `1..16` 循环。
- **`template-editor.js`（`[Engine Core]` Class D）**：移除顶部静态 `import ... from './user-config-db.js'`，改为 `l1Provider` 注入（`production-orchestrator.js` 显式注入，`createWorkSession` 支持异步懒加载兜底），彻底消除静态 DB 依赖倒置。

## 2. 双清单
- **拟变范围**：`web/src/ooxml-io.js`、`web/src/msds-source-semantic-adapter.js`、`web/src/template-editor.js`、`web/src/production-orchestrator.js`、`web/scripts/lint_blocklist.json`。
- **保持现状**：`PA-4902` Baseline 与 Batch 1 已归档模块保持不变。
