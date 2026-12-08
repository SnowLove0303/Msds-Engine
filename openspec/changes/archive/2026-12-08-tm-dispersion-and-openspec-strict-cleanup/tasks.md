# Tasks: L1 Dispersion TM Upgrade, PA-3395 EN Re-Release & OpenSpec Strict Closure

## 1. L1 Lexicon Upgrade & Verification
- [x] 1.1 Update `web/src/packs/msds-chemical-domain-pack.json` (`.chemicalDict` & `.regexTermRules` ordering) and `web/src/translation-memory.json` so `"羟基丙烯酸分散体"` -> `"Hydroxy acrylic dispersion"` without altering `"羟基丙烯酸酯聚合物"` -> `"Hydroxy acrylic polymer"`, and add unit coverage in `web/tests/test_universal_outline_s1_s8_parity.mjs` + run `npm run test:regression --prefix web`.

## 2. Historical OpenSpec Strict Remediation (55 Specs + 35 Changes)
- [x] 2.1 Replace placeholder/brief `## Purpose` sections across all 55 failing `openspec/specs/*/spec.md` files with faithful >= 60-character summaries of their existing Requirements.
- [x] 2.2 Remediate all 35 failing legacy `openspec/changes/*` items (preserve non-delta run logs outside `specs/` with `.openspec.yaml` `skip_specs: true`; add valid `## ADDED Requirements` / `#### Scenario:` headers for capability specs; archive completed items) and verify `npx openspec validate --all --strict` exits `0` (`0` failed).

## 3. PA-3395 EN Re-Generation, Full Audit & Dual-Branch Push
- [x] 3.1 Run `npm run kit:pack`, rebuild Docker `msds-engine`, run `PA-3395` Stage A/B with updated `Hydroxy acrylic dispersion` S1 EN translation, verify `lint:grounding`, OOXML, PNGs, and `--verifyAuditReports` (`exit 0`), and overwrite ONLY the 4 EN deliverables in `TDS MSDS 重写版/{Word,PDF}/02-3 水性羟基丙烯酸二级分散体 PA/PA-3395/` (preserving CN deliverables & all `*tds*` files).
- [x] 3.2 Update verification report & `CHANGELOG.md`, archive `2026-12-08-tm-dispersion-and-openspec-strict-cleanup`, verify `npx openspec validate --all --strict` & `npm run test:regression --prefix web` exit `0`, commit, and push `msds-engine-v3.0` & `main`.
