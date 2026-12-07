# Design: Bidirectional Source Governance & Benchmark Corpus

## 1. Architecture & Layering (L0–L4 Compliance)

- **L0 (`source-language-primitives.js`)**: Pure Unicode script classifier (`[\u4e00-\u9fff]` vs `[A-Za-z]`). Zero domain/business literals.
- **L1 (`web/src/packs/msds-chemical-domain-pack.json`, `web/data/msds_repo.db`, Kit docs)**:
  - Fix `oelHeaderPattern` (remove bare `CAS` token so component tables are not misclassified as OEL tables).
  - Fix regulatory `phraseReplaceRules` to preserve exact source standard numbers (`GB 13690-2009` keeps `-2009`, `GB 20576` keeps `GB 20576-GB 20598`, `344` keeps `344`, `591` keeps `591`).
  - Store `PA-4821A` verified benchmark records in `msds_repo.db` (`batches`, `msds_records`, `benchmark_category_specs` for `02-3`).
- **L2 (`web/src/source-language-primitives.js`, `web/src/context-governor.js`, `web/src/context-universal-governor.js`, `web/src/context2-row-restructure.js`, `web/src/production-orchestrator.js`, `web/src/msds-source-semantic-adapter.js`)**:
  - **New focused L2 module `web/src/source-language-primitives.js`** (avoiding monolith bloat per `AGENTS.md` Section 4):
    - `detectDocumentSourceLanguage(context1)`: samples all section rows' text, counts CJK chars (`cjkCount`) vs Latin letters (`latinCount`). Returns `'en'` when `latinCount >= 40 && cjkCount === 0` or `latinCount > cjkCount * 4 && cjkCount < 20`; otherwise `'zh'`.
    - `buildReverseTranslationMap(...maps)`: builds normalized `en -> cn` lookup map from existing `cn -> en` dictionaries (`userTmMap`, `translation-memory.json`, `domainPack.chemicalDict`, `domainPack.standardLabelsEn`, `domainPack.standardSectionTitlesEn`, `labelMappings`).
    - `splitParallelMultilineCells(cells)`: pure structural helper — when `cells.length >= 3` and at least one cell splits into `>= 2` non-empty `\n` lines, and every multi-line cell shares the same line count (or has 1 line / empty), expands into `N` atomic cell rows cleanly.
    - `isMissingTargetTranslation({ sourceLanguage, targetLang, sourceText, targetText })`: symmetric emptiness/untranslated check (`zh->en`: CJK residue in `*En`; `en->zh`: missing CJK or verbatim Latin copy in `*Cn` when `sourceText` contains substantive words, excluding pure codes/numbers/CAS/model IDs/units).
  - **`context-governor.js`**:
    - Compute `const sourceLanguage = detectDocumentSourceLanguage(context1);` and expose `sourceLanguage` on returned `ctx2Structured`.
    - When `sourceLanguage === 'zh'`: 100% identical existing flow (`*Cn` = source, `*En` = `resolveEn(...)`).
    - When `sourceLanguage === 'en'`:
      - Skip Chinese-only `phraseReplaceRules` on English source text.
      - Guard `applyLabelMappingsAndParentRestore` and S2 `s2Mappings` parent grouping with `{ sourceLanguage }`: keep English source lines in `*En` (normalized cleanly), and map `*Cn` through `resolveCn(enText, cnFallback, keyHint)` (using runtime `translations.json` > user TM > reverse domain TM > L1 `labelMappings` CN target).
      - Multi-column rows (`cellCount >= 3`) use shared `splitParallelMultilineCells(cells)` in BOTH component and generic multi-col paths.
      - Validation:
        - `requiresTranslation`: `true` if `targetLanguages` contains a language different from `sourceLanguage` (i.e. `sourceLanguage === 'zh'` & target has `'en'`, OR `sourceLanguage === 'en'` & target has `'zh'`).
        - Collect `untranslatedItems` & `untranslatedTemplate` symmetrically (`field: *En` when `zh->en`; `field: *Cn` when `en->zh`).
        - Numeric conservation compares `sourceText` vs `translatedText` ONLY when translation is actually required (never comparing an untranslated stub against itself or flagging unrequested target language).
  - **`context-universal-governor.js`**:
    - `applyLabelMappingsAndParentRestore(lines, labelMappings, sectionHint, options = {})`: if `options.sourceLanguage === 'en'`, return lines untouched (do not overwrite English source with Chinese `targetLabel`/`parentGroup`).
    - `UNIVERSAL_OPERATORS.reorder_and_merge_groups`: match against `it.cleanKey || it.labelCn || it.labelEn || it.textCn || it.textEn`; when `context.sourceLanguage === 'en'`, preserve `*En` with `assignLabelEn` and assign `assignLabelCn` only to `*Cn` (with `adjacentMerge` keeping English value in `valueEn` and translating/resolving `valueCn` separately).
  - **`production-orchestrator.js` & `context2-row-restructure.js`**:
    - Include `cellsCn` and `cellsEn` on `unifiedNodes` entries whenever `Array.isArray(item.cellsCn)` or `Array.isArray(item.cellsEn)`.
    - `isRowSectionRestructuredByAgent`: also return `true` when any submitted node provides `Array.isArray(n.cellsCn)` or `Array.isArray(n.cellsEn)`.
    - `materializeRestructuredRowItems` & `refreshValidationAfterRestructure`: accept `sourceLanguage = 'zh'`, support bidirectional resolution (`zh->en` and `en->zh`), and validate `MULTI_COL_TABLE` cells in `refreshValidationAfterRestructure`.
    - Pass `sourceLanguage` to Stage A `buildStageAHandoffContract` & terminal banner so Agent immediately sees source language & translation direction.
  - **`msds-source-semantic-adapter.js`**:
    - `parseSection9`: read `const label = pair.label ?? pair.rawLabel ?? ''; const val = pair.value ?? pair.rawValue ?? '';` (fixes pre-existing 0-item bug for both CN and EN).
