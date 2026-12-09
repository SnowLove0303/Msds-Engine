/**
 * L2 内容分类节点与统一拓扑参数一致性审计器 (audit/classification-conformance-audit.js)
 * 职责：核验分类角色在大纲、2列KV、多列网格中的字体/字号/缩进/对齐/行距/容器属性一致性。
 */

import { createAuditCollector } from './mechanical-param-audit.js';
import {
  projectAuditRolePrototypes,
  resolveEffectiveContentRoleExpectation,
  isEmptyGroupPlaceholderCell
} from '../topology-audit-primitives.js';
import {
  normalizeRoleKey,
  resolveUnifiedRoleParam,
  buildEffectiveTopology,
  resolveDocumentMultiColTabStopDxa
} from '../topology-classification-schema.js';
import { getLocalizedProp } from '../topology-matcher.js';

function collectNodeLocalizedStrings(node = null, baseKeys = [], targetLang = '', sourceLang = '', langSuffixMap = null) {
  if (!node || typeof node !== 'object') return [];
  const out = [];
  for (const base of baseKeys) {
    for (const lng of [sourceLang, targetLang]) {
      if (!lng) continue;
      const v = getLocalizedProp(node, base, lng, langSuffixMap);
      if (typeof v === 'string' && v.trim() && !out.includes(v.trim())) out.push(v.trim());
    }
    if (typeof node[base] === 'string' && node[base].trim() && !out.includes(node[base].trim())) {
      out.push(node[base].trim());
    }
    for (const [k, v] of Object.entries(node)) {
      if (k.startsWith(base) && k.length > base.length && /^[A-Z]/.test(k.slice(base.length)) && typeof v === 'string' && v.trim() && !out.includes(v.trim())) {
        out.push(v.trim());
      }
    }
  }
  return out;
}

