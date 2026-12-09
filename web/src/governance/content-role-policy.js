import { verifySentenceCountFidelity } from '../sentence-translator.js';
import {
  resolveChannelMapEntry,
  resolveDisallowedScriptRegex
} from '../channel-symbol-primitives.js';
import { normalizeRoleKey } from '../topology-classification-schema.js';
import { sanitizeDegreeAndPunctuation } from './unit-rule-ops.js';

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

export function verifyBilingualSentenceFidelity(cnText, enText, contextName = '', options = {}) {
  return verifySentenceCountFidelity(cnText, enText, contextName, options);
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
  FULL_WIDTH_STRUCTURED: 'FULL_WIDTH_STRUCTURED',
  REGULATION_ITEM: 'REGULATION_ITEM',
  MIGRATED: 'MIGRATED',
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
  FULL_WIDTH_STRUCTURED: '通栏结构化大块',
  REGULATION_ITEM: '法规条款行',
  MIGRATED: '跨节迁移项',
  CONCEPT_HIERARCHY: '父子级概念标签',
  PACKED_MULTI_RECORD: '打包多记录格',
  PROSE_SENTENCE_BLOCK: '叙述性多句块',
  NOTE_ROW: '说明附注行',
  PREAMBLE_ROW: '前言引导行',
  MULTI_COL_TABLE_ROW: '多列数据行',
  PRUNABLE_EMPTY_VALUE: '可剪枝空值项'
});

export function getRoleDisplayZh(role, roleDisplayMap = null) {
  return (roleDisplayMap && roleDisplayMap[role]) || UNIVERSAL_ROLE_DISPLAY_ZH[role] || String(role || '未知角色');
}

/**
 * 纯结构信号驱动的通用内容角色判别器（零业务词典/零章节号硬编码）
 * 仅依据：列数、合并跨度、序号前缀、冒号键值边界、可注入标识规则与文本密度
 */
