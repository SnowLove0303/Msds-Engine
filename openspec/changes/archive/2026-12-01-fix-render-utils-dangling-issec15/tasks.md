# Tasks: 修复 render-utils.js 残留 isSec15 引用

- [x] 1. **[ISSUE-01]** 清理 `web/src/render-utils.js` 第 152、158、179、192 行残留的 `isSec15` 引用
- [x] 2. 运行 `npm run test:smoke`、`npm run lint`、`npm run build` 验证退出码 0，执行 `OrthoAudit` 并归档 OpenSpec 变更
