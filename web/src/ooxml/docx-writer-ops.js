import { normalizeSingleLineBloatedRowHeight } from '../topology-pagination-primitives.js';
import {
  W_NS,
  DocxEngineError,
  directChildren,
  descendants,
  firstChild
} from './xml-dom-utils.js';
import { cellRole } from './docx-parser.js';
import {
  refreshCellText,
  replaceCellValueContent,
  combinedNodeText,
  distributeText,
  applyRoleTypography
} from './docx-serializer.js';

export function applyStandardHangingIndent(cell, leftVal = '420', hangingVal = '420') {
  if (!cell?.node) return;
  const p = cell.node.getElementsByTagNameNS(W_NS, 'p')[0] || cell.node.querySelector('p');
  if (!p) return;
  let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || p.querySelector('pPr');
  if (!pPr) {
    pPr = p.ownerDocument.createElementNS(W_NS, 'w:pPr');
    p.insertBefore(pPr, p.firstChild);
  }
  const existingInds = Array.from(pPr.getElementsByTagNameNS(W_NS, 'ind'));
  existingInds.forEach(node => pPr.removeChild(node));
  const localInds = Array.from(pPr.getElementsByTagName('ind'));
  localInds.forEach(node => pPr.removeChild(node));

  // 统一清理非对齐制表位，由上层投影按需要重建对齐 tab stop
  const existingTabs = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
  existingTabs.forEach(node => pPr.removeChild(node));
  const localTabs = Array.from(pPr.getElementsByTagName('tabs'));
  localTabs.forEach(node => pPr.removeChild(node));

  // 严格对齐母版行间距 300 dxa
  let spacing = pPr.getElementsByTagNameNS(W_NS, 'spacing')[0] || pPr.querySelector('spacing');
  if (!spacing) {
    spacing = p.ownerDocument.createElementNS(W_NS, 'w:spacing');
    pPr.appendChild(spacing);
  }
  spacing.setAttributeNS(W_NS, 'w:line', '300');
  spacing.setAttributeNS(W_NS, 'w:lineRule', 'auto');

  const ind = p.ownerDocument.createElementNS(W_NS, 'w:ind');
  ind.setAttributeNS(W_NS, 'w:left', String(leftVal));
  ind.setAttributeNS(W_NS, 'w:leftChars', '0');
  ind.setAttributeNS(W_NS, 'w:hanging', String(hangingVal));
  pPr.appendChild(ind);

  // 严格杜绝两端对齐 (both) 或居中对齐 (center) 引发的词间距横向拉伸走样，统一纯左对齐 (left)
  let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')[0] || pPr.querySelector('jc');
  if (!jc) {
    jc = p.ownerDocument.createElementNS(W_NS, 'w:jc');
    pPr.appendChild(jc);
  }
  jc.setAttributeNS(W_NS, 'w:val', 'left');
}


export function writeCellValue(cell, value, roleStyle = null, options = {}) {
  if (!cell?.editable) throw new DocxEngineError(cell?.protectedReason || '该单元格不是可编辑值区域。', 'LOCKED_FIELD');
  const valStr = typeof value === 'object' && value !== null && 'value' in value
    ? value.value
    : String(value ?? '');
  // 严格压缩连续空行，杜绝多余空白占位行，但保留段落间语义空行 (OW-LineBreak-02)
  const clean = valStr.replace(/\r\n?/g, '\n').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
  replaceCellValueContent(cell, clean, roleStyle);
  refreshCellText(cell);

  // 底层 OOXML 保障：仅当策略/角色显式声明垂直对齐或行高阈值时执行同步，零强制居中硬编码
  try {
    const doc = cell?.node?.ownerDocument;
    const trNode = cell?.node?.parentNode;
    if (doc && trNode && trNode.nodeName === 'w:tr') {
      const tcs = Array.from(trNode.getElementsByTagNameNS(W_NS, 'tc'));
      const vAlignVal = options?.vAlign !== undefined ? options.vAlign : (roleStyle?.vAlign ?? null);
      if (tcs.length >= 2 && vAlignVal) {
        let tcPr = cell.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
        if (!tcPr) {
          tcPr = doc.createElementNS(W_NS, 'w:tcPr');
          cell.node.insertBefore(tcPr, cell.node.firstChild);
        }
        let vAlignEl = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')?.[0];
        if (!vAlignEl) {
          vAlignEl = doc.createElementNS(W_NS, 'w:vAlign');
          tcPr.appendChild(vAlignEl);
        }
        vAlignEl.setAttributeNS(W_NS, 'w:val', String(vAlignVal));
      }
      if (tcs.length >= 2 && (options?.normalizeRowHeight === true || options?.stdRowHeightDxa !== undefined || options?.defaultColWidthDxa !== undefined)) {
        normalizeSingleLineBloatedRowHeight(trNode, options);
      }
    }
  } catch (e) {
    console.warn('[ooxml-io] cell height cleanup failed:', e?.message || e);
  }
}


