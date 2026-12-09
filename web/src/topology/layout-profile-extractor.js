import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import {
  resolveEffectiveTableInsideBorders,
  classifySingleColTableStructure,
  BORDER_RESOLUTION_TAG
} from '../topology-border-primitives.js';
import { computeSafeSeqTabStopDxa } from '../topology-classification-schema.js';
import {
  REPO_ROOT,
  W_NS,
  TOPOLOGY_SCHEMA_VERSION,
  buildStructuralSlotKey,
  electModeStylePrototype,
  getAttr,
  readBordersBlock,
  readMarginsBlock,
  readRelsMap,
  extractDocumentStyleDefaults,
  extractCellStylePrototype
} from './style-defaults-reader.js';
import {
  inferCellSemanticRole,
  extractTypographyProfileFromPrototypes
} from './role-classifier.js';
import {
  extractDrawingsFromNode,
  recognizeHeaderFooterTopology
} from './header-footer-scanner.js';
import { discoverBodyFlow } from './body-flow-scanner.js';

export function extractTypographyProfile(doc, docDefaults = null, recognitionOptions = null) {
  if (!doc) return null;
  const tblNodes = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
  const roleSamples = {};
  const indentValues = new Set();

  for (const tbl of tblNodes) {
    const trs = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
    trs.forEach((tr, rIdx) => {
      const tcs = Array.from(tr.getElementsByTagNameNS(W_NS, 'tc'));
      const rowProtos = tcs.map((tc) => extractCellStylePrototype(tc, tr, docDefaults));
      tcs.forEach((tc, cIdx) => {
        const proto = rowProtos[cIdx];
        if (proto?.indentLeft >= 100 && proto?.indentLeft <= 2000) indentValues.add(proto.indentLeft);
        const role = inferCellSemanticRole(tc, rIdx, cIdx, trs.length, tcs.length, 1, proto, false, false, {
          ...(recognitionOptions || {}),
          rowProtos
        });
        if (!roleSamples[role]) roleSamples[role] = [];
        roleSamples[role].push(proto);
      });
    });
  }

  const elected = {};
  for (const [role, samples] of Object.entries(roleSamples)) {
    elected[role] = electModeStylePrototype(samples, docDefaults);
  }
  return extractTypographyProfileFromPrototypes(elected, indentValues, docDefaults, null, recognitionOptions);
}

function parseSectPr(sectPr) {
  const pgSzNode = sectPr.getElementsByTagNameNS(W_NS, 'pgSz')?.[0];
  const widthDxa = Number(getAttr(pgSzNode, 'w')) || null;
  const heightDxa = Number(getAttr(pgSzNode, 'h')) || null;
  const orient = getAttr(pgSzNode, 'orient') || 'portrait';

  const pgMarNode = sectPr.getElementsByTagNameNS(W_NS, 'pgMar')?.[0];
  const readMar = (attr) => {
    const v = Number(getAttr(pgMarNode, attr));
    return Number.isFinite(v) ? v : null;
  };
  const docGridNode = sectPr.getElementsByTagNameNS(W_NS, 'docGrid')?.[0];
  const colsNode = sectPr.getElementsByTagNameNS(W_NS, 'cols')?.[0];
  const pgNumNode = sectPr.getElementsByTagNameNS(W_NS, 'pgNumType')?.[0];

  return {
    titlePg: sectPr.getElementsByTagNameNS(W_NS, 'titlePg').length > 0,
    vAlign: getAttr(sectPr.getElementsByTagNameNS(W_NS, 'vAlign')?.[0], 'val'),
    pgNumType: pgNumNode ? { fmt: getAttr(pgNumNode, 'fmt'), start: Number(getAttr(pgNumNode, 'start')) || null } : null,
    pgBorders: readBordersBlock(sectPr.getElementsByTagNameNS(W_NS, 'pgBorders')?.[0]),
    pageSize: {
      widthDxa,
      heightDxa,
      orientation: orient,
      widthMm: widthDxa ? Number((widthDxa / 56.7).toFixed(1)) : null,
      heightMm: heightDxa ? Number((heightDxa / 56.7).toFixed(1)) : null,
      widthPt: widthDxa ? Number((widthDxa / 20).toFixed(1)) : null,
      heightPt: heightDxa ? Number((heightDxa / 20).toFixed(1)) : null
    },
    margins: {
      topDxa: readMar('top'),
      bottomDxa: readMar('bottom'),
      leftDxa: readMar('left'),
      rightDxa: readMar('right'),
      headerDxa: readMar('header'),
      footerDxa: readMar('footer'),
      gutterDxa: readMar('gutter') ?? 0
    },
    docGrid: {
      linePitchDxa: Number(getAttr(docGridNode, 'linePitch')) || null,
      charSpaceDxa: Number(getAttr(docGridNode, 'charSpace')) || 0,
      type: getAttr(docGridNode, 'type')
    },
    cols: {
      num: Number(getAttr(colsNode, 'num')) || 1,
      spaceDxa: Number(getAttr(colsNode, 'space')) || null
    }
  };
}

