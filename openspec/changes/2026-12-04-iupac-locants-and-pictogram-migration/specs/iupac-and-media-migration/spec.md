## ADDED Requirements

### Requirement: IUPAC Locant Exemption in Bilingual Fidelity Check
`auditBilingualSegmentFidelity` SHALL NOT flag hyphenated IUPAC chemical-name locant digits (such as `N-Methyl-2-pyrrolidone` or `1-Ethylpyrrolidin-2-one`) as `OVER_TRANSLATION_EXOGENOUS`, while still flagging genuine exogenous quantities and units.

#### Scenario: Standard IUPAC English name for Chinese common name without locants
- **WHEN** `cnText` is `N－甲基吡咯烷酮` and `enText` is `N-Methyl-2-pyrrolidone (NMP)`
- **THEN** `auditBilingualSegmentFidelity` returns `ok: true` with zero `OVER_TRANSLATION_EXOGENOUS` issues.

### Requirement: End-to-End GHS Pictogram Drawing Migration
When a source `.docx` contains `<w:drawing>` / `word/media/*` pictograms and `content` matches L1 `mediaSlotRules`, `executeEditorOps` + `morphToFullWidth` + `renderUniversalFullWidthRow` SHALL transfer the source drawings and media binaries into the output DOCX.

#### Scenario: Hazardous MSDS source with 2 PNG pictograms in Section 2
- **WHEN** `executeEditorOps` runs `morphToFullWidth` on Section 2 with `sourceDocxPath` pointing to a DOCX containing 2 PNG drawings
- **THEN** the output DOCX contains 2 `<w:drawing>` nodes and 2 `word/media/*` files.
