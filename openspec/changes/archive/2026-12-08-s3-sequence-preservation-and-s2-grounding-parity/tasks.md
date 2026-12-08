# Tasks: 2026-12-08 S3 Sequence Preservation & Symmetrical S2 Grounding Parity

## 1. L2 Engine & Schema Fixes (after Gate 2 Approval)
- [x] 1.1 (`[ISSUE-41]` Schema) Register `'MIGRATED_TO_S2'` in `UNIFIED_ROLE_KEYS` / `ROLE_ALIAS_MAP` / `ROLE_GRID_TYPE_MAP` and preserve `seq` in `buildUnifiedClassificationNode` (`web/src/topology-classification-schema.js`).
- [x] 1.2 (`[ISSUE-41]` Orchestrator & Row-Restructure) Serialize `item.seq` in `production-orchestrator.js` Stage 3 / Stage A `unifiedNodes` and guard `MIGRATED_TO_S2` + `item.seq` during Stage B merge; exclude migrated rows in `isRowSectionRestructuredByAgent` and preserve `MIGRATED_TO_S2` + `matchedExisting.seq` fallback in `materializeRestructuredRowItems` (`web/src/context2-row-restructure.js`).
- [x] 1.3 (`[ISSUE-41]` Topology Matcher) Ensure `preGridHeaderItem` write prepends `${item.seq}\t` when `item.seq` exists and text lacks a leading `\d+\.\d+` prefix (`web/src/topology-matcher.js`).
- [x] 1.4 (`[ISSUE-40]` Source Grounding) Extract cohesive `auditNonHazS2SourceGrounding` in `web/scripts/lint_source_grounding.mjs` checking H/EUH codes, product-level category declarations, and line-anchored disclosures symmetrically against Source S2+S3 (fixing `2.0%` false positive and closing H-code FN gap).

## 2. Verification, OrthoAudit & Service Sync
- [x] 2.1 Add multi-domain & FP/FN assertions in `web/tests/test_universal_outline_s1_s8_parity.mjs` and `web/tests/test_stage_ab_e2e_closure.mjs`; run full `npm run test:regression --prefix web` (`exit 0`, zero warnings).
- [x] 2.2 Run independent `pro` `/ortho-audit` reviews (`644db4b3` & `636a22fe`) until both return **APPROVED**; run `npm run kit:pack`, rebuild Docker (`docker compose up -d --build`), verify healthy HTTP `200`, and verify golden benchmark parity.

## 3. PA-3395 Clean Re-Production, Grounding & Final Closure
- [x] 3.1 Clean `output/PA-3395`, run Stage A, update `PA-3395` translations with `[OBSERVATION-C]` (`+50 °C` / `-5 °C` spacing in S14 EN), verify Context 2 (`175/175`), run Stage B (`--approveContext2`, no `--skipAudit`), confirm `npm run lint:grounding` passes (`exit 0`) on BOTH Guanzhi & Guocai CN+EN pairs, confirm S3 `3.1`/`3.2` in all 4 DOCXs & PDF PNGs, write 3 audit reports, pass `--verifyAuditReports`, archive 8 files (keeping `*tds*` files), write `docs/PA-3395_REDO_VERIFICATION_REPORT_2026-12-08.md`, update `MSDS_Agent_Issues_And_Mistakes_Log.md`, archive OpenSpec changes, and push `msds-engine-v3.0` & `main`.