function computeConfiguredSeqSeparator(num, existingSep = '', options = {}) {
  if (typeof options?.seqSeparator === 'string' && options.seqSeparator.length > 0) {
    return options.seqSeparator;
  }
  const padCfg = options?.seqPadWidths;
  if (padCfg && typeof padCfg === 'object') {
    const prefixDigits = String(num).split('.')[0].length;
    const padLen = Number(prefixDigits >= 2 ? (padCfg.twoDigit ?? padCfg.wide) : (padCfg.oneDigit ?? padCfg.narrow));
    if (Number.isFinite(padLen) && padLen > 0) {
      const minSep = Number(padCfg.minSpaces ?? 2);
      const spaceCount = Math.max(minSep, padLen - String(num).length);
      return ' '.repeat(spaceCount);
    }
  }
  if (existingSep && existingSep.includes('\t')) {
    return existingSep.replace(/\t+/g, '  ');
  }
  return existingSep || ' ';
}

export function writeCellLabel(cell, value, allowLabelEdit = false, roleStyle = null, options = {}) {
  if (!allowLabelEdit) throw new DocxEngineError('标签默认锁定，请先开启“允许修改标签文本”。', 'LOCKED_LABEL');
  if (!cell?.labelNodes?.length) throw new DocxEngineError('该单元格没有可编辑的标签运行区。', 'NO_LABEL');
  let clean = String(value ?? '').trim();
  let rewrotePrefix = false;
  const noColonList = Array.isArray(options?.noTrailingColonExceptions) ? options.noTrailingColonExceptions : [];
  const skipColon = (txt) => noColonList.some((ex) => ex && txt.includes(ex));
  const trailingColon = typeof options?.trailingColon === 'string' ? options.trailingColon : '';
  const callerPrefixMatch = clean.match(/^(\d+\.\d+)([ \t]+)(.*)$/);
  if (callerPrefixMatch) {
    let core = callerPrefixMatch[3].trim();
    if (trailingColon && !/[：:]$/.test(core) && !skipColon(core)) core += trailingColon;
    const num = callerPrefixMatch[1];
    const separator = computeConfiguredSeqSeparator(num, callerPrefixMatch[2], options);
    clean = `${num}${separator}${core}`;
    rewrotePrefix = true;
  } else if (cell.row >= 1 && /^\s*(\d+\.\d+)/.test(cell.text)) {
    const existingPrefixMatch = cell.text.match(/^\s*(\d+\.\d+)([ \t]*)/);
    const num = existingPrefixMatch[1];
    const existingSep = existingPrefixMatch[2] || '';
    clean = clean.replace(/^\s*\d+\.\d+\s*/, '').trim();
    if (trailingColon && !/[：:]$/.test(clean) && !skipColon(clean)) clean += trailingColon;
    const separator = computeConfiguredSeqSeparator(num, existingSep, options);
    clean = `${num}${separator}${clean}`;
    rewrotePrefix = true;
  }
  if (rewrotePrefix) {
    const labelNodeSet = new Set(cell.labelNodes);
    const valueNodeSet = new Set(cell.valueNodes || []);
    for (const paragraph of cell.paragraphs || []) {
      const runs = descendants(paragraph.node, 'r');
      let seenLabel = false;
      for (const runNode of runs) {
        const tNodes = descendants(runNode, 't');
        if (tNodes.some((t) => valueNodeSet.has(t))) break;
        if (tNodes.some((t) => labelNodeSet.has(t))) seenLabel = true;
        if (seenLabel || !valueNodeSet.size) {
          for (const tabNode of descendants(runNode, 'tab')) {
            tabNode.parentNode?.removeChild(tabNode);
          }
        }
      }
    }
  }
  distributeText(cell.labelNodes, clean);
  applyRoleTypography(cell.labelNodes, roleStyle, true);
  refreshCellText(cell);
}


