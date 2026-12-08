# Tasks: Context-Aware & Co-Occurrence Oracle Matching (`[ISSUE-42]`)

## 1. `[ISSUE-42]` L1 Oracle Schema & L2 SSOT Matcher Implementation
- [x] 1.1 Update `web/src/audit/legal-invariants-oracle.json` (L1) to add declarative `lintPolicy` (`affirmativeTableVerdicts`, `negativeDefectMarkers`) and refine `INV-CAS-EC1848-01` from isolated bare strings (`5131-66-8`, `丙二醇甲醚`, `1-Methoxy-2-propanol`) to explicit false-accusation predicates plus `forbiddenAccusationRules`.
- [x] 1.2 Create `web/src/audit/oracle-matcher.js` (L2 SSOT primitive, zero business literals) implementing `classifyAuditMarkdownLine`, `matchesOracleRule`, `findMatchingOracleInvariant`, and `auditReportLines`.
- [x] 1.3 Wire `web/scripts/lint_audit_false_positives.mjs` and `web/scripts/run_master_msds_audit.mjs` to consume `oracle-matcher.js` cleanly (preserving existing public exports `checkFindingForFalsePositive` / `auditReportContent`).

## 2. Verification, Dual `/ortho-audit` & PA-3395 Unlock Closure
- [x] 2.1 Extend `lint_audit_false_positives.mjs --self-test` and add `web/tests/test_audit_oracle_matching.mjs` covering `PA-3395` (`5131-66-8`), `EC-1848` (`丙二醇甲醚`+`5131-66-8` FP & FN probes), contradictory `PASS` rows, unrelated CAS failure non-exemption, and blind-swapped synthetic non-chemical oracle verification.
- [x] 2.2 Run `npm run test:regression --prefix web` (including `lint:code` and `lint:audit --self-test`) and pass independent `pro` `/ortho-audit` review.
- [x] 2.3 Re-pack `kit:pack` (`output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`), rebuild Docker image if applicable, re-run `node run_standard_production.mjs --verifyAuditReports` on `PA-3395` (must exit `0`), and complete PA-3395 archival & OpenSpec closure.
