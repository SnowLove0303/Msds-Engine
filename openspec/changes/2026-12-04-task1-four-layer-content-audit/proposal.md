# Proposal: Upgrade Agent Task 1 to Four-Layer Content Audit & Full-Matrix Conservation

## Why
Agent Audit Task 1 previously used a 3-layer comparison (`Context 1` vs `CN/EN DOCX` via `--cn`/`--en`), which:
1. Omitted `Context 2` governance state and raw lossless source extraction independent of semantic filters;
2. Covered only a single CN/EN DOCX pair rather than all deliverables (e.g., 4 DOCX + 4 PDF) in `targetDir`;
3. Did not automatically compute 1:1 entity conservation (CAS diff, model code hit, char ratio, non-ZH CJK residue) across all DOCX and PDF deliverables.

## What Changes
- Add `web/src/audit/four-layer-content-audit.js` implementing lossless 4-layer extraction (Raw Source via `recognizeDocumentUniversal`/`pdftotext` <-> `Context 1` <-> `Context 2` <-> all DOCX & PDF deliverables in `targetDir`), generic entity conservation (`CAS`, `H/P` codes, `modelCode`, char ratio, CJK residue), and deliverable-coverage verification.
- Upgrade `web/scripts/generate_context3_report.mjs` and `Kit/run_three_task_audit_prep.mjs` to support `--targetDir` full-matrix discovery (preserving `--cn`/`--en` backward compatibility) and dynamically cite `legal-invariants-oracle.json` for allowed L1/L2 content orchestration.
- Upgrade `Kit/run_standard_production.mjs` (`--verifyAuditReports`) to enforce full deliverable coverage in Task 1 and Task 3 reports.
- Align `Kit/AUDIT_REPORT_TEMPLATES.md` and `docs/AGENT_TASK1_CONTENT_AUDIT_METHODOLOGY.md` to the 4-layer model and "source inheritance + L1/L2-authorized orchestration" adjudication criteria.

## Impact
- New module: `web/src/audit/four-layer-content-audit.js`.
- Updated scripts/docs: `web/scripts/generate_context3_report.mjs`, `Kit/run_three_task_audit_prep.mjs`, `Kit/run_standard_production.mjs`, `Kit/AUDIT_REPORT_TEMPLATES.md`, `docs/AGENT_TASK1_CONTENT_AUDIT_METHODOLOGY.md`.
- Zero business/model/company hardcoding.
