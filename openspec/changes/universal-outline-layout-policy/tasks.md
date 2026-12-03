# Tasks: universal-outline-layout-policy

- [x] 1. 创建 OpenSpec 变更提案、规格与设计文档
- [x] 2. 在 `web/src/context-universal-governor.js` 与 `web/src/context-governor.js` 实现纯形式大纲分类器 `classifyOutlineHierarchy` 与通用 `hierarchyLevel` 标注
- [x] 3. 在 `web/src/template-editor.js` 与 `web/src/docx-engine.js` 落地 `OutlineLayoutPolicy`（全行左对齐 + 动态/拓扑缩进 + 通用冒号加粗）
- [x] 4. 新增 `web/tests/outline-layout-policy.test.mjs` 并运行全量测试、lint 与 `openspec validate --strict`
- [x] 5. 重新运行 `PA-4902` 生产与三任务审计，对比验证排版与通用性效果
