import fs from 'node:fs';
import { JSDOM } from 'jsdom';
import { loadDocx, extractAdaptiveRevisionDate } from '../ooxml-io.js';
import {
  recognizeDocumentUniversal,
  STRUCTURE_TYPES,
  classifyRowStructure,
  extractCellTypography
} from '../recognition-engine.js';
import {
  getSourceExtractionRules,
  getSourceOoxmlDomainRules,
  SEMANTIC_TYPES,
  classifyRowSemanticType,
  detectSectionHeaderInText,
  detectSectionHeaderInRow
} from './source-semantic-classifier.js';
import { SECTION_PARSERS } from './source-semantic-parsers.js';

// Ensure DOMParser and XMLSerializer are polyfilled in Node.js runtime
if (!globalThis.DOMParser || !globalThis.XMLSerializer) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.DOMParser = dom.window.DOMParser;
  globalThis.XMLSerializer = dom.window.XMLSerializer;
}


/**
 * 主入口：全量识别 DOCX 源文件事实
 * 支持传入 { universalOnly: true } 仅返回零行业硬编码的通用识别结果
 */
export async function recognizeSourceDocx(docxPathOrBuffer, sourceNameOrOptions = 'source.docx', extraOptions = {}) {
  const opts = (typeof sourceNameOrOptions === 'object' && sourceNameOrOptions !== null)
    ? sourceNameOrOptions
    : { sourceName: sourceNameOrOptions, ...extraOptions };
  const sourceName = opts.sourceName || 'source.docx';

  let fileBuffer = docxPathOrBuffer;
  if (typeof docxPathOrBuffer === 'string') {
    if (fs.existsSync(docxPathOrBuffer)) {
      fileBuffer = await fs.promises.readFile(docxPathOrBuffer);
    } else {
      throw new Error(`文件不存在: ${docxPathOrBuffer}`);
    }
  }

  const universal = await recognizeDocumentUniversal(fileBuffer, { sourceName });
  if (opts.universalOnly) {
    return universal;
  }

  const ooxmlDomainRules = getSourceOoxmlDomainRules(opts.ooxmlDomainRules);
  const extractionRules = getSourceExtractionRules(opts.extractionRules);
  const compileRecRegex = (pat, label) => {
    if (!pat) return null;
    if (pat instanceof RegExp) return pat;
    try {
      return new RegExp(String(pat), 'i');
    } catch (err) {
      throw new Error(`[L1_RULE_CONFIG_ERROR] Invalid ${label}: ${err?.message || err}`);
    }
  };
  const multiLineTriggerRe = compileRecRegex(extractionRules?.multiLineOutlineTriggerPattern, 'multiLineOutlineTriggerPattern');
  const codedLineIgnoreRe = compileRecRegex(extractionRules?.codedLineIgnorePattern, 'codedLineIgnorePattern');
  const kwKeysMax = (opts?.sectionKeywords && typeof opts.sectionKeywords === 'object')
    ? Object.keys(opts.sectionKeywords).reduce((m, k) => Math.max(m, Number(k) || 0), 0)
    : 0;
  const maxSections = Math.max(Number(opts?.maxSections || opts?.expectedSectionsCount || 0), kwKeysMax, 0) || 16;
  const sectionDetectOpts = { sectionKeywords: opts?.sectionKeywords, maxSections };
  const engine = await loadDocx(fileBuffer, sourceName, { ooxmlDomainRules });
  const records = engine.records || [];

  const facts = {
    sourceName,
    recognizedAt: new Date().toISOString(),
    isEnglish: engine.isEnglish || false,
    revisionDate: extractAdaptiveRevisionDate(engine) || null,
    modelCode: null,
    productName: null,
    chemicalClassification: null,
    contactPhone: null,
    emergencyPhone: null,
    sections: {}, // 1 ~ 16 章节全量结构感知 (纯数据，无 DOM)
    ghs: {
      isHazardous: false,
      categories: [],
      signalWord: null,
      hazardStatements: [],
      precautionaryStatements: {
        prevention: [],
        response: [],
        storage: [],
        disposal: []
      },
      otherHazards: null,
      hazardousComponentsOnLabel: null,
      hasPictograms: false,
      pictogramCount: 0
    },
    components: [], // Section 3 组分列表
    componentsNotes: [], // Section 3 组分附注（如成盐中和剂说明）
    firstAid: {}, // Section 4
    fireFighting: {}, // Section 5
    accidentalRelease: {}, // Section 6
    handlingStorage: {}, // Section 7
    exposureControls: { limits: [], ppe: {} }, // Section 8
    physicalProperties: [], // Section 9 23 项理化指标
    stabilityReactivity: {}, // Section 10
    toxicology: { // Section 11
      paradigm: 'PARADIGM_2_STANDARD_SLOTS',
      acuteToxicity: { oral: null, inhalation: null, dermal: null },
      skinIrritation: null,
      eyeDamage: null,
      sensitization: null,
      germCellMutagenicity: null,
      carcinogenicity: null,
      reproductiveToxicity: { fertility: null, teratogenicity: null, raw: null },
      stotSingle: null,
      stotRepeated: null,
      aspirationHazard: null,
      mucousMembraneIrritation: null,
      clinicalAssessment: null,
      additionalInfo: []
    },
    ecology: { endpoints: [], rawText: null }, // Section 12
    disposal: { wasteMethod: null, containerMethod: null, rawText: null }, // Section 13
    transport: { // Section 14
      unNumber: null,
      shippingNameCn: null,
      shippingNameEn: null,
      hazardClass: null,
      packingGroup: null,
      marinePollutant: null,
      specialPrecautions: {
        primaryCn: null,
        primaryEn: null,
        hasPrecautions: false
      },
      additionalInfo: {
        rawCn: null,
        itemsCn: [],
        itemsEn: []
      },
      marpol: {
        valCn: '不适用',
        valEn: 'Not applicable.'
      },
      isNonDangerousGoods: true
    },
    regulations: { catalogs: [], rawText: null }, // Section 15
    otherInfo: { revisionInfo: null, disclaimer: null, references: null, rawText: null } // Section 16
  };

  // 初始化动态章节槽位（默认按 Domain Pack 章节数或 16 节）
  const initSectionIds = Array.isArray(opts?.sectionIds) && opts.sectionIds.length
    ? opts.sectionIds
    : Array.from({ length: Number(opts?.expectedSectionsCount || 16) }, (_, idx) => idx + 1);
  for (const s of initSectionIds) {
    facts.sections[s] = {
      sectionNumber: s,
      title: null,
      rowsCount: 0,
      structureSummary: {
        twoColumnCount: 0,
        explanationRowCount: 0,
        fullWidthCount: 0,
        multiColumnCount: 0
      },
      rows: []
    };
  }

  // 临时存储 DOM 原始行供专用解析器提取语义，不存入最终输出 facts
  const secRawRowsMap = new Map();
  for (const s of initSectionIds) secRawRowsMap.set(s, []);
  const ensureSectionBucket = (secNum) => {
    if (!facts.sections[secNum]) {
      facts.sections[secNum] = {
        sectionNumber: secNum,
        title: null,
        rowsCount: 0,
        structureSummary: { twoColumnCount: 0, explanationRowCount: 0, fullWidthCount: 0, multiColumnCount: 0 },
        rows: []
      };
    }
    if (!secRawRowsMap.has(secNum)) secRawRowsMap.set(secNum, []);
    return facts.sections[secNum];
  };

  // 1. 遍历并切分记录行，支持单表格中多章节共存及“段落标题+表格/文本”混合拓扑分离
  let currentSecNum = null;
  let currentSecTitle = '';

  for (const record of records) {
    // A. 段落记录处理 (kind === 'text')
    if (record.kind === 'text') {
      const pText = (record.text || record.title || '').trim();
      if (!pText) continue;

      const inlineHeader = detectSectionHeaderInText(pText, sectionDetectOpts);
      if (inlineHeader) {
        currentSecNum = inlineHeader.sectionNumber;
        currentSecTitle = inlineHeader.title;
        const targetSec = ensureSectionBucket(currentSecNum);
        if (!targetSec.title) {
          targetSec.title = currentSecTitle;
        }
        continue;
      }

      // 非标题段落，若处于已激活的章节，将其转化为规范结构行注入事实
      if (currentSecNum && currentSecNum >= 1 && currentSecNum <= maxSections) {
        const targetSec = ensureSectionBucket(currentSecNum);
        const lines = pText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
        for (const line of lines) {
          const colonMatch = line.match(/^([^：:]{2,25})[：:](.*)$/);
          if (colonMatch && colonMatch[2].trim()) {
            const k = colonMatch[1].trim();
            const v = colonMatch[2].trim();
            const virtualRow = {
              cells: [
                { text: k, paragraphs: [{ text: k, runs: [{ bold: true, format: { font: 'SimSun', sizeHalfPoints: 21 } }] }] },
                { text: v, paragraphs: [{ text: v, runs: [{ bold: false, format: { font: 'SimSun', sizeHalfPoints: 21 } }] }] }
              ]
            };
            targetSec.rows.push({
              rowIndex: targetSec.rows.length,
              structureType: STRUCTURE_TYPES.TWO_COLUMN,
              semanticType: SEMANTIC_TYPES.CHILD_LABEL,
              label: k,
              value: v,
              columnCount: 2,
              cells: [
                { colIndex: 0, text: k, typography: { fontFamily: 'SimSun', fontSizePt: 10.5, isBold: true, isItalic: false, alignment: 'left', gridSpan: 1, widthDxa: null } },
                { colIndex: 1, text: v, typography: { fontFamily: 'SimSun', fontSizePt: 10.5, isBold: false, isItalic: false, alignment: 'left', gridSpan: 1, widthDxa: null } }
              ]
            });
            secRawRowsMap.get(currentSecNum).push(virtualRow);
            targetSec.structureSummary.twoColumnCount++;
          } else {
            const virtualRow = {
              cells: [
                { text: line, paragraphs: [{ text: line, runs: [{ bold: false, format: { font: 'SimSun', sizeHalfPoints: 21 } }] }] }
              ]
            };
            targetSec.rows.push({
              rowIndex: targetSec.rows.length,
              structureType: STRUCTURE_TYPES.FULL_WIDTH,
              semanticType: SEMANTIC_TYPES.EXPLANATION,
              label: '—',
              value: line,
              columnCount: 1,
              cells: [
                { colIndex: 0, text: line, typography: { fontFamily: 'SimSun', fontSizePt: 10.5, isBold: false, isItalic: false, alignment: 'left', gridSpan: 1, widthDxa: null } }
              ]
            });
            secRawRowsMap.get(currentSecNum).push(virtualRow);
            targetSec.structureSummary.fullWidthCount++;
          }
          targetSec.rowsCount = targetSec.rows.length;
        }
      }
      continue;
    }

    // B. 表格记录处理 (kind === 'table')
    if (record.sectionNumber && record.sectionNumber >= 1 && record.sectionNumber <= maxSections) {
      currentSecNum = record.sectionNumber;
      currentSecTitle = record.title || '';
    }

    const rawRows = record.rows || [];
    for (let rIdx = 0; rIdx < rawRows.length; rIdx++) {
      const row = rawRows[rIdx];
      const inlineHeader = detectSectionHeaderInRow(row, sectionDetectOpts);
      if (inlineHeader) {
        currentSecNum = inlineHeader.sectionNumber;
        currentSecTitle = inlineHeader.title;
      }

      if (currentSecNum && currentSecNum >= 1 && currentSecNum <= maxSections) {
        const targetSec = ensureSectionBucket(currentSecNum);
        if (!targetSec.title && currentSecTitle) {
          targetSec.title = currentSecTitle;
        }

        const structMeta = classifyRowStructure(row);
        const cellsData = (row.cells || []).map((cell, cIdx) => ({
          colIndex: cIdx,
          text: (cell.text || '').trim(),
          typography: extractCellTypography(cell)
        }));

        // 针对纯通栏大纲容器的复合单单元格执行多行多层级段落穿透拆解（豁免多列表格的通栏附注行）
        if (
          targetSec.rows.length > 0
          && structMeta.type === STRUCTURE_TYPES.FULL_WIDTH
          && targetSec.structureSummary.multiColumnCount === 0
          && targetSec.rows.every(r => (r.cells || []).length === 1)
        ) {
          const c0 = (row.cells?.[0]?.text || '').trim();
          const lines = c0.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
          if (lines.length > 1 && multiLineTriggerRe && multiLineTriggerRe.test(c0)) {
            for (let lIdx = 0; lIdx < lines.length; lIdx++) {
              const line = lines[lIdx];
              const mSeq = line.match(/^(\d+\.\d+)[\s\t]*(.*)$/);
              if (mSeq) {
                const rest = mSeq[2].trim();
                const seqKv = rest.match(/^([^：:\n]{1,40}[：:])\s*(.+)$/);
                if (seqKv) {
                  targetSec.rows.push({
                    rowIndex: targetSec.rows.length,
                    structureType: STRUCTURE_TYPES.TWO_COLUMN,
                    semanticType: SEMANTIC_TYPES.SEQ_LABEL,
                    label: `${mSeq[1]} ${seqKv[1]}`.trim(),
                    value: seqKv[2].trim(),
                    columnCount: 2,
                    cells: [
                      { colIndex: 0, text: `${mSeq[1]} ${seqKv[1]}`.trim(), typography: { isBold: true } },
                      { colIndex: 1, text: seqKv[2].trim(), typography: { isBold: false } }
                    ]
                  });
                } else {
                  targetSec.rows.push({
                    rowIndex: targetSec.rows.length,
                    structureType: STRUCTURE_TYPES.FULL_WIDTH,
                    semanticType: SEMANTIC_TYPES.SEQ_LABEL,
                    label: line,
                    value: '—',
                    columnCount: 1,
                    cells: [{ colIndex: 0, text: line, typography: { isBold: true } }]
                  });
                }
                continue;
              }

              const inlineKv = line.match(/^([^：:\n]{1,40}[：:])\s*(.+)$/);
              if (inlineKv && !(codedLineIgnoreRe && codedLineIgnoreRe.test(line))) {
                targetSec.rows.push({
                  rowIndex: targetSec.rows.length,
                  structureType: STRUCTURE_TYPES.TWO_COLUMN,
                  semanticType: SEMANTIC_TYPES.CHILD_LABEL,
                  label: inlineKv[1].trim(),
                  value: inlineKv[2].trim(),
                  columnCount: 2,
                  cells: [
                    { colIndex: 0, text: inlineKv[1].trim(), typography: { isBold: true } },
                    { colIndex: 1, text: inlineKv[2].trim(), typography: { isBold: false } }
                  ]
                });
                continue;
              }

              if (/[:：]$/.test(line)) {
                const nextLine = lines[lIdx + 1] || '';
                const nextIsIndependentItem = !nextLine
                  || /^\d+\.\d+/.test(nextLine)
                  || /[:：]$/.test(nextLine)
                  || /^[^：:\n]{1,40}[：:]\s*\S/.test(nextLine)
                  || Boolean(codedLineIgnoreRe && codedLineIgnoreRe.test(nextLine))
                  || nextLine.length > 80;
                if (!nextIsIndependentItem) {
                  targetSec.rows.push({
                    rowIndex: targetSec.rows.length,
                    structureType: STRUCTURE_TYPES.TWO_COLUMN,
                    semanticType: SEMANTIC_TYPES.CHILD_LABEL,
                    label: line,
                    value: nextLine,
                    columnCount: 2,
                    cells: [
                      { colIndex: 0, text: line, typography: { isBold: true } },
                      { colIndex: 1, text: nextLine, typography: { isBold: false } }
                    ]
                  });
                  lIdx++;
                } else {
                  targetSec.rows.push({
                    rowIndex: targetSec.rows.length,
                    structureType: STRUCTURE_TYPES.TWO_COLUMN,
                    semanticType: SEMANTIC_TYPES.CHILD_LABEL,
                    label: line,
                    value: '—',
                    columnCount: 2,
                    cells: [
                      { colIndex: 0, text: line, typography: { isBold: true } },
                      { colIndex: 1, text: '', typography: { isBold: false } }
                    ]
                  });
                }
              } else {
                targetSec.rows.push({
                  rowIndex: targetSec.rows.length,
                  structureType: STRUCTURE_TYPES.FULL_WIDTH,
                  semanticType: SEMANTIC_TYPES.EXPLANATION,
                  label: '—',
                  value: line,
                  columnCount: 1,
                  cells: [{ colIndex: 0, text: line, typography: { isBold: false } }]
                });
              }
            }
            secRawRowsMap.get(currentSecNum).push(row);
            targetSec.rowsCount = targetSec.rows.length;
            continue;
          }
        }

        const semanticMeta = classifyRowSemanticType(row, currentSecNum, targetSec.rows.length, opts?.l1Policy || null, { ...sectionDetectOpts, extractionRules });

        targetSec.rows.push({
          rowIndex: targetSec.rows.length,
          structureType: structMeta.type,
          semanticType: semanticMeta.rowType,
          label: semanticMeta.label,
          value: semanticMeta.value,
          columnCount: cellsData.length,
          cells: cellsData
        });

        secRawRowsMap.get(currentSecNum).push(row);

        targetSec.rowsCount = targetSec.rows.length;
        if (structMeta.type === STRUCTURE_TYPES.TWO_COLUMN) targetSec.structureSummary.twoColumnCount++;
        else if (structMeta.type === STRUCTURE_TYPES.EXPLANATION_ROW) targetSec.structureSummary.explanationRowCount++;
        else if (structMeta.type === STRUCTURE_TYPES.FULL_WIDTH) targetSec.structureSummary.fullWidthCount++;
        else if (structMeta.type === STRUCTURE_TYPES.MULTI_COLUMN) targetSec.structureSummary.multiColumnCount++;
      }
    }
  }
  // 2. 深入各章节语义解析 (表驱动分派 + 动态章节集合遍历)
  const sectionKeys = Array.from(secRawRowsMap.keys()).sort((a, b) => a - b);
  for (const s of sectionKeys) {
    const rawRows = secRawRowsMap.get(s) || [];
    const secData = facts.sections[s];
    const mockRecord = { sectionNumber: s, title: secData.title, rows: rawRows };
    SECTION_PARSERS[s]?.(mockRecord, facts, engine, { parserRules: opts?.parserRules, extractionRules });
  }

  // 兜底从源文件名推导型号
  if (!facts.modelCode && sourceName) {
    const baseMatch = sourceName.match(/([A-Z]+[-_]?\d+[A-Z0-9]*)/i);
    if (baseMatch) facts.modelCode = baseMatch[1].toUpperCase();
  }

  // 3. 内置物理无损自检指纹 (Physical Integrity & Lossless Checksum)
  const W_NS_LOCAL = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const bodyNode = engine.documentXml?.getElementsByTagNameNS(W_NS_LOCAL, 'body')?.[0];
  const rawParagraphs = bodyNode ? Array.from(bodyNode.getElementsByTagNameNS(W_NS_LOCAL, 'p')).map(p => (p.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean) : [];
  const rawCharCount = rawParagraphs.join('').replace(/\s+/g, '').length;

  const c1Joined = [];
  const coveredSections = [];
  const emptySections = [];
  for (const s of sectionKeys) {
    const sec = facts.sections[s];
    if (sec && sec.rowsCount > 0) {
      coveredSections.push(s);
    } else {
      emptySections.push(s);
    }
    if (sec?.title) c1Joined.push(sec.title);
    for (const r of (sec?.rows || [])) {
      for (const c of (r.cells || [])) {
        if (c.text) c1Joined.push(c.text);
      }
    }
  }
  const c1Compact = c1Joined.join('\n').replace(/\s+/g, '');
  const missingParagraphs = rawParagraphs.filter(line => {
    const compact = line.replace(/\s+/g, '');
    return compact.length >= 2 && !c1Compact.includes(compact);
  });

  facts.integrity = {
    rawParagraphCount: rawParagraphs.length,
    rawCharCount,
    extractedCharCount: c1Compact.length,
    conservationRatio: rawCharCount > 0 ? Number(((c1Compact.length / rawCharCount) * 100).toFixed(2)) : 0,
    coveredSectionsCount: coveredSections.length,
    emptySections,
    missingParagraphCount: missingParagraphs.length,
    missingParagraphs: missingParagraphs.slice(0, 20),
    isLossless: emptySections.length === 0 && missingParagraphs.length === 0
  };

  facts.universal = universal;
  facts.headerFooter = universal.headerFooter;
  facts.bodyParagraphs = universal.bodyParagraphs;
  facts.tables = universal.tables;
  facts.dynamicSections = universal.dynamicSections;
  facts.fieldCandidates = universal.fieldCandidates;
  facts.sourceOoxml = universal.sourceOoxml;
  facts.coverage = universal.coverage;
  facts.recognitionWarnings = universal.recognitionWarnings;

  return facts;
}

