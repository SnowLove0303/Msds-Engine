/**
 * 通用拓扑分类统一对象模型与角色参数契约 (Zero-Hardcoding, Browser & Node Shared)
 *
 * 将不同网格形态（通栏大纲、双列键值对、多列表格、章节/表头、通栏说明）
 * 收敛为统一的 RoleKey、TopologyRoleParam 与 UnifiedClassificationNode，
 * 供模板识别、Context2 治理、分类标注导出与编辑器原语统一消费。
 */

export const UNIFIED_ROLE_KEYS = Object.freeze([
  'SECTION_HEADER',
  'TABLE_HEADER',
  'PARENT_LABEL',
  'SEQUENCED_LABEL',
  'SUB_LABEL',
  'VALUE',
  'VALUE_LINE',
  'DATA_ROW',
  'EXPLANATION',
  'MIGRATED'
]);

const ROLE_ALIAS_MAP = Object.freeze({
  SECTION_HEADER: 'SECTION_HEADER',
  TABLE_HEADER: 'TABLE_HEADER',
  PARENT_LABEL: 'PARENT_LABEL',
  PARENT_HEADER: 'PARENT_LABEL',
  GROUP_HEADER: 'PARENT_LABEL',
  SEQUENCED_LABEL: 'SEQUENCED_LABEL',
  SEQ_LABEL: 'SEQUENCED_LABEL',
  SUB_LABEL: 'SUB_LABEL',
  CHILD_LABEL: 'SUB_LABEL',
  SUB_HEADER: 'SUB_LABEL',
  KV_INLINE: 'SUB_LABEL',
  KV_PAIR: 'SUB_LABEL',
  VALUE: 'VALUE',
  VALUE_LINE: 'VALUE_LINE',
  DATA_ROW: 'DATA_ROW',
  EXPLANATION: 'EXPLANATION',
  FULL_WIDTH_STRUCTURED: 'EXPLANATION',
  REGULATION_ITEM: 'EXPLANATION',
  PLAIN_TEXT: 'VALUE_LINE',
  MIGRATED: 'MIGRATED',
  EXCLUDED: 'MIGRATED'
});

const ROLE_GRID_TYPE_MAP = Object.freeze({
  SECTION_HEADER: 'header',
  TABLE_HEADER: 'multi_col',
  PARENT_LABEL: 'full_width',
  SEQUENCED_LABEL: 'kv',
  SUB_LABEL: 'kv',
  VALUE: 'kv',
  VALUE_LINE: 'full_width',
  DATA_ROW: 'multi_col',
  EXPLANATION: 'full_width',
  MIGRATED: 'migrated'
});

/**
 * 将历史或局部角色名归一化为统一拓扑角色键（支持从 L1 策略注入领域角色别名映射 customAliases）
 */
export function normalizeRoleKey(rawRole, fallback = 'VALUE_LINE', customAliases = null) {
  const key = String(rawRole || '').trim().toUpperCase();
  if (customAliases && typeof customAliases === 'object' && customAliases[key]) {
    const mapped = String(customAliases[key]).trim().toUpperCase();
    return ROLE_ALIAS_MAP[mapped] || (UNIFIED_ROLE_KEYS.includes(mapped) ? mapped : mapped);
  }
  return ROLE_ALIAS_MAP[key] || (UNIFIED_ROLE_KEYS.includes(key) ? key : fallback);
}

function collectAnyCellFirstText(item) {
  if (!item || typeof item !== 'object') return '';
  if (item.cells !== undefined && Array.isArray(item.cells) && item.cells[0] !== undefined) {
    return String(item.cells[0] || '');
  }
  for (const [k, v] of Object.entries(item)) {
    if (k.startsWith('cells') && Array.isArray(v) && v[0]) return String(v[0]);
  }
  if (item.labelText) return String(item.labelText);
  if (item.text) return String(item.text);
  for (const [k, v] of Object.entries(item)) {
    if ((k.startsWith('text') || k.startsWith('label')) && /^[A-Z]/.test(k.slice(k.startsWith('text') ? 4 : 5)) && typeof v === 'string' && v.trim()) {
      return v;
    }
  }
  for (const locKey of ['localized', 'translations']) {
    const loc = item[locKey];
    if (!loc || typeof loc !== 'object') continue;
    for (const entry of Object.values(loc)) {
      if (entry?.label) return String(entry.label);
      if (entry?.text) return String(entry.text);
    }
  }
  return '';
}

/**
 * 依据模板动态 tabStops 与序号物理宽度包络计算安全制表位（防制表符溢出跳步）
 * 零硬编码：完全基于模板提取的 tabStops.tierA/tierB、seqFontSize 与显式或 L1 字体度量计算。
 */
