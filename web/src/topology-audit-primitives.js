/**
 * Pure L2 Audit Baseline Projection & Capability-Bounded Conformance Primitives
 *
 * Isolates mechanical audit projection (EffectiveTopology + L1 userPolicy + OOXML
 * writer SSOT invariants) from runtime DOCX writer topologies so auditing never
 * mutates document output (`git diff == 0` on runtime writers) and never reports
 * false-positive drift against pre-policy or pre-normalized template artifacts.
 *
 * Strictly zero business literals, zero section numbers, zero font names, zero DB imports.
 */

import { buildEffectiveTopology, normalizeRoleKey } from './topology-classification-schema.js';
import { resolveRuntimeTableBorderPolicy, isExplicitVisibleBorder } from './topology-border-primitives.js';
import { resolveSectionGridStrategy } from './topology-matcher.js';

// ECMA-376 WML unit invariant (Category 4): 4 eighths-of-a-point = 0.5pt standard grid border
const OOXML_STANDARD_BORDER_SZ_EIGHTHS = 4;

const BODY_ROLE_KEYS = Object.freeze([
  'SEQUENCED_LABEL',
  'CHILD_LABEL',
  'SUB_LABEL',
  'VALUE',
  'VALUE_LINE',
  'EXPLANATION',
  'DATA_ROW',
  'TABLE_HEADER'
]);

// Table-driven structural role normalization rules (pure ECMA-376 OOXML role behaviors)
const ROLE_PROTOTYPE_RULES = Object.freeze({
  SECTION_HEADER: {
    isBannerHeader: true,
    lockHeaderVAlignCenter: true,
    keepNextInvariant: true
  },
  TABLE_HEADER: {
    lockGridCenter: true
  },
  DATA_ROW: {
    lockGridCenter: true
  },
  SEQUENCED_LABEL: {
    kvVAlignToCenter: true,
    keepSeqSeparator: true
  },
  CHILD_LABEL: {
    kvVAlignToCenter: true
  },
  SUB_LABEL: {
    kvVAlignToCenter: true
  },
  VALUE: {
    kvVAlignToCenter: true,
    delegatedRowHeight: true
  },
  VALUE_LINE: {
    delegatedRowHeight: true
  }
});

const JUSTIFY_MODES = new Set(['both', 'distribute']);
const ARTIFACT_PROTO_STRIP_KEYS = new Set(['cantSplit', 'widthTwips', 'shadingFill', 'u', 'keepLines', 'hasMixedRuns']);

function getEffectiveTypoSource(topology = null) {
  return topology?.typographyProfile || topology?.typography || {};
}

function normalizeUserPolicyForTopology(userPolicy = null) {
  if (!userPolicy || typeof userPolicy !== 'object') return userPolicy;
  const flatTypo = userPolicy.typography && typeof userPolicy.typography === 'object' ? userPolicy.typography : {};
  const outlineSrc = userPolicy.outlineAlignment && typeof userPolicy.outlineAlignment === 'object' ? userPolicy.outlineAlignment : {};
  const fontFamily = outlineSrc.fontFamily ?? flatTypo.fontFamily ?? userPolicy.fontFamily;
  const fontSize = outlineSrc.fontSize ?? flatTypo.fontSize ?? userPolicy.fontSize;
  const lineSpacing = outlineSrc.lineSpacing ?? flatTypo.lineSpacing ?? userPolicy.lineSpacing;
  const lineRule = outlineSrc.lineRule ?? flatTypo.lineRule ?? userPolicy.lineRule;
  const mergedOutline = {
    ...outlineSrc,
    ...(fontFamily !== undefined ? { fontFamily } : {}),
    ...(fontSize !== undefined ? { fontSize } : {}),
    ...(lineSpacing !== undefined ? { lineSpacing } : {}),
    ...(lineRule !== undefined ? { lineRule } : {})
  };
  return Object.keys(mergedOutline).length > 0
    ? { ...userPolicy, outlineAlignment: mergedOutline }
    : userPolicy;
}

/**
 * Elect modal line spacing across body role prototypes and anchor dominance checks
 * against the primary body role (`VALUE`) rather than fixed decimal thresholds.
 */
