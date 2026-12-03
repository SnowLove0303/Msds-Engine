# Universal Quality Audit Specification

## ADDED Requirements

### Requirement: Topology-Parameterized Mechanical Audit
`web/src/universal-mechanical-audit.js` MUST audit output deliverables dynamically against the target template's `StandardTopology` parameters ($X$)—including table widths, column counts, and typography/role style tokens—without hardcoding any numeric layout constants or fixed section counts.

#### Scenario: Heterogeneous output conforms to arbitrary target topology parameter X
- **WHEN** `auditTopologyParameterConformance(outputTopo, targetTopo)` runs on a 3-section output whose target topology specifies `standardTableWidthDxa: 8500` and `columnCount: 2`
- **THEN** it passes if output matches `8500` and `2`, and fails with a parameter mismatch finding if output deviates.

### Requirement: Standard Workflow Stage Compliance & Delivery Report Closure
The audit engine MUST verify standard workflow stage progression, verify `Context2` CAS/numeric fingerprint conservation, and output a structured JSON + Markdown delivery audit report.

#### Scenario: Stage compliance and delivery report generation
- **WHEN** `generateUniversalAuditReport` is called after `produceStandardDeliverables`
- **THEN** it outputs a structured JSON object and Markdown report summarizing stage compliance, topology conformance, fingerprint verification, and deliverable files.

### Requirement: Zero Company/8-Format Hardcoding in Staged Audit
`web/src/staged-mechanical-audit.js` MUST load presets from `user-config-db.js`, discover deliverables dynamically, and contain zero hardcoded company names or fixed 8-format file lists.

#### Scenario: Lint verifies audit modules purity
- **WHEN** `npm run lint --prefix web` runs
- **THEN** `universal-mechanical-audit.js` and `staged-mechanical-audit.js` MUST pass with 0 brand/8-format violations.
