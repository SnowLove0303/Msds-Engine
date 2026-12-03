## ADDED Requirements

### Requirement: Zero Heuristic Role Guessing in Universal Editor & Audit
`template-editor.js` and `universal-mechanical-audit.js` MUST NOT infer `SUB_LABEL` or `PARENT_LABEL` from punctuation/length heuristics (such as `/[：:]$/.test(text) && length <= 45`).
They MUST resolve single-column sub-labels solely from:
1. Approved `Context2` node role (`SUB_LABEL` / `PARENT_LABEL`);
2. Target template physical prototype (`styleProto.bold === true` on the matching template slot);
3. Explicit `L1 user_config.db` user policy / label mappings.

### Requirement: L1 User Policy Ownership of Domain Patterns
All domain-specific preamble phrases, parent-header keywords, regulatory citation patterns, narrative exclusion phrases, and bold-label lists in `msds-source-semantic-adapter.js` and `context-governor.js` MUST reside in `L1 user_config.db` (`user_governance_policies` / `user_label_mappings`), with universal modules reading those tables dynamically and falling back strictly to physical typography/structure signals when L1 tables are empty.

### Requirement: L2 Anti-Heuristic Static Guard
`web/scripts/lint_code_invariants.mjs` MUST block punctuation+length role heuristics (`LINT-L2-NO-HEURISTIC-SUBLABEL`) across purified L2 modules.
