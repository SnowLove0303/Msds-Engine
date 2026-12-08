/**
 * Config-driven local-name slot synthesizer (L2 Pure Mechanism)
 *
 * Synthesizes an isolated localized-identity slot when a target template schema expects
 * a slot matching L1 `localNameAnchorPattern` that is absent from source items,
 * reading ALL channel keys, fallback selectors, and target roles purely from L1 policy.
 * Zero domain, locale, section-number, or model literals in L2.
 */

function compilePolicyRegex(pattern, flags = 'i', fieldName = 'pattern') {
  if (!pattern) return null;
  if (pattern instanceof RegExp) return pattern;
  try {
    return new RegExp(String(pattern), flags);
  } catch (err) {
    throw new Error(`[LOCAL_SLOT_SYNTHESIZER_CONFIG_ERROR] Invalid L1 regex in ${fieldName}: ${err?.message || err}`);
  }
}

function matchAnyPattern(text, patterns = [], fieldName = 'patterns') {
  const clean = String(text || '').trim();
  if (!clean || !Array.isArray(patterns)) return false;
  return patterns.some((p) => {
    const re = compilePolicyRegex(p, 'i', fieldName);
    return Boolean(re && re.test(clean));
  });
}

function capitalizeChannelSuffix(ch) {
  const s = String(ch || '').trim();
  if (!s) return '';
  return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
}

function readChannelValue(obj, ch, channelValueKeys = null) {
  if (!obj || typeof obj !== 'object') return '';
  const configured = Array.isArray(channelValueKeys?.[ch]) ? channelValueKeys[ch] : [];
  const suffix = capitalizeChannelSuffix(ch);
  const candidates = configured.length > 0 ? configured : [`value${suffix}`];
  for (const key of candidates) {
    const val = obj[key];
    if (val !== undefined && val !== null && String(val).trim()) {
      return String(val).trim();
    }
  }
  return '';
}

function collectItemLabels(it) {
  if (!it || typeof it !== 'object') return [];
  const out = [];
  for (const [k, v] of Object.entries(it)) {
    if ((k === 'cleanKey' || k.startsWith('label')) && typeof v === 'string' && v.trim()) {
      out.push(v.trim());
    }
  }
  return out;
}

function extractPresetChannelValue(preset, keys = []) {
  if (!preset || typeof preset !== 'object' || !Array.isArray(keys)) return '';
  for (const k of keys) {
    const direct = preset[k];
    if (typeof direct === 'string' && direct.trim()) return direct.trim();
    const override = preset.fieldOverrides?.[k];
    if (typeof override === 'string' && override.trim()) return override.trim();
  }
  return '';
}

/**
 * Synthesize missing localized slot if enabled by L1 policy and required by templateSection.
 */
