# universal-l1-separation Specification

## Purpose
Eliminate punctuation-and-length heuristic role guessing in `template-editor.js` and `universal-mechanical-audit.js`, anchor all domain patterns in L1 `user_config.db` policies, and enforce `LINT-L2-NO-HEURISTIC-SUBLABEL` statically.
## Requirements

### Requirement: Zero Heuristic Role Guessing in Universal Editor & Audit
`template-editor.js` and `universal-mechanical-audit.js` MUST NOT infer `SUB_LABEL` or `PARENT_LABEL` from punctuation/length heuristics (such as `/[：:]$/.test(text) && length <= 45`).
They MUST resolve single-column sub-labels solely from:
1. Approved `Context2` node role (`SUB_LABEL` / `PARENT_LABEL`);
2. Target template physical prototype (`styleProto.bold === true` on the matching template slot);
3. Explicit `L1 user_config.db` user policy / label mappings.

#### Scenario: Punctuation-plus-length guess rejected when L1 and role metadata are absent
- **WHEN** `template-editor.js` renders a single-column cell ending with `:` whose length is `<= 45` without `SUB_LABEL` role or `styleProto.bold`
- **THEN** the editor SHALL NOT promote it heuristically to `SUB_LABEL` bold styling.

### Requirement: L1 User Policy Ownership of Domain Patterns
All domain-specific preamble phrases, parent-header keywords, regulatory citation patterns, narrative exclusion phrases, and bold-label lists in `msds-source-semantic-adapter.js` and `context-governor.js` MUST reside in `L1 user_config.db` (`user_governance_policies` / `user_label_mappings`), with universal modules reading those tables dynamically and falling back strictly to physical typography/structure signals when L1 tables are empty.

#### Scenario: Empty L1 tables trigger pure physical structural fallback
- **WHEN** `user_governance_policies` and `user_label_mappings` contain zero records
- **THEN** `msds-source-semantic-adapter.js` and `context-governor.js` SHALL rely strictly on physical formatting/structural signals without embedded Chinese domain regex literals.

### Requirement: L2 Anti-Heuristic Static Guard
`web/scripts/lint_code_invariants.mjs` MUST block punctuation+length role heuristics (`LINT-L2-NO-HEURISTIC-SUBLABEL`) across purified L2 modules.

#### Scenario: Static guard blocks heuristic role detection
- **WHEN** a purified L2 file introduces a punctuation-and-length sub-label heuristic check
- **THEN** `node web/scripts/lint_code_invariants.mjs` SHALL exit non-zero and emit `LINT-L2-NO-HEURISTIC-SUBLABEL`.
