import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import {
  buildEffectiveTopology,
  resolveUnifiedRoleParam
} from '../topology-classification-schema.js';
import {
  recognizeTemplateTopology,
  buildTemplateProfile,
  TOPOLOGY_SCHEMA_VERSION
} from '../template-topology-recognizer.js';
import {
  BORDER_RESOLUTION_TAG,
  resolveRuntimeTableBorderPolicy,
  resolveFullWidthRowBorderOptions
} from '../topology-border-primitives.js';
import { defaultTopologySlot } from '../topology-plugin-slot.js';
import {
  loadDocx,
  writeCellValue,
  writeCellLabel,
  clearSectionValues,
  restoreSectionToTemplate,
  deleteRow as deleteDocxRow,
  suppressTrailingDocumentParagraph,
  enableCrossPageBreaksForAllSections,
  healAllTableTopologies,
  enforceTableStandardBorders,
  stampDocumentIdentity,
  W_NS
} from '../ooxml-io.js';
import {
  formatDateBySchema,
  resolveLocalizedSlotValue,
  deleteTableColumn,
  mergeRowCells,
  cloneAndInsertRow,
  writeRichTextToCell,
  parseChemicalFormulaRuns,
  setWAttr
} from './cell-ops.js';
import {
  bindEntityPresetToDocument
} from './preset-binder.js';
import {
  renderUniversalFullWidthRow
} from './full-width-renderer.js';
import {
  ensureL1Provider,
  getRegisteredL1ConfigProvider,
  resolveExplicitTemplateLanguageIsEn,
  COMPANY_PRESETS,
  resolveDefaultTemplateKeyOrFirst,
  matchesQueryTokens,
  resolveTemplateSource,
  buildEditorProfileFromTopology
} from './template-registry.js';