export function auditContentClassificationConformance({
  outputTopology = null,
  effectiveTopology = null,
  userPolicy = null,
  ctx2Structured = null,
  targetLang: explicitTargetLang = null,
  toleranceConfig = null
} = {}) {
  if (!outputTopology || !effectiveTopology) {
    const missingFindings = [];
    if (!outputTopology) missingFindings.push({ ruleId: 'TOPO_OUTPUT_MISSING', severity: 'ERROR', message: '缺少产出物拓扑对象' });
    if (!effectiveTopology) missingFindings.push({ ruleId: 'TOPO_EFFECTIVE_TARGET_MISSING', severity: 'ERROR', message: '缺少 EffectiveTopology 基线对象' });
    return { ok: false, checkedNodes: 0, checks: [], findings: missingFindings };
  }

  const mergedTopology = userPolicy
    ? buildEffectiveTopology(effectiveTopology, userPolicy)
    : effectiveTopology;
  const projectedRolePrototypes = projectAuditRolePrototypes(mergedTopology, userPolicy);
  const effectiveTols = toleranceConfig || mergedTopology.auditTolerances || userPolicy?.auditTolerances || {};
  const roleAliases = userPolicy?.roleAliases ?? mergedTopology?.roleAliases ?? mergedTopology?.typographyProfile?.roleAliases ?? null;
  const targetLang = explicitTargetLang || mergedTopology?.language || userPolicy?.targetLang || outputTopology?.language || ctx2Structured?.targetLang || '';
  const sourceLang = ctx2Structured?.sourceLanguage || '';
  const langSuffixMap = userPolicy?.languageFieldSuffixes || ctx2Structured?.languageFieldSuffixes || null;
  const c = createAuditCollector(effectiveTols);
  let checkedNodes = 0;

  const outSections = Array.isArray(outputTopology.sections) ? outputTopology.sections : [];
  const unifiedNodesBySec = ctx2Structured?.unifiedNodes || ctx2Structured?.classificationSections || {};
  const docRoleProfile = mergedTopology.typographyProfile || mergedTopology.typography || mergedTopology;
  const docMultiColTabDxa = resolveDocumentMultiColTabStopDxa({
    sections: outSections,
    tabStops: docRoleProfile?.tabStops,
    seqFontSize: docRoleProfile?.seqFontSize || docRoleProfile?.labelFontSize,
    seqFontFamily: docRoleProfile?.seqAsciiFontFamily || docRoleProfile?.seqFontFamily || docRoleProfile?.asciiFontFamily || docRoleProfile?.fontFamily || null,
    fontMetrics: docRoleProfile?.fontMetrics || docRoleProfile?.tabStops?.fontMetrics || mergedTopology?.fontMetrics || null,
    fallbackIndentDxa: docRoleProfile?.tabStops?.tierA || docRoleProfile?.outlineAlignmentPolicy?.labelTextAnchorDxa || 0
  });

  const verifyNodeAgainstRoleParam = ({
    sectionNumber,
    rowIndex,
    cellIndex,
    roleKey,
    actualProto,
    actualGridType,
    textSnippet,
    hierarchyLevel,
    isOutlineSec = false,
    hasSequencedParent = true,
    isPureFullWidthUnsequenced = false,
    skipCellVAlign = false,
    isEmptyPlaceholderCell = false,
    hasExtTitle = false
  }) => {
    const roleProfileSource = mergedTopology.typographyProfile || mergedTopology.typography || mergedTopology;
    const effectiveLevel = (roleKey === 'SEQUENCED_LABEL' && !isOutlineSec && (hierarchyLevel === undefined || hierarchyLevel === null || Number(hierarchyLevel) === 0))
      ? 1
      : hierarchyLevel;
    const expectedParam = resolveUnifiedRoleParam(roleProfileSource, roleKey, {
      isOutline: isOutlineSec,
      hasSequencedParent,
      hierarchyLevel: effectiveLevel,
      isPureFullWidthUnsequenced,
      tierAOverride: (isOutlineSec && docMultiColTabDxa > 0) ? docMultiColTabDxa : null
    });
    const {
      effectiveProto,
      expectedLineSpacing,
      expectedLineRule,
      expectedVAlign,
      expectedOutlineVAlign
    } = resolveEffectiveContentRoleExpectation({
      roleKey,
      projectedRolePrototypes,
      mergedTopology
    });

    checkedNodes++;
    const prefix = `classification[S${sectionNumber}.r${rowIndex}.c${cellIndex}:${roleKey}]`;

    if (actualGridType) {
      const multiGridOk = (roleKey === 'SEQUENCED_LABEL' || roleKey === 'SUB_LABEL' || roleKey === 'PARENT_LABEL')
        && (actualGridType === 'kv' || actualGridType === 'full_width' || (roleKey === 'SEQUENCED_LABEL' && actualGridType === 'multi_col'));
      if (!multiGridOk) {
        c.checkEqual(actualGridType, expectedParam.gridType, {
          param: `${prefix}.gridType`,
          ruleId: 'CLASSIFICATION_GRID_TYPE_MISMATCH',
          severity: 'ERROR',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的网格形态 (${actualGridType}) 不符合统一规定 (${expectedParam.gridType})`
        });
      }
    }

    if (actualProto) {
      if (actualProto.indentLeft !== undefined && expectedParam.indentDxa !== null && expectedParam.indentDxa !== undefined) {
        const isKvLabelRole = !isOutlineSec && !isPureFullWidthUnsequenced
          && (roleKey === 'SEQUENCED_LABEL' || roleKey === 'SUB_LABEL');
        const dynamicIndentCandidates = [
          docMultiColTabDxa > 0 ? Math.ceil(docMultiColTabDxa / 20) * 20 : 0,
          ...Object.values(expectedParam.tabStops || {}).map(Number),
          ...Object.values(roleProfileSource?.tabStops || {}).map(Number),
          ...(roleProfileSource?.outlineAlignmentPolicy?.indentTiersDxa || []).map(Number),
          Number(expectedParam.indentDxa || 0)
        ].filter((v) => Number.isFinite(v) && v > 0);
        const maxValidIndentTierDxa = dynamicIndentCandidates.length > 0 ? Math.max(...dynamicIndentCandidates) : Number(expectedParam.indentDxa || 0);
        const validSeqTiers = isKvLabelRole
          ? [
              ...(docMultiColTabDxa > 0 ? [docMultiColTabDxa, Math.ceil(docMultiColTabDxa / 20) * 20] : []),
              ...Object.values(expectedParam.tabStops || {}),
              ...Object.values(roleProfileSource?.tabStops || {}),
              ...(roleProfileSource?.outlineAlignmentPolicy?.indentTiersDxa || []),
              ...(actualProto.indentLeft > 0 && maxValidIndentTierDxa > 0 && actualProto.indentLeft <= maxValidIndentTierDxa && Math.abs(Number(actualProto.indentHanging || 0) - Number(actualProto.indentLeft)) <= 5 ? [Number(actualProto.indentLeft)] : [])
            ].map(Number).filter((v) => Number.isFinite(v) && v > 0)
          : [];
        const matchedSeqTier = validSeqTiers
          .filter((t) => Math.abs(Number(actualProto.indentLeft) - t) <= 20)
          .sort((a, b) => Math.abs(Number(actualProto.indentLeft) - a) - Math.abs(Number(actualProto.indentLeft) - b))[0];
        const targetIndent = matchedSeqTier !== undefined
          ? matchedSeqTier
          : ((isKvLabelRole && docMultiColTabDxa > 0) ? docMultiColTabDxa : expectedParam.indentDxa);
        c.checkNum(actualProto.indentLeft, targetIndent, 'indentDxa', {
          param: `${prefix}.indentDxa`,
          ruleId: 'CLASSIFICATION_INDENT_MISMATCH',
          severity: 'ERROR',
          allowZero: true,
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的层级缩进 (${actualProto.indentLeft} dxa) 不符合统一规定 (${targetIndent} dxa)`
        });
      }
      if (expectedParam.hangingDxa !== null && expectedParam.hangingDxa !== undefined && expectedParam.hangingDxa >= 0 && actualProto.indentHanging !== undefined) {
        const isStrictOutlineHanging = isOutlineSec && (roleKey === 'SUB_LABEL' || roleKey === 'VALUE_LINE' || roleKey === 'SEQUENCED_LABEL');
        const isSeqRoleHang = roleKey === 'SEQUENCED_LABEL' || roleKey === 'PARENT_LABEL';
        const dynamicHangCandidates = [
          docMultiColTabDxa > 0 ? Math.ceil(docMultiColTabDxa / 20) * 20 : 0,
          ...(roleProfileSource?.outlineAlignmentPolicy?.indentTiersDxa || []).map(Number),
          Number(expectedParam.hangingDxa || 0),
          Number(expectedParam.indentDxa || 0)
        ].filter((v) => Number.isFinite(v) && v > 0);
        const maxValidHangingTierDxa = dynamicHangCandidates.length > 0 ? Math.max(...dynamicHangCandidates) : Number(expectedParam.hangingDxa || 0);
        const targetHanging = (isSeqRoleHang && actualProto.indentLeft > 0 && Math.abs(Number(actualProto.indentHanging) - Number(actualProto.indentLeft)) <= 5 && actualProto.indentHanging >= expectedParam.hangingDxa && maxValidHangingTierDxa > 0 && actualProto.indentHanging <= maxValidHangingTierDxa)
          ? actualProto.indentHanging
          : expectedParam.hangingDxa;
        c.checkNum(actualProto.indentHanging, targetHanging, 'indentDxa', {
          param: `${prefix}.hangingDxa`,
          ruleId: 'CLASSIFICATION_HANGING_MISMATCH',
          severity: isStrictOutlineHanging ? 'ERROR' : 'WARNING',
          allowZero: true,
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的悬挂缩进 (${actualProto.indentHanging} dxa) 不符合统一规定 (${targetHanging} dxa)`
        });
      }
      if (expectedParam.fontSize && actualProto.sz) {
        c.checkEqual(actualProto.sz, expectedParam.fontSize, {
          param: `${prefix}.fontSize`,
          ruleId: 'CLASSIFICATION_FONT_SIZE_MISMATCH',
          severity: 'ERROR',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的文本大小 (sz=${actualProto.sz}) 不符合统一规定 (sz=${expectedParam.fontSize})`
        });
      }
      if (expectedParam.fontFamily && actualProto.font) {
        c.checkEqual(actualProto.font, expectedParam.fontFamily, {
          param: `${prefix}.fontFamily`,
          ruleId: 'CLASSIFICATION_FONT_FAMILY_MISMATCH',
          severity: 'ERROR',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的字体 (${actualProto.font}) 不符合统一规定 (${expectedParam.fontFamily})`
        });
      }
      const isExpectedMixedLabel = Boolean(actualProto.hasMixedRuns && expectedParam.boldLabel === true && expectedParam.boldValue !== true);
      if (actualProto.bold !== undefined && expectedParam.expectedBold !== null && expectedParam.expectedBold !== undefined && !isExpectedMixedLabel) {
        c.checkBool(actualProto.bold, expectedParam.expectedBold, {
          param: `${prefix}.bold`,
          ruleId: 'CLASSIFICATION_BOLD_MISMATCH',
          severity: 'ERROR',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的加粗状态 (${Boolean(actualProto.bold)}) 不符合统一规定 (${Boolean(expectedParam.expectedBold)})`
        });
      }
      if (expectedParam.align && actualProto.align && !isEmptyPlaceholderCell) {
        c.checkEqual(actualProto.align, expectedParam.align, {
          param: `${prefix}.align`,
          ruleId: 'CLASSIFICATION_ALIGN_MISMATCH',
          severity: 'WARNING',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的对齐方式 (${actualProto.align}) 不符合统一规定 (${expectedParam.align})`
        });
      }
      if (expectedLineSpacing > 0 && actualProto.lineSpacing !== undefined && actualProto.lineSpacing !== null) {
        c.checkNum(actualProto.lineSpacing, expectedLineSpacing, 'lineSpacing', {
          param: `${prefix}.lineSpacing`,
          ruleId: 'CLASSIFICATION_SPACING_DRIFT',
          severity: 'WARNING',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 段落行距 (${actualProto.lineSpacing}) 偏离统一规定 (${expectedLineSpacing})`
        });
      }
      if (effectiveProto) {
        const controlledProto = {};
        if (expectedLineRule !== undefined && expectedLineRule !== null) controlledProto.lineRule = expectedLineRule;
        if (!skipCellVAlign) {
          const isBannerRow = (!hasExtTitle && Number(rowIndex) === 0) || actualGridType === 'header';
          const effectiveVAlign = (isOutlineSec && !isBannerRow) ? expectedOutlineVAlign : expectedVAlign;
          if (effectiveVAlign !== undefined && effectiveVAlign !== null) controlledProto.vAlign = effectiveVAlign;
        }
        if (Object.keys(controlledProto).length > 0) {
          c.compareObjectFields(actualProto, controlledProto, {
            prefix: `${prefix}.styleProto`,
            ruleId: 'CLASSIFICATION_STYLE_PROTO_MISMATCH',
            severity: 'WARNING',
            tolKey: 'lineSpacing',
            sectionNumber
          });
        }
      }
    }
  };

  for (const oSec of outSections) {
    const sNum = oSec.sectionNumber;
    const tplSec = (mergedTopology.sections || []).find((s) => Number(s.sectionNumber) === Number(sNum));
    const hasExtTitle = Boolean(oSec.hasExternalTitle ?? tplSec?.hasExternalTitle);
    const bodyStartIdx = hasExtTitle ? 0 : 1;
    const rawDeclared = Array.isArray(unifiedNodesBySec?.[sNum]) ? unifiedNodesBySec[sNum] : [];
    const fwLinesFallback = rawDeclared.length === 0
      ? (ctx2Structured?.sections?.[sNum]?.items || [])
          .filter((it) => it.role === 'FULL_WIDTH_STRUCTURED' && Array.isArray(it.lines))
          .flatMap((it) => it.lines.map((l) => ({ ...l, gridType: 'full_width', rowIndex: it.rowIndex })))
      : [];
    const declaredNodes = rawDeclared.length > 0 ? rawDeclared : fwLinesFallback;
    const secBodyRows = (oSec.rows || []).filter((r) => Number(r.rowIndex ?? 0) >= bodyStartIdx);
    const isPureFullWidthUnsequenced = secBodyRows.length > 0
      && secBodyRows.every((r) => (r.cells || []).length === 1)
      && !secBodyRows.some((r) => /^\d+\.\d+/.test(String(r.cells?.[0]?.text || '').trim()));
    const hasSeqParentInOutlineSec = secBodyRows.some((r) =>
      (r.cells || []).some((cl) =>
        (cl?.styleProto?.paragraphs || []).some((p) => /^\d+(?:\.\d+)+\s*/.test(String(p?.text || '').trim()))
      )
    );

    for (const row of oSec.rows || []) {
      const cells = row.cells || [];
      const rowGridType = cells.length >= 3 ? 'multi_col' : (cells.length === 2 ? 'kv' : 'full_width');
      const isOutlineSec = Boolean(
        (oSec.layoutType === 'FULL_WIDTH_OUTLINE' || oSec.capabilities?.isFullWidthOutline)
        && declaredNodes.some((n) => n.gridType === 'full_width' && n.lineIndex !== undefined && n.lineIndex !== null)
      );
      for (const cell of cells) {
        if (!cell?.text && !cell?.styleProto) continue;
        const paras = Array.isArray(cell?.styleProto?.paragraphs) ? cell.styleProto.paragraphs : [];
        const rowFilteredNodes = declaredNodes.filter((n) => n.rowIndex === null || n.rowIndex === undefined || Number(n.rowIndex) === Number(row.rowIndex));
        const lineNodes = rowFilteredNodes.length > 0
          ? rowFilteredNodes
          : (isOutlineSec ? declaredNodes.filter((n) => n.gridType === 'full_width') : []);

        const isSingleOrMultiOutlineBlock = Number(row.rowIndex ?? 0) >= bodyStartIdx && (
          (isOutlineSec && paras.length >= 1 && lineNodes.length >= 1)
          || (paras.length > 1 && lineNodes.length > 1 && lineNodes.some((n) => n.gridType === 'full_width'))
        );
        if (cells.length === 1 && isSingleOrMultiOutlineBlock) {
          const hasSeqParentInCell = hasSeqParentInOutlineSec
            || paras.some((p) => /^\d+(?:\.\d+)+\s*/.test(String(p?.text || '').trim()));
          const normStr = (s) => String(s || '').replace(/\s+/g, '');
          for (let pIdx = 0; pIdx < paras.length; pIdx++) {
            const pStyle = paras[pIdx];
            const pText = String(pStyle?.text || '').trim();
            if (!pText) continue;
            const pNorm = normStr(pText);
            let matchedAsSplitValue = false;
            const matchedLineNode = lineNodes.find((n) => {
              const candTexts = collectNodeLocalizedStrings(n, ['label', 'text'], targetLang, sourceLang, langSuffixMap);
              return candTexts.some((t) => {
                const nt = normStr(t);
                return nt && (pNorm.startsWith(nt.slice(0, 12)) || nt.startsWith(pNorm.slice(0, 12)));
              });
            }) || lineNodes.find((n) => {
              if (!n?.hasSplitParts) return false;
              const valTexts = collectNodeLocalizedStrings(n, ['value'], targetLang, sourceLang, langSuffixMap);
              const hit = valTexts.some((t) => {
                const nt = normStr(t);
                return nt && (pNorm.startsWith(nt.slice(0, 12)) || nt.startsWith(pNorm.slice(0, 12)));
              });
              if (hit) matchedAsSplitValue = true;
              return hit;
            }) || (lineNodes.length === paras.length ? lineNodes[pIdx] : null);
            const rawRole = (/^\d+\.\d+/.test(pText) ? 'SEQUENCED_LABEL' : null)
              || (matchedAsSplitValue ? (matchedLineNode?.valueRole || 'VALUE_LINE') : null)
              || matchedLineNode?.roleParam?.roleKey
              || matchedLineNode?.roleParamsKey
              || cell.role;
            if (!rawRole) continue;
            const roleKey = normalizeRoleKey(rawRole, 'VALUE_LINE', roleAliases);
            const effectiveNodeLevel = matchedAsSplitValue
              ? Math.min(4, Number(matchedLineNode?.hierarchyLevel ?? 1) + 1)
              : matchedLineNode?.hierarchyLevel;
            verifyNodeAgainstRoleParam({
              sectionNumber: sNum,
              rowIndex: `${row.rowIndex}.p${pIdx}`,
              cellIndex: cell.cellIndex ?? 0,
              roleKey,
              actualProto: pStyle,
              actualGridType: matchedLineNode?.gridType || rowGridType,
              textSnippet: pText.slice(0, 24),
              hierarchyLevel: effectiveNodeLevel,
              isOutlineSec: true,
              hasSequencedParent: hasSeqParentInCell,
              skipCellVAlign: true,
              hasExtTitle
            });
          }
          const expectedOutlineVAlign = mergedTopology.effectiveOutlinePolicy?.outlineContainerVAlign
            || mergedTopology.outlineAlignmentPolicy?.outlineContainerVAlign
            || 'top';
          if (cell.styleProto?.vAlign !== undefined && cell.styleProto?.vAlign !== null) {
            c.checkEqual(cell.styleProto.vAlign, expectedOutlineVAlign, {
              param: `classification[S${sNum}.r${row.rowIndex}.c${cell.cellIndex ?? 0}:OUTLINE_CONTAINER].styleProto.vAlign`,
              ruleId: 'CLASSIFICATION_STYLE_PROTO_MISMATCH',
              severity: 'WARNING',
              sectionNumber: sNum,
              message: `[S${sNum} r${row.rowIndex}] 通栏大纲容器垂直对齐 (${cell.styleProto.vAlign}) 偏离规定 (${expectedOutlineVAlign})`
            });
          }
          continue;
        }

        const effectiveCellText = String(cell.text || paras.map((p) => p?.text || '').join('\n')).trim();
        const matchedNode = (cells.length === 1 && effectiveCellText)
          ? declaredNodes.find((n) =>
              collectNodeLocalizedStrings(n, ['text', 'label'], targetLang, sourceLang, langSuffixMap)
                .some((s) => s.includes(effectiveCellText.slice(0, 12)))
            )
          : null;
        const rawRole = (cells.length === 1 && (matchedNode?.roleParam?.roleKey || matchedNode?.roleParamsKey))
          ? (matchedNode?.roleParam?.roleKey || matchedNode?.roleParamsKey)
          : cell.role;
        if (!rawRole) continue;
        let roleKey = normalizeRoleKey(rawRole, 'VALUE_LINE', roleAliases);
        if (!isOutlineSec && roleKey === 'VALUE_LINE') roleKey = 'EXPLANATION';
        const gridType = roleKey === 'SECTION_HEADER' ? 'header' : rowGridType;
        verifyNodeAgainstRoleParam({
          sectionNumber: sNum,
          rowIndex: row.rowIndex,
          cellIndex: cell.cellIndex ?? 0,
          roleKey,
          actualProto: cell.styleProto,
          actualGridType: gridType,
          textSnippet: String(cell.text || '').slice(0, 24),
          hierarchyLevel: matchedNode?.hierarchyLevel,
          isOutlineSec,
          isPureFullWidthUnsequenced,
          isEmptyPlaceholderCell: isEmptyGroupPlaceholderCell(row, cell),
          hasExtTitle
        });
      }
    }
  }

  return {
    ok: c.findings.filter((f) => f.severity === 'ERROR').length === 0,
    checkedNodes,
    checks: c.checks,
    findings: c.findings
  };
}
