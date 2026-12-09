/**
 * L2 纯通用行表格/混排章节 Agent 结构重组物化器 (context2-row-restructure.js)
 *
 * 职责：
 * 1. 当 Agent 在 Context 2 审校中对非 FULL_WIDTH_STRUCTURED 章节（行表格/混排章节）执行
 *    合并、拆分、统一标签重构或网格形态转换时，将提交的 unifiedNodes[s] 无损物化为
 *    ctx2Structured.sections[s].items 规范槽位（支持 2_COL_KV 多行 \n 值格与 1_COL_MERGED）；
 * 2. 自动按 4 级优先级解析缺失的英文译文（支持多行 \n 逐行翻译拼接）；
 * 3. 在重组后重算中文残留与双向保真/事实指纹校验状态，确保“允许结构重组、严禁漏译或改丢事实”。
 *
 * 零业务字面量、零章节号硬编码、零 DB/FS 直连（纯机制模块）。
 */

import {
  resolveTranslationWithPriority,
  auditBilingualSegmentFidelity,
  verifyFactFingerprints,
  healTargetSpacing,
  sanitizeDegreeAndPunctuation
} from './context-universal-governor.js';
import {
  isTranslatableProseForReverseZh,
  resolveReverseChineseTranslation
} from './source-language-primitives.js';

const MERGED_ONLY_ROLES = new Set([
  'SECTION_HEADER',
  'EXPLANATION',
  'REGULATION_ITEM',
  'PREAMBLE_ROW',
  'NOTE_ROW',
  'FULL_WIDTH_STRUCTURED'
]);

const DEFAULT_BOLD_LABEL_ROLES = new Set([
  'SECTION_HEADER',
  'PARENT_HEADER',
  'PARENT_LABEL',
  'SEQUENCED_LABEL',
  'SEQ_LABEL',
  'SUB_LABEL',
  'KV_PAIR',
  'SUB_LABEL_KV',
  'TABLE_HEADER'
]);

function hasCjk(str) {
  return /[\u4e00-\u9fff]/.test(String(str || ''));
}

function resolveMultilineEn(cnText, explicitEn, {
  runtimeTranslations,
  userTmMap,
  targetLang = 'en',
  unitFormattingRules = null,
  userUnitFormattingRules = null
} = {}) {
  const direct = String(explicitEn || '').trim();
  const healEnDirect = (s) => (unitFormattingRules || userUnitFormattingRules)
    ? healTargetSpacing(s, { channel: targetLang, unitFormattingRules, userUnitFormattingRules })
    : s;
  if (direct && !hasCjk(direct)) return healEnDirect(direct);
  const cn = String(cnText || '').replace(/\r\n?/g, '\n').trim();
  if (!cn) return direct || '';

  const whole = resolveTranslationWithPriority({
    sourceText: cn,
    targetLang,
    runtimeTranslations,
    userTmMap,
    unitFormattingRules,
    userUnitFormattingRules
  });
  if (whole.status === 'RESOLVED' && whole.text && !hasCjk(whole.text)) {
    return whole.text;
  }

  if (cn.includes('\n')) {
    const lines = cn.split('\n');
    const resolvedLines = lines.map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      const r = resolveTranslationWithPriority({
        sourceText: trimmed,
        targetLang,
        runtimeTranslations,
        userTmMap,
        unitFormattingRules,
        userUnitFormattingRules
      });
      return (r.status === 'RESOLVED' && r.text) ? r.text : healEnDirect(trimmed);
    });
    return resolvedLines.join('\n');
  }

  return direct ? healEnDirect(direct) : cn;
}

function normalizeRestructuredRole(rawRole) {
  const r = String(rawRole || 'SUB_LABEL');
  return r === 'SEQUENCED_LABEL' ? 'SEQ_LABEL' : r;
}

