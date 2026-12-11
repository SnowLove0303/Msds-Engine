import {
  UNIVERSAL_CONTENT_ROLES,
  governByContentRole,
  closeProseTerminalPunctuation,
  normalizeOutlineLines,
  createLabelMappingResolver,
  resolveLabelMappingOptions,
  normalizeCleanKey,
  discoverMatchingPolicies,
  UNIVERSAL_OPERATORS
} from '../context-universal-governor.js';
import { splitParallelMultilineCells } from '../source-language-primitives.js';
import { resolveChannelMapEntry } from '../channel-symbol-primitives.js';
import {
  translateChemicalTerm,
  sanitizeDegreeAndPunctuation,
  normalizeParentChildLabel
} from './l1-acl-translators.js';

function isMultiColDataRowValues(rawCells = [], joinedText = '', classifierSpec = null) {
  const joined = joinedText || rawCells.join(' ');
  const patterns = Array.isArray(classifierSpec?.dataRowPatterns) ? classifierSpec.dataRowPatterns : [];
  if (patterns.some((pat) => pat && new RegExp(pat, 'i').test(joined))) {
    return true;
  }
  return rawCells.slice(1).some((t) => /^\s*[<>≤≥~～]?\s*\d/.test(t));
}

/**
 * Resolve matching L1 paragraph-stream paradigm descriptor via table-driven config lookup
 * (zero named-policy-pointer branching).
 */
function resolveMatchedParagraphStreamParadigm(rawLines = [], l1Policy = null, activePackRoot = null) {
  const candidates = [
    ...(Array.isArray(l1Policy?.paragraphStreamParadigms) ? l1Policy.paragraphStreamParadigms : []),
    ...(Array.isArray(activePackRoot?.paragraphStreamParadigms) ? activePackRoot.paragraphStreamParadigms : []),
    l1Policy?.toxicologyParadigmRules,
    activePackRoot?.toxicologyParadigmRules
  ].filter((spec) => spec && typeof spec === 'object' && spec.endpointPattern);

  return candidates.find((spec) => {
    const endpointRe = new RegExp(spec.endpointPattern, 'i');
    return rawLines.some((l) => l && endpointRe.test(l));
  }) || null;
}

/**
 * Append structured nodes for single-column paragraph-stream sections driven by an L1 paradigm spec
 * (supports full-width multi-entity outlines and sequenced endpoint key-value pairs).
 */
