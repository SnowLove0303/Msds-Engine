# Tasks: pluggable-reclassification-and-topology-alignment

- [x] 1. 创建 OpenSpec 变更提案、规格与设计文档
- [x] 2. 在 `web/src/context-universal-governor.js` 与 `web/src/context-governor.js` 实现可插拔 `applyContentReclassificationStrategy` 并修正无序号源文 `classifyOutlineHierarchy` 基准
- [x] 3. 在 `web/src/template-topology-recognizer.js`、`web/src/template-editor.js` 与 `web/src/docx-engine.js` 落地拓扑兜底对齐策略与角色参数映射
- [x] 4. 新增 `web/tests/pluggable-reclassification.test.mjs` 并运行全量测试、lint 与 `openspec validate --strict`
- [x] 5. 使用 `PA-4902` 对比验证“无策略保留原貌”与“挂载 L1 重分类策略”两种模式效果
