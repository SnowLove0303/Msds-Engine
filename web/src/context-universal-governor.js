/**
 * L2 纯通用 Context2 内容治理内核 (context-universal-governor.js)
 *
 * 最高架构铁律（User-Data-Only Mutation & Generality Proof Gate）：
 * 1. 本模块严禁包含任何具体企业名、产品型号、静态业务词典或单模板特判；
 * 2. 真实任务执行中的映射、词库、字段改写与策略变动，一律写入 L1 user_config.db；
 * 3. 未经过跨源无关性与多样本通用性证明，禁止直接修改本模块（受 LINT-CTX2-PURE-01 守卫）。
 */

import { verifySentenceCountFidelity } from './sentence-translator.js';
import { normalizeRoleKey } from './topology-classification-schema.js';
import { verifyL1GuidanceReceipt } from './agent-handshake-protocol.js';
import {
  stitchSoftWrappedOutlineLines,
  prunePreParentDuplicateStems,
  prunePromotedParentEmptyValues,
  parseOutlineKv,
  normalizeHeadingStem,
  consolidateOutlineNoteBlocks,
  buildOutlineGroupHierarchyHints,
  resolveDeclaredNestedGroupLevel,
  hasOrphanIndentedChildBeforeParent,
  findUnbackedUserRulingClaim,
  scanAdvisoryPolicies
} from './outline-parity-primitives.js';
import {
  buildUnitSpacingRegex,
  applyDeclarativeUnitNormalizations,
  resolveChannelUnitPolicy
} from './channel-symbol-primitives.js';

export { normalizeHeadingStem, consolidateOutlineNoteBlocks, buildOutlineGroupHierarchyHints };

export function cloneFactImmutable(fact) {
  if (!fact || typeof fact !== 'object') {
    throw new Error('[UNIVERSAL GOVERNOR] 输入的源事实对象为空或非法');
  }
  return JSON.parse(JSON.stringify(fact));
}

export const DEFAULT_PHYSICAL_UNIT_TOKENS = Object.freeze([]);

