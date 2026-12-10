# Design: L2 Channel Colon SSOT Hardening & Read-Only Corpus Monitor

## 1. Engine / Schema / Fixture Three-Way Split & Class A–D Boundary

| Layer / Role | Component / Asset | Class / Ownership | Design Responsibility |
| :--- | :--- | :--- | :--- |
| **L2 Engine Primitives** | `web/src/governance/unit-rule-ops.js` (`applyGovernancePolicyToText`), `web/src/governance/outline-normalizer.js` (`LABEL_SEQ_PREFIX_RE`, `normalizeOutlineLines`, `resolveLabelMappingOptions`), `web/src/governance/structured-context-outline.js` (`buildPreOutlineSectionItems`) | **Class D** (Universal L2) | Zero `'zh'`/`'en'`/`'：'`/`':'` hardcoding in modified control flow; resolve colons/separators & localized parent tables strictly via injected `kvColonByLang` / `kvValueSeparatorByLang` / `parentTitlesByLang` and `resolveChannelMapEntry`. |
| **L1 Pluggable Schema** | `user_config.db` (`ugp_global_msds_standard.outlinePolicyDefaults.kvColonByLang`, `kvValueSeparatorByLang`), `section2OutlinePolicy.parentTitlesByLang` / `parentTitlesEn` | **L1 Schema** (Unmodified) | Already stores `{ zh: "：", ja: "：", default: ":" }`; L2 simply consumes `sourceLanguage`-scoped entries cleanly instead of letting `targetLang` overwrite `sourceLanguage`. |
| **L4 Monitor CLI** | `web/scripts/monitor_accepted_corpus.mjs`, `package.json` (`corpus:monitor`) | **L4 Tooling** | Parameterized, read-only replay & manifest/DB invariant verifier reading relative defaults (`REPO_ROOT`); emits structured JSON & Markdown report (`web/data/accepted_corpus_monitor_report.md`). |
| **Sample Fixtures** | Synthetic EN/CN/FR/DE/JA + blind calibration/SOP fixtures in `web/tests/` | **Fixtures** | Verify blind empty policy (`userPolicy: {}`), regional subtags (`en-US`, `fr-FR`), explicit `skipSourceLanguages`, URL protection, Unicode sticky sequences (`1.2État`), and real 62-model regression (`S2:PUNCTUATION_MIXED_COLON` drop). |

## 2. Axiom 85 Four-Part Universality Justification (Mandatory for Every L2 Edit)

### A. `[ISSUE-01]` Channel-Scoped Colon & Separator Resolution (`unit-rule-ops.js`, `outline-normalizer.js`, `structured-context-outline.js`)
1. **Context Stripping**: Rewriting source-language outline colons using a target-language (`targetLang: 'en'`) `punctuationPolicy` affects any bilingual/multi-channel document whenever source and target punctuation conventions differ (CN->EN, JA->EN, EN->CN, DE->ZH), independent of MSDS domain vocabulary.
2. **Non-Externalizability**: `structured-context-outline.js` already receives L1 `kvColonByLang` and `punctuationPolicy`, and `applyGovernancePolicyToText` / `normalizeOutlineLines` are the pure L2 operators merging/splitting/rewriting those lines; the bug is L2 reading the wrong channel axis (`targetLang` instead of `sourceLanguage`) and embedding `'zh'`/`'en'` branches instead of consulting SSOT `resolveChannelMapEntry`.
3. **Universal Invariant**: Structural KV colon normalization MUST (a) activate only when an L1/caller colon policy is explicitly present, (b) resolve target colon & value separator strictly for the active text channel (`sourceLanguage` for primary outline lines) via `resolveChannelMapEntry` without trailing-space bloat on empty values or corrupting inner value colons (`https://`, `HH:MM:SS`), and (c) stay idempotent across `normalizeOutlineLines` folding/splitting/wrapping passes.
4. **Orthogonal Scenarios (>= 2)**:
   - *Scenario 1 (Bilingual MSDS CN -> EN)*: `PU-202C` (`sourceLanguage: 'zh'`, `targetLang: 'en'`) keeps `：` across `"2.1 GHS危险性类别："`, `"GHS-象形图：[象形图]"`, `"信号词：危险"`, `"预防措施："`, dropping `S2:PUNCTUATION_MIXED_COLON` across 56 DOCX from `215` to near `0`.
   - *Scenario 2 (Blind ISO Calibration SOP FR/DE -> ZH & Empty-Policy Guard)*: With `kvColonByLang: { zh: '：', de: ':', default: ':' }`, German `"2.1 Bedingungen：50%"` under `targetLang: 'zh'` normalizes to `": "`; under `userPolicy: {}` (empty blind policy), input colons stay 100% untouched; `"Ref: https://a.org/1:2"` preserves internal URL colons.

