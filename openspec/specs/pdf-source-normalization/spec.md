# pdf-source-normalization Specification

## Purpose
TBD - created by archiving change 2026-12-03-universal-pdf-source-normalization. Update Purpose after archive.

## Requirements

### Requirement: Universal PDF to DOCX Source Normalization
`normalizeWordBufferToDocx` in `web/src/pdf-converter.js` SHALL recognize valid PDF buffers (`%PDF-` magic bytes or `.pdf` extension) and convert them to valid OOXML `.docx` buffers via Windows Word/WPS COM, LibreOffice, or `pdf2docx` fallback without any domain/template hardcoding.

#### Scenario: Normalizing a valid PDF source file to DOCX
- **WHEN** `normalizeWordBufferToDocx` is called with a valid PDF buffer and `.pdf` filename
- **THEN** it SHALL return `{ buffer, fileName, convertedFrom: 'pdf' }` where `buffer` starts with ZIP/OOXML magic bytes (`PK\x03\x04`).

#### Scenario: Rejecting an empty or invalid non-Word/non-PDF buffer
- **WHEN** `normalizeWordBufferToDocx` is called with an empty or unrecognized binary buffer
- **THEN** it SHALL fail-closed with `[UNSUPPORTED_OR_CORRUPT_SOURCE_DOC]`.