export async function createWorkSession(templateKeyOrOptions = null, workingDir = null) {
  ensureL1Provider(typeof templateKeyOrOptions === 'object' ? templateKeyOrOptions?.l1Provider : null);
  let templateKey = templateKeyOrOptions || resolveDefaultTemplateKeyOrFirst();
  let modelCode = null;
  let topologyBundle = null;
  let docxBuffer = null;
  let legacyCompat = null;

  if (typeof templateKeyOrOptions === 'object' && templateKeyOrOptions !== null) {
    templateKey = templateKeyOrOptions.templateKey || resolveDefaultTemplateKeyOrFirst();
    workingDir = templateKeyOrOptions.workingDir || workingDir;
    modelCode = templateKeyOrOptions.modelCode || null;
    docxBuffer = templateKeyOrOptions.docxBuffer || null;
    legacyCompat = templateKeyOrOptions.legacyCompat ?? null;
    if (templateKeyOrOptions.topologyBundle) {
      topologyBundle = templateKeyOrOptions.topologyBundle;
    } else if (templateKeyOrOptions.topologySlot?.isMounted?.()) {
      topologyBundle = templateKeyOrOptions.topologySlot.exportTopologyBundle();
    } else if (templateKeyOrOptions.useMountedSlot && defaultTopologySlot.isMounted()) {
      topologyBundle = defaultTopologySlot.exportTopologyBundle();
    }
  }

  let tplInfo;
  let resolvedBuf = null;
  const optObj = (typeof templateKeyOrOptions === 'object' && templateKeyOrOptions !== null) ? templateKeyOrOptions : {};
  const extractTopologyFromBuffer = async (buf, tplMeta) => {
    if (!buf) return null;
    const tplSha256 = crypto.createHash('sha256').update(buf).digest('hex');
    const cached = getRegisteredL1ConfigProvider()?.getValidTempTopologyCache?.({ templateSha256: tplSha256, schemaVersion: TOPOLOGY_SCHEMA_VERSION });
    if (cached?.topology && cached.topology.geometryProfile?.borderResolution === BORDER_RESOLUTION_TAG) {
      return cached.topology;
    }
    const bp = await recognizeTemplateTopology(buf, { templateKey: tplMeta.key, templateName: tplMeta.name });
    const prof = bp ? buildTemplateProfile(bp) : null;
    if (prof) {
      getRegisteredL1ConfigProvider()?.saveTempTopologyCache?.({
        templateSha256: tplSha256,
        schemaVersion: TOPOLOGY_SCHEMA_VERSION,
        templateName: tplMeta.name || tplMeta.key,
        topology: prof
      });
    }
    return prof;
  };
  if (docxBuffer) {
    const rawName = optObj.templateName || 'uploaded_template.docx';
    const isEn = resolveExplicitTemplateLanguageIsEn({
      isEnglish: optObj.isEnglish,
      language: optObj.language,
      topology: topologyBundle,
      templateName: rawName
    });
    tplInfo = {
      key: topologyBundle?.templateKey || optObj.templateKey || 'CUSTOM_TEMPLATE',
      name: path.basename(rawName, '.docx'),
      language: isEn ? 'en' : 'zh',
      company: optObj.company || null,
      templatePath: null
    };
    resolvedBuf = Buffer.isBuffer(docxBuffer) ? docxBuffer : Buffer.from(docxBuffer);
    if (!topologyBundle && resolvedBuf) {
      topologyBundle = await extractTopologyFromBuffer(resolvedBuf, tplInfo);
    }
  } else {
    const resolved = resolveTemplateSource(templateKey, {
      company: optObj.company || null
    });
    tplInfo = resolved.tplInfo;
    resolvedBuf = resolved.buf;
    if (!topologyBundle && resolvedBuf) {
      const tplSha256 = crypto.createHash('sha256').update(resolvedBuf).digest('hex');
      const userTopo = resolved.userRec?.topology;
      if (
        userTopo
        && userTopo.schemaVersion === TOPOLOGY_SCHEMA_VERSION
        && userTopo.geometryProfile?.borderResolution === BORDER_RESOLUTION_TAG
        && resolved.userRec?.sha256 === tplSha256
      ) {
        topologyBundle = userTopo;
      } else {
        topologyBundle = await extractTopologyFromBuffer(resolvedBuf, tplInfo);
      }
    }
  }

  const dir = workingDir || path.join(process.cwd(), 'temp_sessions');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const sessionId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const workingFile = path.join(dir, `${sessionId}_${tplInfo.name}.docx`);

  fs.writeFileSync(workingFile, resolvedBuf);
  const buf = resolvedBuf;

  const engine = await loadDocx(buf, path.basename(workingFile));
  const isDynamicTopology = Boolean(topologyBundle);
  const effectiveLegacyCompat = legacyCompat !== null ? Boolean(legacyCompat) : !isDynamicTopology;

  const sessionIsEn = resolveExplicitTemplateLanguageIsEn({
    isEnglish: optObj.isEnglish,
    language: optObj.language,
    topology: topologyBundle,
    tplInfo
  });
  const resolvedUserPolicy = optObj.userPolicy
    || getRegisteredL1ConfigProvider()?.resolveUserGovernanceContext?.({ targetLang: sessionIsEn ? 'en' : 'zh' }, optObj.userConfigDbPath || null)?.policy
    || null;
  const session = {
    sessionId,
    templateKey: tplInfo.key,
    templatePath: tplInfo.templatePath || null,
    isEnglish: sessionIsEn,
    company: tplInfo.company,
    workingPath: workingFile,
    workingDir: dir,
    engine,
    topology: topologyBundle,
    isDynamicTopology,
    legacyCompat: effectiveLegacyCompat,
    templateProfile: buildEditorProfileFromTopology(topologyBundle || {}),
    userPolicy: resolvedUserPolicy,
    userConfigDbPath: optObj.userConfigDbPath || null,
    modelCode,
    modifiedSections: new Set(),
    runtimeOutlineSections: new Set(),
    checkpoints: new Map()
  };

  return session;
}

/**
 * 事务快照创建 (Checkpoint)
 */
export async function createCheckpoint(session, checkpointId = 'default') {
  const arrayBuf = await session.engine.exportArrayBuffer();
  session.checkpoints.set(checkpointId, Buffer.from(arrayBuf));
  return { success: true, checkpointId };
}

/**
 * 事务回滚撤销 (Rollback)
 */
export async function rollbackSession(session, checkpointId = 'default') {
  const buf = session.checkpoints.get(checkpointId);
  if (!buf) throw new Error(`Checkpoint ${checkpointId} not found`);

  session.engine = await loadDocx(buf, path.basename(session.workingPath));
  return { success: true, rolledBackTo: checkpointId };
}

/**
 * 触觉查询：获取指定单元格快照 (Peek Cell)
 */
