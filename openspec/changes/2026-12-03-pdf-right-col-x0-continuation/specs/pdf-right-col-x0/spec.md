## ADDED Requirements

### Requirement: Right-Column Continuation Preservation via Physical X0
The PDF-to-DOCX L3 adapter MUST preserve physical `x0` coordinates of extracted lines and keep right-column continuation paragraphs inside the preceding two-column row's value cell rather than splitting them into standalone single-column rows.

#### Scenario: Multi-paragraph right-column value after period
- **WHEN** a two-column PDF row's right-column text ends with sentence-ending punctuation (`。`, `;`, etc.) and the next line is physically aligned to the right-column value `x0` without a new label/numbering/P-code prefix
- **THEN** the next line SHALL be appended to the preceding row's right-column cell as a separate paragraph (`<w:p>`), NOT emitted as a standalone `<w:gridSpan>` row.