export function computeSafeSeqTabStopDxa({
  seqText = '',
  tabStops = null,
  seqFontSize = null,
  seqFontFamily = null,
  fallbackIndentDxa = null,
  isSans = null,
  sansFontPattern = null,
  fontMetrics = null,
  seqBold = true
} = {}) {
  const cleanSeq = String(seqText || '').trim();
  const len = cleanSeq.length;
  const digitCount = cleanSeq.replace(/\D/g, '').length;
  const tier2 = Number(tabStops?.tier2 ?? tabStops?.tierA);
  const tier3 = Number(tabStops?.tier3 ?? tabStops?.tierB ?? tabStops?.tierA);
  const tier4 = Number(tabStops?.tier4 ?? tabStops?.tierB ?? tabStops?.tierA);
  let baseStop = null;
  if (digitCount >= 4 && Number.isFinite(tier4) && tier4 > 0) {
    baseStop = tier4;
  } else if (digitCount === 3 && Number.isFinite(tier3) && tier3 > 0) {
    baseStop = tier3;
  } else if (Number.isFinite(tier2) && tier2 > 0) {
    baseStop = tier2;
  } else if (Number.isFinite(Number(fallbackIndentDxa))) {
    baseStop = Number(fallbackIndentDxa);
  }
  const sz = Number(seqFontSize);
  if (!Number.isFinite(sz) || sz <= 0 || len === 0) return baseStop;
  const dotCount = cleanSeq.replace(/\d/g, '').length;
  const effectiveMetrics = fontMetrics || tabStops?.fontMetrics || null;
  const effSansPat = sansFontPattern || effectiveMetrics?.sansFontPattern || null;
  let resolvedSans = false;
  if (typeof isSans === 'boolean') {
    resolvedSans = isSans;
  } else if (seqFontFamily && effSansPat) {
    resolvedSans = new RegExp(effSansPat, 'i').test(String(seqFontFamily));
  } else if (seqFontFamily) {
    resolvedSans = /\bsans(?:\s*-?serif)?\b/i.test(String(seqFontFamily));
  }
  const digitRatio = resolvedSans
    ? Number(effectiveMetrics?.sansDigitRatio ?? 0.556)
    : Number(effectiveMetrics?.serifDigitRatio ?? 0.50);
  const dotRatio = resolvedSans
    ? Number(effectiveMetrics?.sansDotRatio ?? 0.278)
    : Number(effectiveMetrics?.serifDotRatio ?? 0.25);
  const boldScale = seqBold === false ? 1 : Number(effectiveMetrics?.boldWidthScale ?? 1.12);
  const minGapDxa = Number(effectiveMetrics?.minSeqGapDxa ?? 80);
  const minEnvelopeDxa = Math.ceil((((digitCount * digitRatio + dotCount * dotRatio) * (sz / 2) * 20 * boldScale) + minGapDxa) / 20) * 20;
  if (baseStop === null) return minEnvelopeDxa;
  if (digitCount >= 3 && baseStop > minEnvelopeDxa + 20) {
    return minEnvelopeDxa;
  }
  return Math.max(baseStop, minEnvelopeDxa);
}

/**
 * 全篇分列结构（2列及以上）统一序号制表位解析器（L2 通用原语）
 * 扫描全篇所有分列章节中的最长序号（如 11.10 四位数），返回紧凑且全篇一致的对齐制表位，
 * 使 3 位数序号、4 位数序号与无序号子标签在全篇分列结构中严格垂直齐平。
 */
export function resolveDocumentMultiColTabStopDxa({
  sections = [],
  tabStops = null,
  seqFontSize = null,
  seqFontFamily = null,
  fallbackIndentDxa = 0,
  isSans = null,
  sansFontPattern = null,
  fontMetrics = null,
  seqBold = true
} = {}) {
  let maxSeqStr = '';
  let resolvedSeqFontFamily = seqFontFamily || null;
  for (const sec of Array.isArray(sections) ? sections : []) {
    if (!resolvedSeqFontFamily) {
      resolvedSeqFontFamily = sec?.stylePrototypes?.SEQUENCED_LABEL?.asciiFont
        || sec?.stylePrototypes?.VALUE?.asciiFont
        || null;
    }
    const rows = Array.isArray(sec?.rows) ? sec.rows : [];
    const items = Array.isArray(sec?.items) ? sec.items : [];
    const isMultiColSec = rows.some((r, idx) => idx > 0 && (r?.cells || []).length >= 2)
      || items.some((it) => it?.placement?.gridType === '2_COL_KV' || it?.seq);
    if (!isMultiColSec) continue;
    for (let rIdx = 1; rIdx < rows.length; rIdx++) {
      const c0 = rows[rIdx]?.cells?.[0];
      const t = String(c0?.text || c0?.styleProto?.paragraphs?.[0]?.text || '').trim();
      const sm = t.match(/^(\d+(?:\.\d+)+)/);
      if (sm && sm[1].length > maxSeqStr.length) {
        maxSeqStr = sm[1];
      }
    }
    for (const it of items) {
      const roleStr = String(it?.role || it?.roleParamsKey || '').toUpperCase();
      if (roleStr === 'EXPLANATION' || roleStr === 'VALUE' || roleStr === 'VALUE_LINE') continue;
      const rawItemSeq = String(it?.seq || '').trim() || collectAnyCellFirstText(it).trim();
      const sm = rawItemSeq.match(/^(\d+(?:\.\d+)+)(?:\s|$)/);
      if (sm && sm[1].length > maxSeqStr.length) {
        maxSeqStr = sm[1];
      }
    }
  }
  return computeSafeSeqTabStopDxa({
    seqText: maxSeqStr,
    tabStops,
    seqFontSize,
    seqFontFamily: resolvedSeqFontFamily,
    fallbackIndentDxa,
    isSans,
    sansFontPattern,
    fontMetrics,
    seqBold
  }) || Number(tabStops?.tierA || fallbackIndentDxa || 0);
}

