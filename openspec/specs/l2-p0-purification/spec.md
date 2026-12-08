# l2-p0-purification Specification

## Purpose
Require P0 purification removing section-number branches, company/brand names, and Chinese business-domain header regexes from core topology, rendering, and annotation engines under continuous `LINT-L2-NO-SECTION-HARDCODE` static gating.
## Requirements

### Requirement: REQ-01 L2 P0 三模块零章节特判与零企业词
- `topology-matcher.js`, `render-utils.js`, `annotation-engine.js` MUST NOT contain `sectionNumber === <digit>`, `s === <digit>`, `冠志`, `国彩`, `Guanzhi`, `Guocai`, or Chinese business-domain header regexes.

#### Scenario: REQ-01 L2 P0 三模块零章节特判与零企业词 verified
- **WHEN** validating behavior governed by `REQ-01 L2 P0 三模块零章节特判与零企业词`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: REQ-02 静态 Lint 永久阻断
- `lint_code_invariants.mjs` MUST enforce `LINT-L2-NO-SECTION-HARDCODE` across all purified L2 modules (`template-topology-recognizer.js`, `topology-classification-schema.js`, `topology-plugin-slot.js`, `topology-matcher.js`, `context-universal-governor.js`, `render-utils.js`, `annotation-engine.js`, `sentence-translator.js`, `universal-mechanical-audit.js`).

#### Scenario: REQ-02 静态 Lint 永久阻断 verified
- **WHEN** validating behavior governed by `REQ-02 静态 Lint 永久阻断`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.
