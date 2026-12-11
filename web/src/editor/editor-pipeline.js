import fs from 'node:fs';
import { verifyFactFingerprints } from '../context-universal-governor.js';
import { bindLeadingIntroKeepNext } from '../topology-pagination-primitives.js';
import { normalizeRoleKey } from '../topology-classification-schema.js';
import {
  loadDocx,
  clearSectionValues,
  deleteRow as deleteDocxRow,
  W_NS
} from '../ooxml-io.js';
import {
  clearParagraphIndent,
  setCellVerticalCenter
} from './cell-ops.js';
import {
  applyUnifiedTypographyProjection
} from './typography-projector.js';
import {
  synchronizeSessionTableGeometry
} from './table-geometry-sync.js';
import {
  getRegisteredL1ConfigProvider,
  resolveExplicitTemplateLanguageIsEn
} from './template-registry.js';
import {
  createCheckpoint,
  rollbackSession,
  saveSession,
  clearTemplateValues,
  clearSectionValuesInSession,
  restoreSectionInSession,
  writeCellValueToSession,
  writeRichTextToSession,
  writeFullWidthSection,
  resequenceSectionLabels,
  applyCompanyPreset,
  insertRowIntoSession,
  deleteRowFromSession,
  deleteColumnFromSession,
  mergeCellsInSession
} from './work-session.js';
import {
  applyAdaptiveRuler,
  enforceFlushLeftValues,
  morphToFullWidth,
  morphToMultiColumn,
  reshapeTableRows,
  insertRowAfter,
  deleteRow,
  mergeCells,
  validateTopologicalInvariants
} from './table-reshape.js';

export function checkpoint(session, name = 'default') {
  return createCheckpoint(session, name);
}

/**
 * 事务回滚通道 (Rollback - 便捷别名)
 */
export function rollback(session, name = 'default') {
  return rollbackSession(session, name);
}

export function centerMultiColumnGrid(session, sectionNumber, options = {}) {
  const secNum = Number(sectionNumber);
  if (!Number.isFinite(secNum) || secNum <= 0) return { success: false };
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record || !Array.isArray(record.rows)) return { success: false };

  const minCols = Number(options.minCols || 2);
  const groupPat = options.groupHeaderPattern || session.userPolicy?.multiColGroupHeaderPattern || null;
  const groupRe = groupPat ? new RegExp(groupPat, 'i') : null;
  const explicitStartIdx = Number.isInteger(options.startRowIndex) ? options.startRowIndex : null;
  const firstMultiIdx = record.rows.findIndex((r, idx) => idx > 0 && (r.cells || []).length >= minCols);
  const startIdx = explicitStartIdx !== null ? explicitStartIdx : (firstMultiIdx > 0 ? firstMultiIdx : 1);

  for (let rIdx = startIdx; rIdx < record.rows.length; rIdx++) {
    const row = record.rows[rIdx];
    const cells = row.cells || [];
    if (cells.length < minCols) continue;
    const rowTxt = cells.map(c => c.text || '').join(' ').trim();
    if (groupRe && groupRe.test(rowTxt)) continue;
    for (const cell of cells) {
      if (!cell?.node) continue;
      const doc = cell.node.ownerDocument || session.engine.documentXml;
      setCellVerticalCenter(cell.node, doc);
      const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
      for (const p of ps) {
        let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
        if (!pPr) {
          pPr = doc.createElementNS(W_NS, 'w:pPr');
          p.insertBefore(pPr, p.firstChild);
        }
        clearParagraphIndent(pPr);
        let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')?.[0];
        if (!jc) {
          jc = doc.createElementNS(W_NS, 'w:jc');
          pPr.appendChild(jc);
        }
        jc.setAttributeNS(W_NS, 'w:val', 'center');
      }
    }
  }
  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum };
}

export function formatSection3GridCenter(session, targetSectionNumber = 3, options = {}) {
  return centerMultiColumnGrid(session, targetSectionNumber, { minCols: 3, ...options });
}