/**
 * 从 Template Profile 解析指定角色的统一对象类参数 (TopologyRoleParam)
 */
export function resolveUnifiedRoleParam(topologyProfile = null, rawRoleKey = 'VALUE_LINE', overrides = {}) {
  const roleAliases = overrides?.roleAliases
    || topologyProfile?.roleAliases
    || topologyProfile?.typography?.roleAliases
    || topologyProfile?.outlineAlignmentPolicy?.roleAliases
    || null;
  const fallbackRole = overrides?.gridType === 'migrated'
    ? 'MIGRATED'
    : (overrides?.gridType === 'multi_col' ? 'DATA_ROW' : 'VALUE_LINE');
  const roleKey = normalizeRoleKey(rawRoleKey, fallbackRole, roleAliases);
  const typo = topologyProfile?.typography || topologyProfile || {};
  const roles = typo.roles || {};
  const policy = typo.outlineAlignmentPolicy || {};
  const roleMappings = policy.roleMappings || {};
  const tiers = Array.isArray(policy.indentTiersDxa) && policy.indentTiersDxa.length
    ? policy.indentTiersDxa
    : (Array.isArray(typo.tiers) && typo.tiers.length ? typo.tiers : []);

  const directProto = roles[roleKey]
    || (roleKey === 'SUB_LABEL' ? roles.CHILD_LABEL : null)
    || null;
  const typoFallbackProto = roleKey === 'VALUE_LINE' ? (roles.VALUE || null) : null;
  const mapping = roleMappings[roleKey] || {};

  const hierarchyLevel = Number.isFinite(Number(overrides.hierarchyLevel))
    ? Number(overrides.hierarchyLevel)
    : (Number.isFinite(Number(mapping.indentTierIndex)) ? Number(mapping.indentTierIndex) : null);

  const tierIndex = (roleKey === 'SEQUENCED_LABEL' && Number.isFinite(Number(overrides.hierarchyLevel)))
    ? (tiers.length > 0 ? Math.min(Math.max(Number(overrides.hierarchyLevel), 0), tiers.length - 1) : Number(overrides.hierarchyLevel))
    : (Number.isFinite(Number(mapping.indentTierIndex))
      ? Number(mapping.indentTierIndex)
      : (hierarchyLevel !== null && tiers.length > 0 ? Math.min(Math.max(hierarchyLevel, 0), tiers.length - 1) : null));

  const tierA = (Number.isFinite(Number(overrides.tierAOverride)) && Number(overrides.tierAOverride) > 0)
    ? Number(overrides.tierAOverride)
    : Number(typo.tabStops?.tierA);
  const isOutlineContext = overrides.isOutline !== undefined ? Boolean(overrides.isOutline) : (overrides.gridType === 'full_width');
  const hasSeqParent = overrides.hasSequencedParent !== false;
  const stepDxa = Number(policy.indentStepDxa);
  const rawBaseFontSz = Number(typo.labelFontSize || typo.valueFontSize);
  const dynamicTwoCharDxa = Number.isFinite(rawBaseFontSz) && rawBaseFontSz > 0 ? Math.round(rawBaseFontSz * 10 * 2) : 0;
  const safeStepDxa = (Number.isFinite(stepDxa) && stepDxa > 0) ? stepDxa : dynamicTwoCharDxa;

  let indentDxa = (roleKey === 'SEQUENCED_LABEL' && Number.isFinite(Number(overrides.hierarchyLevel)) && tierIndex !== null && Number.isFinite(Number(tiers[tierIndex])))
    ? Number(tiers[tierIndex])
    : (Number.isFinite(Number(directProto?.indentDxa))
      ? Number(directProto.indentDxa)
      : (tierIndex !== null && Number.isFinite(Number(tiers[tierIndex])) ? Number(tiers[tierIndex]) : null));
  if (roleKey === 'SEQUENCED_LABEL' && Number.isFinite(tierA) && tierA > 0) {
    if (!Number.isFinite(indentDxa) || indentDxa <= 0 || Number(hierarchyLevel || 0) <= 1) {
      indentDxa = tierA;
    }
  } else if (roleKey === 'PARENT_LABEL' && isOutlineContext) {
    indentDxa = 0;
  } else if (roleKey === 'SUB_LABEL' && overrides.isPureFullWidthUnsequenced) {
    // 纯单列无序号容器：无序号/分栏基准可对齐，子标签顶格 0 dxa（保留加粗）
    indentDxa = 0;
  } else if (roleKey === 'SUB_LABEL' && (Number.isFinite(tierA) && tierA > 0 || isOutlineContext)) {
    // 分列表格 (kv): 二级标签与一级标签正文首字垂直齐平 (tierA)
    // 通栏大纲 (full_width): 有序号父级时相对 tierA 右缩 indentStepDxa；无序号父级（父级在 0）时右缩 indentStepDxa
    if (isOutlineContext) {
      const lvl = Number.isFinite(hierarchyLevel) && hierarchyLevel >= 1 ? hierarchyLevel : 1;
      indentDxa = hasSeqParent && Number.isFinite(tierA) && tierA > 0 ? (tierA + lvl * safeStepDxa) : (lvl * safeStepDxa);
    } else {
      indentDxa = tierA;
    }
  } else if (roleKey === 'VALUE_LINE' && (isOutlineContext || !directProto)) {
    const baseAnchor = hasSeqParent
      ? ((Number.isFinite(tierA) && tierA > 0) ? tierA : Number(roles.SUB_LABEL?.indentDxa ?? roles.CHILD_LABEL?.indentDxa ?? tiers[1] ?? 0))
      : 0;
    // 通栏三级及更深值行：按 hierarchyLevel 与格宽上限动态缩放，zero depth=5 hardcoding
    if (hierarchyLevel === 0) {
      indentDxa = 0;
    } else if (!isOutlineContext) {
      indentDxa = baseAnchor + safeStepDxa * 2;
    } else {
      const maxDepthCfg = Number(policy?.maxOutlineDepth ?? overrides?.maxOutlineDepth ?? 0);
      const rawEffDepth = hasSeqParent
        ? Math.max(Number.isFinite(hierarchyLevel) ? hierarchyLevel : 2, 2)
        : Math.max(Number.isFinite(hierarchyLevel) ? hierarchyLevel : 1, 1);
      const boundedDepth = maxDepthCfg > 0 ? Math.min(rawEffDepth, maxDepthCfg) : rawEffDepth;
      const cellWidthLimit = Number(policy?.colWidthDxa ?? overrides?.colWidthDxa ?? typo.colWidthDxa ?? 0);
      const rawIndent = baseAnchor + safeStepDxa * boundedDepth;
      indentDxa = cellWidthLimit > 1200 ? Math.min(rawIndent, Math.max(baseAnchor + safeStepDxa, cellWidthLimit - 1200)) : rawIndent;
    }
  }

  let hangingDxa = Number.isFinite(Number(directProto?.hangingDxa)) ? Number(directProto.hangingDxa) : null;
  if (roleKey === 'SEQUENCED_LABEL') {
    hangingDxa = Number.isFinite(indentDxa) && indentDxa > 0 ? indentDxa : (hangingDxa ?? 0);
  } else if (roleKey === 'PARENT_LABEL' || roleKey === 'SUB_LABEL' || roleKey === 'VALUE_LINE') {
    hangingDxa = 0;
  }

  const isLabelRole = roleKey === 'SECTION_HEADER'
    || roleKey === 'TABLE_HEADER'
    || roleKey === 'PARENT_LABEL'
    || roleKey === 'SEQUENCED_LABEL'
    || roleKey === 'SUB_LABEL';

  const boldLabel = overrides.boldLabel !== undefined
    ? Boolean(overrides.boldLabel)
    : (mapping.boldLabel !== undefined ? Boolean(mapping.boldLabel) : (directProto?.bold !== undefined ? Boolean(directProto.bold) : null));
  const boldValue = overrides.boldValue !== undefined
    ? Boolean(overrides.boldValue)
    : (mapping.boldValue !== undefined ? Boolean(mapping.boldValue) : (directProto?.bold !== undefined && !isLabelRole ? Boolean(directProto.bold) : null));
  const expectedBold = isLabelRole ? boldLabel : boldValue;

  const fontRefProto = directProto || typoFallbackProto;
  const resolvedFontSize = fontRefProto?.sz ?? (isLabelRole ? typo.labelFontSize : typo.valueFontSize) ?? null;
  const parsedLabelSz = Number(resolvedFontSize ?? typo.labelFontSize ?? typo.valueFontSize);
  const seqSpaceBeforeDxa = ((roleKey === 'SEQUENCED_LABEL' || roleKey === 'PARENT_LABEL') && isOutlineContext)
    ? (policy.spaceBeforeDxa !== undefined && policy.spaceBeforeDxa !== null
      ? Number(policy.spaceBeforeDxa)
      : (Number.isFinite(parsedLabelSz) && parsedLabelSz > 0 ? Math.round(parsedLabelSz * 10) : null))
    : null;

  const roleAlignDefaults = policy.roleAlignDefaults || typo.roleAlignDefaults || null;

  return {
    roleKey,
    gridType: overrides.gridType || ROLE_GRID_TYPE_MAP[roleKey] || null,
    hierarchyLevel,
    indentTierIndex: tierIndex,
    indentDxa,
    hangingDxa,
    spaceBeforeDxa: seqSpaceBeforeDxa,
    seqSeparator: mapping.seqSeparator ?? directProto?.separator ?? policy.seqSeparator ?? null,
    seqFontFamily: typo.seqFontFamily ?? fontRefProto?.font ?? typo.fontFamily ?? null,
    seqAsciiFontFamily: typo.seqAsciiFontFamily ?? fontRefProto?.asciiFont ?? typo.asciiFontFamily ?? null,
    seqFontSize: typo.seqFontSize ?? typo.valueFontSize ?? null,
    seqBold: typo.seqBold ?? true,
    tabStops: typo.tabStops || null,
    boldLabel,
    boldValue,
    expectedBold,
    align: overrides.align ?? mapping.align ?? fontRefProto?.align ?? roleAlignDefaults?.[roleKey] ?? null,
    fontFamily: fontRefProto?.font ?? typo.fontFamily ?? null,
    fontSize: resolvedFontSize
  };
}

