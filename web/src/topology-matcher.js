// @ANTIGRAVITY_INVARIANT_LOCK_START: Topology Matcher Ops Compiler
import { resolveDocumentMultiColTabStopDxa, normalizeRoleKey } from './topology-classification-schema.js';
import { canonicalizeLocaleCode, resolveDisallowedScriptRegex } from './channel-symbol-primitives.js';
import { collectContext2Diagnostics, formatDiagnosticsSummary } from './error-diagnostics.js';
import { splitOutlineLinesIntoTopLevelBlocks } from './topology-pagination-primitives.js';
import { synthesizeMissingLocalSlot } from './local-slot-synthesizer.js';
import { foldUnmatchedChildItems } from './unmatched-child-folding.js';
import {
  getLocalizedProp,
  getLocalizedText,
  getItemTexts,
  hasAnyLocalizedText,
  normAnchor,
  extractSeq,
  isMultiColDataCandidate,
  getItemCells,
  hasAnyDataColumnValues,
  normalizeTemplateSections,
  applyOptionalContentMappingAndDbFill,
  resolveSectionGridStrategy,
  formatTopologyPlanMarkdown
} from './topology/topology-matching-helpers.js';

export {
  getLocalizedProp,
  isMultiColDataCandidate,
  getItemCells,
  hasAnyDataColumnValues,
  normalizeTemplateSections,
  applyOptionalContentMappingAndDbFill,
  resolveSectionGridStrategy,
  formatTopologyPlanMarkdown
};

