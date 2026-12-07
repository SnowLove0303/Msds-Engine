# Change: Stage A–B Contract Closure, Row Restructure Null/Grid Alignment, Bidirectional Lookup & Real E2E Gate

## Why
Live reproduction of Stage B (`--approveContext2`) on the real production-Agent-governed `PA-4300F` `Context 2` exposed systematic contract fractures between Stage A outputs and Stage B consumers (explaining repeated production failures including `MSDS_Agent_Issues_And_Mistakes_Log.md` Entry #25):
1. Stage A serializes `lineIndex: null` on all row-table nodes (`topology-classification-schema.js`), while Stage B filters with strict `lineIndex === undefined` / `lineIndex !== undefined`, wiping out every section in `restructuredSections` (`S3`, `S5`, `S6`, `S7`, `S10`, `S11`) down to an empty header-only table.
2. Row restructure filters also discard `gridType === 'full_width'` even for row-level merged rows (`EXPLANATION`, `PREAMBLE_ROW`, `NOTE_ROW`, `REGULATION_ITEM` with `lineIndex: null`), dropping valid single-column intro/note rows.
3. `materializeRestructuredRowItems` only recognizes `2_COL_KV` (ignoring Stage A's canonical `gridType: 'kv'`), collapsing all restructured 2-column rows into `1_COL_MERGED`.
4. For English source documents, `parseSeqLabel` appends a Chinese full-width colon `：`, and `resolveCn` executes before `normalizeEnText` (`：` -> `:`), causing guaranteed `UNTRANSLATED` deadlocks even when `translations.json` contains 100% of required translations.
5. Restructured section fact fingerprinting treats leading structural row index prefixes (e.g. `6.2`, `11.8`) as missing scientific measurements, and `collectSemanticTextForFingerprints` leaks OOXML/typography coordinate numbers from `context1.sections[*].rows`.
6. Restructured `SECTION_HEADER` overwrites already-translated Chinese headers with untranslated English source `node.textCn`, and emits `role: 'SEQUENCED_LABEL'` instead of normalized `role: 'SEQ_LABEL'` expected by `topology-matcher.js`.
7. Stage B lacks bidirectional `allSegmentsReviewed` gating for `en -> zh`-only runs and does not auto-load the sibling `${model}_context2_translations.json` when `--translations` is omitted.
8. `npm run test:regression` had only synthetic fixture unit tests (which omitted `lineIndex`) and lacked a real Stage A -> Row Restructure -> Stage B -> Stage 06 E2E regression test.

## What Changes (Dual-List Authorization)

### A. Proposed Mutation List (拟变清单与因果)
| Layer / Class | Target File | Root Cause & Atomic Issues |
| :--- | :--- | :--- |
| L2 (Class D) | `web/src/production-orchestrator.js` | Fix `lineIndex != null` / `lineIndex == null` & remove `gridType !== 'full_width'` row-drop (`[ISSUE-01]`, `[ISSUE-02]`); pass `sourceLanguage` & reverse-resolve EN-source S2/restructured nodes (`[ISSUE-06]`); auto-load sibling `${effectiveModel}_context2_translations.json` & generalize `allSegmentsReviewed` gate for `en->zh` (`[ISSUE-07]`). |
| L2 (Class D) | `web/src/context2-row-restructure.js` | Fix `lineIndex == null` & remove `gridType !== 'full_width'` (`[ISSUE-01]`, `[ISSUE-02]`); recognize `gridType === 'kv'` as `2_COL_KV` (`[ISSUE-03]`); normalize `SEQUENCED_LABEL` -> `SEQ_LABEL` and preserve/resolve bilingual `SECTION_HEADER` & EN-source rows (`[ISSUE-06]`); strip leading structural sub-index `^\s*<sec>\.\d+` before restructured fact fingerprinting (`[ISSUE-05]`). |
| L2 (Class D) | `web/src/context-governor.js` | `parseSeqLabel` uses ASCII `:` for `isEnSource` and full-width `：` for `zh`; pass normalized English lookup text into `resolveCn` (`[ISSUE-04]`). |
| L2 (Class D) | `web/src/source-language-primitives.js` | `resolveReverseChineseTranslation` normalizes full-width `：` / ASCII `:` variants when querying `runtimeTranslations` (`[ISSUE-04]`). |
| L2 (Class D) | `web/src/context-universal-governor.js` | `collectSemanticTextForFingerprints` handles `context1.sections[*].rows` semantic cell text directly so OOXML/typography coordinates never pollute fingerprints (`[ISSUE-05]`). |
| L2 (Class D) | `web/src/topology-matcher.js` | Accept `SEQUENCED_LABEL` alongside `SEQ_LABEL` in grid strategy and merged-label formatting (`[ISSUE-06]`). |
| Test / Regression | `web/tests/test_stage_ab_e2e_closure.mjs` + `web/package.json` | Add real Stage A (`--prepareOnly` schema with `lineIndex: null`, `gridType: 'kv'`) -> Restructure (`S3` multi-col + `S6` dedup + `S11` KV+EXPLANATION) -> Stage B -> Stage 06 E2E regression test (`[ISSUE-08]`). |
| Governance / Kit / Ops | `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md`, Kit v3.0 ZIP (`npm run kit:pack`), Docker rebuild | Record Entry #25 closure with verified E2E evidence, repack Kit keeping updated `msds-production-sop/SKILL.md` intact, rebuild & verify Docker container (`REQ-01`, `REQ-05`). |

### B. Unchanged / Preserved List (保持现状清单)
- `web/data/user_config.db` `user_templates` (4 locked templates): untouched.
- `体系交接文档/MSDS_Studio_Agent_Test_Kit/output/PA-4300F/*`: preserved intact; E2E verification executes in an isolated directory via a dedicated verification subagent.
- `C:\Users\Administrator\.agents\skills\msds-production-sop\SKILL.md` (user-updated 92-line version): preserved verbatim with zero regression.
- `web/src/ooxml-io.js`, `web/src/template-editor.js`, `web/src/universal-mechanical-audit.js`: unchanged unless the isolated E2E `PA-4300F` Stage 4–6 verification exposes a concrete Stage 4–6 defect (in which case it will be logged into the issue ledger and audited under the same zero-hardcoding rules).

## Axiom 85 Four-Part Universality Proof (All L2 Changes)
1. **Context Stripping**: Every change operates strictly on structural schema invariants (`lineIndex == null` vs finite line index, `kv`/`2_COL_KV` grid enum equivalence, Unicode CJK vs Latin colon normalization, `^\s*<sec>\.\d+` structural numbering syntax, and `sections[*].rows[*].cells[*].text` traversal). Deleting `PA-4300F` leaves every primitive valid.
2. **Non-Externalizable**: `null` vs `undefined` discrimination, grid type normalization, lookup colon equivalence, and recursive object key filtering are core runtime data-structure contracts in L2, not business policies expressible in L1 JSON.
3. **Universal Invariant**: Stage A serialized artifacts MUST round-trip losslessly into Stage B without silent node dropping, grid collapse, colon-mismatch deadlock, or structural-number false positives.
4. **>= 2 Orthogonal Scenarios**: Holds across (a) EN-source MSDS with S5/S6/S7/S10/S11 KV+EXPLANATION restructuring (`PA-4300F`), (b) CN-source MSDS with S3 multi-column + S11 multi-substance restructuring (`PA-4821A` / `PU-218A`), and (c) arbitrary multi-section technical/compliance tables using the same Stage A `unifiedNodes` contract.

## Impact
- Affected specs: `stage-ab-contract-closure` (new)
- Affected code: 6 L2 modules + 1 new E2E regression test + Kit/Docker sync.
