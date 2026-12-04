# Design: Task 3 Verdict Consistency Gate

- `verifyThreeTaskVerdictConsistency({ dir, model })` parses conclusion markers in `<model>_content_audit_report.md`, `<model>_topology_audit_report.md`, and `<model>_final_audit_report.md`.
- If Task 1 or Task 2 states `FAIL` in its conclusion and Task 3 states `APPROVED_FOR_DELIVERY`, `--verifyAuditReports` exits non-zero.
- If Task 3 states `BLOCKED`, `three_task_audit_lock.json` records `auditStatus = 'BLOCKED'` instead of `'VERIFIED'`.
