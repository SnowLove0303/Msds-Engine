/**
 * L3 领域语义识别适配器 (Thin Barrel Facade)
 * 子模块分解于 web/src/governance/：
 *  - source-semantic-classifier.js
 *  - source-semantic-parsers.js
 *  - source-semantic-recognizer.js
 */
export {
  detectSectionHeaderUniversal,
  STRUCTURE_TYPES,
  recognizeDocumentUniversal,
  serializeUniversalToMarkdown
} from './recognition-engine.js';
export {
  loadAdapterDomainPack,
  getSourceExtractionRules,
  getSourceOoxmlDomainRules,
  decomposeCellPairToFacts,
  matchAnyL1Pattern,
  extractMultiParagraphCellPairs,
  SEMANTIC_TYPES,
  classifyRowSemanticType,
  detectSectionHeaderInText,
  detectSectionHeaderInRow
} from './governance/source-semantic-classifier.js';
export { recognizeSourceDocx } from './governance/source-semantic-recognizer.js';
export { serializeFactsToMarkdown } from './governance/source-semantic-parsers.js';
