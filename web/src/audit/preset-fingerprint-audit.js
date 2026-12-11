export function compileAuditRegex(pattern, flags, label) {
  try {
    return new RegExp(pattern, flags);
  } catch (err) {
    throw new Error(`[INVALID_L1_REGEX] 无效的 ${label} 正则 "${pattern}": ${err?.message || err}`);
  }
}

export function collectEntityOverrideMatchers(entityPreset, userPolicy) {
  const matchers = [];
  const overriddenFields = new Set();
  const fo = entityPreset?.fieldOverrides && typeof entityPreset.fieldOverrides === 'object' ? entityPreset.fieldOverrides : {};
  const ed = entityPreset?.entityData && typeof entityPreset.entityData === 'object' ? entityPreset.entityData : {};
  const hf = entityPreset?.headerFooter && typeof entityPreset.headerFooter === 'object' ? entityPreset.headerFooter : {};
  const isNonEmpty = (v) => v !== undefined && v !== null && String(v).trim() !== '';

  for (const [k, v] of Object.entries(fo)) {
    if (isNonEmpty(v)) overriddenFields.add(k);
  }

  const rawMatchers = [
    ...(Array.isArray(userPolicy?.identitySlotPolicies?.entitySlotMatchers) ? userPolicy.identitySlotPolicies.entitySlotMatchers : []),
    ...(Array.isArray(userPolicy?.entitySlotMatchers) ? userPolicy.entitySlotMatchers : []),
    ...(Array.isArray(entityPreset?.slotMatchers) ? entityPreset.slotMatchers : [])
  ];
  for (const m of rawMatchers) {
    if (!m || typeof m === 'string' || !m.field) continue;
    const aliases = Array.isArray(m.fieldAliases) && m.fieldAliases.length > 0 ? m.fieldAliases : [m.field];
    if (aliases.some((rk) => isNonEmpty(fo[rk]) || isNonEmpty(ed[rk]) || isNonEmpty(hf[rk]) || isNonEmpty(entityPreset?.[rk]))) {
      overriddenFields.add(m.field);
    }
  }
  for (const m of rawMatchers) {
    if (!m || typeof m === 'string' || !m.field || overriddenFields.has(m.field)) continue;
    const fallbacks = Array.isArray(m.fallbackFromFields) ? m.fallbackFromFields : [];
    if (fallbacks.some((fb) => overriddenFields.has(fb))) {
      overriddenFields.add(m.field);
    }
  }
  for (const m of rawMatchers) {
    if (!m) continue;
    if (typeof m === 'string') {
      matchers.push(compileAuditRegex(m, 'i', 'entitySlotMatchers'));
      continue;
    }
    if (m.field && !overriddenFields.has(m.field)) {
      continue;
    }
    if (m.labelPattern) matchers.push(compileAuditRegex(m.labelPattern, 'i', 'entitySlotMatchers.labelPattern'));
    if (m.matchAnchor) matchers.push(compileAuditRegex(m.matchAnchor, 'i', 'entitySlotMatchers.matchAnchor'));
    if (Array.isArray(m.patterns)) {
      for (const pat of m.patterns) {
        if (pat) matchers.push(compileAuditRegex(pat, 'i', 'entitySlotMatchers.patterns'));
      }
    }
  }
  const anchors = new Set();
  for (const a of (Array.isArray(entityPreset?.lockedAnchors) ? entityPreset.lockedAnchors : [])) {
    const norm = String(a || '').replace(/[\s\t:：.．、()（）]/g, '').toLowerCase();
    if (norm) anchors.add(norm);
  }
  for (const s of (Array.isArray(entityPreset?.sectionSlots) ? entityPreset.sectionSlots : [])) {
    const norm = String(s?.matchAnchor || s?.label || '').replace(/[\s\t:：.．、()（）]/g, '').toLowerCase();
    if (norm) anchors.add(norm);
  }
  return { matchers, anchors };
}

function isEntitySlotOverriddenItem(item, { matchers, anchors }) {
  if (!item || typeof item !== 'object') return false;
  const labels = [item.labelCn, item.labelEn, item.labelText, item.label, item.slotId, item.field]
    .map((v) => String(v || '').trim())
    .filter(Boolean);
  if (labels.length === 0) {
    const fallbackTexts = [item.textCn, item.textEn, item.text]
      .map((v) => String(v || '').trim().split(/[：:]/)[0].trim())
      .filter(Boolean);
    labels.push(...fallbackTexts);
  }
  return labels.some((lbl) => {
    const norm = lbl.replace(/[\s\t:：.．、()（）]/g, '').toLowerCase();
    if (anchors.has(norm)) return true;
    return matchers.some((re) => re.test(lbl));
  });
}

