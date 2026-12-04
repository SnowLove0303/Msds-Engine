## ADDED Requirements

### Requirement: Four-Layer Full-Matrix Content Audit Preparation
The Task 1 preparation pipeline SHALL compare four layers: Raw Source (lossless extraction bypassing semantic filters), Context 1, Context 2, and 100% of final DOCX and PDF deliverables in `targetDir`, outputting a quantitative entity conservation matrix (`CAS` diff, `modelCode` hit, char count/ratio, non-ZH CJK residue) and dynamic L1 Oracle references.

#### Scenario: Full-matrix preparation on targetDir with 4 DOCX and 4 PDF
- **WHEN** `generate_context3_report.mjs` or `run_three_task_audit_prep.mjs` is invoked with `--targetDir`
- **THEN** all DOCX and PDF deliverables in `targetDir` are inspected and summarized in `<DOC_ID>_context3.md`, while preserving backward compatibility for `--cn`/`--en`.

### Requirement: Deliverable Coverage Gate in Audit Report Verification
`--verifyAuditReports` SHALL verify that `<MODEL>_content_audit_report.md` and `<MODEL>_final_audit_report.md` explicitly reference all `.docx` and `.pdf` deliverables present in `targetDir`.

#### Scenario: Report omits one deliverable from targetDir
- **WHEN** `targetDir` contains 8 deliverables and `<MODEL>_content_audit_report.md` omits one filename
- **THEN** `--verifyAuditReports` fails with a clear missing-coverage error.
