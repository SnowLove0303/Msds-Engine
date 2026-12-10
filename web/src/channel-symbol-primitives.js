/**
 * L2 纯通道级物理符号与单位治理原语 (channel-symbol-primitives.js)
 *
 * 架构红线（L0-L4 & OrthoAudit）：
 * - 零语种字面量、零领域/单位字面量、零 DB 直连、零静默异常吞没；
 * - 完全依据外部 L1 Schema / 用户策略注入的 channels Map 驱动不同输出通道的符号与单位规则；
 * - 未匹配显式通道规则时返回 hasChannelPolicy=false，由调用端决定向后兼容行为。
 */

export function normalizeChannelKey(channel) {
  return String(channel || '').trim().toLowerCase();
}

export function buildUnitSpacingRegex(unitTokens = null, unitTokenFlags = 'gi') {
  if (!Array.isArray(unitTokens) || unitTokens.length === 0) return null;
  const cleaned = [...new Set(unitTokens.map((u) => String(u || '').trim()).filter(Boolean))]
    .sort((a, b) => b.length - a.length);
  if (cleaned.length === 0) return null;
  const escaped = cleaned.map((u) => u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  const rawFlags = typeof unitTokenFlags === 'string' && unitTokenFlags.trim() ? unitTokenFlags.trim() : 'gi';
  const flags = rawFlags.includes('g') ? rawFlags : `g${rawFlags}`;
  return new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(${escaped})(?![A-Za-z0-9_])`, flags);
}

export function applyDeclarativeUnitNormalizations(text, unitNormalizations = null) {
  let out = String(text ?? '');
  if (!Array.isArray(unitNormalizations)) return out;
  for (const rule of unitNormalizations) {
    if (!rule?.pattern || rule.replacement === undefined) continue;
    out = out.replace(new RegExp(rule.pattern, rule.flags || 'gi'), rule.replacement);
  }
  return out;
}

function normalizeChannelEntryMap(channelsObj) {
  const map = new Map();
  if (!channelsObj || typeof channelsObj !== 'object') return map;
  for (const [rawKey, entry] of Object.entries(channelsObj)) {
    const ch = normalizeChannelKey(rawKey);
    if (!ch || !entry || typeof entry !== 'object') continue;
    const prev = map.get(ch);
    if (!prev) {
      map.set(ch, entry);
      continue;
    }
    const replaceFlag = Boolean(entry.replace);
    const prevTokens = (!replaceFlag && Array.isArray(prev.unitTokens)) ? prev.unitTokens : [];
    const curTokens = Array.isArray(entry.unitTokens) ? entry.unitTokens : [];
    const prevNorms = (!replaceFlag && Array.isArray(prev.unitNormalizations)) ? prev.unitNormalizations : [];
    const curNorms = Array.isArray(entry.unitNormalizations) ? entry.unitNormalizations : [];
    map.set(ch, {
      ...prev,
      ...entry,
      unitTokens: (replaceFlag && curTokens.length > 0) ? [...curTokens] : [...new Set([...prevTokens, ...curTokens])],
      unitNormalizations: [...prevNorms, ...curNorms]
    });
  }
  return map;
}

export function mergeUnitFormattingRules(baseRules = null, overrideRules = null) {
  const base = (baseRules && typeof baseRules === 'object') ? baseRules : {};
  const ov = (overrideRules && typeof overrideRules === 'object') ? overrideRules : {};
  const mergedChannels = {};
  const baseMap = normalizeChannelEntryMap(base.channels);
  const ovMap = normalizeChannelEntryMap(ov.channels);
  const channelKeys = new Set([...baseMap.keys(), ...ovMap.keys()]);

  for (const ch of channelKeys) {
    const bCh = baseMap.get(ch) || null;
    const oCh = ovMap.get(ch) || null;
    const replaceFlag = Boolean(oCh?.replace);
    const bTokens = (!replaceFlag && Array.isArray(bCh?.unitTokens)) ? bCh.unitTokens : [];
    const oTokens = Array.isArray(oCh?.unitTokens) ? oCh.unitTokens : [];
    const mergedTokens = (replaceFlag && oTokens.length > 0)
      ? [...oTokens]
      : [...new Set([...bTokens, ...oTokens])];
    const bNorms = (!replaceFlag && Array.isArray(bCh?.unitNormalizations)) ? bCh.unitNormalizations : [];
    const oNorms = Array.isArray(oCh?.unitNormalizations) ? oCh.unitNormalizations : [];
    mergedChannels[ch] = {
      ...(bCh || {}),
      ...(oCh || {}),
      unitTokens: mergedTokens,
      unitNormalizations: [...bNorms, ...oNorms]
    };
  }

  const flatTokens = Array.isArray(ov.unitTokens)
    ? [...ov.unitTokens]
    : (Array.isArray(base.unitTokens) ? [...base.unitTokens] : []);
  const flatNorms = [
    ...(Array.isArray(base.unitNormalizations) ? base.unitNormalizations : []),
    ...(Array.isArray(ov.unitNormalizations) ? ov.unitNormalizations : [])
  ];
  const flatFlags = typeof ov.unitTokenFlags === 'string'
    ? ov.unitTokenFlags
    : (typeof base.unitTokenFlags === 'string' ? base.unitTokenFlags : 'gi');
  return {
    unitTokens: flatTokens,
    unitNormalizations: flatNorms,
    unitTokenFlags: flatFlags,
    channels: mergedChannels
  };
}

export function resolveChannelUnitPolicy(opts = {}) {
  const channel = normalizeChannelKey(opts?.channel);
  const directChannels = (opts?.channels && typeof opts.channels === 'object') ? opts.channels : null;
  const baseFormatting = (opts?.unitFormattingRules && typeof opts.unitFormattingRules === 'object')
    ? opts.unitFormattingRules
    : {
        unitTokens: opts?.unitTokens || null,
        unitNormalizations: opts?.unitNormalizations || null,
        ...(directChannels ? { channels: directChannels } : {})
      };
  const userFormatting = (opts?.userUnitFormattingRules && typeof opts.userUnitFormattingRules === 'object')
    ? opts.userUnitFormattingRules
    : null;
  const merged = mergeUnitFormattingRules(baseFormatting, userFormatting);
  const hasExplicitStructural = opts?.structuralCleanup !== undefined;
  const chEntry = channel ? (merged.channels?.[channel] || merged.channels?.['*'] || null) : null;
  if (chEntry && typeof chEntry === 'object') {
    const chTokens = Array.isArray(chEntry.unitTokens) ? chEntry.unitTokens : merged.unitTokens;
    return {
      hasChannelPolicy: true,
      channel,
      unitTokens: chTokens,
      unitNormalizations: Array.isArray(chEntry.unitNormalizations) ? chEntry.unitNormalizations : [],
      unitTokenFlags: typeof chEntry.unitTokenFlags === 'string' ? chEntry.unitTokenFlags : merged.unitTokenFlags,
      sentenceSpacing: chEntry.sentenceSpacing === true,
      structuralCleanup: hasExplicitStructural ? Boolean(opts.structuralCleanup) : chEntry.structuralCleanup !== false,
      preserveFullwidthPunctuation: Boolean(chEntry.preserveFullwidthPunctuation)
    };
  }
  return {
    hasChannelPolicy: false,
    channel,
    unitTokens: merged.unitTokens,
    unitNormalizations: merged.unitNormalizations,
    unitTokenFlags: typeof opts?.unitTokenFlags === 'string' ? opts.unitTokenFlags : merged.unitTokenFlags,
    sentenceSpacing: false,
    structuralCleanup: hasExplicitStructural ? Boolean(opts.structuralCleanup) : true,
    preserveFullwidthPunctuation: false
  };
}

/**
 * SSOT L1 locale/channel lookup supporting exact tag, base subtag, wildcard `*`, and L1 alias map.
 */
export function resolveChannelMapEntry(mapOrObj = null, channel = null, channelAliases = null, fallback = undefined) {
  if (!mapOrObj || typeof mapOrObj !== 'object') return fallback;
  const norm = normalizeChannelKey(channel);
  const aliased = (norm && channelAliases && typeof channelAliases === 'object' && channelAliases[norm])
    ? normalizeChannelKey(channelAliases[norm])
    : norm;
  const base = aliased ? aliased.split(/[-_]/)[0] : '';
  const candidates = [norm, aliased, base, '*', 'default'].filter(Boolean);
  for (const key of candidates) {
    if (Object.prototype.hasOwnProperty.call(mapOrObj, key) && mapOrObj[key] !== undefined) {
      return mapOrObj[key];
    }
    const caseHit = Object.entries(mapOrObj).find(([k]) => normalizeChannelKey(k) === key);
    if (caseHit && caseHit[1] !== undefined) return caseHit[1];
  }
  return fallback;
}

/**
 * SSOT disallowed target-script regex compiler consuming purely L1 `scriptConstraints`.
 */
export function resolveDisallowedScriptRegex(targetLang = null, scriptConstraints = null, fallbackPattern = null) {
  const entry = resolveChannelMapEntry(scriptConstraints, targetLang, null, null);
  const pat = typeof entry === 'string'
    ? entry
    : (entry?.disallowedCharsPattern || fallbackPattern || null);
  if (!pat) return null;
  try {
    return new RegExp(pat);
  } catch (err) {
    console.warn('[channel-symbol-primitives] invalid scriptConstraints regex:', pat, err?.message || err);
    return null;
  }
}

/**
 * SSOT L1 locale/channel canonicalizer consuming L1 `languageChannelAliases`
 * with BCP-47 base-subtag normalization (zero hardcoded language tables).
 */
export function canonicalizeLocaleCode(lang = '', channelAliases = null, defaultLang = '') {
  const norm = normalizeChannelKey(lang) || normalizeChannelKey(defaultLang);
  if (!norm) return '';
  if (channelAliases && typeof channelAliases === 'object') {
    const direct = channelAliases[norm];
    if (direct) return normalizeChannelKey(direct);
    const base = norm.split(/[-_]/)[0];
    if (channelAliases[base]) return normalizeChannelKey(channelAliases[base]);
    const caseHit = Object.entries(channelAliases).find(([k]) => normalizeChannelKey(k) === norm);
    if (caseHit?.[1]) return normalizeChannelKey(caseHit[1]);
    return base || norm;
  }
  return norm.split(/[-_]/)[0] || norm;
}

/**
 * SSOT numeric token conservation check between source text and target text.
 */
export function findNumericConservationMismatch({
  srcText = '',
  tgtText = '',
  stripLeadingSeq = true
} = {}) {
  if (!srcText || !tgtText) return null;
  const cleanedSrc = stripLeadingSeq
    ? String(srcText).replace(/^\s*\d+(?:\.\d+)*\s*/, '')
    : String(srcText);
  const nums = cleanedSrc.match(/\d+(?:[.-]\d+)*/g) || [];
  const normTgt = String(tgtText).replace(/[－−–]/g, '-').replace(/³/g, '3').replace(/²/g, '2').replace(/¹/g, '1');
  for (const n of nums) {
    if (!normTgt.includes(n) && !normTgt.includes(n.replace(/-/g, ' '))) {
      return n;
    }
  }
  return null;
}