export function peekCellInSession(session, { sectionNumber, rowIndex, cellIndex }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);
  const row = record.rows?.[rowIndex];
  if (!row) throw new Error(`Row ${rowIndex} not found in Section ${sectionNumber}`);
  const cell = row.cells?.[cellIndex];
  if (!cell) throw new Error(`Cell ${cellIndex} not found`);

  const spanNode = cell.node?.getElementsByTagNameNS?.(W_NS, 'gridSpan')?.[0]
    || cell.node?.getElementsByTagName?.('w:gridSpan')?.[0];
  const gridSpan = Number(spanNode?.getAttributeNS?.(W_NS, 'val') || spanNode?.getAttribute?.('w:val') || '1');

  const tcWNode = cell.node?.getElementsByTagNameNS?.(W_NS, 'tcW')?.[0]
    || cell.node?.getElementsByTagName?.('w:tcW')?.[0];
  const widthTwips = tcWNode?.getAttributeNS?.(W_NS, 'w') || tcWNode?.getAttribute?.('w:w') || null;

  const runs = (cell.paragraphs || []).flatMap(p => p.runs || []);
  const isBold = cell.bold !== undefined ? Boolean(cell.bold) : runs.some(r => r.bold);

  return {
    sectionNumber,
    rowIndex,
    cellIndex,
    text: cell.text || '',
    bold: isBold,
    gridSpan,
    widthTwips
  };
}

/**
 * 触觉查询：获取指定行快照 (Peek Row)
 */
export function peekRowInSession(session, { sectionNumber, rowIndex }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);
  const row = record.rows?.[rowIndex];
  if (!row) throw new Error(`Row ${rowIndex} not found`);

  return {
    sectionNumber,
    rowIndex,
    cellsCount: row.cells.length,
    cellsText: row.cells.map(c => c.text || '')
  };
}

/**
 * 全表格列物理剔除通道 (Delete Table Column Channel)
 * 核心解决三列结构无法剔除第2列标签的痛点！
 */
export function deleteColumnFromSession(session, { sectionNumber, colIndex }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found in session document`);

  deleteTableColumn(session.engine, record, colIndex);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, deletedColIndex: colIndex };
}

/**
 * 单元格横向合并通道 (Merge Row Cells Channel)
 */
export function mergeCellsInSession(session, { sectionNumber, rowIndex, colStart, colSpan }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);

  mergeRowCells(session.engine, record, rowIndex, colStart, colSpan);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, rowIndex, colStart, colSpan };
}

/**
 * 样式继承克隆插入新行通道 (Insert Row Channel)
 */
export function insertRowIntoSession(session, { sectionNumber, targetRowIndex, cloneFromRowIndex = null }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);

  cloneAndInsertRow(session.engine, record, targetRowIndex, cloneFromRowIndex);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, insertedAt: targetRowIndex };
}

/**
 * Run 级微观高保真富文本与化学式写入通道 (Write Rich Text Channel)
 */
export function writeRichTextToSession(session, { sectionNumber, rowIndex, cellIndex, runs, chemicalFormula = null, options = {} }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);

  const row = record.rows?.[rowIndex];
  if (!row) throw new Error(`Row ${rowIndex} not found in Section ${sectionNumber}`);

  const cell = row.cells?.[cellIndex];
  if (!cell) throw new Error(`Cell ${cellIndex} not found in Section ${sectionNumber} Row ${rowIndex}`);

  let runDescriptors = runs || [];
  if (chemicalFormula) {
    runDescriptors = parseChemicalFormulaRuns(chemicalFormula, options);
  }

  writeRichTextToCell(cell, runDescriptors, options);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, rowIndex, cellIndex };
}

/**
 * 物理行安全剔除通道 (Delete Row Channel)
 */
export function deleteRowFromSession(session, { sectionNumber, rowIndex }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);

  deleteDocxRow(session.engine, record, rowIndex);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, deletedRowIndex: rowIndex };
}

/**
 * 清空模板占位值 (Clear Template Values)
 */
export function clearTemplateValues(session, options = {}) {
  const keepSections = options.keepSections || [];
  for (const record of session.engine.records || []) {
    if (keepSections.includes(record.sectionNumber)) continue;
    clearSectionValues(record);
    session.modifiedSections.add(record.sectionNumber);
  }
  return { success: true, clearedSections: Array.from(session.modifiedSections) };
}

/**
 * 清空指定章节的填写值 (Clear Section Values)
 * 保留所有标签列与几何拓扑，仅将该章节所有值单元格彻底清零
 */
export function clearSectionValuesInSession(session, { sectionNumber }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found in session document`);
  clearSectionValues(record);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber };
}

/**
 * 恢复指定章节至模板原始状态 (Restore Section To Template)
 * 从基准模板中单节还原，绝不破坏或污染其他已编辑章节
 */
