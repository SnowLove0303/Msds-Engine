# Design: Stage A–B Contract Closure & Real E2E Verification Architecture

## 1. Structural Contract Alignment (`[ISSUE-01]`, `[ISSUE-02]`, `[ISSUE-03]`)
- **Outline vs Row-Table Discrimination**:
  - In `topology-classification-schema.js`, every `unifiedNodes` entry includes `lineIndex: rawNode.lineIndex ?? null`.
  - Outline lines inside `FULL_WIDTH_STRUCTURED` blocks always carry a finite integer `lineIndex` (`1, 2, ...`).
  - Row-table nodes (including `SECTION_HEADER`, `kv`, `multi_col`, and row-level `full_width` rows such as `EXPLANATION`, `PREAMBLE_ROW`, `NOTE_ROW`, `REGULATION_ITEM`) always carry `lineIndex == null`.
  - Therefore:
    - Outline sub-nodes filter: `n && (n.lineIndex != null || n.gridType === 'full_width')` ONLY when selecting from `subNodes` inside an existing `FULL_WIDTH_STRUCTURED` section (`fw`), and specifically `n.lineIndex != null` when distinguishing outline lines from row-table nodes.
    - Row-table candidates filter (`production-orchestrator.js` & `context2-row-restructure.js`): `n && n.lineIndex == null` (never exclude `n.gridType === 'full_width'` when `!fw`).
- **Grid Enum Normalization**:
  - `materializeRestructuredRowItems` accepts both canonical schema values (`'kv'`, `'full_width'`, `'multi_col'`) and placement values (`'2_COL_KV'`, `'1_COL_MERGED'`, `'MULTI_COL_TABLE'`).
  - `isTwoCol` is `true` when `explicitGrid === '2_COL_KV' || explicitGrid === 'kv'`, or when `!explicitGrid` and role is not in `MERGED_ONLY_ROLES` with explicit label+value slots.

## 2. Bidirectional Colon Normalization & Restructured Bilingual Safety (`[ISSUE-04]`, `[ISSUE-06]`)
- `parseSeqLabel` in `context-governor.js`: when appending a missing trailing colon, use `isEnSource ? ':' : '：'`.
- `resolveCn` call sites in `context-governor.js`: normalize lookup key colons (`： -> :`) before resolving against `translations.json` and reverse TM maps.
- `resolveReverseChineseTranslation` in `source-language-primitives.js`: check `rt[raw]`, `rt[colonNormRaw]` (`：` -> `:`), `rt[fullColonRaw]` (`:` -> `：`), and `rt[strippedRaw]` (preserving trailing colon style).
- `materializeRestructuredRowItems` in `context2-row-restructure.js`:
  - Accepts `sourceLanguage` and `reverseZhMap` (optional).
  - For `SECTION_HEADER`: if `isEnSource` and `node.textCn` has no CJK while `existingHeader?.textCn` has CJK, keep `existingHeader.textCn` (or reverse-resolve `node.textCn`) for `textCn`, and keep `node.textEn || existingHeader?.textEn || node.textCn` for `textEn`.
  - For data rows: normalize `role: rawRole === 'SEQUENCED_LABEL' ? 'SEQ_LABEL' : rawRole` while retaining `roleParamsKey: rawRole`.
  - In `topology-matcher.js`: treat `'SEQUENCED_LABEL'` equivalently to `'SEQ_LABEL'` in grid strategy and merged-row formatting.

