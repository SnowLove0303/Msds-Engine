import { computeSafeSeqTabStopDxa } from '../topology-classification-schema.js';
import { W_NS, isCellNodeExplicitlyBold, hasCellNodeShading } from './style-defaults-reader.js';

export function inferCellSemanticRole(cellNode, rowIndex, cellIndex, totalRows, totalCols, _sectionNumber, styleProto = null, hasExternalTitle = false, isInterleavedKv = false, recognitionOptions = null) {
  if (rowIndex === 0 && !hasExternalTitle && (totalCols === 1 || styleProto?.gridSpan > 1 || (styleProto?.shadingFill && styleProto.shadingFill !== 'auto'))) {
    return 'SECTION_HEADER';
  }

  const rowCells = cellNode.parentNode
    ? Array.from(cellNode.parentNode.childNodes || []).filter((n) => n.localName === 'tc')
    : [];

  if (totalCols === 1 || (styleProto?.gridSpan || 1) > 1) {
    const singleTxt = (cellNode.textContent || '').trim();
    if ((styleProto?.paragraphsCount || 1) === 1 && /^\d+(?:\.\d+)+(?:\s|$)/.test(singleTxt)) return 'SEQUENCED_LABEL';
    if ((styleProto?.paragraphsCount || 1) === 1 && /[：:]$/.test(singleTxt) && styleProto?.bold) return 'CHILD_LABEL';
    if (totalCols === 1 || rowCells.length === 1) return 'EXPLANATION';
  }

  if (totalCols === 2 || isInterleavedKv) {
    if (cellIndex % 2 === 0) {
      const text = (cellNode.textContent || '').trim();
      if (/^\d+(?:\.\d+)+/.test(text)) {
        return 'SEQUENCED_LABEL';
      }
      const hasIndent = Number(styleProto?.indentLeft || 0) > 0 || Number(styleProto?.indentHanging || 0) > 0;
      const hasSep = styleProto?.separator === 'tab' || /[：:]$/.test(text);
      if (hasIndent || hasSep) {
        return 'CHILD_LABEL';
      }
      return styleProto?.bold ? 'PARENT_LABEL' : 'CHILD_LABEL';
    }
    return 'VALUE';
  }

  if (totalCols >= 3) {
    const cText = (cellNode.textContent || '').trim();
    if (cellIndex === 0 && (/^\d+(?:\.\d+)+\s+\S/.test(cText) || (styleProto?.separator === 'tab' && /^\d+(?:\.\d+)+/.test(cText)))) {
      return 'SEQUENCED_LABEL';
    }
    if (styleProto?.tblHeader) return 'TABLE_HEADER';
    const rowTexts = rowCells.length > 0
      ? rowCells.map((tc) => (tc.textContent || '').trim())
      : [cText];
    const rowJoined = rowTexts.join(' ');
    const l1DataPatterns = Array.isArray(recognitionOptions?.dataRowPatterns) ? recognitionOptions.dataRowPatterns : [];
    let matchesL1Data = false;
    for (const pat of l1DataPatterns) {
      let re;
      try {
        re = pat instanceof RegExp ? pat : new RegExp(String(pat), 'i');
      } catch (reErr) {
        throw new Error(`[INVALID_RECOGNITION_PATTERN] 无效的 dataRowPatterns 正则 "${pat}": ${reErr?.message || reErr}`);
      }
      if (re.test(rowJoined)) {
        matchesL1Data = true;
        break;
      }
    }
    const hasNumericMeasurementCell = rowTexts.slice(1).some((t) =>
      /^\s*(?:[<>≤≥~～±]?\s*\d+(?:[.,\-–—]\d+)*\s*%?)\s*$/.test(t)
    );
    if (matchesL1Data || hasNumericMeasurementCell) return 'DATA_ROW';

    const rowProtos = Array.isArray(recognitionOptions?.rowProtos) && recognitionOptions.rowProtos.length === rowCells.length
      ? recognitionOptions.rowProtos
      : null;
    let allNonEmptyBold = Boolean(styleProto?.bold);
    let allCellsShaded = Boolean(styleProto?.shadingFill && styleProto.shadingFill !== 'auto');
    if (rowCells.length > 0) {
      const nonEmptyIndices = rowCells
        .map((tc, idx) => ((tc.textContent || '').trim().length > 0 ? idx : -1))
        .filter((idx) => idx >= 0);
      allNonEmptyBold = nonEmptyIndices.length > 0 && nonEmptyIndices.every((idx) =>
        rowProtos ? Boolean(rowProtos[idx]?.bold) : isCellNodeExplicitlyBold(rowCells[idx])
      );
      allCellsShaded = rowCells.every((tc, idx) =>
        rowProtos ? Boolean(rowProtos[idx]?.shadingFill && rowProtos[idx].shadingFill !== 'auto') : hasCellNodeShading(tc)
      );
    }
    if (allNonEmptyBold || allCellsShaded) {
      return 'TABLE_HEADER';
    }
    return 'DATA_ROW';
  }

  return 'VALUE';
}

