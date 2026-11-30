/**
 * L2 纯净 OOXML 底层 IO 通道 (ooxml-io.js)
 *
 * 严格隔离底层 ZIP 解包、XML DOM 读写、页眉页脚与图片传输原语；
 * 不包含任何业务预设、章节白名单或排版硬编码规则。
 */
export {
  W_NS,
  A_NS,
  R_NS,
  PKG_REL_NS,
  WP_NS,
  DocxEngineError,
  loadDocx,
  portableModel,
  extractHeaderFooterData,
  normalizeDateString,
  extractAdaptiveRevisionDate,
  updateHeaderFooterData,
  stampDocumentIdentity,
  transferDrawingToCell,
  transferDrawingNodesToParagraph,
  writeCellValue,
  clearCellValue,
  clearSectionValues,
  restoreSectionToTemplate,
  suppressOversizedRowHeights,
  suppressTrailingDocumentParagraph,
  enableCrossPageBreaksForAllSections,
  healAllTableTopologies,
  enforceTableStandardBorders,
  classifyLabelTier,
  normalizedSequence
} from './docx-engine.js';