/**
 * 编辑器智能安全剪枝原语 (Safe Topological Row Pruning - REQ-EDT-PRUNE-01~02)
 * 在执行删行前校验父子层级关系：若候选行属于父级分类题头（如 Hand protection / 8.1 控制参数 / 1.3 供应商信息）
 * 且下方仍存在至少一个存活的有效子行，则拒绝误删，保护文档树结构完整性。
 */
export function pruneRowsSafely(session, sectionNumber, rowIndices = []) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record || !Array.isArray(record.rows)) return { success: false, deleted: [], protected: [] };

  const deleteSet = new Set(rowIndices.map(Number));
  const sortedDesc = Array.from(deleteSet).sort((a, b) => b - a);
  const ctx2Nodes = session.context2?.unifiedNodes?.[sectionNumber]
    || session.context2?.classificationSections?.[sectionNumber]
    || session.context2?.sections?.[sectionNumber]?.items
    || session.context2?.sections?.[sectionNumber]
    || [];
  const l1Pol = session.userPolicy || getRegisteredL1ConfigProvider()?.resolveUserGovernanceContext?.()?.policy || {};
  const parentPats = l1Pol?.sourceAdapterRules?.parentHeaderPatterns || [];

  const deleted = [];
  const protectedRows = [];

  for (const rIdx of sortedDesc) {
    const row = record.rows[rIdx];
    if (!row) continue;
    const c0Text = String(row.cells?.[0]?.text || '').trim();
    const normLabelCmp = (s) => String(s || '').replace(/[\s：:]+/g, '').toLowerCase();
    const c0Norm = normLabelCmp(c0Text);
    const matchesNodeText = (n, txt) => {
      if (!n || typeof n !== 'object') return false;
      const cands = [];
      for (const k of ['text', 'labelText', 'label']) {
        if (typeof n[k] === 'string' && n[k].trim()) cands.push(n[k]);
      }
      for (const [k, v] of Object.entries(n)) {
        if (/^(?:text|label)[A-Z]/.test(k) && typeof v === 'string' && v.trim()) cands.push(v);
      }
      if (Array.isArray(n.cells) && n.cells[0]) cands.push(n.cells[0]);
      for (const locKey of ['localized', 'translations']) {
        if (n[locKey] && typeof n[locKey] === 'object') {
          for (const entry of Object.values(n[locKey])) {
            if (entry && typeof entry.text === 'string' && entry.text.trim()) cands.push(entry.text);
            if (entry && typeof entry.label === 'string' && entry.label.trim()) cands.push(entry.label);
          }
        }
      }
      return cands.some((c) => c.trim() === txt || (c0Norm && normLabelCmp(c) === c0Norm));
    };
    const ctxNode = Array.isArray(ctx2Nodes)
      ? ctx2Nodes.find((n) => matchesNodeText(n, c0Text))
      : null;
    const rawCtxRole = ctxNode ? (ctxNode.roleParam?.roleKey || ctxNode.roleParamsKey || ctxNode.roleKey || ctxNode.role || '') : '';
    const ctxRole = rawCtxRole ? normalizeRoleKey(rawCtxRole, '') : '';
    const isParentByCtx2 = ctxRole === 'PARENT_LABEL';
    const isParentByL1 = parentPats.some((pat) => {
      try {
        return new RegExp(pat, 'i').test(c0Text);
      } catch (patErr) {
        console.warn('[template-editor] invalid parentHeaderPattern:', pat, patErr?.message || patErr);
        return false;
      }
    });
    let prevIdx = rIdx - 1;
    while (prevIdx > 0 && deleteSet.has(prevIdx)) prevIdx--;
    const prevRow = prevIdx >= 0 ? record.rows[prevIdx] : null;
    const prevC0Text = String(prevRow?.cells?.[0]?.node?.textContent ?? prevRow?.cells?.[0]?.text ?? '').trim();
    const prevValText = (prevRow?.cells || []).slice(1).map((c) => String(c?.node?.textContent ?? c?.text ?? '').trim()).join('');
    const precededByEmptyActiveSeqParent = Boolean(
      prevRow
      && !deleteSet.has(prevIdx)
      && !prevValText
      && /^\d+\.\d+/.test(prevC0Text)
    );
    const isParentHeader = Boolean(
      isParentByCtx2
      || (isParentByL1 && !ctxNode && !precededByEmptyActiveSeqParent)
    );

    if (isParentHeader) {
      const normHdr = (s) => String(s || '').replace(/[\s：:]+/g, '').toLowerCase();
      const targetHdrNorm = normHdr(c0Text);
      const valColText = (row.cells || []).slice(1).map((c) => (c.text || '').trim()).join('');
      const hasDuplicateSurvivingSibling = !valColText && Boolean(targetHdrNorm) && record.rows.some((otherRow, idx) =>
        idx > 0
        && idx !== rIdx
        && !deleteSet.has(idx)
        && normHdr(otherRow?.cells?.[0]?.text) === targetHdrNorm
      );
      if (hasDuplicateSurvivingSibling) {
        deleteDocxRow(session.engine, record, rIdx);
        deleted.push({ rowIndex: rIdx, text: c0Text });
        continue;
      }
      // 检查后续是否存在不被删除的非空子行
      let hasSurvivingChild = false;
      for (let k = rIdx + 1; k < record.rows.length; k++) {
        if (deleteSet.has(k)) continue;
        const childRow = record.rows[k];
        const childText = (childRow?.cells || []).map(c => (c.text || '').trim()).join('');
        if (childText) {
          hasSurvivingChild = true;
          break;
        }
      }
      if (hasSurvivingChild) {
        protectedRows.push({ rowIndex: rIdx, label: c0Text });
        deleteSet.delete(rIdx);
        continue;
      }
    }

    deleteDocxRow(session.engine, record, rIdx);
    deleted.push(rIdx);
  }

  if (deleted.length > 0) session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, deleted, protected: protectedRows };
}