export function classifyContentRoleUniversal({
  cells = [],
  colSpan = 1,
  tableCols = 2,
  isFirstRow = false,
  isHeaderRow = false,
  text = '',
  identifierRoleRules = null,
  maxParentHeaderChars = 40,
  maxHangingHeaderChars = 30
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
    if (Array.isArray(identifierRoleRules) && identifierRoleRules.length > 0) {
      const joined = arr.join(' ');
      for (const rule of identifierRoleRules) {
        if (!rule?.pattern || !rule?.role) continue;
        const re = rule.pattern instanceof RegExp
          ? rule.pattern
          : new RegExp(String(rule.pattern), rule.flags || '');
        if (re.test(joined)) return rule.role;
      }
    }
    return UNIVERSAL_CONTENT_ROLES.MULTI_COL_TABLE_ROW;
  }
  if (!isMergedFull && arr.length === 2) {
    if (!c1 && /[：:]$/.test(c0)) return UNIVERSAL_CONTENT_ROLES.PARENT_HEADER;
    if (/^\d+\.\d+/.test(c0)) return UNIVERSAL_CONTENT_ROLES.SEQ_LABEL;
    if (/[（(][^()（）]+[）)]/.test(c0) && /[：:]?$/.test(c0)) return UNIVERSAL_CONTENT_ROLES.CONCEPT_HIERARCHY;
    if (c0 && c1) return UNIVERSAL_CONTENT_ROLES.SUB_LABEL;
  }
  if (isMergedFull) {
    if (/^\d+\.\d+\s*\S+/.test(c0) && c0.length < maxParentHeaderChars && !/[。；.;]/.test(c0)) {
      return UNIVERSAL_CONTENT_ROLES.PARENT_HEADER;
    }
    const lineCount = c0.split(/\r?\n/).filter((l) => l.trim()).length;
    const colonCount = (c0.match(/[：:]/g) || []).length;
    if (lineCount >= 3 || colonCount >= 3) {
      return UNIVERSAL_CONTENT_ROLES.FULL_WIDTH_STRUCTURED;
    }
    if (/[：:]$/.test(c0) && nonEmptyCount === 1 && c0.length < maxHangingHeaderChars) {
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
  [UNIVERSAL_CONTENT_ROLES.FULL_WIDTH_STRUCTURED]: {
    splitPackedRecords: true,
    normalizeUnits: true,
    fingerprintScope: 'value'
  },
  [UNIVERSAL_CONTENT_ROLES.REGULATION_ITEM]: {
    preserveVerbatim: true,
    fingerprintScope: 'value'
  },
  [UNIVERSAL_CONTENT_ROLES.MIGRATED]: {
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

export function closeProseTerminalPunctuation(text, endPunct = null, emptyMarkers = null, options = null) {
  const raw = String(text ?? '');
  if (!raw || !endPunct) return raw;
  const resolvedMarkers = Array.isArray(emptyMarkers)
    ? emptyMarkers
    : (emptyMarkers && typeof emptyMarkers === 'object' ? emptyMarkers.emptyMarkers : []);
  const noTermSource = options?.noTerminalPunctuationPatterns
    || (emptyMarkers && typeof emptyMarkers === 'object' && !Array.isArray(emptyMarkers) ? emptyMarkers.noTerminalPunctuationPatterns : null)
    || null;
  const skipRegexes = Array.isArray(noTermSource)
    ? noTermSource
        .filter(Boolean)
        .map((pat) => (pat instanceof RegExp ? pat : new RegExp(String(pat))))
    : [];
  const emptySet = new Set(
    (Array.isArray(resolvedMarkers) ? resolvedMarkers : [])
      .map((m) => String(m || '').trim().toLowerCase().replace(/[。.!]+$/, ''))
      .filter(Boolean)
  );
  const lines = raw.split(/\r?\n/);
  return lines
    .map((seg, idx) => {
      const st = seg.trim();
      if (!st) return st;
      if (/[。！？.!?:：;；,，、]$|[。！？.!?:：;；]\s*[)）\]】"”'’]+$/u.test(st)) return st;
      if (/[\p{N}%]$/u.test(st)) return st;
      if (skipRegexes.some((re) => re.test(st))) return st;
      const normEmpty = st.toLowerCase().replace(/[。.!]+$/, '');
      if (emptySet.has(normEmpty) || !/\p{L}/u.test(st)) return st;
      let nextSt = '';
      for (let j = idx + 1; j < lines.length; j += 1) {
        const cand = lines[j].trim();
        if (cand) {
          nextSt = cand;
          break;
        }
      }
      if (nextSt && (/^[\p{Ll}({（\[，,;；、]/u.test(nextSt))) return st;
      return `${st}${endPunct}`;
    })
    .join('\n');
}

export function governByContentRole({
  role = UNIVERSAL_CONTENT_ROLES.KV_PAIR,
  label = '',
  value = '',
  cells = null,
  emptyMarkers = null,
  unitFmtOpts = null,
  parenStyle = null,
  parenStyleByLocale = null,
  terminalPunctuation = null,
  prosePeriodClosingByLocale = null,
  noTerminalPunctuationPatterns = null,
  languageChannelAliases = null,
  locale = null,
  roleAliases = null
} = {}) {
  const canonicalRole = normalizeRoleKey(role, '', roleAliases) || role;
  const policy = UNIVERSAL_ROLE_POLICIES[canonicalRole] || UNIVERSAL_ROLE_POLICIES[role] || UNIVERSAL_ROLE_POLICIES[UNIVERSAL_CONTENT_ROLES.KV_PAIR];
  let cleanLabel = sanitizeDegreeAndPunctuation(label, unitFmtOpts || undefined);
  let cleanValue = sanitizeDegreeAndPunctuation(value, unitFmtOpts || undefined);
  let cleanCells = Array.isArray(cells) ? cells.map((c) => sanitizeDegreeAndPunctuation(c, unitFmtOpts || undefined)) : null;

  if (policy.cleanLabelColon && cleanLabel) {
    cleanLabel = cleanLabel.replace(/：+/g, ':').replace(/:\s*$/, '').trim();
  }

  const activeLocale = String(locale || unitFmtOpts?.channel || '').trim().toLowerCase();
  if (policy.normalizeParentChild && cleanLabel) {
    const m = cleanLabel.match(/^([^（(]+?)\s*([（(/\-–—])\s*([^）)]+?)\s*[）)]?$/);
    if (m) {
      const localeParenStyle = activeLocale
        ? resolveChannelMapEntry(parenStyleByLocale, activeLocale, languageChannelAliases, null)
        : null;
      const style = parenStyle || policy.parenStyle || unitFmtOpts?.parenStyle || localeParenStyle || 'preserve';
      const head = m[1].trim();
      const sub = m[3].trim();
      if (style === 'ascii') cleanLabel = `${head} (${sub})`;
      else if (style === 'fullwidth') cleanLabel = `${head}（${sub}）`;
      else cleanLabel = m[2] === '(' ? `${head} (${sub})` : `${head}（${sub}）`;
    }
  }

  if (policy.closeTerminalPunctuation && cleanValue) {
    const localePunctEntry = activeLocale
      ? resolveChannelMapEntry(prosePeriodClosingByLocale, activeLocale, languageChannelAliases, null)
      : null;
    const localePunct = typeof localePunctEntry === 'string' ? localePunctEntry : localePunctEntry?.terminal;
    const endPunct = terminalPunctuation !== null && terminalPunctuation !== undefined
      ? String(terminalPunctuation)
      : (policy.terminalPunctuation || localePunct || null);
    if (endPunct) {
      cleanValue = closeProseTerminalPunctuation(cleanValue, endPunct, emptyMarkers, { noTerminalPunctuationPatterns });
    }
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

function collectSemanticTextForFingerprints(node, out = [], seen = new Set(), options = {}) {
  if (node === null || node === undefined) return out;
  if (typeof node === 'string' || typeof node === 'number') {
    out.push(String(node));
    return out;
  }
  if (typeof node !== 'object') return out;
  if (seen.has(node)) return out;
  seen.add(node);

  if (Array.isArray(node)) {
    for (const item of node) collectSemanticTextForFingerprints(item, out, seen, options);
    return out;
  }

  const roleAliases = options?.roleAliases || null;
  const preferredLang = String(options?.sourceLanguage || options?.channel || '').trim().toLowerCase();
  const mappedSuffix = preferredLang
    ? resolveChannelMapEntry(options?.languageFieldSuffixes, preferredLang, options?.languageChannelAliases, null)
    : null;
  const suffixCap = mappedSuffix
    || (preferredLang ? `${preferredLang.charAt(0).toUpperCase()}${preferredLang.slice(1)}` : null);

  // 结构化 Context2（sections[*].items）：通用提取正文槽位（排除 SECTION_HEADER / MIGRATED 角色），跳过内部元数据
  if (node.sections && typeof node.sections === 'object') {
    const secVals = Array.isArray(node.sections) ? node.sections : Object.values(node.sections);
    const hasStructuredItems = secVals.some((s) => Array.isArray(s?.items));
    if (hasStructuredItems) {
      const pushChannelText = (obj, baseKey) => {
        const suffixedKey = suffixCap ? `${baseKey}${suffixCap}` : null;
        if (suffixedKey && obj?.[suffixedKey]) {
          out.push(String(obj[suffixedKey]));
          return true;
        }
        if (obj?.[baseKey]) {
          out.push(String(obj[baseKey]));
          return true;
        }
        for (const [k, v] of Object.entries(obj || {})) {
          if (v && typeof v === 'string' && k.startsWith(baseKey) && k.length > baseKey.length) {
            out.push(String(v));
            return true;
          }
        }
        return false;
      };
      const pushChannelCells = (obj) => {
        const suffixedKey = suffixCap ? `cells${suffixCap}` : null;
        const arr = (suffixedKey && Array.isArray(obj?.[suffixedKey]))
          ? obj[suffixedKey]
          : (Array.isArray(obj?.cells)
              ? obj.cells
              : (Object.entries(obj || {}).find(([k, v]) => k.startsWith('cells') && Array.isArray(v))?.[1] || null));
        if (Array.isArray(arr)) {
          for (const c of arr) {
            if (c) out.push(String(c));
          }
        }
      };

      for (const sec of secVals) {
        for (const item of (sec?.items || [])) {
          const normRole = normalizeRoleKey(item?.role, '', roleAliases);
          if (item?.role === 'SECTION_HEADER' || normRole === 'MIGRATED') continue;
          const hadLbl = pushChannelText(item, 'label');
          const hadVal = pushChannelText(item, 'value');
          if (!hadLbl && !hadVal) pushChannelText(item, 'text');
          pushChannelCells(item);
          for (const sub of (item?.lines || [])) {
            if (!pushChannelText(sub, 'text')) pushChannelText(sub, 'value');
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
    collectSemanticTextForFingerprints(v, out, seen, options);
  }
  return out;
}

export function extractNumericAndCasFingerprints(input, options = {}) {
  const text = typeof input === 'string'
    ? input
    : collectSemanticTextForFingerprints(input, [], new Set(), options).join('\n');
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

export function verifyFactFingerprints(srcInput, dstInput, options = {}) {
  const srcFp = extractNumericAndCasFingerprints(srcInput, options);
  const dstText = typeof dstInput === 'string'
    ? dstInput
    : collectSemanticTextForFingerprints(dstInput, [], new Set(), options).join('\n');
  const dstFp = extractNumericAndCasFingerprints(dstText, options);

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
export function auditBilingualSegmentFidelity(cnText = '', enText = '', options = {}) {
  const cn = String(cnText || '').trim();
  const normCn = cn.replace(/[－−–]/g, '-').replace(/³/g, '3').replace(/²/g, '2').replace(/¹/g, '1');
  const en = String(enText || '').trim();
  const issues = [];
  if (!cn && !en) return { ok: true, issues };
  if (!cn || !en) {
    if (options?.sentenceTranslationRules && typeof options.sentenceTranslationRules === 'object' && !options?.allowEmptySegment) {
      const sentCheck = verifySentenceCountFidelity(cn, en, '', {
        ...options.sentenceTranslationRules,
        ...(options?.sourceLanguage || options?.sourceLang ? { sourceLocale: options.sourceLanguage || options.sourceLang } : {}),
        ...(options?.targetLanguage || options?.targetLang ? { targetLocale: options.targetLanguage || options.targetLang } : {}),
        ...(options?.languageChannelAliases ? { languageChannelAliases: options.languageChannelAliases } : {})
      });
      if (!sentCheck.pass) {
        issues.push({ ruleId: 'OMISSION_SENTENCE_COUNT_MISMATCH', message: sentCheck.message });
      }
    }
    return { ok: issues.length === 0, issues };
  }

  const targetLang = String(options?.targetLanguage || options?.targetLang || '').trim().toLowerCase();
  const hasExplicitScriptOpt = options?.disallowedTargetScriptRe !== undefined || options?.scriptConstraints !== undefined;
  let disallowedScriptRe = null;
  if (options?.disallowedTargetScriptRe instanceof RegExp) {
    disallowedScriptRe = options.disallowedTargetScriptRe;
  } else if (options?.disallowedTargetScriptRe === null) {
    disallowedScriptRe = null;
  } else if (options?.scriptConstraints && targetLang) {
    disallowedScriptRe = resolveDisallowedScriptRegex(targetLang, options.scriptConstraints);
  } else if (!hasExplicitScriptOpt && !targetLang && /[\u4e00-\u9fff]/.test(cn)) {
    disallowedScriptRe = /[\u4e00-\u9fff]/;
  }
  if (disallowedScriptRe && disallowedScriptRe.test(en)) {
    issues.push({ ruleId: 'OMISSION_CHINESE_RESIDUE', message: `目标译文残留源语脚本字符: "${en.slice(0, 80)}"` });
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

  // 2. 多翻检查 (EN -> CN 逆向数值/强编码外生注入，支持可配置单位词干区分计量连字符与命名位次)
  const strippedEnHead = normEn.replace(/^\s*\d+(?:\.\d+)*\s*/, '');
  const rawUnitStems = Array.isArray(options?.unitStems)
    ? options.unitStems
    : (Array.isArray(options?.unitTokens) ? options.unitTokens : []);
  const escUnitStems = rawUnitStems
    .map((u) => String(u || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .filter(Boolean);
  const unitStemRe = escUnitStems.length > 0 ? new RegExp(`^(?:${escUnitStems.join('|')})\\b`, 'i') : null;
  const enWithoutIupacLocants = strippedEnHead
    .replace(/(?<=[A-Za-z])-\d+(?:[,']\d+)*'?(?=-[A-Za-z])/g, '-')
    .replace(/(?:^|(?<=[\s(\[]))\d+(?:[,']\d+)*'?-([A-Za-z]{2,})/g, (m, stem) => (unitStemRe && unitStemRe.test(stem) ? m : stem));
  const enBodyFp = extractNumericAndCasFingerprints(enWithoutIupacLocants);
  for (const cas of enBodyFp.cas) {
    if (!cnFp.cas.includes(cas)) {
      issues.push({ ruleId: 'OVER_TRANSLATION_EXOGENOUS', message: `多译外生强编码标识符: ${cas}` });
    }
  }
  for (const num of enBodyFp.numbers) {
    if (!cnBodyFp.numbers.includes(num) && !normCn.includes(num)) {
      issues.push({ ruleId: 'OVER_TRANSLATION_EXOGENOUS', message: `多翻外生数值: ${num}` });
    }
  }
  const codePattern = options?.codedIdentifierPattern || '\\b[A-Z]{1,4}\\d{3,6}(?:\\+[A-Z]{1,4}\\d{3,6})*\\b';
  const codeRe = codePattern instanceof RegExp ? codePattern : new RegExp(String(codePattern), 'g');
  const enGhsCodes = strippedEnHead.match(codeRe) || [];
  for (const code of enGhsCodes) {
    if (!cn.includes(code)) {
      issues.push({ ruleId: 'OVER_TRANSLATION_EXOGENOUS', message: `多译外生危害编码: ${code}` });
    }
  }
  const maxShortSrcLen = Number(options?.shortSourceMaxChars ?? 5);
  const minLongTgtLen = Number(options?.exogenousTargetMinChars ?? 80);
  if (cn.length <= maxShortSrcLen && !/\d/.test(cn) && en.length > minLongTgtLen) {
    issues.push({ ruleId: 'OVER_TRANSLATION_EXOGENOUS', message: `源文极短("${cn}")，译文却出现长篇外生描述(${en.length} chars)` });
  }

  // 3. 错翻检查 (L1 可注入否定极性词守恒)
  const negRule = options?.negationRules || options?.sentenceTranslationRules?.negationRules || null;
  if (negRule?.sourcePattern && negRule?.targetPattern) {
    const srcNegRe = negRule.sourcePattern instanceof RegExp ? negRule.sourcePattern : new RegExp(String(negRule.sourcePattern), negRule.sourceFlags || 'i');
    const tgtNegRe = negRule.targetPattern instanceof RegExp ? negRule.targetPattern : new RegExp(String(negRule.targetPattern), negRule.targetFlags || 'i');
    if (srcNegRe.test(cn) && !tgtNegRe.test(en)) {
      issues.push({ ruleId: 'MISTRANSLATION_POLARITY_LOSS', message: `源文含否定极性词("${cn.slice(0, 40)}")，译文丢失对应否定极性` });
    }
  }

  // 4. L1 句数对称核销 (当调用方注入 sentenceTranslationRules 时，拦截多句截断或整句归零)
  if (options?.sentenceTranslationRules && typeof options.sentenceTranslationRules === 'object') {
    const sentCheck = verifySentenceCountFidelity(cn, en, '', {
      ...options.sentenceTranslationRules,
      ...(options?.sourceLanguage || options?.sourceLang ? { sourceLocale: options.sourceLanguage || options.sourceLang } : {}),
      ...(targetLang ? { targetLocale: targetLang } : {}),
      ...(options?.languageChannelAliases ? { languageChannelAliases: options.languageChannelAliases } : {})
    });
    if (!sentCheck.pass) {
      issues.push({ ruleId: 'OMISSION_SENTENCE_COUNT_MISMATCH', message: sentCheck.message });
    }
  }

  return { ok: issues.length === 0, issues };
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