/**
 * Layer 2: 提取全部文档节几何 (sectPr[] + 主节兼容)
 */
export function recognizePageFormatting(doc) {
  if (!doc) return null;
  const sectPrNodes = Array.from(doc.getElementsByTagNameNS(W_NS, 'sectPr'));
  if (sectPrNodes.length === 0) return null;
  const sectionsPageFormat = sectPrNodes.map(parseSectPr);
  const primary = sectionsPageFormat[sectionsPageFormat.length - 1];
  return {
    sectionBreaksCount: sectPrNodes.length,
    sectionsPageFormat,
    ...primary
  };
}


export function verifyTopologyCompleteness(topology) {
  const checks = [
    { id: 'L1_DOC_DEFAULTS', label: 'Layer 1: styles/theme/settings/numbering 基准', ok: Boolean(topology?.docDefaults && topology.docDefaults.theme && topology.docDefaults.settings) },
    { id: 'L2_PAGE_FORMAT', label: 'Layer 2: 多节页面几何与分页开关 (sectPr[])', ok: Boolean(topology?.pageFormat?.sectionsPageFormat?.length > 0 && 'titlePg' in topology.pageFormat) },
    { id: 'L3_HEADER_FOOTER', label: 'Layer 3: 页眉页脚全插槽 (含 tabs/drawings/fields)', ok: Boolean(topology?.headerFooterTopology && Array.isArray(topology.headerFooterTopology.headers) && Array.isArray(topology.headerFooterTopology.footers)) },
    { id: 'L4_BODY_FLOW', label: 'Layer 4: 正文流 (前置/后置区/分页与章节)', ok: Boolean(topology?.bodyFlow && Array.isArray(topology?.sections)) },
    { id: 'L5_TABLE_GRID', label: 'Layer 5: 表格网格/边框/边距/布局', ok: Boolean((topology?.sections || []).every(s => Array.isArray(s.columnWidths) && 'borders' in s && 'cellMargins' in s && 'tableLayout' in s)) },
    { id: 'L6_ROW_CELL_GEOM', label: 'Layer 6: 行高规则/跨页/纵向合并组 (vMergeGroups)', ok: Boolean((topology?.sections || []).every(s => Array.isArray(s.vMergeGroups))) },
    { id: 'L7_PARA_OUTLINE', label: 'Layer 7: 段落缩进档位/制表位/多段大纲原型', ok: Boolean(topology?.typographyProfile && Array.isArray(topology.typographyProfile.tiers)) },
    { id: 'L8_RUN_RICHTEXT', label: 'Layer 8: 字体4槽/复合字号/富文本样式原型', ok: Boolean(topology?.stylePrototypes && Object.keys(topology.stylePrototypes).length > 0) },
    { id: 'L9_EDITOR_CONTRACT', label: 'Layer 9: 编辑器可复用行模板与约束契约', ok: Boolean((topology?.sections || []).every(s => s.rowTemplates && Array.isArray(s.rowTemplates.lockedRowIndices))) }
  ];
  const missingItems = checks.filter(c => !c.ok);
  return {
    ok: missingItems.length === 0,
    passedCount: checks.length - missingItems.length,
    totalChecks: checks.length,
    coverageRatio: Number(((checks.length - missingItems.length) / checks.length).toFixed(2)),
    checkedItems: checks,
    missingItems
  };
}

