# Proposal: Collect-All Validation Diagnostics & Detailed Error Log

## Why
Currently, when Context 2 validation or topology compilation fails during Stage B (`[TOPOLOGY_COMPILE_BLOCKED]`), `compileTopologyOps` in `web/src/topology-matcher.js` only formats summary counts (`untranslated=...`, `numericMismatch=...`, `fidelityIssues=...`) and throws immediately on the first failing target in `web/src/production-orchestrator.js`. This forces users and Agents into a slow "fix one error, re-run, hit the next error" loop and hides the exact section, slot, rule, source text, and remedy hint.

## What Changes
- **Universal Error Diagnostics Collector & Formatter (L2 Pure Utility)**: Add a generic diagnostic collector/formatter (`web/src/error-diagnostics.js`) that normalizes Context 2 validation items (`untranslatedItems`, `numericMismatches`, `casMismatches`, `fidelityIssues`, empty sections, fact fingerprint failures) and topology/editor compilation exceptions into structured entries (`code`, `stage`, `target`, `sectionNumber`, `slotId`, `role`, `reason`, `cnSource`, `currentValue`, `remedyHint`).
- **Detailed `[TOPOLOGY_COMPILE_BLOCKED]` Error Payload (`topology-matcher.js`)**: Include itemized diagnostic details in the thrown error (and attach `err.diagnostics` array) instead of count-only summaries.
- **Collect-All Across Targets & Auto `.log` Persistence (`production-orchestrator.js`)**: Collect all Context 2 pre-validation issues and per-(preset × language) topology compilation / editor execution errors across the batch before aborting, write `<DOC_ID>_error_diagnostics.log` into `targetDir`, and print both the detailed error list and the `.log` file path in the thrown message.

## Impact
- Affected L2 files: `web/src/error-diagnostics.js` (new), `web/src/topology-matcher.js`, `web/src/production-orchestrator.js`.
- Affected tests: `web/tests/test_collect_all_diagnostics.mjs` (new unit/integration test).
- Zero business hardcoding; all blocking gates remain strictly fail-closed (Exit Code != 0).
