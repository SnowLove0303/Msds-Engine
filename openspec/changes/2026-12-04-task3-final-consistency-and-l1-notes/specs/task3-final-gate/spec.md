## ADDED Requirements

### Requirement: Three-Task Audit Verdict Consistency Gate
`--verifyAuditReports` SHALL reject `APPROVED_FOR_DELIVERY` in `<MODEL>_final_audit_report.md` when Task 1 or Task 2 reports a `FAIL` conclusion, and SHALL record `auditStatus: 'BLOCKED'` in `<MODEL>_three_task_audit_lock.json` when Task 3 concludes `BLOCKED`.

#### Scenario: Task 1 or Task 2 reports FAIL while Task 3 approves delivery
- **WHEN** Task 1 or Task 2 conclusion is `FAIL` and Task 3 contains `APPROVED_FOR_DELIVERY`
- **THEN** `verifyThreeTaskVerdictConsistency` returns `ok: false` and `--verifyAuditReports` exits with code 1.
