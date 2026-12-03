# Design: L2 P0 净化
- `topology-matcher.js`: 用 `isFullWidthOutline` / `gridHeaders` / `tplGridHdr`（纯列数与 `cellsCount >= 3` 或表头标志）替代 `s === 2` / `s === 3` / `s === 11` 与中文正则。
- `render-utils.js`: 用 `cell.role` / `fontRole` / `row.cells.length` 替代 `record.sectionNumber === 3/8/13/15` 与中文正则。
- `annotation-engine.js`: 默认 `templateName = ''`、`finalDocxName` 使用通用 `${productModel || 'Document'}_deliverable.docx`。
