## Context
After prior L2 purification rounds, all 82 active non-legacy/non-controller modules in `web/src/` contain `0` instance-specific literals (`PA-*`, `PU-*`, `OS-*`, `Guanzhi`, `Guocai`), and 72/82 modules contain `0` MSDS domain literals. The remaining 10 modules split into two groups:
- **L3 Adapters (4 files)**: `source-semantic-parsers.js`, `msds-handoff.js`, `source-semantic-classifier.js`, `source-semantic-recognizer.js` already accept partial L1 `domainPack` overrides, but retain inline fallback dictionaries/regexes (`SECTION_ALIAS_GROUPS`, `SECTION_KEYWORDS`, `classifyNote`, `parseSection2` GHS rules).
- **L2 Governance/Audit (6 files)**: `section-pipeline-builders.js`, `context2-markdown.js`, `content-role-policy.js`, `four-layer-content-audit.js`, `error-diagnostics.js`, `stage-audit-runner.js` contain 14 domain-flavored display/fallback literals (`'非危险货物'`, `'GHS判定'`, `'象形图'`, `'CAS 编码'`).

## Three-Way Architectural Split (L0–L4 & Class A–D)
| Asset Category | Layer | Files | Class A–D Boundary |
| :--- | :---: | :--- | :--- |
| **Engine Primitives** | L2 / L3 | `source-semantic-{classifier,recognizer,parsers}.js`, `msds-handoff.js`, `section-pipeline-builders.js`, `context2-markdown.js`, `content-role-policy.js`, `four-layer-content-audit.js`, `error-diagnostics.js`, `stage-audit-runner.js` | **Class D / Class C**: Generic rule executors, regex/alias evaluators, and neutral diagnostic formatters (`0` inline domain tables; `< 51,200 B` per module). |
| **Pluggable Schema** | L1 | `web/src/packs/msds-chemical-domain-pack.json` | **Class B**: Holds `sourceSectionKeywords`, `sourceExtractionRules.multiLineOutlineTriggerPattern`, `sourceSemanticParserRules`, `context1MarkdownLabels`, `context2MarkdownLabels`, `handoffRules.{sectionAliasGroups,missingValuePattern,noteClassificationRules}`, `defaultFallbacks.generalStatementCnNonDangerous`, and `auditDomainTerms`. |
| **Sample Fixtures & Guards** | L4 / Test | `web/scripts/lint_code_invariants.mjs`, `web/tests/test_zero_hardcoding_e2e.mjs`, `web/tests/test_l3_l1_externalization_parity_and_heterogeneous.mjs` | Verifies both 100% MSDS parity and `git diff == 0` blind non-MSDS domain swap (e.g., Battery Pack BOM / Medical Device IFU). |

## Axiom 85 4D Universality Justification (for L2/L3 Engine Edits)
1. **De-Fixture Validity**: Deleting all MSDS/chemical packs and samples leaves every L2/L3 function compiling and executing cleanly on arbitrary domain schemas (e.g., `{ sectionAliasGroups: { 1: [['part_no', '零件号']] }, sectionKeywords: { 1: 'BOM' } }`).
2. **Irreducibility to L1**: The L2/L3 edits are purely rule-execution interpreters, safe regex compilers, and IoC parameter pass-throughs that cannot exist in JSON data alone.
3. **Universal Invariants**: Section matching (`compileSectionKeywords`), alias-to-slot indexing (`buildAliasSlotIndex`), note classification (`classifyNoteByRules`), and neutral identifier labeling (`formatTermLabel`) operate solely on structural keys and injected regex/string maps.
4. **>= 2 Orthogonal Scenarios**: Verified on (a) 62-model MSDS chemical corpus (`ok: 62, err: 0`) and (b) blind non-MSDS domains (Battery BOM & Industrial Machinery Spec) with `0` L2/L3 code edits.

## Examples (Input -> Rule -> Output)
- **Positive (MSDS Default IoC)**: `canonicalSlotId(2, 'GHS分类')` with default L1 pack -> `'ghs_classes'`.
- **Orthogonal Blind Domain**: `canonicalSlotId(1, '电芯型号', { sectionAliasGroups: { 1: [['cell_model', '电芯型号']] } })` -> `'cell_model'`, while `canonicalSlotId(2, 'GHS分类', { sectionAliasGroups: {} })` -> `'s2:ghs分类'` (zero MSDS leakage).
- **Negative / Fail-Closed**: Injecting invalid regex string `missingValuePattern: '[unclosed'` throws explicit `[L1_RULE_CONFIG_ERROR]` instead of silent catch.

## Risks / Trade-offs
- **Legacy Callers**: Existing callers invoking `canonicalSlotId(sec, label)`, `detectSectionHeaderInText(text)`, or `serializeContext2ToMarkdown(ctx2)` without options must keep identical behavior via L1 default pack IoC loading (in L3) or neutral defaults (in L2), ensuring zero regression in all 16+ regression test suites.
- **Module Size Ceiling**: Every L2/L3 module remains strictly `< 51,200 B`.
