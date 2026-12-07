# Change: 2026-12-07-agent-pipeline-handshake-audit-remediation-loop

## Why
Standard MSDS production still suffers from recurring Agent+Pipeline protocol failures without requiring any business hardcoding:
1. Global skill discovery omits `context2-content-classification` while keeping legacy conflicting skills, and Stage A `AWAITING_AGENT_PROOFREAD` omits `classification.json`, `RED_WARNING` counts, and L1 `user_classification_examples` indices;
2. L1 positive/negative examples (`user_classification_examples`) are only appended as trailing prose in `*_context2_review.md` without a dynamic digest handshake or per-warning attestation;
3. `--verifyAuditReports` only checks filename substrings and `结论: FAIL`, allowing shell reports without deliverable SHA-256 binding, machine-ledger parity, or PDF verification evidence — and even exits `0` with a green checkmark when `finalVerdict === 'BLOCKED'`;
4. Existing regression checks are fragmented across 100+ ad-hoc files while `npm run test:smoke` runs only 1 file, allowing previously fixed features to regress silently.

## What Changes
- **T-01 (L2 Pure Protocol)**: Create cohesive module `web/src/agent-handshake-protocol.js` (`computeL1GuidanceManifest`, `buildStageAHandoffContract`, `verifyL1GuidanceReceipt`) with zero business literals and wire it into `production-orchestrator.js`, `context-universal-governor.js`, and `run_standard_production.mjs`.
- **T-02 (L2 Audit Evidence Chain & Remediation State Machine)**: Upgrade `web/src/audit/four-layer-content-audit.js` and `run_standard_production.mjs` (`--verifyAuditReports`) to bind deliverable SHA-256 manifests, enforce audit-prep artifact freshness + anti-hallucination parity against `universal_audit_report.json` + PDF physical check evidence, and enforce non-zero exit + `AUDIT_DEFECTS_OPEN` remediation routing (`CONTEXT2_FIXABLE` vs `ENGINE_OR_TEMPLATE_BLOCKER`) whenever `BLOCKED`, `FAIL`, or open defects exist.
- **T-03 (Permanent Regression Suite)**: Add permanent zero-hardcoding regression tests `web/tests/test_topology_pagination_and_s11.mjs` and `web/tests/test_agent_handshake_and_audit_loop.mjs` and wire `test:regression` in `web/package.json` and root `package.json`.
- **T-04 (Skill Convergence & SOP)**: Sync `context2-content-classification` into global `~/.agents/skills/`, archive conflicting legacy/backup MSDS skills out of global active discovery, and sync `msds-production-sop/SKILL.md`.
- **T-05 (Verification, OrthoAudit, Docker Sync & Closure)**: Pass `npm run test:regression`, independent `/ortho-audit` (`APPROVED`), Docker rebuild (`HTTP:200`), E2E `--verifyAuditReports` pass + simulated `BLOCKED` non-zero block check, OpenSpec archive, and git push.

## Impact
- **Affected specs**: `agent-pipeline-handshake-and-audit-loop` (new capability)
- **Affected code**: `web/src/agent-handshake-protocol.js` (new), `web/src/context-universal-governor.js`, `web/src/production-orchestrator.js`, `web/src/audit/four-layer-content-audit.js`, `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs`, `web/package.json`, `package.json`, `web/tests/test_topology_pagination_and_s11.mjs` (new), `web/tests/test_agent_handshake_and_audit_loop.mjs` (new).
- **Zero business hardcoding**: All example lists, rule titles, SHA-256 manifests, and audit counts are computed dynamically at runtime from L1 DB and generated artifacts.
