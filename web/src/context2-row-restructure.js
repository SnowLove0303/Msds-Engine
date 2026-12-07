/**
 * L2 纯通用行表格/混排章节 Agent 结构重组物化器 (context2-row-restructure.js)
 *
 * 职责：
 * 1. 当 Agent 在 Context 2 审校中对非 FULL_WIDTH_STRUCTURED 章节（行表格/混排章节）执行
 *    合并、拆分、统一标签重构或网格形态转换时，将提交的 unifiedNodes[s] 无损物化为
 *    ctx2Structured.sections[s].items 规范槽位（支持 2_COL_KV 多行 \n 值格与 1_COL_MERGED）；
 * 2. 自动按 4 级优先级解析缺失的英文译文（支持多行 \n 逐行翻译拼接）；
 * 3. 在重组后重算中文残留与双向保真/事实指纹校验状态，确保“允许结构重组、严禁漏译或改丢事实”。
 *
 * 零业务字面量、零章节号硬编码、零 DB/FS 直连（纯机制模块）。
 */

import {
  resolveTranslationWithPriority,
  auditBilingualSegmentFidelity,
  verifyFactFingerprints
} from './context-universal-governor.js';
import { isTranslatableProseForReverseZh } from './source-language-primitives.js';

const MERGED_ONLY_ROLES = new Set([
  'SECTION_HEADER',
  'EXPLANATION',
  'REGULATION_ITEM',
  'PREAMBLE_ROW',
  'NOTE_ROW',
  'FULL_WIDTH_STRUCTURED'
]);

const DEFAULT_BOLD_LABEL_ROLES = new Set([
  'SECTION_HEADER',
  'PARENT_HEADER',
  'PARENT_LABEL',
  'SEQUENCED_LABEL',
  'SEQ_LABEL',
  'SUB_LABEL',
  'KV_PAIR',
  'SUB_LABEL_KV',
  'TABLE_HEADER'
]);

function hasCjk(str) {
  return /[\u4e00-\u9fff]/.test(String(str || ''));
}

function resolveMultilineEn(cnText, explicitEn, { runtimeTranslations, userTmMap, targetLang = 'en' } = {}) {
  const direct = String(explicitEn || '').trim();
  if (direct && !hasCjk(direct)) return direct;
  const cn = String(cnText || '').replace(/\r\n?/g, '\n').trim();
  if (!cn) return direct || '';

  const whole = resolveTranslationWithPriority({
    sourceText: cn,
    targetLang,
    runtimeTranslations,
    userTmMap
  });
  if (whole.status === 'RESOLVED' && whole.text && !hasCjk(whole.text)) {
    return whole.text;
  }

  if (cn.includes('\n')) {
    const lines = cn.split('\n');
    const resolvedLines = lines.map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return '';
      const r = resolveTranslationWithPriority({
        sourceText: trimmed,
        targetLang,
        runtimeTranslations,
        userTmMap
      });
      return (r.status === 'RESOLVED' && r.text) ? r.text : trimmed;
    });
    return resolvedLines.join('\n');
  }

  return direct || cn;
}

/**
 * 判断非通栏章节是否由 Agent 执行了行级结构重组（而非仅确认角色/缩进）
 */
export function isRowSectionRestructuredByAgent({
  sectionKey,
  existingItems = [],
  unifiedNodes = [],
  activeSubmission = null
} = {}) {
  if (!Array.isArray(unifiedNodes) || unifiedNodes.length === 0) return false;
  const explicitList = Array.isArray(activeSubmission?.restructuredSections)
    ? activeSubmission.restructuredSections.map((x) => String(x))
    : [];
  if (explicitList.includes(String(sectionKey))) return true;
  if (unifiedNodes.some((n) => n?.restructuredByAgent === true)) return true;

  const nonFwNodes = unifiedNodes.filter((n) => n && n.gridType !== 'full_width' && n.lineIndex === undefined);
  if (nonFwNodes.length === 0) return false;

  const existingBodyCount = existingItems.filter((i) => i && i.role !== 'SECTION_HEADER' && i.role !== 'MIGRATED_TO_S2').length;
  const submittedBodyCount = nonFwNodes.filter((n) => (n.roleParamsKey || n.role) !== 'SECTION_HEADER').length;
  if (submittedBodyCount > 0 && submittedBodyCount !== existingBodyCount) return true;

  if (nonFwNodes.some((n) =>
    n.labelCn !== undefined
    || n.valueCn !== undefined
    || Array.isArray(n.cellsCn)
    || Array.isArray(n.cellsEn)
    || Boolean(n.placement?.gridType)
  )) {
    return true;
  }
  return false;
}

