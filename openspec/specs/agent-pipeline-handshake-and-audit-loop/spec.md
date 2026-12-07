# agent-pipeline-handshake-and-audit-loop Specification

## Purpose
Define zero-hardcoding Agent-Pipeline cognitive handshake protocols (dynamic L1 positive/negative example digest & Axiom 98 Stage A contract), SHA-256 evidence-bound three-task audit verification, non-zero `AUDIT_DEFECTS_OPEN` remediation state-machine routing, unified regression locking, and clean global skill convergence.

## Requirements

### Requirement: Dynamic L1 Guidance Handshake and Axiom 98 Stage A Handoff Contract
Stage A (`--prepareOnly`) **SHALL** dynamically compute a cryptographic digest (`l1GuidanceDigest`) and compact index (`examplesIndex`) of active L1 guidance assets (`user_classification_examples`, `user_label_mappings`, `user_governance_policies`) without hardcoding any example IDs or business terms, embed that manifest into `*_context2_classification.json.__review_meta__`, and print an explicit `AWAITING_CALLER_COGNITIVE_ACTION` handoff listing `classification.json`, `translations.json`, `redWarningCount`, and the L1 guidance index. Stage B (`verifyAgentContext2Submission`) **SHALL** reject submissions that omit or mismatch the dynamic `l1GuidanceReceipt` or resolve `RED_WARNING` entries without citing a valid L1 example ID or `'NONE_APPLICABLE'` with rationale.

#### Scenario: Agent submits Context 2 without acknowledging L1 positive/negative examples
- **WHEN** Stage A embeds `l1GuidanceManifest` in `*_context2_classification.json` and an Agent submits Stage B without matching `l1GuidanceReceipt.acknowledgedDigest`
- **THEN** `verifyAgentContext2Submission` fails with `L1_GUIDANCE_RECEIPT_MISSING_OR_STALE`
- **AND** Stage B refuses to write any DOCX deliverables until the Agent reviews the dynamic L1 examples and submits a valid receipt.

#### Scenario: New L1 example added to database requires zero engine code edits
- **WHEN** a user adds a new positive/negative example row to `user_classification_examples` in `user_config.db`
- **THEN** `computeL1GuidanceManifest` automatically changes `l1GuidanceDigest` and includes the new example ID in `examplesIndex` without any L2 code changes.

### Requirement: Evidence-Bound Three-Task Audit Verification
Stage B **SHALL** record the SHA-256 hash of every generated deliverable in `<DOC_ID>_three_task_audit_lock.json`. `--verifyAuditReports` **SHALL** verify deliverable SHA-256 parity on disk, verify freshness and parity with `<DOC_ID>_universal_audit_report.json` (blocking hallucinated zero-warning claims when `warningCount > 0` and blocking `APPROVED_FOR_DELIVERY` when `errorCount > 0`), and verify measured PDF evidence in the topology audit report whenever PDF deliverables are present.

#### Scenario: Shell audit report with hallucinated zero-warning claim is blocked
- **WHEN** `universal_audit_report.json` reports `warningCount > 0` or `errorCount > 0`, and an Agent writes a template report claiming `0 警告` and `APPROVED_FOR_DELIVERY`
- **THEN** `--verifyAuditReports` fails with a non-zero exit code and reports the exact parity violation.

### Requirement: Non-Zero Blocking Defect Remediation State Machine
Whenever Task 1 or Task 2 reports `FAIL`, Task 3 reports `BLOCKED`, or structured open defects remain unresolved, `--verifyAuditReports` **SHALL** transition `<DOC_ID>_three_task_audit_lock.json` to `auditStatus: 'AUDIT_DEFECTS_OPEN'`, emit remediation routing (`CONTEXT2_FIXABLE` vs `ENGINE_OR_TEMPLATE_BLOCKER`), and exit with non-zero status code `1` (never printing `[AUDIT_REPORTS_VERIFIED]` or exiting `0`).

#### Scenario: Audit detects unresolved defect and writes BLOCKED
- **WHEN** Task 3 final audit report declares `BLOCKED` due to an unresolved content or layout defect
- **THEN** `--verifyAuditReports` sets `auditStatus` to `AUDIT_DEFECTS_OPEN`, prints the required remediation loop, and exits with code `1`.

### Requirement: Unified Permanent Regression Suite and Global Skill Convergence
The repository **SHALL** provide a single `npm run test:regression` command covering static zero-hardcoding lint, template smoke tests, pagination/S11 structural invariants, and Agent handshake/audit-loop contracts. Active global Agent skills **SHALL** expose `context2-content-classification` alongside `msds-production-sop` without conflicting legacy MSDS skills.

#### Scenario: Regression suite catches accidental reintroduction of forbidden heuristic
- **WHEN** a developer modifies L2 pagination or handshake modules and runs `npm run test:regression`
- **THEN** all invariant suites execute deterministically and fail immediately if any previously fixed contract regresses.
