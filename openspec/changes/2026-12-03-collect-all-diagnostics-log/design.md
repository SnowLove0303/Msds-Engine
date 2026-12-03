# Design: Collect-All Validation Diagnostics & Detailed Error Log

## 1. Tri-Partite Accounting & Class A–D Boundary
- **Engine Primitives (L2)**: `web/src/error-diagnostics.js` (new pure diagnostic normalizer/formatter), `web/src/topology-matcher.js`, `web/src/production-orchestrator.js`.
- **Pluggable Schema / L1**: Unchanged; rule IDs and reasons flow dynamically from `context2.validation` without any hardcoded model/company/section literals.
- **Classification**: **Class D (Missing Universal Engine Primitive)** — generic error aggregation and structured `.log` persistence for any document/preset/language.

## 2. Axiom 85 Four-Dimensional Universality Proof
1. **Context Stripping**: Diagnostic collector operates purely on generic validation arrays (`untranslatedItems`, `numericMismatches`, `casMismatches`, `fidelityIssues`) and caught `Error` objects; zero hardcoded product names, companies, or domain phrases.
2. **Non-Externalizable Core**: Aggregation across the compilation loop and formatting thrown error + `.log` must live inside L2 `topology-matcher.js` & `production-orchestrator.js` where exceptions are thrown.
3. **Universal Invariant**: `Any validation/compile failure -> Collect all items across all stages/targets -> Persist <DOC_ID>_error_diagnostics.log -> Throw enriched Error with itemized summary + log path`.
4. **>= 2 Orthogonal Variants**:
   - **Positive Example**: Context 2 has 2 `fidelityIssues` + 1 `numericMismatch` -> collector emits all 3 itemized entries in `<DOC_ID>_error_diagnostics.log` and in the Error message.
   - **Orthogonal Variant**: Custom third-party template missing section topology for `en` while `zh` has a Context 2 `casMismatch` -> both errors are collected and reported together in one run.
   - **Boundary / Negative Example**: Clean Context 2 and valid templates -> 0 diagnostics collected, no error `.log` written, pipeline proceeds normally.