/**
 * 将 Agent 重组提交的 unifiedNodes[s] 物化为标准 ctx2Structured.sections[s].items 数组
 */
export function materializeRestructuredRowItems({
  existingItems = [],
  submittedNodes = [],
  runtimeTranslations = null,
  userTmMap = null,
  targetLang = 'en'
} = {}) {
  const existingHeader = existingItems.find((i) => i?.role === 'SECTION_HEADER') || null;
  const trOpts = { runtimeTranslations, userTmMap, targetLang };
  const result = [];

  const firstNodeRole = submittedNodes[0]?.roleParamsKey || submittedNodes[0]?.role || '';
  const hasSubmittedHeader = firstNodeRole === 'SECTION_HEADER';
  if (!hasSubmittedHeader && existingHeader) {
    result.push({ ...existingHeader, rowIndex: 0 });
  }

  let nextRowIdx = result.length;
  for (const node of submittedNodes) {
    if (!node || typeof node !== 'object') continue;
    const role = String(node.roleParamsKey || node.role || 'SUB_LABEL');
    if (role === 'SECTION_HEADER') {
      const hdrCn = String(node.textCn || existingHeader?.textCn || '').trim();
      const hdrEn = resolveMultilineEn(hdrCn, node.textEn || existingHeader?.textEn || '', trOpts);
      result.push({
        ...(existingHeader || {}),
        rowIndex: 0,
        role: 'SECTION_HEADER',
        bold: true,
        textCn: hdrCn,
        textEn: hdrEn,
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
      });
      nextRowIdx = Math.max(nextRowIdx, result.length);
      continue;
    }

    if ((Array.isArray(node.cellsCn) && node.cellsCn.length >= 3) || (Array.isArray(node.cellsEn) && node.cellsEn.length >= 3)) {
      const cellsCn = Array.isArray(node.cellsCn)
        ? node.cellsCn.map((c) => String(c ?? '').trim())
        : node.cellsEn.map((c) => String(c ?? '').trim());
      const cellsEn = Array.isArray(node.cellsEn) && node.cellsEn.length === cellsCn.length
        ? node.cellsEn.map((c, ci) => resolveMultilineEn(cellsCn[ci], c, trOpts))
        : cellsCn.map((c) => resolveMultilineEn(c, '', trOpts));
      result.push({
        rowIndex: nextRowIdx++,
        role,
        roleParamsKey: role,
        bold: role === 'TABLE_HEADER' || Boolean(node.boldLabel),
        cellsCn,
        cellsEn,
        hierarchyLevel: Number.isFinite(Number(node.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
        placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols: cellsCn.map((_, ci) => ci) }
      });
      continue;
    }

    const rawLabelCn = String(node.labelCn ?? node.labelText ?? '').trim();
    const rawValueCn = String(node.valueCn ?? node.valueText ?? '').trim();
    const rawTextCn = String(node.textCn ?? (rawLabelCn && rawValueCn ? `${rawLabelCn} ${rawValueCn}` : (rawLabelCn || rawValueCn))).trim();
    const explicitGrid = node.placement?.gridType || node.gridType || '';
    const isTwoCol = explicitGrid === '2_COL_KV'
      || (!explicitGrid && !MERGED_ONLY_ROLES.has(role) && Boolean(rawLabelCn) && (node.valueCn !== undefined || node.valueText !== undefined));

    const seqMatch = (rawLabelCn || rawTextCn).match(/^(\d+\.\d+)(?!\d)/);
    const seq = node.seq !== undefined ? node.seq : (seqMatch ? seqMatch[1] : null);
    const cleanKey = (rawLabelCn || rawTextCn)
      .replace(/^\d+\.\d+[\s\t]*/, '')
      .replace(/[：:\s]/g, '');

    if (isTwoCol) {
      const labelEn = resolveMultilineEn(rawLabelCn, node.labelEn, trOpts);
      const valueEn = resolveMultilineEn(rawValueCn, node.valueEn, trOpts);
      result.push({
        rowIndex: nextRowIdx++,
        role,
        roleParamsKey: role,
        seq,
        labelCn: rawLabelCn,
        cleanKey,
        valueCn: rawValueCn,
        textCn: rawTextCn || `${rawLabelCn} ${rawValueCn}`.trim(),
        labelEn,
        valueEn,
        textEn: [labelEn, valueEn].filter(Boolean).join(' '),
        boldLabel: node.boldLabel !== undefined ? Boolean(node.boldLabel) : true,
        boldValue: node.boldValue !== undefined ? Boolean(node.boldValue) : false,
        hierarchyLevel: Number.isFinite(Number(node.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
        placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
      });
    } else {
      const textEn = resolveMultilineEn(rawTextCn, node.textEn, trOpts);
      const labelEn = rawLabelCn ? resolveMultilineEn(rawLabelCn, node.labelEn, trOpts) : '';
      const valueEn = rawValueCn ? resolveMultilineEn(rawValueCn, node.valueEn, trOpts) : '';
      result.push({
        rowIndex: nextRowIdx++,
        role,
        roleParamsKey: role,
        seq,
        labelCn: rawLabelCn,
        cleanKey,
        valueCn: rawValueCn,
        textCn: rawTextCn,
        ...(labelEn ? { labelEn } : {}),
        ...(valueEn ? { valueEn } : {}),
        textEn,
        boldLabel: node.boldLabel !== undefined ? Boolean(node.boldLabel) : DEFAULT_BOLD_LABEL_ROLES.has(role),
        boldValue: Boolean(node.boldValue),
        hierarchyLevel: Number.isFinite(Number(node.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
      });
    }
  }

  return result;
}

/**
 * 在 Agent 结构重组后刷新 ctx2Structured 的验证门禁状态（翻译零中文残留 + 双向保真 + 事实指纹守恒）
 */
export function refreshValidationAfterRestructure(ctx2Structured, context1, restructuredSectionKeys = []) {
  if (!ctx2Structured?.validation || !ctx2Structured?.sections || restructuredSectionKeys.length === 0) {
    return;
  }
  const secSet = new Set(restructuredSectionKeys.map((k) => String(k)));
  const v = ctx2Structured.validation;
  const keptUntranslated = (v.untranslatedItems || []).filter((u) => !secSet.has(String(u.sectionNumber)));
  const keptFidelity = (v.fidelityIssues || []).filter((f) => !secSet.has(String(f.sectionNumber)));

  const isEnSource = (ctx2Structured.sourceLanguage || v.sourceLanguage) === 'en';
  const checkUntranslatedPair = (sNum, slot, fieldCn, fieldEn, cn, en, role) => {
    if (isEnSource) {
      if (v.requiresTranslation && isTranslatableProseForReverseZh(cn)) {
        keptUntranslated.push({ sectionNumber: sNum, slot, field: fieldCn, missingLang: 'zh', cnSource: en, enSource: en, currentCn: cn, currentEn: en });
      } else if (v.requiresTranslation && hasCjk(cn) && en) {
        for (const iss of auditBilingualSegmentFidelity(cn, en).issues) {
          keptFidelity.push({ sectionNumber: sNum, slotId: slot, role, ...iss, cnSource: cn, currentEn: en });
        }
      }
      return;
    }
    if (cn) {
      if (!en || hasCjk(en)) {
        keptUntranslated.push({ sectionNumber: sNum, slot, field: fieldEn, cnSource: cn, currentEn: en });
      }
      for (const iss of auditBilingualSegmentFidelity(cn, en).issues) {
        keptFidelity.push({ sectionNumber: sNum, slotId: slot, role, ...iss, cnSource: cn, currentEn: en });
      }
    }
  };

  for (const sKey of secSet) {
    const sNum = Number(sKey);
    const items = ctx2Structured.sections?.[sKey]?.items || ctx2Structured.sections?.[sNum]?.items || [];
    for (const item of items) {
      if (!item || item.role === 'SECTION_HEADER' || item.role === 'MIGRATED_TO_S2') continue;
      if (item.role === 'FULL_WIDTH_STRUCTURED') {
        for (const sub of (item.lines || [])) {
          const cn = String(sub?.textCn || '').trim();
          const en = String(sub?.textEn || '').trim();
          checkUntranslatedPair(sNum, `L${sub.lineIndex}`, 'textCn', 'textEn', cn, en, item.role);
        }
      } else if (item.placement?.gridType === 'MULTI_COL_TABLE' || item.placement?.gridType === '3_COL_TABLE' || (Array.isArray(item.cellsCn) && item.cellsCn.length >= 3)) {
        const len = Math.max(item.cellsCn?.length || 0, item.cellsEn?.length || 0);
        for (let ci = 0; ci < len; ci++) {
          const cn = String(item.cellsCn?.[ci] || '').trim();
          const en = String(item.cellsEn?.[ci] || '').trim();
          checkUntranslatedPair(sNum, `R${item.rowIndex}C${ci}`, `cellsCn[${ci}]`, `cellsEn[${ci}]`, cn, en, item.role);
        }
      } else if (item.placement?.gridType === '2_COL_KV') {
        const pairs = [
          { fieldCn: 'labelCn', fieldEn: 'labelEn', slotId: `R${item.rowIndex}.lbl`, cn: item.labelCn, en: item.labelEn },
          { fieldCn: 'valueCn', fieldEn: 'valueEn', slotId: `R${item.rowIndex}.val`, cn: item.valueCn, en: item.valueEn }
        ];
        for (const p of pairs) {
          checkUntranslatedPair(sNum, p.slotId, p.fieldCn, p.fieldEn, String(p.cn || '').trim(), String(p.en || '').trim(), item.role);
        }
      } else {
        const cn = String(item.textCn || item.valueCn || '').trim();
        const en = String(item.textEn || item.valueEn || '').trim();
        checkUntranslatedPair(sNum, `R${item.rowIndex}`, 'textCn', 'textEn', cn, en, item.role);
      }
    }
  }

  const missingCasAll = new Set();
  const missingNumsAll = new Set();
  for (const sKey of secSet) {
    const rawSec = context1?.sections?.[sKey] || context1?.sections?.[Number(sKey)] || null;
    if (!rawSec || !Array.isArray(rawSec.rows)) continue;
    const srcCellTexts = [];
    for (const r of rawSec.rows) {
      if (r?.rowIndex === 0) continue;
      for (const c of (r?.cells || [])) {
        if (c?.text) srcCellTexts.push(String(c.text));
      }
    }
    if (srcCellTexts.length === 0) continue;
    const dstSec = ctx2Structured.sections?.[sKey] || ctx2Structured.sections?.[Number(sKey)] || { items: [] };
    const secFp = verifyFactFingerprints(srcCellTexts.join('\n'), { sections: { [sKey]: dstSec } });
    for (const cas of (secFp.missingCas || [])) missingCasAll.add(cas);
    for (const num of (secFp.missingNumbers || [])) missingNumsAll.add(num);
  }
  const totalItems = Object.values(ctx2Structured.sections || {}).reduce(
    (acc, sec) => acc + (Array.isArray(sec?.items) ? sec.items.length : 0),
    0
  );
  const existingCasMismatches = Array.isArray(v.casMismatches) ? v.casMismatches : [];
  const mergedCasMismatches = Array.from(new Set([...existingCasMismatches, ...missingCasAll]));
  v.totalItems = totalItems;
  v.casMismatches = mergedCasMismatches;
  v.casMismatchCount = mergedCasMismatches.length;
  v.factFingerprintOk = Boolean(v.factFingerprintOk !== false) && missingCasAll.size === 0 && missingNumsAll.size === 0;
  ctx2Structured.fingerprintCheck = {
    ...(ctx2Structured.fingerprintCheck || {}),
    restructuredSectionsOk: missingCasAll.size === 0 && missingNumsAll.size === 0,
    missingCas: Array.from(missingCasAll),
    missingNumbers: Array.from(missingNumsAll)
  };
  v.untranslatedItems = keptUntranslated;
  v.untranslatedCount = keptUntranslated.length;
  v.needsAgentTranslation = Boolean(v.requiresTranslation) && keptUntranslated.length > 0;
  v.fidelityIssues = keptFidelity;
  v.bilingualFidelityOk = keptFidelity.length === 0;
  v.isValid = v.emptySectionsCount === 0
    && v.totalItems > 0
    && v.factFingerprintOk
    && (!v.requiresTranslation || (v.untranslatedCount === 0 && v.fidelityIssues.length === 0));
}
