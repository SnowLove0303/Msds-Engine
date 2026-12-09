# l2-failclosed-and-runtime-resilience Specification

## Purpose
Eliminate P0 runtime crash hazards (`ReferenceError`/`NaN`/`TypeError`), silent error swallowing blocks, Fail-Open cognitive/content/topology audit gates, asymmetric sentence truncation bypasses, and missing channel-rule forwarding in core orchestration and auditing modules.

## Requirements

### Requirement: Runtime Null-Safety & Fail-Fast Error Visibility (`[ISSUE-01]..[ISSUE-08]`, `[ISSUE-15]`)
All L2/L3/Audit modules MUST avoid undeclared identifier references, coerce numeric metrics cleanly from structured topology fields (without `Number(object)` `NaN` bugs), preserve fallback CLI executable paths when OS-level PDF backends (e.g., Windows COM) fail, normalize template lookups consistently across explicit languages, forward L1 `unitFormattingRules` through row restructuring callers, and surface or log all parse/runtime failures explicitly without empty `catch {}` blocks or corrupted oracle exemptions.

#### Scenario: Multi-column headers, media transfers, preset regex failures, and COM fallback execute without crashes or silent swallows
- **WHEN** `applyGlobalTypographyProjection` hits structured multi-column headers, `bindEntityPresetToDocument` catches invalid matchers, `transferDrawingToCell` receives media bytes, `recognizeTemplateTopology` computes table widths from `{ w, type }`, `legacy8FormatAudit` or `getDefaultUserTemplate(lang)` runs, or `convertBatchDocxToPdf` falls back from Windows COM failure
- **THEN** zero `ReferenceError` or `TypeError` exceptions occur, valid table widths extract exact integers, fallback paths execute cleanly, invalid oracle JSON throws immediately rather than returning empty exemption sets, and zero silent empty `catch {}` blocks remain across audited L2/L3/audit files.

---

### Requirement: Fail-Closed Cognitive Gates, Symmetric Sentence Fidelity & Complete Role Audits (`[ISSUE-09]..[ISSUE-11]`)
`produceStandardDeliverables`, `runUniversalDeliverableAudit`, `audit-planner`, `universal-mechanical-audit`, `four-layer-content-audit`, `annotation-engine`, and `sentence-translator` MUST operate Fail-Closed by default unless explicit caller review tokens/fixtures are supplied, reject ambiguous or conflicting verdicts (`BLOCKED` precedence over `APPROVED`), verify all declared roles including `VALUE` against true merged prototypes & outline contexts without magic fallbacks, and enforce symmetric multi-sentence fidelity without splitting prose clauses on ASCII colons (`:`).

#### Scenario: Unreviewed deliverables, colon-masked omissions, and missing `VALUE` role style drifts are deterministically blocked
- **WHEN** Stage B or deliverable audit runs without verified `reviewedByAgent` / `allSegmentsReviewed` / `approveContext2` credentials, when an audit directory contains no files matching the requested `modelCode`, when bilingual sentences contain `Label: Truncated sentence.` dropping additional clauses, or when a two-column `VALUE` cell diverges from `EffectiveTopology`
- **THEN** each defect triggers an explicit machine-checkable failure rather than falling open to `PASS` or skipping numeric/fidelity verification.
