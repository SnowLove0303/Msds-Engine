# Specification: Error Log Governance & Auto-Ingestion

## ADDED Requirements

### Requirement: Structured Error Classification & Fingerprinting (REQ-1, REQ-3)
The system SHALL normalize workflow and audit errors into structured records containing `taxonomy_code`, `phase`, `rule_id`, and a model-agnostic `error_signature` (SHA-256 digest of normalized pattern + phase + taxonomy_code) so identical root causes across different models aggregate under one signature.

#### Scenario: Same root cause across two different models
- **WHEN** `PA-4840` and `PA-4910` fail on the same S8.2 OEL rule or S11 split rule
- **THEN** both errors SHALL produce the exact same `error_signature`
- **AND** `error_signatures.occurrence_count` SHALL increment to `2` with both models recorded in `affected_models_json`.

### Requirement: Automatic Error Ingestion on Production/Audit Failure (REQ-2)
Every uncaught exception or Stage 6 audit failure in `produceStandardDeliverables` or `run_standard_production.mjs` SHALL automatically persist into `user_exec_logs.db` (`error_signatures`, `error_occurrences`, and `workflow_errors`) without manual intervention.

### Requirement: Regression Detection (REQ-3, EXT-3)
When an incoming `error_signature` matches a signature previously marked `RESOLVED`, the system SHALL flag `is_regression = 1` and emit a `[REGRESSION / 历史问题复发]` alert.

### Requirement: Anti-False-Positive Exemption (REQ-5)
When an `error_signature` is marked `FALSE_POSITIVE` (or matches `legal-invariants-oracle.json`), subsequent occurrences SHALL be recorded with `exempted_as_false_positive = 1` and SHALL NOT be counted as active blocking defects.

### Requirement: Root-Cause Diagnostics & Freeze Escalation Report (REQ-4, EXT-1, EXT-2)
`web/scripts/query_error_logs.mjs` SHALL support querying Top recurring errors, open blockers, regressions, per-model history, status transitions, and generating a 《生产阻塞详细故障报告》 linked with `msds_optimization_corpus.db` `error_taxonomy`.
