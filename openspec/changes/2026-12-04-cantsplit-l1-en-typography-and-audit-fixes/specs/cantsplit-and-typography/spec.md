## ADDED Requirements

### Requirement: Body Row cantSplit Enforcement and Mega-Cell Flow
`enableCrossPageBreaksForAllSections` and `applyTopologyTypographyLock` SHALL enforce `<w:cantSplit/>` on all table rows containing fewer than 10 paragraphs and omit `<w:cantSplit/>` on mega multi-paragraph rows (`>= 10` paragraphs).

#### Scenario: Normal body and data rows in DOCX
- **WHEN** a deliverable DOCX is finalized
- **THEN** all body/data rows with `< 10` paragraphs carry `<w:cantSplit/>`, preventing cross-page row slicing in PDF export.

### Requirement: Language-Scoped L1 Typography Policy and Context2 Forwarding
`production-orchestrator.js` SHALL resolve language-scoped L1 governance per target language and forward both `context2` and `effectiveTopology.typographyProfile` to `msds_execute_editor_ops`.

#### Scenario: English deliverable rendered from template with non-Arial defaults
- **WHEN** `language='en'` has L1 policy `{ fontFamily: 'Arial', fontSize: 19 }` and `context2` marks Section 15 subheader as `SUB_LABEL`
- **THEN** `EN_Guocai.docx` renders uniformly in `Arial` `sz="19"` with Section 15 subheader bolded.
