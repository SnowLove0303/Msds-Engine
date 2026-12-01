# Tasks: 通用通栏排版修复与 PA-4902 基线对齐

- [x] 1. **[ISSUE-03]** 修复 `topology-classification-schema.js`（`SUB_LABEL` 多层级 `hierarchyLevel` 缩进）与 `template-topology-recognizer.js`（`indentTiersDxa` 通用深层阶梯外推）
- [x] 2. **[ISSUE-02]** 修复 `template-editor.js` 中 `applyTopologyTypographyLock` 拆分上下标（`LD50`/`CO2` 等）时 `cloneR` 继承原 Run 加粗状态
- [x] 3. **[ISSUE-01]** 在 `universal-editor-primitives.js`（`renderUniversalFullWidthRow`）与 `context-governor.js` 中统一接入通用分号枚举拆行（消费 `splitSemicolonEnumThreshold`，迁移附注合并后及通栏均生效）
- [x] 4. **[ISSUE-05]** 在 `universal-mechanical-audit.js` 增加通用未拆行与 Context 2 未消解结构告警检测
- [x] 5. **[ISSUE-04]** 将具体标签补全/父级归属规则沉淀至 L1 `user_config.db`，并规范化治理 `PA-4902` Context 2 分类数据
- [x] 6. 补充通用性单测（含 Zero-Source-Diff 异构探针），运行 `npm run lint`、`npm run build`、`npm run test:smoke` 并重跑 `PA-4902` 对比 Baseline 验证
- [x] 7. 执行 `/ortho-audit` 正交审计并输出逐项审计表，确认 `APPROVED` 后归档 OpenSpec 变更
