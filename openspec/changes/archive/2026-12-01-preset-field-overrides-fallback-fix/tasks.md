# Tasks: 修复预设 fieldOverrides 兼容与无预设源值保护

- [x] 1. **[ISSUE-01]** 更新 `universal-editor-primitives.js`（`bindEntityPresetToDocument`）兼容 `fieldOverrides` / `headerFooter` 并增加非空覆写守卫
- [x] 2. 运行 `npm run lint`、`npm run build`、`npm run test:smoke`、`test_universal_full_width_and_subscript.mjs`，重跑 `PA-4902` 验证预设正确填入，执行 `OrthoAudit` 并归档提交