function resolveBilingualField({
  cnCandidate,
  enCandidate,
  isEnSource = false,
  trOpts = {},
  reverseZhMap = null
} = {}) {
  const rawCn = String(cnCandidate ?? '').replace(/\r\n?/g, '\n').trim();
  const rawEn = String(enCandidate ?? '').replace(/\r\n?/g, '\n').trim();
  const normCn = (s) => (s && (trOpts.unitFormattingRules || trOpts.userUnitFormattingRules))
    ? sanitizeDegreeAndPunctuation(s, {
        channel: trOpts.cnChannel || 'zh',
        structuralCleanup: false,
        unitFormattingRules: trOpts.unitFormattingRules,
        userUnitFormattingRules: trOpts.userUnitFormattingRules
      })
    : s;
  if (isEnSource) {
    const finalEn = (rawEn && !hasCjk(rawEn))
      ? resolveMultilineEn(rawEn, rawEn, trOpts)
      : ((!hasCjk(rawCn) && rawCn) ? resolveMultilineEn(rawCn, rawCn, trOpts) : resolveMultilineEn(rawCn, rawEn, trOpts));
    let finalCn = rawCn;
    if ((!finalCn || !hasCjk(finalCn)) && finalEn) {
      const rev = resolveReverseChineseTranslation({
        sourceText: finalEn,
        runtimeTranslations: trOpts.runtimeTranslations,
        reverseMap: reverseZhMap,
        fallbackCn: rawCn
      });
      if (rev.text && hasCjk(rev.text)) {
        finalCn = rev.text;
      }
    }
    return { cn: finalCn ? normCn(finalCn) : finalEn, en: finalEn };
  }
  const finalEn = resolveMultilineEn(rawCn, rawEn, trOpts);
  return { cn: normCn(rawCn), en: finalEn };
}

function hasStructuredBodyRowPayload(n) {
  if (!n || (n.roleParamsKey || n.role) === 'SECTION_HEADER') return false;
  return Array.isArray(n.cellsCn)
    || Array.isArray(n.cellsEn)
    || n.labelCn !== undefined
    || n.valueCn !== undefined
    || n.labelText !== undefined
    || n.valueText !== undefined
    || n.gridType !== undefined
    || Boolean(n.placement?.gridType);
}

function normCompactText(str) {
  return String(str ?? '').replace(/\s+/g, '');
}

const MULTI_SEQ_PREFIX_RE = /^(\d+(?:\.\d+)+)(?!\d)/;

function deriveNormalizedLabelKey(text) {
  return String(text ?? '')
    .trim()
    .replace(/^\d+(?:\.\d+)+[\s\t]*/, '')
    .replace(/[：:\s]/g, '')
    .toLowerCase();
}

function isLegacyOrExplicitMigratedNode(node, migratedExistingByRowIdx) {
  if (!node || typeof node !== 'object') return false;
  const rKey = node.roleParamsKey || node.role;
  if (rKey === 'MIGRATED_TO_S2') return true;
  if (node.restructuredByAgent === true) return false;
  if (rKey && rKey !== 'VALUE_LINE' && rKey !== 'PLAIN_TEXT') return false;
  const ex = (node.rowIndex !== undefined && node.rowIndex !== null)
    ? migratedExistingByRowIdx.get(String(node.rowIndex))
    : null;
  const exText = normCompactText(ex?.textCn);
  return Boolean(ex && exText && normCompactText(node.textCn) === exText);
}