export function extractTypographyProfileFromPrototypes(stylePrototypes, indentValues, docDefaults, seqStats = null, recognitionOptions = null) {
  const sortedIndents = Array.from(indentValues || []).filter(v => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  const roles = {};
  for (const [role, proto] of Object.entries(stylePrototypes || {})) {
    if (!proto) continue;
    roles[role] = {
      font: proto.font,
      asciiFont: proto.asciiFont,
      hAnsiFont: proto.hAnsiFont,
      csFont: proto.csFont,
      sz: proto.sz,
      szCs: proto.szCs,
      bold: proto.bold,
      italic: proto.italic,
      color: proto.color,
      align: proto.align,
      indentDxa: proto.indentLeft,
      hangingDxa: proto.indentHanging,
      tabs: proto.tabs || [],
      lineSpacing: proto.lineSpacing,
      lineRule: proto.lineRule,
      separator: proto.separator
    };
  }

  const refProto = stylePrototypes?.VALUE || stylePrototypes?.CHILD_LABEL || stylePrototypes?.DATA_ROW || stylePrototypes?.EXPLANATION || null;
  const hdrProto = stylePrototypes?.SECTION_HEADER || stylePrototypes?.TABLE_HEADER || refProto;
  const baseFontSz = Number(stylePrototypes?.CHILD_LABEL?.sz || refProto?.sz || docDefaults?.sz || 0);
  const twoCharStepDxa = baseFontSz > 0 ? Math.round(baseFontSz * 10 * 2) : null;
  const fallbackTier1 = twoCharStepDxa;
  const fallbackStep = twoCharStepDxa;
  const hasTemplateTiers = sortedIndents.filter(v => v >= 240).length >= 2;
  const baseTiers = hasTemplateTiers
    ? [0, ...sortedIndents.filter(v => v >= 240)]
    : (fallbackTier1 ? [0, fallbackTier1] : [0]);
  const effectiveTiers = [...baseTiers];
  if (fallbackStep && fallbackStep > 0) {
    while (effectiveTiers.length < 5) {
      const last = effectiveTiers[effectiveTiers.length - 1] || 0;
      effectiveTiers.push(last + fallbackStep);
    }
  }
  const validTabIndents = sortedIndents.filter(v => v >= 240);
  const seqFontSzNum = Number(seqStats?.seqStyle?.sz || stylePrototypes?.SEQUENCED_LABEL?.sz || baseFontSz || 0);
  const seqFontFamily = seqStats?.seqStyle?.asciiFont || seqStats?.seqStyle?.font || stylePrototypes?.SEQUENCED_LABEL?.asciiFont || stylePrototypes?.SEQUENCED_LABEL?.font || docDefaults?.asciiFont || docDefaults?.font || null;
  const fontMetrics = recognitionOptions?.fontMetrics || null;
  const sansFontPattern = recognitionOptions?.sansFontPattern || fontMetrics?.sansFontPattern || null;
  const fourCharEnvelopeDxa = seqFontSzNum > 0
    ? computeSafeSeqTabStopDxa({ seqText: '00.0', seqFontSize: seqFontSzNum, seqFontFamily, fontMetrics, sansFontPattern })
    : null;
  const fiveCharEnvelopeDxa = seqFontSzNum > 0
    ? computeSafeSeqTabStopDxa({ seqText: '00.00', seqFontSize: seqFontSzNum, seqFontFamily, fontMetrics, sansFontPattern })
    : null;
  const resolvedTier2 = seqStats?.tier2 || seqStats?.tierA || validTabIndents[0] || fallbackTier1 || null;
  const resolvedTier3 = seqStats?.tier3
    || (resolvedTier2 ? validTabIndents.find(v => v > resolvedTier2) : null)
    || (resolvedTier2 && fourCharEnvelopeDxa ? Math.max(resolvedTier2, fourCharEnvelopeDxa) : resolvedTier2);
  const resolvedTier4 = seqStats?.tier4
    || (resolvedTier2 ? validTabIndents.find(v => v > resolvedTier2) : null)
    || (resolvedTier3 && fiveCharEnvelopeDxa ? Math.max(resolvedTier3, fiveCharEnvelopeDxa) : resolvedTier3);
  const resolvedTierA = resolvedTier2;
  const resolvedTierB = resolvedTier3;

  return {
    fontFamily: refProto?.font || docDefaults?.font || null,
    asciiFontFamily: refProto?.asciiFont || docDefaults?.asciiFont || null,
    valueFontSize: refProto?.sz || docDefaults?.sz || null,
    labelFontSize: stylePrototypes?.CHILD_LABEL?.sz || refProto?.sz || docDefaults?.sz || null,
    headerFontFamily: hdrProto?.font || docDefaults?.font || null,
    headerAsciiFontFamily: hdrProto?.asciiFont || hdrProto?.font || docDefaults?.asciiFont || docDefaults?.font || null,
    headerFontSize: hdrProto?.sz || docDefaults?.sz || null,
    seqFontFamily: seqStats?.seqStyle?.font || stylePrototypes?.SEQUENCED_LABEL?.font || stylePrototypes?.CHILD_LABEL?.font || docDefaults?.font || null,
    seqAsciiFontFamily: seqStats?.seqStyle?.asciiFont || stylePrototypes?.SEQUENCED_LABEL?.asciiFont || docDefaults?.asciiFont || null,
    seqFontSize: seqStats?.seqStyle?.sz || stylePrototypes?.SEQUENCED_LABEL?.sz || docDefaults?.sz || null,
    seqBold: seqStats?.seqStyle?.bold ?? true,
    tiers: sortedIndents,
    tabStops: {
      tierA: resolvedTierA,
      tierB: resolvedTierB,
      tier2: resolvedTier2,
      tier3: resolvedTier3,
      tier4: resolvedTier4
    },
    outlineAlignmentPolicy: {
      source: hasTemplateTiers ? 'template' : 'topology_fallback',
      seqSeparator: '\t',
      subLabelAlignWithParentTextStart: Boolean(resolvedTierA || fallbackTier1),
      indentStepDxa: fallbackStep,
      indentTiersDxa: effectiveTiers,
      roleMappings: {
        SECTION_HEADER: { indentTierIndex: 0, boldLabel: true, ...(roles.SECTION_HEADER?.align ? { align: roles.SECTION_HEADER.align } : {}) },
        TABLE_HEADER: { indentTierIndex: 0, boldLabel: true, ...(roles.TABLE_HEADER?.align ? { align: roles.TABLE_HEADER.align } : {}) },
        SEQUENCED_LABEL: { indentTierIndex: 0, boldLabel: true, seqSeparator: '\t', ...(roles.SEQUENCED_LABEL?.align ? { align: roles.SEQUENCED_LABEL.align } : {}) },
        PARENT_LABEL: { indentTierIndex: 0, boldLabel: true, ...(roles.PARENT_LABEL?.align ? { align: roles.PARENT_LABEL.align } : {}) },
        SUB_LABEL: { indentTierIndex: 1, boldLabel: true, boldValue: false, ...(roles.SUB_LABEL?.align ? { align: roles.SUB_LABEL.align } : {}) },
        VALUE: { indentTierIndex: 0, boldLabel: false, boldValue: false, ...(roles.VALUE?.align ? { align: roles.VALUE.align } : {}) },
        VALUE_LINE: { indentTierIndex: 2, boldLabel: false, boldValue: false, ...(roles.VALUE_LINE?.align ? { align: roles.VALUE_LINE.align } : {}) },
        DATA_ROW: { indentTierIndex: 0, boldLabel: false, boldValue: false, ...(roles.DATA_ROW?.align ? { align: roles.DATA_ROW.align } : {}) },
        EXPLANATION: { indentTierIndex: 0, boldLabel: false, boldValue: false, ...(roles.EXPLANATION?.align ? { align: roles.EXPLANATION.align } : {}) }
      }
    },
    roles
  };
}

