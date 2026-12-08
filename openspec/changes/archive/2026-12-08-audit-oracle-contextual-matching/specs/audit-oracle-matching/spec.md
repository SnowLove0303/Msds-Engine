# audit-oracle-matching Specification

## Purpose
Define generic, zero-hardcoding anti-false-positive oracle evaluation rules and Markdown report context classification across `L1` (`legal-invariants-oracle.json`) and `L2` (`web/src/audit/oracle-matcher.js`, `web/scripts/lint_audit_false_positives.mjs`, and `web/scripts/run_master_msds_audit.mjs`). Prevents isolated ingredient/CAS identifiers from falsely blocking legitimate `PASS` conservation records or unrelated formulations while strictly preserving interception of genuine false defect accusations.

## ADDED Requirements

### Requirement: Declarative Co-Occurrence and Defect-Context Oracle Predicates (`[ISSUE-42]`)
The L1 invariant oracle **SHALL** support declarative structured rules (`forbiddenAccusationRules` with `allOf`, `anyOf`, `noneOf`, and `requireDefectContext`) alongside phrase-level `forbiddenAccusations` and L1 `lintPolicy` (`affirmativeTableVerdicts`, `negativeDefectMarkers`). Specific historical CAS/entity exemptions (such as `INV-CAS-EC1848-01`) **SHALL NOT** place isolated ingredient names or bare CAS numbers into flat substring blacklists; instead, they **SHALL** express the conflicting entity-CAS co-occurrence or explicit accusation predicate so non-conflicting formulations containing the same CAS pass cleanly.

#### Scenario: Unrelated formulation with shared CAS passes audit report lint
- **WHEN** an audit report for a product containing Propylene glycol butyl ether (`5131-66-8`) records `CAS 守恒` (`PASS`) and compares Section 3 vs Section 11 components without pairing `5131-66-8` with the conflicting entity (`丙二醇甲醚` / `1-Methoxy-2-propanol` / `107-98-2`)
- **THEN** `auditReportContent` reports zero false-positive violations.

#### Scenario: Unrelated broken CAS coherence failure is not falsely whitelisted
- **WHEN** a master audit CAS coherence check fails on an unrelated chemical wrongly assigned `5131-66-8` (e.g. `乙醇 5131-66-8`)
- **THEN** `findMatchingOracleInvariant(..., { isFailedAssertion: true })` returns `null` so the genuine CAS coherence failure remains `FAIL`.

#### Scenario: Historical source-grounded entity-CAS pair in failed coherence check is exempted
- **WHEN** the master audit suite runs CAS coherence on a source-grounded document declaring `丙二醇甲醚 5131-66-8` / `1-Methoxy-2-propanol 5131-66-8` and invokes oracle matching with `{ isFailedAssertion: true }`
- **THEN** `findMatchingOracleInvariant` matches `INV-CAS-EC1848-01` and marks that assertion `[ORACLE_WHITELIST_PASS]`.

### Requirement: Structural Markdown Affirmative-Row Isolation vs Defect Accusations (`[ISSUE-42]`)
The L2 audit report linter **SHALL** structurally distinguish Markdown table separator/affirmative verification rows (whose final verdict cell matches L1 `lintPolicy.affirmativeTableVerdicts` and whose row contains zero tokens from L1 `lintPolicy.negativeDefectMarkers`) from defect accusation statements. Affirmative verification rows without defect markers **SHALL NOT** trigger `requireDefectContext` or benign entity documentation false positives, whereas defect accusations—even if disguised inside `PASS`-labeled table rows containing L1 `negativeDefectMarkers`—**SHALL** remain blocked.

#### Scenario: Affirmative PASS row citing exempted source pair is allowed
- **WHEN** an audit report contains `| 第 3 节 | 丙二醇甲醚 5131-66-8 忠实原文 | INV-CAS-EC1848-01 | PASS |`
- **THEN** `auditReportContent` recognizes the clean affirmative `PASS` table row and allows it without false-positive rejection.

#### Scenario: Explicit false accusation on exempted pair or contradicting PASS row is blocked
- **WHEN** an audit report contains `"缺陷：将 5131-66-8 错标为丙二醇甲醚，应改为 107-98-2"` or `"| S3 | 缺陷：丙二醇甲醚 5131-66-8 错配 | PASS |"`
- **THEN** `auditReportContent` flags an `INV-CAS-EC1848-01` violation and `lint_audit_false_positives.mjs` exits with status `1`.
