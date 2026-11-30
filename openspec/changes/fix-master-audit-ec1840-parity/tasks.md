# Tasks: Align run_master_msds_audit.mjs & Rerun EC-1840

- [x] **T1 (R1, R2)**: Update `checkS2Indentation` and remove Section 15 exogenous regulation-rewrite assertions in `web/scripts/run_master_msds_audit.mjs`.
- [x] **T2 (R3)**: Run `npm run lint --prefix web` (exit `0`), then instruct Producer (`73789fbe-9747-4d6a-8518-e3b8083a5631`) to rerun `EC-1840` MSDS production & verify full pass (`4 DOCX + 4 PDF`).
