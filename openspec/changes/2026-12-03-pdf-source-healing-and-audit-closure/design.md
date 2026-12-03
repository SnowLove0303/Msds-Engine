# Design: Universal PDF-to-DOCX & Topology Healing

## L3 Boundary (`web/src/pdf-converter.js`)
- Probe candidate Python launchers (`.venv/Scripts/python.exe`, `.venv/bin/python`, `py -3.12`, `py -3`, `python3`, `python`) for `import pdf2docx` before falling back to PyMuPDF OOXML reconstruction.
- In PyMuPDF fallback, deduplicate overlapping text blocks already present in the trailing table row, and merge wrapped continuation lines rather than splitting every `\n` into a separate `<w:tr>`.

## L2 Core (`web/src/topology-matcher.js`, `web/src/production-orchestrator.js`, `web/scripts/generate_context3_report.mjs`)
- Keep unmatched items anchored relative to their immediate preceding source item when possible, avoiding end-of-section displacement.
- Skip preset-language pairs where `matchedPreset.language` explicitly disagrees with `lang`.
- Classify GHS status in Context 3 metadata as non-hazardous when `未被分类` / `Not classified` is present without active hazard categories.
