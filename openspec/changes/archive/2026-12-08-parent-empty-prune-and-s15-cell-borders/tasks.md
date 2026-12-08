# Tasks

## 1. L1 Catalog & L2 Cohesive Primitives
- [x] 1.1 Add `"无具体说明"`, `"无补充说明"`, `"No specific instructions"`, `"No further details"` to `emptyValueMarkers` in `web/src/packs/msds-chemical-domain-pack.json` and log `[ISSUE-43]` & `[ISSUE-44]` in `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md` (`[ISSUE-43, ISSUE-44]`)
- [x] 1.2 Add cohesive L2 primitive `prunePromotedParentEmptyValues` in `web/src/outline-parity-primitives.js` and wire L1 `emptyValueMarkers` cleanly from `web/src/context-universal-governor.js` (`normalizeOutlineLines`) and `web/src/context-governor.js` (`emitBucket`) (`[ISSUE-43]`)
- [x] 1.3 Create cohesive L2 module `web/src/topology-border-primitives.js` (`resolveEffectiveTableInsideBorders`, `classifySingleColTableStructure`, `resolveRuntimeTableBorderPolicy`, `resolveFullWidthRowBorderOptions`), register it in `web/scripts/lint_code_invariants.mjs` (`PURE_MODULES`), and wire minimal delegation in `web/src/template-topology-recognizer.js`, `web/src/template-editor.js`, `web/src/topology-matcher.js`, and `web/src/universal-mechanical-audit.js` + auto-invalidate pre-`borderResolutionVersion` cached `topology_json` (`[ISSUE-44]`)
- [x] 1.4 Refresh cached `user_templates.topology_json` in `web/data/user_config.db` and clear stale `topology_temp_cache` rows (`[ISSUE-44]`)

## 2. Verification, `/ortho-audit`, Kit & Docker Sync
- [x] 2.1 Add positive/negative FP & FN and blind non-MSDS unit tests in `web/tests/test_universal_outline_s1_s8_parity.mjs` and `web/tests/test_zero_hardcoding_e2e.mjs` covering `[ISSUE-43]` and `[ISSUE-44]`
- [x] 2.2 Run independent `/ortho-audit` (`pro` subagent) on all L2 changes (`APPROVED` verdict required before delivery) and verify `npm run test:regression --prefix web` exits `0`
- [x] 2.3 Repack `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip` (`npm run kit:pack`) and rebuild + health-check Docker container (`http://127.0.0.1:5173/api/version`)

## 3. PA-3395 Full 8-Deliverable Re-Production, Verification & Archive
- [x] 3.1 Clean stale Stage A/B checkpoints or rerun `PA-3395` Stage A -> Context 2 review/verify (confirming `2.2 标签要素` has no orphan `无`/`None`) -> Stage B (`node run_standard_production.mjs --approveContext2`, no `--skipAudit`)
- [x] 3.2 Inspect all 8 deliverables (`run_three_task_audit_prep.mjs --universalAudit`, `lint_source_grounding.mjs` for both Guanzhi & Guocai, OOXML Section 2 & Section 1..16 border check, render 150 DPI PDF PNGs and visually inspect S2 & S15 + Guocai tables), regenerate three-task audit reports, and unlock `node run_standard_production.mjs --verifyAuditReports` (`VERIFIED`)
- [x] 3.3 Overwrite all 8 archived `PA-3395` MSDS deliverables (`4 CN + 4 EN` in `算法训练材料/TDS MSDS 重写版/{Word,PDF}/02-3 水性羟基丙烯酸二级分散体 PA/PA-3395/`, leaving all 13 `*tds*` untouched), update verification docs & `CHANGELOG.md`, archive OpenSpec change, run `openspec validate --all --strict` + full regression, and push `msds-engine-v3.0` + `main`