export function sequenceMatch(text) {
  return String(text || '').match(/^(\s*)(\d+)\.(\d+)(\s*)(.*)$/s);
}


function replaceSequence(cell, sectionNumber, itemNumber, options = {}) {
  if (!cell) return false;
  const full = combinedNodeText(cell.paragraphs.flatMap((paragraph) => paragraph.runs.flatMap((run) => run.textNodes)));
  const match = sequenceMatch(full);
  if (!match || Number(match[2]) !== Number(sectionNumber)) return false;
  const itemStr = `${sectionNumber}.${itemNumber}`;
  const separator = computeConfiguredSeqSeparator(itemStr, match[4] || ' ', options);
  const replacement = `${match[1]}${itemStr}${separator}${match[5]}`;
  distributeText(cell.paragraphs.flatMap((paragraph) => paragraph.runs.flatMap((run) => run.textNodes)), replacement);
  refreshCellText(cell);
  return true;
}

/**
 * 全局表格拓扑自愈守卫 (Global Table Topology Guard)
 * 扫描全文档所有表格，自动纠正由于删列或收敛导致的行宽度缺损、跨列遗漏与悬空 vMerge
 */

export function healAllTableTopologies(docXml) {
  if (!docXml) return;
  // 全局物理清除所有表格内的 <w:numPr> 自动编号属性 (REQ-S3-DUP-PURGE)
  // 杜绝从原始母版残留的列表定义在 Word 中触发自动编号叠加导致序号重复 (如 3.1 3.1)
  const numPrs = Array.from(docXml.getElementsByTagNameNS(W_NS, 'numPr'));
  for (const np of numPrs) {
    np.parentNode?.removeChild(np);
  }
  const localNumPrs = Array.from(docXml.getElementsByTagName('numPr'));
  for (const np of localNumPrs) {
    np.parentNode?.removeChild(np);
  }
  const tbls = Array.from(docXml.getElementsByTagNameNS(W_NS, 'tbl'));
  for (const tbl of tbls) {
    const gridCols = Array.from(tbl.getElementsByTagNameNS(W_NS, 'gridCol'));
    if (gridCols.length === 0) continue;
    const gridWidths = gridCols.map((c) => Number(c.getAttributeNS(W_NS, 'w') || 0));
    const totalGridWidth = gridWidths.reduce((a, b) => a + b, 0);
    const totalGridCols = gridCols.length;

    const rows = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const cells = Array.from(row.getElementsByTagNameNS(W_NS, 'tc'));
      if (cells.length === 0) continue;

      let rowWidth = 0;
      let rowSpan = 0;
      for (const cell of cells) {
        const tcPr = cell.getElementsByTagNameNS(W_NS, 'tcPr')[0];
        const tcWNode = tcPr?.getElementsByTagNameNS(W_NS, 'tcW')[0];
        const spanNode = tcPr?.getElementsByTagNameNS(W_NS, 'gridSpan')[0];
        const wVal = Number(tcWNode?.getAttributeNS(W_NS, 'w') || 0);
        const sVal = Number(spanNode?.getAttributeNS(W_NS, 'val') || 1);
        rowWidth += wVal;
        rowSpan += sVal;
      }

      // 1. 自动自愈总宽度缺损与跨列不足
      if (rowWidth < totalGridWidth || rowSpan < totalGridCols) {
        const deficitWidth = totalGridWidth - rowWidth;
        const deficitSpan = totalGridCols - rowSpan;
        const lastCell = cells[cells.length - 1];
        if (lastCell) {
          let tcPr = lastCell.getElementsByTagNameNS(W_NS, 'tcPr')[0];
          if (!tcPr) {
            tcPr = docXml.createElementNS(W_NS, 'w:tcPr');
            lastCell.insertBefore(tcPr, lastCell.firstChild);
          }
          let tcW = tcPr.getElementsByTagNameNS(W_NS, 'tcW')[0];
          if (!tcW) {
            tcW = docXml.createElementNS(W_NS, 'w:tcW');
            tcPr.appendChild(tcW);
          }
          const curW = Number(tcW.getAttributeNS(W_NS, 'w') || 0);
          tcW.setAttributeNS(W_NS, 'w', String(curW + Math.max(0, deficitWidth)));
          tcW.setAttributeNS(W_NS, 'type', 'dxa');

          let gridSpan = tcPr.getElementsByTagNameNS(W_NS, 'gridSpan')[0];
          if (!gridSpan) {
            gridSpan = docXml.createElementNS(W_NS, 'w:gridSpan');
            tcPr.appendChild(gridSpan);
          }
          const curSpan = Number(gridSpan.getAttributeNS(W_NS, 'val') || 1);
          gridSpan.setAttributeNS(W_NS, 'val', String(curSpan + Math.max(0, deficitSpan)));
        }
      }

      // 2. 自动剥除孤立的纵向合并 (vMerge)：按逻辑 gridCol 起点匹配（兼容变列宽与 3 列合并继续格）
      const mapRowCellsByGridCol = (trEl) => {
        if (!trEl) return [];
        const trPrEl = trEl.getElementsByTagNameNS(W_NS, 'trPr')[0];
        const gbEl = trPrEl?.getElementsByTagNameNS(W_NS, 'gridBefore')[0];
        let colCursor = Number(gbEl?.getAttributeNS(W_NS, 'val') || gbEl?.getAttribute('w:val') || 0);
        const mapped = [];
        for (const tc of directChildren(trEl, 'tc')) {
          const tcPrEl = tc.getElementsByTagNameNS(W_NS, 'tcPr')[0];
          const gsEl = tcPrEl?.getElementsByTagNameNS(W_NS, 'gridSpan')[0];
          const span = Math.max(1, Number(gsEl?.getAttributeNS(W_NS, 'val') || gsEl?.getAttribute('w:val') || 1));
          const vmEl = tcPrEl?.getElementsByTagNameNS(W_NS, 'vMerge')[0] || null;
          const vmVal = vmEl ? (vmEl.getAttributeNS(W_NS, 'val') || vmEl.getAttribute('w:val') || 'continue') : null;
          mapped.push({ cell: tc, tcPr: tcPrEl, vMerge: vmEl, vMergeVal: vmVal, colStart: colCursor, colEnd: colCursor + span });
          colCursor += span;
        }
        return mapped;
      };
      const curMapped = mapRowCellsByGridCol(row);
      const prevMapped = rIdx > 0 ? mapRowCellsByGridCol(rows[rIdx - 1]) : [];
      const nextMapped = rIdx + 1 < rows.length ? mapRowCellsByGridCol(rows[rIdx + 1]) : [];
      for (const item of curMapped) {
        if (!item.vMerge || !item.tcPr) continue;
        if (item.vMergeVal === 'restart') {
          const nextMatch = nextMapped.find((nm) => nm.colStart === item.colStart);
          if (!nextMatch?.vMerge || nextMatch.vMergeVal === 'restart') {
            item.tcPr.removeChild(item.vMerge);
          }
        } else {
          const prevMatch = prevMapped.find((pm) => pm.colStart === item.colStart);
          if (!prevMatch?.vMerge) {
            item.tcPr.removeChild(item.vMerge);
          }
        }
      }
    }
  }
}

