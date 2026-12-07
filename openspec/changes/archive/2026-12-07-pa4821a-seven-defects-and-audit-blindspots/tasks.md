# Tasks: 2026-12-07-pa4821a-seven-defects-and-audit-blindspots

- [x] 1. (`[FIX-01]`, `[FIX-02]`, `[FIX-03]`, `[FIX-04]`) 修复 `web/src/topology-matcher.js` 与 `web/src/template-editor.js`：多列并行多行拆行、`cellIndex===0` 保留 `<w:p>` 换行、禁吞 `EXPLANATION`、`needsCell0Sync` 全量同步、`Pass A` 单调顺序约束。
- [x] 2. (`[FIX-05]`, `[FIX-06]`) 修复 `web/src/template-editor.js`、`web/src/universal-editor-primitives.js` 与 `PA-4821A` `Context 2`：清洗 `v1.` 脏前缀、通栏标题注入 `<w:keepNext/>`、拆分 S2 `2.2` 加粗子标签与正文值。
- [x] 3. (`[FIX-07]`) 修复 `web/src/universal-mechanical-audit.js` 五项审计盲区（`styleProto.text`、`MULTI_COL_PARAGRAPH_DESYNC`、`SPURIOUS_SUBSECTION_NUMBER`、`CORRUPTED_SECTION_HEADER_PREFIX`、`OUTLINE_HEADING_MISSING_KEEP_NEXT`）。
- [x] 4. 运行 `npm run lint`、`test:smoke`、独立 `/ortho-audit`、`openspec validate --strict` + 归档、推送、重建 Docker，重跑 `PA-4821A` 与 `PU-218A`，并由主 Agent 亲自直读 4 份 DOCX XML + 渲染 PDF 看图逐项验货。