export async function restoreSectionInSession(session, { sectionNumber }) {
  const { buf, fileName } = resolveTemplateSource(session.templatePath || session.templateKey);
  const baselineEngine = await loadDocx(buf, fileName);
  restoreSectionToTemplate(session.engine, baselineEngine, sectionNumber);
  session.runtimeOutlineSections?.delete(sectionNumber);
  session.modifiedSections.delete(sectionNumber);
  return { success: true, sectionNumber };
}

/**
 * 原子写入单元格值 (Write Cell Value)
 */
export function writeCellValueToSession(session, { sectionNumber, rowIndex, cellIndex, text, bold, roleParamsKey = null, gridType = '2_col_kv', isOutline = false }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found in session document`);

  const row = record.rows?.[rowIndex];
  if (!row) throw new Error(`Row ${rowIndex} not found in Section ${sectionNumber}`);

  const cell = row.cells?.[cellIndex];
  if (!cell) throw new Error(`Cell ${cellIndex} not found in Section ${sectionNumber} Row ${rowIndex}`);

  if (!cell.editable) {
    cell.editable = true;
    cell.protectedReason = null;
  }
  if (cell.node) {
    Array.from(cell.node.getElementsByTagNameNS(W_NS, 'vMerge')).forEach((vm) => vm.parentNode?.removeChild(vm));
  }
  if (row.node) {
    Array.from(row.node.getElementsByTagNameNS(W_NS, 'gridBefore')).forEach((gb) => gb.parentNode?.removeChild(gb));
    Array.from(row.node.getElementsByTagNameNS(W_NS, 'gridAfter')).forEach((ga) => ga.parentNode?.removeChild(ga));
  }

  // @FIX_TAG(2026-11-23/template-editor/FIX-CELL0-REPLACE): 改写 cellIndex=0 标签格时按换行逐段重建 <w:p>，彻底清零原 labelNodes 防新旧标签叠加及多行合并为空格
  if (cellIndex === 0 && cell.node) {
    const doc = cell.node.ownerDocument;
    const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
    const firstP = ps[0] || cell.node.appendChild(doc.createElementNS(W_NS, 'w:p'));
    const templatePPr = firstP.getElementsByTagNameNS(W_NS, 'pPr')?.[0] || null;
    for (let pi = ps.length - 1; pi >= 1; pi--) cell.node.removeChild(ps[pi]);
    Array.from(firstP.getElementsByTagNameNS(W_NS, 'r')).forEach(r => firstP.removeChild(r));
    const isHdrRow = rowIndex === 0;
    const lblProto = isHdrRow
      ? (session.templateProfile?.stylePrototypes?.SECTION_HEADER || {})
      : (session.templateProfile?.stylePrototypes?.CHILD_LABEL || session.templateProfile?.stylePrototypes?.SUB_LABEL || {});
    const typo = session.templateProfile?.typographyProfile || {};
    const l1FbLang = session.userPolicy?.typographyFallbacks?.[session.isEnglish ? 'EN' : 'CN'] || {};
    const eaFont = lblProto.font || (isHdrRow ? typo.headerFontFamily : null) || typo.fontFamily || l1FbLang?.LABEL_BOLD?.font || session.topology?.docDefaults?.font || null;
    const ascFont = lblProto.asciiFont || (isHdrRow ? typo.headerAsciiFontFamily : null) || typo.asciiFontFamily || eaFont;
    const rawLblSz = lblProto.sz || (isHdrRow ? (typo.headerFontSize || l1FbLang?.SECTION_HEADER?.sz) : (typo.labelFontSize || l1FbLang?.LABEL_BOLD?.sz)) || session.topology?.docDefaults?.sz || null;
    const lblSz = rawLblSz ? String(rawLblSz) : null;
    const lines = String(text ?? '').split(/\r?\n/);
    const createdRuns = [];
    for (let li = 0; li < lines.length; li++) {
      let targetP = firstP;
      if (li > 0) {
        targetP = doc.createElementNS(W_NS, 'w:p');
        if (templatePPr) targetP.appendChild(templatePPr.cloneNode(true));
        cell.node.appendChild(targetP);
      }
      const run = doc.createElementNS(W_NS, 'w:r');
      const rPr = doc.createElementNS(W_NS, 'w:rPr');
      if (eaFont || ascFont) {
        const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
        if (eaFont) setWAttr(rFonts, 'eastAsia', eaFont);
        if (ascFont) {
          setWAttr(rFonts, 'ascii', ascFont);
          setWAttr(rFonts, 'hAnsi', lblProto.hAnsiFont || ascFont);
          setWAttr(rFonts, 'cs', lblProto.csFont || ascFont);
        }
        rPr.appendChild(rFonts);
      }
      if (bold) {
        rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
        rPr.appendChild(doc.createElementNS(W_NS, 'w:bCs'));
      }
      if (lblSz) {
        const szNode = doc.createElementNS(W_NS, 'w:sz');
        setWAttr(szNode, 'val', lblSz);
        rPr.appendChild(szNode);
        const szCsNode = doc.createElementNS(W_NS, 'w:szCs');
        setWAttr(szCsNode, 'val', lblSz);
        rPr.appendChild(szCsNode);
      }
      run.appendChild(rPr);
      const t = doc.createElementNS(W_NS, 'w:t');
      t.setAttribute('xml:space', 'preserve');
      t.textContent = lines[li];
      run.appendChild(t);
      targetP.appendChild(run);
      createdRuns.push(run);
    }
    cell.labelNodes = [];
    cell.valueNodes = createdRuns;
    cell.text = String(text ?? '');
    session.modifiedSections.add(sectionNumber);
    return { success: true, sectionNumber, rowIndex, cellIndex };
  }

  const typo = session.templateProfile?.typographyProfile || {};
  const roleSource = session.templateProfile?.topology || session.templateProfile || null;
  const unifiedRole = (roleParamsKey && roleSource)
    ? resolveUnifiedRoleParam(roleSource, roleParamsKey, {
        gridType: gridType || '2_col_kv',
        isOutline: Boolean(isOutline)
      })
    : null;
  const effectiveBold = bold !== undefined ? Boolean(bold) : Boolean(unifiedRole?.expectedBold);
  writeCellValue(cell, text, {
    bold: effectiveBold,
    fontSize: unifiedRole?.fontSize || typo.valueFontSize || null,
    fontFamily: unifiedRole?.fontFamily || typo.fontFamily || null,
    multilineMode: 'paragraphs'
  });

  // 分列 2_col_kv 角色对齐：显式清除残留缩进（值格顶格 0 dxa，区别于通栏大纲缩进）
  if (unifiedRole && !isOutline && cell.node) {
    const pNodes = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
    for (const pNode of pNodes) {
      let pPr = pNode.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
      if (!pPr) continue;
      if (cellIndex === 1) {
        const ind = pPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
        if (ind) {
          ind.setAttributeNS(W_NS, 'w:left', '0');
          ind.setAttributeNS(W_NS, 'w:hanging', '0');
          ind.setAttributeNS(W_NS, 'w:firstLine', '0');
        }
      }
      if (unifiedRole.align && unifiedRole.align !== 'inherit') {
        let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')?.[0];
        if (!jc) {
          jc = cell.node.ownerDocument.createElementNS(W_NS, 'w:jc');
          pPr.appendChild(jc);
        }
        jc.setAttributeNS(W_NS, 'w:val', unifiedRole.align);
      }
    }
  }

  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, rowIndex, cellIndex };
}

export function resolveFullWidthContentWithDrawings(session, sectionNumber, content, options = {}) {
  let effectiveContent = content;
  const rawMediaRules = Array.isArray(options.mediaSlotRules)
    ? options.mediaSlotRules
    : (Array.isArray(options.l1Policy?.mediaSlotRules)
        ? options.l1Policy.mediaSlotRules
        : (Array.isArray(session.l1Policy?.mediaSlotRules) ? session.l1Policy.mediaSlotRules : []));
  const mediaRegexes = rawMediaRules
    .map((r) => {
      const pat = typeof r === 'string' || r instanceof RegExp ? r : r?.pattern;
      if (!pat) return null;
      return pat instanceof RegExp ? pat : new RegExp(pat, 'i');
    })
    .filter(Boolean);

  if (session.sourceEngine && typeof content === 'string' && mediaRegexes.some((re) => re.test(content))) {
    const srcSec = (session.sourceEngine.records || []).find(r => r.sectionNumber === (options.sourceSectionNumber ?? sectionNumber))
      || (session.sourceEngine.records || []).find(r => (r.rows || []).some(row => (row.cells || []).some(c => (c.paragraphs || []).some(p => p.node?.getElementsByTagNameNS?.('*', 'drawing')?.length > 0))));
    const drawingNodes = [];
    if (srcSec) {
      for (const row of (srcSec.rows || [])) {
        for (const cell of (row.cells || [])) {
          for (const p of (cell.paragraphs || [])) {
            const pNode = p.node;
            if (pNode && typeof pNode.getElementsByTagNameNS === 'function') {
              const found = Array.from(pNode.getElementsByTagNameNS('*', 'drawing') || []);
              drawingNodes.push(...found);
            }
          }
        }
      }
    }
    if (drawingNodes.length > 0) {
      let replaced = false;
      const expanded = [];
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        const hitRe = !replaced ? mediaRegexes.find((re) => re.test(trimmed)) : null;
        if (hitRe) {
          replaced = true;
          const prefix = trimmed.replace(hitRe, '').trim();
          if (prefix) expanded.push(prefix);
          expanded.push({ isDrawing: true, srcEngine: session.sourceEngine, drawingNodes });
        } else {
          expanded.push(line);
        }
      }
      effectiveContent = expanded;
    }
  }
  return effectiveContent;
}

/**
 * 通栏单单元格全量组装 (Write Full Width Section)
 */
export function writeFullWidthSection(session, { sectionNumber, content, options = {} }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found in session document`);

  const effectiveContent = resolveFullWidthContentWithDrawings(session, sectionNumber, content, options);
  const markRuntimeOutline = Boolean(options?.isFullWidthOutline || options?.seamlessOutlinePosition);
  if (markRuntimeOutline) {
    session.runtimeOutlineSections ??= new Set();
    session.runtimeOutlineSections.add(sectionNumber);
  }

  if (Array.isArray(options.lineMetas) && options.lineMetas.length > 0) {
    renderUniversalFullWidthRow(record, 1, effectiveContent, {
      isEnglish: session.isEnglish,
      targetEngine: session.engine,
      effectiveTopology: options.effectiveTopology || (options.l1Policy ? buildEffectiveTopology(session.topology || session.templateProfile, options.l1Policy) : (session.topology || buildEffectiveTopology(session.templateProfile, null))),
      outlinePolicy: {
        ...(options.l1Policy?.section2OutlinePolicy || {}),
        ...(options.outlinePolicy || {})
      },
      ...options
    });
  } else {
    const tplSec = (session.topology?.sections || []).find((s) => Number(s.sectionNumber) === Number(sectionNumber));
    const borderOpts = resolveFullWidthRowBorderOptions({
      tplSec,
      bodyRows: (record.rows || []).slice(1),
      rowIndex: 1,
      totalRows: record.rows?.length || 1,
      hasRuntimeOutline: Boolean(session.runtimeOutlineSections?.has(sectionNumber)),
      isExplicitOutlineOp: markRuntimeOutline,
      standardInsideBorders: session.topology?.geometryProfile?.standardInsideBorders || null
    });
    renderUniversalFullWidthRow(record, 1, effectiveContent, {
      isEnglish: session.isEnglish,
      targetEngine: session.engine,
      effectiveTopology: options.effectiveTopology || (options.l1Policy ? buildEffectiveTopology(session.topology || session.templateProfile, options.l1Policy) : (session.topology || buildEffectiveTopology(session.templateProfile, null))),
      outlinePolicy: {
        indentTiersDxa: session.topology?.typographyProfile?.indentTiersDxa || null,
        ...(options.outlinePolicy || {})
      },
      ...borderOpts,
      ...options
    });
  }

  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber };
}