export function synthesizeMissingLocalSlot(items = [], templateSection = null, options = {}) {
  const list = Array.isArray(items) ? items : [];
  const policy = options?.policy || null;
  if (!policy?.synthesizeLocalNameWhenMissing) return list;

  const anchorRe = compilePolicyRegex(policy.localNameAnchorPattern, 'i', 'localNameAnchorPattern');
  if (!anchorRe) {
    throw new Error('[LOCAL_SLOT_SYNTHESIZER_CONFIG_ERROR] synthesizeLocalNameWhenMissing=true requires valid localNameAnchorPattern in L1 policy.');
  }

  const tplRows = Array.isArray(templateSection?.rows) ? templateSection.rows : [];
  const tplSlots = Array.isArray(templateSection?.slots) ? templateSection.slots : [];
  const tplHasLocalSlot = tplRows.some((r) => anchorRe.test(String(r?.cells?.[0]?.text || r?.label || '').trim()))
    || tplSlots.some((s) => anchorRe.test(String(s?.label || s?.anchorText || '').trim()));
  if (!tplHasLocalSlot) return list;

  const existingPatterns = Array.isArray(policy.existingSlotPatterns) ? policy.existingSlotPatterns : [];
  const alreadyHasLocalItem = list.some((it) => {
    const lbls = collectItemLabels(it);
    return lbls.some((l) => anchorRe.test(l) || matchAnyPattern(l, existingPatterns, 'existingSlotPatterns'));
  });
  if (alreadyHasLocalItem) return list;

  const fallbackPatterns = Array.isArray(policy.fallbackCategoryPatterns) ? policy.fallbackCategoryPatterns : [];
  const fallbackItem = fallbackPatterns.length > 0
    ? (list.find((it) => collectItemLabels(it).some((l) => matchAnyPattern(l, fallbackPatterns, 'fallbackCategoryPatterns'))) || null)
    : null;

  const targetLabelByChannel = policy.targetLabelByChannel && typeof policy.targetLabelByChannel === 'object'
    ? policy.targetLabelByChannel
    : null;
  if (!targetLabelByChannel || Object.keys(targetLabelByChannel).length === 0) {
    throw new Error('[LOCAL_SLOT_SYNTHESIZER_CONFIG_ERROR] targetLabelByChannel mapping is required when synthesizing missing local slots.');
  }

  const preset = options?.entityPreset || {};
  const presetKeysByChannel = policy.presetValueKeysByChannel && typeof policy.presetValueKeysByChannel === 'object'
    ? policy.presetValueKeysByChannel
    : {};

  const synthesized = {
    rowRole: '2_COL_KV',
    role: policy.targetSlotRole || 'SUB_LABEL',
    roleParamsKey: policy.targetSlotRole || 'SUB_LABEL',
    boldLabel: true,
    boldValue: false,
    synthesizedLocalSlot: true,
    placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
  };

  let hasAnyValue = false;
  let primaryCleanKey = '';
  const channelValues = {};
  const channelValueKeys = policy.channelValueKeys && typeof policy.channelValueKeys === 'object'
    ? policy.channelValueKeys
    : null;
  const channelOutputAliases = policy.channelOutputAliases && typeof policy.channelOutputAliases === 'object'
    ? policy.channelOutputAliases
    : null;
  for (const [ch, rawLabel] of Object.entries(targetLabelByChannel)) {
    const chLabel = String(rawLabel || '').trim();
    if (!chLabel) {
      throw new Error(`[LOCAL_SLOT_SYNTHESIZER_CONFIG_ERROR] Empty label configured for channel "${ch}".`);
    }
    const suffix = capitalizeChannelSuffix(ch);
    const presetVal = extractPresetChannelValue(preset, presetKeysByChannel[ch] || []);
    // Strictly read value channels only (never fallback to concatenated text/label fields)
    const fallbackVal = readChannelValue(fallbackItem, ch, channelValueKeys);
    const val = presetVal || fallbackVal;
    channelValues[ch] = val;
    if (val) hasAnyValue = true;
    const writeChannelFields = (targetSuffix) => {
      synthesized[`label${targetSuffix}`] = chLabel;
      synthesized[`value${targetSuffix}`] = val;
      synthesized[`text${targetSuffix}`] = val ? `${chLabel} ${val}` : chLabel;
    };
    writeChannelFields(suffix);
    const aliases = Array.isArray(channelOutputAliases?.[ch]) ? channelOutputAliases[ch] : [];
    for (const alias of aliases) {
      if (alias) writeChannelFields(String(alias));
    }
    if (!primaryCleanKey) {
      primaryCleanKey = chLabel.replace(/[：:\s]/g, '').toLowerCase();
    }
  }
  const requiredValueChannels = Array.isArray(policy.requireValueForChannels) && policy.requireValueForChannels.length > 0
    ? policy.requireValueForChannels
    : (policy.primaryTargetChannel ? [policy.primaryTargetChannel] : [Object.keys(targetLabelByChannel)[0]]);
  const hasRequiredValues = requiredValueChannels.every((ch) => Boolean(channelValues[ch]));
  if (!hasAnyValue || !hasRequiredValues) return list;
  synthesized.cleanKey = primaryCleanKey;

  const out = [...list];
  const afterPatterns = Array.isArray(policy.afterAnchorPatterns) ? policy.afterAnchorPatterns : [];
  const anchorIdx = afterPatterns.length > 0
    ? out.findIndex((it) => collectItemLabels(it).some((l) => matchAnyPattern(l, afterPatterns, 'afterAnchorPatterns')))
    : -1;
  if (anchorIdx >= 0) {
    out.splice(anchorIdx + 1, 0, synthesized);
  } else if (policy.fallbackPosition === 'end') {
    out.push(synthesized);
  } else {
    out.unshift(synthesized);
  }
  return out;
}