/**
 * 动态识别 DOCX 母版全维度结构与样式拓扑蓝图（零用户数据硬编码）
 */
export async function recognizeTemplateTopology(templateSource, options = {}) {
  let docxBuffer = null;
  let templateKey = options.templateKey || 'CUSTOM_TEMPLATE';

  if (Buffer.isBuffer(templateSource)) {
    docxBuffer = templateSource;
  } else if (typeof templateSource === 'string') {
    const candidates = [
      path.resolve(templateSource),
      path.resolve(REPO_ROOT, templateSource),
      path.resolve(REPO_ROOT, 'web/public/templates', templateSource),
      path.resolve(REPO_ROOT, 'web/public/templates', `${templateSource}.docx`)
    ];
    const resolvedPath = candidates.find(p => fs.existsSync(p) && fs.statSync(p).isFile());
    if (!resolvedPath) {
      throw new Error(`[TEMPLATE-RECOGNIZER FATAL] 找不到指定的母版文件: ${templateSource}`);
    }
    docxBuffer = fs.readFileSync(resolvedPath);
    if (!options.templateKey) {
      templateKey = path.basename(resolvedPath, '.docx');
    }
  } else {
    throw new Error('[TEMPLATE-RECOGNIZER FATAL] 非法的母版输入源，必须为 Buffer 或路径字符串！');
  }

  const zip = await JSZip.loadAsync(docxBuffer);
  const parser = new DOMParser();

  const docDefaults = await extractDocumentStyleDefaults(zip, parser);
  const docXmlText = await zip.file('word/document.xml').async('text');
  const doc = parser.parseFromString(docXmlText, 'application/xml');
  const bodyRelsMap = await readRelsMap(zip, 'word/_rels/document.xml.rels', parser);

  const pageFormat = recognizePageFormatting(doc);
  const headerFooterTopology = await recognizeHeaderFooterTopology(zip, doc, parser, docDefaults);

  const { preambleBlocks, trailingBlocks, sectionGroups, pageBreakBetweenTablesCount } = discoverBodyFlow(doc, docDefaults, options);
  const sectionsTopology = [];
  const globalRoleSamples = {};
  const indentCounts = new Map();
  const seqStyleSamples = [];
  const seq2DigitSamples = [];
  const seq3DigitSamples = [];
  const seq4DigitSamples = [];
  const diagnostics = [];
  const recognitionOpts = {
    ...(options?.recognitionOptions || {}),
    ...(Array.isArray(options?.dataRowPatterns)
      ? { dataRowPatterns: options.dataRowPatterns }
      : (Array.isArray(options?.multiColRoleClassifier?.dataRowPatterns)
        ? { dataRowPatterns: options.multiColRoleClassifier.dataRowPatterns }
        : {})),
    ...(options?.fontMetrics ? { fontMetrics: options.fontMetrics } : {}),
    ...(options?.sansFontPattern ? { sansFontPattern: options.sansFontPattern } : {})
  };

  const secExtractRe = options?.sectionNumberExtractPattern
    ? new RegExp(String(options.sectionNumberExtractPattern), 'i')
    : /^\s*(?:[^\d\s]{1,12}\s+)?(\d+)\s*[.、:：\s]/;
  const extractSectionNumber = (titleText, fallbackNum) => {
    const raw = String(titleText || '').trim();
    const m = raw.match(secExtractRe) || raw.match(/^\s*\D{0,16}?(\d+)\s*[.、:：\s]/);
    const num = m ? Number(m.slice(1).find((g) => g !== undefined)) : NaN;
    return Number.isFinite(num) && num > 0 ? num : fallbackNum;
  };

  sectionGroups.forEach((group, groupIdx) => {
    const primaryTbl = group.tables[0].tblNode;
    const primaryTblIdx = group.tables[0].tableIndex;
    const trNodes = Array.from(primaryTbl.getElementsByTagNameNS(W_NS, 'tr'));

    const titleText = group.externalHeading || (trNodes[0]?.textContent || '').replace(/\s+/g, ' ').trim();
    const sNum = extractSectionNumber(titleText, groupIdx + 1);
    const rowsTopology = [];
    const slots = [];
    const secRoleSamples = {};
    const vMergeGroups = [];
    const activeVMergeByCol = {};
    const mediaSlots = [];

    const tblPr = primaryTbl.getElementsByTagNameNS(W_NS, 'tblPr')?.[0];
    const tblWNode = tblPr?.getElementsByTagNameNS(W_NS, 'tblW')?.[0];
    const tblIndNode = tblPr?.getElementsByTagNameNS(W_NS, 'tblInd')?.[0];
    const tblStyleId = getAttr(tblPr?.getElementsByTagNameNS(W_NS, 'tblStyle')?.[0], 'val');
    const styleTblBorders = tblStyleId ? (docDefaults?.tableStylesMap?.[tblStyleId]?.tblBorders || null) : null;
    const borderConfig = readBordersBlock(tblPr?.getElementsByTagNameNS(W_NS, 'tblBorders')?.[0]);
    const cellMargins = readMarginsBlock(tblPr?.getElementsByTagNameNS(W_NS, 'tblCellMar')?.[0]);
    const tableLayout = getAttr(tblPr?.getElementsByTagNameNS(W_NS, 'tblLayout')?.[0], 'type');
    const tableAlign = getAttr(tblPr?.getElementsByTagNameNS(W_NS, 'jc')?.[0], 'val');
    const tableWidth = tblWNode ? { w: Number(getAttr(tblWNode, 'w')) || null, type: getAttr(tblWNode, 'type') } : null;
    const tableIndentDxa = tblIndNode ? Number(getAttr(tblIndNode, 'w')) || 0 : 0;

    const tblGridNode = primaryTbl.getElementsByTagNameNS(W_NS, 'tblGrid')?.[0];
    const tableGridWidths = tblGridNode
      ? Array.from(tblGridNode.getElementsByTagNameNS(W_NS, 'gridCol')).map(gc => Number(getAttr(gc, 'w')) || null)
      : [];

    trNodes.forEach((tr, rIdx) => {
      const tcNodes = Array.from(tr.getElementsByTagNameNS(W_NS, 'tc'));
      const cellsInRow = [];
      const rowProtos = tcNodes.map(tc => extractCellStylePrototype(tc, tr, docDefaults));
      const isInterleavedKv = tcNodes.length === 4 && (group.hasExternalTitle || rIdx > 0) &&
        Boolean(rowProtos[0]?.bold) && Boolean(rowProtos[2]?.bold) && !rowProtos[1]?.bold;

      tcNodes.forEach((tc, cIdx) => {
        const styleProto = rowProtos[cIdx];
        if (styleProto?.vMerge === 'restart') {
          activeVMergeByCol[cIdx] = { colIndex: cIdx, startRow: rIdx, endRow: rIdx };
        } else if (styleProto?.vMerge === 'continue' && activeVMergeByCol[cIdx]) {
          activeVMergeByCol[cIdx].endRow = rIdx;
        } else if (activeVMergeByCol[cIdx]) {
          if (activeVMergeByCol[cIdx].endRow > activeVMergeByCol[cIdx].startRow) {
            vMergeGroups.push(activeVMergeByCol[cIdx]);
          }
          delete activeVMergeByCol[cIdx];
        }

        const drawings = extractDrawingsFromNode(tc, bodyRelsMap);
        if (drawings.length > 0) {
          mediaSlots.push({ rowIndex: rIdx, cellIndex: cIdx, drawings });
        }

        const role = inferCellSemanticRole(
          tc,
          rIdx,
          cIdx,
          trNodes.length,
          tcNodes.length,
          sNum,
          styleProto,
          group.hasExternalTitle,
          isInterleavedKv,
          { ...recognitionOpts, rowProtos }
        );
        if ((role === 'CHILD_LABEL' || role === 'PARENT_LABEL' || role === 'SEQUENCED_LABEL' || role === 'EXPLANATION') && styleProto?.indentLeft >= 100 && styleProto?.indentLeft <= 2000) {
          indentCounts.set(styleProto.indentLeft, (indentCounts.get(styleProto.indentLeft) || 0) + 1);
        }
        for (const pMeta of styleProto?.paragraphs || []) {
          if (pMeta.seqStyle) seqStyleSamples.push(pMeta.seqStyle);
          if (pMeta.seqTabPos >= 240 && pMeta.seqTabPos <= 2000) {
            const dLen = pMeta.seqDigitsLen || 0;
            if (dLen <= 2) seq2DigitSamples.push(pMeta.seqTabPos);
            else if (dLen === 3) seq3DigitSamples.push(pMeta.seqTabPos);
            else seq4DigitSamples.push(pMeta.seqTabPos);
          }
        }

        if (role && styleProto) {
          if (!globalRoleSamples[role]) globalRoleSamples[role] = [];
          globalRoleSamples[role].push(styleProto);
          if (!secRoleSamples[role]) secRoleSamples[role] = [];
          secRoleSamples[role].push(styleProto);
        }

        const slot = {
          slotKey: buildStructuralSlotKey(sNum, rIdx, cIdx),
          sectionNumber: sNum,
          rowIndex: rIdx,
          cellIndex: cIdx,
          gridSpan: styleProto?.gridSpan || 1,
          widthTwips: styleProto?.widthTwips || null,
          role,
          styleProto,
          isEditable: role === 'VALUE' || role === 'DATA_ROW' || (role === 'EXPLANATION' && (group.hasExternalTitle || rIdx > 0))
        };

        cellsInRow.push(slot);
        slots.push(slot);
      });

      rowsTopology.push({
        rowIndex: rIdx,
        cellsCount: tcNodes.length,
        cantSplit: Boolean(rowProtos[0]?.cantSplit),
        tblHeader: Boolean(rowProtos[0]?.tblHeader),
        cells: cellsInRow
      });
    });

    for (const grp of Object.values(activeVMergeByCol)) {
      if (grp.endRow > grp.startRow) vMergeGroups.push(grp);
    }

    const bodyRows = group.hasExternalTitle ? rowsTopology : rowsTopology.slice(1);
    const effectiveBorderConfig = resolveEffectiveTableInsideBorders(borderConfig, rowsTopology, {
      hasExternalTitle: group.hasExternalTitle,
      styleTblBorders
    });
    const hasMultiCol = bodyRows.some(r => r.cellsCount >= 3);
    const hasTwoCol = bodyRows.some(r => r.cellsCount === 2);
    const hasFullWidth = bodyRows.some(r => r.cellsCount === 1);

    let layoutType = 'KV_TWO_COL';
    let singleColClass = null;
    if (bodyRows.length > 0 && bodyRows.every(r => r.cellsCount === 1)) {
      singleColClass = classifySingleColTableStructure({
        bodyRows,
        effectiveBorders: effectiveBorderConfig
      });
      layoutType = singleColClass.layoutType;
    } else if (hasMultiCol) {
      layoutType = 'MULTI_COL_GRID';
    } else if (hasTwoCol && hasFullWidth) {
      layoutType = 'HYBRID';
    }

    const sectionStylePrototypes = {};
    for (const [role, samples] of Object.entries(secRoleSamples)) {
      sectionStylePrototypes[role] = electModeStylePrototype(samples, docDefaults);
    }

    // 针对多段落大纲行提取 outlineLevels[]
    const outlineLevels = [];
    if (layoutType === 'FULL_WIDTH_OUTLINE' || hasFullWidth) {
      const levelMap = new Map();
      for (const r of bodyRows) {
        if (r.cellsCount !== 1) continue;
        for (const pMeta of r.cells[0]?.styleProto?.paragraphs || []) {
          const key = `${pMeta.indentLeft}|${pMeta.bold}`;
          if (!levelMap.has(key)) {
            levelMap.set(key, {
              indentLeft: pMeta.indentLeft,
              indentHanging: pMeta.indentHanging,
              bold: pMeta.bold,
              font: pMeta.font,
              sz: pMeta.sz
            });
          }
        }
      }
      outlineLevels.push(...Array.from(levelMap.values()).sort((a, b) => a.indentLeft - b.indentLeft));
    }

    const kvCloneRow = bodyRows.find(r => r.cellsCount === 2);
    const dataCloneRow = bodyRows.find(r => r.cellsCount >= 3 && r.cells.every(c => c.role === 'DATA_ROW')) || bodyRows.find(r => r.cellsCount >= 3);
    const lockedRowIndices = rowsTopology
      .filter(r => r.cells.some(c => c.role === 'SECTION_HEADER' || c.role === 'TABLE_HEADER'))
      .map(r => r.rowIndex);

    sectionsTopology.push({
      sectionNumber: sNum,
      sectionKey: `section_${sNum}`,
      sectionTitle: titleText,
      hasExternalTitle: group.hasExternalTitle,
      externalHeadingStyle: group.externalHeadingStyle,
      found: true,
      tableIndex: primaryTblIdx,
      tablesCount: group.tables.length,
      layoutType,
      capabilities: {
        isFullWidthOutline: layoutType === 'FULL_WIDTH_OUTLINE',
        hasMultiColGrid: hasMultiCol,
        hasTwoColKv: hasTwoCol,
        hasFullWidthRows: hasFullWidth,
        ...(singleColClass?.hasExplicitInnerRowBorders ? { hasExplicitInnerRowBorders: true } : {})
      },
      rowsCount: trNodes.length,
      tableLayout,
      tableAlign,
      tableWidth,
      tableIndentDxa,
      tableStyleId: tblStyleId || null,
      columnWidths: tableGridWidths.length > 0 ? tableGridWidths : (bodyRows[0]?.cells.map(c => c.widthTwips).filter(Boolean) || []),
      borders: effectiveBorderConfig,
      cellMargins,
      vMergeGroups,
      mediaSlots,
      outlineLevels,
      rowTemplates: {
        kvCloneRowIndex: kvCloneRow ? kvCloneRow.rowIndex : null,
        dataCloneRowIndex: dataCloneRow ? dataCloneRow.rowIndex : null,
        headerRowCount: group.hasExternalTitle ? 0 : 1,
        lockedRowIndices,
        lineBreakMode: bodyRows[0]?.cells[0]?.styleProto?.lineBreakMode || 'single'
      },
      stylePrototypes: sectionStylePrototypes,
      slots,
      rows: rowsTopology
    });
  });

  if (sectionsTopology.length === 0) {
    diagnostics.push({ level: 'WARNING', code: 'NO_TABLE_SECTIONS', message: '未在文档正文发现任何表格章节' });
  }

  const stylePrototypes = {};
  for (const [role, samples] of Object.entries(globalRoleSamples)) {
    stylePrototypes[role] = electModeStylePrototype(samples, docDefaults);
  }
  const filteredIndents = Array.from(indentCounts.entries())
    .filter(([, cnt]) => cnt >= 2 || indentCounts.size <= 3)
    .map(([val]) => val);
  const electedSeqStyle = seqStyleSamples.length > 0 ? electModeStylePrototype(seqStyleSamples, docDefaults) : null;
  const seqSzNum = Number(electedSeqStyle?.sz || docDefaults?.sz || 0);
  // 少数服从多数 + 最小合适间隔原则：排除小于物理最小包络的窄间隔后，优先取众数，并列或相近时取最小合适值
  const electCompactMajority = (arr, sampleSeqText) => {
    if (!arr || arr.length === 0) return null;
    const minEnv = seqSzNum > 0
      ? (computeSafeSeqTabStopDxa({
          seqText: sampleSeqText,
          seqFontSize: seqSzNum,
          seqFontFamily: electedSeqStyle?.asciiFont || electedSeqStyle?.font || docDefaults?.asciiFont || docDefaults?.font || null,
          fontMetrics: recognitionOpts?.fontMetrics || null,
          sansFontPattern: recognitionOpts?.sansFontPattern || null
        }) || 0)
      : 0;
    const valid = arr.filter(v => v >= minEnv);
    const pool = valid.length > 0 ? valid : arr;
    const counts = new Map();
    for (const v of pool) counts.set(v, (counts.get(v) || 0) + 1);
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0];
  };
  const resolvedTier2 = electCompactMajority(seq2DigitSamples, '0.0');
  const resolvedTier3 = electCompactMajority(seq3DigitSamples, '00.0');
  const resolvedTier4 = electCompactMajority(seq4DigitSamples, '00.00');
  const seqStats = {
    seqStyle: electedSeqStyle,
    tier2: resolvedTier2,
    tier3: resolvedTier3,
    tier4: resolvedTier4,
    tierA: resolvedTier2,
    tierB: resolvedTier3
  };
  const typographyProfile = extractTypographyProfileFromPrototypes(stylePrototypes, filteredIndents, docDefaults, seqStats, recognitionOpts);

  // 选举全篇标准单行最小/最大行高与行高规则 (按正文字号动态比例区间过滤畸形碎片值与跨行大块)
  const valSzNum = Number(typographyProfile?.valueFontSize || docDefaults?.sz || typographyProfile?.headerFontSize || 0);
  const singleLineDxa = valSzNum > 0 ? Math.round((valSzNum / 2) * 20) : 0;
  const minSaneRowH = singleLineDxa > 0 ? Math.round(singleLineDxa * 0.75) : 1;
  const maxSingleLineRowH = singleLineDxa > 0 ? Math.round(singleLineDxa * 3.0) : Number.MAX_SAFE_INTEGER;
  const rowHeightCounts = new Map();
  const rowHeightRuleCounts = new Map();
  for (const sec of sectionsTopology) {
    for (const r of sec.rows || []) {
      if (Number(r.rowIndex || 0) === 0) continue;
      const rh = Number(r.cells?.[0]?.styleProto?.rowHeightDxa || 0);
      if (rh >= minSaneRowH && rh <= maxSingleLineRowH) {
        rowHeightCounts.set(rh, (rowHeightCounts.get(rh) || 0) + 1);
        const hRuleVal = r.cells?.[0]?.styleProto?.hRule;
        if (hRuleVal) {
          rowHeightRuleCounts.set(hRuleVal, (rowHeightRuleCounts.get(hRuleVal) || 0) + 1);
        }
      }
    }
  }
  const electedRowHeightDxa = rowHeightCounts.size > 0
    ? Array.from(rowHeightCounts.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
    : null;
  const electedRowHeightRule = rowHeightRuleCounts.size > 0
    ? Array.from(rowHeightRuleCounts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0][0]
    : null;

  // 选举全篇标准表格内边距 (众数选举 tblCellMar)
  const cellMarginCounts = new Map();
  for (const sec of sectionsTopology) {
    const cm = sec.cellMargins;
    if (cm && (cm.top !== undefined || cm.bottom !== undefined || cm.left !== undefined || cm.right !== undefined)) {
      const key = `${cm.top ?? 0}:${cm.bottom ?? 0}:${cm.left ?? 0}:${cm.right ?? 0}`;
      cellMarginCounts.set(key, { count: (cellMarginCounts.get(key)?.count || 0) + 1, cm });
    }
  }
  const electedCellMargins = cellMarginCounts.size > 0
    ? Array.from(cellMarginCounts.values()).sort((a, b) => b.count - a.count)[0].cm
    : null;

  // 选举全篇标准化表宽与 2 列网格宽度 (众数选举)
  const tblWidthCounts = new Map();
  const twoColGridCounts = new Map();
  const insideBorderCounts = new Map();
  for (const sec of sectionsTopology) {
    const rawTw = (typeof sec.tableWidth === 'object' && sec.tableWidth !== null)
      ? sec.tableWidth.w
      : sec.tableWidth;
    const tw = Number(rawTw || 0);
    if (Number.isFinite(tw) && tw > 0) tblWidthCounts.set(tw, (tblWidthCounts.get(tw) || 0) + 1);
    if (Array.isArray(sec.columnWidths) && sec.columnWidths.length === 2) {
      const k = `${sec.columnWidths[0]}:${sec.columnWidths[1]}`;
      twoColGridCounts.set(k, { count: (twoColGridCounts.get(k)?.count || 0) + 1, widths: sec.columnWidths });
    }
    const ih = sec.borders?.insideH?.val;
    const iv = sec.borders?.insideV?.val;
    if (ih || iv) {
      const bk = `${ih || 'none'}:${iv || 'none'}`;
      insideBorderCounts.set(bk, { count: (insideBorderCounts.get(bk)?.count || 0) + 1, insideH: ih || 'none', insideV: iv || 'none' });
    }
  }
  const electedTableWidthDxa = tblWidthCounts.size > 0
    ? Array.from(tblWidthCounts.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0])[0][0]
    : null;
  const electedTwoColGridDxa = twoColGridCounts.size > 0
    ? Array.from(twoColGridCounts.values()).sort((a, b) => b.count - a.count)[0].widths
    : null;
  const electedInsideBorders = insideBorderCounts.size > 0
    ? Array.from(insideBorderCounts.values()).sort((a, b) => b.count - a.count)[0]
    : null;

  const result = {
    schemaVersion: TOPOLOGY_SCHEMA_VERSION,
    templateKey,
    recognizedAt: new Date().toISOString(),
    isTopologyDynamic: true,
    docDefaults,
    pageFormat,
    geometryProfile: {
      borderResolution: BORDER_RESOLUTION_TAG,
      standardTableWidthDxa: electedTableWidthDxa,
      standardTwoColGridDxa: electedTwoColGridDxa,
      standardRowHeightDxa: electedRowHeightDxa,
      rowHeightRule: electedRowHeightRule || null,
      standardCellMargins: electedCellMargins,
      standardInsideBorders: electedInsideBorders ? { insideH: electedInsideBorders.insideH, insideV: electedInsideBorders.insideV } : null
    },
    typographyProfile,
    stylePrototypes,
    headerFooterTopology,
    footerTopology: headerFooterTopology,
    bodyFlow: {
      preambleBlocksCount: preambleBlocks.length,
      preambleBlocks,
      trailingBlocksCount: trailingBlocks.length,
      trailingBlocks,
      pageBreakBetweenTablesCount
    },
    sectionsCount: sectionsTopology.length,
    sections: sectionsTopology,
    diagnostics
  };
  result.completenessCheck = verifyTopologyCompleteness(result);
  return result;
}

