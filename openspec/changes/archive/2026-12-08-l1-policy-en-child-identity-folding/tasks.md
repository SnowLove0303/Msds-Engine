# Tasks

## 1. L1 Governance Policy & Pure L2 Primitive
- [x] 1.1 Log `[ISSUE-45]` (PA-3395 EN Section 1 extra `Product Chinese name:` row due to empty-parent-only folding check) in `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md`
- [x] 1.2 Create cohesive, domain-agnostic L2 module `web/src/unmatched-child-folding.js` (`foldUnmatchedChildItems`) and register it in `web/scripts/lint_code_invariants.mjs` (`PURE_MODULES` & `PURIFIED_L2_CORE`)
- [x] 1.3 Wire `foldUnmatchedChildItems` cleanly from `web/src/topology-matcher.js` (replacing inline lines `516-550` with a compact delegation call)
- [x] 1.4 Configure `ugp_lang_en_standard.unmatchedChildFoldRules` idempotently in `web/src/user-config-db.js` (`initUserConfigSchema` + `resolveUserGovernanceContext` ID-keyed rule merge/clear semantics) and sync `web/data/user_config.db`

## 2. Verification, `/ortho-audit`, Kit & Docker Sync
- [x] 2.1 Add positive (`PA-3395` model+child compose, sample-free EN template FN guard), negative FP (`CN` yield, duplicate model token, `"None"` placeholder, fuller parent, `Chemical category` untouched, `11.1` `EXPLANATION` preserved), policy API override (`user-config-db` merge/disable), and blind non-MSDS orthogonal unit tests in `web/tests/test_universal_outline_s1_s8_parity.mjs` and `web/tests/test_zero_hardcoding_e2e.mjs`
- [x] 2.2 Run `vscode-review` diff inspection, independent `/ortho-audit` (`pro` subagent) on all L2 edits (`APPROVED` verdict required), `npm run test:regression --prefix web`, and `node web/tests/test_zero_hardcoding_e2e.mjs`
- [x] 2.3 Repack `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip` (`npm run kit:pack`) and rebuild + health-check Docker container (`http://127.0.0.1:5173/api/version`)

## 3. PA-3395 EN 4-Deliverable Re-Production, Audit, Visual Check & Archive
- [x] 3.1 Execute `PA-3395` Stage B (`--languages=en --approveContext2`, no `--skipAudit`) via standard kit pipeline while keeping existing CN 4 deliverables, 13 `*tds*` files, and `msds_repo.db` `PA-4821A` `BENCHMARK_APPROVED` baseline untouched
- [x] 3.2 Inspect `PA-3395` EN 4 deliverables (`run_three_task_audit_prep.mjs --universalAudit`, `lint_source_grounding.mjs` for both Guanzhi & Guocai, OOXML Section 1 row count = 9 with `1.1 Product name: Hydroxy acrylic dispersion PA-3395` and zero `Product Chinese name`, render 150 DPI PDF PNGs and visually inspect EN PDFs), update three-task audit reports, and pass `node run_standard_production.mjs --verifyAuditReports`
- [x] 3.3 Overwrite `PA-3395` EN 4 archived deliverables in `算法训练材料/TDS MSDS 重写版/{Word,PDF}/02-3 水性羟基丙烯酸二级分散体 PA/PA-3395/` (verify CN 4 & 13 `*tds*` SHA-256 unchanged), update verification docs & `CHANGELOG.md`, archive OpenSpec change with `npx openspec validate --all --strict`, run final regression, and commit/push branches
