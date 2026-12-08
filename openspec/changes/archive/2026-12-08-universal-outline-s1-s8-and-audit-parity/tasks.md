# Tasks: 2026-12-08-universal-outline-s1-s8-and-audit-parity

## 1. Gate 2 OpenSpec & L1 Policy Calibration
- [x] 1.1 Log `[ISSUE-28]`..`[ISSUE-36]` in `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md`
- [x] 1.2 Author & strictly validate `2026-12-08-universal-outline-s1-s8-and-audit-parity` OpenSpec assets
- [x] 1.3 Bilingualize `msds-chemical-domain-pack.json` (`msds_s2_outline_sanitize_and_normalize`, `msds_s8_glove_inline_kv_split`, `anchorSynonyms`, `unitFormattingRules`, `repealedRegulationAdvisories`)
- [x] 1.4 Update `web/data/user_config.db` + `web/src/user-config-db.js` (`cnProductNamePolicy`, `parentTitlesEn["2.4 防范说明"]`, EN `labelMappings` / `translationMemory`)

## 2. Cohesive L2 Engine & Audit Primitives
- [x] 2.1 Add `web/src/local-slot-synthesizer.js` + `web/src/outline-parity-primitives.js` and wire into `web/src/topology-matcher.js` & `web/src/context-universal-governor.js` (`[ISSUE-28..30,35,36]`)
- [x] 2.2 Harden `web/src/context-universal-governor.js`: bilingual pre-parent stem dedupe, soft-wrap stitching, `hasSeenParent` orphan guard, symmetric bilingual `inline_kv_split`, repealed-regulation advisory, and anti-fabricated `"用户裁定"` gate (`[ISSUE-29,30,31,35,36]`)
- [x] 2.3 Update `web/src/context-governor.js`: remove `!isEnSource` outline grouping bypass & wire L1 `unitFormattingRules` into `sanitizeDegreeAndPunctuation` (`[ISSUE-30,33]`)
- [x] 2.4 Update `web/src/topology-classification-schema.js` & `web/src/universal-editor-primitives.js`: scale multi-depth `VALUE_LINE` indents (`>= 3`) & align inline outline drawings (`[ISSUE-30]`)
- [x] 2.5 Add `bindLeadingIntroKeepNext` in `web/src/topology-pagination-primitives.js`, fix `${secNum}. ${titlePart}` in `web/src/msds-source-semantic-adapter.js`, forward `standardInsideBorders` across `template-editor.js` -> `ooxml-io.js`, and align `universal-mechanical-audit.js` multi-depth outline/rowHeight/border parity (`[ISSUE-32,33,34]`)

## 3. Automated Testing, OrthoAudit & Production E2E Closure
- [x] 3.1 Run diff inspection on modified files and add `web/tests/test_universal_outline_s1_s8_parity.mjs`
- [x] 3.2 Execute `npm run lint`, `npm run lint:code`, `npm run test:regression` (all `exit 0`) and obtain `APPROVED` from both independent `/ortho-audit` Subagents (Reviewer A Pass 4 + Reviewer B Delta Confirmation)
- [x] 3.3 Run `npm run kit:pack`, rebuild Docker (`HTTP 200`), and execute clean end-to-end `PA-4300F` (`Stage A -> clean Context 2 -> Stage B -> Stage 06 -> 3-task audit -> --verifyAuditReports`)
- [x] 3.4 Render & visually inspect ALL 4 PDFs (PyMuPDF PNGs) + OOXML tables of ALL 4 DOCXs, confirm `PA-4821A` parity, archive deliverables, write `docs/` redo report, archive OpenSpec & push `msds-engine-v3.0` and `main`