- **L4 (`scripts/ingest_benchmark_model.mjs`, `run_standard_production.mjs`)**:
  - Parameterized CLI script to ingest any verified 4-variant DOCX model directory into `msds_repo.db` (`batches` + `msds_records` + `benchmark_category_specs`). Zero hardcoded product names in script logic; invoked with `--model PA-4821A --categoryCode 02-3 ...`.

## 2. Concrete Examples (Axiom 92)

### Example 1: Typical Positive Case (`PA-4300F msds_EN Guanzhi.docx`, `sourceLanguage === 'en'`)
- **Input**: Pure English DOCX with `S2: 2.2 Label elements / Hazard statements: May cause...`, `S3: 5 stacked components in row 4`, `S8: 8.1 Control parameters / 8.2 Exposure Control`, `S15: GB 13690-2009 ... / GB 20576 - GB20598 ...`.
- **Stage A (`--lang en`)**:
  - `detectDocumentSourceLanguage` -> `'en'`.
  - `S2 *En` stays pure English (`0` Chinese residue); `S3 row 4` auto-splits into `5` `COMPONENT_ROW` items; `S8` reorders cleanly with `8.1 Exposure controls:` in `*En` and `8.1 暴露控制：` in `*Cn`; `S15` preserves `GB 13690-2009` and `GB 20576 - GB20598` (`numericMismatches = 0`, `factFingerprintOk = true`); `requiresTranslation = false`, `untranslatedCount = 0`.
- **Stage A (`--lang zh,en`)**:
  - `requiresTranslation = true`; `untranslatedItems` lists exact English segments needing Chinese translation in `PA-4300F_context2_translations.json`; once Agent provides `EN -> CN` translations, `msds_CN` writes authentic Chinese and `msds_EN` writes authentic English!

### Example 2: Cross-Scenario Orthogonal Case (`PA-4821A` / `PU-218A`, `sourceLanguage === 'zh'`)
- **Input**: Standard Chinese DOCX.
- **Result**: `detectDocumentSourceLanguage` -> `'zh'`; 100% identical behavior to existing 10 regression suites, PLUS `parseSection9` now extracts all S9 `physicalProperties` instead of `0`.

### Example 3: Boundary / Adversarial Cases (FP / FN Guards)
- **Boundary A (Pure codes/numbers/CAS in `en -> zh`)**: A cell containing `"7732-18-5"`, `"PA-4300F"`, `"＞40"`, `"65℃"`, or `"EN 374-3"` has no translatable English prose -> MUST NOT be falsely flagged as `untranslated` in `en -> zh` mode (FP guard).
- **Boundary B (Genuine Chinese source containing English chemical/OECD terms)**: A Chinese MSDS with `"LD50, OECD 429"` still has high CJK ratio -> `detectDocumentSourceLanguage` returns `'zh'` (FN guard).
- **Boundary C (Uneven multi-line cells in 3-col table)**: If col 0 has 3 lines and col 1 has 2 lines (mismatch), `splitParallelMultilineCells` does NOT misalign pairs; it keeps the row intact and flags for Agent review (FP guard).
