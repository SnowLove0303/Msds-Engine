// @ANTIGRAVITY_INVARIANT_LOCK_START: Topology Matcher Ops Compiler
import { resolveDocumentMultiColTabStopDxa } from './topology-classification-schema.js';
import { collectContext2Diagnostics, formatDiagnosticsSummary } from './error-diagnostics.js';
import { splitOutlineLinesIntoTopLevelBlocks } from './topology-pagination-primitives.js';
import { synthesizeMissingLocalSlot } from './local-slot-synthesizer.js';
/**
 * MSDS-Studio 拓扑匹配编译器 (topology-matcher.js)
 *
 * 核心定位：
 * 1. 纯结构对齐与编辑器原语编译器（Topology Matcher & Ops Compiler）；
 * 2. 将已通过校验的 Context 2 标准化结构与目标模板拓扑 Schema 精准匹配；
 * 3. 严禁修改或捏造任何化学事实与翻译文本；遇未知/不兼容模板直接报错阻断。
 */

function normAnchor(text, synonymRules = []) {
  let normalized = String(text || '')
    .replace(/^\s*\d+(?:\.\d+)*\.?\s*/, '')
    .replace(/[：:\s\-_–—()（）/]/g, '')
    .toLowerCase();
  if (Array.isArray(synonymRules) && synonymRules.length > 0) {
    for (const rule of synonymRules) {
      if (!rule?.pattern || rule.replacement === undefined) continue;
      normalized = normalized.replace(new RegExp(rule.pattern, rule.flags || 'g'), rule.replacement);
    }
  }
  return normalized;
}

function extractSeq(text) {
  const m = String(text || '').trim().match(/^(\d+\.\d+)/);
  return m ? m[1] : null;
}

function getItemTexts(item, lang) {
  const isEn = lang === 'en';
  if (item.role === 'FULL_WIDTH_STRUCTURED') {
    const joined = (item.lines || [])
      .map(l => (isEn ? l.textEn : (l.textCn || `${l.labelCn || ''}${l.valueCn ? ` ${l.valueCn}` : ''}`)))
      .filter(Boolean)
      .join('\n');
    return { text: joined, label: '', value: joined };
  }
  if (item.role === 'EXPLANATION' || item.role === 'REGULATION_ITEM') {
    const t = isEn ? (item.textEn || item.valueEn || '') : (item.valueCn || item.textCn || '');
    return { text: t, label: '', value: t };
  }
  const label = isEn ? (item.labelEn || '') : (item.labelCn || '');
  const value = isEn ? (item.valueEn || '') : (item.valueCn || '');
  return { text: `${label} ${value}`.trim(), label, value };
}

/**
 * 归一化模板 Schema 的 sections 为有序数组（兼容对象映射与数组两种形态，不写死 1..16）
 */
export function normalizeTemplateSections(templateSchema) {
  const raw = templateSchema?.sections;
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.filter(sec => sec && sec.found !== false && Array.isArray(sec.rows) && sec.rows.length > 0);
  }
  if (typeof raw === 'object') {
    return Object.keys(raw)
      .map(k => ({ sectionNumber: Number(k), ...(raw[k] || {}) }))
      .filter(sec => Number.isFinite(sec.sectionNumber) && Array.isArray(sec.rows) && sec.rows.length > 0)
      .sort((a, b) => a.sectionNumber - b.sectionNumber);
  }
  return [];
}

/**
 * 可选内容映射与基准数据库补齐统一入口 (默认关闭，仅在用户显式开启 enableContentMapping 时调用)
 */
export function applyOptionalContentMappingAndDbFill(context2, options = {}) {
  const cloned = JSON.parse(JSON.stringify(context2));
  const mapRules = options.contentMappingRules || {};
  const dbFill = options.dbBenchmarkFill || {};
  for (const secKey of Object.keys(cloned.sections || {})) {
    const sec = cloned.sections[secKey];
    if (!sec?.items) continue;
    for (const item of sec.items) {
      if (item.valueCn && mapRules[item.valueCn]) item.valueCn = mapRules[item.valueCn];
      if (item.valueEn && mapRules[item.valueEn]) item.valueEn = mapRules[item.valueEn];
      if (item.textCn && mapRules[item.textCn]) item.textCn = mapRules[item.textCn];
      if (item.textEn && mapRules[item.textEn]) item.textEn = mapRules[item.textEn];
    }
    const sNum = Number(secKey);
    const fillEntries = dbFill[secKey] || dbFill[sNum];
    if (Array.isArray(fillEntries)) {
      sec.items.push(...fillEntries);
    }
  }
  return cloned;
}

