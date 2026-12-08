# Tasks: 2026-12-08 Universal Grid-vs-Outline Isolation & Grounding Parity

## 1. Engine & Schema Fixes (after Gate 2 Approval)
- [x] 1.1 (`[ISSUE-37]` Part A) Scope `msds_s2_outline_sanitize_and_normalize` in `web/src/packs/msds-chemical-domain-pack.json` (`excludeMultiCol: true`, `maxCellCount: 2`, `allowedSections: [2]`), add generic structural predicates in `matchPolicyCondition` (`web/src/context-universal-governor.js`), and pass `sectionNumber`/`cellCount`/`hasMultiCol` from `web/src/context-governor.js`.
- [x] 1.2 (`[ISSUE-37]` Part B) Extract `shouldAllowRowRestructureOverride` into `web/src/context2-row-restructure.js` and wire concise delegation in `web/src/production-orchestrator.js` replacing rigid `!fw` exclusion when explicit `unifiedNodes` row restructure is submitted.
- [x] 1.3 (`[ISSUE-38]`) Fix `emitBucket(bKey)` in `web/src/context-governor.js` to emit each standalone parent bucket heading at most once while preserving inline-valued headings across bilingual outlines.
- [x] 1.4 (`[ISSUE-39]`) Normalize equivalent Unicode unit symbols (`℃`/`°C`, `mPa·s`/`mPa.s`, `g/cm³`/`g/cm3`) in `web/scripts/lint_source_grounding.mjs` while preserving numeric mismatch checks.

## 2. Verification, OrthoAudit & Service Sync
- [x] 2.1 Add multi-domain & FP/FN tests in `web/tests/test_universal_outline_s1_s8_parity.mjs` (and verify `[LINT-S9-02]` passes on `PA-4300F` and unit mismatch fails); pass independent `pro` `/ortho-audit` review and full `npm run test:regression --prefix web` (`exit 0`).
- [x] 2.2 Repack `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip` (`npm run kit:pack --prefix web`), rebuild Docker (`docker compose up -d --build`, healthy HTTP 200), and verify `PA-4821A` golden benchmark parity.

## 3. PA-3395 End-to-End Production, Audit & Archive (`保持原文原貌`)
- [x] 3.1 Run `PA-3395` Stage A (`--prepareOnly --confirmRequirements --presets=preset_guanzhi_cn,preset_guocai_cn,preset_guanzhi_en,preset_guocai_en --formats=docx,pdf --languages=zh,en`) confirming Section 3 `3_COL_TABLE` (`4 COMPONENT_ROW`s) and Section 2 zero duplicate `2.3`/`2.4`.
- [x] 3.2 Execute genuine manual Context 2 translation & classification governance preserving `"保持原文原貌"` (`v1.`, `依然液体3 H226`, `9.15->9.17`, S11 `二乙二醇丁醚` / `丙二醇丁醚`), verify Stage B (`--approveContext2`, no `--skipAudit`), run `run_three_task_audit_prep.mjs` + `--universalAudit` + `lint:grounding`, visually inspect ALL PDF PNGs & 4 DOCX OOXML tables, write 3 audit reports, pass `--verifyAuditReports`, archive 8 files to `TDS MSDS 重写版/{Word,PDF}/02-3 水性羟基丙烯酸二级分散体 PA/PA-3395/` (preserving `*tds*` files), write `docs/` redo report, update log, archive OpenSpec & push `msds-engine-v3.0` & `main`.
