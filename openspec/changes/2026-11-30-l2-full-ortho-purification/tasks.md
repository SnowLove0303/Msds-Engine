# Tasks: L2 通用层全量问题清单（ISSUE-01 ~ ISSUE-08）

- [x] [ISSUE-01] `template-topology-recognizer.js`：消除字体正则 `Times|Arial|Calibri|Segoe` 与 `317/480` 魔数，改由 `baseFontSz` 动态推导步长。
- [x] [ISSUE-02] `topology-classification-schema.js`：消除 `420` 与 `9579` 魔数兜底，改为由字号与 `geometryProfile` 推导。
- [x] [ISSUE-03] `topology-matcher.js`：删除 `L159` 伪能力静默兜底，将 `formatSection3Grid` 重命名为 `formatMultiColGrid` 并同步调用方。
- [x] [ISSUE-04] `context-universal-governor.js` & `universal-mechanical-audit.js`：泛化残留领域显示名与指纹提示文案。
- [x] [ISSUE-05] `universal-editor-primitives.js`：剥离 `legacyCompat` 章节词/特判至 `legacy-editor-compat.js`，重命名 `MSDS_DESIGN_TOKENS`，消除 `420` 硬编码。
- [x] [ISSUE-06] `template-editor.js`：剥离静态 `TEMPLATE_LIBRARY` 与 `formatSection9LabelCell` 等旧版依赖。
- [x] [ISSUE-07] `staged-mechanical-audit.js`：外置业务规则词表与章节特判，通用门禁纯净化。
- [x] [ISSUE-08] `docx-engine.js` 抽离 `ooxml-io.js` + 升级 `lint_code_invariants.mjs` 永久门禁 + 全量测试与 `PA-4902` 回归验证。