function resolveMaterializedSeq({ node, matchedExisting, existingItems, rawRole, rawLabelCn, rawTextCn, cleanKey }) {
  if (node.seq === null) return null;
  if (node.seq !== undefined && String(node.seq).trim() !== '') {
    return String(node.seq).trim();
  }
  const rawLabelEn = String(node.labelEn ?? node.textEn ?? '').trim();
  const cnSeqMatch = (rawLabelCn || rawTextCn).match(MULTI_SEQ_PREFIX_RE);
  if (cnSeqMatch) return cnSeqMatch[1];
  if (!rawLabelCn && rawLabelEn) {
    const enSeqMatch = rawLabelEn.match(MULTI_SEQ_PREFIX_RE);
    if (enSeqMatch) return enSeqMatch[1];
  }
  const isSeqRole = rawRole === 'SEQUENCED_LABEL' || rawRole === 'SEQ_LABEL';
  if (!isSeqRole) return null;

  const nodeKeyCn = deriveNormalizedLabelKey(cleanKey || rawLabelCn || rawTextCn);
  const nodeKeyEn = deriveNormalizedLabelKey(node.labelEn ?? node.textEn ?? '');
  const matchedKeyCn = matchedExisting
    ? deriveNormalizedLabelKey(matchedExisting.cleanKey || matchedExisting.labelCn || matchedExisting.textCn)
    : '';
  const matchedKeyEn = matchedExisting
    ? deriveNormalizedLabelKey(matchedExisting.labelEn || matchedExisting.textEn)
    : '';

  if (matchedExisting?.seq) {
    if (nodeKeyCn && matchedKeyCn && nodeKeyCn === matchedKeyCn) {
      return matchedExisting.seq;
    }
    if (!nodeKeyCn && nodeKeyEn && matchedKeyEn && nodeKeyEn === matchedKeyEn) {
      return matchedExisting.seq;
    }
  }
  if (nodeKeyCn) {
    const uniqueCnMatches = existingItems.filter(
      (e) => e && e.seq && deriveNormalizedLabelKey(e.cleanKey || e.labelCn || e.textCn) === nodeKeyCn
    );
    if (uniqueCnMatches.length === 1) return uniqueCnMatches[0].seq;
  } else if (nodeKeyEn) {
    const uniqueEnMatches = existingItems.filter(
      (e) => e && e.seq && deriveNormalizedLabelKey(e.labelEn || e.textEn) === nodeKeyEn
    );
    if (uniqueEnMatches.length === 1) return uniqueEnMatches[0].seq;
  }
  return null;
}

/**
 * 判断非通栏章节是否由 Agent 执行了行级结构重组（而非仅确认角色/缩进）
 */
export function isRowSectionRestructuredByAgent({
  sectionKey,
  existingItems = [],
  unifiedNodes = [],
  activeSubmission = null
} = {}) {
  if (!Array.isArray(unifiedNodes) || unifiedNodes.length === 0) return false;
  const explicitList = Array.isArray(activeSubmission?.restructuredSections)
    ? activeSubmission.restructuredSections.map((x) => String(x))
    : [];
  if (explicitList.includes(String(sectionKey))) return true;
  if (unifiedNodes.some((n) => n?.restructuredByAgent === true)) return true;

  const nonFwNodes = unifiedNodes.filter((n) => n && n.lineIndex == null);
  if (nonFwNodes.length === 0) return false;

  const migratedExistingByRowIdx = new Map();
  for (const ex of existingItems) {
    if (ex?.role === 'MIGRATED_TO_S2' && ex.rowIndex !== undefined && ex.rowIndex !== null) {
      migratedExistingByRowIdx.set(String(ex.rowIndex), ex);
    }
  }
  const existingBodyCount = existingItems.filter((i) => i && i.role !== 'SECTION_HEADER' && i.role !== 'MIGRATED_TO_S2').length;
  const submittedBodyCount = nonFwNodes.filter(
    (n) => (n.roleParamsKey || n.role) !== 'SECTION_HEADER' && !isLegacyOrExplicitMigratedNode(n, migratedExistingByRowIdx)
  ).length;
  if (submittedBodyCount > 0 && submittedBodyCount !== existingBodyCount) return true;

  const hasCjkInList = (arr) => (arr || []).some((x) => hasCjk(x));
  const multiSigOf = (list, useEnOnly = false) => list
    .filter((i) => i && (Array.isArray(i.cellsCn) || Array.isArray(i.cellsEn)))
    .map((i) => {
      const enPart = (i.cellsEn || []).map((c) => String(c ?? '').replace(/＞/g, '>').replace(/＜/g, '<').replace(/（/g, '(').replace(/）/g, ')').trim()).join('\u001f');
      if (useEnOnly) return enPart;
      const cnPart = (i.cellsCn || []).map((c) => String(c ?? '').trim()).join('\u001f');
      return `${cnPart}||${enPart}`;
    })
    .join('\u001e');
  const submittedMultiNodes = nonFwNodes.filter((n) => Array.isArray(n.cellsCn) || Array.isArray(n.cellsEn));
  const existingMultiItems = existingItems.filter((i) => i && (Array.isArray(i.cellsCn) || Array.isArray(i.cellsEn)));
  const isUntouchedPreTranslationMulti = submittedMultiNodes.length > 0
    && submittedMultiNodes.length === existingMultiItems.length
    && existingMultiItems.every((i) => Array.isArray(i.cellsEn) && i.cellsEn.length > 0)
    && submittedMultiNodes.every((n) => Array.isArray(n.cellsEn) && n.cellsEn.length > 0)
    && multiSigOf(submittedMultiNodes, true) === multiSigOf(existingMultiItems, true)
    && submittedMultiNodes.some((n, idx) => !hasCjkInList(n.cellsCn) && hasCjkInList(existingMultiItems[idx]?.cellsCn));
  const existingMultiSig = multiSigOf(existingMultiItems, false);
  const submittedMultiSig = multiSigOf(submittedMultiNodes, false);
  if (submittedMultiSig && submittedMultiSig !== existingMultiSig && !isUntouchedPreTranslationMulti) {
    return true;
  }

  if (nonFwNodes.some((n) => (
    (n.roleParamsKey || n.role) !== 'SECTION_HEADER'
    && (n.labelCn !== undefined || n.valueCn !== undefined || Boolean(n.placement?.gridType))
  ))) {
    return true;
  }
  return false;
}

