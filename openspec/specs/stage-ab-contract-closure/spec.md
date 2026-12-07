# stage-ab-contract-closure Specification

## Purpose
Enforce lossless round-trip contract alignment between Stage A (`--prepareOnly`) outputs and Stage B (`--approveContext2`) restructuring, bidirectional translation lookup, Stage 06 CAS conservation & outline block symmetry, and end-to-end regression gating.

## Requirements

### Requirement: Null-Safe Row-Table Restructure & Grid Alias Preservation
The orchestration and row-restructure pipeline MUST treat both `lineIndex === null` and `lineIndex === undefined` as non-outline row-table nodes, preserve row-level merged nodes (`EXPLANATION`, `NOTE_ROW`, `PREAMBLE_ROW`, `REGULATION_ITEM`) inside restructured non-outline sections, and recognize Stage A canonical `gridType: "kv"` as `2_COL_KV`.

#### Scenario: Stage A serialized unifiedNodes with `lineIndex: null` are restructured without data loss
- **GIVEN** a section listed in `restructuredSections` whose `unifiedNodes` entries were produced by Stage A (`lineIndex: null`, `gridType: "kv"` / `"full_width"` / `"multi_col"`)
- **WHEN** Stage B executes row restructuring via `production-orchestrator.js` and `context2-row-restructure.js`
- **THEN** all non-outline row nodes (`lineIndex == null`) SHALL be materialized, `gridType: "kv"` rows SHALL materialize as `2_COL_KV`, `EXPLANATION` rows (`gridType: "full_width"`, `lineIndex: null`) SHALL materialize as `1_COL_MERGED`, and multi-column rows (`cellsCn.length >= 3`) SHALL preserve all columns and CAS values.

#### Scenario: Outline sections with numeric `lineIndex` remain isolated from row-table restructuring
- **GIVEN** a `FULL_WIDTH_STRUCTURED` outline section whose nodes carry finite integer `lineIndex` values (`1..N`)
- **WHEN** Stage B applies agent classification submissions
- **THEN** outline lines SHALL route exclusively through the outline `fw.lines` update channel and SHALL NOT be routed to row-table materialization.

### Requirement: Bidirectional Colon Normalization & Restructured Bilingual Header Fidelity
English-source `Context 2` label extraction and reverse `EN -> CN` translation lookup MUST normalize full-width (`：`) and ASCII (`:`) trailing colons consistently, and row restructuring MUST preserve or reverse-resolve bilingual section headers and normalize `SEQUENCED_LABEL` roles for downstream topology matching.

#### Scenario: English-source sequenced label with full-width or missing colon matches ASCII-colon translation key
- **GIVEN** an English source table cell containing `"1.2Product use suggestions and restrictions："` or `"3.2Ingredient;"` and a `translations.json` map containing `"Product use suggestions and restrictions:"` and `"Ingredient;:"`
- **WHEN** `buildStructuredContext2` resolves reverse Chinese translations
- **THEN** both labels SHALL resolve to their Chinese translations with zero false `UNTRANSLATED` diagnostics.

#### Scenario: Restructured section header on English source preserves translated Chinese title
- **GIVEN** an English source section in `restructuredSections` whose `unifiedNodes[s][0]` (`SECTION_HEADER`) carries untranslated English in `textCn` while `existingHeader.textCn` carries the translated Chinese header
- **WHEN** `materializeRestructuredRowItems` materializes the section
- **THEN** `textCn` SHALL retain the Chinese section title and `textEn` SHALL retain the English section title.

### Requirement: Label-Column-Only Sequence Stripping in Restructured Fact Fingerprints & Clean Context 1 Fingerprinting
Restructured section fact fingerprinting MUST strip leading structural sub-item index prefixes (`^\s*<sectionNumber>\.\d+(?![.\d])`) only from label column (`cellIndex === 0`) lines while strictly conserving all scientific measurements in value cells and all CAS numbers. `collectSemanticTextForFingerprints` MUST extract only semantic cell text from `context1.sections[*].rows`.

#### Scenario: Deduplicating duplicate rows (`6.1` / `6.2` -> `6.1`) passes while dropping a value-cell number blocks
- **GIVEN** a section where duplicate row `6.2` in column 0 is removed during Agent restructuring while all scientific values and CAS numbers are preserved
- **WHEN** `refreshValidationAfterRestructure` runs
- **THEN** `factFingerprintOk` SHALL remain `true`; if any numeric measurement in a value cell or any CAS number is removed, `factFingerprintOk` SHALL become `false`.

### Requirement: Real Stage A -> Restructure -> Stage B -> Stage 06 E2E Regression Gate
The automated regression suite MUST include an end-to-end test that executes Stage A (`--prepareOnly`), applies realistic Agent restructuring on actual Stage A `unifiedNodes` (carrying `lineIndex: null` and `gridType: "kv"`), runs Stage B (`--approveContext2`), and verifies generated DOCX/PDF outputs pass Stage 06 mechanical audit with zero errors.

#### Scenario: End-to-end Stage A -> Stage B -> Stage 06 regression passes for restructured English and Chinese workflows
- **WHEN** `npm run test:regression` runs
- **THEN** the new `test_stage_ab_e2e_closure.mjs` suite SHALL pass with exit code `0`, proving zero contract drift between Stage A and Stage B.