/**
 * 表格行几何拓扑与跨列自愈中枢 (Table Row Geometry Normalizer)
 * 彻底杜绝因删列或收敛导致的总宽度缺失、gridSpan 遗漏或悬空 vMerge 破坏排版
 */

/**
 * Generic section-scoped row sequence renumbering (pure structural indexing; L1 policies configure exceptions/formatting).
 */
export function renumberRecord(record, options = {}) {
  const section = Number(record?.sectionNumber);
  const domainRules = options?.ooxmlDomainRules || record?.engine?.ooxmlDomainRules || {};
  const protectedSections = (Array.isArray(options?.protectedSections)
    ? options.protectedSections
    : (Array.isArray(domainRules?.protectedSectionsForRenumber) ? domainRules.protectedSectionsForRenumber : [])).map(Number);
  if (!Number.isFinite(section) || !section || protectedSections.includes(section) || record.kind !== 'table') return [];
  let next = 0;
  const seenNodes = new Set();
  const changes = [];
  for (const row of record.rows.slice(1)) {
    const cell = row.cells[0];
    if (!cell || row.cells.length === 1) continue;
    if (cell.node && seenNodes.has(cell.node)) continue;
    if (cell.node) seenNodes.add(cell.node);
    const match = sequenceMatch(cell.text);
    if (!match || Number(match[2]) !== section) continue;
    const rest = match[5].trim();
    if (!rest || cell.kind === 'value-only' || (!cell.sequence && /^[+\-<>=~]\s*\d/.test(rest))) continue;
    const oldItem = Number(match[3]);
    const item = ++next;
    const formatted = typeof options?.formatLabelCell === 'function'
      ? options.formatLabelCell(cell, `${section}.${item}`, rest, record)
      : false;
    if (formatted) {
      if (oldItem !== item) {
        changes.push({ row: row.index, from: `${section}.${oldItem}`, to: `${section}.${item}` });
      }
    } else if (oldItem !== item) {
      changes.push({ row: row.index, from: `${section}.${oldItem}`, to: `${section}.${item}` });
      replaceSequence(cell, section, item, options);
    }
  }
  return changes;
}