/**
 * 注入 Section 9 激光垂线制表符 (G-38 Laser Alignment)
 * 严格按照实际行索引顺序生成单调递增编号 (9.1, 9.2 ... 9.23)，杜绝底模跳号与回填断裂
 */
export function resequenceSectionLabels(session, sectionNumber, options = {}) {
  const secNum = Number(sectionNumber);
  if (!Number.isFinite(secNum) || secNum <= 0) {
    return { success: false, reason: `Invalid sectionNumber: ${sectionNumber}` };
  }
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) return { success: false, reason: `Section ${secNum} not found` };

  const topoSec = (session.topology?.sections || session.templateProfile?.sections || [])
    .find((s) => Number(s.sectionNumber) === secNum) || null;
  const hasExtTitle = Boolean(record.hasExternalTitle ?? topoSec?.hasExternalTitle);
  const startIdx = hasExtTitle ? 0 : 1;
  const excludePat = options.excludeRowPattern || session.userPolicy?.sectionHeaderExcludePattern || null;
  const excludeRe = excludePat ? new RegExp(excludePat, 'i') : null;
  const sectionTitleNorm = String(record.title || '').replace(/^\d+[\s.．、]*/, '').trim();
  const langKey = String(
    options.language
    || session.topology?.language
    || session.userPolicy?.language
    || (session.isEnglish ? 'en' : 'zh')
  ).trim().toLowerCase().split(/[-_]/)[0];
  const policyOutline = options.outlinePolicy
    || session.userPolicy?.outlinePolicyDefaults
    || session.topology?.outlineAlignmentPolicy
    || null;
  let currentSubIndex = 1;

  for (let rIdx = startIdx; rIdx < (record.rows || []).length; rIdx++) {
    const row = record.rows[rIdx];
    const firstCell = row?.cells?.[0];
    if (!firstCell) continue;

    const rawText = (firstCell.text || '').trim();
    if (!rawText) continue;
    if (sectionTitleNorm && rawText === sectionTitleNorm) continue;
    if (excludeRe && excludeRe.test(rawText)) continue;

    const existingColonMatch = rawText.replace(/\s+$/, '').match(/([：:])$/);
    const existingSepMatch = rawText.match(/^\s*\d+\.\d+([ \t]+)/);
    const stripRe = new RegExp(`^(?:${secNum}\\.)?\\.?\\d+[\\s\\u3000.:：]*`);
    const cleanLabel = rawText.replace(stripRe, '').replace(/[：:]$/, '').trim();
    if (!cleanLabel) continue;

    const trailingColon = options.trailingColon
      ?? existingColonMatch?.[1]
      ?? policyOutline?.kvColonByLang?.[langKey]
      ?? '';
    const seqSeparator = options.seqSeparator
      ?? existingSepMatch?.[1]
      ?? policyOutline?.kvSeqSeparator
      ?? ' ';
    writeCellLabel(firstCell, `${secNum}.${currentSubIndex}${seqSeparator}${cleanLabel}`, true, null, {
      ...options,
      trailingColon,
      seqSeparator
    });
    currentSubIndex++;
  }

  session.modifiedSections.add(secNum);
  return { success: true, formattedRowsCount: currentSubIndex - 1 };
}

