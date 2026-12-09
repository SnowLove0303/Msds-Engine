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
import {
  resolveChannelMapEntry,
  resolveChannelUnitPolicy,
  resolveDisallowedScriptRegex,
  findNumericConservationMismatch,
  canonicalizeLocaleCode
} from './channel-symbol-primitives.js';
import { normalizeRoleKey } from './topology-classification-schema.js';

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

const HANZI_SCRIPT_RE = /\p{Script=Han}/u;

function hasCjk(str) {
  return HANZI_SCRIPT_RE.test(String(str || ''));
}

function normalizeTargetSegment(text, targetLang = 'en', { unitFormattingRules = null, userUnitFormattingRules = null } = {}) {
  const s = String(text ?? '');
  if (!s) return s;
  const unitPolicy = resolveChannelUnitPolicy({
    channel: targetLang,
    unitFormattingRules,
    userUnitFormattingRules
  });
  if (unitPolicy.preserveFullwidthPunctuation) {
    return (unitFormattingRules || userUnitFormattingRules)
      ? sanitizeDegreeAndPunctuation(s, {
          channel: targetLang,
          structuralCleanup: false,
          unitFormattingRules,
          userUnitFormattingRules
        })
      : s;
  }
  return (unitFormattingRules || userUnitFormattingRules)
    ? healTargetSpacing(s, { channel: targetLang, unitFormattingRules, userUnitFormattingRules })
    : s;
}

function resolveMultilineTarget(srcText, explicitTgt, {
  runtimeTranslations,
  userTmMap,
  targetLang = 'en',
  unitFormattingRules = null,
  userUnitFormattingRules = null,
  disallowedRe = null
} = {}) {
  const direct = String(explicitTgt || '').trim();
  const normTgt = (s) => normalizeTargetSegment(s, targetLang, { unitFormattingRules, userUnitFormattingRules });
  if (direct && (!disallowedRe || !disallowedRe.test(direct))) {
    return normTgt(direct);
  }
  const src = String(srcText || '').replace(/\r\n?/g, '\n').trim();
  if (!src) return direct || '';

  const whole = resolveTranslationWithPriority({
    sourceText: src,
    targetLang,
    runtimeTranslations,
    userTmMap,
    unitFormattingRules,
    userUnitFormattingRules
  });
  if (whole.status === 'RESOLVED' && whole.text && (!disallowedRe || !disallowedRe.test(whole.text))) {
    return whole.text;
  }

  if (src.includes('\n')) {
    const lines = src.split('\n');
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
      if (r.status === 'RESOLVED' && r.text && (!disallowedRe || !disallowedRe.test(r.text))) {
        return r.text;
      }
      return normTgt(trimmed);
    });
    return resolvedLines.join('\n');
  }

  return direct ? normTgt(direct) : src;
}

function normalizeRestructuredRole(rawRole) {
  const r = String(rawRole || 'SUB_LABEL');
  return r === 'SEQUENCED_LABEL' ? 'SEQ_LABEL' : r;
}

/**
 * Resolve ordered `{ src, tgt }` pair strictly preserving source/target channel directionality.
 * Supports: (1) `isDualEnCnMode` (`source=en, target=en, cnChannel=zh`),
 * (2) `targetLang=zh` (`en->zh`, `ja->zh`), and (3) any `srcLang->tgtLang` (`zh->en`, `zh->ja`, `ja->de`).
 */
