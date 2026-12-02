## ADDED Requirements

### Requirement: Semantic-First KV Matching & Label Safety
In `compileTopologyOps`, regular KV/merged rows SHALL prioritize semantic anchor matching (`normAnchor` on `cleanKey` / `labelCn` / `labelEn`) before reusing unused template slots by position. When a template slot is reused without a semantic anchor match (`isSemanticMatch === false`), or when `lang !== 'zh'` and the template's `cell0` contains CJK characters, `cell0` SHALL be overwritten with the Context 2 target-language label (`seqPrefixLabel`) instead of preserving the template's `cell0` text.

#### Scenario: Missing intermediate property in template does not shift subsequent rows
- **WHEN** source Section 9 contains `9.10 Vapor pressure` followed by `9.11 Relative vapor density`, and the target template lacks `Vapor pressure` at row 10 (`9.10` is `Relative vapor density`)
- **THEN** `Relative vapor density` matches the template's `Relative vapor density` row semantically, and `Vapor pressure` writes `9.10\tVapor pressure:` into `cell0` of its allocated slot without shifting `9.11–9.23`.

#### Scenario: Dirty CJK template label rejected in non-ZH deliverable
- **WHEN** `lang === 'en'` and a template row's `cell0` contains CJK characters
- **THEN** `resolveCell0Label` rejects `rawTplLabel` and emits the clean `seqPrefixLabel` from Context 2.

### Requirement: Non-ZH CJK Leakage & Label-Value Consistency Audit Gates
`universal-mechanical-audit.js` SHALL emit `ERROR` findings when:
1. A non-ZH deliverable contains CJK characters (`[\u4e00-\u9fff]`) in body/header/footer text (`CJK_LEAKAGE_IN_NON_ZH_DELIVERABLE`).
2. A 2-column KV output row pairs a `cell1` value with a `cell0` label that semantically conflicts with the Context 2 item owning that `cell1` value (`LABEL_VALUE_SEMANTIC_MISMATCH`).

#### Scenario: CJK leakage or label-value mismatch blocks release
- **WHEN** an English deliverable contains CJK characters in a table cell or pairs `"Relative vapor density:"` with `"Approx. 130 hPa at 50°C"`
- **THEN** `auditStructureAndLayoutHealth` records `ERROR` findings (`CJK_LEAKAGE_IN_NON_ZH_DELIVERABLE` / `LABEL_VALUE_SEMANTIC_MISMATCH`).
