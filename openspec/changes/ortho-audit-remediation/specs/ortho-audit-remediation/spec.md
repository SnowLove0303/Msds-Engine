# OrthoAudit Remediation Specification

## ADDED Requirements

### Requirement: Zero Company/Template Defaults in Editor Core
`web/src/template-editor.js` MUST NOT default to `'CN_Guanzhi'`, branch on `'guanzhi'`/`'guocai'`, or hardcode `secNum === 11` for structural cell cleanup.

#### Scenario: Preset resolution uses user_config.db without brand branches
- **WHEN** `applyCompanyPreset` is called with an unknown preset key
- **THEN** it returns `{ success: false }` without falling back to hardcoded company branches.

### Requirement: Dynamic Section Traversal for Heterogeneous Documents
`buildStructuredContext2` in `web/src/context-governor.js` MUST iterate dynamically over the sections present in `context1.sections` rather than hardcoding `1..16`.

#### Scenario: 3-section heterogeneous document processes cleanly
- **WHEN** `buildStructuredContext2` receives a 3-section document
- **THEN** it processes only those 3 sections without fabricating missing sections 4..16.
