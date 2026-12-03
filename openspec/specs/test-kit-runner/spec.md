# test-kit-runner Specification

## Purpose
Standardize the Test Kit production runner with V2.0 IoC wiring, anti-bypass audit report gates, and multi-source batch production (--sourceDir).

## Requirements

### Requirement: Test Kit IoC Wiring and Anti-Bypass Enforcement
`体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs` SHALL register `userConfigDb` via `registerOrchestratorL1Provider` at startup, SHALL reject `--skipAudit` when `--approveContext2` is active, and SHALL provide `--verifyAuditReports` to verify all 4 required `.md` audit reports exist and pass `lint_audit_false_positives.mjs`.

#### Scenario: Rejecting --skipAudit in approval mode
- **WHEN** `run_standard_production.mjs` is invoked with both `--approveContext2` and `--skipAudit`
- **THEN** it SHALL exit with non-zero code and `[AUDIT_BYPASS_FORBIDDEN_IN_APPROVAL_MODE]`.

#### Scenario: Verifying 4 audit reports completeness
- **WHEN** `--verifyAuditReports` is run against a target directory missing any of the 4 required `.md` reports
- **THEN** it SHALL exit with non-zero code listing the missing reports.

### Requirement: Multi-Source Batch Production (--sourceDir)
`run_standard_production.mjs` SHALL accept `--sourceDir=<DIR>` and `--concurrency=<N>` to process multiple `.docx` source files in parallel with isolated per-model output directories.

#### Scenario: Batch help and sourceDir discovery
- **WHEN** `run_standard_production.mjs --sourceDir=<DIR>` is invoked on an empty or non-existent directory
- **THEN** it SHALL fail explicitly with a clear missing-sources error.