export const GLOBAL_ROLE_STYLE_TOKENS = {
  getProfile(isEn = false, typographyProfile = null) {
    return {
      isEnglish: isEn,
      fontFamily: typographyProfile?.fontFamily || null,
      asciiFontFamily: typographyProfile?.asciiFontFamily || typographyProfile?.fontFamily || null,
      seqFontFamily: typographyProfile?.seqFontFamily || typographyProfile?.fontFamily || null,
      seqAsciiFontFamily: typographyProfile?.seqAsciiFontFamily || typographyProfile?.asciiFontFamily || typographyProfile?.fontFamily || null,
      labelFontSize: typographyProfile?.labelFontSize || typographyProfile?.valueFontSize || null,
      seqFontSize: typographyProfile?.seqFontSize || typographyProfile?.valueFontSize || typographyProfile?.labelFontSize || null,
      valueFontSize: typographyProfile?.valueFontSize || typographyProfile?.labelFontSize || null,
      tabStops: typographyProfile?.tabStops || null
    };
  },
  getRoleSpec(role, profile) {
    switch (role) {
      case 'SEQ_NUM':
        return { fontFamily: profile.seqFontFamily, asciiFontFamily: profile.seqAsciiFontFamily, fontSize: profile.seqFontSize, bold: true, jc: 'left' };
      case 'LABEL':
        return { fontFamily: profile.fontFamily, fontSize: profile.labelFontSize, bold: true, jc: 'left' };
      case 'BOLD_EXPLANATION':
        return { fontFamily: profile.fontFamily, fontSize: profile.labelFontSize, bold: true, jc: 'left' };
      case 'EXPLANATION':
        return { fontFamily: profile.fontFamily, fontSize: profile.valueFontSize, bold: false, jc: 'left' };
      case 'VALUE':
      default:
        return { fontFamily: profile.fontFamily, fontSize: profile.valueFontSize, bold: false, jc: 'left' };
    }
  }
};

