# Design: Four-Layer Content Audit Architecture

## 1. Four-Layer Data Sources
1. **Layer 1 (Raw Source, bypassing Context 1)**: `recognizeDocumentUniversal(sourcePath)` for `.docx`, or `pdftotext` for `.pdf`.
2. **Layer 2 (`Context 1`)**: `<docId>_context1_recognition.md` (or `recognizeSourceDocx`).
3. **Layer 3 (`Context 2`)**: `<docId>_context2_translations.json`, `<docId>_context2_classification.json`, `<docId>_context2_review.md`.
4. **Layer 4 (Final Deliverables — 100% Matrix)**: Every `.docx` and `.pdf` in `targetDir` (DOCX via `recognizeDocumentUniversal`, PDF via `pdftotext`/`pdfinfo` when available).

## 2. Allowed L1/L2 Content Orchestration vs True Defects
- Content must inherit source facts 100%, while allowing transformations authorized by L1 (`legal-invariants-oracle.json` / user policies) and L2 universal primitives (e.g., cell splitting into rows, non-hazardous deduplication, `8.1`/`8.2` ordering, `°C` normalization excluding model codes).
- Any missing CAS, corrupted model code, char-count collapse, CJK leakage in non-ZH files, or unverified omission is flagged in the quantitative matrix for Agent Task 1 adjudication.