/**
 * 判断是否允许 Agent 提交的 unifiedNodes 行表格结构覆盖（含替换机械误归类的 FULL_WIDTH_STRUCTURED）
 * 仅当提交未携带逐行 full_width 节点且存在显式行级重组意图（标志或行表格体节点）时返回 true。
 */
export function shouldAllowRowRestructureOverride({
  hasFullWidthItem = false,
  fwSubNodes = [],
  sectionKey,
  existingItems = [],
  unifiedNodes = [],
  activeSubmission = null
} = {}) {
  if (hasFullWidthItem && Array.isArray(fwSubNodes) && fwSubNodes.length > 0) return false;
  const rowRestructured = isRowSectionRestructuredByAgent({
    sectionKey,
    existingItems,
    unifiedNodes,
    activeSubmission
  });
  if (!hasFullWidthItem) return rowRestructured;

  const nonFwNodes = (Array.isArray(unifiedNodes) ? unifiedNodes : []).filter((n) => n && n.lineIndex == null);
  const hasBodyRow = nonFwNodes.some(hasStructuredBodyRowPayload);
  if (!rowRestructured && !hasBodyRow) return false;

  const explicitList = Array.isArray(activeSubmission?.restructuredSections)
    ? activeSubmission.restructuredSections.map((x) => String(x))
    : [];
  const hasExplicitFlag = explicitList.includes(String(sectionKey))
    || nonFwNodes.some((n) => n?.restructuredByAgent === true);
  return hasExplicitFlag || hasBodyRow;
}

/**
 * 将 Agent 重组提交的 unifiedNodes[s] 物化为标准 ctx2Structured.sections[s].items 数组
 */