/**
 * 构建统一的分类标注节点 (UnifiedClassificationNode)
 */
export function buildUnifiedClassificationNode(rawNode = {}, topologyProfile = null, options = {}) {
  const roleAliases = options?.roleAliases
    || topologyProfile?.roleAliases
    || topologyProfile?.typography?.roleAliases
    || topologyProfile?.outlineAlignmentPolicy?.roleAliases
    || null;
  const rawRoleStr = rawNode.roleParamsKey || rawNode.role || rawNode.outlineRole;
  const fallbackRole = rawNode.gridType === 'migrated'
    ? 'MIGRATED'
    : (rawNode.gridType === 'multi_col' ? 'DATA_ROW' : 'VALUE_LINE');
  const roleKey = normalizeRoleKey(rawRoleStr, fallbackRole, roleAliases);
  const roleParam = resolveUnifiedRoleParam(topologyProfile, roleKey, {
    gridType: rawNode.gridType,
    hierarchyLevel: rawNode.hierarchyLevel,
    boldLabel: rawNode.boldLabel,
    boldValue: rawNode.boldValue,
    roleAliases
  });

  const nodeText = String(rawNode.text ?? collectAnyCellFirstText(rawNode));
  return {
    sectionNumber: rawNode.sectionNumber ?? null,
    rowIndex: rawNode.rowIndex ?? null,
    lineIndex: rawNode.lineIndex ?? null,
    ...(rawNode.seq !== undefined && rawNode.seq !== null && String(rawNode.seq).trim() !== ''
      ? { seq: String(rawNode.seq).trim() }
      : {}),
    gridType: roleParam.gridType,
    roleParamsKey: roleParam.roleKey,
    hierarchyLevel: roleParam.hierarchyLevel,
    boldLabel: roleParam.boldLabel,
    boldValue: roleParam.boldValue,
    text: nodeText,
    roleParam
  };
}

