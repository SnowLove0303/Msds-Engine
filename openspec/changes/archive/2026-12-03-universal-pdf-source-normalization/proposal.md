# Change: 通用 PDF 源文档入口归一化 (.pdf -> .docx)

## Why
1. 生产流水线（`production-orchestrator.js`）在 Stage 2 调用 `normalizeWordBufferToDocx`（`web/src/pdf-converter.js`），目前仅支持 `.docx` 与 `.doc` 输入，遇到 `.pdf` 源文件会抛出 `[UNSUPPORTED_OR_CORRUPT_SOURCE_DOC]`。
2. 实际业务中大量客户源 MSDS/TDS 以 `.pdf` 格式交付，需在边界输入归一化层提供通用、无硬编码的 `.pdf -> .docx` 转换能力。

## What Changes
- 在 `web/src/pdf-converter.js` 的 `normalizeWordBufferToDocx` 中新增 `%PDF-` 魔数（Category 4）与 `.pdf` 扩展名识别：
  - Windows COM 通道（Word / WPS `DisplayAlerts = 0` + `Documents.Open` + `SaveAs2(..., 16)`）
  - LibreOffice 降级通道（`--infilter="writer_pdf_import" --convert-to docx`）
  - Python `pdf2docx` 兜底通道（若本机可用）
- 在 `web/tests/` 新增 `test_pdf_source_normalization.mjs` 回归测试（含空 PDF 失败保护与真实 PDF 转 DOCX 校验）。
