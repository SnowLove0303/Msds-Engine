# Design: Agent-Pipeline Handshake, Evidence-Bound Audit & Remediation Loop

## Architecture (Zero-Hardcoding L1/L2/L4 Separation)
1. **Dynamic L1 Guidance Handshake (`web/src/agent-handshake-protocol.js`)**:
   - Pure L2 protocol module with zero DB imports, zero FS imports, and zero business/section literals.
   - `computeL1GuidanceManifest({ classificationExamples, labelMappings, governancePolicy })`: hashes the sorted dynamic L1 guidance set into a 16-char SHA-256 `l1GuidanceDigest` and produces `examplesIndex` (`[{ id, category, sectionHint, title }]`).
   - `buildStageAHandoffContract(...)`: emits an Axiom 98 `AWAITING_CALLER_COGNITIVE_ACTION` payload listing all required input/output files (`context1`, `classification.json`, `translations.json`, `review.md`), `redWarningCount`, `l1GuidanceDigest`, `examplesIndex`, and the required `l1GuidanceReceipt` shape.
   - `verifyL1GuidanceReceipt({ submission })`: backward-compatible protocol gate — activates whenever `__review_meta__.l1GuidanceManifest?.digest` is present (so legacy unit tests without manifests continue passing cleanly). Requires:
     - `__review_meta__.l1GuidanceReceipt.acknowledgedDigest === expectedDigest`;
     - `Array.isArray(reviewedExampleIds)` (when `examplesIndex.length > 0`, must contain valid IDs from `examplesIndex`);
     - For every `RED_WARNING` in `contentPolicyReviews`: either a valid `appliedExampleId` from `examplesIndex` or `appliedExampleId === 'NONE_APPLICABLE'` accompanied by a non-empty `resolutionRationale` (`>= 6` chars).
2. **Audit Evidence Chain & Defect Remediation State Machine (`four-layer-content-audit.js` + `run_standard_production.mjs`)**:
   - Stage B writes `deliverables: [{ path, file, sha256, sizeBytes, mtimeMs }]` into `<DOC_ID>_three_task_audit_lock.json`.
   - `--verifyAuditReports` executes `verifyAuditEvidenceChain({ dir, model, lock })`:
     - Re-hashes every deliverable in `lock.deliverables` and blocks on `AUDIT_DELIVERABLE_HASH_MISMATCH` if any file was altered or missing;
     - Verifies presence & freshness of `<DOC_ID>_universal_audit_report.json` (blocks on `AUDIT_PREP_ARTIFACT_MISSING` / `STALE_AUDIT_REAUDIT_REQUIRED`) and cross-checks `errorCount === 0` before allowing `APPROVED_FOR_DELIVERY`;
     - Blocks on `AUDIT_REPORT_HALLUCINATED_ZERO_WARNINGS` if `universal_audit_report.json` reports `warningCount > 0` while any report claims `"0 告警"` / `"0 warnings"` / `"warningCount=0"`;
     - When PDFs are present in `lock.deliverables`, verifies Task 2 report includes real measured PDF page/fill evidence (blocks on `AUDIT_PDF_PHYSICAL_EVIDENCE_MISSING`);
     - **Defect Remediation State Machine**: Whenever `task1Fail || task2Fail || finalVerdict === 'BLOCKED' || openDefects.length > 0`, updates lock `auditStatus = 'AUDIT_DEFECTS_OPEN'`, prints explicit remediation routing (`CONTEXT2_FIXABLE` -> edit Context 2 & re-run Stage B + re-audit; `ENGINE_OR_TEMPLATE_BLOCKER` -> stop and escalate to user), and exits with **code `1`** (never printing `✅ [AUDIT_REPORTS_VERIFIED]` or exiting `0`!).
3. **Permanent Regression Suite (`web/package.json` `test:regression`)**:
   - Consolidates `lint` + `test:smoke` + core invariant tests (`test_topology_pagination_and_s11.mjs`, `test_agent_handshake_and_audit_loop.mjs`, `bilingual-fidelity-gate.test.mjs`, `fingerprint-and-seq-purity.test.mjs`, `outline-folding-and-enum.test.mjs`, `outline-layout-policy.test.mjs`) under a single `npm run test:regression` command.