/**
 * 拓扑构建器 (Topology Construction):
 * 将识别层产出的 RawTemplateTopology 与 L1 user_governance_policies 合并为唯一真理源 EffectiveTopology，
 * 同时记录参数来源 (from_template vs overridden_by_policy)，确保新策略不破坏识别模块本身。
 */
export function buildEffectiveTopology(rawTopology = null, l1Policy = {}) {
  const base = rawTopology && typeof rawTopology === 'object' ? JSON.parse(JSON.stringify(rawTopology)) : {};
  const typo = base.typographyProfile || base.typography || {};
  const rawOutline = typo.outlineAlignmentPolicy || {};
  const l1OutlineDefaults = (l1Policy && typeof l1Policy === 'object' && l1Policy.outlinePolicyDefaults && typeof l1Policy.outlinePolicyDefaults === 'object')
    ? l1Policy.outlinePolicyDefaults
    : {};
  const policyOutline = (l1Policy && typeof l1Policy === 'object')
    ? { ...l1OutlineDefaults, ...(l1Policy.outlineAlignment || l1Policy) }
    : {};

  const hasPolicyFontSize = policyOutline.fontSize !== undefined && policyOutline.fontSize !== null && Number.isFinite(Number(policyOutline.fontSize));
  const rawFontSize = hasPolicyFontSize ? Number(policyOutline.fontSize) : (typo.valueFontSize ?? typo.labelFontSize ?? null);
  const fontSize = rawFontSize !== null && Number.isFinite(Number(rawFontSize)) ? Number(rawFontSize) : null;
  const rawTiers = Array.isArray(rawOutline.indentTiersDxa) ? rawOutline.indentTiersDxa.map(Number).filter(Number.isFinite) : [];
  const rawTabA = Number(typo.tabStops?.tierA);
  const safeTierA = (Number.isFinite(rawTabA) && rawTabA > 0) ? rawTabA : (rawTiers.find((v) => v > 0) ?? null);
  const rawTabB = Number(typo.tabStops?.tierB);
  const safeTierB = (Number.isFinite(rawTabB) && rawTabB > 0) ? rawTabB : (rawTiers.find((v) => safeTierA !== null && v > safeTierA) ?? null);

  const hasPolicyAlign = policyOutline.alignMode !== undefined;
  const hasPolicyFwAlign = policyOutline.fullWidthAlignMode !== undefined;
  const hasPolicyKvAlign = policyOutline.multiColKvAlignMode !== undefined;
  const hasPolicyStep = policyOutline.indentStepDxa !== undefined || policyOutline.indentStepChars !== undefined;
  const hasPolicyWrap = policyOutline.unwrapMultiLineValues !== undefined;

  const rawColWidth = policyOutline.colWidthDxa ?? base.geometryProfile?.standardTableWidthDxa ?? null;
  const colWidthDxa = rawColWidth !== null && Number.isFinite(Number(rawColWidth)) ? Number(rawColWidth) : null;
  const labelCharSz = Number(fontSize ?? typo.labelFontSize ?? typo.valueFontSize);
  const computedCharsStepDxa = (policyOutline.indentStepChars !== undefined && Number.isFinite(Number(policyOutline.indentStepChars)) && Number(policyOutline.indentStepChars) > 0 && Number.isFinite(labelCharSz) && labelCharSz > 0)
    ? Math.round(labelCharSz * 10 * Number(policyOutline.indentStepChars))
    : null;
  const rawIndentStep = policyOutline.indentStepDxa ?? computedCharsStepDxa ?? rawOutline.indentStepDxa ?? null;
  const indentStepDxa = rawIndentStep !== null && Number.isFinite(Number(rawIndentStep)) ? Number(rawIndentStep) : null;
  const alignMode = policyOutline.alignMode ?? rawOutline.alignMode ?? null;
  const multiColKvAlignMode = policyOutline.multiColKvAlignMode ?? rawOutline.multiColKvAlignMode ?? null;
  const fullWidthAlignMode = policyOutline.fullWidthAlignMode ?? rawOutline.fullWidthAlignMode ?? null;
  const unwrapMultiLineValues = policyOutline.unwrapMultiLineValues !== undefined
    ? Boolean(policyOutline.unwrapMultiLineValues)
    : (rawOutline.unwrapMultiLineValues !== undefined ? Boolean(rawOutline.unwrapMultiLineValues) : null);
  const lineCapacityChars = policyOutline.inlineValueWrapChars !== undefined
    ? Number(policyOutline.inlineValueWrapChars)
    : (rawOutline.lineCapacityChars !== undefined ? Number(rawOutline.lineCapacityChars) : null);

  const effectiveTiers = Array.isArray(policyOutline.indentTiersDxa) && policyOutline.indentTiersDxa.length > 0
    ? policyOutline.indentTiersDxa.map(Number).filter(Number.isFinite)
    : rawTiers;

  const maxOutlineDepthCfg = l1Policy?.paginationPolicy?.maxOutlineDepth
    ?? l1Policy?.governanceGuards?.maxOutlineDepth
    ?? policyOutline.maxOutlineDepth
    ?? rawOutline.maxOutlineDepth;
  const effectiveOutline = {
    ...rawOutline,
    ...(policyOutline.fullWidthAlign !== undefined ? { fullWidthAlign: policyOutline.fullWidthAlign } : {}),
    ...(policyOutline.seqSeparator !== undefined ? { seqSeparator: policyOutline.seqSeparator } : {}),
    ...(alignMode !== null ? { alignMode } : {}),
    ...(multiColKvAlignMode !== null ? { multiColKvAlignMode } : {}),
    ...(fullWidthAlignMode !== null ? { fullWidthAlignMode } : {}),
    ...(safeTierA !== null ? { labelTextAnchorDxa: safeTierA } : {}),
    ...(policyOutline.subLabelAlignWithParentTextStart !== undefined || rawOutline.subLabelAlignWithParentTextStart !== undefined
      ? {
          subLabelAlignWithParentTextStart: policyOutline.subLabelAlignWithParentTextStart !== undefined
            ? Boolean(policyOutline.subLabelAlignWithParentTextStart)
            : Boolean(rawOutline.subLabelAlignWithParentTextStart)
        }
      : {}),
    ...(unwrapMultiLineValues !== null ? { unwrapMultiLineValues } : {}),
    ...(indentStepDxa !== null ? { indentStepDxa } : {}),
    ...(effectiveTiers.length > 0 ? { indentTiersDxa: effectiveTiers } : {}),
    ...(colWidthDxa !== null ? { colWidthDxa } : {}),
    ...(fontSize !== null ? { fontSize } : {}),
    ...(lineCapacityChars !== null && Number.isFinite(lineCapacityChars) ? { lineCapacityChars } : {}),
    ...(maxOutlineDepthCfg !== undefined && maxOutlineDepthCfg !== null ? { maxOutlineDepth: Number(maxOutlineDepthCfg) } : {}),
    ...(l1Policy?.paginationPolicy?.outlineContainerVAlign || l1Policy?.governanceGuards?.outlineContainerVAlign || rawOutline.outlineContainerVAlign
      ? {
          outlineContainerVAlign:
            l1Policy?.paginationPolicy?.outlineContainerVAlign
            || l1Policy?.governanceGuards?.outlineContainerVAlign
            || rawOutline.outlineContainerVAlign
        }
      : { outlineContainerVAlign: 'top' }),
    provenance: {
      fontSize: hasPolicyFontSize ? 'overridden_by_policy' : ((typo.valueFontSize ?? typo.labelFontSize) !== undefined ? 'from_template' : 'unset'),
      alignMode: hasPolicyAlign ? 'overridden_by_policy' : (rawOutline.alignMode !== undefined ? 'from_template' : 'unset'),
      multiColKvAlignMode: hasPolicyKvAlign ? 'overridden_by_policy' : (rawOutline.multiColKvAlignMode !== undefined ? 'from_template' : 'unset'),
      fullWidthAlignMode: hasPolicyFwAlign ? 'overridden_by_policy' : (rawOutline.fullWidthAlignMode !== undefined ? 'from_template' : 'unset'),
      indentStepDxa: hasPolicyStep ? 'overridden_by_policy' : (rawOutline.indentStepDxa !== undefined ? 'from_template' : 'unset'),
      unwrapMultiLineValues: hasPolicyWrap ? 'overridden_by_policy' : (rawOutline.unwrapMultiLineValues !== undefined ? 'from_template' : 'unset'),
      tierA: (Number.isFinite(rawTabA) && rawTabA > 0) ? 'from_template' : 'unset'
    }
  };

  const preserveRolesCfg = Array.isArray(policyOutline.preserveFontSizeRoles)
    ? policyOutline.preserveFontSizeRoles
    : (Array.isArray(l1Policy?.preserveFontSizeRoles) ? l1Policy.preserveFontSizeRoles : []);
  const roleAliases = (l1Policy?.roleAliases && typeof l1Policy.roleAliases === 'object')
    ? l1Policy.roleAliases
    : (rawTopology?.roleAliases || null);
  const preserveFontSizeSet = new Set(preserveRolesCfg.map((r) => normalizeRoleKey(r, r, roleAliases)));
  const mergedFontMetrics = l1Policy?.fontMetrics || policyOutline.fontMetrics || typo.fontMetrics || null;
  const mergedRoleAlignDefaults = l1Policy?.roleAlignDefaults || policyOutline.roleAlignDefaults || typo.roleAlignDefaults || null;

  const mergedRoles = typo.roles && typeof typo.roles === 'object'
    ? Object.fromEntries(
        Object.entries(typo.roles).map(([rk, rv]) => {
          if (!rv || typeof rv !== 'object') return [rk, rv];
          const preserveRoleSz = Boolean(rv.preserveFontSize || rv.isBannerHeader || preserveFontSizeSet.has(rk));
          return [
            rk,
            {
              ...rv,
              ...(policyOutline.fontFamily ? { font: policyOutline.fontFamily, asciiFont: policyOutline.fontFamily } : {}),
              ...(!preserveRoleSz && hasPolicyFontSize ? { sz: String(fontSize) } : {})
            }
          ];
        })
      )
    : typo.roles;

  const mergedTabStops = (safeTierA !== null || safeTierB !== null || mergedFontMetrics)
    ? {
        ...(typo.tabStops || {}),
        ...(safeTierA !== null ? { tierA: safeTierA } : {}),
        ...(safeTierB !== null ? { tierB: safeTierB } : {}),
        ...(mergedFontMetrics ? { fontMetrics: mergedFontMetrics } : {})
      }
    : typo.tabStops;

  const mergedOutlineFinal = {
    ...effectiveOutline,
    ...(mergedRoleAlignDefaults ? { roleAlignDefaults: mergedRoleAlignDefaults } : {})
  };

  const mergedTypo = {
    ...typo,
    ...(roleAliases ? { roleAliases } : {}),
    ...(policyOutline.seqSeparator !== undefined ? { seqSeparator: policyOutline.seqSeparator } : {}),
    ...(policyOutline.fontFamily ? {
      fontFamily: policyOutline.fontFamily,
      asciiFontFamily: policyOutline.fontFamily,
      headerFontFamily: policyOutline.fontFamily,
      headerAsciiFontFamily: policyOutline.fontFamily,
      seqFontFamily: policyOutline.fontFamily,
      seqAsciiFontFamily: policyOutline.fontFamily
    } : {}),
    ...(hasPolicyFontSize ? {
      labelFontSize: String(fontSize),
      valueFontSize: String(fontSize),
      seqFontSize: String(fontSize)
    } : {}),
    ...(mergedFontMetrics ? { fontMetrics: mergedFontMetrics } : {}),
    ...(mergedRoleAlignDefaults ? { roleAlignDefaults: mergedRoleAlignDefaults } : {}),
    ...(mergedRoles ? { roles: mergedRoles } : {}),
    ...(mergedTabStops ? { tabStops: mergedTabStops } : {}),
    outlineAlignmentPolicy: mergedOutlineFinal
  };

  return {
    ...base,
    ...(roleAliases ? { roleAliases } : {}),
    typography: mergedTypo,
    typographyProfile: mergedTypo,
    effectiveOutlinePolicy: mergedOutlineFinal
  };
}

