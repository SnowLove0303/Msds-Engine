# Specification: Production Freeze Lockdown & Protected Objects Registry

## ADDED Requirements

### Requirement: Production Freeze Lockdown (REQ-1)
During any MSDS/SDS production task, the system SHALL enforce a strict production freeze. Agents SHALL NOT modify any underlying engine code, topology rules, typography tokens, mechanical audit rules, lint rules, or locked master templates in order to make a single model or task pass.

#### Scenario: Agent encounters a production issue on a new model
- **WHEN** an Agent runs an MSDS production task and encounters an unexpected classification, layout, or audit failure
- **THEN** the Agent SHALL NOT edit any file in the Protected Program Objects Registry
- **AND** the Agent SHALL halt production and escalate to the user.

---

### Requirement: Protected Program Objects Registry & SHA-256 Manifest (REQ-2, EXT-1)
The repository SHALL maintain an explicit, authoritative Protected Program Objects Registry in `FROZEN_PROGRAM_OBJECTS.json` and document it across core governance files. Every protected object's SHA-256 digest SHALL be verified by `web/scripts/verify_frozen_objects.mjs` (`npm run lint:freeze`).

#### Scenario: Integrity verification detects unauthorized modification
- **WHEN** `npm run lint:freeze` is executed after any protected file has been modified without user-authorized manifest update
- **THEN** `verify_frozen_objects.mjs` SHALL print the exact modified file path(s), expected vs. actual SHA-256 hashes, and exit with non-zero code `1`.

#### Scenario: Integrity verification passes on clean frozen state
- **WHEN** all protected objects match their recorded SHA-256 digests in `FROZEN_PROGRAM_OBJECTS.json`
- **THEN** `verify_frozen_objects.mjs` SHALL exit with code `0`.

---

### Requirement: Mandatory Standard 7-Step Workflow Exclusivity (REQ-3)
All MSDS production tasks SHALL execute exclusively through the standard 7-step two-stage workflow (`体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs` orchestrating `web/src/production-orchestrator.js`), and all deliverable audits SHALL execute through `run_three_task_audit_prep.mjs` and the standard 3-task audit protocol.

#### Scenario: Prohibited ad-hoc production bypass
- **WHEN** an Agent attempts to produce or patch MSDS DOCX/PDF deliverables via ad-hoc XML/python-docx scripts or partial pipeline shortcuts
- **THEN** the action SHALL be classified as a severe governance violation and rejected.

---

### Requirement: Blocked-Stop-and-Report Protocol with Error Taxonomy (REQ-4, EXT-2)
When an unresolvable failure occurs during standard 7-step production or audit, the Agent SHALL immediately stop and submit a structured **《生产阻塞详细故障报告》** to the user without modifying any protected object.

#### Scenario: Structured escalation report on production blocker
- **WHEN** production or audit fails and cannot be resolved via standard Context 2 translation review (`--translations`)
- **THEN** the Agent SHALL report:
  1. Product model, source file path, and failed workflow phase (Stage 1~7 or Audit Task 1~3);
  2. `error_taxonomy` code(s) from `web/data/msds_optimization_corpus.db` (e.g., `ERR-CLS-001..005`, `ERR-SYM-001`, `ERR-TOPO-001`, `ERR-AUD-001`);
  3. Exact verbatim comparison across Raw Source, Context 1, Context 2, and Context 3 / Deliverable XML;
  4. Suspected responsible module (read-only diagnosis only) and awaiting user decision on which object (if any) may be unlocked.

---

### Requirement: System-Wide Constitutional Integration (REQ-5)
The production freeze rules, protected objects list, standard 7-step exclusivity, and blocked-stop-and-report protocol SHALL be embedded into `AGENTS.md`, `PROJECT_CONSTITUTION.md`, `MAINTENANCE_GUIDE.md`, and `体系交接文档/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md`.
