# Design: purify-fingerprint-audit-and-seq-alignment

## 1. 语义正文递归提取 (`extractSemanticTextForFingerprints`)
在 `web/src/context-universal-governor.js` 中新增内部辅助函数 `collectSemanticText(node, out)`：
- 若传入结构化 `Context2`（含 `sections` 数组/对象且含 `items`），仅提取每项的 `valueCn`/`valueEn`/`textCn`/`textEn`/`cellsCn`/`cellsEn`/`lines[].textCn`/`lines[].textEn`。
- 否则对通用对象递归遍历时，显式黑名单跳过技术元数据键：`rawXml`, `xml`, `xmlContent`, `docxBuffer`, `zip`, `styles`, `geometryProfile`, `typographyProfile`, `gridWidths`, `indentTiersDxa`, `tableWidthDxa`, `translationsDigest`, `recognizedAt`, `context1JsonPath`, `context1MdPath`, `schemaVersion`, `partName`, `raw`, `rawTables`, `font`, `fontSizePt`, `indentDxa`, `rowIndex`, `cellIndex`, `cellsCount`, `widthTwips`, `colWidths`, `seq`, `id`, `uid`。
- 数字提取正则改为：
  `/(?<![A-Za-z0-9_])(?:(?<!\d)-)?\d+(?:\.\d+)?/g`
  并跳过长度 `>= 6` 的全零数字串（`/^0{6,}$/`）。

## 2. `translation-memory.json` 序号解耦
移除 21 条无序号中文键对应的英文值中的硬编码 `\d+\.\d+\s+` 前缀（如 `"初沸点：": "9.5 Initial boiling point:"` -> `"初沸点：": "Initial boiling point:"`）。