export function materializeRestructuredRowItems({
  existingItems = [],
  submittedNodes = [],
  runtimeTranslations = null,
  userTmMap = null,
  targetLang = 'en',
  sourceLanguage = 'zh',
  reverseZhMap = null,
  unitFormattingRules = null,
  userUnitFormattingRules = null,
  cnChannel = null
} = {}) {
  const existingHeader = existingItems.find((i) => i?.role === 'SECTION_HEADER') || null;
  const existingByRowIdx = new Map();
  const migratedExistingByRowIdx = new Map();
  for (const ex of existingItems) {
    if (ex && ex.rowIndex !== undefined && ex.rowIndex !== null) {
      existingByRowIdx.set(String(ex.rowIndex), ex);
      if (ex.role === 'MIGRATED_TO_S2') {
        migratedExistingByRowIdx.set(String(ex.rowIndex), ex);
      }
    }
  }
  const trOpts = {
    runtimeTranslations,
    userTmMap,
    targetLang,
    unitFormattingRules,
    userUnitFormattingRules,
    cnChannel: cnChannel || (sourceLanguage && sourceLanguage !== 'en' ? sourceLanguage : 'zh')
  };
  const isEnSource = sourceLanguage === 'en';
  const result = [];

  const firstNodeRole = submittedNodes[0]?.roleParamsKey || submittedNodes[0]?.role || '';
  const hasSubmittedHeader = firstNodeRole === 'SECTION_HEADER';
  if (!hasSubmittedHeader && existingHeader) {
    result.push({ ...existingHeader, rowIndex: 0 });
  }

  let nextRowIdx = result.length;
  for (const node of submittedNodes) {
    if (!node || typeof node !== 'object') continue;
    const rawRole = String(node.roleParamsKey || node.role || 'SUB_LABEL');
    const role = normalizeRestructuredRole(rawRole);
    if (role === 'SECTION_HEADER') {
      const nodeHdrCn = String(node.textCn || '').trim();
      const existHdrCn = String(existingHeader?.textCn || '').trim();
      const preferredHdrCn = (isEnSource && !hasCjk(nodeHdrCn) && hasCjk(existHdrCn))
        ? existHdrCn
        : (nodeHdrCn || existHdrCn);
      const preferredHdrEn = String(node.textEn || existingHeader?.textEn || (!hasCjk(nodeHdrCn) ? nodeHdrCn : '')).trim();
      const resolvedHdr = resolveBilingualField({
        cnCandidate: preferredHdrCn,
        enCandidate: preferredHdrEn,
        isEnSource,
        trOpts,
        reverseZhMap
      });
      result.push({
        ...(existingHeader || {}),
        rowIndex: 0,
        role: 'SECTION_HEADER',
        bold: true,
        textCn: resolvedHdr.cn,
        textEn: resolvedHdr.en,
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
      });
      nextRowIdx = Math.max(nextRowIdx, result.length);
      continue;
    }

    if ((Array.isArray(node.cellsCn) && node.cellsCn.length >= 3) || (Array.isArray(node.cellsEn) && node.cellsEn.length >= 3)) {
      const matchedMultiExisting = (node.rowIndex !== undefined && node.rowIndex !== null)
        ? existingByRowIdx.get(String(node.rowIndex)) || null
        : null;
      const rawCellsCn = Array.isArray(node.cellsCn)
        ? node.cellsCn.map((c) => String(c ?? '').trim())
        : node.cellsEn.map((c) => String(c ?? '').trim());
      const rawCellsEn = Array.isArray(node.cellsEn) && node.cellsEn.length === rawCellsCn.length
        ? node.cellsEn.map((c) => String(c ?? '').trim())
        : rawCellsCn.map((_, ci) => String(matchedMultiExisting?.cellsEn?.[ci] ?? '').trim());
      const cellsCn = [];
      const cellsEn = [];
      for (let ci = 0; ci < rawCellsCn.length; ci++) {
        const cnCand = (isEnSource && !hasCjk(rawCellsCn[ci]) && hasCjk(matchedMultiExisting?.cellsCn?.[ci]))
          ? String(matchedMultiExisting.cellsCn[ci]).trim()
          : rawCellsCn[ci];
        const pair = resolveBilingualField({
          cnCandidate: cnCand,
          enCandidate: rawCellsEn[ci],
          isEnSource,
          trOpts,
          reverseZhMap
        });
        cellsCn.push(pair.cn);
        cellsEn.push(pair.en);
      }
      const multiJoined = `${cellsCn.join(' ')} ${cellsEn.join(' ')}`;
      const normalizedMultiRole = (rawRole === 'DATA_ROW' || rawRole === 'COMPONENT_ROW' || rawRole === 'MULTI_COL_DATA')
        ? (/\b\d{2,7}-\d{2}-\d\b/.test(multiJoined) ? 'COMPONENT_ROW' : 'MULTI_COL_DATA')
        : role;
      result.push({
        rowIndex: nextRowIdx++,
        role: normalizedMultiRole,
        roleParamsKey: rawRole,
        bold: normalizedMultiRole === 'TABLE_HEADER' || Boolean(node.boldLabel),
        cellsCn,
        cellsEn,
        hierarchyLevel: Number.isFinite(Number(node.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
        placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols: cellsCn.map((_, ci) => ci) }
      });
      continue;
    }

    if (isLegacyOrExplicitMigratedNode(node, migratedExistingByRowIdx)) {
      const matchedMig = (node.rowIndex !== undefined && node.rowIndex !== null)
        ? migratedExistingByRowIdx.get(String(node.rowIndex)) || null
        : null;
      result.push({
        ...(matchedMig || {}),
        rowIndex: node.rowIndex ?? matchedMig?.rowIndex ?? nextRowIdx++,
        role: 'MIGRATED_TO_S2',
        bold: false,
        textCn: String(node.textCn ?? matchedMig?.textCn ?? '')
      });
      continue;
    }

    const rawLabelCn = String(node.labelCn ?? node.labelText ?? '').trim();
    const rawValueCn = String(node.valueCn ?? node.valueText ?? '').trim();
    const rawLabelEn = String(node.labelEn ?? '').trim();
    const rawValueEn = String(node.valueEn ?? '').trim();
    const rawTextCn = String(node.textCn ?? (rawLabelCn && rawValueCn ? `${rawLabelCn} ${rawValueCn}` : (rawLabelCn || rawValueCn))).trim();
    const explicitGrid = node.placement?.gridType || node.gridType || '';
    const isExplicitTwoCol = explicitGrid === '2_COL_KV' || explicitGrid === 'kv';
    const isExplicitMerged = explicitGrid === '1_COL_MERGED' || explicitGrid === 'full_width';
    const isTwoCol = isExplicitTwoCol
      || (!isExplicitMerged && !MERGED_ONLY_ROLES.has(rawRole) && !MERGED_ONLY_ROLES.has(role) && Boolean(rawLabelCn || rawLabelEn) && (node.valueCn !== undefined || node.valueText !== undefined || node.valueEn !== undefined));

    const cleanKey = (rawLabelCn || rawTextCn)
      .replace(/^\d+(?:\.\d+)+[\s\t]*/, '')
      .replace(/[：:\s]/g, '');

    const rawMatchedExisting = (node.rowIndex !== undefined && node.rowIndex !== null)
      ? existingByRowIdx.get(String(node.rowIndex)) || null
      : null;
    const nodeKeyNorm = deriveNormalizedLabelKey(cleanKey || rawLabelCn || rawTextCn || rawLabelEn || node.textEn);
    const exKeyNorm = rawMatchedExisting
      ? deriveNormalizedLabelKey(rawMatchedExisting.cleanKey || rawMatchedExisting.labelCn || rawMatchedExisting.textCn || rawMatchedExisting.labelEn || rawMatchedExisting.textEn)
      : '';
    const matchedExisting = (rawMatchedExisting && (!nodeKeyNorm || !exKeyNorm || nodeKeyNorm === exKeyNorm))
      ? rawMatchedExisting
      : null;
    const seq = resolveMaterializedSeq({
      node,
      matchedExisting: rawMatchedExisting,
      existingItems,
      rawRole,
      rawLabelCn,
      rawTextCn,
      cleanKey
    });
    if (isTwoCol) {
      const lblPair = resolveBilingualField({
        cnCandidate: rawLabelCn,
        enCandidate: node.labelEn ?? matchedExisting?.labelEn,
        isEnSource,
        trOpts,
        reverseZhMap
      });
      const valPair = resolveBilingualField({
        cnCandidate: rawValueCn,
        enCandidate: node.valueEn ?? matchedExisting?.valueEn,
        isEnSource,
        trOpts,
        reverseZhMap
      });
      result.push({
        rowIndex: nextRowIdx++,
        role,
        roleParamsKey: rawRole,
        seq,
        labelCn: lblPair.cn,
        cleanKey,
        valueCn: valPair.cn,
        textCn: [lblPair.cn, valPair.cn].filter(Boolean).join(' ') || rawTextCn,
        labelEn: lblPair.en,
        valueEn: valPair.en,
        textEn: [lblPair.en, valPair.en].filter(Boolean).join(' '),
        boldLabel: node.boldLabel !== undefined ? Boolean(node.boldLabel) : true,
        boldValue: node.boldValue !== undefined ? Boolean(node.boldValue) : false,
        hierarchyLevel: Number.isFinite(Number(node.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
        placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
      });
    } else {
      const mergedEnFallback = [rawLabelEn, rawValueEn].filter(Boolean).join(' ') || undefined;
      const txtPair = resolveBilingualField({
        cnCandidate: rawTextCn,
        enCandidate: node.textEn ?? mergedEnFallback,
        isEnSource,
        trOpts,
        reverseZhMap
      });
      const lblPair = rawLabelCn
        ? resolveBilingualField({ cnCandidate: rawLabelCn, enCandidate: node.labelEn, isEnSource, trOpts, reverseZhMap })
        : { cn: '', en: '' };
      const valPair = rawValueCn
        ? resolveBilingualField({ cnCandidate: rawValueCn, enCandidate: node.valueEn, isEnSource, trOpts, reverseZhMap })
        : { cn: '', en: '' };
      result.push({
        rowIndex: nextRowIdx++,
        role,
        roleParamsKey: rawRole,
        seq,
        labelCn: lblPair.cn,
        cleanKey,
        valueCn: valPair.cn,
        textCn: txtPair.cn,
        ...(lblPair.en ? { labelEn: lblPair.en } : {}),
        ...(valPair.en ? { valueEn: valPair.en } : {}),
        textEn: txtPair.en,
        boldLabel: node.boldLabel !== undefined ? Boolean(node.boldLabel) : (DEFAULT_BOLD_LABEL_ROLES.has(rawRole) || DEFAULT_BOLD_LABEL_ROLES.has(role)),
        boldValue: Boolean(node.boldValue),
        hierarchyLevel: Number.isFinite(Number(node.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
      });
    }
  }

  return result;
}

/**
 * 在 Agent 结构重组后刷新 ctx2Structured 的验证门禁状态（翻译零中文残留 + 双向保真 + 事实指纹守恒）
 */
export function refreshValidationAfterRestructure(ctx2Structured, context1, restructuredSectionKeys = []) {
  if (!ctx2Structured?.validation || !ctx2Structured?.sections || restructuredSectionKeys.length === 0) {
    return;
  }
  const secSet = new Set(restructuredSectionKeys.map((k) => String(k)));
  const v = ctx2Structured.validation;
  const keptUntranslated = (v.untranslatedItems || []).filter((u) => !secSet.has(String(u.sectionNumber)));
  const keptFidelity = (v.fidelityIssues || []).filter((f) => !secSet.has(String(f.sectionNumber)));

  const isEnSource = (ctx2Structured.sourceLanguage || v.sourceLanguage) === 'en';
  const checkUntranslatedPair = (sNum, slot, fieldCn, fieldEn, cn, en, role) => {
    if (isEnSource) {
      if (v.requiresTranslation && isTranslatableProseForReverseZh(cn)) {
        keptUntranslated.push({ sectionNumber: sNum, slot, field: fieldCn, missingLang: 'zh', cnSource: en, enSource: en, currentCn: cn, currentEn: en });
      } else if (v.requiresTranslation && hasCjk(cn) && en) {
        for (const iss of auditBilingualSegmentFidelity(cn, en).issues) {
          keptFidelity.push({ sectionNumber: sNum, slotId: slot, role, ...iss, cnSource: cn, currentEn: en });
        }
      }
      return;
    }
    if (cn) {
      if (!en || hasCjk(en)) {
        keptUntranslated.push({ sectionNumber: sNum, slot, field: fieldEn, cnSource: cn, currentEn: en });
      }
      for (const iss of auditBilingualSegmentFidelity(cn, en).issues) {
        keptFidelity.push({ sectionNumber: sNum, slotId: slot, role, ...iss, cnSource: cn, currentEn: en });
      }
    }
  };

  for (const sKey of secSet) {
    const sNum = Number(sKey);
    const items = ctx2Structured.sections?.[sKey]?.items || ctx2Structured.sections?.[sNum]?.items || [];
    for (const item of items) {
      if (!item || item.role === 'SECTION_HEADER' || item.role === 'MIGRATED_TO_S2') continue;
      if (item.role === 'FULL_WIDTH_STRUCTURED') {
        for (const sub of (item.lines || [])) {
          const cn = String(sub?.textCn || '').trim();
          const en = String(sub?.textEn || '').trim();
          checkUntranslatedPair(sNum, `L${sub.lineIndex}`, 'textCn', 'textEn', cn, en, item.role);
        }
      } else if (item.placement?.gridType === 'MULTI_COL_TABLE' || item.placement?.gridType === '3_COL_TABLE' || (Array.isArray(item.cellsCn) && item.cellsCn.length >= 3)) {
        const len = Math.max(item.cellsCn?.length || 0, item.cellsEn?.length || 0);
        for (let ci = 0; ci < len; ci++) {
          const cn = String(item.cellsCn?.[ci] || '').trim();
          const en = String(item.cellsEn?.[ci] || '').trim();
          checkUntranslatedPair(sNum, `R${item.rowIndex}C${ci}`, `cellsCn[${ci}]`, `cellsEn[${ci}]`, cn, en, item.role);
        }
      } else if (item.placement?.gridType === '2_COL_KV') {
        const pairs = [
          { fieldCn: 'labelCn', fieldEn: 'labelEn', slotId: `R${item.rowIndex}.lbl`, cn: item.labelCn, en: item.labelEn },
          { fieldCn: 'valueCn', fieldEn: 'valueEn', slotId: `R${item.rowIndex}.val`, cn: item.valueCn, en: item.valueEn }
        ];
        for (const p of pairs) {
          checkUntranslatedPair(sNum, p.slotId, p.fieldCn, p.fieldEn, String(p.cn || '').trim(), String(p.en || '').trim(), item.role);
        }
      } else {
        const cn = String(item.textCn || item.valueCn || '').trim();
        const en = String(item.textEn || item.valueEn || '').trim();
        checkUntranslatedPair(sNum, `R${item.rowIndex}`, 'textCn', 'textEn', cn, en, item.role);
      }
    }
  }

  const missingCasAll = new Set();
  const missingNumsAll = new Set();
  for (const sKey of secSet) {
    const rawSec = context1?.sections?.[sKey] || context1?.sections?.[Number(sKey)] || null;
    if (!rawSec || !Array.isArray(rawSec.rows)) continue;
    const secPrefixRe = new RegExp(`^\\s*${String(sKey).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?:\\.\\d+)?(?!\\d)[.、\\s]+`);
    const srcCellTexts = [];
    for (const r of rawSec.rows) {
      if (r?.rowIndex === 0) continue;
      const rowCells = Array.isArray(r?.cells) ? r.cells : [];
      for (let ci = 0; ci < rowCells.length; ci++) {
        const c = rowCells[ci];
        if (!c?.text) continue;
        const txt = ci === 0
          ? String(c.text).split(/\r?\n/).map((line) => line.replace(secPrefixRe, '')).join('\n')
          : String(c.text);
        srcCellTexts.push(txt);
      }
    }
    if (srcCellTexts.length === 0) continue;
    const dstSec = ctx2Structured.sections?.[sKey] || ctx2Structured.sections?.[Number(sKey)] || { items: [] };
    const secFp = verifyFactFingerprints(srcCellTexts.join('\n'), { sections: { [sKey]: dstSec } });
    for (const cas of (secFp.missingCas || [])) missingCasAll.add(cas);
    for (const num of (secFp.missingNumbers || [])) missingNumsAll.add(num);
  }
  const totalItems = Object.values(ctx2Structured.sections || {}).reduce(
    (acc, sec) => acc + (Array.isArray(sec?.items) ? sec.items.length : 0),
    0
  );
  const existingCasMismatches = Array.isArray(v.casMismatches) ? v.casMismatches : [];
  const mergedCasMismatches = Array.from(new Set([...existingCasMismatches, ...missingCasAll]));
  v.totalItems = totalItems;
  v.casMismatches = mergedCasMismatches;
  v.casMismatchCount = mergedCasMismatches.length;
  v.factFingerprintOk = Boolean(v.factFingerprintOk !== false) && missingCasAll.size === 0 && missingNumsAll.size === 0;
  ctx2Structured.fingerprintCheck = {
    ...(ctx2Structured.fingerprintCheck || {}),
    restructuredSectionsOk: missingCasAll.size === 0 && missingNumsAll.size === 0,
    missingCas: Array.from(missingCasAll),
    missingNumbers: Array.from(missingNumsAll)
  };
  v.untranslatedItems = keptUntranslated;
  v.untranslatedCount = keptUntranslated.length;
  v.needsAgentTranslation = Boolean(v.requiresTranslation) && keptUntranslated.length > 0;
  v.fidelityIssues = keptFidelity;
  v.bilingualFidelityOk = keptFidelity.length === 0;
  v.isValid = v.emptySectionsCount === 0
    && v.totalItems > 0
    && v.factFingerprintOk
    && (!v.requiresTranslation || (v.untranslatedCount === 0 && v.fidelityIssues.length === 0));
}