function appendParagraphStreamParadigmItems({
  s,
  rawSec,
  rows,
  paradigmSpec,
  context1,
  effectiveTopology,
  userGov,
  options,
  activePackRoot,
  STANDARD_SECTION_TITLE_EN,
  resolveEn,
  parseSeqLabel,
  mapRowSeqInfo,
  items,
  editorOps
}) {
  const toxRules = paradigmSpec;
  const semanticOverrides = options?.semanticOverrides || {};
  const normalizeEndpointLabel = (rawEndpoint) => {
    const strippedKey = String(rawEndpoint || '').replace(/^\d+\.\d+[\s\t]*/, '').replace(/[：:]+$/, '').trim();
    const ov = semanticOverrides[strippedKey] || semanticOverrides[rawEndpoint] || null;
    return normalizeParentChildLabel(rawEndpoint, ov);
  };
  const S11_ENDPOINT_RE = toxRules?.endpointPattern ? new RegExp(toxRules.endpointPattern, 'i') : null;
  const S11_SUB_LINE_RE = toxRules?.subLinePattern ? new RegExp(toxRules.subLinePattern, 'i') : null;
  const S11_INTRO_RE = toxRules?.introPattern ? new RegExp(toxRules.introPattern, 'i') : null;
  const S11_DROP_HEADING_RE = toxRules?.dropHeadingPattern ? new RegExp(toxRules.dropHeadingPattern, 'i') : null;
  const S11_PARADIGM1_HINT_RE = toxRules?.paradigm1HintPattern ? new RegExp(toxRules.paradigm1HintPattern, 'i') : null;
  const S11_SUB_EXCLUDE_RE = toxRules?.substanceExcludePattern ? new RegExp(toxRules.substanceExcludePattern, 'i') : null;
  const S11_COMP_EXCLUDE_RE = toxRules?.componentHeaderExcludePattern ? new RegExp(toxRules.componentHeaderExcludePattern, 'i') : null;
  const stripIntroRes = (toxRules?.stripIntroPatterns || []).map((pat) => new RegExp(pat, 'i'));

  const parsedBlocks = [];
  let curBlock = null;
  const introLines = [];
  const allRawLines = [];
  for (const r of rows.slice(1)) {
    const txt = (r.cells || []).map(c => c.text || '').join('\n').trim();
    if (!txt) continue;
    txt.split(/\r?\n/).map(l => l.trim()).forEach(l => allRawLines.push(l));
  }
  const isSingleColSource = rows.slice(1).every(r => (r.cells || []).length === 1);
  if (S11_ENDPOINT_RE && isSingleColSource && allRawLines.some(l => l && S11_ENDPOINT_RE.test(l))) {
    for (const line of allRawLines) {
      if (!line) {
        if (curBlock && curBlock.bodyLines.length > 0 && curBlock.bodyLines[curBlock.bodyLines.length - 1] !== '') {
          curBlock.bodyLines.push('');
        }
        continue;
      }
      if (S11_INTRO_RE && S11_INTRO_RE.test(line)) {
        introLines.push(line);
        continue;
      }
      if (S11_DROP_HEADING_RE && S11_DROP_HEADING_RE.test(line)) {
        continue;
      }
      if (S11_ENDPOINT_RE.test(line)) {
        while (curBlock && curBlock.bodyLines.length > 0 && curBlock.bodyLines[curBlock.bodyLines.length - 1] === '') {
          curBlock.bodyLines.pop();
        }
        curBlock = { endpoint: line, bodyLines: [], substances: new Set() };
        parsedBlocks.push(curBlock);
      } else if (curBlock) {
        curBlock.bodyLines.push(line);
        if ((!S11_SUB_LINE_RE || !S11_SUB_LINE_RE.test(line)) && (!S11_SUB_EXCLUDE_RE || !S11_SUB_EXCLUDE_RE.test(line)) && !/[。.;；]$/.test(line)) {
          curBlock.substances.add(line);
        }
      } else {
        introLines.push(line);
      }
    }
    if (curBlock) {
      while (curBlock.bodyLines.length > 0 && curBlock.bodyLines[curBlock.bodyLines.length - 1] === '') {
        curBlock.bodyLines.pop();
      }
    }
  }
  const hasMultiSubstanceBlock = parsedBlocks.some(b => b.substances.size >= 2);
  const isParadigm1 = (parsedBlocks.length === 0 && (
    context1.toxicology?.paradigm === 'PARADIGM_1_FULL_WIDTH_MERGED' ||
    (S11_PARADIGM1_HINT_RE && rows.filter(r => r.rowIndex >= 1).some(r => (r.cells || []).length === 1 && S11_PARADIGM1_HINT_RE.test(r.cells[0]?.text || '')))
  )) || hasMultiSubstanceBlock;

  items.push({
    rowIndex: 0,
    role: 'SECTION_HEADER',
    bold: true,
    textCn: rawSec.title || '',
    textEn: resolveEn(rawSec.title, STANDARD_SECTION_TITLE_EN[s] || translateChemicalTerm(rawSec.title || ''), `S${s}:R0`),
    placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
  });
  if (parsedBlocks.length > 0 && !hasMultiSubstanceBlock) {
    if (introLines.length > 0) {
      const introCn = introLines.join('\n');
      items.push({
        rowIndex: 1,
        role: 'EXPLANATION',
        boldLabel: false,
        textCn: introCn,
        textEn: resolveEn(introCn, introLines.map(l => translateChemicalTerm(l)).join('\n'), `S${s}:INTRO`),
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
      });
    }
    parsedBlocks.forEach((blk, bIdx) => {
      const seqNum = `${s}.${bIdx + 1}`;
      const normLbl = normalizeEndpointLabel(blk.endpoint);
      const valCn = blk.bodyLines.join('\n');
      const valEn = blk.bodyLines.map(l => l ? resolveEn(l, translateChemicalTerm(l), `S${s}:B${bIdx}:${l.slice(0, 12)}`) : '').join('\n');
      const lblEnClean = translateChemicalTerm(normLbl.replace(/[：:]+$/, ''));
      const lblEn = normLbl.endsWith('：') ? `${seqNum} ${lblEnClean}:` : `${seqNum} ${lblEnClean}`;
      items.push({
        rowIndex: 2 + bIdx,
        role: 'SEQ_LABEL',
        seq: seqNum,
        labelCn: `${seqNum} ${normLbl}`,
        valueCn: valCn,
        labelEn: resolveEn(normLbl, lblEn, `S${s}:B${bIdx}:L`),
        valueEn: valEn,
        boldLabel: true,
        boldValue: false,
        indentDxa: Number(effectiveTopology?.typographyProfile?.docMultiColTabDxa || 0),
        placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
      });
    });
  } else if (isParadigm1) {
    if (toxRules?.noProductStudiesCn) {
      items.push({
        rowIndex: 1,
        role: 'EXPLANATION',
        bold: false,
        textCn: toxRules.noProductStudiesCn,
        textEn: resolveEn(toxRules.noProductStudiesCn, toxRules.noProductStudiesEn || '', `S${s}:R1`),
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
      });
    }

    const rawDetailLines = [];
    for (const r of rows.slice(1)) {
      const txt = (r.cells || []).map(c => c.text || '').join('\n').trim();
      if (!txt) continue;
      txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(rawLine => {
        let line = rawLine;
        for (const sRe of stripIntroRes) line = line.replace(sRe, '');
        line = line.trim();
        if (!line || (S11_INTRO_RE && S11_INTRO_RE.test(line))) return;
        rawDetailLines.push(line);
      });
    }
    const outlinePolicy = options?.outlinePolicy || userGov?.policy?.outlineAlignment || {};
    const normalizedDetailLines = normalizeOutlineLines(rawDetailLines, {
      ...outlinePolicy,
      foldSingleValueGroup: false
    });
    const detailLines = normalizedDetailLines.map((line, idx) => {
      const isComp = !S11_COMP_EXCLUDE_RE || !S11_COMP_EXCLUDE_RE.test(line);
      return {
        lineIndex: idx + 1,
        role: isComp ? 'COMPONENT_HEADER' : 'ENDPOINT_KV',
        boldLabel: true,
        boldValue: false,
        textCn: line,
        textEn: resolveEn(line, translateChemicalTerm(line), `S${s}:L${idx + 1}`)
      };
    });
    if (detailLines.length > 0) {
      if (toxRules?.ingredientDataIntroCn) {
        items.push({
          rowIndex: 2,
          role: 'EXPLANATION',
          bold: false,
          textCn: toxRules.ingredientDataIntroCn,
          textEn: resolveEn(toxRules.ingredientDataIntroCn, toxRules.ingredientDataIntroEn || '', `S${s}:R2`),
          placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
        });
      }
      items.push({
        rowIndex: 3,
        role: 'FULL_WIDTH_STRUCTURED',
        paradigm: 'PARADIGM_1_FULL_WIDTH_MERGED',
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' },
        lines: detailLines
      });
      editorOps.push({ op: 'renderFullWidthRow', sectionNumber: s, paradigm: 'PARADIGM_1_FULL_WIDTH_MERGED' });
    }
  } else {
    let seqIdx = 1;
    const emptyMarkerSet = new Set(
      (Array.isArray(activePackRoot.emptyValueMarkers) ? activePackRoot.emptyValueMarkers : [])
        .map((m) => String(m).toLowerCase().replace(/[。.!]+$/, ''))
    );
    const isEmptyPlaceholder = (str) => emptyMarkerSet.has(String(str || '').trim().toLowerCase().replace(/[。.!]+$/, ''));
    for (const r of rows.slice(1)) {
      const c0 = r.cells?.[0]?.text?.trim() || '';
      const c1 = r.cells?.[r.cells.length - 1]?.text?.trim() || '';
      if (!c0 && !c1) {
        continue;
      }
      if (S11_DROP_HEADING_RE && (S11_DROP_HEADING_RE.test(c0) || S11_DROP_HEADING_RE.test(c1))) {
        continue;
      }
      const seqInfo = mapRowSeqInfo ? mapRowSeqInfo(parseSeqLabel(c0)) : parseSeqLabel(c0);
      const isSingle = (r.cells || []).length === 1 || (!c0 && c1) || (Boolean(c0) && !c1 && !seqInfo.isSeq);
      if (isSingle) {
        const txt = c0 || c1;
        const prevItem = items[items.length - 1];
        if (
          prevItem &&
          (prevItem.role === 'SEQ_LABEL' || prevItem.role === 'SUB_LABEL') &&
          isEmptyPlaceholder(txt) &&
          isEmptyPlaceholder(prevItem.valueCn)
        ) {
          continue;
        }
        items.push({
          rowIndex: r.rowIndex,
          role: 'EXPLANATION',
          seq: null,
          labelCn: '',
          valueCn: txt,
          textCn: txt,
          textEn: resolveEn(txt, translateChemicalTerm(txt), `S${s}:R${r.rowIndex}`),
          boldLabel: false,
          boldValue: false,
          indentDxa: 0,
          placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
        });
      } else {
        const isEndpoint = seqInfo.isSeq || S11_ENDPOINT_RE.test(seqInfo.label);
        const seqNum = isEndpoint ? `${s}.${seqIdx++}` : null;
        const normLbl = isEndpoint ? normalizeEndpointLabel(seqInfo.label) : seqInfo.label;
        const lblEnBase = translateChemicalTerm(normLbl.replace(/[：:]+$/, ''));
        const lblEn = seqNum
          ? (normLbl.endsWith('：') ? `${seqNum} ${lblEnBase}:` : `${seqNum} ${lblEnBase}`)
          : lblEnBase;
        const dynSeqIndent = seqNum
          ? (effectiveTopology?.typographyProfile?.docMultiColTabDxa || seqInfo.indentDxa || null)
          : seqInfo.indentDxa;
        items.push({
          rowIndex: r.rowIndex,
          role: seqNum ? 'SEQ_LABEL' : 'SUB_LABEL',
          seq: seqNum,
          labelCn: seqNum ? `${seqNum} ${normLbl}` : normLbl,
          valueCn: c1,
          labelEn: resolveEn(normLbl, lblEn, `S${s}:R${r.rowIndex}:L`),
          valueEn: resolveEn(c1, translateChemicalTerm(c1), `S${s}:R${r.rowIndex}:V`),
          boldLabel: true,
          boldValue: false,
          indentDxa: dynSeqIndent,
          placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
        });
      }
    }
  }
}

