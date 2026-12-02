# Tasks: `PU-1004` 内容分类与拓扑参数全量治理（逐问题原子块）

- [x] 1. `[ISSUE-01]` 在 `web/src/context-governor.js` 实现通用“单列伪 KV（`短标签：\n值`）拆解升格为双列 `KV_PAIR`”，消除 S12 `其他:\r\n无数据资料。` 单列乱块。
- [x] 2. `[ISSUE-06]` 在 `web/src/user-config-db.js` 与 `web/src/context-governor.js` / `universal-editor-primitives.js` 落地 L1 `section2OutlinePolicy`（`2.1–2.4` 父级序号、`2.4 其他危险：`、平级子标签与 P 值强制换行对齐）。
- [x] 3. `[ISSUE-02]` 修复 `web/src/template-editor.js` 与 `web/src/universal-mechanical-audit.js` 中 Section 2 通栏容器字号/字体继承及全段落分类核验，消除 `S2` 错列与 `CLASSIFICATION_INDENT_MISMATCH` / `CLASSIFICATION_BOLD_MISMATCH` `ERROR`。
- [x] 4. `[ISSUE-03]` 优化 `web/src/topology-classification-schema.js`、`web/src/template-editor.js` 与 `web/src/universal-mechanical-audit.js` 的紧凑序号间距计算，改为按行序号动态计算 `rowTabDxa` 并收紧五字符序号宽度，`CLASSIFICATION_HANGING_MISMATCH` 清零。
- [x] 5. `[ISSUE-04]` 在 `web/src/context-universal-governor.js` / `topology-matcher.js` 确保 CN/EN `S15` `SUB_LABEL` 加粗对称、`EN 11.6:` 冒号与 `S6.1` 分段对称。
- [x] 6. `[ISSUE-05]` 在 `web/src/template-editor.js` 与 `universal-editor-primitives.js` 统一锁定 `vAlign`、`lineSpacing`、`lineRule` 至目标拓扑基准，消除样式漂移警告。
- [x] 7. 重新执行 `PU-1004` CN/EN Stage B 出件与全 16 节真物审计（`audit_all_16_detailed.mjs`、`npm run lint`、既有全部单测与 `npm run build`），实现 `0 ERROR` 与问题逐项核销归档。