export function deleteRow(engine, record, rowIndex, options = {}) {
  if (!record || record.kind !== 'table') throw new DocxEngineError('当前记录不是表格', 'NOT_TABLE');
  if (rowIndex === 0) throw new DocxEngineError('禁止删除章节标题行', 'PROTECTED_ROW');
  if (record.rows.length <= 2) throw new DocxEngineError('至少保留一行数据，禁止删除唯一行', 'PROTECTED_ROW');
  const row = record.rows[rowIndex];
  if (!row) throw new DocxEngineError('未找到要删除的行', 'ROW_NOT_FOUND');
  if (row.node && row.node.parentNode) {
    row.node.parentNode.removeChild(row.node);
  }
  engine.refresh();
  let updated = engine.records.find((item) => item.id === record.id);
  if (updated) {
    renumberRecord(updated, options);
    engine.refresh();
    updated = engine.records.find((item) => item.id === record.id);
  }
  return updated;
}


export function restoreSectionToTemplate(engine, baselineEngine, sectionIdentifier, options = {}) {
  if (!engine) throw new DocxEngineError('目标引擎为空。', 'ENGINE_NULL');
  if (!baselineEngine) throw new DocxEngineError('基准模板引擎为空。', 'BASELINE_NULL');

  const currentRecord = typeof sectionIdentifier === 'object' && sectionIdentifier
    ? sectionIdentifier
    : engine.records.find((r) => r.id === sectionIdentifier || (r.sectionNumber != null && r.sectionNumber === Number(sectionIdentifier)));

  if (!currentRecord || currentRecord.kind !== 'table') {
    throw new DocxEngineError('未找到当前可恢复的章节表格。', 'SECTION_NOT_FOUND');
  }

  const baselineRecord = baselineEngine.records.find((r) =>
    r.kind === 'table' &&
    (currentRecord.sectionNumber != null
      ? r.sectionNumber === currentRecord.sectionNumber
      : r.tableIndex === currentRecord.tableIndex)
  );

  if (!baselineRecord) {
    throw new DocxEngineError('未在初始模板中找到对应章节表格。', 'BASELINE_NOT_FOUND');
  }

  const currentTblNode = currentRecord.rows[0]?.node?.parentNode;
  const baselineTblNode = baselineRecord.rows[0]?.node?.parentNode;

  if (!currentTblNode || !baselineTblNode || !currentTblNode.parentNode) {
    throw new DocxEngineError('无法定位表格底层 XML 节点。', 'XML_NODE_NOT_FOUND');
  }

  const clonedTblNode = baselineTblNode.cloneNode(true);
  currentTblNode.parentNode.replaceChild(clonedTblNode, currentTblNode);

  engine.refresh();

  const updatedRecord = engine.records.find((r) =>
    r.kind === 'table' &&
    (currentRecord.sectionNumber != null
      ? r.sectionNumber === currentRecord.sectionNumber
      : r.tableIndex === currentRecord.tableIndex)
  );
  if (updatedRecord) {
    renumberRecord(updatedRecord, options);
  }
  return updatedRecord;
}


