/**
 * L2 纯结构版面健康度、事实指纹守恒与 PDF 物理交付审计器 (audit/layout-health-audit.js)
 * 职责：零硬编码启发式（零 stopWords / 零 0.6/0.7/0.5/110/24/450 / 零 header-CJK 猜语种 /
 *       零固定 'center'/'atLeast'）的 L1 策略驱动健康度与物理交付审计。
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  verifyFactFingerprints,
  auditExogenousInjection,
  countStructuredKvColonBoundaries
} from '../context-universal-governor.js';
import { inspectPdfPageFillRatios } from './pdf-metrics.js';
import {
  normalizeRoleKey,
  resolveUnifiedRoleParam,
  resolvePhysicalRowRoleKey
} from '../topology-classification-schema.js';
import {
  isEmptyHeadingParagraph,
  estimateTopologyRowVisualLines
} from '../topology-pagination-primitives.js';
import { parseOutlineKv } from '../outline-parity-primitives.js';
import {
  getLocalizedProp,
  getItemCells,
  isMultiColDataCandidate,
  hasAnyDataColumnValues
} from '../topology-matcher.js';
import {
  canonicalizeLocaleCode,
  resolveDisallowedScriptRegex
} from '../channel-symbol-primitives.js';
import {
  buildPresetScopedContext2,
  auditFooterDeliverableMetadata
} from './preset-fingerprint-audit.js';

function getCellText(cell) {
  if (cell?.text) return String(cell.text).trim();
  const paras = cell?.styleProto?.paragraphs;
  if (Array.isArray(paras)) return paras.map((p) => String(p?.text || '')).join('').trim();
  return '';
}

function resolveMultiColRoleSet(userPolicy = null, effectiveTopology = null) {
  const clf = userPolicy?.multiColRoleClassifier || effectiveTopology?.multiColRoleClassifier || null;
  if (!clf || typeof clf !== 'object') return null;
  const roles = [
    ...(Array.isArray(clf.roles) ? clf.roles : []),
    ...(Array.isArray(clf.extraRoles) ? clf.extraRoles : []),
    clf.componentRole,
    clf.defaultDataRole
  ]
    .filter((r) => typeof r === 'string' && r.trim())
    .map((r) => r.trim().toUpperCase());
  return roles.length > 0 ? new Set(roles) : null;
}

function collectDeclaredLocalizedStrings(obj = null, baseKeys = [], targetLang = '', sourceLang = '', langSuffixMap = null) {
  if (!obj || typeof obj !== 'object') return [];
  const out = [];
  for (const base of baseKeys) {
    for (const lng of [targetLang, sourceLang]) {
      if (!lng) continue;
      const v = getLocalizedProp(obj, base, lng, langSuffixMap);
      if (typeof v === 'string' && v.trim() && !out.includes(v.trim())) out.push(v.trim());
    }
    if (typeof obj[base] === 'string' && obj[base].trim() && !out.includes(obj[base].trim())) out.push(obj[base].trim());
    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith(base) && k.length > base.length && /^[A-Z]/.test(k.slice(base.length)) && typeof v === 'string' && v.trim() && !out.includes(v.trim())) {
        out.push(v.trim());
      }
    }
  }
  return out;
}

function resolveModalMultiColAlign(rows = []) {
  const counts = new Map();
  for (const row of rows) {
    const cells = row?.cells || [];
    if (cells.length < 3) continue;
    const isGroupRow = cells.slice(1).every((c) => !getCellText(c));
    if (isGroupRow) continue;
    for (const cell of cells) {
      const a = cell?.styleProto?.align;
      if (a && typeof a === 'string') {
        counts.set(a, (counts.get(a) || 0) + 1);
      }
    }
  }
  if (counts.size <= 1) return null;
  const ranked = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  return ranked[0][1] >= 2 ? ranked[0][0] : null;
}

export function auditStructureAndLayoutHealth(outputTopology, effectiveTopology = null, ctx2Structured = null, userPolicy = null, options = {}) {
  if (!outputTopology) {
    return {
      ok: false,
      checkedRows: 0,
      checks: [],
      findings: [{ ruleId: 'TOPO_OUTPUT_MISSING', severity: 'ERROR', message: '缺少产出物拓扑对象，无法执行结构健康检查' }]
    };
  }
  const findings = [];
  const checks = [];
  let checkedRows = 0;

  const expectedRowHeightDxa = Number(
    effectiveTopology?.geometryProfile?.standardRowHeightDxa
    || effectiveTopology?.stylePrototypes?.VALUE?.rowHeightDxa
    || 0
  );
  const expectedCellMargins = effectiveTopology?.geometryProfile?.standardCellMargins
    || effectiveTopology?.sections?.[0]?.cellMargins
    || null;
  const roleProfileSource = effectiveTopology?.typographyProfile || effectiveTopology?.typography || effectiveTopology || outputTopology.typographyProfile || outputTopology;
  const subLabelParam = resolveUnifiedRoleParam(roleProfileSource, 'SUB_LABEL', { isOutline: false });
  const expectedSubLabelIndent = Number(subLabelParam?.indentDxa || 0);
  const expectedSubLabelAlign = subLabelParam?.align
    || userPolicy?.roleAlignDefaults?.SUB_LABEL
    || effectiveTopology?.stylePrototypes?.SUB_LABEL?.align
    || roleProfileSource?.roles?.VALUE?.align
    || 'left';
  const unifiedNodesBySec = ctx2Structured?.unifiedNodes || ctx2Structured?.classificationSections || ctx2Structured?.sections || {};
  const userSubLabelPats = Array.isArray(userPolicy?.subLabelPatterns) ? userPolicy.subLabelPatterns : [];
  const roleAliases = userPolicy?.roleAliases ?? effectiveTopology?.roleAliases ?? effectiveTopology?.typographyProfile?.roleAliases ?? null;
  const multiColRoleSet = resolveMultiColRoleSet(userPolicy, effectiveTopology);
  const langAliases = userPolicy?.languageChannelAliases || effectiveTopology?.languageChannelAliases || ctx2Structured?.languageChannelAliases || null;
  const explicitTargetLang = options?.targetLang
    || effectiveTopology?.language
    || userPolicy?.targetLang
    || outputTopology?.language
    || ctx2Structured?.targetLang
    || ctx2Structured?.targetLanguage
    || effectiveTopology?.typographyProfile?.language
    || outputTopology?.typographyProfile?.language
    || '';
  const targetLang = canonicalizeLocaleCode(explicitTargetLang, langAliases);
  const sourceLang = canonicalizeLocaleCode(ctx2Structured?.sourceLanguage || effectiveTopology?.sourceLanguage || '', langAliases);
  const langSuffixMap = userPolicy?.languageFieldSuffixes || ctx2Structured?.languageFieldSuffixes || effectiveTopology?.languageFieldSuffixes || null;
  const disallowedScriptRe = resolveDisallowedScriptRegex(
    targetLang,
    userPolicy?.scriptConstraints || effectiveTopology?.scriptConstraints || ctx2Structured?.scriptConstraints || null
  );
  const labelMatchPolicy = userPolicy?.semanticLabelMatchPolicy || effectiveTopology?.semanticLabelMatchPolicy || null;
  const seqPolicy = userPolicy?.structuralAuditPolicy || effectiveTopology?.structuralAuditPolicy || null;
  const layoutThresholds = userPolicy?.layoutThresholds || effectiveTopology?.layoutThresholds || null;

  for (const oSec of outputTopology.sections || []) {
    const sNum = oSec.sectionNumber;
    const declaredNodes = Array.isArray(unifiedNodesBySec?.[sNum]) ? unifiedNodesBySec[sNum] : [];
    const tplSec = (effectiveTopology?.sections || []).find((s) => Number(s.sectionNumber) === Number(sNum));
    const hasExtTitle = Boolean(oSec.hasExternalTitle ?? tplSec?.hasExternalTitle);
    const bodyStartIdx = hasExtTitle ? 0 : 1;
    const secBodyRows = (oSec.rows || []).filter((r) => Number(r.rowIndex ?? 0) >= bodyStartIdx);

    const hasAnyBodyText = secBodyRows.some((r) => (r.cells || []).some((cell) => getCellText(cell).length > 0));
    checks.push({ param: `layout[S${sNum}].nonEmptyBody`, ok: hasAnyBodyText });
    if (!hasAnyBodyText) {
      findings.push({
        ruleId: 'EMPTY_DELIVERABLE_SECTION',
        severity: 'ERROR',
        sectionNumber: sNum,
        message: `[S${sNum}] 交付物该章节正文完全为空，严禁放行！`
      });
    }

    const expectedGridDataItems = (ctx2Structured?.sections?.[sNum]?.items || []).filter((it) =>
      isMultiColDataCandidate(it, multiColRoleSet, targetLang, langSuffixMap, roleAliases)
      && hasAnyDataColumnValues(it, targetLang, langSuffixMap)
    );
    if (expectedGridDataItems.length > 0) {
      const actualGridDataRows = secBodyRows.filter((r) => {
        const rCells = r.cells || [];
        if (rCells.length < 3) return false;
        const hasHeaderRole = rCells.every((c) => normalizeRoleKey(c?.role, '', roleAliases) === 'TABLE_HEADER');
        if (hasHeaderRole) return false;
        return rCells.slice(1).some((c) => getCellText(c).length > 0);
      });
      const gridDataConserved = actualGridDataRows.length >= expectedGridDataItems.length;
      checks.push({ param: `layout[S${sNum}].multiColDataConservation`, ok: gridDataConserved });
      if (!gridDataConserved) {
        findings.push({
          ruleId: 'MULTI_COL_DATA_ROW_LOSS',
          severity: 'ERROR',
          sectionNumber: sNum,
          message: `[S${sNum}] 多列表格数据行发生丢失：期望写入 ${expectedGridDataItems.length} 行，实际交付物仅保留 ${actualGridDataRows.length} 行，严禁放行！`
        });
      }
    }

    const isPureFullWidthUnsequenced = secBodyRows.length > 0
      && secBodyRows.every((r) => (r.cells || []).length === 1)
      && !secBodyRows.some((r) => /^\d+\.\d+/.test(String(r.cells?.[0]?.text || '').trim()));
    const secExpectedSubLabelIndent = isPureFullWidthUnsequenced ? 0 : expectedSubLabelIndent;
    const firstMultiColRowIdx = (oSec.rows || []).findIndex((r, idx) =>
      idx >= bodyStartIdx && (r.cells || []).length >= 3 && (r.cells || []).filter((cl) => getCellText(cl).length > 0).length >= 2
    );
    const explicitGridAlign = userPolicy?.roleAlignDefaults?.DATA_ROW
      ?? (effectiveTopology?.roleAuditRules?.DATA_ROW?.lockGridCenter ? 'center' : null)
      ?? effectiveTopology?.stylePrototypes?.DATA_ROW?.align
      ?? roleProfileSource?.roles?.DATA_ROW?.align
      ?? tplSec?.stylePrototypes?.DATA_ROW?.align
      ?? null;
    const targetGridAlign = explicitGridAlign || resolveModalMultiColAlign(secBodyRows);

    for (const row of oSec.rows || []) {
      checkedRows++;
      const cells = row.cells || [];
      const rIdx = Number(row.rowIndex ?? 0);

      if (!hasExtTitle && rIdx === 0) {
        const headerMissingCantSplit = row.cantSplit === false;
        checks.push({ param: `layout[S${sNum}.r0].cantSplit`, ok: !headerMissingCantSplit });
        if (headerMissingCantSplit) {
          findings.push({
            ruleId: 'LAYOUT_HEADER_SPLIT_RISK',
            severity: 'WARNING',
            sectionNumber: sNum,
            message: `[S${sNum} r0] 章节标题行缺少 w:cantSplit 防拆行约束，存在跨页撕裂风险`
          });
        }
        continue;
      }

      for (let cIdx = 0; cIdx < cells.length; cIdx++) {
        const cell = cells[cIdx];
        const proto = cell?.styleProto;
        if (!proto) continue;
        const pCount = Number(proto.paragraphsCount || 1);
        const rawTxt = String(cell.text || '').trim();
        const isEligibleContainer = ((cells.length === 1 && pCount <= 1) || (cells.length === 2 && cIdx === 0))
          && rawTxt.length > 0
          && !/^\d+(?:\.\d+)+/.test(rawTxt);
        const ctxHit = isEligibleContainer
          ? declaredNodes.find((n) =>
              collectDeclaredLocalizedStrings(n, ['text', 'label'], targetLang, sourceLang, langSuffixMap)
                .some((nt) => nt === rawTxt || rawTxt.startsWith(nt) || nt.startsWith(rawTxt))
            )
          : null;
        const ctxRole = ctxHit ? normalizeRoleKey(ctxHit.roleParamsKey || ctxHit.roleKey || ctxHit.role || '', '', roleAliases) : '';
        const tplRow = isEligibleContainer
          ? (tplSec?.rows || []).find((r) => Number(r.rowIndex) === Number(rIdx) || String(r.cells?.[cIdx]?.text || '').trim() === rawTxt)
          : null;
        const isTplSubLabel = Boolean(tplRow?.cells?.[cIdx]?.styleProto?.bold === true && Number(tplRow?.cells?.[cIdx]?.styleProto?.indentLeft || 0) > 0);
        const isUserPolicySubLabel = isEligibleContainer && userSubLabelPats.some((pat) => {
          try {
            return new RegExp(pat, 'i').test(rawTxt);
          } catch (reErr) {
            throw new Error(`[INVALID_L1_SUBLABEL_PATTERN] 无效的 subLabelPatterns 正则 "${pat}": ${reErr?.message || reErr}`);
          }
        });
        const isDeclaredSubLabel = isEligibleContainer && (
          ctxRole === 'SUB_LABEL'
          || ctxRole === 'PARENT_LABEL'
          || (ctxRole !== 'EXPLANATION' && ctxRole !== 'VALUE' && (isTplSubLabel || isUserPolicySubLabel))
        );

        if (isDeclaredSubLabel) {
          const indentZero = secExpectedSubLabelIndent > 0 && Number(proto.indentLeft || 0) === 0;
          const notBold = proto.bold === false;
          const alignMismatch = Boolean(proto.align && expectedSubLabelAlign && proto.align !== expectedSubLabelAlign);
          const ok = !indentZero && !notBold && !alignMismatch;
          checks.push({ param: `struct[S${sNum}.r${rIdx}.c${cIdx}].subLabel`, ok });
          if (!ok) {
            const reasons = [];
            if (indentZero) reasons.push(`indentLeft=0 (期望>${0})`);
            if (notBold) reasons.push('bold=false');
            if (alignMismatch) reasons.push(`align=${proto.align} (期望 ${expectedSubLabelAlign})`);
            findings.push({
              ruleId: 'STRUCT_ORPHAN_SUBLABEL_UNSTYLED',
              severity: 'ERROR',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx} c${cIdx} "${rawTxt.slice(0, 24)}"] 纯结构冒号子题头样式异常: ${reasons.join(', ')}`
            });
          }
        }

        if (expectedCellMargins && !(cells.length === 1 && pCount > 1) && proto.tcMar) {
          const tTop = Number(proto.tcMar.top ?? expectedCellMargins.top ?? 0);
          const tBot = Number(proto.tcMar.bottom ?? expectedCellMargins.bottom ?? 0);
          if (tTop !== Number(expectedCellMargins.top ?? 0) || tBot !== Number(expectedCellMargins.bottom ?? 0)) {
            checks.push({ param: `layout[S${sNum}.r${rIdx}.c${cIdx}].tcMar`, ok: false });
            findings.push({
              ruleId: 'TOPO_PARAM_CELL_MARGIN_DRIFT',
              severity: 'WARNING',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx} c${cIdx}] 单元格内边距 (top=${tTop}, bottom=${tBot}) 偏离统一表内边距 (top=${expectedCellMargins.top ?? 0}, bottom=${expectedCellMargins.bottom ?? 0})`
            });
          }
        }

        const widthTwips = Number(cell.widthTwips || proto.widthTwips || 0);
        const fontSzHalfPt = Number(proto.sz || roleProfileSource?.valueFontSize || effectiveTopology?.docDefaults?.sz || 0);
        if (widthTwips > 0 && fontSzHalfPt > 0 && rawTxt) {
          const avgCharWidthDxa = Math.max(40, (fontSzHalfPt / 2) * 20 * 0.55);
          const marginLr = Number(proto.tcMar?.left ?? expectedCellMargins?.left ?? 0) + Number(proto.tcMar?.right ?? expectedCellMargins?.right ?? 0);
          const usableWidthDxa = Math.max(0, widthTwips - marginLr);
          const approxCapacity = Math.floor(usableWidthDxa / avgCharWidthDxa);
          const minTokenFloor = Number(layoutThresholds?.minWrapTokenLength ?? Math.ceil((1440 / avgCharWidthDxa) * 1.15));
          const maxTokenLen = Math.max(0, ...rawTxt.split(/\s+/).map((t) => t.length));
          if (approxCapacity > 0 && maxTokenLen >= minTokenFloor && maxTokenLen > approxCapacity) {
            checks.push({ param: `layout[S${sNum}.r${rIdx}.c${cIdx}].wrapRisk`, ok: false });
            findings.push({
              ruleId: 'LAYOUT_WRAP_RISK',
              severity: 'WARNING',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx} c${cIdx}] 存在连续 ${maxTokenLen} 字符无空格长串，超出列宽 (${widthTwips} dxa) 约容上限 (${approxCapacity})，存在撑破/异常折行风险`
            });
          }
        }
      }

      if (cells.length >= 3 && targetGridAlign) {
        const nonEmptyCells = cells.filter((c) => getCellText(c).length > 0);
        const isGroupRow = cells.slice(1).every((c) => !getCellText(c));
        if (nonEmptyCells.length >= 2 && !isGroupRow) {
          for (let cIdx = 0; cIdx < cells.length; cIdx++) {
            const align = cells[cIdx]?.styleProto?.align;
            if (align && align !== targetGridAlign) {
              checks.push({ param: `struct[S${sNum}.r${rIdx}.c${cIdx}].gridAlign`, ok: false });
              findings.push({
                ruleId: 'STRUCT_GRID_ALIGN_DRIFT',
                severity: 'WARNING',
                sectionNumber: sNum,
                message: `[S${sNum} r${rIdx} c${cIdx}] 多列网格单元格对齐 (${align}) 偏离规定对齐 (${targetGridAlign})`
              });
            }
          }
        }
      }

      const rowH = Number(cells[0]?.styleProto?.rowHeightDxa || cells[1]?.styleProto?.rowHeightDxa || 0);
      const hRule = cells[0]?.styleProto?.hRule || cells[1]?.styleProto?.hRule || null;
      const rowC0Trim = getCellText(cells[0]);
      const isRowMultiColHeader = (firstMultiColRowIdx >= bodyStartIdx && rIdx === firstMultiColRowIdx && cells.length >= 3);
      const isRowMultiColData = (cells.length >= 3 && !isRowMultiColHeader && !/^\d+\.\d+/.test(rowC0Trim));
      const rowRoleKey = resolvePhysicalRowRoleKey({
        cells,
        isMultiColHeader: isRowMultiColHeader,
        isMultiColData: isRowMultiColData,
        firstCellText: rowC0Trim
      });
      const expectedRoleHeight = Number(
        tplSec?.stylePrototypes?.[rowRoleKey]?.rowHeightDxa
        || effectiveTopology?.stylePrototypes?.[rowRoleKey]?.rowHeightDxa
        || (rowRoleKey === 'CHILD_LABEL'
          ? (tplSec?.stylePrototypes?.SUB_LABEL?.rowHeightDxa
            || effectiveTopology?.stylePrototypes?.SUB_LABEL?.rowHeightDxa
            || tplSec?.stylePrototypes?.VALUE?.rowHeightDxa
            || effectiveTopology?.stylePrototypes?.VALUE?.rowHeightDxa)
          : 0)
        || (rowRoleKey === 'SEQUENCED_LABEL'
          ? (tplSec?.stylePrototypes?.VALUE?.rowHeightDxa || effectiveTopology?.stylePrototypes?.VALUE?.rowHeightDxa)
          : 0)
        || expectedRowHeightDxa
        || 0
      );
      const docRoleHeight = Number(effectiveTopology?.stylePrototypes?.[rowRoleKey]?.rowHeightDxa || 0);
      const validHeights = new Set([expectedRoleHeight, docRoleHeight].filter((h) => Number.isFinite(h) && h > 0));
      const expectedHRule = tplSec?.stylePrototypes?.[rowRoleKey]?.hRule
        || effectiveTopology?.stylePrototypes?.[rowRoleKey]?.hRule
        || effectiveTopology?.geometryProfile?.rowHeightRule
        || effectiveTopology?.geometryProfile?.standardRowHeightRule
        || null;
      if (validHeights.size > 0 && (!validHeights.has(rowH) || (expectedHRule && hRule !== expectedHRule))) {
        checks.push({ param: `layout[S${sNum}.r${rIdx}].standardRowHeight`, ok: false });
        findings.push({
          ruleId: 'TOPO_PARAM_ROW_HEIGHT_DRIFT',
          severity: 'WARNING',
          sectionNumber: sNum,
          message: `[S${sNum} r${rIdx}] 角色 ${rowRoleKey} 行高 (${rowH || 'none'} dxa, hRule=${hRule || 'none'}) 偏离规定行高 (${Array.from(validHeights).join('/')} dxa, hRule=${expectedHRule})`
        });
      }

      if (cells.length === 1) {
        const splitThreshold = Number(effectiveTopology?.typographyProfile?.outlineAlignmentPolicy?.splitSemicolonEnumThreshold ?? 2);
        if (splitThreshold >= 2) {
          for (const pMeta of (cells[0]?.styleProto?.paragraphs || [])) {
            const pt = String(pMeta?.text || '').trim();
            if (!pt || /^\d+(?:\.\d+)+/.test(pt)) continue;
            const kv = parseOutlineKv(pt);
            if (kv && kv.value) {
              const parts = kv.value.split(/[；;]/).map((x) => x.trim()).filter(Boolean);
              if (parts.length >= splitThreshold) {
                checks.push({ param: `layout[S${sNum}.r${rIdx}].semicolonSplit`, ok: false });
                findings.push({
                  ruleId: 'LAYOUT_UNSPLIT_SEMICOLON_ENUM',
                  severity: 'WARNING',
                  sectionNumber: sNum,
                  message: `[S${sNum} r${rIdx}] 通栏段落存在 ${parts.length} 个分号枚举项未按阈值 (${splitThreshold}) 拆行: "${pt.slice(0, 40)}..."`
                });
              }
            }
          }
        }
      }

      if (cells.length === 2) {
        const valTxt = String(cells[1]?.text || '').trim();
        const valFontSzHalfPt = Number(cells[1]?.styleProto?.sz || roleProfileSource?.valueFontSize || effectiveTopology?.docDefaults?.sz || 0);
        const valColWidthDxa = Number(cells[1]?.widthTwips || effectiveTopology?.geometryProfile?.standardTwoColGridDxa?.[1] || 0);
        if (valTxt && !valTxt.includes('\n') && valFontSzHalfPt > 0 && valColWidthDxa > 0) {
          const singleLineHeightCeilingDxa = Math.round((valFontSzHalfPt / 2) * 20 * 2.25);
          const estVisualLines = estimateTopologyRowVisualLines(row, {
            defaultColWidthDxa: valColWidthDxa,
            defaultFontSizeHalfPt: valFontSzHalfPt,
            sectionColWidthsDxa: oSec.columnWidths
          });
          if (estVisualLines <= 1 && rowH > Math.max(expectedRoleHeight || 0, singleLineHeightCeilingDxa) && hRule !== 'atLeast') {
            checks.push({ param: `layout[S${sNum}.r${rIdx}].rowHeight`, ok: false });
            findings.push({
              ruleId: 'LAYOUT_EXCESSIVE_ROW_HEIGHT',
              severity: 'WARNING',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx}] 2列单行短文本残留过高固定行高 (${rowH} dxa, hRule=${hRule || 'exact'})，建议清理以消除空白`
            });
          }
        }
      }

      if (disallowedScriptRe) {
        for (let cIdx = 0; cIdx < cells.length; cIdx++) {
          const cellTxt = getCellText(cells[cIdx]);
          if (disallowedScriptRe.test(cellTxt)) {
            checks.push({ param: `layout[S${sNum}.r${rIdx}.c${cIdx}].noCjkLeakage`, ok: false });
            findings.push({
              ruleId: 'CJK_LEAKAGE_IN_NON_ZH_DELIVERABLE',
              severity: 'ERROR',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx} c${cIdx}] 非允许语种 (${targetLang}) 交付物泄漏禁止字符: "${cellTxt.slice(0, 40)}"`
            });
          }
        }
      }

      if (cells.length === 2 && ctx2Structured?.sections?.[sNum]?.items) {
        const normVal = (t) => String(t || '').replace(/[\s\u3000\t\r\n]+/g, '').toLowerCase();
        const normLbl = (t) => String(t || '').replace(/^\d+(?:\.\d+)*[\s\t]*/, '').replace(/[\s\t:：.．、()（）\-–—&]+/g, '').toLowerCase();
        const secItems = ctx2Structured.sections[sNum].items;
        const pickItemField = (it, base) => {
          const tgtVal = targetLang ? getLocalizedProp(it, base, targetLang, langSuffixMap) : undefined;
          if (typeof tgtVal === 'string' && tgtVal.trim()) return tgtVal;
          const srcVal = sourceLang ? getLocalizedProp(it, base, sourceLang, langSuffixMap) : undefined;
          if (typeof srcVal === 'string' && srcVal.trim()) return srcVal;
          return collectDeclaredLocalizedStrings(it, [base], targetLang, sourceLang, langSuffixMap)[0] || '';
        };
        const minValueMatchChars = Number(labelMatchPolicy?.minUniqueValueLength ?? 4);
        const valCounts = new Map();
        for (const it of secItems) {
          const v = normVal(pickItemField(it, 'value'));
          if (v.length >= minValueMatchChars) valCounts.set(v, (valCounts.get(v) || 0) + 1);
        }
        const c0Txt = getCellText(cells[0]);
        const c1Txt = getCellText(cells[1]);
        const c1Norm = normVal(c1Txt);
        if (c0Txt && c1Norm.length >= minValueMatchChars && valCounts.get(c1Norm) === 1) {
          const ownerIdx = secItems.findIndex((it) => normVal(pickItemField(it, 'value')) === c1Norm);
          const owner = ownerIdx >= 0 ? secItems[ownerIdx] : null;
          const prevItem = ownerIdx > 0 ? secItems[ownerIdx - 1] : null;
          const isFoldedChild = Boolean(
            owner && !owner.seq && prevItem?.seq
            && !String(pickItemField(prevItem, 'value')).trim()
            && String(c0Txt).trim().startsWith(prevItem.seq)
          );
          const expLbl = owner ? pickItemField(owner, 'label') : '';
          const actL = normLbl(c0Txt);
          const expL = normLbl(expLbl);
          const seqMatch = owner?.seq && String(c0Txt).trim().startsWith(String(owner.seq).trim());
          const synonymList = labelMatchPolicy?.labelSynonyms?.[expL] || labelMatchPolicy?.labelSynonyms?.[actL] || null;
          const hasL1Synonym = Array.isArray(synonymList) && synonymList.map(normLbl).some((s) => s === actL || s === expL);
          const policyStopWords = Array.isArray(labelMatchPolicy?.stopWords) ? new Set(labelMatchPolicy.stopWords) : null;
          const policyOverlapRatio = Number(labelMatchPolicy?.minTokenOverlapRatio ?? 0);
          let hasPolicyTokenOverlap = false;
          if (policyStopWords && policyOverlapRatio > 0) {
            const tokenize = (t) => String(t || '').replace(/^\d+(?:\.\d+)*[\s\t]*/, '').toLowerCase().split(/[^\p{L}\p{N}]+/u).filter((w) => w && !policyStopWords.has(w));
            const aSet = new Set(tokenize(c0Txt));
            const eSet = new Set(tokenize(expLbl));
            const minSz = Math.min(aSet.size, eSet.size);
            let shared = 0;
            for (const tk of aSet) if (eSet.has(tk)) shared++;
            hasPolicyTokenOverlap = minSz > 0 && shared / minSz >= policyOverlapRatio;
          }
          if (!isFoldedChild && !seqMatch && actL && expL && actL !== expL && !actL.includes(expL) && !expL.includes(actL) && !hasL1Synonym && !hasPolicyTokenOverlap) {
            checks.push({ param: `layout[S${sNum}.r${rIdx}].labelValueSemanticMatch`, ok: false });
            findings.push({
              ruleId: 'LABEL_VALUE_SEMANTIC_MISMATCH',
              severity: 'ERROR',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx}] 标签 "${c0Txt}" 与值 "${c1Txt.slice(0, 30)}" 语义错位（Context 2 对应标签应为 "${expLbl}"）`
            });
          }
        }
      }
    }

    if (tplSec) {
      const tplBodyStart = tplSec.hasExternalTitle ? 0 : 1;
      const tplTwoColRows = (tplSec.rows || []).filter((r) => Number(r.rowIndex ?? 0) >= tplBodyStart && (r.cells || []).length === 2);
      const tplSeqRows = tplTwoColRows.filter((r) => new RegExp(`^${sNum}\\.\\d+`).test(String(r.cells?.[0]?.text || '').trim()));
      const outTwoColRows = secBodyRows.filter((r) => (r.cells || []).length === 2);
      const outSeqRows = outTwoColRows.filter((r) => new RegExp(`^${sNum}\\.\\d+`).test(String(r.cells?.[0]?.text || '').trim()));
      let seqLost = false;
      if (seqPolicy) {
        const minRows = Number(seqPolicy.minSequencedRowCount ?? 1);
        const domRatio = Number(seqPolicy.dominantSequencedRatio ?? 1);
        const retRatio = Number(seqPolicy.minSequencedRetentionRatio ?? 1);
        const tplDominant = tplSeqRows.length >= minRows && (tplSeqRows.length / Math.max(1, tplTwoColRows.length)) >= domRatio;
        seqLost = tplDominant && outTwoColRows.length >= minRows && outSeqRows.length < Math.ceil(outTwoColRows.length * retRatio);
      } else {
        const allTplSeq = tplTwoColRows.length > 0 && tplSeqRows.length === tplTwoColRows.length;
        seqLost = allTplSeq && outTwoColRows.length > 0 && outSeqRows.length === 0;
      }
      if (seqLost) {
        checks.push({ param: `layout[S${sNum}].sequencedNumbersConserved`, ok: false });
        findings.push({
          ruleId: 'SEQUENCED_SECTION_MISSING_NUMBERS',
          severity: 'ERROR',
          sectionNumber: sNum,
          message: `[S${sNum}] 目标模板为连续编号双列节（${tplSeqRows.length}/${tplTwoColRows.length} 行带 ${sNum}.x 序号），但交付物 ${outTwoColRows.length} 个双列行仅 ${outSeqRows.length} 行带序号，疑似序号丢失！`
        });
      }
    }

    for (const row of secBodyRows) {
      const rCells = row.cells || [];
      if (rCells.length !== 2) continue;
      const valCell = rCells[1];
      const valParas = Array.isArray(valCell?.styleProto?.paragraphs) && valCell.styleProto.paragraphs.length > 0
        ? valCell.styleProto.paragraphs.map((p) => String(p?.text || '').trim()).filter(Boolean)
        : String(valCell?.text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      for (let pi = 0; pi < valParas.length; pi++) {
        const pTxt = valParas[pi];
        const kvColons = countStructuredKvColonBoundaries(pTxt);
        const hasJammedMultiKv = kvColons >= 3 || (kvColons >= 2 && /[；;]\s*[^：:；;\r\n]{1,30}[：:]\s*\S/.test(pTxt));
        if (hasJammedMultiKv) {
          checks.push({ param: `layout[S${sNum}.r${row.rowIndex}.p${pi}].valueLineBreak`, ok: false });
          findings.push({
            ruleId: 'VALUE_CELL_MULTI_KV_UNBROKEN',
            severity: 'ERROR',
            sectionNumber: sNum,
            message: `[S${sNum} r${row.rowIndex}.p${pi}] 值格单段粘连多组键值对未换行: "${pTxt.slice(0, 60)}"`
          });
        }
      }
    }
  }

  const unresolvedReds = Array.isArray(ctx2Structured?.contentPolicyReviews)
    ? ctx2Structured.contentPolicyReviews.filter((r) => r && r.severity === 'RED_WARNING' && r.resolvedByAgent !== true)
    : [];
  for (const r of unresolvedReds) {
    checks.push({ param: `context2[S${r.sectionNumber}].${r.issue || 'RED_WARNING'}`, ok: false });
    findings.push({
      ruleId: 'CONTEXT2_UNRESOLVED_RED_WARNING',
      severity: 'ERROR',
      sectionNumber: r.sectionNumber,
      message: `[S${r.sectionNumber}] Context 2 存在未消解标红告警 (${r.issue}): ${String(r.reason || r.text || '').slice(0, 80)}`
    });
  }

  return {
    ok: findings.filter((f) => f.severity === 'ERROR').length === 0,
    checkedRows,
    checks,
    findings
  };
}

export function auditDeliverableFingerprintsAndRoles({
  outputPlainText = '',
  context1 = null,
  context2 = null,
  governed = null,
  entityPreset = null,
  userPolicy = null,
  footerParagraphs = null,
  footerText = '',
  modelCode = '',
  headerFooterSchema = null
} = {}) {
  const findings = [];
  let fingerprintCheck = { ok: true, missingCas: [], missingNumbers: [] };
  const scopedContext2 = buildPresetScopedContext2(context2, entityPreset, userPolicy);

  if (scopedContext2 && (!outputPlainText || !String(outputPlainText).trim())) {
    findings.push({
      ruleId: 'CONTENT_DELIVERABLE_EMPTY',
      severity: 'ERROR',
      message: '交付物抽取正文为空，无法核验 Context2 事实指纹守恒'
    });
  } else if (scopedContext2 && outputPlainText) {
    fingerprintCheck = verifyFactFingerprints(scopedContext2, outputPlainText);
    if (!fingerprintCheck.ok) {
      findings.push({
        ruleId: 'CONTENT_FINGERPRINT_LOSS',
        severity: 'ERROR',
        message: `产出物丢失 Context2 事实指纹 (标识符缺失: ${fingerprintCheck.missingCas.join(',') || '无'}, 数字缺失: ${fingerprintCheck.missingNumbers.slice(0, 8).join(',') || '无'})`
      });
    }
    const requiresTranslation = context2?.validation?.requiresTranslation !== false;
    const fidelityIssues = requiresTranslation ? (context2?.validation?.fidelityIssues || []) : [];
    for (const fi of fidelityIssues) {
      findings.push({
        ruleId: fi.ruleId || 'BILINGUAL_FIDELITY_VIOLATION',
        severity: 'ERROR',
        message: `[S${fi.sectionNumber} ${fi.slotId}] ${fi.message}`
      });
    }
  }

  if (context1 && governed) {
    const exo = auditExogenousInjection(context1, governed);
    for (const iss of exo.issues) {
      findings.push({
        ruleId: iss.code,
        severity: 'ERROR',
        message: iss.message
      });
    }
  }

  findings.push(...auditFooterDeliverableMetadata({ footerParagraphs, footerText, modelCode, headerFooterSchema }));

  return { ok: findings.length === 0, fingerprintCheck, findings };
}

export function auditPdfDeliverables(pdfPaths = [], { pdfConverterUsed = false, paginationPolicy = null, requirePageFillProbe = true, fileIo = fs } = {}) {
  const rawMinFill = paginationPolicy?.minNonFinalPageFillRatio;
  const minFillRatio = rawMinFill !== undefined ? Number(rawMinFill) : 0.50;
  const topMarginRatio = paginationPolicy?.topMarginRatio !== undefined ? Number(paginationPolicy.topMarginRatio) : 0.12;
  const bottomLimitRatio = paginationPolicy?.bottomLimitRatio !== undefined ? Number(paginationPolicy.bottomLimitRatio) : 0.90;
  const validPaginationPolicy = Number.isFinite(minFillRatio)
    && minFillRatio > 0
    && minFillRatio <= 1
    && Number.isFinite(topMarginRatio)
    && Number.isFinite(bottomLimitRatio)
    && topMarginRatio >= 0
    && topMarginRatio < bottomLimitRatio
    && bottomLimitRatio <= 1;
  const results = [];
  for (const pdfPath of pdfPaths) {
    if (!pdfPath || !fileIo.existsSync(pdfPath)) {
      results.push({
        file: path.basename(pdfPath || 'unknown.pdf'),
        validPdfHeader: false,
        hasEofMarker: false,
        viaStandardConverter: Boolean(pdfConverterUsed),
        findings: [{ ruleId: 'PDF_FILE_MISSING', severity: 'ERROR', message: `缺失 PDF 交付物: ${pdfPath}` }],
        ok: false
      });
      continue;
    }
    const buf = fileIo.readFileSync(pdfPath);
    const validPdfHeader = buf.subarray(0, 5).toString('ascii') === '%PDF-';
    const hasEofMarker = buf.lastIndexOf('%%EOF') !== -1;
    const findings = [];
    if (!validPaginationPolicy) {
      findings.push({
        ruleId: 'PDF_INVALID_PAGINATION_POLICY',
        severity: 'ERROR',
        message: `${path.basename(pdfPath)} 分页填充策略参数无效 (minFillRatio=${minFillRatio}, top=${topMarginRatio}, bottom=${bottomLimitRatio})`
      });
    }
    if (!validPdfHeader) {
      findings.push({ ruleId: 'PDF_INVALID_HEADER', severity: 'ERROR', message: `${path.basename(pdfPath)} 缺少 %PDF- 文件头` });
    }
    if (!hasEofMarker) {
      findings.push({ ruleId: 'PDF_MISSING_EOF', severity: 'ERROR', message: `${path.basename(pdfPath)} 末尾未检测到 %%EOF 结束标记` });
    }
    if (!pdfConverterUsed) {
      findings.push({ ruleId: 'PDF_BYPASSED_CONVERTER', severity: 'ERROR', message: `${path.basename(pdfPath)} 未经标准 PDF 转换器产出` });
    }
    const fillProbe = (validPdfHeader && validPaginationPolicy)
      ? inspectPdfPageFillRatios(pdfPath, { topMarginRatio, bottomLimitRatio })
      : { available: false, pageFills: null, errors: [validPaginationPolicy ? 'INVALID_HEADER' : 'INVALID_PAGINATION_POLICY'] };
    const pageFills = fillProbe.available ? fillProbe.pageFills : null;
    if (validPdfHeader && validPaginationPolicy && !fillProbe.available && requirePageFillProbe !== false) {
      findings.push({
        ruleId: 'PDF_PAGE_FILL_PROBE_FAILED',
        severity: 'ERROR',
        message: `${path.basename(pdfPath)} 无法解析页面渲染布局 (${fillProbe.errors.join('; ')})`
      });
    }
    if (Array.isArray(pageFills) && pageFills.length >= 2 && validPaginationPolicy) {
      for (let i = 0; i < pageFills.length - 1; i++) {
        const pf = pageFills[i];
        if (pf.fillRatio < minFillRatio) {
          findings.push({
            ruleId: 'PDF_HALF_PAGE_BLANK_RISK',
            severity: 'ERROR',
            message: `${path.basename(pdfPath)} 第 ${pf.page}/${pageFills.length} 页正文填充率仅 ${(pf.fillRatio * 100).toFixed(1)}%（低于阈值 ${(minFillRatio * 100).toFixed(0)}%），存在大半页异常空白`
          });
        }
      }
    }
    const hasPdfErrors = findings.some((f) => f.severity === 'ERROR');
    results.push({
      file: path.basename(pdfPath),
      sizeBytes: buf.length,
      validPdfHeader,
      hasEofMarker,
      viaStandardConverter: Boolean(pdfConverterUsed),
      pageFills,
      findings,
      ok: !hasPdfErrors && validPdfHeader && Boolean(pdfConverterUsed)
    });
  }
  return results;
}

export function applyStructuralOutputGuards(results = [], ssotCtx = null, effectivePolicy = null) {
  const roleAliases = effectivePolicy?.roleAliases ?? null;
  const langSuffixMap = effectivePolicy?.languageFieldSuffixes || ssotCtx?.languageFieldSuffixes || null;
  const targetLang = ssotCtx?.targetLang || '';
  const sourceLang = ssotCtx?.sourceLanguage || '';
  for (const res of results) {
    for (const sec of res.outputTopology?.sections || []) {
      const sNum = Number(sec.sectionNumber);
      const rows = sec.rows || [];
      const hasExtTitle = Boolean(sec.hasExternalTitle);
      const bodyStartIdx = hasExtTitle ? 0 : 1;

      if (!hasExtTitle) {
        const hdrText = String(rows[0]?.cells?.[0]?.styleProto?.text || rows[0]?.cells?.[0]?.text || '').trim();
        if (hdrText && /^\d+\.\s*[a-zA-Z]{1,3}\d+\s*[.．、]/.test(hdrText)) {
          res.findings.push({
            ruleId: 'CORRUPTED_SECTION_HEADER_PREFIX',
            severity: 'ERROR',
            sectionNumber: sNum,
            message: `[S${sNum} r0] 章节标题存在重复/脏编号前缀: "${hdrText}"`
          });
          res.ok = false;
        }
      }

      if (sec.layoutType === 'FULL_WIDTH_OUTLINE') {
        for (let ri = bodyStartIdx; ri < rows.length; ri++) {
          const outlineParas = rows[ri]?.cells?.[0]?.styleProto?.paragraphs || [];
          for (let pi = 0; pi < outlineParas.length - 1; pi++) {
            const op = outlineParas[pi];
            const opTxt = String(op?.text || '').trim();
            const derivedRole = op?.roleParamsKey || op?.role || (
              /^\d+(?:\.\d+)+/.test(opTxt)
                ? 'SEQUENCED_LABEL'
                : (op?.bold === true ? 'SUB_LABEL' : '')
            );
            const normRole = normalizeRoleKey(derivedRole, derivedRole, roleAliases);
            const emptyHeading = isEmptyHeadingParagraph(opTxt, normRole, op);
            if (emptyHeading && op?.keepNext !== true) {
              res.findings.push({
                ruleId: 'OUTLINE_HEADING_MISSING_KEEP_NEXT',
                severity: 'ERROR',
                sectionNumber: sNum,
                message: `[S${sNum} r${rows[ri].rowIndex}.p${pi}] 通栏大纲空值标题/子标签 "${opTxt.slice(0, 32)}" 缺失 w:keepNext，存在跨页孤行风险`
              });
              res.ok = false;
            }
          }
        }
      }

      for (let ri = bodyStartIdx; ri < rows.length; ri++) {
        const cells = rows[ri]?.cells || [];
        if (cells.length >= 3) {
          const nonEmptyPCounts = cells
            .filter((c) => String(c?.styleProto?.text || c?.text || '').trim().length > 0)
            .map((c) => Number(c?.styleProto?.paragraphsCount || c?.styleProto?.paragraphs?.length || 1));
          if (nonEmptyPCounts.length >= 3) {
            const singleCols = nonEmptyPCounts.filter((n) => n === 1);
            const multiCols = nonEmptyPCounts.filter((n) => n >= 2);
            if (singleCols.length === 1 && multiCols.length >= 2 && multiCols.every((n) => n === multiCols[0])) {
              res.findings.push({
                ruleId: 'MULTI_COL_PARAGRAPH_DESYNC',
                severity: 'ERROR',
                sectionNumber: sNum,
                message: `[S${sNum} r${rows[ri].rowIndex}] 多列数据行各列段落数失配 (${nonEmptyPCounts.join(' / ')})，疑似单列换行被压缩为空格`
              });
              res.ok = false;
            }
          }
        }
      }

      if (!ssotCtx || sec.layoutType === 'FULL_WIDTH_OUTLINE') continue;
      const kvRows = rows.filter((r, idx) => idx >= bodyStartIdx && (r.cells || []).length === 2).length;
      const rawCtxNodes = ssotCtx?.unifiedNodes?.[sNum] || ssotCtx?.sections?.[sNum]?.items || [];
      const secItems = Array.isArray(ssotCtx?.sections?.[sNum]?.items) ? ssotCtx.sections[sNum].items : [];
      if (kvRows > 0) {
        const expectedExplanations = Array.isArray(rawCtxNodes)
          ? rawCtxNodes.filter((n) => normalizeRoleKey(n?.roleParam?.roleKey || n?.roleParamsKey || n?.role || '', '', roleAliases) === 'EXPLANATION')
          : [];
        if (expectedExplanations.length > 0) {
          const actualUnseqOneCol = rows.filter((r, idx) => {
            if (idx < bodyStartIdx || (r.cells || []).length !== 1) return false;
            const c0Txt = String(r.cells[0]?.styleProto?.text || r.cells[0]?.text || '').trim();
            return !/^\d+\.\d+/.test(c0Txt);
          }).length;
          if (actualUnseqOneCol < expectedExplanations.length) {
            res.findings.push({
              ruleId: 'MIXED_KV_EXPLANATION_CONSERVATION_FAILED',
              severity: 'ERROR',
              sectionNumber: sNum,
              message: `[S${sNum}] 混合 KV 章节实际无序号单列说明行 (${actualUnseqOneCol}) 少于 Context 2 SSOT 期望 EXPLANATION 项数 (${expectedExplanations.length})，疑似行塌缩或漏行`
            });
            res.ok = false;
          }
        }
        if (secItems.length > 0) {
          const declaredSeqs = new Set();
          for (const it of [...secItems, ...(Array.isArray(rawCtxNodes) ? rawCtxNodes : [])]) {
            if (it?.seq) declaredSeqs.add(String(it.seq).trim());
            const candTexts = collectDeclaredLocalizedStrings(it, ['text', 'label'], targetLang, sourceLang, langSuffixMap);
            const firstCellStr = getItemCells(it, targetLang, langSuffixMap)[0] || getItemCells(it, sourceLang, langSuffixMap)[0];
            if (firstCellStr) candTexts.push(String(firstCellStr));
            for (const f of candTexts) {
              const m = String(f || '').trim().match(/^(\d+\.\d+)/);
              if (m) declaredSeqs.add(m[1]);
            }
          }
          if (declaredSeqs.size > 0) {
            for (let ri = bodyStartIdx; ri < rows.length; ri++) {
              const c0Txt = String(rows[ri]?.cells?.[0]?.styleProto?.text || rows[ri]?.cells?.[0]?.text || '').trim();
              const sm = c0Txt.match(/^(\d+\.\d+)/);
              if (sm && !declaredSeqs.has(sm[1])) {
                res.findings.push({
                  ruleId: 'SPURIOUS_SUBSECTION_NUMBER',
                  severity: 'ERROR',
                  sectionNumber: sNum,
                  message: `[S${sNum} r${rows[ri].rowIndex}] 产出物出现 Context 2 SSOT 未声明的子节编号 ${sm[1]} ("${c0Txt.slice(0, 32)}")，疑似模板残留编号泄漏`
                });
                res.ok = false;
              }
            }
          }
        }
      }
    }
  }
  return results;
}
