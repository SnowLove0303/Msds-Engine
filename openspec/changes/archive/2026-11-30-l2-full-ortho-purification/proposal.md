# Proposal: L2 通用层全量 OrthoAudit 问题清零与迁移（ISSUE-01 ~ ISSUE-08）

## 1. 问题总账（源自 `/ortho-audit` Q1–Q5 审计）
- `[ISSUE-01]` `template-topology-recognizer.js:548-550`：字体名正则 `Times|Arial|Calibri|Segoe` 与魔数 `317/480` 猜测步长。
- `[ISSUE-02]` `topology-classification-schema.js:159,169`：魔数 `420` 与 `9579` 静默兜底。
- `[ISSUE-03]` `topology-matcher.js:159,557`：伪能力静默兜底与 `formatSection3Grid` 业务编号命名污染。
- `[ISSUE-04]` `context-universal-governor.js` & `universal-mechanical-audit.js`：残留领域文案（`'组分数据行'`、CAS/GHS 文案）。
- `[ISSUE-05]` `universal-editor-primitives.js`：`MSDS_DESIGN_TOKENS`、`420` 兜底及 `L777-925` 旧兼容 `sectionNumber === 2/11/15` 与 40+ 业务词正则。
- `[ISSUE-06]` `template-editor.js`：静态 `TEMPLATE_LIBRARY`（冠志/国彩）及导入 `docx-engine.js` 旧版 `formatSection9LabelCell` 等函数。
- `[ISSUE-07]` `staged-mechanical-audit.js`：`76` 处 MSDS 具体章节/化学品业务审计特判。
- `[ISSUE-08]` `docx-engine.js` 纯净 `ooxml-io.js` 抽离与 `lint_code_invariants.mjs` 升级。
