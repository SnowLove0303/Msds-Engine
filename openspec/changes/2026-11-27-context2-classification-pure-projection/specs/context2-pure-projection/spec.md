# Specification: Context 2 Agent Classification & Pure Role-Driven Projection

## ADDED Requirements

### Requirement: Agent-Editable Context 2 Classifications (REQ-1)
`--prepareOnly` SHALL export `<MODEL>_context2_classifications.json` alongside `<MODEL>_context2_translations.json`, and `--approveContext2` SHALL accept `--classifications=<json>` to apply Agent-verified `role`, `boldLabel`, `labelCn`/`valueCn`, and `blankLineAfter` overrides into `buildStructuredContext2`.

### Requirement: Pure Role-Driven Typography Projection in S2 (REQ-2)
In `docx-engine.js` Section 2 rendering, `lineMeta.role` SHALL take strict precedence over fallback regexes. Any line classified as `SUB_LABEL_KV` (or `boldLabel=true` containing a colon separator) SHALL split into bold label (`label + colon`) and regular value (`val`), never bolding the entire value paragraph.

### Requirement: Chemical Name Digit Preservation & S11 Block Separation (REQ-3)
Sequence stripping in S11 SHALL only strip dotted multi-segment section numbers (`^\d+(?:\.\d+)+[\s\t]+`) and SHALL preserve leading chemical locants such as `2-Butoxyethanol`. Adjacent S11 substance blocks (`11.1`, `11.2`) SHALL preserve a blank separator row.
