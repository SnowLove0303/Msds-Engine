# l1-naming-pattern Specification

## Purpose
Require default deliverable naming patterns and language code label mappings to reside in L1 configuration (`user_naming_patterns` and `company_presets`), eliminating hardcoded product or language formatting in L2 generators.
## Requirements

### Requirement: L1-Driven Default Naming Pattern and Language Label Mapping
The system SHALL resolve the default deliverable naming pattern from L1 `user_naming_patterns` (`is_default = 1`) when no explicit `outputNamePattern` or `namingPatternId` is provided, and SHALL map `{lang}` placeholders using L1 `namingLangLabels` rather than hardcoded L2 business literals.

#### Scenario: Default MSDS naming produces PU-6088 style filenames
- **WHEN** `msds_standard` (`{docId} msds_{lang} {preset}`) is default in L1 and `namingLangLabels` maps `zh -> CN`, `en -> EN`
- **THEN** `formatDeliverableBaseName` SHALL output `PU-6088 msds_CN 冠志` for Chinese Guanzhi and `PU-6088 msds_EN Guanzhi` for English Guanzhi.