export function electModalBodyLineSpacing(stylePrototypes = null, docDefaults = null) {
  const protos = stylePrototypes && typeof stylePrototypes === 'object' ? stylePrototypes : {};
  const counts = new Map();

  for (const rk of BODY_ROLE_KEYS) {
    const ls = Number(protos[rk]?.lineSpacing || 0);
    if (!Number.isFinite(ls) || ls <= 0) continue;
    const lr = protos[rk]?.lineRule || docDefaults?.lineRule || 'auto';
    const existing = counts.get(ls) || { count: 0, lineSpacing: ls, ruleCounts: new Map() };
    existing.count += 1;
    existing.ruleCounts.set(lr, (existing.ruleCounts.get(lr) || 0) + 1);
    counts.set(ls, existing);
  }

  if (counts.size === 0) {
    const defLs = Number(docDefaults?.lineSpacing || 0);
    return {
      lineSpacing: Number.isFinite(defLs) && defLs > 0 ? defLs : null,
      lineRule: docDefaults?.lineRule || null,
      winnerCount: 0,
      valueRoleLs: null,
      counts
    };
  }

  const ranked = Array.from(counts.values()).sort((a, b) => b.count - a.count || b.lineSpacing - a.lineSpacing);
  const winner = ranked[0];
  const topRule = Array.from(winner.ruleCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
  const rawValLs = Number(protos.VALUE?.lineSpacing || 0);
  return {
    lineSpacing: winner.lineSpacing,
    lineRule: topRule,
    winnerCount: winner.count,
    valueRoleLs: Number.isFinite(rawValLs) && rawValLs > 0 ? rawValLs : winner.lineSpacing,
    counts
  };
}

/**
 * Elect modal vertical cell alignment across body/KV role prototypes.
 * Returns null when prototypes omit vAlign metadata altogether.
 */
export function electModalBodyVAlign(stylePrototypes = null) {
  const protos = stylePrototypes && typeof stylePrototypes === 'object' ? stylePrototypes : {};
  const counts = new Map();
  for (const rk of BODY_ROLE_KEYS) {
    const va = protos[rk]?.vAlign;
    if (!va || typeof va !== 'string') continue;
    counts.set(va, (counts.get(va) || 0) + 1);
  }
  if (counts.size === 0) return null;
  return Array.from(counts.entries()).sort((a, b) => b[1] - a[1])[0][0];
}

/**
 * Project L1 policy typography overrides and canonical OOXML writer invariants
 * onto an immutable clone of stylePrototypes for audit comparison only.
 */
export function projectAuditRolePrototypes(targetTopology = null, userPolicy = null) {
  const rawProtos = targetTopology?.stylePrototypes;
  if (!rawProtos || typeof rawProtos !== 'object') return rawProtos;

  const normPolicy = normalizeUserPolicyForTopology(userPolicy);
  const typo = getEffectiveTypoSource(targetTopology);
  const typoRoles = typo.roles && typeof typo.roles === 'object' ? typo.roles : {};
  const outlinePolicy = targetTopology?.effectiveOutlinePolicy || typo.outlineAlignmentPolicy || {};
  const policyOutlineCfg = normPolicy?.outlineAlignment || {};
  const policyFont = policyOutlineCfg.fontFamily ?? outlinePolicy.fontFamily ?? null;
  const policyFontSize = policyOutlineCfg.fontSize !== undefined && policyOutlineCfg.fontSize !== null
    ? Number(policyOutlineCfg.fontSize)
    : null;
  const policyLineSpacing = policyOutlineCfg.lineSpacing !== undefined && policyOutlineCfg.lineSpacing !== null
    ? Number(policyOutlineCfg.lineSpacing)
    : null;
  const policyLineRule = policyOutlineCfg.lineRule ?? null;

  const modalSpacing = electModalBodyLineSpacing(rawProtos, targetTopology?.docDefaults);
  const modalVAlign = electModalBodyVAlign(rawProtos);
  const fullWidthAlign = outlinePolicy.fullWidthAlign ?? policyOutlineCfg.fullWidthAlign ?? 'left';
  const seqSeparator = outlinePolicy.seqSeparator ?? typo.seqSeparator ?? '\t';

  const projected = {};
  for (const [rk, rawProto] of Object.entries(rawProtos)) {
    if (!rawProto || typeof rawProto !== 'object') continue;
    const rule = ROLE_PROTOTYPE_RULES[rk] || {};
    const isHdr = Boolean(rule.isBannerHeader);
    const mergedRole = typoRoles[rk] || null;
    const next = { ...rawProto };

    const targetFont = isHdr
      ? (policyFont || mergedRole?.font || typo.headerFontFamily || rawProto.font)
      : (policyFont || mergedRole?.font || rawProto.font);
    const targetAsciiFont = isHdr
      ? (policyFont || mergedRole?.asciiFont || typo.headerAsciiFontFamily || typo.headerFontFamily || rawProto.asciiFont || targetFont)
      : (policyFont || mergedRole?.asciiFont || rawProto.asciiFont || targetFont);

    if (rawProto.font !== undefined && targetFont) next.font = targetFont;
    if (rawProto.asciiFont !== undefined && targetAsciiFont) next.asciiFont = targetAsciiFont;
    if (rawProto.hAnsiFont !== undefined && (targetAsciiFont || targetFont)) {
      next.hAnsiFont = targetAsciiFont || targetFont;
    }
    if (rawProto.csFont !== undefined && (targetAsciiFont || targetFont)) {
      next.csFont = targetAsciiFont || targetFont;
    }

    const effectivePolicyOrMergedSz = (!isHdr && policyFontSize !== null && Number.isFinite(policyFontSize))
      ? String(policyFontSize)
      : (!isHdr && mergedRole?.sz ? String(mergedRole.sz) : null);
    const targetSz = effectivePolicyOrMergedSz
      || (rawProto.sz !== undefined && rawProto.sz !== null ? String(rawProto.sz) : undefined);

    if (rawProto.sz !== undefined && targetSz) next.sz = targetSz;
    if (rawProto.szCs !== undefined && targetSz) next.szCs = String(targetSz);
    if (rawProto.bCs !== undefined && rawProto.bold !== undefined) {
      next.bCs = Boolean(rawProto.bold);
    }

    if (rule.lockHeaderVAlignCenter && rawProto.vAlign !== undefined && rawProto.vAlign !== null) {
      next.vAlign = 'center';
    } else if (rule.lockGridCenter) {
      if (rawProto.align !== undefined && rawProto.align !== null) next.align = 'center';
      if (rawProto.vAlign !== undefined && rawProto.vAlign !== null) next.vAlign = 'center';
    } else {
      if (rawProto.align && JUSTIFY_MODES.has(String(rawProto.align).toLowerCase())) {
        next.align = fullWidthAlign === 'center' ? 'center' : 'left';
      }
      // Lock 2-col KV vAlign to modal center only for KV-aligned roles, leaving 1-col EXPLANATION untouched
      if (rule.kvVAlignToCenter && rawProto.vAlign === 'top' && modalVAlign === 'center') {
        next.vAlign = 'center';
      }
    }

    if (rule.keepSeqSeparator && rawProto.separator !== undefined && seqSeparator === '\t') {
      next.separator = 'tab';
    }

    const rawLs = Number(rawProto.lineSpacing || 0);
    const rawLsCount = modalSpacing.counts.get(rawLs)?.count || 0;
    if (!isHdr && policyLineSpacing !== null && Number.isFinite(policyLineSpacing) && rawProto.lineSpacing !== undefined) {
      next.lineSpacing = policyLineSpacing;
      if (rawProto.lineRule !== undefined && policyLineRule) next.lineRule = policyLineRule;
    } else if (
      modalSpacing.lineSpacing
      && modalSpacing.lineSpacing === modalSpacing.valueRoleLs
      && modalSpacing.winnerCount > rawLsCount
      && Number.isFinite(rawLs)
      && rawLs > 0
      && rawLs < modalSpacing.lineSpacing
    ) {
      next.lineSpacing = modalSpacing.lineSpacing;
      if (rawProto.lineRule !== undefined && modalSpacing.lineRule) {
        next.lineRule = modalSpacing.lineRule;
      }
    }

    projected[rk] = next;
  }
  return projected;
}

/**
 * Strip non-structural per-sample artifacts from stylePrototypes before role equality audit
 * while keeping core font, size, szCs, unbold bCs, bold, and alignment invariants strict.
 */
export function sanitizeAuditRolePrototypes(protos = null) {
  if (!protos || typeof protos !== 'object') return protos;
  const out = {};
  for (const [rk, proto] of Object.entries(protos)) {
    if (!proto || typeof proto !== 'object') continue;
    const rule = ROLE_PROTOTYPE_RULES[rk] || {};
    const rest = { ...proto };
    for (const k of ARTIFACT_PROTO_STRIP_KEYS) delete rest[k];
    // CTL bCs flag varies asymmetrically on CJK bold headings/labels, but must stay strict when bold=false
    if (Boolean(rest.bold)) {
      delete rest.bCs;
    }
    if (!rule.keepNextInvariant) {
      delete rest.keepNext;
    }
    if (!rule.keepSeqSeparator) {
      delete rest.separator;
    }
    if (rule.delegatedRowHeight) {
      delete rest.rowHeightDxa;
    }
    out[rk] = rest;
  }
  return out;
}

/**
 * Build an immutable EffectiveTopology audit benchmark via SSOT buildEffectiveTopology
 * without mutating caller inputs, projecting role prototypes cleanly for audit.
 */
export function projectAuditTargetTopology(targetTopology = null, userPolicy = null) {
  if (!targetTopology || typeof targetTopology !== 'object') return targetTopology;
  const normPolicy = normalizeUserPolicyForTopology(userPolicy);
  const effectiveBase = (normPolicy && typeof normPolicy === 'object' && Object.keys(normPolicy).length > 0)
    ? buildEffectiveTopology(targetTopology, normPolicy)
    : targetTopology;
  const projectedStyles = projectAuditRolePrototypes(effectiveBase, normPolicy);
  return {
    ...effectiveBase,
    ...(projectedStyles ? { stylePrototypes: projectedStyles } : {})
  };
}

function collectSectionContextItems(ctx2Structured = null, sectionNumber = null) {
  if (!ctx2Structured || sectionNumber === null || sectionNumber === undefined) {
    return { items: [], unifiedNodes: [] };
  }
  const items = Array.isArray(ctx2Structured?.sections?.[sectionNumber]?.items)
    ? ctx2Structured.sections[sectionNumber].items
    : [];
  const rawUnified = ctx2Structured?.unifiedNodes?.[sectionNumber]
    || ctx2Structured?.classificationSections?.[sectionNumber];
  const unifiedNodes = Array.isArray(rawUnified) ? rawUnified : [];
  return { items, unifiedNodes };
}

function isMultiColDataCellItem(item = null) {
  const rawRole = String(item?.role || item?.roleParamsKey || '').toUpperCase();
  const rk = normalizeRoleKey(rawRole);
  if (rk === 'TABLE_HEADER' || rk === 'SECTION_HEADER') return false;
  if (item?.cellsCn?.[1] || item?.cellsCn?.[2] || item?.cellsEn?.[1] || item?.cellsEn?.[2]) return true;
  const gt = String(item?.gridType || '').toLowerCase();
  const txt = String(item?.textCn || item?.textEn || '').trim();
  return gt === 'multi_col' && (rk === 'DATA_ROW' || txt.includes('|'));
}

function mapUnifiedNodeToGridItem(n = null) {
  if (!n || typeof n !== 'object') return null;
  const rawRole = String(n.roleParam?.roleKey || n.roleParamsKey || n.role || '').toUpperCase();
  const rk = normalizeRoleKey(rawRole);
  const gt = String(n.gridType || '').toLowerCase();

  if (gt === 'full_width' && n.lineIndex !== undefined && n.lineIndex !== null) {
    return { role: 'FULL_WIDTH_STRUCTURED', lineIndex: n.lineIndex };
  }
  if (gt === 'multi_col') {
    const cells = String(n.textCn || n.textEn || '').split('|').map((s) => s.trim());
    return { role: rk === 'TABLE_HEADER' ? 'TABLE_HEADER' : 'DATA_ROW', cellsCn: cells, gridType: 'multi_col' };
  }
  if (gt === 'kv' || Boolean(ROLE_PROTOTYPE_RULES[rk]?.kvVAlignToCenter)) {
    return {
      role: rk === 'SEQUENCED_LABEL' ? 'SEQ_LABEL' : rk,
      labelCn: n.textCn,
      labelEn: n.textEn,
      valueCn: n.valueCn || n.textCn
    };
  }
  if (gt === 'full_width' || rk === 'EXPLANATION') {
    return { role: 'EXPLANATION', textCn: n.textCn, textEn: n.textEn };
  }
  return null;
}

function normalizeGridItemsForStrategy(items = [], unifiedNodes = []) {
  if (items.length > 0) return items;
  return unifiedNodes.map(mapUnifiedNodeToGridItem).filter(Boolean);
}

function classifyOutputSectionCapabilities(outputSec = null) {
  const rows = Array.isArray(outputSec?.rows) ? outputSec.rows : [];
  const startIdx = outputSec?.hasExternalTitle ? 0 : 1;
  const bodyRows = rows.length > startIdx ? rows.slice(startIdx) : [];
  if (bodyRows.length === 0) {
    const colCnt = Number(outputSec?.columnCount || outputSec?.columnWidths?.length || 0);
    return {
      bodyRows,
      hasRowsMeta: false,
      hasMultiCol: colCnt >= 3,
      hasTwoCol: colCnt === 2,
      hasFullWidth: colCnt === 1,
      hasOutlineStructure: Boolean(Array.isArray(outputSec?.outlineLevels) && outputSec.outlineLevels.length >= 2)
    };
  }
  const hasMultiCol = bodyRows.some((r) => (r.cells?.length ?? r.cellsCount ?? 0) >= 3);
  const hasTwoCol = bodyRows.some((r) => (r.cells?.length ?? r.cellsCount ?? 0) === 2);
  const hasFullWidth = bodyRows.some((r) => (r.cells?.length ?? r.cellsCount ?? 0) === 1);
  const allSingleCol = bodyRows.every((r) => (r.cells?.length ?? r.cellsCount ?? 0) === 1);
  const hasMultiParaCells = allSingleCol && bodyRows.some((r) =>
    (r.cells?.[0]?.styleProto?.paragraphsCount ?? r.cells?.[0]?.styleProto?.paragraphs?.length ?? 0) > 1
  );
  const hasOutlineLevels = Array.isArray(outputSec?.outlineLevels) && outputSec.outlineLevels.length >= 2;
  // Require verifiable structural outline geometry (never trust outputSec.layoutType self-claim alone)
  return {
    bodyRows,
    hasRowsMeta: true,
    hasMultiCol,
    hasTwoCol,
    hasFullWidth,
    hasOutlineStructure: Boolean(allSingleCol && hasMultiParaCells && hasOutlineLevels)
  };
}

/**
 * Resolve capability-bounded expected section layoutType and SSOT borders (with
 * upstream Context 2 authority, HYBRID writer parity, solid perimeter box, and none-sz symmetry).
 */
export function resolveAuditSectionExpectation({
  targetSec = null,
  outputSec = null,
  targetTopology = null,
  ctx2Structured = null
} = {}) {
  if (!targetSec || typeof targetSec !== 'object') {
    return { expectedLayoutType: null, expectedBorders: null, hasSemanticOutline: false };
  }

  const sNum = targetSec.sectionNumber;
  const { items, unifiedNodes } = collectSectionContextItems(ctx2Structured, sNum);
  const strategyItems = normalizeGridItemsForStrategy(items, unifiedNodes);
  const hasC2Items = strategyItems.length > 0;
  const c2HasMultiColData = strategyItems.some((it) => isMultiColDataCellItem(it));
  const c2HasOutline = strategyItems.some((it) => it.role === 'FULL_WIDTH_STRUCTURED');
  const tCaps = targetSec.capabilities || {};
  const obs = classifyOutputSectionCapabilities(outputSec);

  const canFullWidth = Boolean(
    tCaps.hasFullWidthRows
    || tCaps.isFullWidthOutline
    || targetSec.layoutType === 'FULL_WIDTH_OUTLINE'
    || targetSec.layoutType === 'FULL_WIDTH_EXPLANATION'
    || targetSec.layoutType === 'HYBRID'
  );
  const isTargetNativeOutline = Boolean(
    targetSec.layoutType === 'FULL_WIDTH_OUTLINE' || tCaps.isFullWidthOutline
  );
  // Without upstream Context 2 outline authority, target MUST explicitly support full-width rows
  const hasOutlineEvidence = Boolean(
    isTargetNativeOutline
    || c2HasOutline
    || (!hasC2Items && canFullWidth && !tCaps.hasExplicitInnerRowBorders && targetTopology?.effectiveOutlinePolicy && obs.hasOutlineStructure)
  );

  let expectedLayoutType = targetSec.layoutType || null;
  if (hasC2Items) {
    expectedLayoutType = resolveSectionGridStrategy({ tplSec: targetSec, c2Items: strategyItems });
    if (
      !c2HasMultiColData
      && outputSec?.layoutType
      && outputSec.layoutType !== expectedLayoutType
      && obs.hasRowsMeta
      && !obs.hasMultiCol
    ) {
      const canTwoCol = Boolean(tCaps.hasTwoColKv || targetSec.layoutType === 'KV_TWO_COL' || targetSec.layoutType === 'HYBRID');
      const withinSubCaps = (!obs.hasTwoCol || canTwoCol) && (!obs.hasFullWidth || canFullWidth);
      const legalSubMode = (outputSec.layoutType === 'HYBRID' && obs.hasTwoCol && obs.hasFullWidth)
        || (outputSec.layoutType === 'KV_TWO_COL' && obs.hasTwoCol && !obs.hasFullWidth)
        || (outputSec.layoutType === 'FULL_WIDTH_EXPLANATION' && obs.hasFullWidth && !obs.hasTwoCol && !isTargetNativeOutline && !c2HasOutline);
      if (withinSubCaps && legalSubMode) {
        expectedLayoutType = outputSec.layoutType;
      }
    }
  } else if (hasOutlineEvidence && !isTargetNativeOutline && canFullWidth && outputSec?.layoutType === 'FULL_WIDTH_OUTLINE') {
    expectedLayoutType = 'FULL_WIDTH_OUTLINE';
  } else if (
    outputSec?.layoutType
    && outputSec.layoutType !== expectedLayoutType
    && obs.hasRowsMeta
  ) {
    const canMulti = Boolean(tCaps.hasMultiColGrid || targetSec.layoutType === 'MULTI_COL_GRID' || targetSec.layoutType === 'HYBRID' || Number(targetSec.columnCount || 0) >= 3);
    const canTwoCol = Boolean(tCaps.hasTwoColKv || targetSec.layoutType === 'KV_TWO_COL' || targetSec.layoutType === 'HYBRID');
    const withinCapabilities = (!obs.hasMultiCol || canMulti) && (!obs.hasTwoCol || canTwoCol) && (!obs.hasFullWidth || canFullWidth);
    const nonEmptySubset = obs.hasMultiCol || obs.hasTwoCol || obs.hasFullWidth;
    const legalMode = (outputSec.layoutType === 'HYBRID' && obs.hasTwoCol && obs.hasFullWidth)
      || (outputSec.layoutType === 'KV_TWO_COL' && obs.hasTwoCol && !obs.hasMultiCol && !obs.hasFullWidth)
      || (outputSec.layoutType === 'FULL_WIDTH_EXPLANATION' && obs.hasFullWidth && !obs.hasMultiCol && !obs.hasTwoCol && !isTargetNativeOutline)
      || (outputSec.layoutType === 'FULL_WIDTH_OUTLINE' && hasOutlineEvidence && !tCaps.hasExplicitInnerRowBorders);
    if (withinCapabilities && nonEmptySubset && legalMode) {
      expectedLayoutType = outputSec.layoutType;
    }
  }

  // Mirror saveSession (template-editor.js:1259): pass un-coerced targetSec when bodyRows/HYBRID present
  const hasSemanticOutline = Boolean(
    expectedLayoutType === 'FULL_WIDTH_OUTLINE' || isTargetNativeOutline || c2HasOutline
  );
  const isOutlineOnlyAdaptedWithoutRows = expectedLayoutType === 'FULL_WIDTH_OUTLINE'
    && !isTargetNativeOutline
    && !tCaps.hasExplicitInnerRowBorders
    && obs.bodyRows.length === 0;
  const effTplSecForBorder = isOutlineOnlyAdaptedWithoutRows
    ? { ...targetSec, layoutType: 'FULL_WIDTH_OUTLINE', capabilities: { ...tCaps, isFullWidthOutline: true } }
    : targetSec;

  const stdInside = targetTopology?.geometryProfile?.standardInsideBorders || null;
  const {
    borderlessInnerCols: isExplicitBorderlessTarget,
    sectionInsideBorders: effectiveInside
  } = resolveRuntimeTableBorderPolicy({
    tplSec: effTplSecForBorder,
    bodyRows: obs.bodyRows,
    hasSemanticOutline,
    standardInsideBorders: stdInside
  });

  const expectedBorders = targetSec.borders ? { ...targetSec.borders } : null;
  if (expectedBorders) {
    for (const side of ['top', 'bottom', 'left', 'right']) {
      if (expectedBorders[side] && isExplicitVisibleBorder(expectedBorders[side])) {
        expectedBorders[side] = {
          ...expectedBorders[side],
          val: 'single',
          sz: expectedBorders[side].sz ?? OOXML_STANDARD_BORDER_SZ_EIGHTHS
        };
      }
    }
    if (isExplicitBorderlessTarget) {
      expectedBorders.insideH = { val: 'none', color: expectedBorders.insideH?.color || 'auto' };
      expectedBorders.insideV = { val: 'none', color: expectedBorders.insideV?.color || 'auto' };
    } else if (effectiveInside) {
      if (expectedBorders.insideH && effectiveInside.insideH) {
        const val = effectiveInside.insideH;
        expectedBorders.insideH = val === 'none'
          ? { val: 'none', color: expectedBorders.insideH.color || 'auto' }
          : {
              ...expectedBorders.insideH,
              val,
              sz: expectedBorders.insideH.sz ?? effectiveInside.insideHSz ?? OOXML_STANDARD_BORDER_SZ_EIGHTHS
            };
      }
      if (expectedBorders.insideV && effectiveInside.insideV) {
        const isSingleColPreserveNone = obs.hasFullWidth && !obs.hasTwoCol && !obs.hasMultiCol
          && outputSec?.borders?.insideV?.val === 'none'
          && targetSec.borders?.insideV?.val === 'none';
        const val = isSingleColPreserveNone ? 'none' : effectiveInside.insideV;
        expectedBorders.insideV = val === 'none'
          ? { val: 'none', color: expectedBorders.insideV.color || 'auto' }
          : {
              ...expectedBorders.insideV,
              val,
              sz: expectedBorders.insideV.sz ?? effectiveInside.insideVSz ?? OOXML_STANDARD_BORDER_SZ_EIGHTHS
            };
      }
    }
  }

  return { expectedLayoutType, expectedBorders, hasSemanticOutline };
}

/**
 * Resolve role-level content expectation (lineSpacing, lineRule, vAlign, outlineContainerVAlign)
 * from unified EffectiveTopology role prototypes rather than minority raw-section anomalies.
 */
export function resolveEffectiveContentRoleExpectation({
  roleKey = 'VALUE',
  projectedRolePrototypes = null,
  mergedTopology = null
} = {}) {
  const effectiveProto = projectedRolePrototypes?.[roleKey]
    || mergedTopology?.stylePrototypes?.[roleKey]
    || null;
  const modalSpacing = electModalBodyLineSpacing(
    projectedRolePrototypes || mergedTopology?.stylePrototypes,
    mergedTopology?.docDefaults
  );
  const expectedLineSpacing = Number(
    effectiveProto?.lineSpacing
    || modalSpacing.lineSpacing
    || mergedTopology?.docDefaults?.lineSpacing
    || 0
  );
  const expectedLineRule = effectiveProto?.lineRule
    || (expectedLineSpacing && expectedLineSpacing === modalSpacing.lineSpacing ? modalSpacing.lineRule : null)
    || mergedTopology?.docDefaults?.lineRule
    || undefined;
  const expectedVAlign = effectiveProto?.vAlign;
  const expectedOutlineVAlign = mergedTopology?.effectiveOutlinePolicy?.outlineContainerVAlign
    || mergedTopology?.outlineAlignmentPolicy?.outlineContainerVAlign
    || 'top';

  return {
    effectiveProto,
    expectedLineSpacing,
    expectedLineRule,
    expectedVAlign,
    expectedOutlineVAlign
  };
}

/**
 * Return true iff a cell is a structurally empty trailing placeholder inside a
 * multi-column group-subheader row led by a non-DATA_ROW cell in column 0.
 */
export function isEmptyGroupPlaceholderCell(row = null, cell = null) {
  const cells = Array.isArray(row?.cells) ? row.cells : [];
  if (cells.length < 3 || !cell) return false;
  const cIdx = cell.cellIndex ?? cells.indexOf(cell);
  if (cIdx <= 0) return false;
  const cellText = String(cell.text || '').trim();
  const parasText = (cell.styleProto?.paragraphs || []).map((p) => String(p?.text || '')).join('').trim();
  if (cellText || parasText) return false;
  const c0Role = normalizeRoleKey(cells[0]?.role || '');
  if (c0Role === 'DATA_ROW') return false;
  return cells.slice(1).every((c) => {
    const t = String(c?.text || '').trim();
    const pt = (c?.styleProto?.paragraphs || []).map((p) => String(p?.text || '')).join('').trim();
    return !t && !pt;
  });
}
