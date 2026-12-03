# Proposal: Universal PDF-to-DOCX Integration, Topology Ordering & Audit Closure

## Why
Running `PU-1008 MSDS 冠志.pdf` exposed that:
1. Windows COM cannot open `.pdf` in headless background, and `pdf-converter.js` failed to discover `pdf2docx` when a secondary Python (e.g., LibreOffice's bundled Python 3.13) shadowed the Python 3.12 installation, forcing fallback to raw PyMuPDF row extraction that fragmented wrapped lines, duplicated overlapping blocks, and flattened borderless 3-column tables (`[ISSUE-01]..[ISSUE-04], [ISSUE-06]`).
2. `topology-matcher.js` appended `unmatchedRegular` items using `lastMatchedRowIdx` after all matched rows, displacing child items (`EN 374-3`, `其他：`) (`[ISSUE-05], [ISSUE-07]`).
3. `production-orchestrator.js` executed a full `presets × languages` Cartesian product even when a preset declared a specific `language` (`[ISSUE-11]`).
4. `generate_context3_report.mjs` misclassified non-hazardous products (`未被分类`) as `危险化学品`, `translation-memory.json` omitted `pH` in `9.3`, and the mandatory Agent 3-task audit was not verified (`[ISSUE-02], [ISSUE-08], [ISSUE-10], [ISSUE-12], [ISSUE-13]`).

## What Changes
- Add root `requirements.txt` declaring `pdf2docx` and update `web/src/pdf-converter.js` with cross-platform multi-interpreter Python discovery (`.venv`, `py -3.12`, `python3`, `python`) + improved PyMuPDF fallback deduplication/line-wrap healing.
- Fix `web/src/topology-matcher.js` unmatched-row relative anchoring so child items retain source order.
- Filter language-bound presets in `web/src/production-orchestrator.js` to prevent cross-language duplicate deliverables.
- Fix non-hazardous detection in `web/scripts/generate_context3_report.mjs` and `9.3 pH` TM entry in `web/src/translation-memory.json`.
- Extend `web/tests/test_pdf_source_normalization.mjs` and re-verify `PU-1008` with full Agent 3-task audit.
