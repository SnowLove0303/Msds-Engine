## 1. Authoritative Accepted Model Manifest (`REQ-01`)
- [x] 1.1 Build and verify `web/data/accepted_corpus_manifest.json` covering all 62 Notion `是否验收=是` models with exact model-boundary matching, newest complete 4-variant mtime selection (including `PU-1004`, `PU-1008`, `PU-218A`, `PA-4601`, `PA-4941`, excluding `旧版`/`源文件留存`/`测试` and `PU-6088E`/`OS-8503DMM` collisions), and matched source files.

## 2. Repository & Corpus Tooling Generalization + Execution (`REQ-01`, `REQ-02`)
- [x] 2.1 Upgrade `scripts/ingest_benchmark_model.mjs` with generic `--manifest`, `--status`, `--skipExistingModels`, and `--cacheDocs` support (preserving single-dir CLI backwards compatibility).
- [x] 2.2 Run idempotent batch ingestion into `web/data/msds_repo.db` (`status='USER_ACCEPTED'`, skipping `PA-4821A` row overwrite while ensuring `web/data/docs/*.docx` caches exist for all 252 records) and verify Docker API `/api/msds/repo/records` & `/docx` return HTTP 200.
- [x] 2.3 Upgrade `web/scripts/build_benchmark_corpus.mjs` to consume `--manifest` + all 11 product categories + `.doc`/`.pdf` sources via `normalizeWordBufferToDocx` and emit extended content-transformation analytics in `web/data/benchmark_corpus_analysis.md`.
- [x] 2.4 Execute `build_benchmark_corpus.mjs` against the 62-model manifest to rebuild `web/data/benchmark_corpus.db` and `web/data/benchmark_corpus_analysis.md`.

## 3. L2 Pure Row Label Lookup & L1 Context 2 Governance Enrichment (`REQ-03`, `REQ-04`)
- [x] 3.1 Implement and export `resolveRowLabelMapping` in `web/src/governance/outline-normalizer.js` and wire it cleanly into `web/src/governance/structured-context-rows.js` (with unit-level Q3/FP/FN discipline).
- [x] 3.2 Enrich `web/data/user_config.db`: add `user_classification_examples` Examples ⑦–⑪, expand `user_label_mappings` across Sections `1, 3–15` (preserving existing S2 rules and avoiding conflicted dialect rewrites), and add verified conflict-free `user_translation_memory` entries.
- [x] 3.3 Supplement missing verified canonical EN labels/terms in `web/src/packs/msds-chemical-domain-pack.json` and update `context2-content-classification/SKILL.md` (+ Test Kit mirror) with purely geometric/structural rules.

## 4. Verification, Audits & Closure (`REQ-01..REQ-04`)
- [x] 4.1 Add automated test `web/tests/test_accepted_corpus_context2_governance.mjs` testing `resolveRowLabelMapping` (positive, cross-section FP/FN guard, blind non-MSDS fixture), L1 examples/label mappings presence & Stage A manifest generation, and `msds_repo.db` invariant (`PA-4821A` intact + `248 USER_ACCEPTED`).
- [x] 4.2 Run `npm run lint`, `npm run test:regression`, targeted new test, anti-hardcoding/universal-portability checks, live Docker `/api/msds/user-governance-context` + `/api/msds/repo/records` checks, Kit repackage (`npm run kit:pack`), OpenSpec archive & `--strict` validation, and commit/push dual branches.