/**
 * Pure structural OOXML row-role classifier shared between editor and mechanical audit (SSOT).
 */
export function resolvePhysicalRowRoleKey({
  cells = [],
  isMultiColHeader = false,
  isMultiColData = false,
  firstCellText = ''
} = {}) {
  if (isMultiColHeader) return 'TABLE_HEADER';
  if (isMultiColData) return 'DATA_ROW';
  if (!Array.isArray(cells) || cells.length <= 1) return 'EXPLANATION';
  const trimmed = String(firstCellText || '').trim();
  return /^\d+\.\d+/.test(trimmed) ? 'SEQUENCED_LABEL' : 'CHILD_LABEL';
}

function sectionHasSequencedParent(sec) {
  return (sec?.rows || []).some((r) =>
    (r.cells || []).some((cl) =>
      (cl?.styleProto?.paragraphs || []).some((p) => /^\d+(?:\.\d+)+(?:\s+|(?=[A-Za-z\u4e00-\u9fff]))/.test(String(p?.text || '').trim()))
    )
  );
}

/**
 * Shared SSOT outline indent ladder calculator (consumed by topology & classification audits).
 */
export function resolveOutlineAllowedIndents({
  sections = [],
  typographyProfile = {},
  effectiveOutlinePolicy = null,
  initialIndents = []
} = {}) {
  const allowed = new Set(
    (Array.isArray(initialIndents) ? initialIndents : []).map(Number).filter(Number.isFinite)
  );
  const stepDxa = Number(typographyProfile?.outlineAlignmentPolicy?.indentStepDxa || 0);
  const tierABase = Number(typographyProfile?.tabStops?.tierA);
  const secList = Array.isArray(sections) ? sections : [];
  let observedMaxDepth = 0;
  for (const sec of secList) {
    for (const it of (sec?.items || [])) {
      const lvl = Number(it?.hierarchyLevel);
      if (Number.isFinite(lvl) && lvl > observedMaxDepth) observedMaxDepth = lvl;
      for (const ln of (it?.lines || [])) {
        const subLvl = Number(ln?.hierarchyLevel);
        if (Number.isFinite(subLvl) && subLvl > observedMaxDepth) observedMaxDepth = subLvl;
      }
    }
    for (const row of (sec?.rows || [])) {
      for (const cl of (row?.cells || [])) {
        for (const p of (cl?.styleProto?.paragraphs || [])) {
          const pLvl = Number(p?.hierarchyLevel);
          if (Number.isFinite(pLvl) && pLvl > observedMaxDepth) observedMaxDepth = pLvl;
        }
      }
    }
  }
  const tierCount = Array.isArray(typographyProfile?.outlineAlignmentPolicy?.indentTiersDxa)
    ? typographyProfile.outlineAlignmentPolicy.indentTiersDxa.length
    : (Array.isArray(typographyProfile?.tiers) ? typographyProfile.tiers.length : 0);
  const configuredDepth = Number(typographyProfile?.outlineAlignmentPolicy?.maxOutlineDepth || effectiveOutlinePolicy?.maxOutlineDepth || 0);
  const maxDepth = Math.max(2, configuredDepth > 0 ? configuredDepth : Math.max(observedMaxDepth, tierCount));
  if (stepDxa <= 0) {
    return Array.from(allowed).sort((a, b) => a - b);
  }
  if (secList.length > 0) {
    for (const sec of secList) {
      if (sectionHasSequencedParent(sec) && Number.isFinite(tierABase) && tierABase > 0) {
        allowed.add(tierABase);
        for (let d = 1; d <= maxDepth; d++) allowed.add(tierABase + stepDxa * d);
      } else {
        for (let d = 1; d <= maxDepth; d++) allowed.add(stepDxa * d);
      }
    }
  } else {
    for (let d = 1; d <= maxDepth; d++) {
      if (Number.isFinite(tierABase) && tierABase > 0) {
        allowed.add(tierABase + stepDxa * d);
      } else {
        allowed.add(stepDxa * d);
      }
    }
  }
  return Array.from(allowed).sort((a, b) => a - b);
}