export function compileTopologyOps(context2, templateSchema, options = {}) {
  if (!context2?.validation?.isValid) {
    const v = context2?.validation || {};
    const diagnostics = collectContext2Diagnostics(context2);
    const detailText = formatDiagnosticsSummary(diagnostics, { maxItems: 20 });
    const err = new Error(
      `[TOPOLOGY_COMPILE_BLOCKED] Context 2 未通过前置校验 (共 ${diagnostics.length} 项: untranslated=${v.untranslatedCount ?? '?'}, numericMismatch=${v.numericMismatchCount ?? '?'}, casMismatch=${v.casMismatchCount ?? 0}, fidelityIssues=${v.fidelityIssues?.length ?? 0})，严禁进入拓扑编译！\n${detailText}`
    );
    err.diagnostics = diagnostics;
    throw err;
  }
  if (!templateSchema?.sections || typeof templateSchema.sections !== 'object') {
    throw new Error('[TOPOLOGY_MISMATCH] 目标模板 Schema 缺失 sections 拓扑定义！');
  }

  const enableContentMapping = Boolean(options.enableContentMapping);
  const workingCtx2 = enableContentMapping ? applyOptionalContentMappingAndDbFill(context2, options) : context2;

  const tplSections = normalizeTemplateSections(templateSchema);
  if (tplSections.length === 0) {
    throw new Error('[TOPOLOGY_MISMATCH] 目标模板未包含任何有效的物理表格骨架，无法安全匹配！');
  }

  const langAliases = options?.userPolicy?.languageChannelAliases
    || options?.effectiveTopology?.languageChannelAliases
    || workingCtx2?.languageChannelAliases
    || options?.languageChannelAliases
    || null;
  const lang = String(options.language || templateSchema.language || context2?.language || '').trim();
  const normLang = canonicalizeLocaleCode(lang, langAliases);
  const tplLang = canonicalizeLocaleCode(templateSchema.language || '', langAliases);
  const langSuffixMap = {
    ...(workingCtx2?.languageFieldSuffixes || {}),
    ...(options?.languageFieldSuffixes || {}),
    ...(options?.userPolicy?.languageFieldSuffixes || {})
  };
  const multiColRoleSet = new Set(
    Array.isArray(options?.multiColDataRoles)
      ? options.multiColDataRoles
      : (Array.isArray(options?.userPolicy?.multiColDataRoles) ? options.userPolicy.multiColDataRoles : [])
  );
  const excludedRoleSet = new Set(
    Array.isArray(options?.excludedRenderRoles)
      ? options.excludedRenderRoles
      : (Array.isArray(options?.userPolicy?.excludedRenderRoles) ? options.userPolicy.excludedRenderRoles : [])
  );
  const disallowedScriptRe = resolveDisallowedScriptRegex(
    lang || normLang,
    options?.userPolicy?.scriptConstraints || options?.scriptConstraints || options?.effectiveTopology?.scriptConstraints || null
  );
  const effTypoProfile = options.effectiveTopology?.typographyProfile || templateSchema?.topology?.typographyProfile || {};
  const docSeqTabStopDxa = resolveDocumentMultiColTabStopDxa({
    sections: Object.values(workingCtx2?.sections || {}),
    tabStops: effTypoProfile.tabStops,
    seqFontSize: effTypoProfile.seqFontSize || effTypoProfile.labelFontSize || effTypoProfile.valueFontSize,
    seqFontFamily: effTypoProfile.seqAsciiFontFamily || effTypoProfile.seqFontFamily || effTypoProfile.asciiFontFamily || effTypoProfile.fontFamily || null,
    fontMetrics: effTypoProfile.fontMetrics || effTypoProfile.tabStops?.fontMetrics || options.effectiveTopology?.fontMetrics || options.l1Policy?.fontMetrics || null,
    fallbackIndentDxa: effTypoProfile.tabStops?.tierA || 0
  });
  const operations = [];
  const sectionPlans = [];
  const stats = { totalOps: 0, sectionsMatched: tplSections.length, inserts: 0, deletes: 0, merges: 0, writes: 0 };

  // 强制全模板前置值格清零，彻底消除底模历史脏数据残留 (INV-PRE-WRITE-CLEAR)
  operations.push({ op: 'clearTemplate' });

  if (options.presetKey) {
    operations.push({ op: 'applyPreset', presetKey: options.presetKey, modelCode: context2.modelCode || null });
  }

  const anchorSynonyms = Array.isArray(options?.anchorSynonyms)
    ? options.anchorSynonyms
    : (Array.isArray(options?.userPolicy?.anchorSynonyms) ? options.userPolicy.anchorSynonyms : []);
  const normA = (t) => normAnchor(t, anchorSynonyms);

  const PRESET_LOCKED_ANCHORS = new Set(
    (Array.isArray(options.presetProtectedAnchors) ? options.presetProtectedAnchors : [])
      .map((a) => String(a || '').replace(/[\s\t:：.．、()（）]/g, '').toLowerCase())
      .filter(Boolean)
  );
  const titleStrategy = options?.userPolicy?.titleStrategy || {};
  const preserveTplLabels = Boolean(titleStrategy.preserveTemplateMatchedLabels || titleStrategy.fieldLabelSource === 'template');
  const resolveCell0Label = (item, targetRow, seqPrefixLabel, isSemanticMatch = true) => {
    const rawTplLabel = String(targetRow?.cells?.[0]?.text || '').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    const cleanSeqLabel = String(seqPrefixLabel || '').replace(/[\r\n]+/g, ' ').replace(/\s{2,}/g, ' ').trim();
    const hasDisallowedTplScript = Boolean(
      disallowedScriptRe && disallowedScriptRe.test(rawTplLabel)
    );
    if (!preserveTplLabels || !isSemanticMatch || !rawTplLabel || hasDisallowedTplScript) {
      return { text: cleanSeqLabel, rawTplLabel, isTplPreserved: false };
    }
    let normalized = item?.seq
      ? (/^\d+(?:\.\d+)+/.test(rawTplLabel) ? rawTplLabel.replace(/^(\d+(?:\.\d+)+)[\s\t]*/, '$1\t') : `${item.seq}\t${rawTplLabel}`)
      : rawTplLabel.replace(/^\d+(?:\.\d+)+[\s\t]*/, '');
    if (options?.userPolicy?.punctuationPolicy?.normalizeColon === 'en' && normalized && !/[：:]$/.test(normalized) && (item?.seq || hasAnyLocalizedText(item, ['value']))) {
      normalized = `${normalized}:`;
    }
    return { text: normalized, rawTplLabel, isTplPreserved: true };
  };

  const morphedRowsBySec = new Map();
  const pushOp = (opObj) => {
    operations.push(opObj);
    if (opObj.op === 'insertRowAfter' || opObj.op === 'insertRow') stats.inserts++;
    else if (opObj.op === 'deleteRow') stats.deletes++;
    else if (opObj.op === 'mergeCells' || opObj.op === 'morphToFullWidth') {
      stats.merges++;
      if (opObj.op === 'morphToFullWidth' && Number.isFinite(opObj.sectionNumber) && Number.isFinite(opObj.rowIndex)) {
        if (!morphedRowsBySec.has(opObj.sectionNumber)) morphedRowsBySec.set(opObj.sectionNumber, new Set());
        morphedRowsBySec.get(opObj.sectionNumber).add(opObj.rowIndex);
      }
    }
    else if (opObj.op === 'writeCell' || opObj.op === 'writeFullWidth') stats.writes++;
  };

  for (const tplSec of tplSections) {
    const s = tplSec.sectionNumber;
    const c2Sec = workingCtx2.sections?.[s] || workingCtx2.sections?.[String(s)] || { items: [] };
    const tplRows = tplSec.rows || [];
    const secHeaderItem = (c2Sec.items || []).find(i => i.role === 'SECTION_HEADER');
    const rawBodyItems = (c2Sec.items || []).filter(i =>
      i.role !== 'SECTION_HEADER' && i.gridType !== 'migrated' && i.excludedFromRender !== true && !excludedRoleSet.has(i.role)
    );
    const c2Items = synthesizeMissingLocalSlot(rawBodyItems, tplSec, {
      policy: options?.userPolicy?.localSlotPolicy
        || options?.userGovernance?.policy?.localSlotPolicy
        || null,
      entityPreset: options?.entityPreset || null
    });

    let secInserts = 0;
    let secDeletes = 0;
    let secMerges = 0;
    let secWrites = 0;

    pushOp({ op: 'clearSectionValues', sectionNumber: s });
    const allowSectionHeaderSync = !preserveTplLabels || Boolean(titleStrategy.syncSectionHeader) || (tplLang && tplLang !== normLang);
    if (secHeaderItem && !tplSec.hasExternalTitle && tplRows[0]?.rowIndex === 0 && allowSectionHeaderSync) {
      const hdrText = (
        getLocalizedText(secHeaderItem, 'text', lang, langSuffixMap)
        || getLocalizedText(secHeaderItem, 'label', lang, langSuffixMap)
      ).replace(/\s+/g, ' ').trim();
      const tplHdrText = String(tplRows[0].cells?.[0]?.text || '').replace(/\s+/g, ' ').trim();
      const hasDisallowedHdrScript = Boolean(disallowedScriptRe && disallowedScriptRe.test(hdrText));
      if (hdrText && !hasDisallowedHdrScript && hdrText !== tplHdrText) {
        pushOp({ op: 'writeCell', sectionNumber: s, rowIndex: 0, cellIndex: 0, text: hdrText, bold: true });
        secWrites++;
      }
    }

    // 1. 通用分列 vs 通栏仲裁：支持带表内 row 0 标题行及 hasExternalTitle 表外段落标题的 1 行以上纯通栏大纲
    const sectionStrategy = resolveSectionGridStrategy({ tplSec, c2Items, multiColRoleSet, lang, langSuffixMap });
    const isFullWidthOutline = sectionStrategy === 'FULL_WIDTH_OUTLINE';
    const bodyStartIdx = tplSec.hasExternalTitle ? 0 : 1;
    const minOutlineTplRows = tplSec.hasExternalTitle ? 1 : 2;
    if (isFullWidthOutline) {
      const fwItem = c2Items.find(i => i.role === 'FULL_WIDTH_STRUCTURED');
      const content = fwItem
        ? getItemTexts(fwItem, lang, langSuffixMap).text
        : c2Items.map(i => getItemTexts(i, lang, langSuffixMap).text).filter(Boolean).join('\n');
      const allowDecompose = options?.userPolicy?.paginationPolicy?.decomposeFullWidthOutlineByTopLevelSeq !== false;
      const outlineBlocks = allowDecompose
        ? splitOutlineLinesIntoTopLevelBlocks(content, fwItem?.lines || [])
        : [{ content, lineMetas: fwItem?.lines || [], position: 'single' }];
      if (tplRows.length >= minOutlineTplRows) {
        const sectionHasSequencedParent = String(content || '')
          .split(/\r?\n/)
          .some((line) => /^\d+(?:\.\d+)+\s+/.test(String(line || '').trim()));
        const baseFwOptions = {
          isFullWidthOutline: true,
          sectionHasSequencedParent,
          effectiveTopology: options.effectiveTopology || templateSchema?.topology || null,
          l1Policy: options.userPolicy || null,
          docSeqTabStopDxa,
          sourceDocxPath: context2?.sourceFile || null
        };
        if (outlineBlocks.length >= 2) {
          const neededBodyRows = outlineBlocks.length;
          const existingBodyRows = tplRows.length - bodyStartIdx;
          for (let add = existingBodyRows; add < neededBodyRows; add++) {
            pushOp({ op: 'insertRowAfter', sectionNumber: s, rowIndex: bodyStartIdx + add - 1, cloneFromRowIndex: bodyStartIdx });
            secInserts++;
          }
          for (let bi = 0; bi < outlineBlocks.length; bi++) {
            const blk = outlineBlocks[bi];
            pushOp({
              op: 'morphToFullWidth',
              sectionNumber: s,
              rowIndex: bodyStartIdx + bi,
              content: blk.content,
              options: {
                ...baseFwOptions,
                lineMetas: blk.lineMetas,
                seamlessOutlinePosition: blk.position
              }
            });
            secMerges++;
            secWrites++;
          }
          for (let r = tplRows.length - 1; r >= bodyStartIdx + neededBodyRows; r--) {
            pushOp({ op: 'deleteRow', sectionNumber: s, rowIndex: r });
            secDeletes++;
          }
        } else {
          if (tplSec.hasExternalTitle) {
            pushOp({
              op: 'morphToFullWidth',
              sectionNumber: s,
              rowIndex: bodyStartIdx,
              content,
              options: { ...baseFwOptions, lineMetas: fwItem?.lines || [] }
            });
          } else {
            pushOp({ op: 'writeFullWidth', sectionNumber: s, content, options: { ...baseFwOptions, lineMetas: fwItem?.lines || [] } });
          }
          secMerges++;
          secWrites++;
          for (let r = tplRows.length - 1; r >= bodyStartIdx + 1; r--) {
            pushOp({ op: 'deleteRow', sectionNumber: s, rowIndex: r });
            secDeletes++;
          }
        }
      } else {
        throw new Error(`[TOPOLOGY_MISMATCH] 模板 Section ${s} 行数不足 ${minOutlineTplRows} 行，无法挂载通栏内容！`);
      }
      sectionPlans.push({ sectionNumber: s, tplRows: tplRows.length, c2Items: c2Items.length, inserts: secInserts, deletes: secDeletes, merges: secMerges, writes: secWrites, strategy: 'FULL_WIDTH_OUTLINE' });
      continue;
    }

    // 2. 分离多列数据网格 (MULTI_COL_TABLE) 与常规 KV/说明行
    const gridHeaders = c2Items.filter(i => i.role === 'TABLE_HEADER');
    // 排除仅有首列标题而无多列有效数据格的占位题头行
    const rawGridData = c2Items.filter(i =>
      isMultiColDataCandidate(i, multiColRoleSet, lang, langSuffixMap) && hasAnyDataColumnValues(i, lang, langSuffixMap)
    );
    // 通用并行多行数据格展开：若某多列数据行全部非空列按换行均拆出相同条目数 K >= 2，则展开为 K 个独立表格行，避免折行错位
    const gridData = rawGridData.flatMap((rowItem) => {
      const activeCells = getItemCells(rowItem, lang, langSuffixMap);
      if (!Array.isArray(activeCells) || activeCells.length < 2) return [rowItem];
      const splitCols = (arr) => (Array.isArray(arr) ? arr : []).map((c) => String(c ?? '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean));
      const activeSplits = splitCols(activeCells);
      const nonEmptyCounts = activeSplits.map((cArr) => cArr.length).filter((n) => n > 0);
      if (nonEmptyCounts.length < 2 || nonEmptyCounts[0] < 2 || !nonEmptyCounts.every((n) => n === nonEmptyCounts[0])) {
        return [rowItem];
      }
      const k = nonEmptyCounts[0];
      return Array.from({ length: k }, (_, idx) => {
        const cloned = { ...rowItem };
        for (const [kProp, vProp] of Object.entries(rowItem)) {
          if ((kProp === 'cells' || /^cells[A-Z]/.test(kProp)) && Array.isArray(vProp)) {
            const parts = splitCols(vProp);
            cloned[kProp] = parts.length > 0 ? parts.map((col) => col[idx] ?? col[0] ?? '') : vProp;
          }
        }
        if (rowItem.localized?.[lang]?.cells && Array.isArray(rowItem.localized[lang].cells)) {
          const locParts = splitCols(rowItem.localized[lang].cells);
          cloned.localized = {
            ...(rowItem.localized || {}),
            [lang]: { ...(rowItem.localized[lang] || {}), cells: locParts.map((col) => col[idx] ?? col[0] ?? '') }
          };
        }
        return cloned;
      });
    });
    const tplMultiRows = tplRows.filter(r => r.rowIndex >= bodyStartIdx && r.cellsCount >= 3);
    const firstGridHeader = gridHeaders[0];
    const hdrCells = firstGridHeader ? getItemCells(firstGridHeader, lang, langSuffixMap) : [];
    const hdrTokens = hdrCells.map(t => String(t || '').trim().toLowerCase()).filter(Boolean);
    const hasAtLeastTwoNonEmptyCells = (r) =>
      (r.cells || []).filter(c => String(c.text || '').trim()).length >= 2;
    const resolvedTplGridHdr = tplMultiRows.find(r => r.isHeader || r.tblHeader)
      || tplMultiRows.find(r => {
        if (!hasAtLeastTwoNonEmptyCells(r)) return false;
        const rowTxt = (r.cells || []).map(c => c.text).join(' ').toLowerCase();
        return hdrTokens.length > 0 && hdrTokens.some(tok => rowTxt.includes(tok));
      })
      || tplMultiRows.find(hasAtLeastTwoNonEmptyCells)
      || tplMultiRows.find(r => {
        const rowTxt = (r.cells || []).map(c => c.text).join(' ').toLowerCase();
        return hdrTokens.length > 0 && hdrTokens.some(tok => rowTxt.includes(tok));
      })
      || tplMultiRows[0]
      || null;
    const tplPreHdrs = tplMultiRows.filter(r => resolvedTplGridHdr && r.rowIndex < resolvedTplGridHdr.rowIndex);

    // 查找位于多列数据表格之前的子题头行 (纯结构位置判定：仅当模板存在前置多列行时匹配最近无值前置题头)
    const firstGridItemIdx = c2Items.findIndex(i => i.role === 'TABLE_HEADER' || rawGridData.includes(i));
    const preGridHeaderItem = (firstGridItemIdx >= 0 && tplPreHdrs.length > 0)
      ? c2Items.slice(0, firstGridItemIdx).reverse().find(i =>
          i.role === 'PRE_GRID_SUBHEADER' ||
          (isMultiColDataCandidate(i, multiColRoleSet, lang, langSuffixMap) && !rawGridData.includes(i)) ||
          i.role === 'SUB_LABEL' ||
          ((i.role === 'SEQ_LABEL' || i.role === 'SEQUENCED_LABEL') && !getLocalizedText(i, 'value', lang, langSuffixMap).trim())
        )
      : null;
    const regularItems = c2Items.filter(i =>
      i.role !== 'TABLE_HEADER' && !isMultiColDataCandidate(i, multiColRoleSet, lang, langSuffixMap) && i !== preGridHeaderItem
    );

    const vMergeChildRowSet = new Set();
    if (gridData.length === 0) {
      for (const r of tplRows) {
        if (r.rowIndex >= bodyStartIdx && Number(r.gridBefore || 0) > 0) {
          vMergeChildRowSet.add(r.rowIndex);
        }
      }
    }
    if (gridData.length === 0 && tplMultiRows.length > 0) {
      for (const mr of tplMultiRows) {
        if ((mr.cells || []).some((c) => c.vMerge === 'restart')) {
          for (const candidate of tplRows) {
            if (candidate.rowIndex <= mr.rowIndex) continue;
            const c0Txt = String(candidate.cells?.[0]?.text || '').trim();
            const isSubRowOfRestart = (candidate.cells || []).some((c) => c.vMerge === 'continue')
              || Number(candidate.gridBefore || 0) > 0
              || (candidate.cellsCount === 2 && !/^\d+\.\d+/.test(c0Txt));
            if (isSubRowOfRestart) {
              vMergeChildRowSet.add(candidate.rowIndex);
            } else {
              break;
            }
          }
        }
      }
    }
    const tplRegularRows = tplRows.filter(r => r.rowIndex >= bodyStartIdx && r.cellsCount < 3 && !vMergeChildRowSet.has(r.rowIndex));

    // 处理多列表格区域
    const deletedRowSet = new Set();
    const usedTplRows = new Set();
    let reservedPreHdrRow = null;
    if (tplMultiRows.length > 0 || gridData.length > 0) {
      const tplGridHdr = resolvedTplGridHdr;
      const tplGridData = tplMultiRows.filter(r => !tplGridHdr || r.rowIndex > tplGridHdr.rowIndex);
      if (tplGridHdr && hdrCells.length > 0 && gridData.length > 0) {
        const tplHdrHasDisallowed = disallowedScriptRe
          && (tplGridHdr.cells || []).some((c) => disallowedScriptRe.test(String(c?.text || '')));
        const tplHdrAllBlank = (tplGridHdr.cells || []).every((c) => !String(c?.text || '').trim());
        const shouldSyncGridHdr = !preserveTplLabels || tplHdrHasDisallowed || tplHdrAllBlank || (tplLang && tplLang !== normLang);
        if (shouldSyncGridHdr) {
          for (let ci = 0; ci < tplGridHdr.cellsCount; ci++) {
            const nextHdr = ci < hdrCells.length ? String(hdrCells[ci] || '').trim() : '';
            if (ci < hdrCells.length ? nextHdr : true) {
              pushOp({ op: 'writeCell', sectionNumber: s, rowIndex: tplGridHdr.rowIndex, cellIndex: ci, text: nextHdr, bold: true });
              secWrites++;
            }
          }
        }
      }

      for (const tplPreHdr of tplPreHdrs) {
        if (preGridHeaderItem && !reservedPreHdrRow) {
          usedTplRows.add(tplPreHdr.rowIndex);
          reservedPreHdrRow = tplPreHdr;
        } else {
          deletedRowSet.add(tplPreHdr.rowIndex);
        }
      }

      if (gridData.length === 0 && tplMultiRows.length > 0) {
        // 模板有多列表或带 vMerge 续行的伪多列组，但源文件无多列数据 -> 整组剪枝
        for (const r of tplMultiRows) deletedRowSet.add(r.rowIndex);
        for (const vmIdx of vMergeChildRowSet) deletedRowSet.add(vmIdx);
      } else if (gridData.length > 0) {
        if (tplMultiRows.length === 0) {
          throw new Error(`[TOPOLOGY_MISMATCH] 第 ${s} 节需要 ${getItemCells(gridData[0], lang, langSuffixMap).length || 3} 列数据网格，但模板缺少多列表格槽位！`);
        }
        const commonCount = Math.min(gridData.length, tplGridData.length);
        for (let i = 0; i < commonCount; i++) {
          const rowIdx = tplGridData[i].rowIndex;
          const cells = getItemCells(gridData[i], lang, langSuffixMap);
          (cells || []).forEach((txt, ci) => {
            if (ci < tplGridData[i].cellsCount) {
              pushOp({ op: 'writeCell', sectionNumber: s, rowIndex: rowIdx, cellIndex: ci, text: txt || '' });
              secWrites++;
            }
          });
        }
        // 多余的多列数据行加入剪枝集合
        for (let i = commonCount; i < tplGridData.length; i++) {
          deletedRowSet.add(tplGridData[i].rowIndex);
        }
        // 缺少槽位时克隆插入（优先克隆首条数据行以继承内框虚线样式）
        const anchorRow = tplGridData.length > 0 ? tplGridData[tplGridData.length - 1] : tplGridHdr;
        const cloneSourceIdx = tplGridData.length > 0 ? tplGridData[0].rowIndex : anchorRow.rowIndex;
        for (let i = commonCount; i < gridData.length; i++) {
          const insertAt = anchorRow.rowIndex + (i - commonCount);
          pushOp({ op: 'insertRowAfter', sectionNumber: s, rowIndex: insertAt, cloneFromRowIndex: cloneSourceIdx });
          secInserts++;
          const cells = getItemCells(gridData[i], lang, langSuffixMap);
          (cells || []).forEach((txt, ci) => {
            if (ci < anchorRow.cellsCount) {
              pushOp({ op: 'writeCell', sectionNumber: s, rowIndex: insertAt + 1, cellIndex: ci, text: txt || '' });
              secWrites++;
            }
          });
        }
      }
    }

    // 3. 匹配常规 KV / 通栏说明行
    if (gridData.length === 0) {
      for (const vmIdx of vMergeChildRowSet) deletedRowSet.add(vmIdx);
    }
    for (const r of deletedRowSet) {
      usedTplRows.add(r);
    }
    const unmatchedRegular = [];
    let lastMatchedRowIdx = bodyStartIdx - 1;

    // 若模板含多列表格锚点，将紧邻其前的子题头项标记为前置插入
    const tplGridHdrRow = resolvedTplGridHdr;
    const gridAnchorIdx = tplGridHdrRow ? tplGridHdrRow.rowIndex : -1;
    const hasGridAnchor = gridData.length > 0 && gridAnchorIdx > bodyStartIdx - 1;
    const forceBeforeMultiSet = new Set();
    if (hasGridAnchor) {
      regularItems.forEach((it) => {
        if (it.placement?.beforeMultiGrid) forceBeforeMultiSet.add(it);
      });
    }

    // 纯结构聚合：仅当整节不含交错 KV 行且模板仅提供 1 个单列合并说明槽位时，聚合为同格多段；混合 KV 章节严禁抽离重排
    let effectiveRegularItems = regularItems;
    const tplSingleColCount = tplRegularRows.filter(r => r.cellsCount === 1).length;
    const hasInterleavedKvItems = regularItems.some(i => i.role !== 'EXPLANATION');
    if (tplSingleColCount === 1 && !hasInterleavedKvItems) {
      const explanations = regularItems.filter(i => i.role === 'EXPLANATION');
      const methods = regularItems.filter(i => i.role !== 'EXPLANATION');
      if (explanations.length > 1) {
        const mergedText = explanations
          .map(e => getLocalizedText(e, 'value', lang, langSuffixMap) || getLocalizedText(e, 'text', lang, langSuffixMap))
          .filter(Boolean)
          .join('\n');
        const emptyPh = options?.userPolicy?.emptyPlaceholder ?? '';
        const mergedExplanation = {
          role: 'EXPLANATION',
          localized: { [lang]: { label: emptyPh, text: mergedText, value: mergedText } },
          text: mergedText,
          value: mergedText,
          placement: { gridType: '1_COL_MERGED' }
        };
        effectiveRegularItems = [mergedExplanation, ...methods];
      }
    }

    const foldResult = foldUnmatchedChildItems(effectiveRegularItems, {
      lang,
      tplRegularRows,
      userPolicy: options?.userPolicy || null,
      normAnchorFn: normA,
      extractSeqFn: extractSeq,
      getItemTextsFn: (it, l) => getItemTexts(it, l, langSuffixMap)
    });
    effectiveRegularItems = foldResult.items;

    // 匹配多列表格前的子题头行 (纯结构匹配，零硬编码节号/语言)
    if (preGridHeaderItem && reservedPreHdrRow) {
      const preItemCells = getItemCells(preGridHeaderItem, lang, langSuffixMap);
      const preHdrRaw = getItemTexts(preGridHeaderItem, lang, langSuffixMap).text
        || preItemCells?.[0]
        || getLocalizedText(preGridHeaderItem, 'label', lang, langSuffixMap)
        || '';
      const preHdrText = (preHdrRaw && preGridHeaderItem.seq && !/^\d+(?:\.\d+)+/.test(String(preHdrRaw).trim()))
        ? `${preGridHeaderItem.seq}\t${String(preHdrRaw).trim()}`
        : preHdrRaw;
      if (preHdrText) {
        pushOp({ op: 'writeCell', sectionNumber: s, rowIndex: reservedPreHdrRow.rowIndex, cellIndex: 0, text: preHdrText, bold: true });
        secWrites++;
      }
    }

    // 语义锚点优先两阶段匹配 (Pass A 语义锚点单调锁定 -> Pass B 有序落位与空槽复用，非语义复用强制覆写 cell0 杜绝张冠李戴)
    const reservedTplRows = new Set(usedTplRows);
    const passAMatch = new Map();
    const enforceMonotonicOrder = c2Sec?.preserveSourceOrder !== false;
    let lastPassARowIdx = bodyStartIdx - 1;
    for (const item of effectiveRegularItems) {
      if (item.role === 'FULL_WIDTH_STRUCTURED' || (forceBeforeMultiSet.has(item) && hasGridAnchor)) continue;
      const itemAnchor = normA(item.cleanKey || getLocalizedText(item, 'label', lang, langSuffixMap));
      const itemLocalizedLbl = getLocalizedText(item, 'label', lang, langSuffixMap);
      const itemAnchorLoc = normA(itemLocalizedLbl);
      const itemAnchorAlt = Object.entries(item || {})
        .filter(([k, v]) => /^label[A-Z]/.test(k) && typeof v === 'string' && v.trim())
        .map(([, v]) => normA(v))
        .filter(Boolean);
      const isMergedItem = item.placement?.gridType === '1_COL_MERGED' || item.role === 'EXPLANATION';
      const wantsTwoCol = !isMergedItem && item.placement?.gridType === '2_COL_KV';
      const inOrder = (r) => !enforceMonotonicOrder || r.rowIndex > lastPassARowIdx;
      let matched = null;
      for (const anchorCandidate of [itemAnchorLoc, itemAnchor, ...itemAnchorAlt]) {
        if (!anchorCandidate) continue;
        matched = tplRegularRows.find(r => !reservedTplRows.has(r.rowIndex) && inOrder(r) && (!wantsTwoCol || r.cellsCount === 2) && normA(r.cells?.[0]?.text) === anchorCandidate);
        if (matched) break;
      }
      if (matched) {
        passAMatch.set(item, matched);
        reservedTplRows.add(matched.rowIndex);
        lastPassARowIdx = matched.rowIndex;
      }
    }

    const nextPassARowIdx = new Array(effectiveRegularItems.length).fill(Infinity);
    let runningNext = Infinity;
    for (let i = effectiveRegularItems.length - 1; i >= 0; i--) {
      nextPassARowIdx[i] = runningNext;
      const m = passAMatch.get(effectiveRegularItems[i]);
      if (m) runningNext = m.rowIndex;
    }

    for (let i = 0; i < effectiveRegularItems.length; i++) {
      const item = effectiveRegularItems[i];
      if (item.role === 'FULL_WIDTH_STRUCTURED') {
        const targetRow = tplRegularRows.find(r => !usedTplRows.has(r.rowIndex) && !reservedTplRows.has(r.rowIndex));
        const content = getItemTexts(item, lang, langSuffixMap).text;
        if (targetRow) {
          usedTplRows.add(targetRow.rowIndex);
          lastMatchedRowIdx = targetRow.rowIndex;
          pushOp({
            op: 'morphToFullWidth',
            sectionNumber: s,
            rowIndex: targetRow.rowIndex,
            content,
            options: {
              isFullWidthOutline: true,
              isStructuredFullWidth: true,
              lineMetas: item.lines || [],
              effectiveTopology: options.effectiveTopology || templateSchema?.topology || null,
              l1Policy: options.userPolicy || null,
              docSeqTabStopDxa,
              sourceDocxPath: context2?.sourceFile || null
            }
          });
          secMerges++;
          secWrites++;
        } else {
          unmatchedRegular.push({ item, insertAfterRowIndex: lastMatchedRowIdx });
        }
        continue;
      }

      if (forceBeforeMultiSet.has(item) && hasGridAnchor) {
        unmatchedRegular.push({ item, insertAfterRowIndex: Math.max(bodyStartIdx, gridAnchorIdx) - 1 });
        continue;
      }

      const isMergedItem = item.placement?.gridType === '1_COL_MERGED' || item.role === 'EXPLANATION';
      let matched = passAMatch.get(item) || null;
      const isSemanticMatch = Boolean(matched);
      if (!matched && c2Sec?.preserveSourceOrder !== false) {
        const upperBound = nextPassARowIdx[i];
        matched = tplRegularRows.find(r =>
          !usedTplRows.has(r.rowIndex)
          && !reservedTplRows.has(r.rowIndex)
          && r.rowIndex > lastMatchedRowIdx
          && r.rowIndex < upperBound
          && (isMergedItem ? r.cellsCount === 1 : r.cellsCount === 2)
        ) || null;
      }

      if (matched) {
        usedTplRows.add(matched.rowIndex);
        lastMatchedRowIdx = matched.rowIndex;
        const itemAnchor = normA(item.cleanKey || getLocalizedText(item, 'label', lang, langSuffixMap));
        const itemAnchorLoc = normA(getLocalizedText(item, 'label', lang, langSuffixMap));
        const tplRowAnchor = normA(matched.cells?.[0]?.text);
        const isPresetProtected = Boolean(options.presetKey) && (
          PRESET_LOCKED_ANCHORS.has(itemAnchor) ||
          PRESET_LOCKED_ANCHORS.has(itemAnchorLoc) ||
          (isSemanticMatch && PRESET_LOCKED_ANCHORS.has(tplRowAnchor))
        );
        if (!isPresetProtected) {
          const { label, value, text } = getItemTexts(item, lang, langSuffixMap);
          const cleanLabelNoSeq = item.seq ? label.replace(/^\d+(?:\.\d+)+[\s\t]*/, '') : label;
          const seqPrefixLabel = item.seq ? `${item.seq}\t${cleanLabelNoSeq}` : label;
          const c0 = resolveCell0Label(item, matched, seqPrefixLabel, isSemanticMatch);
          if (isMergedItem || matched.cellsCount === 1) {
            const isSeqRole = item.role === 'SEQ_LABEL' || item.role === 'SEQUENCED_LABEL';
            const hasVal = Boolean(value && String(value).trim());
            const mergedContent = ((item.role === 'SUB_LABEL' || isSeqRole) && item.seq && !hasVal)
              ? c0.text
              : text;
            pushOp({
              op: 'morphToFullWidth',
              sectionNumber: s,
              rowIndex: matched.rowIndex,
              content: mergedContent,
              options: {
                bold: !(item.role === 'EXPLANATION' || item.role === 'REGULATION_ITEM') && Boolean((item.boldLabel && !hasVal) || isSeqRole),
                boldSubheaders: !(item.role === 'EXPLANATION' || item.role === 'REGULATION_ITEM') && Boolean(item.boldLabel && hasVal && !isSeqRole),
                indentDxa: item.indentDxa || 0,
                l1Policy: options.userPolicy || null
              }
            });
            secMerges++;
            secWrites++;
          } else {
            if (matched.cellsCount >= 2) {
              const kvRole = item.roleParamsKey || item.role || 'SUB_LABEL';
              const needsCell0Sync = Boolean(c0.text && c0.text !== c0.rawTplLabel);
              if (needsCell0Sync) {
                pushOp({
                  op: 'writeCell',
                  sectionNumber: s,
                  rowIndex: matched.rowIndex,
                  cellIndex: 0,
                  text: c0.text,
                  bold: item.boldLabel !== undefined ? Boolean(item.boldLabel) : true,
                  roleParamsKey: kvRole,
                  gridType: '2_col_kv',
                  isOutline: false
                });
                secWrites++;
              }
              pushOp({
                op: 'writeCell',
                sectionNumber: s,
                rowIndex: matched.rowIndex,
                cellIndex: 1,
                text: value,
                bold: item.boldValue !== undefined ? Boolean(item.boldValue) : false,
                roleParamsKey: 'VALUE_LINE',
                gridType: '2_col_kv',
                isOutline: false
              });
              secWrites++;
            }
          }
        }
      } else {
        unmatchedRegular.push({ item, insertAfterRowIndex: lastMatchedRowIdx });
      }
    }

    // 未匹配的模板常规行加入倒序删除集合，交由编辑器 pruneSafely 执行安全剪枝
    for (const r of tplRegularRows) {
      if (!usedTplRows.has(r.rowIndex)) {
        deletedRowSet.add(r.rowIndex);
      }
    }

    // 先在剪枝前从有效双列模板行克隆，按 insertAfterRowIndex 降序紧邻插入未匹配的新 Context 2 行（同锚点保持原有相对顺序）
    const secMorphedSet = morphedRowsBySec.get(s) || new Set();
    const twoColTplRow = tplRegularRows.find(r => r.cellsCount === 2 && !secMorphedSet.has(r.rowIndex) && extractSeq(r.cells?.[0]?.text))
      || tplRegularRows.find(r => r.cellsCount === 2 && !secMorphedSet.has(r.rowIndex))
      || tplRegularRows.find(r => r.cellsCount >= 2 && !secMorphedSet.has(r.rowIndex))
      || tplRegularRows[0];
    const canCloneTwoColRow = Boolean(twoColTplRow && twoColTplRow.cellsCount >= 2 && !secMorphedSet.has(twoColTplRow.rowIndex));
    const unmatchedGroups = new Map();
    for (const entry of unmatchedRegular) {
      const wrapped = entry && entry.item ? entry : { item: entry, insertAfterRowIndex: Math.max(0, tplRows.length - 1) };
      const anchorIdx = wrapped.insertAfterRowIndex;
      if (!unmatchedGroups.has(anchorIdx)) unmatchedGroups.set(anchorIdx, []);
      unmatchedGroups.get(anchorIdx).push(wrapped.item);
    }
    const sortedAnchorIdxs = Array.from(unmatchedGroups.keys()).sort((a, b) => b - a);
    const insertedAtAnchors = [];
    for (const anchorIdx of sortedAnchorIdxs) {
      const groupItems = unmatchedGroups.get(anchorIdx);
      let insertCursor = anchorIdx;
      for (const item of groupItems) {
        const cloneBase = canCloneTwoColRow
          ? (twoColTplRow.rowIndex + insertedAtAnchors.filter(a => a < twoColTplRow.rowIndex).length)
          : Math.max(bodyStartIdx, insertCursor);
        pushOp({ op: 'insertRowAfter', sectionNumber: s, rowIndex: insertCursor, cloneFromRowIndex: cloneBase });
        secInserts++;
        insertCursor++;
        insertedAtAnchors.push(anchorIdx);
        const { label, value, text } = getItemTexts(item, lang, langSuffixMap);
        if (!canCloneTwoColRow || item.placement?.gridType === '1_COL_MERGED' || item.role === 'FULL_WIDTH_STRUCTURED') {
          const rawSeqSource = label || text;
          const cleanSeqSource = item.seq ? String(rawSeqSource || '').replace(/^\d+(?:\.\d+)+[\s\t]*/, '') : rawSeqSource;
          const seqPrefixContent = item.seq ? `${item.seq}\t${cleanSeqSource}` : text;
          const isSeqRole = item.role === 'SEQ_LABEL' || item.role === 'SEQUENCED_LABEL';
          const hasVal = Boolean(value && String(value).trim());
          const mergedContent = ((item.role === 'SUB_LABEL' || isSeqRole) && item.seq)
            ? seqPrefixContent
            : text;
          pushOp({
            op: 'morphToFullWidth',
            sectionNumber: s,
            rowIndex: insertCursor,
            content: mergedContent,
            options: {
              bold: Boolean((item.boldLabel && !hasVal) || isSeqRole),
              boldSubheaders: Boolean(item.boldLabel && hasVal && !isSeqRole),
              indentDxa: item.indentDxa || 0,
              ...(item.role === 'FULL_WIDTH_STRUCTURED' ? { isFullWidthOutline: true } : {})
            }
          });
          secMerges++;
          secWrites++;
        } else {
          const seqNormLabel = String(label || '').replace(/^(\d+(?:\.\d+)+)\s*(.+)$/, '$1\t$2');
          const formattedLabel = item.seq && !/^\d+(?:\.\d+)+/.test(seqNormLabel) ? `${item.seq}\t${seqNormLabel}` : seqNormLabel;
          if (formattedLabel) {
            pushOp({ op: 'writeCell', sectionNumber: s, rowIndex: insertCursor, cellIndex: 0, text: formattedLabel, bold: true });
            secWrites++;
          }
          pushOp({ op: 'writeCell', sectionNumber: s, rowIndex: insertCursor, cellIndex: 1, text: value });
          secWrites++;
        }
      }
    }

    // 倒序交由编辑器执行安全剪枝 (根据前面锚点插入的偏移量同步修正 rowsToDelete，避免误删)
    const rowsToDelete = Array.from(deletedRowSet)
      .map(delIdx => delIdx + insertedAtAnchors.filter(a => a < delIdx).length)
      .sort((a, b) => b - a);
    if (rowsToDelete.length > 0) {
      pushOp({ op: 'pruneSafely', sectionNumber: s, rowIndices: rowsToDelete });
      secDeletes += rowsToDelete.length;
    }

    if (c2Items.some(i => i.placement?.useLaserTabs)) {
      pushOp({ op: 'formatLaserTabs', sectionNumber: s });
    }
    const isMultiColGridSection = gridData.length > 0 && tplMultiRows.some(r => r.cellsCount >= 3);
    if (isMultiColGridSection) {
      pushOp({ op: 'formatMultiColGrid', sectionNumber: s });
    }
    pushOp({ op: 'applyAdaptiveRuler', sectionNumber: s });
    if (!isMultiColGridSection) {
      pushOp({ op: 'enforceFlushLeftValues', sectionNumber: s });
    }

    sectionPlans.push({
      sectionNumber: s,
      tplRows: tplRows.length,
      c2Items: c2Items.length,
      inserts: secInserts,
      deletes: secDeletes,
      merges: secMerges,
      writes: secWrites,
      strategy: gridData.length > 0 ? 'MULTI_GRID+KV' : 'KV_ANCHOR+PRUNE'
    });
  }

  // 终态 Preset 独占覆写保障 + 拓扑驱动的编辑器全局几何硬锁
  if (options.presetKey) {
    operations.push({ op: 'applyPreset', presetKey: options.presetKey, modelCode: context2.modelCode || null });
  }
  operations.push({
    op: 'applyTopologyLock',
    typographyProfile: options.effectiveTopology?.typographyProfile || templateSchema.typographyProfile || null,
    paginationPolicy: options.userPolicy?.paginationPolicy || null
  });

  stats.totalOps = operations.length;
  return {
    modelCode: workingCtx2.modelCode,
    templateKey: templateSchema.templateKey,
    language: lang,
    mode: enableContentMapping ? 'TOPOLOGY_PLUS_MAPPING' : 'PURE_TOPOLOGY_SOURCE_INHERITED',
    generatedAt: new Date().toISOString(),
    stats,
    sectionPlans,
    operations
  };
}

// @ANTIGRAVITY_INVARIANT_LOCK_END