function applyCommonStructuralPunctuationCleanup(text) {
  return String(text || '')
    .replace(/^(\d+\.\d+)([^\s\d.])/gm, '$1 $2')
    .replace(/\(\s+/g, '(')
    .replace(/\s+\)/g, ')')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function applySafeTargetSentenceSpacing(text) {
  return String(text || '')
    .replace(/([a-z][!?])([A-Za-z])/g, '$1 $2')
    .replace(/([a-z]\.)([A-Z])/g, '$1 $2');
}

export function sanitizeDegreeAndPunctuation(text, opts = {}) {
  if (text === null || text === undefined) return '';
  let out = String(text).replace(/\r+/g, '');
  const policy = resolveChannelUnitPolicy(opts);
  if (policy.hasChannelPolicy) {
    out = applyDeclarativeUnitNormalizations(out, policy.unitNormalizations);
    const unitTokens = policy.unitTokens?.length ? policy.unitTokens : DEFAULT_PHYSICAL_UNIT_TOKENS;
    const unitRe = buildUnitSpacingRegex(unitTokens, policy.unitTokenFlags);
    if (unitRe) out = out.replace(unitRe, '$1 $2');
    return policy.structuralCleanup ? applyCommonStructuralPunctuationCleanup(out) : out.replace(/[ \t]{2,}/g, ' ').trim();
  }
  out = out.replace(/(\d+)\s*[°º]\s*C\b/gi, '$1 °C');
  out = out.replace(/(\d+)\s*℃/g, '$1 °C');
  out = out.replace(/℃/g, '°C');
  out = out.replace(/≧/g, '≥').replace(/≦/g, '≤');
  out = applyDeclarativeUnitNormalizations(out, policy.unitNormalizations);
  const unitTokens = policy.unitTokens?.length ? policy.unitTokens : DEFAULT_PHYSICAL_UNIT_TOKENS;
  const unitRe = buildUnitSpacingRegex(unitTokens, policy.unitTokenFlags);
  if (unitRe) out = out.replace(unitRe, '$1 $2');
  return policy.structuralCleanup ? applyCommonStructuralPunctuationCleanup(out) : out.replace(/[ \t]{2,}/g, ' ').trim();
}

export function healTargetSpacing(str, opts = {}) {
  const raw = String(str ?? '').replace(/\r+/g, '');
  const policy = resolveChannelUnitPolicy(opts);
  if (policy.hasChannelPolicy) {
    let out = applyDeclarativeUnitNormalizations(raw, policy.unitNormalizations);
    const unitTokens = policy.unitTokens?.length ? policy.unitTokens : DEFAULT_PHYSICAL_UNIT_TOKENS;
    const unitRe = buildUnitSpacingRegex(unitTokens, policy.unitTokenFlags);
    if (unitRe) out = out.replace(unitRe, '$1 $2');
    if (policy.sentenceSpacing) {
      out = applySafeTargetSentenceSpacing(out);
    }
    return out
      .replace(/^(\d+\.\d+)(\p{L})/gmu, '$1 $2')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  }
  let out = raw
    .replace(/℃/g, '°C')
    .replace(/＜/g, '<')
    .replace(/＞/g, '>')
    .replace(/≧/g, '≥')
    .replace(/≦/g, '≤')
    .replace(/\(\s*e\.\s*g\.,/gi, '(e.g.,');
  out = applyDeclarativeUnitNormalizations(out, policy.unitNormalizations);
  const unitTokens = policy.unitTokens?.length ? policy.unitTokens : DEFAULT_PHYSICAL_UNIT_TOKENS;
  const unitRe = buildUnitSpacingRegex(unitTokens, policy.unitTokenFlags);
  if (unitRe) out = out.replace(unitRe, '$1 $2');
  return out
    .replace(/^(\d+\.\d+)(\p{L})/gmu, '$1 $2')
    .replace(/([a-z][!?])([A-Za-z])/g, '$1 $2')
    .replace(/([a-z]\.)([A-Z])/g, '$1 $2')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

export function createPendingGapCollector() {
  const gaps = [];
  const seen = new Set();
  return {
    record(sourceText, { section = null, slotKey = null, targetLang = 'en' } = {}) {
      const clean = String(sourceText || '').trim();
      if (!clean) return;
      const dedupKey = `${targetLang}::${section || ''}::${slotKey || ''}::${clean}`;
      if (seen.has(dedupKey)) return;
      seen.add(dedupKey);
      gaps.push({ sourceText: clean, section, slotKey, targetLang, status: 'PENDING_TRANSLATION' });
    },
    list() {
      return [...gaps];
    }
  };
}

/**
 * 4 级优先级翻译解析器：
 * 1. runtimeOverrides (byKey / exact / noColon)
 * 2. userTmMap (来自 SQLite user_config.db)
 * 3. domainPackMap (可选行业/标准词库包)
 * 4. fallbackText 或记录 PENDING_TRANSLATION 缺口
 */
export function resolveTranslationWithPriority({
  sourceText,
  keyHint = null,
  targetLang = undefined,
  runtimeTranslations = null,
  userTmMap = null,
  domainPackMap = null,
  fallbackText = null,
  pendingCollector = null,
  section = null,
  slotKey = null,
  unitFmtOpts = null,
  unitFormattingRules = null,
  userUnitFormattingRules = null
} = {}) {
  const effectiveChannel = targetLang || unitFmtOpts?.channel || 'en';
  const healOpts = (unitFmtOpts || unitFormattingRules || userUnitFormattingRules)
    ? {
        ...(unitFmtOpts && typeof unitFmtOpts === 'object' ? unitFmtOpts : {}),
        ...(unitFormattingRules ? { unitFormattingRules } : {}),
        ...(userUnitFormattingRules ? { userUnitFormattingRules } : {}),
        channel: effectiveChannel
      }
    : undefined;
  const raw = String(sourceText ?? '').replace(/\r\n/g, '\n').trim();
  const rt = runtimeTranslations && typeof runtimeTranslations === 'object' ? runtimeTranslations : {};
  const rtByKey = rt.byKey && typeof rt.byKey === 'object' ? rt.byKey : {};
  const utm = userTmMap && typeof userTmMap === 'object' ? userTmMap : {};
  const dpk = domainPackMap && typeof domainPackMap === 'object' ? domainPackMap : {};

  if (keyHint && rtByKey[keyHint]) {
    return { text: healTargetSpacing(rtByKey[keyHint], healOpts), source: 'runtime_key', status: 'RESOLVED' };
  }
  if (!raw) {
    return { text: healTargetSpacing(fallbackText ?? '', healOpts), source: 'empty', status: 'RESOLVED' };
  }

  const noColon = raw.replace(/[：:]$/, '').trim();
  const candidates = [raw, noColon];

  for (const key of candidates) {
    if (rt[key]) return { text: healTargetSpacing(rt[key], healOpts), source: 'runtime', status: 'RESOLVED' };
  }
  for (const key of candidates) {
    if (utm[key]) return { text: healTargetSpacing(utm[key], healOpts), source: 'user_db', status: 'RESOLVED' };
  }
  for (const key of candidates) {
    if (dpk[key]) return { text: healTargetSpacing(dpk[key], healOpts), source: 'domain_pack', status: 'RESOLVED' };
  }

  const normLookupKey = (s) => String(s || '').replace(/[\s\u3000]+/g, '').replace(/：/g, ':').replace(/:+$/g, '').trim();
  const rawNorm = normLookupKey(raw);
  const rawNormNoSeq = rawNorm.replace(/^\d+(?:\.\d+)+/, '');
  const findNormalized = (dict) => {
    for (const [k, v] of Object.entries(dict)) {
      if (!v || typeof v !== 'string' || k === '__review_meta__' || k === 'byKey') continue;
      const kn = normLookupKey(k);
      if (!kn) continue;
      if (kn === rawNorm) return v;
      const kHasSeq = /^\d+(?:\.\d+)+/.test(k);
      const rawHasSeq = /^\d+(?:\.\d+)+/.test(raw);
      if (rawNormNoSeq.length >= 2 && kHasSeq !== rawHasSeq && kn.replace(/^\d+(?:\.\d+)+/, '') === rawNormNoSeq) {
        return v;
      }
    }
    return null;
  };

  for (const [dict, src] of [[rt, 'runtime_norm'], [utm, 'user_db_norm'], [dpk, 'domain_pack_norm']]) {
    const matched = findNormalized(dict);
    if (matched) return { text: healTargetSpacing(matched, healOpts), source: src, status: 'RESOLVED' };
  }

  if (fallbackText !== null && fallbackText !== undefined && String(fallbackText).trim() !== '') {
    return { text: healTargetSpacing(fallbackText, healOpts), source: 'fallback', status: 'RESOLVED' };
  }

  if (pendingCollector) {
    pendingCollector.record(raw, { section, slotKey, targetLang });
  }
  return { text: '', source: 'none', status: 'PENDING_TRANSLATION' };
}

/**
 * 应用来自 user_config.db 的字段级映射与转换规则
 */
export function applyUserFieldMappings({ slotKey, sectionHint = null, value, userFieldMappings = [] } = {}) {
  if (!Array.isArray(userFieldMappings) || userFieldMappings.length === 0) {
    return { value, appliedRuleId: null };
  }
  for (const rule of userFieldMappings) {
    if (!rule || rule.enabled === false) continue;
    const slotMatch = rule.slotKey === slotKey || (Array.isArray(rule.aliasKeys) && rule.aliasKeys.includes(slotKey));
    const secMatch = !rule.sectionHint || !sectionHint || String(rule.sectionHint) === String(sectionHint);
    if (!slotMatch || !secMatch) continue;
    const tr = rule.transformRule || {};
    if (tr.overrideValue !== undefined && tr.overrideValue !== null) {
      return { value: String(tr.overrideValue), appliedRuleId: rule.id };
    }
    if (tr.replaceFrom && tr.replaceTo !== undefined) {
      const updated = String(value ?? '').split(String(tr.replaceFrom)).join(String(tr.replaceTo));
      return { value: updated, appliedRuleId: rule.id };
    }
  }
  return { value, appliedRuleId: null };
}

/**
 * 通用零外生虚增不变量校验
 */
export function auditExogenousInjection(context1, governedOutput) {
  const issues = [];
  const srcHazardous = Boolean(context1?.ghs?.isHazardous);
  const outHasPic = Boolean(governedOutput?.ghs?.hasPictograms);
  if (!srcHazardous && outHasPic) {
    issues.push({
      code: 'INV-ZERO-EXOGENOUS',
      message: '非危险品源事实被下游注入了象形图标记'
    });
  }
  return { ok: issues.length === 0, issues };
}

export function verifyBilingualSentenceFidelity(cnText, enText, contextName = '') {
  return verifySentenceCountFidelity(cnText, enText, contextName);
}

// =========================================================================
// 通用内容分类与策略矩阵 (Universal Content-Role Policy Engine)
// =========================================================================

export const UNIVERSAL_CONTENT_ROLES = Object.freeze({
  SECTION_HEADER: 'SECTION_HEADER',
  PARENT_HEADER: 'PARENT_HEADER',
  SEQ_LABEL: 'SEQ_LABEL',
  SUB_LABEL: 'SUB_LABEL',
  KV_PAIR: 'KV_PAIR',
  SUB_LABEL_KV: 'SUB_LABEL_KV',
  VALUE_LINE: 'VALUE_LINE',
  EXPLANATION: 'EXPLANATION',
  TABLE_HEADER: 'TABLE_HEADER',
  COMPONENT_ROW: 'COMPONENT_ROW',
  OEL_ROW: 'OEL_ROW',
  FULL_WIDTH_STRUCTURED: 'FULL_WIDTH_STRUCTURED',
  REGULATION_ITEM: 'REGULATION_ITEM',
  MIGRATED_TO_S2: 'MIGRATED_TO_S2',
  CONCEPT_HIERARCHY: 'CONCEPT_HIERARCHY',
  PACKED_MULTI_RECORD: 'PACKED_MULTI_RECORD',
  PROSE_SENTENCE_BLOCK: 'PROSE_SENTENCE_BLOCK',
  NOTE_ROW: 'NOTE_ROW',
  PREAMBLE_ROW: 'PREAMBLE_ROW',
  MULTI_COL_TABLE_ROW: 'MULTI_COL_TABLE_ROW',
  PRUNABLE_EMPTY_VALUE: 'PRUNABLE_EMPTY_VALUE'
});

export const UNIVERSAL_ROLE_DISPLAY_ZH = Object.freeze({
  SECTION_HEADER: '章节主标题',
  PARENT_HEADER: '父级分组标题',
  SEQ_LABEL: '序号键值对',
  SUB_LABEL: '无序号键值对',
  KV_PAIR: '双列键值对',
  SUB_LABEL_KV: '通栏子标签键值',
  VALUE_LINE: '通栏纯值延续行',
  EXPLANATION: '通栏说明行',
  TABLE_HEADER: '多列表格表头',
  COMPONENT_ROW: '多列数据行',
  OEL_ROW: '接触限值行',
  FULL_WIDTH_STRUCTURED: '通栏结构化大块',
  REGULATION_ITEM: '法规条款行',
  MIGRATED_TO_S2: '跨节迁移项',
  CONCEPT_HIERARCHY: '父子级概念标签',
  PACKED_MULTI_RECORD: '打包多记录格',
  PROSE_SENTENCE_BLOCK: '叙述性多句块',
  NOTE_ROW: '说明附注行',
  PREAMBLE_ROW: '前言引导行',
  MULTI_COL_TABLE_ROW: '多列数据行',
  PRUNABLE_EMPTY_VALUE: '可剪枝空值项'
});

export function getRoleDisplayZh(role) {
  return UNIVERSAL_ROLE_DISPLAY_ZH[role] || String(role || '未知角色');
}

/**
 * 纯结构信号驱动的通用内容角色判别器（零业务词典/零章节号硬编码）
 * 仅依据：列数、合并跨度、序号前缀、冒号键值边界、CAS/数值密度、是否含多句折叠
 */
export function classifyContentRoleUniversal({
  cells = [],
  colSpan = 1,
  tableCols = 2,
  isFirstRow = false,
  isHeaderRow = false,
  text = ''
} = {}) {
  const arr = Array.isArray(cells)
    ? cells.map((c) => (typeof c === 'string' ? c : String(c?.text ?? '')).trim())
    : [];
  const c0 = arr[0] || String(text || '').trim();
  const c1 = arr[1] || '';
  const nonEmptyCount = arr.filter(Boolean).length;
  const isMergedFull = arr.length <= 1 || colSpan >= tableCols;

  if (isFirstRow && /^\d+[.、\s]+\S+/.test(c0)) {
    return UNIVERSAL_CONTENT_ROLES.SECTION_HEADER;
  }
  if (!isMergedFull && arr.length >= 3) {
    if (isHeaderRow) return UNIVERSAL_CONTENT_ROLES.TABLE_HEADER;
    const joined = arr.join(' ');
    if (/\b\d{2,7}-\d{2}-\d\b/.test(joined)) return UNIVERSAL_CONTENT_ROLES.COMPONENT_ROW;
    return UNIVERSAL_CONTENT_ROLES.MULTI_COL_TABLE_ROW;
  }
  if (!isMergedFull && arr.length === 2) {
    if (!c1 && /[：:]$/.test(c0)) return UNIVERSAL_CONTENT_ROLES.PARENT_HEADER;
    if (/^\d+\.\d+/.test(c0)) return UNIVERSAL_CONTENT_ROLES.SEQ_LABEL;
    if (/[（(][^()（）]+[）)]/.test(c0) && /[：:]?$/.test(c0)) return UNIVERSAL_CONTENT_ROLES.CONCEPT_HIERARCHY;
    if (c0 && c1) return UNIVERSAL_CONTENT_ROLES.SUB_LABEL;
  }
  if (isMergedFull) {
    if (/^\d+\.\d+\s*\S+/.test(c0) && c0.length < 40 && !/[。；]/.test(c0)) {
      return UNIVERSAL_CONTENT_ROLES.PARENT_HEADER;
    }
    const lineCount = c0.split(/\r?\n/).filter((l) => l.trim()).length;
    const colonCount = (c0.match(/[：:]/g) || []).length;
    if (lineCount >= 3 || colonCount >= 3) {
      return UNIVERSAL_CONTENT_ROLES.FULL_WIDTH_STRUCTURED;
    }
    if (/[：:]$/.test(c0) && nonEmptyCount === 1 && c0.length < 30) {
      return UNIVERSAL_CONTENT_ROLES.PARENT_HEADER;
    }
    return UNIVERSAL_CONTENT_ROLES.EXPLANATION;
  }
  return UNIVERSAL_CONTENT_ROLES.KV_PAIR;
}

export const UNIVERSAL_ROLE_POLICIES = Object.freeze({
  [UNIVERSAL_CONTENT_ROLES.SECTION_HEADER]: {
    stripSeqPrefix: false,
    dedupConsecutive: true,
    fingerprintScope: 'none'
  },
  [UNIVERSAL_CONTENT_ROLES.PARENT_HEADER]: {
    stripSeqPrefix: true,
    dedupConsecutive: true,
    fingerprintScope: 'label'
  },
  [UNIVERSAL_CONTENT_ROLES.SEQ_LABEL]: {
    cleanLabelColon: true,
    normalizeUnits: true,
    detectEmptyCandidate: true,
    fingerprintScope: 'both'
  },
  [UNIVERSAL_CONTENT_ROLES.SUB_LABEL]: {
    cleanLabelColon: true,
    normalizeUnits: true,
    detectEmptyCandidate: true,
    fingerprintScope: 'both'
  },
  [UNIVERSAL_CONTENT_ROLES.KV_PAIR]: {
    cleanLabelColon: true,
    normalizeUnits: true,
    detectEmptyCandidate: true,
    fingerprintScope: 'both'
  },
  [UNIVERSAL_CONTENT_ROLES.SUB_LABEL_KV]: {
    cleanLabelColon: true,
    normalizeUnits: true,
    detectEmptyCandidate: true,
    fingerprintScope: 'both'
  },
  [UNIVERSAL_CONTENT_ROLES.VALUE_LINE]: {
    closeTerminalPunctuation: true,
    normalizeUnits: true,
    fingerprintScope: 'value'
  },
  [UNIVERSAL_CONTENT_ROLES.EXPLANATION]: {
    closeTerminalPunctuation: true,
    preserveVerbatim: true,
    fingerprintScope: 'value'
  },
  [UNIVERSAL_CONTENT_ROLES.TABLE_HEADER]: {
    alignToTopologyColumns: true,
    fingerprintScope: 'none'
  },
  [UNIVERSAL_CONTENT_ROLES.COMPONENT_ROW]: {
    alignToTopologyColumns: true,
    fingerprintScope: 'cells'
  },
  [UNIVERSAL_CONTENT_ROLES.OEL_ROW]: {
    alignToTopologyColumns: true,
    normalizeUnits: true,
    fingerprintScope: 'cells'
  },
  [UNIVERSAL_CONTENT_ROLES.FULL_WIDTH_STRUCTURED]: {
    splitPackedRecords: true,
    normalizeUnits: true,
    fingerprintScope: 'value'
  },
  [UNIVERSAL_CONTENT_ROLES.REGULATION_ITEM]: {
    preserveVerbatim: true,
    fingerprintScope: 'value'
  },
  [UNIVERSAL_CONTENT_ROLES.MIGRATED_TO_S2]: {
    preserveVerbatim: true,
    fingerprintScope: 'none'
  },
  [UNIVERSAL_CONTENT_ROLES.CONCEPT_HIERARCHY]: {
    normalizeParentChild: true,
    cleanLabelColon: true,
    fingerprintScope: 'label'
  },
  [UNIVERSAL_CONTENT_ROLES.PACKED_MULTI_RECORD]: {
    splitPackedRecords: true,
    normalizeUnits: true,
    fingerprintScope: 'both'
  },
  [UNIVERSAL_CONTENT_ROLES.PROSE_SENTENCE_BLOCK]: {
    closeTerminalPunctuation: true,
    enforceSentenceFidelity: true,
    normalizeUnits: true,
    fingerprintScope: 'value'
  },
  [UNIVERSAL_CONTENT_ROLES.NOTE_ROW]: {
    isolateIntoNotes: true,
    preserveVerbatim: true,
    fingerprintScope: 'value'
  },
  [UNIVERSAL_CONTENT_ROLES.PREAMBLE_ROW]: {
    preserveVerbatim: true,
    fingerprintScope: 'value'
  },
  [UNIVERSAL_CONTENT_ROLES.MULTI_COL_TABLE_ROW]: {
    alignToTopologyColumns: true,
    normalizeUnits: true,
    fingerprintScope: 'cells'
  },
  [UNIVERSAL_CONTENT_ROLES.PRUNABLE_EMPTY_VALUE]: {
    markPrunableDecision: true,
    fingerprintScope: 'none'
  }
});

const DEFAULT_EMPTY_VALUE_PATTERNS = [
  /^(?:—|-|N\/?A)\.?$/i
];

export function governByContentRole({
  role = UNIVERSAL_CONTENT_ROLES.KV_PAIR,
  label = '',
  value = '',
  cells = null,
  emptyMarkers = null,
  unitFmtOpts = null
} = {}) {
  const policy = UNIVERSAL_ROLE_POLICIES[role] || UNIVERSAL_ROLE_POLICIES[UNIVERSAL_CONTENT_ROLES.KV_PAIR];
  let cleanLabel = sanitizeDegreeAndPunctuation(label, unitFmtOpts || undefined);
  let cleanValue = sanitizeDegreeAndPunctuation(value, unitFmtOpts || undefined);
  let cleanCells = Array.isArray(cells) ? cells.map((c) => sanitizeDegreeAndPunctuation(c, unitFmtOpts || undefined)) : null;

  if (policy.cleanLabelColon && cleanLabel) {
    cleanLabel = cleanLabel.replace(/：+/g, ':').replace(/:\s*$/, '').trim();
  }

  if (policy.normalizeParentChild && cleanLabel) {
    const m = cleanLabel.match(/^([^（(]+?)\s*[（(/\-–—]\s*([^）)]+?)\s*[）)]?$/);
    if (m) {
      cleanLabel = `${m[1].trim()}（${m[2].trim()}）`;
    }
  }

  if (policy.closeTerminalPunctuation && cleanValue) {
    cleanValue = cleanValue
      .split(/\r?\n/)
      .map((seg) => {
        const st = seg.trim();
        return /[\u4e00-\u9fa5]{6,}$/.test(st) && !/[。！？.!?:：]$/.test(st) ? `${st}。` : st;
      })
      .join('\n');
  }

  let packedRecords = null;
  if (policy.splitPackedRecords && cleanValue) {
    packedRecords = cleanValue
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  }

  let isPrunableEmpty = false;
  if (policy.detectEmptyCandidate || policy.markPrunableDecision) {
    const markers = Array.isArray(emptyMarkers) && emptyMarkers.length > 0
      ? emptyMarkers.map((m) => (m instanceof RegExp ? m : new RegExp(`^${String(m).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')))
      : DEFAULT_EMPTY_VALUE_PATTERNS;
    isPrunableEmpty = !cleanValue || markers.some((re) => re.test(cleanValue));
  }

  return {
    role,
    policy,
    label: cleanLabel,
    value: cleanValue,
    cells: cleanCells,
    packedRecords,
    isPrunableEmpty,
    fingerprints: extractNumericAndCasFingerprints(`${cleanLabel} ${cleanValue} ${(cleanCells || []).join(' ')}`)
  };
}

const FINGERPRINT_SKIP_KEYS = new Set([
  'rawXml', 'xml', 'xmlContent', 'docxBuffer', 'zip', 'styles',
  'geometryProfile', 'typographyProfile', 'gridWidths', 'indentTiersDxa',
  'tableWidthDxa', 'translationsDigest', 'recognizedAt', 'context1JsonPath',
  'context1MdPath', 'schemaVersion', 'partName', 'raw', 'rawTables',
  'font', 'fontSizePt', 'indentDxa', 'rowIndex', 'cellIndex', 'cellsCount',
  'widthTwips', 'colWidths', 'seq', 'id', 'uid', 'bold', 'boldLabel',
  'isPrunableEmpty', 'role', 'placement', 'gridType', 'validation'
]);

function collectSemanticTextForFingerprints(node, out = [], seen = new Set()) {
  if (node === null || node === undefined) return out;
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node));
    return out;
  }
  if (typeof node !== 'object') return out;
  if (seen.has(node)) return out;
  seen.add(node);

  if (Array.isArray(node)) {
    for (const item of node) collectSemanticTextForFingerprints(item, out, seen);
    return out;
  }

  // 结构化 Context2（sections[*].items）：仅提取业务正文槽位，跳过内部元数据与译文冗余
  if (node.sections && typeof node.sections === 'object') {
    const secVals = Array.isArray(node.sections) ? node.sections : Object.values(node.sections);
    const hasStructuredItems = secVals.some((s) => Array.isArray(s?.items));
    if (hasStructuredItems) {
      for (const sec of secVals) {
        for (const item of (sec?.items || [])) {
          if (item?.role === 'SECTION_HEADER' || item?.role === 'MIGRATED_TO_S2') continue;
          if (item?.labelCn) out.push(String(item.labelCn));
          if (item?.valueCn) out.push(String(item.valueCn));
          else if (!item?.labelCn && item?.textCn) out.push(String(item.textCn));
          if (Array.isArray(item?.cellsCn)) {
            for (const c of item.cellsCn) {
              if (c) out.push(String(c));
            }
          }
          for (const sub of (item?.lines || [])) {
            if (sub?.textCn) out.push(String(sub.textCn));
            else if (sub?.valueCn) out.push(String(sub.valueCn));
          }
        }
      }
      return out;
    }
    const hasRawRows = secVals.some((s) => Array.isArray(s?.rows));
    if (hasRawRows) {
      for (const sec of secVals) {
        for (const row of (sec?.rows || [])) {
          if (row?.rowIndex === 0) continue;
          for (const cell of (row?.cells || [])) {
            if (cell?.text) out.push(String(cell.text));
          }
        }
      }
      return out;
    }
  }

  for (const [k, v] of Object.entries(node)) {
    if (FINGERPRINT_SKIP_KEYS.has(k)) continue;
    collectSemanticTextForFingerprints(v, out, seen);
  }
  return out;
}

export function extractNumericAndCasFingerprints(input) {
  const text = typeof input === 'string'
    ? input
    : collectSemanticTextForFingerprints(input).join('\n');
  const casSet = new Set();
  const numSet = new Set();
  const casMatches = text.match(/\b\d{2,7}-\d{2}-\d\b/g) || [];
  for (const c of casMatches) casSet.add(c);

  const withoutCas = text.replace(/\b\d{2,7}-\d{2}-\d\b/g, ' ');
  // 连字符紧邻数字后（如 2025-12-25、PA-4902、86-20-32214789）视作分隔符，不将后续数字误切为负数
  const numMatches = withoutCas.match(/(?<![A-Za-z0-9_])(?:(?<!\d)-)?\d+(?:\.\d+)?/g) || [];
  for (const n of numMatches) {
    const clean = n.replace(/^\+/, '');
    if (/^0{6,}$/.test(clean)) continue;
    numSet.add(clean);
  }
  return {
    cas: Array.from(casSet).sort(),
    numbers: Array.from(numSet).sort()
  };
}

export function verifyFactFingerprints(srcInput, dstInput) {
  const srcFp = extractNumericAndCasFingerprints(srcInput);
  const dstText = typeof dstInput === 'string'
    ? dstInput
    : collectSemanticTextForFingerprints(dstInput).join('\n');
  const dstFp = extractNumericAndCasFingerprints(dstText);

  const missingCas = srcFp.cas.filter((c) => !dstFp.cas.includes(c));
  const missingNumbers = srcFp.numbers.filter((n) => !dstFp.numbers.includes(n) && !dstText.includes(n));
  return {
    ok: missingCas.length === 0 && missingNumbers.length === 0,
    missingCas,
    missingNumbers,
    srcCounts: { cas: srcFp.cas.length, numbers: srcFp.numbers.length }
  };
}

/**
 * 双向逐句保真校验器：机械拦截漏翻、多翻（外生编码/数值）与错翻（否定极性丢失）
 */
export function auditBilingualSegmentFidelity(cnText = '', enText = '') {
  const cn = String(cnText || '').trim();
  const normCn = cn.replace(/[－−–]/g, '-').replace(/³/g, '3').replace(/²/g, '2').replace(/¹/g, '1');
  const en = String(enText || '').trim();
  const issues = [];
  if (!cn || !en) return { ok: true, issues };

  if (/[\u4e00-\u9fff]/.test(en)) {
    issues.push({ ruleId: 'OMISSION_CHINESE_RESIDUE', message: `英文译文残留中文字符: "${en.slice(0, 80)}"` });
  }

  const cnFp = extractNumericAndCasFingerprints(normCn);
  const normEn = en.replace(/[－−–]/g, '-').replace(/³/g, '3').replace(/²/g, '2').replace(/¹/g, '1');
  const enFp = extractNumericAndCasFingerprints(normEn);

  // 1. 漏翻检查 (CN -> EN 事实指纹守恒)
  for (const cas of cnFp.cas) {
    if (!enFp.cas.includes(cas)) {
      issues.push({ ruleId: 'OMISSION_FACT_LOSS', message: `漏译强编码标识符: ${cas}` });
    }
  }
  const strippedCnHead = normCn.replace(/^\s*\d+(?:\.\d+)*\s*/, '');
  const cnBodyFp = extractNumericAndCasFingerprints(strippedCnHead);
  for (const num of cnBodyFp.numbers) {
    if (!enFp.numbers.includes(num) && !normEn.includes(num)) {
      issues.push({ ruleId: 'OMISSION_FACT_LOSS', message: `漏翻数值指纹: ${num}` });
    }
  }

  // 2. 多翻检查 (EN -> CN 逆向数值/CAS/GHS 编码外生注入，豁免 IUPAC 连字符化学命名位次数字)
  const strippedEnHead = normEn.replace(/^\s*\d+(?:\.\d+)*\s*/, '');
  const unitStemRe = /^(?:mm|cm|dm|m|km|mg|ug|g|kg|ml|l|min|h|hr|hrs|s|sec|day|days|week|weeks|month|months|year|years|ppm|ppb|pa|kpa|hpa|bar|v|kv|hz|w|kw|fold|times)\b/i;
  const enWithoutIupacLocants = strippedEnHead
    .replace(/(?<=[A-Za-z])-\d+(?:[,']\d+)*'?(?=-[A-Za-z])/g, '-')
    .replace(/(?:^|(?<=[\s(\[]))\d+(?:[,']\d+)*'?-([A-Za-z]{2,})/g, (m, stem) => (unitStemRe.test(stem) ? m : stem));
  const enBodyFp = extractNumericAndCasFingerprints(enWithoutIupacLocants);
  for (const cas of enBodyFp.cas) {
    if (!cnFp.cas.includes(cas)) {
      issues.push({ ruleId: 'OVER_TRANSLATION_EXOGENOUS', message: `多译外生强编码标识符: ${cas}` });
    }
  }
  for (const num of enBodyFp.numbers) {
    if (!cnBodyFp.numbers.includes(num) && !cn.includes(num)) {
      issues.push({ ruleId: 'OVER_TRANSLATION_EXOGENOUS', message: `多翻外生数值: ${num}` });
    }
  }
  const enGhsCodes = strippedEnHead.match(/\b[HP]\d{3}(?:\+[HP]\d{3})*\b/g) || [];
  for (const code of enGhsCodes) {
    if (!cn.includes(code)) {
      issues.push({ ruleId: 'OVER_TRANSLATION_EXOGENOUS', message: `多译外生危害编码: ${code}` });
    }
  }
  if (cn.length <= 5 && !/\d/.test(cn) && en.length > 80) {
    issues.push({ ruleId: 'OVER_TRANSLATION_EXOGENOUS', message: `源文极短("${cn}")，译文却出现长篇外生描述(${en.length} chars)` });
  }

  // 3. 错翻检查 (强否定/禁用极性词守恒)
  if (/(?:禁止|严禁|切勿|不得|不可)/.test(cn) && !/\b(?:no|none|not|never|do\s+not|don't|prohibit\w*|forbid\w*|avoid\w*|prevent\w*|ban\w*|restrict\w*|without|must\s+not|shall\s+not|cannot)\b/i.test(en)) {
    issues.push({ ruleId: 'MISTRANSLATION_POLARITY_LOSS', message: `源文含禁用/否定词("${cn.slice(0, 40)}")，译文丢失对应否定极性` });
  }

  return { ok: issues.length === 0, issues };
}

/**
 * L1 可插拔内容重分类算子 (Pluggable Content Reclassification Operator)
 * 纯机制函数：不写死任何行业分组，完全按用户传入的声明式 strategy 将源文无序号条目重归类到目标序号父级下。
 */
export function applyContentReclassificationStrategy(lines = [], strategy = null, options = {}) {
  const list = Array.isArray(lines) ? lines.map(l => String(l || '').trim()).filter(Boolean) : [];
  if (!strategy || strategy.enabled === false || !Array.isArray(strategy.groups) || strategy.groups.length === 0) {
    return list;
  }

  const isEn = Boolean(options?.isEnglish);
  const buckets = strategy.groups.map((g) => ({
    group: g,
    regexes: (g.matchPatterns || []).map((p) => (p instanceof RegExp ? p : new RegExp(String(p), 'i'))),
    items: []
  }));
  const unmatched = [];

  let activeBucket = null;
  for (const line of list) {
    const hit = buckets.find((b) => b.regexes.some((re) => re.test(line)));
    if (hit) {
      activeBucket = hit;
      hit.items.push(line);
    } else if (activeBucket) {
      // 未命中其他组时保留在当前已打开分组的相对位置，避免子条目被踢至末尾
      activeBucket.items.push(line);
    } else {
      unmatched.push(line);
    }
  }

  const out = [];
  for (const b of buckets) {
    if (b.items.length === 0) continue;
    const title = isEn ? (b.group.titleEn || b.group.titleCn || '') : (b.group.titleCn || b.group.titleEn || '');
    const headerLine = b.group.seq ? `${b.group.seq}\t${title}`.trim() : title;
    if (headerLine) out.push(headerLine);
    const bareTitleRe = title ? new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[：:]?$`, 'i') : null;
    for (const item of b.items) {
      if (bareTitleRe && bareTitleRe.test(item)) continue;
      out.push(item);
    }
  }
  if (unmatched.length > 0) {
    out.push(...unmatched);
  }
  return out;
}

/**
 * 通用大纲折叠与枚举拆行算子 (Zero-Hardcoding Outline Normalization)
 * 1. 父子同名标签折叠 (2.2 标签要素 + 标签要素：无 -> 2.2 标签要素：无)
 * 2. 单值悬空标签折叠 (短标签：+ 单一短值 -> 标签：值)
 * 3. 分号并列枚举拆行 (标签：A；B；C -> 标签： + 独立值行 A / B / C，与后续同级值对齐)
 */
export function normalizeOutlineLines(lines = [], policy = {}) {
  const list = Array.isArray(lines) ? lines.map(l => String(l || '').trim()).filter(Boolean) : [];
  if (list.length === 0) return [];

  const foldRedundant = policy?.foldRedundantChildLabel !== false;
  const foldSingle = policy?.foldSingleValueGroup !== false;
  const maxFoldChars = Number(policy?.maxSingleValueFoldChars ?? 60);
  const splitThreshold = Number(policy?.splitSemicolonEnumThreshold ?? 2);

  const normLbl = (s) => String(s || '').replace(/[：:\s]/g, '').toLowerCase();
  const isSeqHeader = (s) => /^\d+(?:\.\d+)+(?:\s+|(?=[A-Za-z\u4e00-\u9fff]))/.test(s);
  const parseKv = (s) => parseOutlineKv(s);

  // Pass 1: 父子同名标签折叠
  let step1 = [];
  for (let i = 0; i < list.length; i++) {
    const cur = list[i];
    if (foldRedundant && isSeqHeader(cur) && i + 1 < list.length) {
      const seqM = cur.match(/^(\d+(?:\.\d+)+)[\s\t]*(.+)$/);
      const nextKv = parseKv(list[i + 1]);
      if (seqM && nextKv && nextKv.value && normLbl(seqM[2]) === normLbl(nextKv.label)) {
        const sep = nextKv.colon === ':' ? ': ' : nextKv.colon;
        step1.push(`${seqM[1]}\t${nextKv.label}${sep}${nextKv.value}`);
        i++;
        continue;
      }
    }
    step1.push(cur);
  }

  // Pass 2: 单值悬空标签折叠
  let step2 = [];
  for (let i = 0; i < step1.length; i++) {
    const cur = step1[i];
    const curKv = !isSeqHeader(cur) ? parseKv(cur) : null;
    const preserveHangRe = policy?.preserveHangingLabelPattern ? new RegExp(policy.preserveHangingLabelPattern, 'i') : null;
    if (foldSingle && curKv && !curKv.value && !(preserveHangRe && preserveHangRe.test(cur)) && i + 1 < step1.length) {
      const nxt = step1[i + 1];
      const nxtIsPlainVal = !isSeqHeader(nxt) && !parseKv(nxt);
      const afterNxt = i + 2 < step1.length ? step1[i + 2] : '';
      const afterIsPlainVal = Boolean(afterNxt && !isSeqHeader(afterNxt) && !parseKv(afterNxt));
      const hasMultiEnum = splitThreshold >= 2 && nxt.split(/[；;]/).map(x => x.trim()).filter(Boolean).length >= splitThreshold;
      if (nxtIsPlainVal && !afterIsPlainVal && !hasMultiEnum && nxt.length <= maxFoldChars) {
        const sep = curKv.colon === ':' ? ': ' : curKv.colon;
        step2.push(`${curKv.label}${sep}${nxt}`);
        i++;
        continue;
      }
    }
    step2.push(cur);
  }

  // Pass 3: 分号并列枚举拆行 + 同行分号多键值拆行 (如 K1：V1；K2：V2)
  const step3 = [];
  for (const cur of step2) {
    const multiKvParts = !isSeqHeader(cur)
      ? cur.split(/[；;]\s*(?=[^；;：:]{1,16}[：:])/).map(x => x.trim()).filter(Boolean)
      : [cur];
    if (multiKvParts.length > 1) {
      step3.push(...multiKvParts);
      continue;
    }
    if (splitThreshold >= 2 && !isSeqHeader(cur)) {
      const kv = parseKv(cur);
      if (kv && kv.value) {
        const parts = kv.value.split(/[；;]/).map(x => x.trim()).filter(Boolean);
        if (parts.length >= splitThreshold) {
          step3.push(`${kv.label}${kv.colon}`);
          step3.push(...parts);
          continue;
        }
      }
    }
    step3.push(cur);
  }

  // Pass 4: 仅对真正跨 >=2 视觉行的多行/超宽值执行换行缩进对齐 (Topology-driven Line Capacity, 零魔数兜底)
  const unwrapMultiLine = policy?.unwrapMultiLineValues !== false;
  const colWidthDxa = policy?.colWidthDxa !== undefined && policy?.colWidthDxa !== null ? Number(policy.colWidthDxa) : null;
  const fontSz = policy?.fontSize !== undefined && policy?.fontSize !== null ? Number(policy.fontSize) : null;
  const defaultLineCapacity = (Number.isFinite(colWidthDxa) && colWidthDxa > 0 && Number.isFinite(fontSz) && fontSz > 0)
    ? Math.max(20, Math.floor((colWidthDxa - Math.round(fontSz * 10 * 3.5)) / (fontSz * 10)))
    : null;
  const lineCapacityChars = policy?.inlineValueWrapChars !== undefined && policy?.inlineValueWrapChars !== null
    ? Number(policy.inlineValueWrapChars)
    : defaultLineCapacity;
  const visualWidth = (str) => {
    let w = 0;
    for (const ch of String(str || '')) {
      w += ch.charCodeAt(0) > 0x7f ? 1 : 0.5;
    }
    return w;
  };
  const exceedsSingleVisualLine = (fullLine, val) => {
    const v = String(val || '').trim();
    if (!v) return false;
    if (v.includes('\n')) return true;
    if (!Number.isFinite(lineCapacityChars) || lineCapacityChars <= 0) return false;
    return visualWidth(fullLine) > lineCapacityChars;
  };
  if (!unwrapMultiLine) {
    return Array.isArray(policy?.emptyValueMarkers) && policy.emptyValueMarkers.length > 0
      ? prunePromotedParentEmptyValues(step3, {
          emptyValueMarkers: policy.emptyValueMarkers,
          seqPattern: policy.seqPattern,
          isParentPredicate: policy.promotedParentPredicate
        })
      : step3;
  }

  const step4 = [];
  for (const cur of step3) {
    const curKv = !isSeqHeader(cur) ? parseKv(cur) : null;
    if (curKv && curKv.value && exceedsSingleVisualLine(cur, curKv.value)) {
      step4.push(`${curKv.label}${curKv.colon}`);
      step4.push(curKv.value);
    } else {
      step4.push(cur);
    }
  }
  return Array.isArray(policy?.emptyValueMarkers) && policy.emptyValueMarkers.length > 0
    ? prunePromotedParentEmptyValues(step4, {
        emptyValueMarkers: policy.emptyValueMarkers,
        seqPattern: policy.seqPattern,
        isParentPredicate: policy.promotedParentPredicate
      })
    : step4;
}

/**
 * 纯形式通栏大纲结构分类器 (Zero-Hardcoding Outline Hierarchy Classifier)
 * 仅依据序号前缀、有效冒号边界与悬空分组栈推导层级深度与加粗策略，不硬编码行业词表。
 * 自动适配“含序号父级（如 2.X）”与“无序号源文（顶级标签顶格 0）”两种构型。
 */
export function classifyOutlineHierarchy(lines = [], options = {}) {
  const overrides = (options?.roleOverrides && typeof options.roleOverrides === 'object') ? options.roleOverrides : {};
  const list = Array.isArray(lines) ? lines : [];
  const hasSequencedParents = list.some((raw) => /^\d+(?:\.\d+)+(?:\s+|(?=[A-Za-z\u4e00-\u9fff]))/.test(String(raw || '').trim()));
  const hasNestedParents = Boolean(options?.nestedGroupParents && Object.keys(options.nestedGroupParents).length > 0);
  const hasNestedPairs = Array.isArray(options?.nestedChildParentPairs) && options.nestedChildParentPairs.length > 0;
  const hasHierarchyHints = hasNestedParents || hasNestedPairs;
  const openGroupsByLevel = new Map();
  const clearOpenGroups = (fromLevel = 0) => {
    for (const k of Array.from(openGroupsByLevel.keys())) {
      if (k >= fromLevel) openGroupsByLevel.delete(k);
    }
  };
  const recordOpenGroup = (lvl, textLine, isDeclaredChild = false) => {
    clearOpenGroups(lvl);
    const stem = normalizeHeadingStem(textLine);
    if (stem) openGroupsByLevel.set(lvl, { stem, raw: String(textLine || '').trim(), isDeclaredChild });
  };
  let hasSeenActiveParent = false;
  let currentGroupLevel = 0;
  let lastWasHangingGroup = false;
  let lastWasValueLine = false;
  let groupHasKvChildren = false;
  let lastLineLevel = 0;

  return list.map((rawLine, idx) => {
    const line = String(rawLine || '').trim();
    const override = overrides[line] || null;
    if (override) {
      const ovRoleNorm = normalizeRoleKey(override.roleParamsKey || override.outlineRole || '');
      if (ovRoleNorm !== 'EXPLANATION') hasSeenActiveParent = true;
      if (override.hierarchyLevel === 0) {
        currentGroupLevel = 0;
        clearOpenGroups(0);
        lastWasHangingGroup = false;
        groupHasKvChildren = false;
      }
      lastWasValueLine = false;
      lastLineLevel = override.hierarchyLevel ?? currentGroupLevel;
      return {
        lineIndex: idx + 1,
        text: line,
        hierarchyLevel: lastLineLevel,
        outlineRole: override.outlineRole || 'KV_INLINE',
        roleParamsKey: override.roleParamsKey || (lastLineLevel === 0 ? 'PARENT_LABEL' : 'SUB_LABEL'),
        boldLabel: Boolean(override.boldLabel),
        boldValue: Boolean(override.boldValue)
      };
    }

    // 1. 序号父标题信号 (如 "2.1 物质或混合物的分类" / "2.2 标签要素：无")
    if (/^\d+(?:\.\d+)+(?:\s+|(?=[A-Za-z\u4e00-\u9fff]))/.test(line)) {
      hasSeenActiveParent = true;
      currentGroupLevel = 0;
      clearOpenGroups(0);
      lastWasHangingGroup = false;
      lastWasValueLine = false;
      groupHasKvChildren = false;
      lastLineLevel = 0;
      const hasInlineVal = /^[^：:]{1,45}[：:]\s*\S+/.test(line);
      return {
        lineIndex: idx + 1,
        text: line,
        hierarchyLevel: 0,
        outlineRole: 'PARENT_HEADER',
        roleParamsKey: 'SEQUENCED_LABEL',
        boldLabel: true,
        boldValue: !hasInlineVal
      };
    }

    // 2. 有效冒号边界信号 (使用共享 parseOutlineKv 保持全链路严格对齐，跳过编码陈述句)
    const isCodedStatement = /^(?:P|H|EUH)\d{3}(?:\s*\+\s*(?:P|H|EUH)\d{3})*(?=\s|[\u4e00-\u9fffA-Za-z])/i.test(line);
    const kvObj = isCodedStatement ? null : parseOutlineKv(line);
    if (kvObj) {
      hasSeenActiveParent = true;
      const val = kvObj.value;
      const maxGroup = hasSequencedParents ? 2 : 1;
      const baseGroup = hasSequencedParents ? 1 : 0;
      if (!val) {
        // 悬空分组题头：优先匹配 L1 声明的子容器嵌套关系；否则支持连续悬空递进并在非子级兄弟出现时准确弹栈
        const declaredLevel = hasHierarchyHints
          ? resolveDeclaredNestedGroupLevel({
              rawLine: line,
              openGroupsByLevel,
              nestedGroupParents: options?.nestedGroupParents,
              nestedChildParentPairs: options?.nestedChildParentPairs
            })
          : null;
        const activeIsDeclaredNested = Boolean(openGroupsByLevel.get(currentGroupLevel)?.isDeclaredChild);
        let nextLevel;
        if (declaredLevel !== null) {
          nextLevel = Math.min(declaredLevel, maxGroup);
        } else if (lastWasHangingGroup) {
          nextLevel = Math.min(currentGroupLevel + 1, maxGroup);
        } else if (currentGroupLevel === 0) {
          nextLevel = baseGroup;
        } else if (activeIsDeclaredNested && currentGroupLevel > baseGroup) {
          nextLevel = baseGroup;
        } else {
          nextLevel = currentGroupLevel;
        }
        currentGroupLevel = nextLevel;
        recordOpenGroup(nextLevel, line, declaredLevel !== null);
        lastWasHangingGroup = true;
        lastWasValueLine = false;
        groupHasKvChildren = false;
        lastLineLevel = nextLevel;
        return {
          lineIndex: idx + 1,
          text: line,
          hierarchyLevel: nextLevel,
          outlineRole: 'GROUP_HEADER',
          roleParamsKey: nextLevel === 0 ? 'PARENT_LABEL' : 'SUB_LABEL',
          boldLabel: true,
          boldValue: false
        };
      }
      // 行内键值：先检查是否属于已打开容器的声明式子标签；若脱离深层嵌套子块回到同级则恢复基线层
      const declaredKvLevel = hasHierarchyHints
        ? resolveDeclaredNestedGroupLevel({
            rawLine: kvObj.label,
            openGroupsByLevel,
            nestedGroupParents: options?.nestedGroupParents,
            nestedChildParentPairs: options?.nestedChildParentPairs
          })
        : null;
      let kvLevel;
      let isSiblingAtGroupLevel = false;
      const activeKvIsDeclaredNested = Boolean(openGroupsByLevel.get(currentGroupLevel)?.isDeclaredChild);
      if (declaredKvLevel !== null) {
        kvLevel = Math.min(declaredKvLevel, maxGroup);
        currentGroupLevel = Math.max(baseGroup, kvLevel - 1);
        clearOpenGroups(kvLevel);
      } else if (activeKvIsDeclaredNested && !lastWasHangingGroup && currentGroupLevel > baseGroup) {
        currentGroupLevel = baseGroup;
        clearOpenGroups(baseGroup + 1);
        groupHasKvChildren = false;
        kvLevel = baseGroup;
      } else {
        const shouldResetToTop = !hasSequencedParents && (
          (!lastWasHangingGroup && currentGroupLevel === 0)
          || (lastWasValueLine && !groupHasKvChildren)
        );
        isSiblingAtGroupLevel = hasSequencedParents && currentGroupLevel >= 1 && !lastWasHangingGroup && !groupHasKvChildren;
        kvLevel = shouldResetToTop ? 0 : (isSiblingAtGroupLevel ? currentGroupLevel : (currentGroupLevel + 1));
      }
      if (kvLevel === 0) {
        currentGroupLevel = 0;
        clearOpenGroups(0);
        groupHasKvChildren = false;
      } else if (currentGroupLevel > 0 && !isSiblingAtGroupLevel && declaredKvLevel === null) {
        groupHasKvChildren = true;
      }
      lastWasHangingGroup = false;
      lastWasValueLine = false;
      lastLineLevel = kvLevel;
      return {
        lineIndex: idx + 1,
        text: line,
        hierarchyLevel: kvLevel,
        outlineRole: 'KV_INLINE',
        roleParamsKey: kvLevel === 0 ? 'PARENT_LABEL' : 'SUB_LABEL',
        boldLabel: true,
        boldValue: false
      };
    }

    // 3. 无冒号纯值行：未见过任何有效父级前严禁产生孤立子级缩进，统一归为 level 0 EXPLANATION
    if (!hasSeenActiveParent) {
      clearOpenGroups(0);
      lastWasHangingGroup = false;
      lastWasValueLine = false;
      lastLineLevel = 0;
      return {
        lineIndex: idx + 1,
        text: line,
        hierarchyLevel: 0,
        outlineRole: 'EXPLANATION',
        roleParamsKey: 'EXPLANATION',
        boldLabel: false,
        boldValue: false
      };
    }
    const valLevel = lastWasHangingGroup
      ? currentGroupLevel + 1
      : (lastLineLevel === 0 ? 1 : (currentGroupLevel > 0 ? currentGroupLevel + 1 : Math.max(hasSequencedParents ? 2 : 1, lastLineLevel)));
    lastWasHangingGroup = false;
    lastWasValueLine = true;
    lastLineLevel = valLevel;
    return {
      lineIndex: idx + 1,
      text: line,
      hierarchyLevel: valLevel,
      outlineRole: 'VALUE_LINE',
      roleParamsKey: 'VALUE_LINE',
      boldLabel: false,
      boldValue: false
    };
  });
}

/**
 * 零用户库冷启动《人机协同治理清单 (Governance Action Ledger)》
 * 即使没有任何用户数据库或领域词库，人 + Agent 也能直接依据本清单完成 Context2 治理
 */
export function buildGovernanceActionLedger({
  context1 = null,
  governed = null,
  pendingGaps = [],
  emptyDecisions = [],
  conflicts = [],
  userConfigEntriesCount = 0,
  domainPackLoaded = false
} = {}) {
  const mode = userConfigEntriesCount > 0
    ? 'USER_CONFIGURED'
    : (domainPackLoaded ? 'PACK_ASSISTED' : 'COLD_START');

  const detectedConflicts = [...conflicts];
  const exo = auditExogenousInjection(context1, governed?.cn || governed);
  for (const iss of exo.issues) {
    detectedConflicts.push({ type: iss.code, message: iss.message });
  }

  const fingerprints = extractNumericAndCasFingerprints(context1);

  return {
    mode,
    canExecuteDirectly: pendingGaps.length === 0 && detectedConflicts.length === 0,
    summary: {
      gapsCount: pendingGaps.length,
      decisionsCount: emptyDecisions.length,
      conflictsCount: detectedConflicts.length,
      casFingerprintsCount: fingerprints.cas.length,
      numericFingerprintsCount: fingerprints.numbers.length
    },
    gaps: pendingGaps.map((g, idx) => ({
      id: `GAP-TM-${idx + 1}`,
      action: 'PROVIDE_TARGET_TRANSLATION',
      ...g
    })),
    decisions: emptyDecisions.map((d, idx) => ({
      id: `DECISION-${idx + 1}`,
      action: 'CHOOSE_PRUNE_OR_KEEP',
      options: ['PRUNE_ROW', 'KEEP_WITH_EMPTY_LABEL'],
      ...d
    })),
    conflicts: detectedConflicts.map((c, idx) => ({
      id: `CONFLICT-${idx + 1}`,
      action: 'CONFIRM_SOURCE_FACT',
      ...c
    })),
    fingerprints
  };
}

// =========================================================================
// 纯结构信号拆包与拓扑投影原语 (Structure-Driven Unpack & Topology Projection)
// =========================================================================

/**
 * 多序号打包双列 KV 通用拆分器：
 * 当左侧单元格包含 >=2 个 `\d+\.\d+` 序号标签，且右侧存在对应数量的换行/空白分段时，
 * 按 1:1 顺序拆分为多条独立 KV 记录（零章节/字段硬编码）。
 */
export function unpackMultiSeqKvRow(labelCell, valueCell, opts = undefined) {
  const lblRaw = String(labelCell || '').trim();
  const valRaw = String(valueCell || '').trim();
  if (!lblRaw) return [];

  const seqMatches = [...lblRaw.matchAll(/(?:^|\s)(\d+\.\d+[\s\S]*?)(?=\s+\d+\.\d+|$)/g)];
  if (seqMatches.length < 2) {
    return [{ label: sanitizeDegreeAndPunctuation(lblRaw, opts), value: sanitizeDegreeAndPunctuation(valRaw, opts) }];
  }

  const labels = seqMatches.map((m) => sanitizeDegreeAndPunctuation(m[1].trim(), opts));
  let values = valRaw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (values.length < labels.length) {
    const spaceSplit = valRaw.split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
    if (spaceSplit.length === labels.length) {
      values = spaceSplit;
    } else if (values.length === 1 && labels.length === 2) {
      const twoTokenSplit = valRaw.match(/^(\S+)\s+([＜<>≥≤]?\s*\d+.*)$/);
      if (twoTokenSplit) values = [twoTokenSplit[1], twoTokenSplit[2]];
    }
  }

  return labels.map((lbl, idx) => ({
    label: lbl,
    value: sanitizeDegreeAndPunctuation(values[idx] ?? (idx === 0 ? valRaw : ''), opts)
  }));
}

/**
 * 多列粘连数据行通用拆分器：
 * 依据存在换行或多 Token 的锚点列（优先 CAS 校验列），将单行粘连记录无损拆分为 N 行。
 */
export function unpackMultiColPackedRow(cells = [], opts = undefined) {
  const arr = (cells || []).map((c) => String(typeof c === 'string' ? c : (c?.text ?? '')).trim());
  if (arr.length === 0) return [];

  const splitCellLines = arr.map((text) => {
    const byNewline = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (byNewline.length > 1) return byNewline;
    const byMultiSpace = text.split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
    if (byMultiSpace.length > 1) return byMultiSpace;
    const casTokens = text.match(/\b\d{2,7}-\d{2}-\d\b/g);
    if (casTokens && casTokens.length > 1) {
      return text.split(/\s+/).map((s) => s.trim()).filter(Boolean);
    }
    return [text];
  });

  const maxRecords = Math.max(...splitCellLines.map((x) => x.length));
  if (maxRecords <= 1) return [arr];

  const rows = [];
  for (let i = 0; i < maxRecords; i++) {
    rows.push(splitCellLines.map((colItems) => sanitizeDegreeAndPunctuation(colItems[i] ?? '', opts)));
  }
  return rows;
}

/**
 * 单格 K:V 文本向目标拓扑投影器：
 * 当目标模板槽位为 2_COL_KV 而源文是单格通栏 `Label: Value` 时，按首个冒号边界自动拆成两列。
 */
export function projectColonTextToTopologyRow(text, targetGridType = '2_COL_KV', opts = undefined) {
  const clean = sanitizeDegreeAndPunctuation(text, opts);
  if (targetGridType !== '2_COL_KV') return [clean];
  const idxCn = clean.indexOf('：');
  const idxEn = clean.indexOf(':');
  let splitIdx = -1;
  if (idxCn > 0 && idxEn > 0) splitIdx = Math.min(idxCn, idxEn);
  else splitIdx = Math.max(idxCn, idxEn);

  if (splitIdx <= 0 || splitIdx >= clean.length - 1) return [clean, ''];
  const left = clean.slice(0, splitIdx + 1).trim();
  const right = clean.slice(splitIdx + 1).trim();
  return [left, right];
}

/**
 * 依据 L1 user_governance_policies 纯声明式策略对文本执行受控纠偏与标点归一化
 * (L2 零硬编码：仅消费外部传入的 typoCorrections 映射与 punctuationPolicy，不内置任何业务词)
 */
export function applyGovernancePolicyToText(text, policy = {}) {
  let out = String(text ?? '');
  if (!out || !policy || typeof policy !== 'object') return out;
  const corrections = policy.typoCorrections;
  if (corrections && typeof corrections === 'object') {
    for (const [wrong, right] of Object.entries(corrections)) {
      if (wrong && typeof right === 'string' && out.includes(wrong)) {
        out = out.split(wrong).join(right);
      }
    }
  }
  const punctMode = policy.punctuationPolicy?.normalizeColon;
  if (punctMode === 'zh') {
    out = out.replace(/^([^：:\r\n]{1,45}?):(\s*)/, (_, k, sp) => (
      /^(?:https?|ftp|\d{1,2})$/i.test(k.trim()) ? `${k}:${sp}` : `${k}：${sp}`
    ));
  } else if (punctMode === 'en') {
    out = out.replace(/^([^：:\r\n]{1,45}?)：(\s*)/, '$1: ');
  }
  return out;
}

export function countStructuredKvColonBoundaries(line) {
  const sanitized = String(line || '')
    .replace(/\b(?:https?|ftp):\/\//gi, ' ')
    .replace(/\b\d{1,4}:\d{1,4}(?::\d{1,4})?\b/g, ' ');
  const matches = sanitized.match(/(?:^|[\s。；;！？!?])[^：:\r\n。；;！？!?]{1,45}[：:]/g) || [];
  return matches.length;
}

/**
 * 纯结构检测单行内的标点混用与多键值挤行（COMPOUND_MULTI_KV_LINE vs PUNCTUATION_MIXED_COLON），
 * 供 Action Ledger 与机械分类提案区分“仅需改标点”与“必须结构拆分”两类问题。
 */
export function detectPunctuationMixedIssues(text) {
  const s = String(text || '').trim();
  if (!s) return [];
  const issues = [];
  const lines = s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (countStructuredKvColonBoundaries(line) >= 2) {
      issues.push({
        type: 'COMPOUND_MULTI_KV_LINE',
        structural: true,
        text: line
      });
    }
  }
  const firstLine = lines[0] || s;
  const kv = firstLine.match(/^([^：:]{1,45}?)([：:])\s*(.*)$/);
  if (kv && !/[。；！？!?]/.test(kv[1]) && !/^(?:https?|ftp)$/i.test(kv[1].trim()) && !/^\d{1,2}$/.test(kv[1].trim())) {
    const hasCjk = /[\u4e00-\u9fff]/.test(firstLine);
    if (hasCjk && kv[2] === ':') {
      issues.push({ type: 'PUNCTUATION_MIXED_COLON', structural: false, expected: '：', actual: ':', text: firstLine });
    } else if (!hasCjk && kv[2] === '：') {
      issues.push({ type: 'PUNCTUATION_MIXED_COLON', structural: false, expected: ':', actual: '：', text: firstLine });
    }
    return issues;
  }
  const semiKv = firstLine.match(/^([^：:；;。！？!?\n]{1,16})([；;])\s*(.+)$/);
  if (semiKv && semiKv[3].length >= 4) {
    issues.push({ type: 'CANDIDATE_KV_WITH_SEMICOLON', structural: false, expected: '：', actual: semiKv[2], candidateLabel: semiKv[1].trim(), text: firstLine });
  }
  return issues;
}

/**
 * 纯 L1 注入驱动的多同级标签粘连检测器（L2 零业务字面量）：
 * 若单行文本同时命中 >= 2 个不同已启用的 L1 user_label_mappings 标签（含别名），
 * 则触发 COMPOUND_SIBLING_LABELS_UNSPLIT 结构标红，要求 Agent 拆分为独立同级节点。
 */
export function detectCompoundRegisteredLabels(text, labelMappings = [], sectionHint = '') {
  const raw = String(text || '').trim();
  const mappings = Array.isArray(labelMappings) ? labelMappings.filter((m) => m && m.enabled !== false) : [];
  if (!raw || mappings.length < 2) return [];
  const activeMappings = mappings.filter((m) => !m.sectionHint || !sectionHint || String(m.sectionHint) === String(sectionHint));
  if (activeMappings.length < 2) return [];

  const aliasEntries = [];
  for (const m of activeMappings) {
    const id = String(m.id || m.sourceLabel || m.targetLabel || '');
    if (!id) continue;
    const rawAliases = [m.sourceLabel, ...(Array.isArray(m.aliases) ? m.aliases : [])]
      .map((a) => String(a || '').replace(/[：:]$/, '').trim())
      .filter((a) => a.length >= 2);
    for (const alias of rawAliases) {
      aliasEntries.push({ id, alias, lower: alias.toLowerCase(), isAscii: /^[\x00-\x7f]+$/.test(alias) });
    }
  }
  aliasEntries.sort((a, b) => b.alias.length - a.alias.length);

  const issues = [];
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const lowerLine = line.toLowerCase();
    const occupied = [];
    const matchedIds = new Set();
    const matchedLabels = [];
    for (const entry of aliasEntries) {
      if (matchedIds.has(entry.id)) continue;
      let searchFrom = 0;
      while (searchFrom < lowerLine.length) {
        const idx = lowerLine.indexOf(entry.lower, searchFrom);
        if (idx < 0) break;
        const end = idx + entry.lower.length;
        searchFrom = idx + 1;
        if (entry.isAscii) {
          const prevCh = idx > 0 ? lowerLine[idx - 1] : '';
          const nextCh = end < lowerLine.length ? lowerLine[end] : '';
          if (/[a-z0-9]/.test(prevCh) || /[a-z0-9]/.test(nextCh)) continue;
        }
        const overlaps = occupied.some(([s, e]) => idx < e && end > s);
        if (overlaps) continue;
        occupied.push([idx, end]);
        matchedIds.add(entry.id);
        matchedLabels.push(entry.alias);
        break;
      }
    }
    if (matchedIds.size >= 2) {
      issues.push({
        type: 'COMPOUND_SIBLING_LABELS_UNSPLIT',
        structural: true,
        matchedLabels,
        text: line
      });
    }
  }
  return issues;
}

/**
 * L2 纯通用结构异常检测（零业务词、零固定章节号）：
 * 1. 检测任意节内的数字序列断层（如 X.1 后直接跳到 X.3）
 * 2. 检测在最后一个编号子节之后孤立追加的未归位条目
 */
export function detectUniversalSectionAnomalies(lines = [], sectionNumber = null, options = {}) {
  const arr = Array.isArray(lines) ? lines.map((l) => String(l || '').trim()).filter(Boolean) : [];
  const anomalies = [];
  if (arr.length === 0) return anomalies;

  const seqItems = [];
  arr.forEach((line, idx) => {
    const m = line.match(/^(\d+)\.(\d+)(?!\d)/);
    if (m) {
      seqItems.push({ major: Number(m[1]), minor: Number(m[2]), idx, line });
    }
  });

  if (seqItems.length >= 2) {
    for (let i = 1; i < seqItems.length; i++) {
      const prev = seqItems[i - 1];
      const curr = seqItems[i];
      if (curr.major === prev.major && curr.minor - prev.minor > 1) {
        const missingNums = [];
        for (let k = prev.minor + 1; k < curr.minor; k++) missingNums.push(`${curr.major}.${k}`);
        anomalies.push({
          sectionNumber: sectionNumber ?? curr.major,
          severity: 'RED_WARNING',
          issue: 'SEQUENCE_GAP_DETECTED',
          text: `${prev.line} -> ${curr.line}`,
          reason: `检测到编号序列断层（缺失 ${missingNums.join(', ')}），需 Agent 核实是否遗漏父级编号或存在未归位分组`,
          resolvedByAgent: false
        });
      }
    }
  }
  if (Array.isArray(options?.classifiedNodes)) {
    const orphanRes = hasOrphanIndentedChildBeforeParent(options.classifiedNodes);
    if (orphanRes.orphan) {
      anomalies.push({
        sectionNumber,
        severity: 'RED_WARNING',
        issue: 'ORPHAN_INDENTED_CHILD_WITHOUT_PARENT',
        text: String(orphanRes.node?.text || ''),
        reason: '检测到无前置父级节点却带有子级缩进的孤立条目，禁止直接渲染为子级缩进',
        resolvedByAgent: false
      });
    }
  }
  const advisories = scanAdvisoryPolicies(
    arr.join('\n'),
    sectionNumber,
    options?.advisoryPolicies || []
  );
  for (const adv of advisories) {
    anomalies.push({
      sectionNumber: sectionNumber ?? adv.sectionNumber,
      severity: 'WARNING',
      issue: adv.code || 'POLICY_ADVISORY',
      text: adv.matched,
      reason: adv.message,
      resolvedByAgent: false
    });
  }
  return anomalies;
}

/**
 * 依据 L1 user_label_mappings 执行非标标签归一化与缺失父级分组补全
 * (L2 零硬编码：完全消费外部数据库映射规则，不内置任何业务词)
 */
export function applyLabelMappingsAndParentRestore(lines = [], labelMappings = [], sectionHint = '', options = {}) {
  const list = Array.isArray(lines) ? lines : [];
  if (options?.sourceLanguage === 'en') return list;
  const mappings = Array.isArray(labelMappings) ? labelMappings.filter((m) => m && m.enabled !== false) : [];
  if (!list.length || !mappings.length) return list;

  const activeMappings = mappings.filter((m) => !m.sectionHint || !sectionHint || String(m.sectionHint) === String(sectionHint));
  if (!activeMappings.length) return list;

  const normKey = (s) => String(s || '').replace(/[：:；;\s]/g, '').toLowerCase();
  const normBase = (s) => String(s || '').replace(/^\d+(?:\.\d+)*[\s\t]*/, '').replace(/[：:；;\s]/g, '').toLowerCase();
  const conditionalParentPatterns = Array.isArray(options?.conditionalParentPatterns) ? options.conditionalParentPatterns : [];
  const isConditionalParentGroup = (pg) => {
    if (!pg || conditionalParentPatterns.length === 0) return false;
    const rawPg = String(pg).trim();
    const stemPg = normalizeHeadingStem(rawPg);
    return conditionalParentPatterns.some((re) => re instanceof RegExp && (re.test(rawPg) || re.test(stemPg)));
  };
  const lookup = new Map();
  for (const m of activeMappings) {
    const keys = [m.sourceLabel, ...(Array.isArray(m.aliases) ? m.aliases : [])].filter(Boolean);
    for (const k of keys) {
      const nk = normKey(k);
      if (nk && !lookup.has(nk)) lookup.set(nk, m);
    }
  }

  const out = [];
  let activeParentGroup = '';
  for (const raw of list) {
    const line = String(raw || '').trim();
    if (!line) continue;
    const sepMatch = line.match(/^([^：:；;]{1,45}?)([：:；;])\s*(.*)$/);
    const candKey = sepMatch ? normKey(sepMatch[1]) : normKey(line);
    const matched = lookup.get(candKey) || null;
    if (matched) {
      const hasVal = Boolean(sepMatch && (sepMatch[3] || '').trim());
      if (!hasVal && matched.parentGroup && normBase(line) === normBase(matched.parentGroup)) {
        if (normBase(activeParentGroup) !== normBase(matched.parentGroup)) {
          out.push(matched.parentGroup);
          activeParentGroup = matched.parentGroup;
        }
        continue;
      }
      if (matched.parentGroup && normBase(activeParentGroup) !== normBase(matched.parentGroup)) {
        const lastOut = out.length > 0 ? out[out.length - 1] : '';
        if (!isConditionalParentGroup(matched.parentGroup) && normBase(lastOut) !== normBase(matched.parentGroup)) {
          out.push(matched.parentGroup);
        }
        activeParentGroup = matched.parentGroup;
      }
      const val = sepMatch ? (sepMatch[3] || '').trim() : '';
      const targetLbl = matched.targetLabel;
      const hasColon = /[：:]$/.test(targetLbl);
      out.push(val ? `${hasColon ? targetLbl : `${targetLbl}：`}${val}` : targetLbl);
      if (!val && !matched.parentGroup) activeParentGroup = targetLbl;
    } else {
      if (sepMatch && !sepMatch[3]) activeParentGroup = line;
      else if (/^\d+\.\d+/.test(line) && !sepMatch) activeParentGroup = line;
      out.push(line);
    }
  }
  return out;
}

/**
 * L2 通用协同分类器：基于通用结构特征生成机械分类提案、置信度与冲突标记
 * （纯结构判断，禁止硬编码企业名/固定章节/业务词）
 */
export function buildMechanicalClassificationProposal(node = {}, l1Context = {}) {
  const text = String(node?.textCn || node?.text || '').trim();
  const conflictFlags = [];
  const punctIssues = text ? detectPunctuationMixedIssues(text) : [];
  const multiKvIssues = punctIssues.filter((i) => i.type === 'COMPOUND_MULTI_KV_LINE');
  const formatPunctIssues = punctIssues.filter((i) => i.type !== 'COMPOUND_MULTI_KV_LINE');
  if (multiKvIssues.length > 0) {
    conflictFlags.push({
      code: 'COMPOUND_MULTI_KV_LINE',
      structural: true,
      count: multiKvIssues.length,
      message: '检测到单行粘连多组键值（>=2 有效冒号边界），必须由 Agent 执行结构拆分或重构，禁止仅改冒号敷衍通过'
    });
  } else if (formatPunctIssues.length > 0) {
    conflictFlags.push({
      code: 'PUNCTUATION_MIXED_CANDIDATE',
      structural: false,
      count: formatPunctIssues.length,
      message: '检测到疑似标点/分号拼接多条候选标签或值，需 Agent 确认是否拆分'
    });
  }
  const labelMappings = Array.isArray(l1Context?.labelMappings) ? l1Context.labelMappings : [];
  const secHint = node?.sectionNumber !== undefined && node?.sectionNumber !== null ? String(node.sectionNumber) : '';
  const compoundLabelIssues = (text && labelMappings.length >= 2)
    ? detectCompoundRegisteredLabels(text, labelMappings, secHint)
    : [];
  if (compoundLabelIssues.length > 0) {
    conflictFlags.push({
      code: 'COMPOUND_SIBLING_LABELS_UNSPLIT',
      structural: true,
      matchedLabels: compoundLabelIssues[0].matchedLabels,
      message: `检测到单行粘连多个同级已注册标签（${compoundLabelIssues[0].matchedLabels.join(' + ')}），必须拆分为独立同级节点`
    });
  }
  if (!text) {
    conflictFlags.push({ code: 'EMPTY_TEXT', structural: false, message: '节点文本为空' });
  }
  const hasExplicitRole = Boolean(node?.roleParamsKey || node?.role);
  const confidence = conflictFlags.length > 0 ? 0.65 : (hasExplicitRole ? 0.92 : 0.75);
  const ruleSources = ['L2_STRUCTURAL_GEOMETRY'];
  if (l1Context?.l1Applied) ruleSources.push('L1_USER_POLICY_OR_MAPPING');

  return {
    roleParamsKey: node?.roleParamsKey || node?.role || 'LEAF_KV',
    hierarchyLevel: Number.isFinite(Number(node?.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
    confidence,
    ruleSource: ruleSources.join('+'),
    l1Applied: Boolean(l1Context?.l1Applied),
    conflictFlags
  };
}

/**
 * 解析 Agent 提交的 Context2.md + 确认参数
 */
export function parseAgentContext2Markdown(markdownText = '', confirmedParams = null) {
  const md = String(markdownText || '');
  let parsed = confirmedParams && typeof confirmedParams === 'object' ? JSON.parse(JSON.stringify(confirmedParams)) : null;

  if (!parsed && md.trim()) {
    const commentMatch = md.match(/<!--\s*CONTEXT2_PARAMS:\s*([\s\S]*?)\s*-->/);
    if (commentMatch) {
      try {
        parsed = JSON.parse(commentMatch[1]);
      } catch (err) {
        console.warn('[context-universal-governor] CONTEXT2_PARAMS comment JSON parse failed:', err?.message || err);
      }
    }
    if (!parsed) {
      const fenceMatch = md.match(/```json\s*(?:\/\/\s*CONTEXT2_PARAMS[^\n]*\n)?([\s\S]*?)```/i);
      if (fenceMatch) {
        try {
          parsed = JSON.parse(fenceMatch[1]);
        } catch (err) {
          console.warn('[context-universal-governor] CONTEXT2_PARAMS fence JSON parse failed:', err?.message || err);
        }
      }
    }
  }
  return parsed;
}

function hashPayloadDualFnv1a(payload) {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * 计算分类结构体的纯 JS 确定性指纹（浏览器/Node 通用，零 node:* 依赖），
 * 用于检测是否对机械预处理结果“原样照抄盖章”。
 */
export function computeClassificationStructureDigest(sections = {}, unifiedNodes = {}) {
  const serializeMap = (obj) => {
    if (!obj || typeof obj !== 'object') return [];
    return Object.keys(obj).sort().map((k) => [
      k,
      Array.isArray(obj[k])
        ? obj[k].map((item) => [
            String(item?.textCn || item?.text || '').trim(),
            String(item?.roleParamsKey || item?.role || ''),
            Number(item?.hierarchyLevel ?? 0),
            Boolean(item?.boldLabel),
            Boolean(item?.boldValue)
          ])
        : []
    ]);
  };
  const payload = JSON.stringify({
    sections: serializeMap(sections),
    unifiedNodes: serializeMap(unifiedNodes)
  });
  return hashPayloadDualFnv1a(payload);
}

/**
 * 标点无关的结构骨架指纹（Punctuation-Invariant Structural Skeleton Digest）：
 * 归一化全半角冒号/分号/括号与空白后再哈希节点数、角色、层级、标签/值拆分边界与网格形态，
 * 专门用于拦截对结构性 RED_WARNING 章节“仅替换冒号而不做任何结构重组”的敷衍绕过。
 */
export function computeStructuralSkeletonDigest(sections = {}, unifiedNodes = {}) {
  const normSkeleton = (s) => String(s || '').replace(/[：:；;（）()\[\]\s\u3000]+/g, '').toLowerCase();
  const serializeMap = (obj) => {
    if (!obj || typeof obj !== 'object') return [];
    return Object.keys(obj).sort().map((k) => [
      k,
      Array.isArray(obj[k])
        ? obj[k].map((item) => [
            normSkeleton(item?.textCn || item?.text || ''),
            normSkeleton(item?.labelText || item?.labelCn || ''),
            normSkeleton(item?.valueText || item?.valueCn || ''),
            String(item?.roleParamsKey || item?.role || ''),
            Number(item?.hierarchyLevel ?? 0),
            String(item?.placement?.gridType || item?.gridType || ''),
            Boolean(item?.boldLabel),
            Boolean(item?.boldValue)
          ])
        : []
    ]);
  };
  const payload = JSON.stringify({
    sections: serializeMap(sections),
    unifiedNodes: serializeMap(unifiedNodes)
  });
  return hashPayloadDualFnv1a(payload);
}

export const STRUCTURAL_RED_WARNING_ISSUES = Object.freeze(new Set([
  'COMPOUND_MULTI_KV_LINE',
  'COMPOUND_SIBLING_LABELS_UNSPLIT',
  'SEQUENCE_GAP_DETECTED',
  'MIGRATED_NOTE_UNPLACED'
]));

/**
 * Context 2 双形态正式回传机械门禁：
 * 严禁机械预处理结果直接流入编辑器；必须由 Agent 逐项确认并回传：
 * 形态 A: Context2.md + 确认参数
 * 形态 B: Agent 修改并提交的正式 Context2 结构化结果 (classification JSON)
 */
export function verifyAgentContext2Submission({
  classificationSubmission = null,
  context2MdText = null,
  confirmedParams = null,
  governanceGuards = null,
  enforceUserRulingGuard = false
} = {}) {
  let submission = classificationSubmission;
  let submissionMode = 'FORMAL_CONTEXT2_JSON';

  if (context2MdText && String(context2MdText).trim()) {
    submissionMode = 'CONTEXT2_MD_AND_PARAMS';
    const mdParsed = parseAgentContext2Markdown(context2MdText, confirmedParams);
    if (!mdParsed) {
      return {
        passed: false,
        submissionMode,
        totalItems: 0,
        confirmedCount: 0,
        unconfirmedItems: [],
        hierarchyErrors: [],
        errors: [{ code: 'CONTEXT2_MD_PARAMS_MISSING', message: 'Context2.md 中缺少可解析的 CONTEXT2_PARAMS 确认参数块' }],
        resolvedClassification: null,
        verifiedAt: new Date().toISOString()
      };
    }
    submission = mdParsed;
  }

  if (!submission || typeof submission !== 'object') {
    return {
      passed: false,
      submissionMode,
      totalItems: 0,
      confirmedCount: 0,
      unconfirmedItems: [],
      hierarchyErrors: [],
      errors: [{ code: 'CONTEXT2_AGENT_SUBMISSION_MISSING', message: '未收到 Agent 提交的正式 Context2 结果或 Context2.md' }],
      resolvedClassification: null,
      verifiedAt: new Date().toISOString()
    };
  }

  const errors = [];
  const meta = submission.__review_meta__ || {};
  if (meta.isMechanicalPreprocessingOnly === true && meta.reviewedByAgent !== true) {
    errors.push({
      code: 'MECHANICAL_PREPROCESSING_FORBIDDEN',
      message: '机械预处理结果禁止直接流入编辑器，必须经过 Agent 逐项确认并回传正式结果'
    });
  }
  if (meta.reviewedByAgent !== true) {
    errors.push({
      code: 'CONTEXT2_AGENT_REVIEW_REQUIRED',
      message: '__review_meta__.reviewedByAgent 必须为 true'
    });
  }

  const unconfirmedItems = [];
  const hierarchyErrors = [];
  let totalItems = 0;
  let confirmedCount = 0;

  const distinctNotes = new Set();
  const inspectMap = (mapObj, groupName) => {
    if (!mapObj || typeof mapObj !== 'object') return;
    for (const [secKey, arr] of Object.entries(mapObj)) {
      if (!Array.isArray(arr)) continue;
      arr.forEach((item, idx) => {
        totalItems++;
        const rev = item?.agentReview || {};
        const isConfirmed = item?.confirmedByAgent === true
          || rev.confirmedByAgent === true
          || rev.status === 'CONFIRMED'
          || rev.status === 'MODIFIED';
        if (isConfirmed) {
          confirmedCount++;
          const noteStr = String(rev.note || '').trim();
          if (noteStr) distinctNotes.add(noteStr);
        } else {
          unconfirmedItems.push({
            location: `${groupName}.section[${secKey}][${idx}]`,
            text: String(item?.textCn || item?.text || '').slice(0, 80),
            status: rev.status || 'PENDING_AGENT_CONFIRM'
          });
        }
        const lvl = Number(item?.hierarchyLevel ?? 0);
        const maxAllowedLvl = Number(governanceGuards?.maxOutlineDepth ?? meta?.l1GuidanceManifest?.maxOutlineDepth ?? 6);
        if (!Number.isFinite(lvl) || lvl < 0 || lvl > maxAllowedLvl) {
          hierarchyErrors.push({
            location: `${groupName}.section[${secKey}][${idx}]`,
            hierarchyLevel: item?.hierarchyLevel,
            message: `hierarchyLevel 超出合法范围 [0..${maxAllowedLvl}]`
          });
        }
        if (item?.hasSplitParts && item?.labelText && item?.valueText) {
          if (['VALUE_LINE', 'EXPLANATION'].includes(item.labelRole) || ['SEQUENCED_LABEL', 'SUB_LABEL', 'SECTION_HEADER'].includes(item.valueRole)) {
            hierarchyErrors.push({
              location: `${groupName}.section[${secKey}][${idx}]`,
              message: `标签与值角色混淆 (labelRole=${item.labelRole}, valueRole=${item.valueRole})`
            });
          }
        }
        if (groupName === 'sections' && idx > 0) {
          const prevItem = arr[idx - 1];
          const prevRole = prevItem?.roleParamsKey || prevItem?.role;
          const curRole = item?.roleParamsKey || item?.role;
          if (prevRole === 'SUB_LABEL' && !String(prevItem?.valueCn || prevItem?.valueText || '').trim() && curRole === 'VALUE_LINE') {
            const prevLvl = Number(prevItem?.hierarchyLevel ?? 1);
            if (lvl !== prevLvl + 1) {
              hierarchyErrors.push({
                location: `${groupName}.section[${secKey}][${idx}]`,
                message: `空值子标签 (${prevLvl}) 与其紧邻值行 (${lvl}) 层级未保持 +1 缩进分离`
              });
            }
          }
        }
      });
    }
  };

  inspectMap(submission.sections, 'sections');
  inspectMap(submission.unifiedNodes, 'unifiedNodes');

  for (const [groupName, nodeMap] of [['sections', submission.sections], ['unifiedNodes', submission.unifiedNodes]]) {
    if (!nodeMap || typeof nodeMap !== 'object') continue;
    for (const [secKey, arr] of Object.entries(nodeMap)) {
      if (!Array.isArray(arr)) continue;
      const hasOutlineNode = arr.some((it) => {
        const rawRk = String(it?.roleParamsKey || it?.role || '');
        const rk = normalizeRoleKey(rawRk);
        return rk === 'VALUE_LINE'
          || rk === 'SEQUENCED_LABEL'
          || (rk === 'SUB_LABEL' && Number(it?.hierarchyLevel ?? 0) >= 2)
          || Boolean(it?.outlineRole)
          || it?.placement?.gridType === 'full_width'
          || it?.gridType === 'full_width';
      });
      if (!hasOutlineNode) continue;
      const orphanRes = hasOrphanIndentedChildBeforeParent(arr);
      if (orphanRes.orphan) {
        hierarchyErrors.push({
          location: `${groupName}.section[${secKey}]`,
          message: `无父级节点禁止子级值缩进 (${String(orphanRes.node?.textCn || orphanRes.node?.text || '').slice(0, 60)})`
        });
      }
    }
  }

  const collectedNotes = [
    { text: submission.__review_meta__?.reviewerNote, section: null, topic: '' },
    { text: submission.reviewerNote, section: null, topic: '' },
    ...((Array.isArray(submission.sections) ? [] : Object.entries(submission.sections || {})).flatMap(([secK, items]) =>
      (Array.isArray(items) ? items : []).map((it) => ({ text: it?.agentReview?.note, section: secK, topic: '' }))
    )),
    ...((Array.isArray(submission.unifiedNodes) ? [] : Object.entries(submission.unifiedNodes || {})).flatMap(([secK, items]) =>
      (Array.isArray(items) ? items : []).map((it) => ({ text: it?.agentReview?.note, section: secK, topic: '' }))
    )),
    ...((Array.isArray(submission.contentPolicyReviews) ? submission.contentPolicyReviews : []).flatMap((r) => [
      { text: r?.reason, section: r?.sectionNumber ?? null, topic: r?.topic || r?.issue || '' },
      { text: r?.resolution, section: r?.sectionNumber ?? null, topic: r?.topic || r?.issue || '' },
      { text: r?.agentNote, section: r?.sectionNumber ?? null, topic: r?.topic || r?.issue || '' },
      { text: r?.resolutionRationale, section: r?.sectionNumber ?? null, topic: r?.topic || r?.issue || '' },
      { text: r?.structuralAuditResolution, section: r?.sectionNumber ?? null, topic: r?.topic || r?.issue || '' }
    ]))
  ];
  const claimPat = governanceGuards?.unbackedRulingClaimPattern
    || submission.__review_meta__?.l1GuidanceManifest?.unbackedRulingClaimPattern
    || meta?.governanceGuards?.unbackedRulingClaimPattern
    || null;
  const fabricatedClaim = findUnbackedUserRulingClaim({
    notes: collectedNotes,
    userRulings: submission.userRulings || submission.__review_meta__?.userRulings || null,
    claimPattern: claimPat,
    failClosedOnMissingPattern: Boolean(enforceUserRulingGuard)
  });
  if (fabricatedClaim.blocked) {
    errors.push({
      code: fabricatedClaim.code,
      message: `检测到缺乏 userRulings 结构化凭据的伪造用户裁定声明: ${fabricatedClaim.excerpts.join('; ')}`
    });
  }

  if (unconfirmedItems.length > 0) {
    errors.push({
      code: 'CONTEXT2_PER_ITEM_CONFIRMATION_REQUIRED',
      message: `尚有 ${unconfirmedItems.length} 项未经过 Agent 逐项确认`
    });
  }
  if (confirmedCount >= 20 && distinctNotes.size <= 1) {
    errors.push({
      code: 'CONTEXT2_BOILERPLATE_BATCH_DETECTED',
      message: 'AWAITING_CALLER_COGNITIVE_ACTION: 检测到全量节点使用单一模板句批量代签，禁止跳过逐节实质性审校！'
    });
  }
  if (hierarchyErrors.length > 0) {
    errors.push({
      code: 'CONTEXT2_INVALID_HIERARCHY',
      message: `存在 ${hierarchyErrors.length} 项非法层级参数`
    });
  }

  const policyReviews = Array.isArray(submission.contentPolicyReviews) ? submission.contentPolicyReviews : [];
  const unresolvedPolicyReviews = policyReviews.filter((r) => r && r.resolvedByAgent !== true);
  if (unresolvedPolicyReviews.length > 0) {
    errors.push({
      code: 'CONTENT_POLICY_REVIEWS_UNRESOLVED',
      message: `尚有 ${unresolvedPolicyReviews.length} 条 contentPolicyReviews 未由 Agent 逐条消解 (resolvedByAgent !== true)`
    });
  }

  if (meta.mechanicalDigest && (policyReviews.length > 0 || meta.hasMechanicalConflicts === true)) {
    const currentDigest = computeClassificationStructureDigest(submission.sections, submission.unifiedNodes);
    if (currentDigest === meta.mechanicalDigest) {
      errors.push({
        code: 'CONTEXT2_RUBBER_STAMP_DETECTED',
        message: '检测到对存在冲突的机械预处理包原样照抄盖章（内容/层级与机械预处理完全一致），禁止直接流入编辑器！请由 Agent 实质性审校并修正后再回传。'
      });
    }
  }

  if (meta.sectionDigests && typeof meta.sectionDigests === 'object') {
    const redSections = new Set(
      policyReviews
        .filter((r) => r && r.severity === 'RED_WARNING' && r.sectionNumber !== undefined)
        .map((r) => String(r.sectionNumber))
    );
    for (const secKey of redSections) {
      const origSecDigest = meta.sectionDigests[secKey];
      if (!origSecDigest) continue;
      const secOnly = submission.sections?.[secKey] ? { [secKey]: submission.sections[secKey] } : {};
      const uniOnly = submission.unifiedNodes?.[secKey] ? { [secKey]: submission.unifiedNodes[secKey] } : {};
      const curSecDigest = computeClassificationStructureDigest(secOnly, uniOnly);
      if (curSecDigest === origSecDigest) {
        errors.push({
          code: 'CONTEXT2_RED_WARNING_NO_STRUCTURAL_ACTION',
          message: `第 ${secKey} 节存在 RED_WARNING 标红告警，但 Agent 仅修改了状态标记而未对该节做任何实质性结构/内容修正，禁止放行！`
        });
        continue;
      }
      const origSkeletonDigest = meta.sectionSkeletonDigests?.[secKey];
      const secStructuralReds = policyReviews.filter(
        (r) => r && String(r.sectionNumber) === secKey && r.severity === 'RED_WARNING' && STRUCTURAL_RED_WARNING_ISSUES.has(String(r.issue || ''))
      );
      if (origSkeletonDigest && secStructuralReds.length > 0) {
        const curSkeletonDigest = computeStructuralSkeletonDigest(secOnly, uniOnly);
        const allExplicitlyJustified = secStructuralReds.every(
          (r) => typeof r.structuralAuditResolution === 'string' && r.structuralAuditResolution.trim().length >= 6
        );
        if (curSkeletonDigest === origSkeletonDigest && !allExplicitlyJustified) {
          errors.push({
            code: 'CONTEXT2_RED_WARNING_PUNCTUATION_ONLY_BYPASS',
            message: `AWAITING_CALLER_COGNITIVE_ACTION: 第 ${secKey} 节存在 ${secStructuralReds.length} 条结构性 RED_WARNING（如多键值挤行/双同级标签粘连），但仅检测到标点/空格替换而无任何结构拆分或重组，禁止敷衍绕过！`
          });
        }
      }
    }
  }

  const l1ReceiptCheck = verifyL1GuidanceReceipt({ submission });
  if (l1ReceiptCheck.enforced && !l1ReceiptCheck.ok) {
    errors.push(...l1ReceiptCheck.errors);
  }

  return {
    passed: errors.length === 0,
    submissionMode,
    totalItems,
    confirmedCount,
    unconfirmedItems,
    unresolvedPolicyReviews,
    hierarchyErrors,
    l1ReceiptEnforced: l1ReceiptCheck.enforced,
    errors,
    resolvedClassification: submission.sections || submission,
    resolvedUnifiedNodes: submission.unifiedNodes || null,
    verifiedAt: new Date().toISOString()
  };
}

/**
 * 通用 L1 策略条件自动比对器（零业务词、零规则名指针）
 * 将当前处理单元的结构/拓扑/文本特征与 L1 自描述策略 match 条件自动比对。
 */
export function matchPolicyCondition(match = {}, unit = {}, context = {}) {
  if (!match || typeof match !== 'object') return false;
  if (match.isNonHazardous !== undefined && Boolean(context.isNonHazardous) !== Boolean(match.isNonHazardous)) return false;
  if (match.policyFlag && !context.policyFlags?.[match.policyFlag]) return false;
  const hasValidCellCount = unit.cellCount !== undefined
    && unit.cellCount !== null
    && String(unit.cellCount).trim() !== ''
    && Number.isFinite(Number(unit.cellCount));
  if (match.excludeMultiCol) {
    const inferredMultiCol = unit.hasMultiCol === true
      || (unit.hasMultiCol === undefined && hasValidCellCount && Number(unit.cellCount) >= 3);
    const missingGeometry = unit.hasMultiCol === undefined && !hasValidCellCount;
    if (inferredMultiCol || missingGeometry) return false;
  }
  if (match.cellCount !== undefined && (!hasValidCellCount || Number(unit.cellCount) !== Number(match.cellCount))) return false;
  if (match.minCellCount !== undefined && (!hasValidCellCount || Number(unit.cellCount) < Number(match.minCellCount))) return false;
  if (match.maxCellCount !== undefined && (!hasValidCellCount || Number(unit.cellCount) > Number(match.maxCellCount))) return false;
  if (Array.isArray(match.allowedSections) && match.allowedSections.length > 0) {
    const rawSec = unit.sectionNumber;
    const hasSec = rawSec !== undefined && rawSec !== null && String(rawSec).trim() !== '';
    const secNum = hasSec ? Number(rawSec) : NaN;
    if (!Number.isFinite(secNum) || !match.allowedSections.map(Number).includes(secNum)) return false;
  }
  if (match.sectionRole && unit.sectionRole !== match.sectionRole) return false;

  const testRe = (pat, target, flags = 'i') => {
    if (!pat) return true;
    const re = pat instanceof RegExp ? pat : new RegExp(pat, flags);
    return re.test(String(target || ''));
  };

  if (match.textPattern && !testRe(match.textPattern, unit.text, match.flags)) return false;
  if (match.labelOrKeyPattern) {
    const hit = testRe(match.labelOrKeyPattern, unit.label, match.flags) || testRe(match.labelOrKeyPattern, unit.slotKey, match.flags);
    if (!hit) return false;
  }
  if (match.cleanKeyPattern && !testRe(match.cleanKeyPattern, unit.cleanKey, match.flags)) return false;
  if (match.hasItemPattern) {
    const items = Array.isArray(unit.items) ? unit.items : [];
    const hit = items.some((it) => testRe(match.hasItemPattern, it?.cleanKey || it?.labelCn || it?.textCn || '', match.flags));
    if (!hit) return false;
  }
  return true;
}

/**
 * 协同自动发现：从 L1 全量策略集合中自动匹配适用于当前单元的策略（按 priority 升序）
 */
export function discoverMatchingPolicies(stage, unit = {}, l1Policies = [], context = {}) {
  if (!Array.isArray(l1Policies) || l1Policies.length === 0) return [];
  return l1Policies
    .filter((p) => p && p.enabled !== false && p.stage === stage && matchPolicyCondition(p.match, unit, context))
    .sort((a, b) => Number(a.priority ?? 100) - Number(b.priority ?? 100));
}

/**
 * 通用原子算子注册表 (Universal Operators — 仅消费拓扑参数与策略入参，零具体业务要求)
 */
export const UNIVERSAL_OPERATORS = Object.freeze({
  skip_slot() {
    return { action: 'SKIP' };
  },

  mark_migrated(_unit, params = {}) {
    return { action: 'MIGRATE', role: params.role || 'MIGRATED_NOTE', note: params.note || '' };
  },

  append_model_if_missing(unit, _params = {}, _effectiveTopology = null, context = {}) {
    const modelCode = String(context.modelCode || '').trim();
    const val = String(unit.value || '').trim();
    if (!modelCode || !val || val.toUpperCase().includes(modelCode.toUpperCase())) {
      return { action: 'NOOP', value: val };
    }
    return { action: 'UPDATED', value: `${val} ${modelCode}`.trim(), appendedModel: modelCode };
  },

  text_replace_and_split(unit, params = {}, _effectiveTopology = null, context = {}) {
    const rawLines = Array.isArray(unit.lines) ? [...unit.lines] : [];
    const replacements = Array.isArray(params.replacements) ? params.replacements : [];
    const splitRules = Array.isArray(params.splitRules) ? params.splitRules : [];

    const normalize = (line) => {
      let out = String(line || '');
      for (const r of replacements) {
        if (!r?.pattern) continue;
        const re = new RegExp(r.pattern, r.flags || 'g');
        out = out.replace(re, r.replacement ?? '');
      }
      return out;
    };

    let lines = [];
    for (const rawLine of rawLines) {
      const l = normalize(rawLine);
      let splitApplied = false;
      for (const sr of splitRules) {
        if (!sr?.pattern) continue;
        const m = l.match(new RegExp(sr.pattern, sr.flags || ''));
        if (m) {
          const first = sr.firstSuffix ? `${m[1]}${sr.firstSuffix}` : m[1].trim();
          const second = m[2].trim();
          lines.push(first, second);
          splitApplied = true;
          break;
        }
      }
      if (!splitApplied) lines.push(l);
    }

    if (params.unwrapSoftWraps && context.unwrapMultiLineValues !== false) {
      lines = stitchSoftWrappedOutlineLines(lines, {
        nextLineStartPattern: params.nextLineStartPattern,
        continuationStartPattern: params.continuationStartPattern,
        headingLinePattern: params.headingLinePattern
      });
    }

    if (params.unwrapCommaContinuations && context.unwrapMultiLineValues !== false) {
      const nextStartRe = params.nextLineStartPattern ? new RegExp(params.nextLineStartPattern, 'i') : null;
      const commaEndRe = /[,，、]$/;
      for (let i = 0; i < lines.length - 1;) {
        if (commaEndRe.test(lines[i]) && (!nextStartRe || !nextStartRe.test(lines[i + 1]))) {
          lines[i] = `${lines[i]}${lines[i + 1]}`;
          lines.splice(i + 1, 1);
        } else {
          i++;
        }
      }
    }

    if (Array.isArray(params.emptyCompletions)) {
      for (const ec of params.emptyCompletions) {
        const triggerRe = new RegExp(ec.triggerPattern, 'i');
        const nextBoundaryRe = ec.nextBoundaryPattern ? new RegExp(ec.nextBoundaryPattern, 'i') : null;
        for (let i = 0; i < lines.length; i++) {
          if (triggerRe.test(lines[i])) {
            const nxt = (lines[i + 1] || '').trim();
            if (!nxt || !nextBoundaryRe || nextBoundaryRe.test(nxt)) {
              lines[i] = ec.completedLine;
            }
          }
        }
      }
    }

    const upgradeSpecs = Array.isArray(params.parentUpgrades)
      ? params.parentUpgrades
      : (params.parentUpgrade ? [params.parentUpgrade] : []);
    for (const up of upgradeSpecs) {
      if (!up?.presentSeqPattern || !up?.bareParentPattern) continue;
      const seqRe = new RegExp(up.presentSeqPattern, 'i');
      const bareRe = new RegExp(up.bareParentPattern, 'i');
      const hasSeq = lines.some((l) => seqRe.test(l));
      if (!hasSeq) {
        for (let i = 0; i < lines.length; i++) {
          if (bareRe.test(lines[i])) {
            lines[i] = up.upgradedTitle;
            break;
          }
        }
      } else {
        for (let i = lines.length - 1; i >= 0; i--) {
          if (bareRe.test(lines[i])) lines.splice(i, 1);
        }
      }
    }

    if (params.dedupeHeaderPattern) {
      const dedupeRe = new RegExp(params.dedupeHeaderPattern, 'i');
      const seen = new Set();
      const deduped = [];
      for (const l of lines) {
        const normTxt = l.replace(/[：:\s]+$/g, '').trim();
        const key = l.replace(/[：:\s]/g, '').toLowerCase();
        if (dedupeRe.test(normTxt) || dedupeRe.test(key)) {
          if (seen.has(key)) continue;
          seen.add(key);
        }
        deduped.push(l);
      }
      lines = prunePreParentDuplicateStems(deduped, params.seqPattern || null);
      return { action: 'UPDATED', lines };
    }

    lines = prunePreParentDuplicateStems(lines, params.seqPattern || null);
    return { action: 'UPDATED', lines };
  },

  flat_to_table(unit, params = {}, _effectiveTopology = null, context = {}) {
    const rawLines = String(unit.text || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const hdrTokens = Array.isArray(params.headerTokens) ? params.headerTokens : [];
    const colCount = hdrTokens.length;
    if (colCount < 2) return { action: 'NOOP' };
    const hdrIdx = rawLines.findIndex((x, idx) => hdrTokens.every((tok, offset) => rawLines[idx + offset] === tok));
    if (hdrIdx < 0) return { action: 'NOOP' };

    const items = [];
    const translate = typeof context.translateFn === 'function' ? context.translateFn : ((s) => s);
    const resolveEn = typeof context.resolveEnFn === 'function' ? context.resolveEnFn : ((_cn, def) => def);
    if (hdrIdx > 0) {
      const titleCn = rawLines.slice(0, hdrIdx).join(' ');
      items.push({
        rowIndex: unit.rowIndex,
        role: 'EXPLANATION',
        seq: null,
        labelCn: '—',
        valueCn: titleCn,
        textCn: titleCn,
        labelEn: '—',
        valueEn: resolveEn(titleCn, params.titleEnFallback || translate(titleCn), `R${unit.rowIndex}:T`),
        textEn: resolveEn(titleCn, params.titleEnFallback || translate(titleCn), `R${unit.rowIndex}:T`),
        boldLabel: false,
        boldValue: false,
        indentDxa: 0,
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1' }
      });
    }
    const targetCols = Array.from({ length: colCount }, (_, i) => i);
    items.push({
      rowIndex: unit.rowIndex,
      role: 'TABLE_HEADER',
      bold: true,
      cellsCn: rawLines.slice(hdrIdx, hdrIdx + colCount),
      cellsEn: Array.isArray(params.headerEn) && params.headerEn.length === colCount
        ? params.headerEn
        : rawLines.slice(hdrIdx, hdrIdx + colCount).map((c) => translate(c)),
      placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols }
    });
    for (let k = hdrIdx + colCount; k + colCount - 1 < rawLines.length; k += colCount) {
      const rowCells = rawLines.slice(k, k + colCount);
      items.push({
        rowIndex: unit.rowIndex,
        role: 'MULTI_COL_DATA',
        bold: false,
        cellsCn: rowCells,
        cellsEn: rowCells.map((cell, ci) => resolveEn(cell, translate(cell), `R${unit.rowIndex}:C${ci}`)),
        placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols }
      });
    }
    return { action: 'REPLACED_WITH_ITEMS', items };
  },

  inline_kv_split(unit, params = {}, effectiveTopology = null, context = {}) {
    const pat = params.splitPattern ? new RegExp(params.splitPattern, params.splitFlags || 'i') : null;
    if (!pat) return { action: 'NOOP' };
    const m = String(unit.text || '').match(pat);
    if (!m) return { action: 'NOOP' };

    const unitOpts = context.unitFmtOpts || {};
    const sanitize = typeof context.sanitizeFn === 'function'
      ? ((s, ch = null) => context.sanitizeFn(s, ch ? { ...unitOpts, channel: ch } : unitOpts))
      : ((s) => s);
    const srcLang = String(context?.sourceLanguage || '').toLowerCase();
    if (!srcLang) {
      return { action: 'NOOP' };
    }
    const indentDxa = Number(effectiveTopology?.typographyProfile?.docMultiColTabDxa || 0);
    const colons = params.colonByChannel || {};
    const outputAliases = params.channelOutputAliases || {};

    // 1. Normalize source channel cleanly without altering source semantics
    let lblSrc = String(m[1] || '').trim();
    if (colons[srcLang]) lblSrc = lblSrc.replace(/[：:]$/, '') + colons[srcLang];
    for (const rep of (params.labelNormalizers?.[srcLang] || [])) {
      if (!rep?.pattern || rep.replacement === undefined) continue;
      lblSrc = lblSrc.replace(new RegExp(rep.pattern, rep.flags || ''), rep.replacement);
    }
    let valSrcRaw = String(m[2] || '').trim();
    for (const rep of (params.valueNormalizers?.[srcLang] || [])) {
      if (!rep?.pattern || rep.replacement === undefined) continue;
      valSrcRaw = valSrcRaw.replace(new RegExp(rep.pattern, rep.flags || 'gi'), rep.replacement);
    }
    const valSrc = sanitize(valSrcRaw, srcLang) || valSrcRaw;

    // 2. Project target channels symmetrically (zero hardcoded locale literals)
    const translateCh = typeof context.translateChannelFn === 'function'
      ? context.translateChannelFn
      : ((tgtLang, txt, hint) => {
          if (typeof context.resolveCnFn === 'function' && (outputAliases[tgtLang] || []).includes('Cn')) {
            return context.resolveCnFn(txt, '', hint);
          }
          if (typeof context.resolveEnFn === 'function') {
            return context.resolveEnFn(txt, context.translateFn ? context.translateFn(txt) : txt, hint);
          }
          return txt;
        });

    const outItem = {
      rowIndex: unit.rowIndex,
      role: 'SUB_LABEL',
      seq: null,
      boldLabel: true,
      boldValue: false,
      indentDxa,
      placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
    };

    const setChannel = (ch, lbl, val) => {
      const cap = ch.charAt(0).toUpperCase() + ch.slice(1).toLowerCase();
      outItem[`label${cap}`] = lbl;
      outItem[`value${cap}`] = val;
      for (const alias of (Array.isArray(outputAliases[ch]) ? outputAliases[ch] : [])) {
        if (!alias) continue;
        outItem[`label${alias}`] = lbl;
        outItem[`value${alias}`] = val;
      }
    };

    setChannel(srcLang, lblSrc, valSrc);
    const channelMap = params.labelMaps?.[srcLang] || {};
    const explicitTargets = Array.isArray(params.targetChannelsBySource?.[srcLang])
      ? params.targetChannelsBySource[srcLang]
      : null;
    const contextTarget = context?.targetLanguage && String(context.targetLanguage).toLowerCase() !== srcLang
      ? [String(context.targetLanguage).toLowerCase()]
      : [];
    const targetChannels = Object.keys(channelMap).length > 0
      ? Object.keys(channelMap)
      : (explicitTargets || contextTarget);

    for (const tgtCh of targetChannels) {
      if (tgtCh === srcLang) continue;
      const mappedLbl = channelMap[tgtCh]?.[lblSrc]
        || (colons[srcLang] ? channelMap[tgtCh]?.[lblSrc.replace(/[：:]$/, '') + colons[srcLang]] : null)
        || null;
      let defaultLbl = mappedLbl || lblSrc;
      const lblRepls = params.labelReplacementsByChannel?.[srcLang]?.[tgtCh] || [];
      if (!mappedLbl && Array.isArray(lblRepls) && lblRepls.length > 0) {
        for (const rep of lblRepls) {
          defaultLbl = defaultLbl.replace(new RegExp(rep.pattern, rep.flags || ''), rep.replacement ?? '');
        }
      }
      const tgtLbl = mappedLbl || translateCh(tgtCh, lblSrc, `R${unit.rowIndex}:L`, defaultLbl !== lblSrc ? defaultLbl : '');
      const rawTgtVal = translateCh(tgtCh, valSrc, `R${unit.rowIndex}:V`, '');
      const tgtVal = sanitize(rawTgtVal, tgtCh);
      setChannel(tgtCh, tgtLbl, tgtVal);
    }

    const cnCleanSource = outItem.labelCn || lblSrc;
    outItem.cleanKey = String(cnCleanSource).replace(/[：:]$/, '');
    return { action: 'REPLACED_WITH_ITEMS', items: [outItem] };
  },

  reorder_and_merge_groups(unit, params = {}, effectiveTopology = null, context = {}) {
    const items = Array.isArray(unit.items) ? unit.items : [];
    const hdrItems = items.filter((it) => it.role === 'SECTION_HEADER');
    const bodyItems = items.filter((it) => it.role !== 'SECTION_HEADER');
    const groupDefs = Array.isArray(params.groups) ? params.groups : [];
    if (groupDefs.length === 0) return { action: 'NOOP', items };

    const buckets = Object.fromEntries(groupDefs.map((g) => [g.id, []]));
    const otherBucket = [];
    let activeBucket = otherBucket;
    const dynamicIndentDxa = Number(effectiveTopology?.typographyProfile?.docMultiColTabDxa || 0);

    for (const it of bodyItems) {
      const candidateText = it.cleanKey || it.labelEn || it.labelCn || it.textEn || it.textCn || '';
      const rawLineText = it.textEn || it.labelEn || it.textCn || it.labelCn || '';
      const matchedDef = groupDefs.find((g) => {
        const inc = new RegExp(g.matchPattern, g.flags || 'i').test(candidateText)
          || new RegExp(g.matchPattern, g.flags || 'i').test(rawLineText);
        const exc = g.excludePattern ? new RegExp(g.excludePattern, 'i').test(it.textCn || it.labelCn || it.textEn || it.labelEn || '') : false;
        return inc && !exc;
      });
      if (matchedDef) {
        if (matchedDef.assignSeq) it.seq = matchedDef.assignSeq;
        if (matchedDef.assignRole) it.role = matchedDef.assignRole;
        if (matchedDef.assignLabelCn) {
          it.labelCn = matchedDef.assignLabelCn;
          it.textCn = matchedDef.assignLabelCn;
        }
        if (matchedDef.assignLabelEn) {
          it.labelEn = matchedDef.assignLabelEn;
          it.textEn = matchedDef.assignLabelEn;
        }
        if (matchedDef.assignCleanKey) it.cleanKey = matchedDef.assignCleanKey;
        if (dynamicIndentDxa > 0) it.indentDxa = dynamicIndentDxa;
        activeBucket = buckets[matchedDef.id];
        activeBucket.push(it);
      } else {
        activeBucket.push(it);
      }
    }

    if (params.adjacentMerge?.targetGroupId) {
      const grp = buckets[params.adjacentMerge.targetGroupId];
      const isEnSource = context.sourceLanguage === 'en';
      const firstEmptyVal = isEnSource ? !(grp?.[0]?.valueEn || '').trim() : !(grp?.[0]?.valueCn || '').trim();
      if (grp && grp.length > 1 && firstEmptyVal) {
        const nextIt = grp[1];
        const nextTxtCn = (nextIt.textCn || nextIt.valueCn || '').trim();
        const nextTxtEn = (nextIt.textEn || nextIt.valueEn || '').trim();
        const mergeRe = params.adjacentMerge.nextTextPattern ? new RegExp(params.adjacentMerge.nextTextPattern, 'i') : null;
        if (nextIt.role === 'EXPLANATION' || (mergeRe && (mergeRe.test(nextTxtCn) || mergeRe.test(nextTxtEn)))) {
          const translate = typeof context.translateFn === 'function' ? context.translateFn : ((s) => s);
          grp[0].valueCn = nextTxtCn;
          grp[0].valueEn = isEnSource ? (nextTxtEn || nextTxtCn) : (nextTxtEn || translate(nextTxtCn));
          grp[0].placement = { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } };
          grp.splice(1, 1);
        }
      }
    }

    const ordered = [...hdrItems];
    for (const g of groupDefs) ordered.push(...buckets[g.id]);
    ordered.push(...otherBucket);
    return { action: 'UPDATED', items: ordered };
  }
});