export function formatSection9LaserTabs(session, targetSectionNumber = 9, options = {}) {
  return resequenceSectionLabels(session, targetSectionNumber, options);
}

/**
 * 注入企业预设覆盖 (Apply Company Preset)
 */
export function applyCompanyPreset(session, presetKey, options = {}) {
  if (options.modelCode) session.modelCode = options.modelCode;
  let preset = null;
  if (typeof presetKey === 'object' && presetKey !== null) {
    preset = presetKey;
  } else if (typeof presetKey === 'string') {
    // 从专用用户配置库 user_config.db (user_presets) 检索
    preset = getRegisteredL1ConfigProvider()?.getUserPresetById?.(presetKey) || null;
    if (!preset) {
      const userPresets = getRegisteredL1ConfigProvider()?.listUserPresets?.() || [];
      preset = userPresets.find(p => p.id === presetKey || p.name === presetKey || p.entity === presetKey)
        || userPresets.find(p => matchesQueryTokens(presetKey, [p.id, p.name, p.entity, p.language], p.language))
        || null;
    }
    if (!preset && COMPANY_PRESETS[presetKey]) {
      preset = COMPANY_PRESETS[presetKey];
    }
  }

  if (!preset) return { success: false, reason: `Unknown preset: ${presetKey}` };

  const isEn = resolveExplicitTemplateLanguageIsEn({
    isEnglish: typeof options.isEnglish === 'boolean' ? options.isEnglish : session.isEnglish,
    language: options.language || session.topology?.typographyProfile?.language,
    topology: session.topology
  });
  const activeLang = String(options.language || session.topology?.typographyProfile?.language || (isEn ? 'en' : 'zh')).trim().toLowerCase();
  const govPolicy = session.userPolicy || getRegisteredL1ConfigProvider()?.resolveUserGovernanceContext?.({ targetLang: activeLang }, session.userConfigDbPath || null)?.policy || {};
  const idSlotPol = govPolicy.identitySlotPolicies || {};
  const resolvedHfSchema = options.headerFooterSchema || preset?.headerFooterSchema || govPolicy.headerFooterSchema || null;
  const todayStr = formatDateBySchema({
    dateFormat: options.dateFormat || resolvedHfSchema?.dateSlot?.dateFormats?.[activeLang] || null,
    headerFooterSchema: resolvedHfSchema,
    lang: activeLang
  });
  const rawSlotTransform = govPolicy.slotTransformPolicy || idSlotPol.slotTransformPolicy || null;
  const result = bindEntityPresetToDocument(session.engine, preset, {
    isEnglish: isEn,
    language: activeLang,
    modelCode: session.modelCode,
    revisionDate: todayStr,
    headerFooterSchema: resolvedHfSchema,
    slotMatchers: govPolicy.entitySlotMatchers || idSlotPol.entitySlotMatchers || preset?.slotMatchers || [],
    identityTransformPolicy: rawSlotTransform
  });

  stampDocumentIdentity(session.engine, { companyName: result.companyName, shortName: result.shortName });
  session.modifiedSections.add(1);

  // 扩展支持 Preset 全拓扑占位 (REQ-PRE-01: 动态收集已绑定槽位与 preset.lockedAnchors / sectionSlots，零硬编码)
  const lockedSlots = new Set([
    ...(Array.isArray(result.lockedAnchors) ? result.lockedAnchors : []),
    ...(Array.isArray(preset.lockedAnchors) ? preset.lockedAnchors : [])
  ]);
  const slots = Array.isArray(preset.sectionSlots) ? preset.sectionSlots : [];
  for (const slot of slots) {
    const secNum = Number(slot.sectionNumber);
    const rec = (session.engine.records || []).find(r => r.sectionNumber === secNum);
    if (!rec || !Array.isArray(rec.rows)) continue;
    const anchorNorm = String(slot.matchAnchor || slot.label || '').replace(/[\s\t:：.．、()（）]/g, '').toLowerCase();
    if (!anchorNorm) continue;
    lockedSlots.add(anchorNorm);

    for (const row of rec.rows) {
      const c0Norm = String(row.cells?.[0]?.text || '').replace(/[\s\t:：.．、()（）]/g, '').toLowerCase();
      if (c0Norm === anchorNorm || c0Norm.includes(anchorNorm)) {
        const targetCell = row.cells?.[slot.cellIndex ?? (row.cells.length > 1 ? 1 : 0)];
        if (targetCell) {
          if (!targetCell.editable) targetCell.editable = true;
          const slotTypo = session.templateProfile?.typographyProfile || {};
          writeCellValue(targetCell, resolveLocalizedSlotValue(slot, activeLang, govPolicy.languageFieldSuffixes), {
            bold: false,
            fontSize: slotTypo.valueFontSize || null,
            fontFamily: slotTypo.fontFamily || null
          });
          session.modifiedSections.add(secNum);
        }
        break;
      }
    }
  }
  session.presetLockedSlots = lockedSlots;

  return { success: true, presetKey, companyName: result.companyName, shortName: result.shortName };
}