### B. `[ISSUE-02]` SSOT `parentTitlesByLang` Channel Lookup & `skipSourceLanguages` Respect (`structured-context-outline.js`)
1. **Context Stripping**: Regional locale tags (`en-US`, `fr-FR`) and explicit opt-outs (`skipSourceLanguages: ['en']`) occur in every multi-locale template pipeline.
2. **Non-Externalizability**: L2 `structured-context-outline.js` selects the parent-title dictionary and merges grouping options before calling `createLabelMappingResolver`; direct property indexing and wiping `skipSourceLanguages: null` is an L2 wiring defect.
3. **Universal Invariant**: `resolveChannelMapEntry(parentTitlesMap, sourceLanguage, aliases, null)` MUST handle BCP-47 subtags, case variants, and L1 aliases without `'*'`/`'default'` wildcard hijacking, while only bypassing `allowedSourceLanguages` (never `skipSourceLanguages`) for localized read-only parent grouping.
4. **Orthogonal Scenarios (>= 2)**:
   - `en-US` with `parentTitlesEn` restores `2.3 Hazard statements`; `fr-FR` with `parentTitlesByLang: { FR: {...} }` resolves cleanly.
   - `sourceLanguage: 'en'` with explicit `labelMappingSkipSourceLanguages: ['en']` + `parentTitlesEn` skips mapping/grouping (`skipped === true`).

### C. `[ISSUE-03]` Unicode Sticky Heading Sequences (`outline-normalizer.js`)
1. **Context Stripping**: Glued sequence prefixes with capitalized non-ASCII Latin words (`1.2État`, `1.2Überblick`) occur in European technical specs regardless of chemistry.
2. **Non-Externalizability**: `LABEL_SEQ_PREFIX_RE` is the single SSOT regex shared by `normalizeLabelMappingKey`, `createLabelMappingResolver`, and `parseSeqLabel`.
3. **Universal Invariant**: `\p{Lu}\p{Ll}{2,}` with `/u` matches sticky multi-letter capitalized Unicode headings while remaining strictly disjoint from numeric units (`3.5mm`, `3.5MPa`, `2.5D`, `10%`, `50 mg/kg`, `2-Phase`).
4. **Orthogonal Scenarios (>= 2)**:
   - Positive: `"1.2État physique:"`, `"1.2Überblick:"`, `"3.2Ingredient;"`, `"9.1外观："`.
   - Negative: `"3.5mm Thickness"`, `"3.5MPa Pressure"`, `"2.5D Display"`, `"10% Solution"`, `"2-Phase Input"`.

## 3. Monitor Entrypoint Design (`web/scripts/monitor_accepted_corpus.mjs`)
- CLI Flags (all optional with portable repo-relative defaults):
  - `--manifest <relOrAbs>` (default `web/data/accepted_corpus_manifest.json`)
  - `--repoDb <relOrAbs>` (default `web/data/msds_repo.db`)
  - `--corpusDb <relOrAbs>` (default `web/data/benchmark_corpus.db`)
  - `--configDb <relOrAbs>` (default `web/data/user_config.db`)
  - `--reportPath <relOrAbs>` (default `web/data/accepted_corpus_monitor_report.md`)
  - `--onlyDocx` / `--limit <n>` / `--json`
  - Optional CI thresholds: `--maxErrorModels <n>`, `--maxRedWarnings <n>`
- Strictly **read-only** against DBs and deliverable files; writes only the generated Markdown report at `--reportPath` (inside project workspace). Computes exact counts of manifest integrity, `msds_repo.db` (`USER_ACCEPTED` + `BENCHMARK_APPROVED`), `benchmark_corpus.db` (`corpus_models` / `corpus_documents`), live `Context 2` replay metrics (`ok`, `err`, `RED_WARNING`, `WARNING`, `S2:PUNCTUATION_MIXED_COLON`, `totalUntranslated`, and top uncovered untranslated phrases).

## 4. Commit-Time Keep-Intact Commitment
- **Will Modify**: `web/src/governance/unit-rule-ops.js`, `web/src/governance/outline-normalizer.js`, `web/src/governance/structured-context-outline.js`, `web/scripts/monitor_accepted_corpus.mjs`, `package.json`, `web/package.json`, `web/tests/test_accepted_corpus_context2_governance.mjs`, `web/data/accepted_corpus_monitor_report.md`, `CHANGELOG.md`.
- **Will Keep Intact (`git diff == 0`)**: `web/src/template-editor.js`, `web/src/ooxml-io.js`, `web/src/template-topology-recognizer.js`, `web/src/topology-matcher.js`, `web/src/universal-mechanical-audit.js`, `web/src/production-orchestrator.js`, `web/data/user_config.db`, `web/data/msds_repo.db`, `web/data/benchmark_corpus.db`, all templates, and all user deliverables.
