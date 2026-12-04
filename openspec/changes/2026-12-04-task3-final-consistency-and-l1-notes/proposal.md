# Proposal: Task 3 Verdict Consistency Gate & L1 Consolidation Notes

## Why
`--verifyAuditReports` previously did not cross-check whether Task 3's final verdict (`APPROVED_FOR_DELIVERY` vs `BLOCKED`) contradicted Task 1 or Task 2 `FAIL` conclusions, and always marked `three_task_audit_lock.json` as `VERIFIED` even when Task 3 concluded `BLOCKED`. Template 3 also lacked a dedicated summary section for non-blocking `PASS_WITH_NOTE` items and L1 TM/policy consolidation suggestions.

## What Changes
- Add `verifyThreeTaskVerdictConsistency` in `web/src/audit/four-layer-content-audit.js` to detect contradictions (`Task 1/2 FAIL` vs `APPROVED_FOR_DELIVERY`) and report `finalVerdict`.
- Wire `verifyThreeTaskVerdictConsistency` into `Kit/run_standard_production.mjs` (`--verifyAuditReports`) and set `lock.auditStatus` to `'BLOCKED'` when `finalVerdict === 'BLOCKED'`.
- Add `PASS_WITH_NOTE` & L1 consolidation summary section to Template 3 in `Kit/AUDIT_REPORT_TEMPLATES.md`.
- Add unit tests in `web/tests/test_task3_verdict_consistency.mjs`.