/**
 * 拓扑驱动的编辑器全局几何与字体硬锁 (Apply Topology Typography Lock - REQ-TOPO-LOCK-01~02)
 * 严格以当前模板提取的 typographyProfile 为唯一准绳，统一字号、字体、子题头加粗、单 <w:tab/> 与 420/560 dxa 标尺。
 */
export function applyTopologyTypographyLock(session, typographyProfile = null, paginationPolicy = null, options = {}) {
  const activeTypo = typographyProfile || session.templateProfile?.typographyProfile || null;
  const isEn = resolveExplicitTemplateLanguageIsEn({
    isEnglish: typeof activeTypo?.isEnglish === 'boolean' ? activeTypo.isEnglish : session.isEnglish,
    topology: session.topology
  });
  const activeLang = String(options.language || activeTypo?.language || (isEn ? 'en' : 'zh')).trim().toLowerCase();
  const activeUserPolicy = options.l1Policy
    || session.userPolicy
    || getRegisteredL1ConfigProvider()?.resolveUserGovernanceContext?.({ targetLang: activeLang }, session.userConfigDbPath || null)?.policy
    || {};
  const langFb = activeUserPolicy?.typographyFallbacks?.[isEn ? 'EN' : 'CN'] || {};

  const profile = GLOBAL_ROLE_STYLE_TOKENS.getProfile(isEn, activeTypo);
  const doc = session.engine.documentXml;
  if (!doc) return { success: false };

  const makeRoleResolver = (secNum) => (cellTextVal, colCount = 1) => {
    const norm = (s) => String(s || '').replace(/\u00A0/g, ' ').replace(/：/g, ':').replace(/\s+/g, ' ').trim();
    const txt = norm(cellTextVal);
    if (!txt) return '';
    const rawCtxSec = session.context2?.unifiedNodes?.[secNum]
      || session.context2?.classificationSections?.[secNum]
      || session.context2?.sections?.[secNum]?.items
      || session.context2?.sections?.[secNum]
      || [];
    const expectedGrid = colCount === 1 ? 'full_width' : (colCount === 2 ? 'kv' : 'multi_col');
    const ctxNodes = (Array.isArray(rawCtxSec) ? rawCtxSec : []).filter((n) => {
      const gt = String(n?.gridType || n?.roleParam?.gridType || '').toLowerCase();
      return !gt || gt === expectedGrid;
    });
    const collectNodeCandidates = (n) => {
      const candidates = [];
      for (const base of ['text', 'label']) {
        if (typeof n[base] === 'string') candidates.push(n[base]);
        for (const [k, v] of Object.entries(n)) {
          if (k.startsWith(base) && /^[A-Z]/.test(k.slice(base.length)) && typeof v === 'string') candidates.push(v);
        }
      }
      if (Array.isArray(n.cells) && n.cells[0] !== undefined) candidates.push(n.cells[0]);
      for (const [k, v] of Object.entries(n)) {
        if (/^cells[A-Z]/.test(k) && Array.isArray(v) && v[0] !== undefined) candidates.push(v[0]);
      }
      return candidates.map(norm).filter(Boolean);
    };
    const extractRole = (n) => String(n.roleParam?.roleKey || n.roleParamsKey || n.roleKey || n.role || '').toUpperCase();
    const exactHit = ctxNodes.find((n) => collectNodeCandidates(n).some((c) => c === txt));
    if (exactHit) return extractRole(exactHit);
    if (colCount >= 2) {
      const prefixHit = ctxNodes.find((n) => collectNodeCandidates(n).some((c) => c.startsWith(txt)));
      if (prefixHit) return extractRole(prefixHit);
    }
    return '';
  };

  const { outlineSectionNumbers, nonOutlineRecords, stdWidthDxa } = synchronizeSessionTableGeometry({
    session,
    activeTypo,
    langFb,
    paginationPolicy,
    activeUserPolicy,
    profile,
    deleteRowFn: deleteDocxRow
  });

  // 委托 Unified SSOT Projector 执行全篇字阶/字体/对齐/缩进/Tab/上下标/样式文件/页眉页脚策略投影
  applyUnifiedTypographyProjection(session, {
    isEnglish: isEn,
    language: activeLang,
    typographyProfile: activeTypo,
    docDefaults: session.topology?.docDefaults || null,
    l1Policy: activeUserPolicy,
    typographyFallbacks: activeUserPolicy?.typographyFallbacks || null,
    formulaSuperSubRules: activeUserPolicy?.formulaSuperSubRules || [],
    headerFooterLayoutPolicy: activeUserPolicy?.headerFooterLayoutPolicy || null,
    outlineSectionNumbers,
    preserveMultiColCenter: Boolean(
      options.preserveMultiColCenter
      ?? activeUserPolicy?.preserveMultiColCenter
      ?? (activeUserPolicy?.roleAuditRules?.DATA_ROW?.lockGridCenter || activeTypo?.roles?.DATA_ROW?.align === 'center')
    ),
    useGlobalMultiColTabStop: true,
    emitExplicitTabStop: true,
    syncSupportingXmlFontFamily: true,
    resolveRowRole: ({ sectionNumber, rowIndex, cells, rawCellText, isPreGridExplanationRow, isOutlineSection }) => {
      const resolveCtx = makeRoleResolver(sectionNumber);
      const rk = resolveCtx(rawCellText, cells.length);
      const isExplicitExplanation = rk === 'EXPLANATION';
      let mustBoldSingleCol = false;
      if (cells.length === 1 && !isPreGridExplanationRow && !isOutlineSection && rawCellText) {
        if (rk === 'SUB_LABEL' || rk === 'PARENT_LABEL') mustBoldSingleCol = true;
        else if (rk === 'EXPLANATION' || rk === 'VALUE') mustBoldSingleCol = false;
        else {
          const tplSec = (session.topology?.sections || []).find((s) => Number(s.sectionNumber) === Number(sectionNumber));
          const tplRow = (tplSec?.rows || []).find((r) => Number(r.rowIndex) === Number(rowIndex) || String(r.cells?.[0]?.text || '').trim() === rawCellText);
          if (tplRow && (tplRow.cells || []).length === 1 && tplRow.cells?.[0]?.styleProto?.bold === true) {
            mustBoldSingleCol = true;
          } else {
            const userPats = activeUserPolicy?.subLabelPatterns || [];
            mustBoldSingleCol = Array.isArray(userPats) && userPats.some((pat) => {
              try {
                return new RegExp(pat, 'i').test(rawCellText);
              } catch (patErr) {
                console.warn('[template-editor] invalid subLabelPattern:', pat, patErr?.message || patErr);
                return false;
              }
            });
          }
        }
      }
      return { roleKey: rk, isExplicitExplanation, mustBoldSingleCol };
    }
  });

  // Lead-in keepNext 绑定与内存 text 同步
  for (const record of nonOutlineRecords) {
    const secNum = record.sectionNumber;
    const resolveCtx = makeRoleResolver(secNum);
    const secTpl = (session.topology?.sections || []).find((s) => Number(s.sectionNumber) === Number(secNum));
    const firstColWidthDxa = Number(
      stdWidthDxa
      || secTpl?.columnWidths?.[0]
      || secTpl?.geometry?.columnWidths?.[0]
      || profile?.colWidthDxa
      || 0
    );
    const keepNextFontSz = Number(profile?.valueFontSize || langFb?.TABLE_VALUE?.sz || session.topology?.docDefaults?.sz || 0);
    bindLeadingIntroKeepNext(record, session.engine.documentXml, {
      isFullWidthOutline: false,
      paginationPolicy: session.activePaginationPolicy || activeUserPolicy?.paginationPolicy || null,
      defaultColWidthDxa: firstColWidthDxa > 0 ? firstColWidthDxa : undefined,
      ...(keepNextFontSz > 0 ? { defaultFontSizeHalfPt: keepNextFontSz } : {}),
      rowRolesByIndex: Object.fromEntries(
        (record.rows || []).map((r, idx) => [
          idx,
          idx === 0 ? 'SECTION_HEADER' : (resolveCtx((r.cells?.[0]?.text || '').trim(), (r.cells || []).length) || null)
        ])
      )
    });
  }

  for (const rec of session.engine.records || []) {
    for (const r of rec.rows || []) {
      for (const c of r.cells || []) {
        if (c?.node) c.text = (c.node.textContent || '').trim();
      }
    }
  }

  return { success: true, profile };
}

