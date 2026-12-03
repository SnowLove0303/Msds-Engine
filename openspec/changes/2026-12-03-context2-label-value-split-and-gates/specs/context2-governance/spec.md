## ADDED Requirements

### Requirement: Context 2 Label and Value Role Separation
Context 2 classification MUST classify labels and values as distinct semantic roles (`labelRole`: `SEQUENCED_LABEL`/`SUB_LABEL`, `valueRole`: `VALUE_LINE`/`DATA_ROW`) rather than bundling non-empty values inside a label-only classification node.

#### Scenario: Key-value row in Context 2
- **WHEN** a row or inline KV line contains both a label and a non-empty value
- **THEN** Context 2 classification SHALL record explicit `labelRole` for the label portion and `valueRole` for the value portion.