export function buildPresetScopedContext2(context2, entityPreset, userPolicy) {
  const hasPresetOverride = Boolean(
    entityPreset
    && typeof entityPreset === 'object'
    && (
      entityPreset.entity
      || entityPreset.name
      || entityPreset.companyName
      || (entityPreset.fieldOverrides && Object.keys(entityPreset.fieldOverrides).length > 0)
    )
  );
  if (!hasPresetOverride || !context2 || typeof context2 !== 'object') return context2;
  const matcherSpec = collectEntityOverrideMatchers(entityPreset, userPolicy);
  if (matcherSpec.matchers.length === 0 && matcherSpec.anchors.size === 0) return context2;

  const filterSectionEntry = (secVal) => {
    if (Array.isArray(secVal)) return secVal.filter((it) => !isEntitySlotOverriddenItem(it, matcherSpec));
    if (secVal && typeof secVal === 'object') {
      return {
        ...secVal,
        ...(Array.isArray(secVal.items) ? { items: secVal.items.filter((it) => !isEntitySlotOverriddenItem(it, matcherSpec)) } : {}),
        ...(Array.isArray(secVal.rows) ? { rows: secVal.rows.filter((it) => !isEntitySlotOverriddenItem(it, matcherSpec)) } : {})
      };
    }
    return secVal;
  };
  const filterMap = (obj) => {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return obj;
    const next = {};
    for (const [k, val] of Object.entries(obj)) {
      next[k] = filterSectionEntry(val);
    }
    return next;
  };
  return {
    ...context2,
    ...(context2.sections ? { sections: filterMap(context2.sections) } : {}),
    ...(context2.unifiedNodes ? { unifiedNodes: filterMap(context2.unifiedNodes) } : {}),
    ...(context2.structuredSections ? { structuredSections: filterMap(context2.structuredSections) } : {}),
    ...(Array.isArray(context2.structuredRows)
      ? { structuredRows: context2.structuredRows.filter((r) => !isEntitySlotOverriddenItem(r, matcherSpec)) }
      : {})
  };
}

export function auditFooterDeliverableMetadata({ footerParagraphs = null, footerText = '', modelCode = '', headerFooterSchema = null } = {}) {
  const findings = [];
  const effectiveFooterPars = Array.isArray(footerParagraphs) && footerParagraphs.length > 0
    ? footerParagraphs
    : String(footerText || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (effectiveFooterPars.length === 0 || !headerFooterSchema || typeof headerFooterSchema !== 'object') {
    return findings;
  }
  const joinedFooter = effectiveFooterPars.join('\n');
  if (modelCode && headerFooterSchema.docCodePattern) {
    const docCodeRe = compileAuditRegex(headerFooterSchema.docCodePattern, 'gi', 'headerFooterSchema.docCodePattern');
    let m;
    let docCodeMatches = 0;
    while ((m = docCodeRe.exec(joinedFooter)) !== null) {
      docCodeMatches++;
      const foundModel = String(m[1] || '').trim();
      if (foundModel && foundModel.toLowerCase() !== String(modelCode).trim().toLowerCase()) {
        findings.push({
          ruleId: 'FOOTER_MODEL_MISMATCH',
          severity: 'ERROR',
          message: `页脚文档编号型号 (${foundModel}) 与目标型号 (${modelCode}) 不一致`
        });
      }
    }
    if (docCodeMatches === 0 && headerFooterSchema?.requireFooterDocCode === true) {
      findings.push({
        ruleId: 'FOOTER_MODEL_MISMATCH',
        severity: 'ERROR',
        message: `页脚缺失目标文档编号 (${modelCode})`
      });
    }
  }
  const noisePat = headerFooterSchema.dateSlot?.noisePrefixPattern;
  if (noisePat) {
    const noiseRe = compileAuditRegex(noisePat, 'i', 'headerFooterSchema.dateSlot.noisePrefixPattern');
    const labelPats = Array.isArray(headerFooterSchema.dateSlot?.labelPatterns) ? headerFooterSchema.dateSlot.labelPatterns : [];
    const dateLabelRe = labelPats.length > 0 ? compileAuditRegex(`(?:${labelPats.join('|')})`, 'i', 'dateSlot.labelPatterns') : null;
    const dateExtRe = headerFooterSchema.dateSlot?.dateExtractPattern
      ? compileAuditRegex(headerFooterSchema.dateSlot.dateExtractPattern, 'i', 'dateSlot.dateExtractPattern')
      : null;
    for (const fPara of effectiveFooterPars) {
      const isDatePara = (dateLabelRe && dateLabelRe.test(fPara)) || (dateExtRe && dateExtRe.test(fPara));
      if (isDatePara && noiseRe.test(fPara.trim())) {
        findings.push({
          ruleId: 'FOOTER_NOISE_PREFIX',
          severity: 'ERROR',
          message: `页脚日期存在未清理的异常前缀字符 (${fPara.trim().slice(0, 32)})`
        });
      }
    }
  }
  return findings;
}
