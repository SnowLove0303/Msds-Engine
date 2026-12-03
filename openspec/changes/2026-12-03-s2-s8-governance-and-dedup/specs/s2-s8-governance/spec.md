## ADDED Requirements

### Requirement: Parent Group Deduplication and Value Preservation
Generic label-mapping and parent-restoration operators MUST NOT emit duplicate parent headers (ignoring optional section sub-numbering prefixes) and MUST preserve non-empty right-hand values when remapping sub-labels.

#### Scenario: Consecutive sub-labels sharing a parent group
- **WHEN** multiple sub-labels map to the same `parentGroup` (whether or not the parent header already exists with or without a `2.3` prefix)
- **THEN** the parent header SHALL appear at most once before the group, and each sub-label SHALL retain its original `: value` payload.