/**
 * 保存工作会话到文件 (Save Session)
 */
export async function saveSession(session, outputPath) {
  suppressTrailingDocumentParagraph(session.engine);
  enableCrossPageBreaksForAllSections(
    session.engine,
    session.activePaginationPolicy || session.userPolicy?.paginationPolicy || null
  );
  healAllTableTopologies(session.engine.documentXml);

  const stdInsideBorders = session.topology?.geometryProfile?.standardInsideBorders || null;
  for (const record of session.engine.records || []) {
    if (record.kind === 'table') {
      const tplSec = (session.topology?.sections || []).find((s) => Number(s.sectionNumber) === Number(record.sectionNumber));
      const hasExternalTitle = Boolean(tplSec?.hasExternalTitle || record?.hasExternalTitle);
      const bodyRows = (record.rows || []).slice(hasExternalTitle ? 0 : 1);
      const hasSemanticOutline = Boolean(
        session.runtimeOutlineSections?.has(record.sectionNumber)
        || (session.context2?.sections?.[record.sectionNumber]?.items || []).some((it) => it?.role === 'FULL_WIDTH_STRUCTURED')
      );
      const { borderlessInnerCols, sectionInsideBorders } = resolveRuntimeTableBorderPolicy({
        tplSec,
        bodyRows,
        hasSemanticOutline,
        standardInsideBorders: stdInsideBorders
      });
      enforceTableStandardBorders(record, {
        standardInsideBorders: sectionInsideBorders,
        borderlessInnerCols,
        hasExternalTitle,
        outerBorder: session.topology?.geometryProfile?.outerBorder || null
      });
    }
  }

  const arrayBuf = await session.engine.exportArrayBuffer();
  fs.writeFileSync(outputPath, Buffer.from(arrayBuf));
  return { success: true, outputPath };
}

// =========================================================================
// 拓扑级编辑器变异与内省原语 (Topological Editor Mutation & Introspection Primitives v9.0)
// =========================================================================

/**
 * 结构探测器：返回指定章节的完整网格与行拓扑指纹
 * @param {Object} session
 * @param {number} secNum
 */