## 3. Restructured Section Fingerprinting & Context 1 Semantic Extraction (`[ISSUE-05]`)
- `refreshValidationAfterRestructure` in `context2-row-restructure.js`:
  - When building `srcCellTexts` for section `sKey`, strip leading structural item sequence prefixes `^\s*<sKey>\.\d+(?![.\d])\s*` from each line of cell text (matching `auditBilingualSegmentFidelity`'s leading sequence stripping), so deduplicating `6.1/6.2 -> 6.1` or renumbering `11.1..11.10 -> 11.1..11.7` never produces false `FACT_FINGERPRINT_MISMATCH`, while every scientific number (`5-35°C`, `>5000`, `0.4`, `480`) and CAS number remains strictly conserved.
- `collectSemanticTextForFingerprints` in `context-universal-governor.js`:
  - Add a dedicated `hasRawRows` branch for `context1.sections` (objects whose values contain `Array.isArray(s?.rows)`), extracting only `row.cells[*].text` (skipping `rowIndex === 0` header numbers) so typography/width/EMU coordinate numbers never leak into `fingerprintCheck`.

## 4. Stage B Pre-Gate & Sibling Translations Auto-Discovery (`[ISSUE-07]`)
- In `production-orchestrator.js`:
  - When `!prepareOnly && approveContext2`, if `facts.translations` is absent or empty, check for sibling `${effectiveModel}_context2_translations.json` in `effectiveTargetDir` and auto-load it (mirroring `${effectiveModel}_context2_classification.json` auto-discovery); explicit `--translations` always merges/overrides on top.
  - Enforce `allSegmentsReviewed === true` whenever `reviewMeta?.requireFullSegmentReview` is set and requested target languages include a language different from `reviewMeta.sourceLanguage` (so `en -> zh`-only runs cannot bypass review).

## 5. Q3 `if` Universality & Bidirectional FP/FN Counter-Example Audit
| New/Modified Condition | Q1 Structural Invariant? | Q2 Holds Without `PA-4300F`? | Q3 Not L1-Expressible? | FP Counter-Example | FN Counter-Example |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `n && n.lineIndex == null` | Yes (`null`/`undefined` = row-level node vs integer `lineIndex` = outline line) | Yes | Yes (schema contract) | Outline node with `lineIndex: 1` is excluded (`1 == null` is `false`). | Row node with `lineIndex: null` OR omitted `lineIndex: undefined` is included (`== null` is `true`). |
| `explicitGrid === '2_COL_KV' \|\| explicitGrid === 'kv'` | Yes (canonical enum alias) | Yes | Yes (parser/materializer contract) | `gridType: 'full_width'` or `'1_COL_MERGED'` does not match (`false`). | Stage A `gridType: 'kv'` and manual `placement.gridType: '2_COL_KV'` both match (`true`). |
| `new RegExp('^\\s*' + escSec + '\\.\\d+(?![.\\d])\\s*')` | Yes (section-scoped row index prefix) | Yes | Yes (fingerprint syntax invariant) | Scientific decimals like `6.25` in S6 or `1.06 g/cm3` in S9 (`1.06` != `9.x`, and `6.25` in body text not at line start of col 0) are NOT stripped! Wait: restrict stripping to `cellIndex === 0` line start only, so a decimal value like `6.2` in column 1 value cell is NEVER stripped! | Row label `6.2 Spill...` in col 0 is cleanly stripped; scientific value `6.2` in col 1 is strictly preserved! |
| `hasRawRows` in `collectSemanticTextForFingerprints` | Yes (AST node shape dispatch) | Yes | Yes (tree walker contract) | Structured `sections[*].items` already handled first; arbitrary non-section objects still walk normally. | `context1.sections` with `rows[*].cells[*].text` extracts 100% text with 0 XML/EMU coordinate noise. |

> **Critical Refinement Caught by FP Analysis**: Strip `^\s*<sKey>\.\d+(?![.\d])` ONLY on `cellIndex === 0` (label column) of `rawSec.rows`, NEVER on value columns (`cellIndex >= 1`), so a genuine physical measurement like `6.2` in a value cell can never be accidentally stripped!

## 6. Two-Agent Verification & Independent OrthoAudit Execution Plan
After implementing the fixes and passing local `npm run lint:code` + `npm run test:regression`:
1. **Subagent 1 (`E2E Verification Agent`)**: Runs in an isolated directory (`<scratch>/pa4300f_e2e_verified/`) with copies of real `PA-4300F` `Context 2` files (`output/PA-4300F/` stays untouched). Executes Stage B (`--approveContext2`, 4 presets × `zh,en` × `docx,pdf`, zero `--skipAudit`), inspects all 4 DOCX + 4 PDF outputs (including PDF page fill & text extraction), runs `run_three_task_audit_prep.mjs --universalAudit`, and reports full measured evidence (or any Stage 4–6 blocker for immediate zero-excuse remediation).
2. **Subagent 2 (`OrthoAudit Reviewer`)**: Independently inspects `git diff` and every modified L2 file against L0–L4 layering, zero hardcoding, Q3 `if` universality, FP/FN probes, and cohesion invariants, issuing an independent `APPROVED` or `REJECTED` verdict.