function resolveLocalizedPair({
  srcCandidate,
  tgtCandidate,
  sourceLanguage = 'zh',
  targetLang = 'en',
  isDualEnCnMode = false,
  disallowedTgtRe = null,
  trOpts = {},
  reverseZhMap = null
} = {}) {
  const rawSrc = String(srcCandidate ?? '').replace(/\r\n?/g, '\n').trim();
  const rawTgt = String(tgtCandidate ?? '').replace(/\r\n?/g, '\n').trim();
  const baseSrcLang = canonicalizeLocaleCode(sourceLanguage, trOpts?.languageChannelAliases);
  const baseTgtLang = canonicalizeLocaleCode(targetLang, trOpts?.languageChannelAliases);
  const tgtUnitPolicy = resolveChannelUnitPolicy({
    channel: targetLang,
    unitFormattingRules: trOpts.unitFormattingRules,
    userUnitFormattingRules: trOpts.userUnitFormattingRules
  });
  const srcUnitPolicy = resolveChannelUnitPolicy({
    channel: sourceLanguage,
    unitFormattingRules: trOpts.unitFormattingRules,
    userUnitFormattingRules: trOpts.userUnitFormattingRules
  });
  const isReverseCnTarget = tgtUnitPolicy.preserveFullwidthPunctuation && baseSrcLang !== baseTgtLang;
  const normZh = (s, ch = trOpts.cnChannel || targetLang) => (s && (trOpts.unitFormattingRules || trOpts.userUnitFormattingRules))
    ? sanitizeDegreeAndPunctuation(s, {
        channel: ch,
        structuralCleanup: false,
        unitFormattingRules: trOpts.unitFormattingRules,
        userUnitFormattingRules: trOpts.userUnitFormattingRules
      })
    : s;

  if (isDualEnCnMode) {
    const dualDisallowedRe = disallowedTgtRe || HANZI_SCRIPT_RE;
    const finalEn = (rawTgt && !dualDisallowedRe.test(rawTgt))
      ? resolveMultilineTarget(rawTgt, rawTgt, { ...trOpts, targetLang, disallowedRe: dualDisallowedRe })
      : ((!hasCjk(rawSrc) && rawSrc)
          ? resolveMultilineTarget(rawSrc, rawSrc, { ...trOpts, targetLang, disallowedRe: dualDisallowedRe })
          : resolveMultilineTarget(rawSrc, rawTgt, { ...trOpts, targetLang, disallowedRe: dualDisallowedRe }));
    let finalCn = rawSrc;
    if ((!finalCn || !hasCjk(finalCn)) && finalEn) {
      const rev = resolveReverseChineseTranslation({
        sourceText: finalEn,
        runtimeTranslations: trOpts.runtimeTranslations,
        reverseMap: reverseZhMap,
        fallbackCn: rawSrc
      });
      if (rev.text && hasCjk(rev.text)) {
        finalCn = rev.text;
      }
    }
    return { src: finalCn ? normZh(finalCn, trOpts.cnChannel || sourceLanguage) : finalEn, tgt: finalEn };
  }

  if (isReverseCnTarget) {
    const finalSrc = rawSrc
      ? normalizeTargetSegment(rawSrc, sourceLanguage, {
          unitFormattingRules: trOpts.unitFormattingRules,
          userUnitFormattingRules: trOpts.userUnitFormattingRules
        })
      : ((!disallowedTgtRe && rawTgt && !hasCjk(rawTgt)) ? rawTgt : '');
    let finalTgt = rawTgt;
    if ((!finalTgt || !hasCjk(finalTgt)) && finalSrc) {
      const rev = resolveReverseChineseTranslation({
        sourceText: finalSrc,
        runtimeTranslations: trOpts.runtimeTranslations,
        reverseMap: reverseZhMap,
        fallbackCn: rawTgt
      });
      if (rev.text && hasCjk(rev.text)) {
        finalTgt = rev.text;
      } else {
        finalTgt = resolveMultilineTarget(finalSrc, rawTgt, {
          ...trOpts,
          targetLang,
          disallowedRe: disallowedTgtRe
        });
      }
    }
    return {
      src: finalSrc,
      tgt: finalTgt ? normZh(finalTgt, targetLang) : finalSrc
    };
  }

  const finalSrc = srcUnitPolicy.preserveFullwidthPunctuation
    ? normZh(rawSrc, sourceLanguage)
    : rawSrc;
  const finalTgt = resolveMultilineTarget(rawSrc, rawTgt, {
    ...trOpts,
    targetLang,
    disallowedRe: disallowedTgtRe
  });
  return { src: finalSrc, tgt: finalTgt };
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

function capitalizeLangSuffix(lang) {
  const clean = String(lang || '').trim().toLowerCase().split(/[-_]/)[0];
  if (!clean) return '';
  return clean[0].toUpperCase() + clean.slice(1);
}

function discoverFieldSuffixesFromCollection(collections = [], excludeSuffix = '') {
  const found = [];
  for (const list of collections) {
    for (const item of (Array.isArray(list) ? list : [])) {
      if (!item || typeof item !== 'object') continue;
      for (const key of Object.keys(item)) {
        const m = key.match(/^(?:text|label|value|cells)([A-Z][A-Za-z]+)$/);
        if (m && m[1] !== 'Text' && m[1] !== excludeSuffix && !found.includes(m[1])) {
          found.push(m[1]);
        }
      }
    }
  }
  return found;
}

function resolveChannelSuffixes({
  sourceLanguage = 'zh',
  targetLang = 'en',
  cnChannel = null,
  languageFieldSuffixes = null,
  existingItems = [],
  submittedNodes = []
} = {}) {
  const normSrc = String(sourceLanguage || '').trim().toLowerCase();
  const normTgt = String(targetLang || 'en').trim().toLowerCase();
  const normLocal = String(cnChannel || '').trim().toLowerCase();
  const map = (languageFieldSuffixes && typeof languageFieldSuffixes === 'object') ? languageFieldSuffixes : {};
  const tgtSuffix = map[normTgt] || map[normTgt.split(/[-_]/)[0]] || capitalizeLangSuffix(normTgt);
  const discovered = discoverFieldSuffixesFromCollection([existingItems, submittedNodes], tgtSuffix);
  let srcSuffix = null;
  if (normSrc && normSrc !== normTgt) {
    srcSuffix = map[normSrc] || map[normSrc.split(/[-_]/)[0]] || null;
  } else if (normLocal && normLocal !== normTgt) {
    srcSuffix = map[normLocal] || map[normLocal.split(/[-_]/)[0]] || null;
  }
  if (!srcSuffix || srcSuffix === tgtSuffix) {
    srcSuffix = discovered[0]
      || (normLocal && normLocal !== normTgt ? capitalizeLangSuffix(normLocal) : null)
      || (normSrc && normSrc !== normTgt ? capitalizeLangSuffix(normSrc) : null)
      || '';
  }
  return { srcSuffix, tgtSuffix };
}

function pickLocalizedValue(obj, base, preferredSuffix, altKeys = []) {
  if (!obj || typeof obj !== 'object') return undefined;
  if (preferredSuffix && obj[`${base}${preferredSuffix}`] !== undefined) {
    return obj[`${base}${preferredSuffix}`];
  }
  for (const k of altKeys) {
    if (obj[k] !== undefined) return obj[k];
  }
  if (obj[base] !== undefined) return obj[base];
  return undefined;
}

function pickLocalizedText(obj, base, preferredSuffix, fallbackBases = []) {
  const direct = pickLocalizedValue(obj, base, preferredSuffix, fallbackBases);
  if (direct !== undefined) return String(direct ?? '').trim();
  if (!obj || typeof obj !== 'object') return '';
  for (const [k, v] of Object.entries(obj)) {
    if (k.startsWith(base) && /^[A-Z]/.test(k.slice(base.length)) && typeof v === 'string' && v.trim()) {
      return v.trim();
    }
  }
  return '';
}

function pickLocalizedCells(obj, preferredSuffix, fallbackSuffix = '') {
  if (!obj || typeof obj !== 'object') return null;
  if (preferredSuffix && Array.isArray(obj[`cells${preferredSuffix}`])) {
    return obj[`cells${preferredSuffix}`];
  }
  if (Array.isArray(obj.cells)) return obj.cells;
  if (fallbackSuffix && Array.isArray(obj[`cells${fallbackSuffix}`])) {
    return obj[`cells${fallbackSuffix}`];
  }
  return null;
}

function buildExcludedRoleSet(userPolicy = null, extraExcluded = null) {
  const set = new Set(['MIGRATED', 'EXCLUDED']);
  const aliasObj = userPolicy?.roleAliases || null;
  if (aliasObj && typeof aliasObj === 'object') {
    for (const [k, v] of Object.entries(aliasObj)) {
      if (String(v || '').trim().toUpperCase() === 'MIGRATED') {
        set.add(String(k).trim().toUpperCase());
      }
    }
  }
  for (const arr of [userPolicy?.excludedRenderRoles, extraExcluded]) {
    if (Array.isArray(arr)) {
      for (const r of arr) {
        if (r) set.add(String(r).trim().toUpperCase());
      }
    }
  }
  return set;
}

function isMigratedRole(itemOrNode, excludedSet, roleAliases = null) {
  if (!itemOrNode || typeof itemOrNode !== 'object') return false;
  if (itemOrNode.gridType === 'migrated' || itemOrNode.placement?.gridType === 'migrated') return true;
  const rKey = String(itemOrNode.roleParamsKey || itemOrNode.role || '').trim().toUpperCase();
  if (!rKey) return false;
  if (excludedSet.has(rKey)) return true;
  return normalizeRoleKey(rKey, rKey, roleAliases) === 'MIGRATED';
}

function isLegacyOrExplicitMigratedNode(node, migratedExistingByRowIdx, excludedSet, roleAliases, srcSuffix) {
  if (!node || typeof node !== 'object') return false;
  if (isMigratedRole(node, excludedSet, roleAliases)) return true;
  if (node.restructuredByAgent === true) return false;
  const rKey = String(node.roleParamsKey || node.role || '').trim().toUpperCase();
  if (rKey && rKey !== 'VALUE_LINE' && rKey !== 'PLAIN_TEXT') return false;
  const ex = (node.rowIndex !== undefined && node.rowIndex !== null)
    ? migratedExistingByRowIdx.get(String(node.rowIndex))
    : null;
  const exText = normCompactText(pickLocalizedText(ex, 'text', srcSuffix));
  const nodeText = normCompactText(pickLocalizedText(node, 'text', srcSuffix));
  return Boolean(ex && exText && nodeText === exText);
}

function resolveMaterializedSeq({ node, matchedExisting, existingItems, rawRole, rawLabelSrc, rawTextSrc, cleanKey, srcSuffix, tgtSuffix }) {
  if (node.seq === null) return null;
  if (node.seq !== undefined && String(node.seq).trim() !== '') {
    return String(node.seq).trim();
  }
  const rawLabelTgt = pickLocalizedText(node, 'label', tgtSuffix, []) || pickLocalizedText(node, 'text', tgtSuffix, []);
  const srcSeqMatch = (rawLabelSrc || rawTextSrc).match(MULTI_SEQ_PREFIX_RE);
  if (srcSeqMatch) return srcSeqMatch[1];
  if (!rawLabelSrc && rawLabelTgt) {
    const tgtSeqMatch = rawLabelTgt.match(MULTI_SEQ_PREFIX_RE);
    if (tgtSeqMatch) return tgtSeqMatch[1];
  }
  const isSeqRole = rawRole === 'SEQUENCED_LABEL' || rawRole === 'SEQ_LABEL';
  if (!isSeqRole) return null;

  const nodeKeySrc = deriveNormalizedLabelKey(cleanKey || rawLabelSrc || rawTextSrc);
  const nodeKeyTgt = deriveNormalizedLabelKey(pickLocalizedText(node, 'label', tgtSuffix) || pickLocalizedText(node, 'text', tgtSuffix));
  const matchedKeySrc = matchedExisting
    ? deriveNormalizedLabelKey(matchedExisting.cleanKey || pickLocalizedText(matchedExisting, 'label', srcSuffix) || pickLocalizedText(matchedExisting, 'text', srcSuffix))
    : '';
  const matchedKeyTgt = matchedExisting
    ? deriveNormalizedLabelKey(pickLocalizedText(matchedExisting, 'label', tgtSuffix) || pickLocalizedText(matchedExisting, 'text', tgtSuffix))
    : '';

  if (matchedExisting?.seq) {
    if (nodeKeySrc && matchedKeySrc && nodeKeySrc === matchedKeySrc) {
      return matchedExisting.seq;
    }
    if (!nodeKeySrc && nodeKeyTgt && matchedKeyTgt && nodeKeyTgt === matchedKeyTgt) {
      return matchedExisting.seq;
    }
  }
  if (nodeKeySrc) {
    const uniqueSrcMatches = existingItems.filter(
      (e) => e && e.seq && deriveNormalizedLabelKey(e.cleanKey || pickLocalizedText(e, 'label', srcSuffix) || pickLocalizedText(e, 'text', srcSuffix)) === nodeKeySrc
    );
    if (uniqueSrcMatches.length === 1) return uniqueSrcMatches[0].seq;
  } else if (nodeKeyTgt) {
    const uniqueTgtMatches = existingItems.filter(
      (e) => e && e.seq && deriveNormalizedLabelKey(pickLocalizedText(e, 'label', tgtSuffix) || pickLocalizedText(e, 'text', tgtSuffix)) === nodeKeyTgt
    );
    if (uniqueTgtMatches.length === 1) return uniqueTgtMatches[0].seq;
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
  activeSubmission = null,
  sourceLanguage = 'zh',
  targetLang = 'en',
  cnChannel = null,
  userPolicy = null
} = {}) {
  if (!Array.isArray(unifiedNodes) || unifiedNodes.length === 0) return false;
  const explicitList = Array.isArray(activeSubmission?.restructuredSections)
    ? activeSubmission.restructuredSections.map((x) => String(x))
    : [];
  if (explicitList.includes(String(sectionKey))) return true;
  if (unifiedNodes.some((n) => n?.restructuredByAgent === true)) return true;

  const nonFwNodes = unifiedNodes.filter((n) => n && n.lineIndex == null);
  if (nonFwNodes.length === 0) return false;

  const policy = userPolicy || activeSubmission?.userPolicy || null;
  const roleAliases = policy?.roleAliases || null;
  const excludedSet = buildExcludedRoleSet(policy);
  const { srcSuffix, tgtSuffix } = resolveChannelSuffixes({
    sourceLanguage,
    targetLang,
    cnChannel,
    languageFieldSuffixes: policy?.languageFieldSuffixes || activeSubmission?.languageFieldSuffixes,
    existingItems,
    submittedNodes: nonFwNodes
  });

  const migratedExistingByRowIdx = new Map();
  for (const ex of existingItems) {
    if (isMigratedRole(ex, excludedSet, roleAliases) && ex.rowIndex !== undefined && ex.rowIndex !== null) {
      migratedExistingByRowIdx.set(String(ex.rowIndex), ex);
    }
  }
  const existingBodyCount = existingItems.filter(
    (i) => i && i.role !== 'SECTION_HEADER' && !isMigratedRole(i, excludedSet, roleAliases)
  ).length;
  const submittedBodyCount = nonFwNodes.filter(
    (n) => (n.roleParamsKey || n.role) !== 'SECTION_HEADER'
      && !isLegacyOrExplicitMigratedNode(n, migratedExistingByRowIdx, excludedSet, roleAliases, srcSuffix)
  ).length;
  if (submittedBodyCount > 0 && submittedBodyCount !== existingBodyCount) return true;

  const hasCjkInList = (arr) => (arr || []).some((x) => hasCjk(x));
  const hasAnyMultiCells = (i) => Boolean(pickLocalizedCells(i, srcSuffix, tgtSuffix) || pickLocalizedCells(i, tgtSuffix, srcSuffix));
  const multiSigOf = (list, useTgtOnly = false) => list
    .filter((i) => i && hasAnyMultiCells(i))
    .map((i) => {
      const tgtArr = pickLocalizedCells(i, tgtSuffix) || [];
      const tgtPart = tgtArr.map((c) => String(c ?? '').replace(/＞/g, '>').replace(/＜/g, '<').replace(/（/g, '(').replace(/）/g, ')').trim()).join('\u001f');
      if (useTgtOnly) return tgtPart;
      const srcArr = pickLocalizedCells(i, srcSuffix) || [];
      const srcPart = srcArr.map((c) => String(c ?? '').trim()).join('\u001f');
      return `${srcPart}||${tgtPart}`;
    })
    .join('\u001e');
  const submittedMultiNodes = nonFwNodes.filter(hasAnyMultiCells);
  const existingMultiItems = existingItems.filter(hasAnyMultiCells);
  const isUntouchedPreTranslationMulti = submittedMultiNodes.length > 0
    && submittedMultiNodes.length === existingMultiItems.length
    && existingMultiItems.every((i) => (pickLocalizedCells(i, tgtSuffix) || []).length > 0)
    && submittedMultiNodes.every((n) => (pickLocalizedCells(n, tgtSuffix) || []).length > 0)
    && multiSigOf(submittedMultiNodes, true) === multiSigOf(existingMultiItems, true)
    && submittedMultiNodes.some((n, idx) => !hasCjkInList(pickLocalizedCells(n, srcSuffix)) && hasCjkInList(pickLocalizedCells(existingMultiItems[idx], srcSuffix)));
  const existingMultiSig = multiSigOf(existingMultiItems, false);
  const submittedMultiSig = multiSigOf(submittedMultiNodes, false);
  if (submittedMultiSig && submittedMultiSig !== existingMultiSig && !isUntouchedPreTranslationMulti) {
    return true;
  }

  if (nonFwNodes.some((n) => (
    (n.roleParamsKey || n.role) !== 'SECTION_HEADER'
    && (
      pickLocalizedValue(n, 'label', srcSuffix) !== undefined
      || pickLocalizedValue(n, 'value', srcSuffix) !== undefined
      || Boolean(n.placement?.gridType)
    )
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
  activeSubmission = null,
  sourceLanguage = 'zh',
  targetLang = 'en',
  cnChannel = null,
  userPolicy = null
} = {}) {
  if (hasFullWidthItem && Array.isArray(fwSubNodes) && fwSubNodes.length > 0) return false;
  const rowRestructured = isRowSectionRestructuredByAgent({
    sectionKey,
    existingItems,
    unifiedNodes,
    activeSubmission,
    sourceLanguage,
    targetLang,
    cnChannel,
    userPolicy
  });
  if (!hasFullWidthItem) return rowRestructured;

  const nonFwNodes = (Array.isArray(unifiedNodes) ? unifiedNodes : []).filter((n) => n && n.lineIndex == null);
  const hasBodyRow = nonFwNodes.some((n) => {
    if (!n || (n.roleParamsKey || n.role) === 'SECTION_HEADER') return false;
    return hasStructuredBodyRowPayload(n)
      || Object.keys(n).some((k) => /^(?:cells|label|value)[A-Z]/.test(k));
  });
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
  cnChannel = null,
  multiColRoleClassifier = null,
  userPolicy = null
} = {}) {
  const roleAliases = userPolicy?.roleAliases || null;
  const excludedSet = buildExcludedRoleSet(userPolicy);
  const { srcSuffix, tgtSuffix } = resolveChannelSuffixes({
    sourceLanguage,
    targetLang,
    cnChannel,
    languageFieldSuffixes: userPolicy?.languageFieldSuffixes,
    existingItems,
    submittedNodes
  });
  const cellsSrcKey = `cells${srcSuffix}`;
  const cellsTgtKey = `cells${tgtSuffix}`;
  const textSrcKey = `text${srcSuffix}`;
  const textTgtKey = `text${tgtSuffix}`;
  const labelSrcKey = `label${srcSuffix}`;
  const labelTgtKey = `label${tgtSuffix}`;
  const valueSrcKey = `value${srcSuffix}`;
  const valueTgtKey = `value${tgtSuffix}`;

  const existingHeader = existingItems.find((i) => i?.role === 'SECTION_HEADER') || null;
  const existingByRowIdx = new Map();
  const migratedExistingByRowIdx = new Map();
  for (const ex of existingItems) {
    if (ex && ex.rowIndex !== undefined && ex.rowIndex !== null) {
      existingByRowIdx.set(String(ex.rowIndex), ex);
      if (isMigratedRole(ex, excludedSet, roleAliases)) {
        migratedExistingByRowIdx.set(String(ex.rowIndex), ex);
      }
    }
  }
  const langAliases = userPolicy?.languageChannelAliases || null;
  const baseSrcLang = canonicalizeLocaleCode(sourceLanguage, langAliases);
  const baseTgtLang = canonicalizeLocaleCode(targetLang, langAliases);
  const isDualEnCnMode = baseSrcLang === 'en' && baseTgtLang === 'en' && srcSuffix !== tgtSuffix;
  const disallowedTgtRe = resolveDisallowedScriptRegex(targetLang, userPolicy?.scriptConstraints || null);
  const trOpts = {
    runtimeTranslations,
    userTmMap,
    targetLang,
    unitFormattingRules,
    userUnitFormattingRules,
    languageChannelAliases: userPolicy?.languageChannelAliases || null,
    cnChannel: cnChannel || (sourceLanguage && sourceLanguage !== targetLang ? sourceLanguage : 'zh')
  };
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
      const nodeHdrSrc = pickLocalizedText(node, 'text', srcSuffix, []);
      const existHdrSrc = pickLocalizedText(existingHeader, 'text', srcSuffix, []);
      const preferredHdrSrc = (isDualEnCnMode && !hasCjk(nodeHdrSrc) && hasCjk(existHdrSrc))
        ? existHdrSrc
        : (nodeHdrSrc || existHdrSrc);
      const preferredHdrTgt = String(
        pickLocalizedText(node, 'text', tgtSuffix, [])
        || pickLocalizedText(existingHeader, 'text', tgtSuffix, [])
        || (isDualEnCnMode && !hasCjk(nodeHdrSrc) ? nodeHdrSrc : '')
      ).trim();
      const resolvedHdr = resolveLocalizedPair({
        srcCandidate: preferredHdrSrc,
        tgtCandidate: preferredHdrTgt,
        sourceLanguage,
        targetLang,
        isDualEnCnMode,
        disallowedTgtRe,
        trOpts,
        reverseZhMap
      });
      result.push({
        ...(existingHeader || {}),
        rowIndex: 0,
        role: 'SECTION_HEADER',
        bold: true,
        [textSrcKey]: resolvedHdr.src,
        [textTgtKey]: resolvedHdr.tgt,
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1' }
      });
      nextRowIdx = Math.max(nextRowIdx, result.length);
      continue;
    }

    const nodeSrcCells = pickLocalizedCells(node, srcSuffix, null);
    const nodeTgtCells = pickLocalizedCells(node, tgtSuffix, null);
    if ((Array.isArray(nodeSrcCells) && nodeSrcCells.length >= 3) || (Array.isArray(nodeTgtCells) && nodeTgtCells.length >= 3)) {
      const matchedMultiExisting = (node.rowIndex !== undefined && node.rowIndex !== null)
        ? existingByRowIdx.get(String(node.rowIndex)) || null
        : null;
      const rawCellsSrc = Array.isArray(nodeSrcCells)
        ? nodeSrcCells.map((c) => String(c ?? '').trim())
        : nodeTgtCells.map((c) => String(c ?? '').trim());
      const existTgtCells = pickLocalizedCells(matchedMultiExisting, tgtSuffix, null) || [];
      const rawCellsTgt = Array.isArray(nodeTgtCells) && nodeTgtCells.length === rawCellsSrc.length
        ? nodeTgtCells.map((c) => String(c ?? '').trim())
        : rawCellsSrc.map((_, ci) => String(existTgtCells[ci] ?? '').trim());
      const existSrcCells = pickLocalizedCells(matchedMultiExisting, srcSuffix, null) || [];
      const cellsSrc = [];
      const cellsTgt = [];
      for (let ci = 0; ci < rawCellsSrc.length; ci++) {
        const srcCand = (isDualEnCnMode && !hasCjk(rawCellsSrc[ci]) && hasCjk(existSrcCells[ci]))
          ? String(existSrcCells[ci]).trim()
          : rawCellsSrc[ci];
        const pair = resolveLocalizedPair({
          srcCandidate: srcCand,
          tgtCandidate: rawCellsTgt[ci],
          sourceLanguage,
          targetLang,
          isDualEnCnMode,
          disallowedTgtRe,
          trOpts,
          reverseZhMap
        });
        cellsSrc.push(pair.src);
        cellsTgt.push(pair.tgt);
      }
      const multiJoined = `${cellsSrc.join(' ')} ${cellsTgt.join(' ')}`;
      const classifier = multiColRoleClassifier || userPolicy?.multiColRoleClassifier || null;
      const canonMultiRole = normalizeRoleKey(rawRole, rawRole, roleAliases);
      let normalizedMultiRole = role;
      if (rawRole === 'DATA_ROW' || canonMultiRole === 'DATA_ROW') {
        if (classifier?.componentPattern) {
          const compRe = new RegExp(String(classifier.componentPattern));
          normalizedMultiRole = compRe.test(multiJoined)
            ? (classifier.componentRole || rawRole)
            : (classifier.defaultDataRole || 'DATA_ROW');
        } else {
          normalizedMultiRole = rawRole;
        }
      }
      result.push({
        rowIndex: nextRowIdx++,
        role: normalizedMultiRole,
        roleParamsKey: rawRole,
        bold: normalizedMultiRole === 'TABLE_HEADER' || Boolean(node.boldLabel),
        [cellsSrcKey]: cellsSrc,
        [cellsTgtKey]: cellsTgt,
        hierarchyLevel: Number.isFinite(Number(node.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
        placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols: cellsSrc.map((_, ci) => ci) }
      });
      continue;
    }

    if (isLegacyOrExplicitMigratedNode(node, migratedExistingByRowIdx, excludedSet, roleAliases, srcSuffix)) {
      const matchedMig = (node.rowIndex !== undefined && node.rowIndex !== null)
        ? migratedExistingByRowIdx.get(String(node.rowIndex)) || null
        : null;
      const preservedMigRole = isMigratedRole(node, excludedSet, roleAliases)
        ? (node.roleParamsKey || node.role || matchedMig?.role || 'MIGRATED')
        : (matchedMig?.role || 'MIGRATED');
      result.push({
        ...(matchedMig || {}),
        rowIndex: node.rowIndex ?? matchedMig?.rowIndex ?? nextRowIdx++,
        role: preservedMigRole,
        bold: false,
        [textSrcKey]: String(pickLocalizedValue(node, 'text', srcSuffix) ?? pickLocalizedValue(matchedMig, 'text', srcSuffix) ?? '')
      });
      continue;
    }

    const rawLabelSrc = pickLocalizedText(node, 'label', srcSuffix, ['labelText']);
    const rawValueSrc = pickLocalizedText(node, 'value', srcSuffix, ['valueText']);
    const rawLabelTgt = pickLocalizedText(node, 'label', tgtSuffix, []);
    const rawValueTgt = pickLocalizedText(node, 'value', tgtSuffix, []);
    const directTextSrc = pickLocalizedValue(node, 'text', srcSuffix);
    const rawTextSrc = String(
      directTextSrc !== undefined
        ? directTextSrc
        : (rawLabelSrc && rawValueSrc ? `${rawLabelSrc} ${rawValueSrc}` : (rawLabelSrc || rawValueSrc))
    ).trim();
    const explicitGrid = node.placement?.gridType || node.gridType || '';
    const isExplicitTwoCol = explicitGrid === '2_COL_KV' || explicitGrid === 'kv';
    const isExplicitMerged = explicitGrid === '1_COL_MERGED' || explicitGrid === 'full_width';
    const isTwoCol = isExplicitTwoCol
      || (!isExplicitMerged && !MERGED_ONLY_ROLES.has(rawRole) && !MERGED_ONLY_ROLES.has(role) && Boolean(rawLabelSrc || rawLabelTgt) && (
        pickLocalizedValue(node, 'value', srcSuffix, ['valueText']) !== undefined
        || pickLocalizedValue(node, 'value', tgtSuffix) !== undefined
      ));

    const cleanKey = (rawLabelSrc || rawTextSrc)
      .replace(/^\d+(?:\.\d+)+[\s\t]*/, '')
      .replace(/[：:\s]/g, '');

    const rawMatchedExisting = (node.rowIndex !== undefined && node.rowIndex !== null)
      ? existingByRowIdx.get(String(node.rowIndex)) || null
      : null;
    const nodeKeyNorm = deriveNormalizedLabelKey(cleanKey || rawLabelSrc || rawTextSrc || rawLabelTgt || pickLocalizedText(node, 'text', tgtSuffix, []));
    const exKeyNorm = rawMatchedExisting
      ? deriveNormalizedLabelKey(
          rawMatchedExisting.cleanKey
          || pickLocalizedText(rawMatchedExisting, 'label', srcSuffix)
          || pickLocalizedText(rawMatchedExisting, 'text', srcSuffix)
          || pickLocalizedText(rawMatchedExisting, 'label', tgtSuffix)
          || pickLocalizedText(rawMatchedExisting, 'text', tgtSuffix)
        )
      : '';
    const matchedExisting = (rawMatchedExisting && (!nodeKeyNorm || !exKeyNorm || nodeKeyNorm === exKeyNorm))
      ? rawMatchedExisting
      : null;
    const seq = resolveMaterializedSeq({
      node,
      matchedExisting: rawMatchedExisting,
      existingItems,
      rawRole,
      rawLabelSrc,
      rawTextSrc,
      cleanKey,
      srcSuffix,
      tgtSuffix
    });
    if (isTwoCol) {
      const lblPair = resolveLocalizedPair({
        srcCandidate: rawLabelSrc,
        tgtCandidate: pickLocalizedValue(node, 'label', tgtSuffix) ?? pickLocalizedValue(matchedExisting, 'label', tgtSuffix),
        sourceLanguage,
        targetLang,
        isDualEnCnMode,
        disallowedTgtRe,
        trOpts,
        reverseZhMap
      });
      const valPair = resolveLocalizedPair({
        srcCandidate: rawValueSrc,
        tgtCandidate: pickLocalizedValue(node, 'value', tgtSuffix) ?? pickLocalizedValue(matchedExisting, 'value', tgtSuffix),
        sourceLanguage,
        targetLang,
        isDualEnCnMode,
        disallowedTgtRe,
        trOpts,
        reverseZhMap
      });
      result.push({
        rowIndex: nextRowIdx++,
        role,
        roleParamsKey: rawRole,
        seq,
        [labelSrcKey]: lblPair.src,
        cleanKey,
        [valueSrcKey]: valPair.src,
        [textSrcKey]: [lblPair.src, valPair.src].filter(Boolean).join(' ') || rawTextSrc,
        [labelTgtKey]: lblPair.tgt,
        [valueTgtKey]: valPair.tgt,
        [textTgtKey]: [lblPair.tgt, valPair.tgt].filter(Boolean).join(' '),
        boldLabel: node.boldLabel !== undefined ? Boolean(node.boldLabel) : true,
        boldValue: node.boldValue !== undefined ? Boolean(node.boldValue) : false,
        hierarchyLevel: Number.isFinite(Number(node.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
        placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
      });
    } else {
      const mergedTgtFallback = [rawLabelTgt, rawValueTgt].filter(Boolean).join(' ') || undefined;
      const txtPair = resolveLocalizedPair({
        srcCandidate: rawTextSrc,
        tgtCandidate: pickLocalizedValue(node, 'text', tgtSuffix) ?? mergedTgtFallback,
        sourceLanguage,
        targetLang,
        isDualEnCnMode,
        disallowedTgtRe,
        trOpts,
        reverseZhMap
      });
      const lblPair = rawLabelSrc
        ? resolveLocalizedPair({ srcCandidate: rawLabelSrc, tgtCandidate: pickLocalizedValue(node, 'label', tgtSuffix), sourceLanguage, targetLang, isDualEnCnMode, disallowedTgtRe, trOpts, reverseZhMap })
        : { src: '', tgt: '' };
      const valPair = rawValueSrc
        ? resolveLocalizedPair({ srcCandidate: rawValueSrc, tgtCandidate: pickLocalizedValue(node, 'value', tgtSuffix), sourceLanguage, targetLang, isDualEnCnMode, disallowedTgtRe, trOpts, reverseZhMap })
        : { src: '', tgt: '' };
      result.push({
        rowIndex: nextRowIdx++,
        role,
        roleParamsKey: rawRole,
        seq,
        [labelSrcKey]: lblPair.src,
        cleanKey,
        [valueSrcKey]: valPair.src,
        [textSrcKey]: txtPair.src,
        ...(lblPair.tgt ? { [labelTgtKey]: lblPair.tgt } : {}),
        ...(valPair.tgt ? { [valueTgtKey]: valPair.tgt } : {}),
        [textTgtKey]: txtPair.tgt,
        boldLabel: node.boldLabel !== undefined ? Boolean(node.boldLabel) : (DEFAULT_BOLD_LABEL_ROLES.has(rawRole) || DEFAULT_BOLD_LABEL_ROLES.has(role)),
        boldValue: Boolean(node.boldValue),
        hierarchyLevel: Number.isFinite(Number(node.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1' }
      });
    }
  }

  return result;
}

/**
 * 在 Agent 结构重组后刷新 ctx2Structured 的验证门禁状态（翻译零中文残留 + 双向保真 + 事实指纹守恒）
 */
export function refreshValidationAfterRestructure(ctx2Structured, context1, restructuredSectionKeys = [], options = {}) {
  if (!ctx2Structured?.validation || !ctx2Structured?.sections || restructuredSectionKeys.length === 0) {
    return;
  }
  const secSet = new Set(restructuredSectionKeys.map((k) => String(k)));
  const v = ctx2Structured.validation;
  const keptUntranslated = (v.untranslatedItems || []).filter((u) => !secSet.has(String(u.sectionNumber)));
  const keptFidelity = (v.fidelityIssues || []).filter((f) => !secSet.has(String(f.sectionNumber)));
  const keptNumericMismatches = (v.numericMismatches || []).filter((m) => !secSet.has(String(m?.sectionNumber ?? '')));
  const sentenceRules = options?.sentenceTranslationRules || ctx2Structured?.sentenceTranslationRules || null;
  const unitRules = options?.unitFormattingRules || ctx2Structured?.unitFormattingRules || null;
  const unitTokens = options?.unitTokens || unitRules?.unitTokens || null;
  const policy = options?.userPolicy || ctx2Structured?.userPolicy || null;
  const roleAliases = policy?.roleAliases || options?.roleAliases || null;
  const langAliases = policy?.languageChannelAliases || ctx2Structured?.languageChannelAliases || options?.languageChannelAliases || null;
  const scriptConstraints = policy?.scriptConstraints || ctx2Structured?.scriptConstraints || options?.scriptConstraints || null;
  const excludedSet = buildExcludedRoleSet(policy, options?.excludedRenderRoles || ctx2Structured?.excludedRenderRoles);

  const srcLang = ctx2Structured.sourceLanguage || v.sourceLanguage || 'zh';
  const tgtLang = ctx2Structured.targetLang || v.targetLang || 'en';
  const baseSrcLang = canonicalizeLocaleCode(srcLang, langAliases);
  const baseTgtLang = canonicalizeLocaleCode(tgtLang, langAliases);
  const { srcSuffix, tgtSuffix } = resolveChannelSuffixes({
    sourceLanguage: srcLang,
    targetLang: tgtLang,
    cnChannel: options?.cnChannel || null,
    languageFieldSuffixes: policy?.languageFieldSuffixes || ctx2Structured?.languageFieldSuffixes,
    existingItems: Array.from(secSet).flatMap((k) => ctx2Structured.sections?.[k]?.items || ctx2Structured.sections?.[Number(k)]?.items || [])
  });
  const isDualEnCnMode = baseSrcLang === baseTgtLang && srcSuffix !== tgtSuffix;
  const langFieldSuffixMap = policy?.languageFieldSuffixes || ctx2Structured?.languageFieldSuffixes || null;
  const resolveLocaleForSuffix = (suffix, fallbackLang) => {
    if (suffix && langFieldSuffixMap && typeof langFieldSuffixMap === 'object') {
      const hit = Object.entries(langFieldSuffixMap).find(([, sfx]) => sfx === suffix);
      if (hit?.[0]) return canonicalizeLocaleCode(hit[0], langAliases);
    }
    return canonicalizeLocaleCode(fallbackLang, langAliases);
  };
  const fidelitySrcLang = isDualEnCnMode ? resolveLocaleForSuffix(srcSuffix, options?.cnChannel || srcLang) : srcLang;
  const fidelityTgtLang = isDualEnCnMode ? resolveLocaleForSuffix(tgtSuffix, tgtLang) : tgtLang;
  const tgtUnitPol = resolveChannelUnitPolicy({ channel: fidelityTgtLang, unitFormattingRules: unitRules });
  const isReverseCnTarget = !isDualEnCnMode && (tgtSuffix === 'Cn' || tgtUnitPol.preserveFullwidthPunctuation) && baseSrcLang !== baseTgtLang;
  const tgtDisallowedRe = resolveDisallowedScriptRegex(fidelityTgtLang, scriptConstraints);
  const fidelityOpts = {
    ...(sentenceRules ? { sentenceTranslationRules: sentenceRules } : {}),
    ...(unitTokens ? { unitTokens } : {}),
    ...(sentenceRules?.negationRules ? { negationRules: sentenceRules.negationRules } : {}),
    ...(fidelityTgtLang ? { targetLanguage: fidelityTgtLang } : {}),
    ...(fidelitySrcLang ? { sourceLanguage: fidelitySrcLang } : {}),
    ...(tgtDisallowedRe !== null ? { disallowedTargetScriptRe: tgtDisallowedRe } : {}),
    ...(scriptConstraints ? { scriptConstraints } : {}),
    ...(langAliases ? { languageChannelAliases: langAliases } : {})
  };
  const cellsSrcKey = `cells${srcSuffix}`;
  const cellsTgtKey = `cells${tgtSuffix}`;
  const textSrcKey = `text${srcSuffix}`;
  const textTgtKey = `text${tgtSuffix}`;
  const labelSrcKey = `label${srcSuffix}`;
  const labelTgtKey = `label${tgtSuffix}`;
  const valueSrcKey = `value${srcSuffix}`;
  const valueTgtKey = `value${tgtSuffix}`;

  const collectNumericGap = (sNum, slot, fieldTgt, srcText, tgtText) => {
    const missingNumber = findNumericConservationMismatch({ srcText, tgtText });
    if (missingNumber) {
      keptNumericMismatches.push({ sectionNumber: sNum, rowIndex: slot, field: fieldTgt, missingNumber, cnSource: srcText, currentEn: tgtText });
    }
  };

  const checkUntranslatedPair = (sNum, slot, fieldSrc, fieldTgt, srcVal, tgtVal, role) => {
    if (isDualEnCnMode) {
      if (v.requiresTranslation && isTranslatableProseForReverseZh(srcVal, { unitTokens, unitFormattingRules: unitRules })) {
        keptUntranslated.push({ sectionNumber: sNum, slot, field: fieldSrc, missingLang: baseSrcLang, srcSource: tgtVal, enSource: tgtVal, [fieldSrc]: srcVal, currentEn: tgtVal });
      } else if (v.requiresTranslation && hasCjk(srcVal) && tgtVal) {
        collectNumericGap(sNum, slot, fieldSrc, tgtVal, srcVal);
        for (const iss of auditBilingualSegmentFidelity(srcVal, tgtVal, fidelityOpts).issues) {
          keptFidelity.push({ sectionNumber: sNum, slotId: slot, role, ...iss, cnSource: srcVal, currentEn: tgtVal });
        }
      }
      return;
    }
    if (isReverseCnTarget) {
      if (srcVal && v.requiresTranslation) {
        if (!tgtVal || isTranslatableProseForReverseZh(tgtVal, { unitTokens, unitFormattingRules: unitRules })) {
          keptUntranslated.push({ sectionNumber: sNum, slot, field: fieldTgt, missingLang: baseTgtLang, srcSource: srcVal, enSource: srcVal, [fieldTgt]: tgtVal, currentSrc: srcVal });
        } else {
          collectNumericGap(sNum, slot, fieldTgt, srcVal, tgtVal);
          for (const iss of auditBilingualSegmentFidelity(tgtVal, srcVal, {
            ...fidelityOpts,
            sourceLanguage: tgtLang,
            targetLanguage: srcLang,
            disallowedTargetScriptRe: null
          }).issues) {
            keptFidelity.push({ sectionNumber: sNum, slotId: slot, role, ...iss, cnSource: tgtVal, currentEn: srcVal });
          }
        }
      }
      return;
    }
    if (srcVal && v.requiresTranslation) {
      if (!tgtVal || (tgtDisallowedRe && tgtDisallowedRe.test(tgtVal))) {
        keptUntranslated.push({ sectionNumber: sNum, slot, field: fieldTgt, cnSource: srcVal, currentEn: tgtVal });
      } else {
        collectNumericGap(sNum, slot, fieldTgt, srcVal, tgtVal);
      }
      for (const iss of auditBilingualSegmentFidelity(srcVal, tgtVal, fidelityOpts).issues) {
        keptFidelity.push({ sectionNumber: sNum, slotId: slot, role, ...iss, cnSource: srcVal, currentEn: tgtVal });
      }
    }
  };

  for (const sKey of secSet) {
    const sNum = Number(sKey);
    const items = ctx2Structured.sections?.[sKey]?.items || ctx2Structured.sections?.[sNum]?.items || [];
    for (const item of items) {
      if (!item || item.role === 'SECTION_HEADER' || isMigratedRole(item, excludedSet, roleAliases)) continue;
      if (item.role === 'FULL_WIDTH_STRUCTURED') {
        for (const sub of (item.lines || [])) {
          const srcVal = pickLocalizedText(sub, 'text', srcSuffix);
          const tgtVal = pickLocalizedText(sub, 'text', tgtSuffix);
          checkUntranslatedPair(sNum, `L${sub.lineIndex}`, textSrcKey, textTgtKey, srcVal, tgtVal, item.role);
        }
      } else if (
        item.placement?.gridType === 'MULTI_COL_TABLE'
        || item.placement?.gridType === '3_COL_TABLE'
        || (Array.isArray(pickLocalizedCells(item, srcSuffix)) && pickLocalizedCells(item, srcSuffix).length >= 3)
      ) {
        const srcArr = pickLocalizedCells(item, srcSuffix) || [];
        const tgtArr = pickLocalizedCells(item, tgtSuffix) || [];
        const len = Math.max(srcArr.length, tgtArr.length);
        for (let ci = 0; ci < len; ci++) {
          const srcVal = String(srcArr[ci] || '').trim();
          const tgtVal = String(tgtArr[ci] || '').trim();
          checkUntranslatedPair(sNum, `R${item.rowIndex}C${ci}`, `${cellsSrcKey}[${ci}]`, `${cellsTgtKey}[${ci}]`, srcVal, tgtVal, item.role);
        }
      } else if (item.placement?.gridType === '2_COL_KV') {
        const pairs = [
          { fieldSrc: labelSrcKey, fieldTgt: labelTgtKey, slotId: `R${item.rowIndex}.lbl`, srcVal: pickLocalizedText(item, 'label', srcSuffix), tgtVal: pickLocalizedText(item, 'label', tgtSuffix) },
          { fieldSrc: valueSrcKey, fieldTgt: valueTgtKey, slotId: `R${item.rowIndex}.val`, srcVal: pickLocalizedText(item, 'value', srcSuffix), tgtVal: pickLocalizedText(item, 'value', tgtSuffix) }
        ];
        for (const p of pairs) {
          checkUntranslatedPair(sNum, p.slotId, p.fieldSrc, p.fieldTgt, p.srcVal, p.tgtVal, item.role);
        }
      } else {
        const srcVal = pickLocalizedText(item, 'text', srcSuffix) || pickLocalizedText(item, 'value', srcSuffix);
        const tgtVal = pickLocalizedText(item, 'text', tgtSuffix) || pickLocalizedText(item, 'value', tgtSuffix);
        checkUntranslatedPair(sNum, `R${item.rowIndex}`, textSrcKey, textTgtKey, srcVal, tgtVal, item.role);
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
    const hasMigratedOut = Array.isArray(dstSec.items) && dstSec.items.some((it) => isMigratedRole(it, excludedSet, roleAliases));
    const fpTarget = hasMigratedOut
      ? { sections: ctx2Structured.sections }
      : { sections: { [sKey]: dstSec } };
    const secFp = verifyFactFingerprints(srcCellTexts.join('\n'), fpTarget, {
      roleAliases,
      excludedRenderRoles: Array.from(excludedSet),
      sourceLanguage: srcLang,
      languageFieldSuffixes: policy?.languageFieldSuffixes || ctx2Structured?.languageFieldSuffixes,
      languageChannelAliases: langAliases
    });
    for (const cas of (secFp.missingCas || [])) missingCasAll.add(cas);
    for (const num of (secFp.missingNumbers || [])) missingNumsAll.add(num);
  }
  const totalItems = Object.values(ctx2Structured.sections || {}).reduce(
    (acc, sec) => acc + (Array.isArray(sec?.items) ? sec.items.length : 0),
    0
  );
  const existingCasMismatches = [];
  if (Array.isArray(v.casMismatches) && v.casMismatches.length > 0) {
    const nonRestructuredCas = new Set();
    for (const [k, rawSec] of Object.entries(context1?.sections || {})) {
      if (secSet.has(String(k))) continue;
      const dstSec = ctx2Structured.sections?.[k] || ctx2Structured.sections?.[Number(k)] || { items: [] };
      const secOtherFp = verifyFactFingerprints(rawSec, { sections: { [k]: dstSec } }, {
        roleAliases,
        excludedRenderRoles: Array.from(excludedSet),
        sourceLanguage: srcLang,
        languageFieldSuffixes: policy?.languageFieldSuffixes || ctx2Structured?.languageFieldSuffixes,
        languageChannelAliases: langAliases
      });
      for (const cas of (secOtherFp.missingCas || [])) nonRestructuredCas.add(cas);
    }
    for (const cas of v.casMismatches) {
      if (cas && nonRestructuredCas.has(cas)) existingCasMismatches.push(cas);
    }
  }
  const mergedCasMismatches = Array.from(new Set([...existingCasMismatches, ...missingCasAll]));
  v.totalItems = totalItems;
  v.numericMismatches = keptNumericMismatches;
  v.numericMismatchCount = keptNumericMismatches.length;
  v.casMismatches = mergedCasMismatches;
  v.casMismatchCount = mergedCasMismatches.length;
  v.factFingerprintOk = keptNumericMismatches.length === 0 && mergedCasMismatches.length === 0 && missingNumsAll.size === 0;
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