/**
 * 构建面向结构化编辑器的 StandardTopology / TemplateProfile 契约
 */
export function buildTemplateProfile(blueprint) {
  if (!blueprint) return null;
  const profile = {
    schemaVersion: TOPOLOGY_SCHEMA_VERSION,
    templateKey: blueprint.templateKey,
    recognizedAt: blueprint.recognizedAt,
    sectionsCount: blueprint.sectionsCount,
    docDefaults: blueprint.docDefaults || null,
    pageFormat: blueprint.pageFormat,
    geometryProfile: blueprint.geometryProfile
      ? { borderResolution: BORDER_RESOLUTION_TAG, ...blueprint.geometryProfile }
      : null,
    typographyProfile: blueprint.typographyProfile || null,
    stylePrototypes: blueprint.stylePrototypes || {},
    headerFooterTopology: blueprint.headerFooterTopology || blueprint.footerTopology || null,
    footerTopology: blueprint.footerTopology || null,
    bodyFlow: blueprint.bodyFlow || null,
    diagnostics: blueprint.diagnostics || [],
    sections: (blueprint.sections || []).map(sec => ({
      sectionNumber: sec.sectionNumber,
      sectionKey: sec.sectionKey || `section_${sec.sectionNumber}`,
      sectionTitle: sec.sectionTitle,
      hasExternalTitle: Boolean(sec.hasExternalTitle),
      externalHeadingStyle: sec.externalHeadingStyle || null,
      layoutType: sec.layoutType,
      capabilities: sec.capabilities || {},
      rowsCount: sec.rowsCount,
      tableLayout: sec.tableLayout || null,
      tableAlign: sec.tableAlign || null,
      tableWidth: sec.tableWidth || null,
      tableIndentDxa: sec.tableIndentDxa || 0,
      tableStyleId: sec.tableStyleId || null,
      columnWidths: sec.columnWidths || [],
      borders: sec.borders || null,
      cellMargins: sec.cellMargins || null,
      vMergeGroups: sec.vMergeGroups || [],
      mediaSlots: sec.mediaSlots || [],
      outlineLevels: sec.outlineLevels || [],
      rowTemplates: sec.rowTemplates || null,
      stylePrototypes: sec.stylePrototypes || {}
    }))
  };
  profile.completenessCheck = verifyTopologyCompleteness(profile);
  return profile;
}