export function buildStructuredSectionRows(ctx) {
  const {
    s,
    modelCode,
    rawSec,
    rows,
    allRawLinesForSection,
    context1,
    activeL1Policies,
    l1Policy,
    userGov,
    activePackRoot,
    effectiveTopology,
    isEnSource,
    sourceLanguage,
    STANDARD_SECTION_TITLE_EN,
    resolveEn,
    resolveCn,
    translateLineEn,
    parseSeqLabel,
    matchGovRule,
    govRules,
    unitFmtOpts,
    options,
    editorOps,
    emptyDecisions
  } = ctx;
  const items = [];
  const consumedRowIndices = new Set();
  const rowLabelMapOpts = resolveLabelMappingOptions({ l1Policy, userGov, activePackRoot, sourceLanguage });
  const rowLabelResolver = createLabelMappingResolver(userGov?.labelMappings || [], String(s), rowLabelMapOpts);
  const mapRowSeqInfo = (seqInfoObj) => {
    const res = rowLabelResolver.resolve(seqInfoObj.label);
    if (!res.matched || !res.label) return seqInfoObj;
    const parsedTarget = parseSeqLabel(res.label);
    if (parsedTarget.isSeq) {
      return {
        ...seqInfoObj,
        isSeq: true,
        seq: parsedTarget.seq,
        label: parsedTarget.label,
        cleanKey: parsedTarget.cleanKey,
        indentDxa: seqInfoObj.indentDxa ?? parsedTarget.indentDxa
      };
    }
    if (res.label === seqInfoObj.label) return seqInfoObj;
    return {
      ...seqInfoObj,
      label: res.label,
      cleanKey: normalizeCleanKey(res.label)
    };
  };
  const matchedStreamParadigm = resolveMatchedParagraphStreamParadigm(allRawLinesForSection, l1Policy, activePackRoot);
  const multiColClassifier = activePackRoot?.ooxmlDomainRules?.multiColRoleClassifier
    || activePackRoot?.multiColRoleClassifier
    || userGov?.policy?.multiColRoleClassifier
    || null;

  if (rows.slice(1).some((r) => (r.cells || []).length >= 3) && !matchedStreamParadigm && !discoverMatchingPolicies('row_transform', { cellCount: 1, hasMultiCol: false, sectionNumber: Number(s), text: allRawLinesForSection.join('\n') }, activeL1Policies).length && !rows.slice(1).some((r) => {
      const rCells = (r.cells || []).map((c) => (c.text || '').trim());
      if (rCells.length < 3) return false;
      const rJoined = rCells.join(' ');
      const looksLikeData = isMultiColDataRowValues(rCells, rJoined, multiColClassifier);
      if (looksLikeData) return false;
      return activePackRoot.sourceExtractionRules?.oelHeaderPattern
        && new RegExp(activePackRoot.sourceExtractionRules.oelHeaderPattern, 'i').test(rJoined);
    })) {
      // 多列组分记录表：通过 L1 row_filter 策略剥离迁移备注，其余按多列结构拆分
      const compHeaderExclRe = activePackRoot.sourceExtractionRules?.componentHeaderExcludePattern
        ? new RegExp(activePackRoot.sourceExtractionRules.componentHeaderExcludePattern, 'i')
        : null;
      for (const r of rows) {
        const full = (r.cells || []).map(c => c.text || '').join(' ').trim();
        if (r.rowIndex === 0) {
          items.push({
            rowIndex: 0,
            role: 'SECTION_HEADER',
            bold: true,
            textCn: full,
            textEn: resolveEn(full, STANDARD_SECTION_TITLE_EN[s] || translateLineEn(full), `S${s}:R0`),
            placement: { gridType: '1_COL_MERGED', colSpan: 3, targetCol: '0..2 (通栏合并)' }
          });
          continue;
        }
        const rowFilterPolicies = discoverMatchingPolicies('row_filter', { text: full, sectionNumber: Number(s), cellCount: (r.cells || []).length }, activeL1Policies);
        const migratedPol = rowFilterPolicies.find((p) => UNIVERSAL_OPERATORS[p.op]?.({ text: full }, p.params)?.action === 'MIGRATE');
        if (migratedPol) {
          const migRes = UNIVERSAL_OPERATORS[migratedPol.op]({ text: full }, migratedPol.params);
          items.push({ rowIndex: r.rowIndex, role: migRes.role, bold: false, textCn: full, note: migRes.note });
          continue;
        }
        if (!full) {
          continue;
        }
        const nonEmptyCells3 = (r.cells || []).map((c) => (c.text || '').trim()).filter(Boolean);
        if (nonEmptyCells3.length === 1 && (r.cells || []).length >= 3 && (!compHeaderExclRe || !compHeaderExclRe.test(full))) {
          const c0 = nonEmptyCells3[0];
          const seqInfo = mapRowSeqInfo(parseSeqLabel(c0));
          if (seqInfo.isSeq || /[：:]$/.test(seqInfo.label)) {
            const lblEnBase = translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''), activePackRoot);
            const defaultLblEn = seqInfo.seq ? `${seqInfo.seq} ${lblEnBase}:` : `${lblEnBase}:`;
            items.push({
              rowIndex: r.rowIndex,
              role: seqInfo.isSeq ? 'SEQ_LABEL' : 'SUB_LABEL',
              seq: seqInfo.seq,
              labelCn: seqInfo.label,
              valueCn: '',
              labelEn: resolveEn(seqInfo.label, defaultLblEn, `S3:R${r.rowIndex}:L`),
              valueEn: '',
              boldLabel: true,
              boldValue: false,
              indentDxa: seqInfo.indentDxa,
              placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
            });
            continue;
          }
        }
        if ((r.cells || []).length >= 3) {
          const rawCells3 = (r.cells || []).map((c) => (c.text || '').trim());
          const looksLikeMultiColData = isMultiColDataRowValues(rawCells3, full, multiColClassifier);
          const compHdrMatchRe = activePackRoot.sourceExtractionRules?.multiColTableHeaderPattern
            ? new RegExp(activePackRoot.sourceExtractionRules.multiColTableHeaderPattern, 'i')
            : null;
          if (!looksLikeMultiColData && compHdrMatchRe && compHdrMatchRe.test(full)) {
            const defaultEnHdrs = Array.isArray(activePackRoot.defaultComponentTableHeadersEn)
              ? activePackRoot.defaultComponentTableHeadersEn
              : rawCells3.map((c) => translateChemicalTerm(c, activePackRoot));
            items.push({
              rowIndex: r.rowIndex,
              role: 'TABLE_HEADER',
              bold: true,
              cellsCn: isEnSource ? rawCells3.map((c, ci) => resolveCn(c, '', `S${s}:R${r.rowIndex}:C${ci}`)) : rawCells3,
              cellsEn: isEnSource ? rawCells3 : defaultEnHdrs,
              placement: { gridType: '3_COL_TABLE', colSpan: 1, targetCols: rawCells3.map((_, ci) => ci) }
            });
            continue;
          }
          const expandedRows = splitParallelMultilineCells(rawCells3);
          const rowCount = expandedRows.length;
          for (let k = 0; k < rowCount; k++) {
            const atomicCells = expandedRows[k];
            const subRowIdx = rowCount === 1 ? r.rowIndex : `${r.rowIndex}.${k + 1}`;
            const targetCols = atomicCells.map((_, ci) => ci);
            items.push({
              rowIndex: subRowIdx,
              role: 'COMPONENT_ROW',
              bold: false,
              cellsCn: isEnSource
                ? atomicCells.map((cell, ci) => resolveCn(cell, '', `S${s}:R${subRowIdx}:C${ci}`))
                : atomicCells,
              cellsEn: isEnSource
                ? atomicCells
                : atomicCells.map((cell, ci) => resolveEn(cell, translateChemicalTerm(cell), `S${s}:R${subRowIdx}:C${ci}`)),
              placement: { gridType: '3_COL_TABLE', colSpan: 1, targetCols }
            });
          }
          continue;
        }
        const c0 = r.cells?.[0]?.text?.trim() || '';
        const c1 = r.cells?.[1]?.text?.trim() || '';
        const seqInfo = mapRowSeqInfo(parseSeqLabel(c0));
        const stdLbl = activePackRoot.standardLabelsEn?.[seqInfo.cleanKey] || translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''), activePackRoot);
        const lblEn = seqInfo.seq ? `${seqInfo.seq} ${stdLbl}:` : (/[：:]$/.test(seqInfo.label) ? `${stdLbl}:` : stdLbl);
        items.push({
          rowIndex: r.rowIndex,
          role: seqInfo.isSeq ? 'SEQ_LABEL' : 'SUB_LABEL',
          seq: seqInfo.seq,
          labelCn: seqInfo.label,
          valueCn: c1,
          labelEn: resolveEn(seqInfo.label, lblEn, `S3:R${r.rowIndex}:L`),
          valueEn: resolveEn(c1, c1 ? translateChemicalTerm(c1) : '', `S3:R${r.rowIndex}:V`),
          boldLabel: true,
          boldValue: false,
          indentDxa: seqInfo.indentDxa,
          placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
        });
      }
    } else if (matchedStreamParadigm && rows.slice(1).every(r => (r.cells || []).length === 1)) {
      appendParagraphStreamParadigmItems({
        s,
        rawSec,
        rows,
        paradigmSpec: matchedStreamParadigm,
        context1,
        effectiveTopology,
        userGov,
        options,
        activePackRoot,
        STANDARD_SECTION_TITLE_EN,
        resolveEn,
        parseSeqLabel,
        mapRowSeqInfo,
        items,
        editorOps
      });
    } else {
      // 其余标准章节 (S1, S4~S10, S12~S16): 精确纠正 Context 1 的误分类
      const activePack = activePackRoot;
      const STANDARD_LABEL_EN = activePack.standardLabelsEn || {};

      for (const r of rows) {
        let c0 = r.cells?.[0]?.text?.trim() || '';
        if (c0.includes('\t')) {
          const beforeTab = c0.split('\t')[0].trim();
          if (matchGovRule(beforeTab, govRules.parentHeaderPatterns) || matchGovRule(beforeTab, l1Policy?.subLabelPatterns)) {
            c0 = beforeTab;
          }
        }
        const c1 = r.cells?.[1]?.text?.trim() || '';
        if (r.rowIndex === 0) {
          const hdrCn = c0 || rawSec.title;
          items.push({
            rowIndex: 0,
            role: 'SECTION_HEADER',
            bold: true,
            textCn: hdrCn,
            textEn: resolveEn(hdrCn, STANDARD_SECTION_TITLE_EN[s] || translateLineEn(hdrCn), `S${s}:R0`),
            placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
          });
          continue;
        }
        if (!c0 && !c1 && (r.cells || []).every(c => !(c.text || '').trim())) continue;
        if (consumedRowIndices.has(r.rowIndex)) continue;
        const cellCount = (r.cells || []).length;
        if (cellCount >= 3) {
          const rawCells = (r.cells || []).map(c => (c.text || '').trim());
          const fullRow = rawCells.join(' | ');
          const looksLikeData = isMultiColDataRowValues(rawCells, fullRow, multiColClassifier);
          const oelHdrRe = activePackRoot.sourceExtractionRules?.oelHeaderPattern
            ? new RegExp(activePackRoot.sourceExtractionRules.oelHeaderPattern, 'i')
            : null;
          const isHdr = !looksLikeData && (oelHdrRe ? oelHdrRe.test(fullRow) : false);
          const expandedRows = isHdr ? [rawCells] : splitParallelMultilineCells(rawCells);
          expandedRows.forEach((rowCells, k) => {
            const subRowIdx = expandedRows.length === 1 ? r.rowIndex : `${r.rowIndex}.${k + 1}`;
            items.push({
              rowIndex: subRowIdx,
              role: isHdr ? 'TABLE_HEADER' : 'MULTI_COL_DATA',
              bold: isHdr,
              cellsCn: isEnSource ? rowCells.map((cell, ci) => resolveCn(cell, '', `S${s}:R${subRowIdx}:C${ci}`)) : rowCells,
              cellsEn: isEnSource ? rowCells : rowCells.map((cell, ci) => resolveEn(cell, translateLineEn(cell), `S${s}:R${subRowIdx}:C${ci}`)),
              placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols: rowCells.map((_, ci) => ci) }
            });
          });
          continue;
        }
        if (cellCount === 1) {
          const rowTransformPolicies = discoverMatchingPolicies(
            'row_transform',
            { cellCount, hasMultiCol: false, sectionNumber: Number(s), text: c0, rowIndex: r.rowIndex },
            activeL1Policies
          );
          let transformed = false;
          for (const pol of rowTransformPolicies) {
            const res = UNIVERSAL_OPERATORS[pol.op]?.(
              { cellCount, text: c0, rowIndex: r.rowIndex },
              pol.params,
              effectiveTopology,
              {
                translateFn: translateLineEn,
                sanitizeFn: (str, uo) => sanitizeDegreeAndPunctuation(str, uo || unitFmtOpts),
                resolveEnFn: resolveEn,
                resolveCnFn: resolveCn,
                translateChannelFn: (tgtLang, txt, hint, fallback) => {
                  const langAliases = userGov?.policy?.languageChannelAliases || activePackRoot?.ooxmlDomainRules?.languageChannelAliases || null;
                  const channelResolvers = {
                    zh: () => resolveCn(txt, (fallback && fallback !== txt) ? fallback : '', hint)
                  };
                  const matchedResolver = resolveChannelMapEntry(channelResolvers, tgtLang, langAliases, null);
                  if (matchedResolver) return matchedResolver();
                  return resolveEn(txt, (fallback && fallback !== txt) ? fallback : translateLineEn(txt), hint);
                },
                sourceLanguage,
                unitFmtOpts
              }
            );
            if (res?.action === 'REPLACED_WITH_ITEMS' && Array.isArray(res.items)) {
              items.push(...res.items);
              transformed = true;
              break;
            }
          }
          if (transformed) continue;
          const seqInfo = mapRowSeqInfo(parseSeqLabel(c0));
          // 通用单列伪 KV 拆解：当双列 KV 语境中出现单列 "短标签：\n正文" 时，拆解升格为标准 2_COL_KV
          const rawC0Lines = c0.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
          const hasTwoColKvSibling = rows.some(sr => (sr.cells || []).length >= 2 && (sr.cells?.[1]?.text || '').trim().length > 0);
          if (hasTwoColKvSibling && rawC0Lines.length >= 2 && /^[^：:\n]{1,24}[：:]$/.test(rawC0Lines[0]) && !/^(?:https?|ftp):$/i.test(rawC0Lines[0])) {
            const headInfo = mapRowSeqInfo(parseSeqLabel(rawC0Lines[0]));
            const valCn = sanitizeDegreeAndPunctuation(rawC0Lines.slice(1).join('\n'), unitFmtOpts);
            const lblEnBase = STANDARD_LABEL_EN[headInfo.cleanKey] || translateChemicalTerm(headInfo.label.replace(/[：:]/g, ''));
            const defaultLblEn = headInfo.seq ? `${headInfo.seq} ${lblEnBase}:` : `${lblEnBase}:`;
            items.push({
              rowIndex: r.rowIndex,
              role: headInfo.isSeq ? 'SEQ_LABEL' : 'SUB_LABEL',
              seq: headInfo.seq,
              labelCn: headInfo.label,
              cleanKey: headInfo.cleanKey,
              valueCn: valCn,
              labelEn: resolveEn(headInfo.label, defaultLblEn, `S${s}:R${r.rowIndex}:L`),
              valueEn: resolveEn(valCn, translateLineEn(valCn), `S${s}:R${r.rowIndex}:V`),
              boldLabel: true,
              boldValue: false,
              indentDxa: headInfo.indentDxa,
              placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
            });
            continue;
          }
          const isBoldLabel = r.cells?.[0]?.typography?.isBold === true
            || matchGovRule(seqInfo.label, govRules.boldLabelPatterns)
            || matchGovRule(seqInfo.label, l1Policy?.subLabelPatterns);
          if (isBoldLabel || seqInfo.isSeq) {
            const nextRow = rows.find(nr => nr.rowIndex === r.rowIndex + 1);
            const nextText = (nextRow?.cells || []).map(c => (c.text || '').trim()).filter(Boolean).join(' ');
            if (nextRow && (nextRow.cells || []).length === 1 && matchGovRule(nextText, govRules.emptyHeaderMergeValuePatterns)) {
              const valCn = sanitizeDegreeAndPunctuation(nextText, unitFmtOpts);
              const lblEnBase = STANDARD_LABEL_EN[seqInfo.cleanKey] || translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''));
              const defaultLblEn = seqInfo.seq ? `${seqInfo.seq} ${lblEnBase}:` : `${lblEnBase}:`;
              items.push({
                rowIndex: r.rowIndex,
                role: seqInfo.isSeq ? 'SEQ_LABEL' : 'SUB_LABEL',
                seq: seqInfo.seq,
                labelCn: seqInfo.label,
                cleanKey: seqInfo.cleanKey,
                valueCn: valCn,
                labelEn: resolveEn(seqInfo.label, defaultLblEn, `S${s}:R${r.rowIndex}:L`),
                valueEn: resolveEn(valCn, translateLineEn(valCn), `S${s}:R${r.rowIndex}:V`),
                boldLabel: true,
                boldValue: false,
                indentDxa: seqInfo.indentDxa,
                placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
              });
              consumedRowIndices.add(nextRow.rowIndex);
              continue;
            }
          }
          const isRegItem = matchGovRule(c0, govRules.regItemPatterns);
          const valCn = isBoldLabel || seqInfo.isSeq ? '' : sanitizeDegreeAndPunctuation(c0, unitFmtOpts);
          const resolvedEnText = resolveEn(c0, translateLineEn(c0), `S${s}:R${r.rowIndex}`);
          const lblEnBase = STANDARD_LABEL_EN[seqInfo.cleanKey] || translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''));
          const defaultLblEn = seqInfo.seq ? `${seqInfo.seq} ${lblEnBase}:` : `${lblEnBase}:`;
          items.push({
            rowIndex: r.rowIndex,
            role: seqInfo.isSeq ? 'SEQ_LABEL' : (isBoldLabel ? 'SUB_LABEL' : (isRegItem ? 'REGULATION_ITEM' : 'EXPLANATION')),
            seq: seqInfo.seq,
            labelCn: isBoldLabel || seqInfo.isSeq ? seqInfo.label : '—',
            cleanKey: seqInfo.cleanKey,
            labelEn: isBoldLabel || seqInfo.isSeq ? resolveEn(seqInfo.label, defaultLblEn, `S${s}:R${r.rowIndex}:L`) : '—',
            valueCn: valCn,
            valueEn: isBoldLabel || seqInfo.isSeq ? '' : resolvedEnText,
            textCn: c0,
            textEn: resolvedEnText,
            boldLabel: Boolean(isBoldLabel || seqInfo.isSeq),
            boldValue: false,
            indentDxa: seqInfo.isSeq ? seqInfo.indentDxa : 0,
            placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
          });
        } else if (!c0 && c1) {
          const valCn = sanitizeDegreeAndPunctuation(c1, unitFmtOpts);
          const prevItem = items[items.length - 1];
          const disableContMerge = Boolean(l1Policy?.sections?.[s]?.disableContinuationMerge || effectiveTopology?.sections?.[s]?.disableContinuationMerge);
          if (!disableContMerge && prevItem && prevItem.role === 'SEQ_LABEL' && prevItem.placement?.gridType === '2_COL_KV' && (prevItem.valueCn || '').trim()) {
            const valEnPart = resolveEn(valCn, translateLineEn(valCn), `S${s}:R${r.rowIndex}`);
            prevItem.valueCn = prevItem.valueCn ? `${prevItem.valueCn}\n${valCn}` : valCn;
            prevItem.valueEn = prevItem.valueEn ? `${prevItem.valueEn}\n${valEnPart}` : valEnPart;
            continue;
          }
          items.push({
            rowIndex: r.rowIndex,
            role: 'EXPLANATION',
            seq: null,
            labelCn: '—',
            valueCn: valCn,
            textCn: valCn,
            textEn: resolveEn(valCn, translateLineEn(valCn), `S${s}:R${r.rowIndex}`),
            boldLabel: false,
            boldValue: false,
            indentDxa: 0,
            placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
          });
        } else {
          // @FIX_TAG(2026-11-23/context-governor/FIX-SPACE-PACKED-KV): 通用多行打包 KV 拆分：兼容右值被压成单行空格分隔（如 "无数据 65℃"）及含无序号子标签（如 S14 附加信息：）的多行打包格
          const c0Lines = c0.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
          let c1Lines = c1.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
          const seqC0Count = c0Lines.filter(l => /^\d+\.\d+/.test(l)).length;
          if (c0Lines.length > 1 && seqC0Count === c0Lines.length && c1Lines.length === 1) {
            const spaceTokens = c1Lines[0].match(/\S+/g) || [];
            if (spaceTokens.length === c0Lines.length) c1Lines = spaceTokens;
          }
          let kvPairs = [{ rawLbl: c0, rawVal: c1 }];
          if (c0Lines.length > 1 && seqC0Count >= 2) {
            if (c0Lines.length === c1Lines.length) {
              kvPairs = c0Lines.map((l, idx) => ({ rawLbl: l, rawVal: c1Lines[idx] }));
            } else if (c1Lines.length > c0Lines.length) {
              // 若某无序号说明标签（如"附加信息："）对应多行右值，将其前后固定序号行首尾对齐后合并中间多行右值
              const extraIdx = c0Lines.findIndex(l => !/^\d+\.\d+/.test(l) && /[：:]$/.test(l));
              if (extraIdx > 0) {
                const tailCount = c0Lines.length - 1 - extraIdx;
                const headVals = c1Lines.slice(0, extraIdx);
                const midVal = c1Lines.slice(extraIdx, c1Lines.length - tailCount).join('\n');
                const tailVals = tailCount > 0 ? c1Lines.slice(c1Lines.length - tailCount) : [];
                const alignedVals = [...headVals, midVal, ...tailVals];
                if (alignedVals.length === c0Lines.length) {
                  kvPairs = c0Lines.map((l, idx) => ({ rawLbl: l, rawVal: alignedVals[idx] }));
                }
              }
            }
          }

          for (const pair of kvPairs) {
            const seqInfo = mapRowSeqInfo(parseSeqLabel(pair.rawLbl));
            const rawLookupVal = sanitizeDegreeAndPunctuation(pair.rawVal, unitFmtOpts);
            let cleanValCn = rawLookupVal;
            const proseSections = Array.isArray(l1Policy?.prosePeriodClosingSections)
              ? l1Policy.prosePeriodClosingSections
              : (Array.isArray(activePack.prosePeriodClosingSections) ? activePack.prosePeriodClosingSections : []);
            const proseByLocale = l1Policy?.prosePeriodClosingByLocale || activePack.prosePeriodClosingByLocale || null;
            const langAliases = userGov?.policy?.languageChannelAliases || activePackRoot?.ooxmlDomainRules?.languageChannelAliases || null;
            const noTermPatterns = l1Policy?.noTerminalPunctuationPatterns || activePackRoot?.noTerminalPunctuationPatterns || null;
            const proseTerminalEntry = resolveChannelMapEntry(proseByLocale, sourceLanguage, langAliases, null);
            const proseTerminal = (typeof proseTerminalEntry === 'string' ? proseTerminalEntry : proseTerminalEntry?.terminal)
              ?? l1Policy?.prosePeriodClosingTerminal
              ?? activePack.prosePeriodClosingTerminal
              ?? null;
            if (proseSections.includes(s) && proseTerminal && cleanValCn) {
              cleanValCn = closeProseTerminalPunctuation(cleanValCn, proseTerminal, activePack.emptyValueMarkers, {
                noTerminalPunctuationPatterns: noTermPatterns
              });
            }
            const roleEval = governByContentRole({
              role: seqInfo.isSeq ? UNIVERSAL_CONTENT_ROLES.KV_PAIR : UNIVERSAL_CONTENT_ROLES.SUB_LABEL_KV,
              label: seqInfo.label,
              value: cleanValCn,
              emptyMarkers: activePack.emptyValueMarkers || null,
              prosePeriodClosingByLocale: proseByLocale,
              noTerminalPunctuationPatterns: noTermPatterns,
              languageChannelAliases: langAliases
            });
            if (roleEval.isPrunableEmpty) {
              emptyDecisions.push({ section: s, rowIndex: r.rowIndex, label: seqInfo.label, value: cleanValCn });
            }
            const shouldAppendModel = Boolean(
              userGov.policy?.appendModelToProductName ?? activePack.defaultPolicyFlags?.appendModelToProductName
            );
            const kvEnrichPolicies = discoverMatchingPolicies(
              'kv_enrich',
              { cleanKey: seqInfo.cleanKey, value: cleanValCn, sectionNumber: Number(s), cellCount },
              activeL1Policies,
              { policyFlags: { appendModelToProductName: shouldAppendModel }, modelCode }
            );
            let appendedModel = false;
            for (const pol of kvEnrichPolicies) {
              const res = UNIVERSAL_OPERATORS[pol.op]?.(
                { cleanKey: seqInfo.cleanKey, value: cleanValCn },
                pol.params,
                effectiveTopology,
                { modelCode }
              );
              if (res?.action === 'UPDATED') {
                cleanValCn = res.value;
                appendedModel = true;
              }
            }
            const condMatch = cleanValCn.match(/^(.*?)\s*[（(]([^()（）]+)[）)]\s*$/);
            const lblEnBase = STANDARD_LABEL_EN[seqInfo.cleanKey] || translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''), activePack);
            const hasTempUnitSuffix = /\/[℃°]C?/i.test(seqInfo.label);
            const lblEnWithUnit = (hasTempUnitSuffix && !/[℃°]C?/i.test(lblEnBase))
              ? `${lblEnBase.replace(/[:：]$/, '')}/°C`
              : lblEnBase;
            const defaultLblEn = seqInfo.seq ? `${seqInfo.seq} ${lblEnWithUnit}:` : `${lblEnWithUnit}:`;
            let defaultValEn = translateLineEn(cleanValCn);
            if (appendedModel && modelCode && !defaultValEn.toUpperCase().includes(modelCode.toUpperCase())) {
              const baseCn = cleanValCn.replace(new RegExp(`\\s*${modelCode.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i'), '').trim();
              const baseEn = translateLineEn(baseCn);
              defaultValEn = `${baseEn} ${modelCode}`.trim();
            }
            items.push({
              rowIndex: r.rowIndex,
              role: seqInfo.isSeq ? 'SEQ_LABEL' : 'SUB_LABEL',
              seq: seqInfo.seq,
              labelCn: seqInfo.label,
              cleanKey: seqInfo.cleanKey,
              valueCn: cleanValCn,
              valuePure: condMatch ? condMatch[1].trim() : cleanValCn,
              conditionCn: condMatch ? condMatch[2].trim() : null,
              labelEn: resolveEn(seqInfo.label, defaultLblEn, `S${s}:R${r.rowIndex}:L`),
              valueEn: resolveEn(cleanValCn, defaultValEn, `S${s}:R${r.rowIndex}:V`),
              boldLabel: true,
              boldValue: false,
              indentDxa: seqInfo.indentDxa,
              placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
            });
          }
        }
      }
      const postSectionPolicies = discoverMatchingPolicies('post_section_items', { items, sectionNumber: Number(s) }, activeL1Policies);
      let hasPostSectionUpdate = false;
      for (const pol of postSectionPolicies) {
        const res = UNIVERSAL_OPERATORS[pol.op]?.(
          { items, sectionNumber: Number(s) },
          pol.params,
          effectiveTopology,
          { translateFn: translateLineEn, sourceLanguage, sectionNumber: Number(s) }
        );
        if (res?.action === 'UPDATED' && Array.isArray(res.items)) {
          items.length = 0;
          items.push(...res.items);
          hasPostSectionUpdate = true;
        }
      }
      if (items.some((it) => it.role === 'SEQ_LABEL') && ((effectiveTopology?.sections?.[s]?.hasSequencedKv ?? true) || hasPostSectionUpdate)) {
        editorOps.push({
          op: 'formatLaserTabs',
          sectionNumber: s,
          rulerDxa: effectiveTopology?.typographyProfile?.docMultiColTabDxa || null
        });
      }
    }

  return items;
}