export function normalizedSequence(paragraph, cell) {
  if (!paragraph || cell?.row === 0) return null;
  const numText = paragraph.numberingText?.trim() || '';
  const rawText = paragraph.rawText || paragraph.text || '';

  const rawMatch = rawText.match(/^\s*(?:v)?(\d{1,2}(?:[\.．、]\d{1,2})+|\d{1,2}[\.．、])\s*([\.．、:：]|\s|$)?/i);
  const numMatch = numText.match(/^\s*(?:v)?(\d{1,2}(?:[\.．、]\d{1,2})+|\d{1,2}[\.．、])\s*([\.．、:：]|\s|$)?/i);

  const matchedStr = numMatch?.[1] || (numText ? numText : null) || rawMatch?.[1];
  if (!matchedStr) return null;

  const seqStr = matchedStr.replace(/[．]/g, '.');
  const cleanedSeq = seqStr.replace(/[\.、]$/, '');
  const displaySeq = `${cleanedSeq}  `;
  const stripLength = rawMatch ? rawMatch[0].length : 0;

  return {
    text: displaySeq,
    stripLength,
    rawNumber: cleanedSeq,
  };
}


export function classifyLabelTier(cell, row, paragraph, record) {
  if (!row || row.index === 0 || cell?.row === 0) return 'title';
  if (row.cells && row.cells[0] !== cell && cell?.col !== 0) return 'none';
  const text = cell.text?.trim() || '';
  const labelText = cell.labelText?.trim() || '';

  const seq = normalizedSequence(paragraph, cell);
  if (seq) return 'parent';

  if (labelText || /^[^\r\n：:]{1,100}[：:]/.test(text)) {
    return 'child';
  }

  return 'none';
}



export function clearCellValue(cell, valueStyle = null) {
  if (!cell || !cell.editable) return false;
  writeCellValue(cell, '', valueStyle);
  return true;
}


export function clearSectionValues(record, valueStyle = null) {
  if (!record || !Array.isArray(record.rows)) return 0;
  let clearedCount = 0;
  for (let rIdx = 0; rIdx < record.rows.length; rIdx++) {
    if (rIdx === 0 && Number(record.sectionNumber) >= 1) continue;
    const row = record.rows[rIdx];
    for (let cIdx = 0; cIdx < row.cells.length; cIdx++) {
      const cell = row.cells[cIdx];
      if (cell.editable) {
        writeCellValue(cell, '', valueStyle);
        clearedCount++;
      } else if (rIdx >= 1 && cIdx >= 1 && cell.kind !== 'label-only' && !cell.sequence) {
        cell.editable = true;
        cell.protectedReason = null;
        writeCellValue(cell, '', valueStyle);
        clearedCount++;
      }
    }
  }
  return clearedCount;
}

// ============================================================
// 预设优先级覆盖核心合并管线 (Preset Priority Overlay Pipeline)
// ============================================================



