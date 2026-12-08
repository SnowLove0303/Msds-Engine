# Proposal: Context-Aware & Co-Occurrence Oracle Matching for Anti-False-Positive Audit Filtering (`[ISSUE-42]`)

## Why
During `PA-3395` final `--verifyAuditReports` unlock verification, `web/scripts/lint_audit_false_positives.mjs` (`npm run lint:audit`) rejected the legitimate `PA-3395_content_audit_report.md` with `AUDIT_FALSE_POSITIVE_DETECTED` referencing `INV-CAS-EC1848-01`:
1. **Class A/B L1 Schema Defect (`web/src/audit/legal-invariants-oracle.json`)**: `INV-CAS-EC1848-01.forbiddenAccusations` stores three isolated bare entity tokens (`"5131-66-8"`, `"丙二醇甲醚"`, `"1-Methoxy-2-propanol"`) instead of contextual false-accusation predicates or co-occurrence rules. Consequently, any unrelated product that legitimately contains Propylene glycol butyl ether (`5131-66-8`, such as `PA-3395`) or `1-Methoxy-2-propanol` collides with `INV-CAS-EC1848-01` whenever its audit report lists or verifies its own Section 3 ingredients. Likewise, legacy CAS-coherence callers using bare `5131-66-8` could accidentally whitelist genuine mismatches involving other chemicals assigned `5131-66-8`.
2. **Class D L2 Matching Mechanism Defect (`web/scripts/lint_audit_false_positives.mjs`)**: The matcher (`checkFindingForFalsePositive` / `auditReportContent`) only performs raw single-string `.includes()` checks across every raw line indiscriminately, lacking:
   - declarative L1 predicate/co-occurrence evaluation (`allOf`, `anyOf`, `noneOf`, `requireDefectContext`), and
   - structural Markdown table / verdict classification (treating affirmative `| ... | PASS |` conservation rows identically to defect accusations).

## What Changes
- **`[ISSUE-42-A]` L1 Pluggable Oracle Schema (`web/src/audit/legal-invariants-oracle.json`)**:
  - Add declarative `lintPolicy` (`affirmativeTableVerdicts`, `negativeDefectMarkers`) so all verdict and defect vocabulary remains strictly in L1 data.
  - Replace the three bare tokens in `INV-CAS-EC1848-01.forbiddenAccusations` with explicit accusation phrases and add declarative `forbiddenAccusationRules` (`allOf` + `anyOf` + `requireDefectContext: true`) that match the source-grounded conflicting pair (`5131-66-8` with `丙二醇甲醚` / `1-Methoxy-2-propanol` / `107-98-2`) only in defect/failed-assertion contexts.
- **`[ISSUE-42-B]` L2 SSOT Oracle Matcher & Context-Aware Linter (`web/src/audit/oracle-matcher.js`, `web/scripts/lint_audit_false_positives.mjs`, `web/scripts/run_master_msds_audit.mjs`)**:
  - Extract a cohesive, zero-literal SSOT matching primitive (`web/src/audit/oracle-matcher.js`) supporting flat `forbiddenAccusations`, declarative `forbiddenAccusationRules` (`allOf`/`anyOf`/`noneOf`/`requireDefectContext`), and structural Markdown table affirmative-row filtering (`isAffirmativeTableRow` parametrized strictly by L1 `lintPolicy`).
  - Refactor `lint_audit_false_positives.mjs` (`auditReportContent` / `checkFindingForFalsePositive`) and `run_master_msds_audit.mjs` to consume the SSOT matcher instead of duplicating raw substring loops.
  - Expand `lint_audit_false_positives.mjs --self-test` and regression unit tests with multi-domain FP and FN adversarial cases.

## Non-Goals
- Do not hardcode any product ID (`PA-3395`, `EC-1848`), CAS number, chemical name, or defect/verdict string literals in L2 JavaScript modules.
- Do not weaken detection of real false-positive accusations across existing invariants (`INV-S1-01` .. `INV-BOLD-S2-S15`) or contradicting `| 缺陷：... | PASS |` rows.