/**
 * 编辑器五步标准执行流水线 (Standard Five-Step Editor Pipeline):
 *   1. 清零示范值 (clearTemplateValues)
 *   2. 注入事实与预设 (write / applyPreset)
 *   3. 行列重塑 (insertRow / deleteRow / reshape / merge / prune)
 *   4. 排版投影 (applyTopologyTypographyLock)
 *   5. 保存与数字/CAS指纹回读核销 (verifyFactFingerprints + saveSession)
 */
export async function executeFiveStepEditorPipeline(session, {
  operations = [],
  context2 = null,
  outputPath = null,
  typographyProfile = null,
  sourceDocxPath = null,
  autoClear = true,
  autoProject = true
} = {}) {
  if (context2) session.context2 = context2;
  if (typographyProfile) {
    session.topology = {
      ...(session.topology || {}),
      typographyProfile: {
        ...(session.topology?.typographyProfile || {}),
        ...typographyProfile
      }
    };
  }
  const ops = Array.isArray(operations) ? operations : [];
  const effectiveSourcePath = sourceDocxPath
    || context2?.sourceFile
    || ops.find((o) => o?.options?.sourceDocxPath)?.options?.sourceDocxPath
    || null;
  if (!session.sourceEngine && effectiveSourcePath && /\.docx$/i.test(effectiveSourcePath) && fs.existsSync(effectiveSourcePath)) {
    try {
      session.sourceEngine = await loadDocx(fs.readFileSync(effectiveSourcePath));
    } catch (srcErr) {
      console.warn(`[EXECUTE_EDITOR_OPS WARN] 源文档预加载失败 (${effectiveSourcePath}): ${srcErr.message}`);
    }
  }
  const hasExplicitClear = ops.some((o) => o?.op === 'clearTemplate' || o?.op === 'clearSectionValues');
  if (autoClear && !hasExplicitClear) {
    clearTemplateValues(session);
  }

  let hasExplicitProject = false;
  for (const op of ops) {
    if (op.op === 'clearTemplate') {
      clearTemplateValues(session);
    } else if (op.op === 'clearSectionValues') {
      clearSectionValuesInSession(session, { sectionNumber: op.sectionNumber });
    } else if (op.op === 'restoreSection') {
      await restoreSectionInSession(session, { sectionNumber: op.sectionNumber });
    } else if (op.op === 'applyPreset') {
      applyCompanyPreset(session, op.presetKey, { modelCode: op.modelCode });
    } else if (op.op === 'writeCell') {
      writeCellValueToSession(session, {
        sectionNumber: op.sectionNumber,
        rowIndex: op.rowIndex,
        cellIndex: op.cellIndex,
        text: op.text || '',
        bold: op.bold,
        roleParamsKey: op.roleParamsKey || null,
        gridType: op.gridType || '2_col_kv',
        isOutline: Boolean(op.isOutline)
      });
    } else if (op.op === 'writeRichText') {
      writeRichTextToSession(session, {
        sectionNumber: op.sectionNumber,
        rowIndex: op.rowIndex,
        cellIndex: op.cellIndex,
        runs: op.runs,
        chemicalFormula: op.chemicalFormula
      });
    } else if (op.op === 'writeFullWidth') {
      writeFullWidthSection(session, {
        sectionNumber: op.sectionNumber,
        content: op.content || op.text || '',
        options: op.options || {}
      });
    } else if (op.op === 'formatLaserTabs') {
      resequenceSectionLabels(session, op.sectionNumber || 9, op.options || op);
    } else if (op.op === 'deleteRow') {
      deleteRowFromSession(session, { sectionNumber: op.sectionNumber, rowIndex: op.rowIndex });
    } else if (op.op === 'deleteColumn') {
      deleteColumnFromSession(session, { sectionNumber: op.sectionNumber, colIndex: op.colIndex });
    } else if (op.op === 'mergeCells') {
      mergeCellsInSession(session, {
        sectionNumber: op.sectionNumber,
        rowIndex: op.rowIndex,
        colStart: op.colStart,
        colSpan: op.colSpan
      });
    } else if (op.op === 'insertRow') {
      insertRowIntoSession(session, {
        sectionNumber: op.sectionNumber,
        targetRowIndex: op.targetRowIndex || op.rowIndex,
        cloneFromRowIndex: op.cloneFromRowIndex
      });
    } else if (op.op === 'checkpoint') {
      await createCheckpoint(session, op.checkpointId || 'default');
    } else if (op.op === 'rollback') {
      await rollbackSession(session, op.checkpointId || 'default');
    } else if (op.op === 'insertRowAfter') {
      insertRowAfter(session, op.sectionNumber, op.rowIndex !== undefined ? op.rowIndex : (op.rowIdx || 0), op.cloneFromRowIndex);
    } else if (op.op === 'reshapeRows') {
      reshapeTableRows(session, op.sectionNumber, op.targetRowCount || op.rowCount || 2);
    } else if (op.op === 'morphToFullWidth') {
      morphToFullWidth(session, op.sectionNumber, op.rowIndex !== undefined ? op.rowIndex : (op.rowIdx || 0), op.content || op.text || '', op.options || {});
    } else if (op.op === 'morphToMultiColumn') {
      morphToMultiColumn(session, op.sectionNumber, op.rowIndex !== undefined ? op.rowIndex : (op.rowIdx || 0), op.colWidths || null, op.options || {});
    } else if (op.op === 'applyAdaptiveRuler') {
      applyAdaptiveRuler(session, op.sectionNumber);
    } else if (op.op === 'enforceFlushLeftValues') {
      enforceFlushLeftValues(session, op.sectionNumber);
    } else if (op.op === 'formatMultiColGrid' || op.op === 'formatSection3Grid') {
      centerMultiColumnGrid(session, op.sectionNumber || 3, op.options || op);
    } else if (op.op === 'pruneSafely') {
      pruneRowsSafely(session, op.sectionNumber, op.rowIndices || []);
    } else if (op.op === 'applyTopologyLock') {
      hasExplicitProject = true;
      applyTopologyTypographyLock(session, op.typographyProfile || typographyProfile || null, op.paginationPolicy || null);
    } else if (op.op === 'validateInvariants') {
      const invRes = validateTopologicalInvariants(session, op.sectionNumber);
      if (!invRes.valid) {
        const errs = (invRes.violations || []).map((v) => v.message).join('; ');
        throw new Error(`拓扑不变量校验失败: ${errs}`);
      }
    }
  }

  if (autoProject && !hasExplicitProject) {
    applyTopologyTypographyLock(session, typographyProfile || session.topology?.typographyProfile || null);
  }

  let fingerprintCheck = null;
  if (context2) {
    const sessionText = (session.engine?.records || [])
      .flatMap((r) => (r.rows || []).flatMap((row) => (row.cells || []).map((c) => c.text || '')))
      .join('\n');
    fingerprintCheck = verifyFactFingerprints(context2, sessionText);
  }

  let saveRes = { outputPath: null, sizeBytes: 0 };
  if (outputPath) {
    saveRes = await saveSession(session, outputPath);
  }

  return {
    success: true,
    stepsCompleted: 5,
    outputPath: saveRes.outputPath,
    sizeBytes: saveRes.sizeBytes,
    operationsApplied: ops.length,
    fingerprintCheck
  };
}

