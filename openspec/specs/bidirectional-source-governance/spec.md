# bidirectional-source-governance Specification

## Purpose
Define universal source-language auto-detection, bidirectional `ZH <-> EN` Context 2 governance, SSOT multi-column parallel row splitting with `cellsCn`/`cellsEn` round-trip validation, number-preserving L1 regulatory translation fallback, and parameterized benchmark corpus ingestion without replacing formal user templates.

## Requirements

### Requirement: Automatic Source Language Detection and Bidirectional Governance
The engine SHALL automatically detect the primary source language (`zh` or `en`) of any input document using pure Unicode script statistics (zero business keywords), and SHALL govern bilingual `*Cn` / `*En` slots symmetrically according to the detected source language and requested target languages.

#### Scenario: Pure English source with English-only target
- **WHEN** a pure English source DOCX (such as `PA-4300F msds_EN Guanzhi.docx`) is processed with `targetLanguages: ['en']`
- **THEN** `buildStructuredContext2` detects `sourceLanguage = 'en'`, preserves original English text in `*En` without injecting Chinese labels, skips Chinese-only `phraseReplaceRules`, sets `requiresTranslation = false`, and reports `untranslatedCount = 0` and `factFingerprintOk = true`.

#### Scenario: Pure English source with bilingual CN and EN targets
- **WHEN** a pure English source DOCX is processed with `targetLanguages: ['zh', 'en']`
- **THEN** `buildStructuredContext2` detects `sourceLanguage = 'en'`, keeps `*En` as pure English, resolves known `*Cn` entries via reverse L1/TM lookups, exports remaining untranslated English segments into `untranslatedItems` / `untranslatedTemplate` targeting `*Cn`, and once runtime `EN -> CN` translations are provided, populates `*Cn` cleanly with zero untranslated prose gaps.

#### Scenario: Chinese source backward compatibility and S9 property extraction
- **WHEN** a standard Chinese source DOCX is processed
- **THEN** `detectDocumentSourceLanguage` returns `'zh'`, all existing `zh -> en` behaviors remain intact, and `parseSection9` extracts non-empty `physicalProperties` from `{ label, value }` pairs for both Chinese and English sources.

### Requirement: Multi-Column Table SSOT Splitting and Round-Trip Restructure
The engine SHALL classify multi-column chemical composition tables without false OEL-table exclusion, SHALL expand parallel multi-line stacked cells (`cellCount >= 3`) via a single shared structural splitter, and SHALL preserve `cellsCn` / `cellsEn` arrays through `unifiedNodes` and `context2-row-restructure` validation.

#### Scenario: English 3-column component table with 5 stacked components
- **WHEN** a 3-column table has header `Chemical name | CAS NO. | % (w/w)` and a data row containing 5 newline-separated components across all 3 columns
- **THEN** `oelHeaderPattern` does not misclassify the table as an OEL table, the shared parallel-line splitter expands the row into 5 atomic `COMPONENT_ROW` items, and `unifiedNodes` preserves `cellsCn` and `cellsEn` arrays for Agent review and restructuring.

### Requirement: Number-Preserving Regulatory Translation Fallback
L1 `phraseReplaceRules` for regulatory citations SHALL preserve exact source standard numbers and SHALL NOT execute CN-to-EN phrase replacements on already-English source text, preventing self-contradictory `factFingerprintOk = false` blocks.

#### Scenario: Legacy standard numbers preserved faithfully
- **WHEN** source text cites `GB 13690-2009` or `GB 20576 - GB20598`
- **THEN** translation fallback preserves `13690-2009` and `20576` / `20598` without silently rewriting them to `GB 13690` or `GB 30000.2-29`, keeping `numericMismatchCount = 0` and `factFingerprintOk = true`.

### Requirement: Parameterized Benchmark Ingestion and Golden Corpus Regression
The system SHALL provide a reusable parameterized ingestion CLI to record user-approved compliant deliverables in `msds_repo.db` (`batches`, `msds_records`, `benchmark_category_specs`) without altering `user_config.db` `user_templates`, and SHALL verify ingested Golden Corpus models in `npm run test:regression`.

#### Scenario: PA-4821A benchmark ingestion without template replacement
- **WHEN** `scripts/ingest_benchmark_model.mjs` ingests the 4 final `PA-4821A` DOCX deliverables under category `02-3`
- **THEN** `msds_repo.db` contains 4 `PA-4821A` benchmark `msds_records` plus category `02-3` in `benchmark_category_specs`, `user_config.db` `user_templates` remains byte-identical, and `test_golden_corpus_benchmark.mjs` passes inside `npm run test:regression`.
