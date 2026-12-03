## ADDED Requirements

### Requirement: LibreOffice Temp DOCX Grid and Row-Split Normalization
Before exporting PDF via LibreOffice, the L3 PDF converter MUST normalize the temporary `.docx` copy to disable `docGrid` line snapping and prevent mid-row splitting of normal table data rows, without mutating original `.docx` deliverables.

#### Scenario: Standard MSDS DOCX exported via LibreOffice
- **WHEN** `convertBatchDocxToPdf` falls back to `convertViaLibreOffice` on a DOCX containing `<w:docGrid w:type="lines" .../>` and data rows without `<w:cantSplit/>`
- **THEN** the temporary `.docx` copy SHALL have `docGrid` line snapping disabled and `<w:cantSplit/>` added to normal data rows (`< 10` paragraphs), preventing double-spaced line inflation and mid-row page-break clipping.
