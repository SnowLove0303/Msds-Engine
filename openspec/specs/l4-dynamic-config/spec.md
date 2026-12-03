# l4-dynamic-config Specification

## Purpose
Externalize template manifests, entity presets, MCP factual fidelity rules, and typography fallback precedence so L4 entrypoints and UI operate dynamically across arbitrary templates and entities.

## Requirements

### Requirement: Dynamic Section & L1-Driven Factual Fidelity Audit in MCP Server
`mcp-server.js` SHALL iterate over the union of actual sections present in source and output documents rather than `1..16`, and SHALL evaluate numerical/qualitative conservation using L1 `factualFidelityRules[]` rather than hardcoded `s === 11` or Chinese toxicology literals.

#### Scenario: Auditing an 8-section non-MSDS document in MCP
- **WHEN** `audit_msds_consistency` is called on an 8-section document with custom L1 `factualFidelityRules`
- **THEN** it SHALL audit all 8 sections dynamically and apply the matching L1 factual rules without assuming 16 sections.

### Requirement: Manifest-Driven Templates & Entity Presets in Controller and UI
`msds-api-controller.js` and `main.js` SHALL resolve template baselines and company entities from `web/public/templates/templates.manifest.json` and preset records rather than hardcoded filenames or binary entity checks.

#### Scenario: Adding a third company entity or custom template
- **WHEN** a new template entry is declared in `templates.manifest.json`
- **THEN** `resolveTemplateByBaseline` and UI template selection SHALL resolve it dynamically with zero source edits.