/**
 * 通用章节分列 vs 通栏结构仲裁器 (100% 章节无关、零业务词)
 * 依据 Context 2 内容结构特征与模板能力，决定任意章节走 MULTI_COL_GRID / FULL_WIDTH_OUTLINE / HYBRID / KV_TWO_COL / FULL_WIDTH_EXPLANATION。
 */
export function resolveSectionGridStrategy({ tplSec = {}, c2Items = [] } = {}) {
  const items = Array.isArray(c2Items) ? c2Items : [];
  const hasMultiColData = items.some(i =>
    (i.role === 'COMPONENT_ROW' || i.role === 'OEL_ROW' || i.role === 'MULTI_COL_DATA' || i.role === 'DATA_ROW')
    && Boolean(i.cellsCn?.[1] || i.cellsCn?.[2] || i.cellsEn?.[1] || i.cellsEn?.[2])
  );
  if (hasMultiColData && tplSec.capabilities?.hasMultiColGrid) {
    return 'MULTI_COL_GRID';
  }

  const hasFwStructured = items.some(i => i.role === 'FULL_WIDTH_STRUCTURED');
  const hasStandaloneKv = items.some(i =>
    (i.role === 'SEQ_LABEL' || i.role === 'SEQUENCED_LABEL' || i.role === 'SUB_LABEL')
    && Boolean(i.valueCn || i.valueEn || i.labelCn || i.labelEn)
    && i.placement?.gridType !== '1_COL_MERGED'
  );
  const hasExplanation = items.some(i => i.role === 'EXPLANATION' || i.role === 'REGULATION_ITEM');

  if (hasFwStructured) {
    if (!hasStandaloneKv && !hasExplanation) {
      return 'FULL_WIDTH_OUTLINE';
    }
    return 'HYBRID';
  }

  if (tplSec.capabilities?.isFullWidthOutline || tplSec.layoutType === 'FULL_WIDTH_OUTLINE') {
    return 'FULL_WIDTH_OUTLINE';
  }
  if (hasStandaloneKv && (tplSec.capabilities?.hasTwoColKv || tplSec.layoutType === 'KV_TWO_COL' || tplSec.layoutType === 'HYBRID')) {
    return 'KV_TWO_COL';
  }
  if (hasExplanation && !hasStandaloneKv) {
    return 'FULL_WIDTH_EXPLANATION';
  }
  return tplSec.layoutType || 'KV_TWO_COL';
}

