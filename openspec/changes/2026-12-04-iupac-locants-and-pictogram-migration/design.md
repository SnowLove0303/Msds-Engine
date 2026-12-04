# Design: IUPAC Locant Exemption & Universal Drawing Migration

## 1. IUPAC Locants (`context-universal-governor.js`)
- Before extracting `enBodyFp` for `OVER_TRANSLATION_EXOGENOUS` comparison, strip:
  - Infix locants: `(?<=[A-Za-z])-\d+(?:[,']\d+)*'?(?=-[A-Za-z])` (e.g. `N-Methyl-2-pyrrolidone`, `butan-1-ol`, `1-Ethylpyrrolidin-2-one`);
  - Leading locants attached to non-unit chemical stems: `(?:^|(?<=[\s(\[]))\d+(?:[,']\d+)*'?-(?=[A-Za-z]{2,})` when not followed by a physical unit (`mm|cm|m|mg|g|kg|ml|l|min|h|hr|hrs|s|sec|day|days|week|weeks|month|months|year|years|ppm|ppb|pa|kpa|hpa|bar|v|kv|hz|w|kw|fold|times`).

## 2. Universal Drawing Migration (`template-editor.js`, `universal-editor-primitives.js`, `user-config-db.js`)
- `user-config-db.js`: default `mediaSlotRules` matches `[象形图]` / `[Pictogram]`.
- `template-editor.js`: `executeEditorOps` preloads `session.sourceEngine = await loadDocx(effectiveSourcePath)` when `sourceDocxPath` (or `op.options.sourceDocxPath` / `context2.sourceFile`) is a valid `.docx`; shared `resolveFullWidthContentWithDrawings` extracts `<w:drawing>` from `session.sourceEngine` and preserves any label prefix before the placeholder while inserting `{ isDrawing: true, srcEngine, drawingNodes }`.
- `universal-editor-primitives.js`: `renderUniversalFullWidthRow` handles `{ isDrawing: true }` using `transferDrawingNodesToParagraph`.

## 3. Media Conservation (`four-layer-content-audit.js`)
- Count `word/media/*` entries in DOCX zips for Layer 1 source and Layer 4 DOCX deliverables; flag `MEDIA_MISSING` if Layer 1 has media and a Layer 4 DOCX has `0`.
