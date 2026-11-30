# Tasks: PU-202C MSDS 英文 P2 细节修复与 TDS 问题清单

- [ ] 1. 在 `web/src/context-governor.js` 修复 REQ-1.1（全角逗号 `，`）、REQ-1.2（S11.6 冒号）、REQ-1.3（`>=`/`<=` 转 `≥`/`≤`）及 REQ-1.4（S11/S12 R2 完整引导句）
  - 验证：`npm run lint --prefix web` 与 `npm run build --prefix web` 退出码 `0`
- [ ] 2. 在 `web/src/template-editor.js` 修复 REQ-1.5（`isEnglish` 下 S6/S7/S11/S13/S14 模板大标题标准术语投影，保留样式与锁块不动）
  - 验证：`npm run lint --prefix web` 与 `npm run build --prefix web` 退出码 `0`
- [ ] 3. 重新生产 `PU-202C` MSDS 8 份交付物并同步至交付目录，运行机械审计与双语审计验证 REQ-1.1–1.5 实测生效且无回归
  - 验证：生产与审计脚本退出码 `0`（`PASS`）
- [ ] 4. 生成 `PU-202C` TDS 英文版 P2 问题检查清单 `.md` 文件（REQ-2）
  - 验证：人工核对 `.md` 内容与实测 `PU-202C tds_EN` DOCX 一致