/**
 * 将 Context 2 与目标模板 Schema 编译为确定性编辑器操作序列 (operations[])
 * 默认 mode = PURE_TOPOLOGY_SOURCE_INHERITED (不做内容替换、不做数据库补齐)
 */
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

  const lang = options.language || (templateSchema.language === 'en' ? 'en' : 'zh');
  const effTypoProfile = options.effectiveTopology?.typographyProfile || templateSchema?.topology?.typographyProfile || {};
  const docSeqTabStopDxa = resolveDocumentMultiColTabStopDxa({
    sections: Object.values(workingCtx2?.sections || {}),
    tabStops: effTypoProfile.tabStops,
    seqFontSize: effTypoProfile.seqFontSize || effTypoProfile.labelFontSize,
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
    const hasForeignCjk = lang !== 'zh' && /[\u4e00-\u9fff]/.test(rawTplLabel);
    if (!preserveTplLabels || !isSemanticMatch || !rawTplLabel || hasForeignCjk) {
      return { text: cleanSeqLabel, rawTplLabel, isTplPreserved: false };
    }
    let normalized = item?.seq
      ? (/^\d+\.\d+/.test(rawTplLabel) ? rawTplLabel.replace(/^(\d+\.\d+)[\s\t]*/, '$1\t') : `${item.seq}\t${rawTplLabel}`)
      : rawTplLabel.replace(/^\d+\.\d+[\s\t]*/, '');
    if (options?.userPolicy?.punctuationPolicy?.normalizeColon === 'en' && normalized && !/[：:]$/.test(normalized) && (item?.seq || item?.valueEn || item?.valueCn)) {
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
    const rawBodyItems = (c2Sec.items || []).filter(i => i.role !== 'SECTION_HEADER' && i.role !== 'MIGRATED_TO_S2');
    const c2Items = synthesizeMissingLocalSlot(rawBodyItems, tplSec, {
      policy: options?.userPolicy?.localSlotPolicy
        || options?.userGovernance?.policy?.localSlotPolicy
        || options?.userPolicy?.cnProductNamePolicy
        || options?.userGovernance?.policy?.cnProductNamePolicy
        || null,
      entityPreset: options?.entityPreset || null
    });

    let secInserts = 0;
    let secDeletes = 0;
    let secMerges = 0;
    let secWrites = 0;

    pushOp({ op: 'clearSectionValues', sectionNumber: s });
    if (secHeaderItem && tplRows[0]?.rowIndex === 0 && (!preserveTplLabels || lang === 'en')) {
      const hdrText = (lang === 'en'
        ? (secHeaderItem.textEn || secHeaderItem.labelEn || '')
        : (secHeaderItem.textCn || secHeaderItem.labelCn || '')
      ).replace(/\s+/g, ' ').trim();
      const tplHdrText = String(tplRows[0].cells?.[0]?.text || '').replace(/\s+/g, ' ').trim();
      const hasForeignCjk = lang !== 'zh' && /[\u4e00-\u9fff]/.test(hdrText);
      if (hdrText && !hasForeignCjk && hdrText !== tplHdrText) {
        pushOp({ op: 'writeCell', sectionNumber: s, rowIndex: 0, cellIndex: 0, text: hdrText, bold: true });
        secWrites++;
      }
    }

    // 1. 通用分列 vs 通栏仲裁：仅当仲裁为纯通栏大纲 (FULL_WIDTH_OUTLINE) 时走通栏写盘；若含 >=2 个顶级编号块且策略允许，按块拆为无缝独立行防首页大半页空白
    const sectionStrategy = resolveSectionGridStrategy({ tplSec, c2Items });
    const isFullWidthOutline = sectionStrategy === 'FULL_WIDTH_OUTLINE';
    if (isFullWidthOutline) {
      const fwItem = c2Items.find(i => i.role === 'FULL_WIDTH_STRUCTURED');
      const content = fwItem ? getItemTexts(fwItem, lang).text : c2Items.map(i => getItemTexts(i, lang).text).filter(Boolean).join('\n');
      const allowDecompose = options?.userPolicy?.paginationPolicy?.decomposeFullWidthOutlineByTopLevelSeq !== false;
      const outlineBlocks = allowDecompose
        ? splitOutlineLinesIntoTopLevelBlocks(content, fwItem?.lines || [])
        : [{ content, lineMetas: fwItem?.lines || [], position: 'single' }];
      if (tplRows.length >= 2) {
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
          const existingBodyRows = tplRows.length - 1;
          for (let add = existingBodyRows; add < neededBodyRows; add++) {
            pushOp({ op: 'insertRowAfter', sectionNumber: s, rowIndex: add, cloneFromRowIndex: 1 });
            secInserts++;
          }
          for (let bi = 0; bi < outlineBlocks.length; bi++) {
            const blk = outlineBlocks[bi];
            pushOp({
              op: 'morphToFullWidth',
              sectionNumber: s,
              rowIndex: 1 + bi,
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
          for (let r = tplRows.length - 1; r > neededBodyRows; r--) {
            pushOp({ op: 'deleteRow', sectionNumber: s, rowIndex: r });
            secDeletes++;
          }
        } else {
          pushOp({ op: 'writeFullWidth', sectionNumber: s, content, options: { ...baseFwOptions, lineMetas: fwItem?.lines || [] } });
          secMerges++;
          secWrites++;
          for (let r = tplRows.length - 1; r >= 2; r--) {
            pushOp({ op: 'deleteRow', sectionNumber: s, rowIndex: r });
            secDeletes++;
          }
        }
      } else {
        throw new Error(`[TOPOLOGY_MISMATCH] 模板 Section ${s} 行数不足 2 行，无法挂载通栏内容！`);
      }
      sectionPlans.push({ sectionNumber: s, tplRows: tplRows.length, c2Items: c2Items.length, inserts: secInserts, deletes: secDeletes, merges: secMerges, writes: secWrites, strategy: 'FULL_WIDTH_OUTLINE' });
      continue;
    }

    // 2. 分离多列数据网格 (3_COL_TABLE / MULTI_COL_TABLE) 与常规 KV/说明行
    const gridHeaders = c2Items.filter(i => i.role === 'TABLE_HEADER');
    // 排除仅有标题而无 CAS/浓度的数据行 (例如 3.2成分 属于题头分类)
    const rawGridData = c2Items.filter(i => 
      (i.role === 'COMPONENT_ROW' || i.role === 'OEL_ROW' || i.role === 'MULTI_COL_DATA' || i.role === 'DATA_ROW') && 
      Boolean(i.cellsCn?.[1] || i.cellsCn?.[2] || i.cellsEn?.[1] || i.cellsEn?.[2])
    );
    // 通用并行多行数据格展开：若某多列数据行全部非空列按换行均拆出相同条目数 K >= 2，则展开为 K 个独立表格行，避免折行错位
    const gridData = rawGridData.flatMap((rowItem) => {
      const activeCells = (lang === 'en' ? rowItem.cellsEn : rowItem.cellsCn) || rowItem.cellsCn || rowItem.cellsEn || [];
      if (!Array.isArray(activeCells) || activeCells.length < 2) return [rowItem];
      const splitCols = (arr) => (Array.isArray(arr) ? arr : []).map((c) => String(c ?? '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean));
      const activeSplits = splitCols(activeCells);
      const nonEmptyCounts = activeSplits.map((s) => s.length).filter((n) => n > 0);
      if (nonEmptyCounts.length < 2 || nonEmptyCounts[0] < 2 || !nonEmptyCounts.every((n) => n === nonEmptyCounts[0])) {
        return [rowItem];
      }
      const k = nonEmptyCounts[0];
      const cnSplits = splitCols(rowItem.cellsCn);
      const enSplits = splitCols(rowItem.cellsEn);
      return Array.from({ length: k }, (_, idx) => ({
        ...rowItem,
        cellsCn: cnSplits.length > 0 ? cnSplits.map((col) => col[idx] ?? col[0] ?? '') : rowItem.cellsCn,
        cellsEn: enSplits.length > 0 ? enSplits.map((col) => col[idx] ?? col[0] ?? '') : rowItem.cellsEn
      }));
    });
    const tplMultiRows = tplRows.filter(r => r.rowIndex >= 1 && r.cellsCount >= 3);
    const firstGridHeader = gridHeaders[0];
    const hdrCells = lang === 'en'
      ? (firstGridHeader?.cellsEn || firstGridHeader?.cellsCn || [])
      : (firstGridHeader?.cellsCn || firstGridHeader?.cellsEn || []);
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
          ((i.role === 'COMPONENT_ROW' || i.role === 'MULTI_COL_DATA' || i.role === 'DATA_ROW') && !rawGridData.includes(i)) ||
          i.role === 'SUB_LABEL' ||
          ((i.role === 'SEQ_LABEL' || i.role === 'SEQUENCED_LABEL') && !String(i.valueCn || i.valueEn || '').trim())
        )
      : null;
    const regularItems = c2Items.filter(i =>
      !['TABLE_HEADER', 'COMPONENT_ROW', 'OEL_ROW', 'MULTI_COL_DATA', 'DATA_ROW'].includes(i.role) && i !== preGridHeaderItem
    );

    const vMergeChildRowSet = new Set();
    if (gridData.length === 0) {
      for (const r of tplRows) {
        if (r.rowIndex >= 1 && Number(r.gridBefore || 0) > 0) {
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
    const tplRegularRows = tplRows.filter(r => r.rowIndex >= 1 && r.cellsCount < 3 && !vMergeChildRowSet.has(r.rowIndex));

    // 处理多列表格区域
    const deletedRowSet = new Set();
    const usedTplRows = new Set();
    let reservedPreHdrRow = null;
    if (tplMultiRows.length > 0 || gridData.length > 0) {
      const tplGridHdr = resolvedTplGridHdr;
      const tplGridData = tplMultiRows.filter(r => !tplGridHdr || r.rowIndex > tplGridHdr.rowIndex);

      for (const tplPreHdr of tplPreHdrs) {
        if (preGridHeaderItem && !reservedPreHdrRow) {
          usedTplRows.add(tplPreHdr.rowIndex);
          reservedPreHdrRow = tplPreHdr;
        } else {
          deletedRowSet.add(tplPreHdr.rowIndex);
        }
      }

      if (gridData.length === 0 && tplMultiRows.length > 0) {
        // 模板有多列表（如 S8 OEL）或带 vMerge 续行的伪多列组，但源文件无多列数据 -> 整组剪枝
        for (const r of tplMultiRows) deletedRowSet.add(r.rowIndex);
        for (const vmIdx of vMergeChildRowSet) deletedRowSet.add(vmIdx);
      } else if (gridData.length > 0) {
        if (tplMultiRows.length === 0) {
          throw new Error(`[TOPOLOGY_MISMATCH] 第 ${s} 节需要 ${gridData[0]?.cellsCn?.length || 3} 列数据网格，但模板缺少多列表格槽位！`);
        }
        const commonCount = Math.min(gridData.length, tplGridData.length);
        for (let i = 0; i < commonCount; i++) {
          const rowIdx = tplGridData[i].rowIndex;
          const cells = lang === 'en' ? gridData[i].cellsEn : gridData[i].cellsCn;
          (cells || []).forEach((txt, ci) => {
            if (ci < tplGridData[i].cellsCount) {
              pushOp({ op: 'writeCell', sectionNumber: s, rowIndex: rowIdx, cellIndex: ci, text: txt || '' });
              secWrites++;
            }
          });
        }
        // 多余的模板组分/OEL 行加入剪枝集合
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
          const cells = lang === 'en' ? gridData[i].cellsEn : gridData[i].cellsCn;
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
    let lastMatchedRowIdx = 0;

    // 若模板含多列表格锚点，将紧邻其前的子题头项标记为前置插入
    const tplGridHdrRow = resolvedTplGridHdr;
    const gridAnchorIdx = tplGridHdrRow ? tplGridHdrRow.rowIndex : -1;
    const hasOelAnchor = gridData.length > 0 && gridAnchorIdx > 0;
    const forceBeforeMultiSet = new Set();
    if (hasOelAnchor) {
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
        const mergedExplanation = {
          role: 'EXPLANATION',
          labelCn: '—',
          labelEn: '—',
          textCn: explanations.map(e => e.textCn || e.valueCn || '').filter(Boolean).join('\n'),
          textEn: explanations.map(e => e.textEn || e.valueEn || '').filter(Boolean).join('\n'),
          valueCn: explanations.map(e => e.valueCn || e.textCn || '').filter(Boolean).join('\n'),
          valueEn: explanations.map(e => e.valueEn || e.textEn || '').filter(Boolean).join('\n'),
          placement: { gridType: '1_COL_MERGED' }
        };
        effectiveRegularItems = [mergedExplanation, ...methods];
      }
    }

    if (options?.userPolicy?.foldEmptySeqParentWithUnmatchedChild) {
      const folded = [];
      for (let idx = 0; idx < effectiveRegularItems.length; idx++) {
        const cur = effectiveRegularItems[idx];
        const nxt = effectiveRegularItems[idx + 1];
        const curTexts = getItemTexts(cur, lang);
        const nxtTexts = nxt ? getItemTexts(nxt, lang) : null;
        const curIsEmptySeqParent = Boolean(cur?.seq && cur.placement?.gridType !== '1_COL_MERGED' && cur.role !== 'EXPLANATION' && !String(curTexts.value || '').trim());
        const nxtIsUnseqChildWithValue = Boolean(nxt && !nxt.seq && nxt.role !== 'EXPLANATION' && nxt.role !== 'REGULATION_ITEM' && nxt.placement?.gridType !== '1_COL_MERGED' && String(nxtTexts?.value || '').trim());
        if (curIsEmptySeqParent && nxtIsUnseqChildWithValue) {
          const curAnchor = normA(curTexts.label || '');
          const curAnchorCn = normA(cur.cleanKey || cur.labelCn || '');
          const curTplRow = tplRegularRows.find((r) => {
            const rAnc = normA(r.cells?.[0]?.text);
            return (curAnchor && rAnc === curAnchor) || (curAnchorCn && rAnc === curAnchorCn);
          }) || tplRegularRows.find((r) => extractSeq(r.cells?.[0]?.text) === cur.seq);
          const curTplIsEmptyGroupHeader = Boolean(
            curTplRow && curTplRow.cellsCount === 2 && !String(curTplRow.cells?.[1]?.text || '').trim()
          );
          const nxtAnchor = normA(nxtTexts.label || nxt.labelCn || '');
          const nxtHasTplSlot = Boolean(nxtAnchor && tplRegularRows.some((r) => normA(r.cells?.[0]?.text) === nxtAnchor));
          if (curTplRow && !curTplIsEmptyGroupHeader && !nxtHasTplSlot) {
            folded.push({
              ...cur,
              valueCn: nxt.valueCn || cur.valueCn,
              valueEn: nxt.valueEn || cur.valueEn
            });
            idx++;
            continue;
          }
        }
        folded.push(cur);
      }
      effectiveRegularItems = folded;
    }

    // 匹配多列表格前的子题头行 (纯结构匹配，零硬编码节号/语言)
    if (preGridHeaderItem && reservedPreHdrRow) {
      const isZhLang = lang === 'zh' || lang === 'cn';
      const preHdrRaw = isZhLang
        ? (getItemTexts(preGridHeaderItem, lang).text || preGridHeaderItem.cellsCn?.[0] || preGridHeaderItem.labelCn || '')
        : (getItemTexts(preGridHeaderItem, lang).text || preGridHeaderItem.cellsEn?.[0] || preGridHeaderItem.labelEn || '');
      const preHdrText = (preHdrRaw && preGridHeaderItem.seq && !/^\d+\.\d+/.test(String(preHdrRaw).trim()))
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
    let lastPassARowIdx = 0;
    for (const item of effectiveRegularItems) {
      if (item.role === 'FULL_WIDTH_STRUCTURED' || (forceBeforeMultiSet.has(item) && hasOelAnchor)) continue;
      const itemAnchor = normA(item.cleanKey || item.labelCn);
      const itemAnchorEn = normA(item.labelEn);
      const isMergedItem = item.placement?.gridType === '1_COL_MERGED' || item.role === 'EXPLANATION';
      const wantsTwoCol = !isMergedItem && item.placement?.gridType === '2_COL_KV';
      const inOrder = (r) => !enforceMonotonicOrder || r.rowIndex > lastPassARowIdx;
      let matched = null;
      if (itemAnchor) {
        matched = tplRegularRows.find(r => !reservedTplRows.has(r.rowIndex) && inOrder(r) && (!wantsTwoCol || r.cellsCount === 2) && normA(r.cells?.[0]?.text) === itemAnchor);
      }
      if (!matched && itemAnchorEn) {
        matched = tplRegularRows.find(r => !reservedTplRows.has(r.rowIndex) && inOrder(r) && (!wantsTwoCol || r.cellsCount === 2) && normA(r.cells?.[0]?.text) === itemAnchorEn);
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
        const content = getItemTexts(item, lang).text;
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

      if (forceBeforeMultiSet.has(item) && hasOelAnchor) {
        unmatchedRegular.push({ item, insertAfterRowIndex: gridAnchorIdx - 1 });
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
        const itemAnchor = normA(item.cleanKey || item.labelCn);
        const itemAnchorEn = normA(item.labelEn);
        const tplRowAnchor = normA(matched.cells?.[0]?.text);
        const isPresetProtected = Boolean(options.presetKey) && (
          PRESET_LOCKED_ANCHORS.has(itemAnchor) ||
          PRESET_LOCKED_ANCHORS.has(itemAnchorEn) ||
          (isSemanticMatch && PRESET_LOCKED_ANCHORS.has(tplRowAnchor))
        );
        if (!isPresetProtected) {
          const { label, value, text } = getItemTexts(item, lang);
          const cleanLabelNoSeq = item.seq ? label.replace(/^\d+\.\d+[\s\t]*/, '') : label;
          const seqPrefixLabel = item.seq ? `${item.seq}\t${cleanLabelNoSeq}` : label;
          const c0 = resolveCell0Label(item, matched, seqPrefixLabel, isSemanticMatch);
          if (isMergedItem || matched.cellsCount === 1) {
            const isSeqRole = item.role === 'SEQ_LABEL' || item.role === 'SEQUENCED_LABEL';
            const mergedContent = ((item.role === 'SUB_LABEL' || isSeqRole) && item.seq && !(item.valueCn || item.valueEn))
              ? c0.text
              : text;
            pushOp({
              op: 'morphToFullWidth',
              sectionNumber: s,
              rowIndex: matched.rowIndex,
              content: mergedContent,
              options: {
                bold: !(item.role === 'EXPLANATION' || item.role === 'REGULATION_ITEM') && Boolean((item.boldLabel && !(item.valueCn || item.valueEn)) || isSeqRole),
                boldSubheaders: !(item.role === 'EXPLANATION' || item.role === 'REGULATION_ITEM') && Boolean(item.boldLabel && (item.valueCn || item.valueEn) && !isSeqRole),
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
          : Math.max(1, insertCursor);
        pushOp({ op: 'insertRowAfter', sectionNumber: s, rowIndex: insertCursor, cloneFromRowIndex: cloneBase });
        secInserts++;
        insertCursor++;
        insertedAtAnchors.push(anchorIdx);
        const { label, value, text } = getItemTexts(item, lang);
        if (!canCloneTwoColRow || item.placement?.gridType === '1_COL_MERGED' || item.role === 'FULL_WIDTH_STRUCTURED') {
          const rawSeqSource = label || text;
          const cleanSeqSource = item.seq ? String(rawSeqSource || '').replace(/^\d+\.\d+[\s\t]*/, '') : rawSeqSource;
          const seqPrefixContent = item.seq ? `${item.seq}\t${cleanSeqSource}` : text;
          const isSeqRole = item.role === 'SEQ_LABEL' || item.role === 'SEQUENCED_LABEL';
          const mergedContent = ((item.role === 'SUB_LABEL' || isSeqRole) && item.seq)
            ? seqPrefixContent
            : text;
          pushOp({
            op: 'morphToFullWidth',
            sectionNumber: s,
            rowIndex: insertCursor,
            content: mergedContent,
            options: {
              bold: Boolean((item.boldLabel && !(item.valueCn || item.valueEn)) || isSeqRole),
              boldSubheaders: Boolean(item.boldLabel && (item.valueCn || item.valueEn) && !isSeqRole),
              indentDxa: item.indentDxa || 0,
              ...(item.role === 'FULL_WIDTH_STRUCTURED' ? { isFullWidthOutline: true } : {})
            }
          });
          secMerges++;
          secWrites++;
        } else {
          const seqNormLabel = String(label || '').replace(/^(\d+\.\d+)\s*(.+)$/, '$1\t$2');
          const formattedLabel = item.seq && !/^\d+\.\d+/.test(seqNormLabel) ? `${item.seq}\t${seqNormLabel}` : seqNormLabel;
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

/**
 * 将《拓扑对齐编译计划》序列化为精简 Markdown 审阅视图
 */
export function formatTopologyPlanMarkdown(compiled) {
  const s = compiled.stats || {};
  const lines = [
    `# ${compiled.modelCode} 拓扑对齐编译计划 (${compiled.templateKey} / ${compiled.language})`,
    '',
    `> **总原语指令数**：${s.totalOps} 条（写入 ${s.writes} | 增行 ${s.inserts} | 剪枝删行 ${s.deletes} | 合并/通栏 ${s.merges}）`,
    '',
    '| 节 | 模板原行数 | C2 条目数 | 增行 | 删行(剪枝) | 合并/通栏 | 写入次数 | 匹配策略 |',
    '| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |'
  ];
  for (const p of compiled.sectionPlans || []) {
    lines.push(`| S${p.sectionNumber} | ${p.tplRows} | ${p.c2Items} | ${p.inserts} | ${p.deletes} | ${p.merges} | ${p.writes} | \`${p.strategy}\` |`);
  }
  return lines.join('\n');
}
// @ANTIGRAVITY_INVARIANT_LOCK_END