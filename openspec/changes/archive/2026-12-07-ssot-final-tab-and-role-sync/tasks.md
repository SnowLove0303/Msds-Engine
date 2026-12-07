# Tasks: 2026-12-07-ssot-final-tab-and-role-sync

- [x] 1. 修复 `topology-classification-schema.js` 与 `topology-matcher.js`：仅扫描实际内容计算 `docSeqTabStopDxa`
- [x] 2. 修复 `universal-mechanical-audit.js`：`FULL_WIDTH` 段落反查支持冒号拆段值半段归属为 `VALUE_LINE`
- [x] 3. 修复 `template-editor.js`：`applyTopologyTypographyLock` 尊重 `Context 2` 显式 `EXPLANATION` 角色并同步终局制表位
- [x] 4. 运行 `npm run lint`、正交单测（`PA-4821A` + `PU-218A`）、`test:smoke`、独立 `/ortho-audit` 核验、重建 Docker 并重跑 `PA-4821A` 与 `PU-218A`
