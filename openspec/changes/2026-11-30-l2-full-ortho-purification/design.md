# Design: L2 全量净化与迁移架构
1. `[ISSUE-01..04]`：纯化拓扑识别、Schema、匹配器、Context2 执行器与通用审计文案；`formatSection3Grid` -> `formatMultiColGrid`。
2. `[ISSUE-05]`：将 `universal-editor-primitives.js` 中的旧版 `legacyCompat` 章节特判剥离为独立兼容模块 `web/src/legacy-editor-compat.js`（归入 Legacy/ACL），L2 原语层保持 100% 纯净。
3. `[ISSUE-06]`：`template-editor.js` 移除静态 `TEMPLATE_LIBRARY` 硬编码路径与旧版 `formatSection*` 依赖，改为从 `user_config.db` / 运行时参数动态加载。
4. `[ISSUE-07]`：将 `staged-mechanical-audit.js` 中的业务审计规则标记/外置至 L1 领域配置（或由 L3 调用），通用阶段门禁保持纯结构。
5. `[ISSUE-08]`：从 `docx-engine.js` 抽离纯净 `web/src/ooxml-io.js` 供 L2/L3 复用，升级 `lint_code_invariants.mjs`。
