import {
  normalizeHeadingStem,
  consolidateOutlineNoteBlocks,
  buildOutlineGroupHierarchyHints,
  parseOutlineKv
} from '../outline-parity-primitives.js';
import {
  buildUnitSpacingRegex,
  applyDeclarativeUnitNormalizations,
  resolveChannelUnitPolicy,
  resolveChannelMapEntry
} from '../channel-symbol-primitives.js';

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
    out = policy.structuralCleanup ? applyCommonStructuralPunctuationCleanup(out) : out;
    if (!policy.preserveFullwidthPunctuation && !/[\u4e00-\u9fff]/.test(out)) {
      out = out.replace(/：+/g, ': ');
    }
    return out.replace(/[ \t]{2,}/g, ' ').trim();
  }
  out = out.replace(/(\d+)\s*[°º]\s*C\b/gi, '$1 °C');
  out = out.replace(/(\d+)\s*℃/g, '$1 °C');
  out = out.replace(/℃/g, '°C');
  out = out.replace(/≧/g, '≥').replace(/≦/g, '≤');
  out = applyDeclarativeUnitNormalizations(out, policy.unitNormalizations);
  const unitTokens = policy.unitTokens?.length ? policy.unitTokens : DEFAULT_PHYSICAL_UNIT_TOKENS;
  const unitRe = buildUnitSpacingRegex(unitTokens, policy.unitTokenFlags);
  if (unitRe) out = out.replace(unitRe, '$1 $2');
  out = policy.structuralCleanup ? applyCommonStructuralPunctuationCleanup(out) : out;
  if (!policy.preserveFullwidthPunctuation && !/[\u4e00-\u9fff]/.test(out)) {
    out = out.replace(/：+/g, ': ');
  }
  return out.replace(/[ \t]{2,}/g, ' ').trim();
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
  const normLooseLookupKey = (s) => String(s || '')
    .normalize('NFKD')
    .split(/\r?\n/)
    .map((line) => line.replace(/[\s\u3000]+/g, '').replace(/[：:。.]+$/g, ''))
    .join('')
    .replace(/[：:。.]+$/g, '')
    .trim();
  const isSubstantiveLooseKey = (key) => {
    const bare = String(key || '').replace(/[\s\p{P}\p{S}]+/gu, '');
    if (!bare || /^\d+$/.test(bare)) return false;
    return bare.length >= 2 || /\p{Lo}/u.test(bare);
  };
  const rawNorm = normLookupKey(raw);
  const rawNormNoSeq = rawNorm.replace(/^\d+(?:\.\d+)+/, '');
  const rawLoose = normLooseLookupKey(raw);
  const rawLooseNoSeq = rawLoose.replace(/^\d+(?:\.\d+)+/, '');
  const findNormalized = (dict) => {
    const entries = Object.entries(dict).filter(
      ([k, v]) => v && typeof v === 'string' && k !== '__review_meta__' && k !== 'byKey'
    );
    for (const [k, v] of entries) {
      const kn = normLookupKey(k);
      if (!kn) continue;
      if (kn === rawNorm) return v;
      const kHasSeq = /^\d+(?:\.\d+)+/.test(k);
      const rawHasSeq = /^\d+(?:\.\d+)+/.test(raw);
      if (rawNormNoSeq.length >= 2 && kHasSeq !== rawHasSeq && kn.replace(/^\d+(?:\.\d+)+/, '') === rawNormNoSeq) {
        return v;
      }
    }
    if (isSubstantiveLooseKey(rawLoose) || isSubstantiveLooseKey(rawLooseNoSeq)) {
      for (const [k, v] of entries) {
        const kl = normLooseLookupKey(k);
        if (!kl) continue;
        if (isSubstantiveLooseKey(rawLoose) && kl === rawLoose) return v;
        if (isSubstantiveLooseKey(rawLooseNoSeq) && kl.replace(/^\d+(?:\.\d+)+/, '') === rawLooseNoSeq) return v;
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
 * 依据注入渠道规则解析结构化 KV 主冒号与值分隔符（零 `'zh'`/`'en'`/`'：'`/`':'` 硬编码）
 */
export function resolveGovernanceColonOptions(policy = {}, options = {}) {
  const explicitColon = options?.kvColon !== undefined && options?.kvColon !== null ? String(options.kvColon) : null;
  const kvColonMap = options?.kvColonByLang
    || policy?.punctuationPolicy?.kvColonByLang
    || policy?.outlinePolicyDefaults?.kvColonByLang
    || null;
  const kvValSepMap = options?.kvValueSeparatorByLang
    || policy?.punctuationPolicy?.kvValueSeparatorByLang
    || policy?.outlinePolicyDefaults?.kvValueSeparatorByLang
    || null;
  const aliases = options?.languageChannelAliases || policy?.languageChannelAliases || null;
  const punctMode = policy?.punctuationPolicy?.normalizeColon;
  const hasSourceLangOpt = options
    && Object.prototype.hasOwnProperty.call(options, 'sourceLanguage')
    && options.sourceLanguage !== undefined
    && options.sourceLanguage !== null;
  const channelKey = hasSourceLangOpt ? String(options.sourceLanguage).trim() : (punctMode || '');

  let targetColon = explicitColon;
  if (!targetColon && punctMode) {
    const modeStr = String(punctMode).trim();
    if (modeStr === ':' || modeStr === '：') {
      targetColon = modeStr;
    } else if (kvColonMap && channelKey) {
      const hit = resolveChannelMapEntry(kvColonMap, channelKey, aliases, null);
      if (hit) targetColon = String(hit);
    }
  }
  if (!targetColon) return { kvColon: null, kvValueSeparator: null };

  let targetValueSep = options?.kvValueSeparator !== undefined && options?.kvValueSeparator !== null
    ? String(options.kvValueSeparator)
    : null;
  if (targetValueSep === null && kvValSepMap && channelKey) {
    const hitSep = resolveChannelMapEntry(kvValSepMap, channelKey, aliases, null);
    if (hitSep !== null && hitSep !== undefined) targetValueSep = String(hitSep);
  }
  return {
    kvColon: targetColon,
    kvValueSeparator: targetValueSep
  };
}

/**
 * 依据 L1 user_governance_policies 纯声明式策略对文本执行受控纠偏与通道感知边界冒号归一化
 * (L2 零硬编码：仅消费外部注入的 typoCorrections 与通道冒号策略，不内置任何语种或业务字面量，且保护 URL 与数字时间)
 */
export function applyGovernancePolicyToText(text, policy = {}, options = {}) {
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
  const maxLabelLen = Number(options?.maxLabelLength ?? policy?.punctuationPolicy?.maxLabelLength ?? 45);
  const { kvColon: targetColon, kvValueSeparator: targetValueSep } = resolveGovernanceColonOptions(policy, options);
  if (targetColon) {
    const kv = parseOutlineKv(out, { maxLabelChars: maxLabelLen, maxNumericPrefixDigits: 4 });
    if (kv) {
      const valSep = kv.value
        ? (targetValueSep !== null ? targetValueSep : kv.whitespace)
        : '';
      out = `${kv.rawLabel}${targetColon}${valSep}${kv.value}`;
    }
  }
  return out;
}
