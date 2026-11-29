# Editor Five-Step Pipeline Specification

## ADDED Requirements

### Requirement: Structure-Driven Universal Unpacking and Topology Projection
`web/src/context-universal-governor.js` MUST provide `unpackMultiSeqKvRow`, `unpackMultiColPackedRow`, and `projectColonTextToTopologyRow` driven purely by structural signals without any business dictionaries or section-number hardcoding.

#### Scenario: Multi-sequence KV and packed component rows unpack cleanly
- **WHEN** `unpackMultiSeqKvRow('9.5 水溶性： 9.6 粘度：', '可混溶的\n<500 mPa·s')` is called
- **THEN** it returns 2 normalized KV pairs without section-specific logic.

### Requirement: Five-Step Editor Execution & Fingerprint Verification
`web/src/template-editor.js` MUST export `executeFiveStepEditorPipeline` enforcing `clear -> inject -> reshape -> project -> save & fingerprint verify`, and `applyCompanyPreset` MUST prioritize `user_presets` from `user-config-db.js`.

#### Scenario: Five-step pipeline produces DOCX and verifies CAS/numeric fingerprints
- **WHEN** `executeFiveStepEditorPipeline` runs on a session with `context2` and `outputPath`
- **THEN** it clears template values, applies operations, projects topology typography, verifies CAS/numeric fingerprints, and writes the output `.docx`.
