import {
  computeSafeSeqTabStopDxa,
  buildEffectiveTopology
} from '../topology-classification-schema.js';
import {
  resolveFullWidthRowBorderOptions
} from '../topology-border-primitives.js';
import {
  deleteRow as deleteDocxRow,
  W_NS
} from '../ooxml-io.js';
import {
  cloneAndInsertRow,
  setWAttr
} from './cell-ops.js';
import {
  renderUniversalFullWidthRow
} from './full-width-renderer.js';
import {
  peekRowInSession,
  peekCellInSession,
  deleteRowFromSession,
  mergeCellsInSession,
  resolveFullWidthContentWithDrawings
} from './work-session.js';

export function getSectionTopology(session, secNum) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) throw new Error(`Section ${secNum} not found in session`);

  const tblNode = record.tableNode || record.node || record.rows?.[0]?.node?.parentNode;
  const gridCols = tblNode ? Array.from(tblNode.getElementsByTagNameNS(W_NS, 'gridCol')) : [];
  const gridWidths = gridCols.map(c => Number(c.getAttributeNS(W_NS, 'w') || c.getAttribute('w:w') || 0));
  const totalGridWidth = gridWidths.reduce((a, b) => a + b, 0);

  const rows = (record.rows || []).map((row, rIdx) => {
    const cells = (row.cells || []).map((cell, cIdx) => {
      const gsNode = cell.node?.getElementsByTagNameNS?.(W_NS, 'gridSpan')?.[0]
        || cell.node?.getElementsByTagName?.('w:gridSpan')?.[0];
      const gridSpan = Number(gsNode?.getAttributeNS?.(W_NS, 'val') || gsNode?.getAttribute?.('w:val') || 1);

      const tcWNode = cell.node?.getElementsByTagNameNS?.(W_NS, 'tcW')?.[0]
        || cell.node?.getElementsByTagName?.('w:tcW')?.[0];
      const width = Number(tcWNode?.getAttributeNS?.(W_NS, 'w') || tcWNode?.getAttribute?.('w:w') || 0);

      const runs = (cell.paragraphs || []).flatMap(p => p.runs || []);
      const isBold = cell.bold !== undefined ? Boolean(cell.bold) : runs.some(r => r.bold);

      return {
        cellIndex: cIdx,
        text: (cell.text || '').trim(),
        gridSpan,
        widthTwips: width,
        bold: isBold
      };
    });

    let type = 'MULTI_COLUMN';
    if (cells.length === 1 || (cells[0] && cells[0].gridSpan >= (gridCols.length || 2))) {
      type = 'FULL_WIDTH';
    } else if (cells.length === 2) {
      type = 'TWO_COLUMN';
    }

    return {
      rowIndex: rIdx,
      type,
      cellCount: cells.length,
      cells
    };
  });

  return {
    sectionNumber: secNum,
    title: record.title || '',
    rowCount: rows.length,
    columnCount: gridCols.length || (record.columns || 2),
    gridWidthsTwips: gridWidths,
    totalWidthTwips: totalGridWidth,
    rows
  };
}

/**
 * 触觉透视行 (Peek Row - 便捷重载通道)
 */
export function peekRow(session, ...args) {
  if (typeof args[0] === 'object' && args[0] !== null) {
    return peekRowInSession(session, args[0]);
  }
  const [sectionNumber, rowIndex] = args;
  return peekRowInSession(session, { sectionNumber, rowIndex });
}

/**
 * 触觉透视单元格 (Peek Cell - 便捷重载通道)
 */
export function peekCell(session, ...args) {
  if (typeof args[0] === 'object' && args[0] !== null) {
    return peekCellInSession(session, args[0]);
  }
  const [sectionNumber, rowIndex, cellIndex] = args;
  return peekCellInSession(session, { sectionNumber, rowIndex, cellIndex });
}

/**
 * 行级重塑器：智能扩充或缩减表格行数，新增行自动继承邻近数据行的边框样式与内边距，严禁破坏外实内虚规则
 * @param {Object} session
 * @param {number} secNum
 * @param {number} targetRowCount
 */
export function reshapeTableRows(session, secNum, targetRowCount) {
  if (targetRowCount <= 0) throw new Error(`targetRowCount must be > 0, received ${targetRowCount}`);
  const initialRecord = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!initialRecord) throw new Error(`Section ${secNum} not found in session`);

  const currentRowCount = initialRecord.rows?.length || 0;
  if (currentRowCount === targetRowCount) {
    return { success: true, sectionNumber: secNum, previousRowCount: currentRowCount, newRowCount: targetRowCount };
  }

  const topoSec = session.topology?.sections?.find(s => s.sectionNumber === secNum);
  const rowTpl = topoSec?.rowTemplates || session.templateProfile?.rowTemplatesBySection?.[secNum] || null;
  const lockedSet = new Set(Array.isArray(rowTpl?.lockedRowIndices) ? rowTpl.lockedRowIndices : []);

  if (targetRowCount > currentRowCount) {
    const toAdd = targetRowCount - currentRowCount;
    for (let i = 0; i < toAdd; i++) {
      const currentRecord = (session.engine.records || []).find(r => r.sectionNumber === secNum);
      const insertedIdx = currentRecord.rows.length;
      const preferredClone = rowTpl?.dataCloneRowIndex ?? rowTpl?.kvCloneRowIndex;
      const cloneFromIdx = (preferredClone !== null && preferredClone !== undefined && preferredClone < currentRecord.rows.length)
        ? preferredClone
        : Math.max(1, currentRecord.rows.length - 1);
      cloneAndInsertRow(session.engine, currentRecord, insertedIdx, cloneFromIdx);
    }
  } else {
    const toRemove = currentRowCount - targetRowCount;
    for (let i = 0; i < toRemove; i++) {
      const currentRecord = (session.engine.records || []).find(r => r.sectionNumber === secNum);
      const removeIdx = currentRecord.rows.length - 1;
      if (removeIdx <= 0 || currentRecord.rows.length <= 2 || lockedSet.has(removeIdx)) break;
      deleteDocxRow(session.engine, currentRecord, removeIdx);
    }
  }

  session.modifiedSections.add(secNum);
  const finalRecord = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  return {
    success: true,
    sectionNumber: secNum,
    previousRowCount: currentRowCount,
    newRowCount: finalRecord?.rows?.length || targetRowCount
  };
}

/**
 * 单行通栏裂变器：将多列数据行动态折叠为单通栏大通栏（如 Section 2 分类或 Section 3 说明行）
 * @param {Object} session
 * @param {number} secNum
 * @param {number} rowIdx
 * @param {string} content
 * @param {Object} options
 */
export function morphToFullWidth(session, secNum, rowIdx, content = '', options = {}) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) throw new Error(`Section ${secNum} not found in session`);
  if (!record.rows?.[rowIdx]) throw new Error(`Row ${rowIdx} not found in Section ${secNum}`);
  if (record.rows[rowIdx].node) {
    Array.from(record.rows[rowIdx].node.getElementsByTagNameNS(W_NS, 'vMerge')).forEach((vm) => vm.parentNode?.removeChild(vm));
    Array.from(record.rows[rowIdx].node.getElementsByTagNameNS(W_NS, 'gridBefore')).forEach((gb) => gb.parentNode?.removeChild(gb));
    Array.from(record.rows[rowIdx].node.getElementsByTagNameNS(W_NS, 'gridAfter')).forEach((ga) => ga.parentNode?.removeChild(ga));
  }

  const effectiveContent = resolveFullWidthContentWithDrawings(session, secNum, content, options);
  const markRuntimeOutline = Boolean(options?.isFullWidthOutline || options?.seamlessOutlinePosition);
  if (markRuntimeOutline) {
    session.runtimeOutlineSections ??= new Set();
    session.runtimeOutlineSections.add(secNum);
  }

  if (Array.isArray(options.lineMetas) && options.lineMetas.length > 0) {
    renderUniversalFullWidthRow(record, rowIdx, effectiveContent, {
      isEnglish: session.isEnglish,
      targetEngine: session.engine,
      effectiveTopology: buildEffectiveTopology(session.topology || session.templateProfile, options.l1Policy),
      outlinePolicy: {
        ...(options.l1Policy?.section2OutlinePolicy || {}),
        ...(options.outlinePolicy || {})
      },
      ...options
    });
  } else {
    const tplSec = (session.topology?.sections || []).find((s) => Number(s.sectionNumber) === Number(secNum));
    const borderOpts = resolveFullWidthRowBorderOptions({
      tplSec,
      bodyRows: (record.rows || []).slice(1),
      rowIndex: rowIdx,
      totalRows: record.rows?.length || 1,
      hasRuntimeOutline: Boolean(session.runtimeOutlineSections?.has(secNum)),
      isExplicitOutlineOp: markRuntimeOutline,
      standardInsideBorders: session.topology?.geometryProfile?.standardInsideBorders || null
    });
    renderUniversalFullWidthRow(record, rowIdx, effectiveContent, {
      isEnglish: session.isEnglish,
      targetEngine: session.engine,
      effectiveTopology: options.effectiveTopology || buildEffectiveTopology(session.topology || session.templateProfile, options.l1Policy),
      ...borderOpts,
      ...options
    });
  }

  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum, rowIndex: rowIdx };
}

/**
 * 单行多列重构器：将通栏行或非标行拆分重构为标准多列网格
 * @param {Object} session
 * @param {number} secNum
 * @param {number} rowIdx
 * @param {Array<number>} colWidths
 * @param {Object} options
 */
export function morphToMultiColumn(session, secNum, rowIdx, colWidths = null, options = {}) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) throw new Error(`Section ${secNum} not found in session`);
  const row = record.rows?.[rowIdx];
  if (!row?.node) throw new Error(`Row ${rowIdx} not found in Section ${secNum}`);

  const doc = row.node.ownerDocument;
  const tblNode = record.tableNode || record.node || row.node.parentNode;
  let targetWidths = colWidths;
  if (!targetWidths || targetWidths.length === 0) {
    const gridCols = tblNode ? Array.from(tblNode.getElementsByTagNameNS(W_NS, 'gridCol')) : [];
    const ratio = Number(options.splitRatio ?? session.templateProfile?.geometryProfile?.twoColSplitRatio ?? 0);
    if (gridCols.length > 0) {
      targetWidths = gridCols.map(c => Number(c.getAttributeNS(W_NS, 'w') || c.getAttribute('w:w') || 0));
    } else if (Array.isArray(session.templateProfile?.geometryProfile?.standardTwoColGridDxa) && session.templateProfile.geometryProfile.standardTwoColGridDxa.length >= 2) {
      targetWidths = [...session.templateProfile.geometryProfile.standardTwoColGridDxa];
    } else if (ratio > 0 && ratio < 1 && Number(session.templateProfile?.geometryProfile?.standardTableWidthDxa) > 0) {
      const total = Number(session.templateProfile.geometryProfile.standardTableWidthDxa);
      const c0 = Math.round(total * ratio);
      targetWidths = [c0, total - c0];
    } else {
      throw new Error(`[MORPH_MULTI_COL_NO_WIDTHS] Section ${secNum} Row ${rowIdx} requires explicit colWidths, tblGrid, or configured geometryProfile split widths.`);
    }
  }

  const topoGeo = session.templateProfile?.geometryProfile || {};
  const topoRoles = session.templateProfile?.typographyProfile?.roles || {};
  const tblBordersNode = tblNode?.getElementsByTagNameNS(W_NS, 'tblPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tblBorders')?.[0] || null;
  const readTblBorder = (side) => {
    const b = tblBordersNode?.getElementsByTagNameNS(W_NS, side)?.[0];
    if (!b) return null;
    const val = b.getAttributeNS(W_NS, 'val') || b.getAttribute('w:val') || null;
    const sz = b.getAttributeNS(W_NS, 'sz') || b.getAttribute('w:sz') || null;
    const color = b.getAttributeNS(W_NS, 'color') || b.getAttribute('w:color') || null;
    return val ? { val, sz, color } : null;
  };
  const vAlignVal = options.vAlign !== undefined
    ? options.vAlign
    : (topoRoles?.DATA_ROW?.vAlign ?? topoGeo?.vAlign ?? null);
  const outerBorder = options.outerBorder || topoGeo?.outerBorder || readTblBorder('top') || null;
  const insideHBorder = options.insideBorders?.insideH || topoGeo?.standardInsideBorders?.insideH || readTblBorder('insideH')?.val || null;
  const insideVBorder = options.insideBorders?.insideV || topoGeo?.standardInsideBorders?.insideV || readTblBorder('insideV')?.val || null;
  const defaultBorderSz = String(options.borderSz ?? outerBorder?.sz ?? '4');
  const defaultBorderColor = String(options.borderColor ?? outerBorder?.color ?? 'auto');

  const existingTcs = Array.from(row.node.getElementsByTagNameNS(W_NS, 'tc'));
  existingTcs.forEach(tc => row.node.removeChild(tc));

  row.cells = [];

  targetWidths.forEach((width, cIdx) => {
    const tcNode = doc.createElementNS(W_NS, 'w:tc');
    row.node.appendChild(tcNode);

    const tcPr = doc.createElementNS(W_NS, 'w:tcPr');
    tcNode.appendChild(tcPr);

    const tcW = doc.createElementNS(W_NS, 'w:tcW');
    tcW.setAttributeNS(W_NS, 'w:w', String(width));
    tcW.setAttributeNS(W_NS, 'w:type', 'dxa');
    tcPr.appendChild(tcW);

    if (vAlignVal) {
      const vAlign = doc.createElementNS(W_NS, 'w:vAlign');
      vAlign.setAttributeNS(W_NS, 'w:val', String(vAlignVal));
      tcPr.appendChild(vAlign);
    }

    const isFirstCol = cIdx === 0;
    const isLastCol = cIdx === targetWidths.length - 1;
    const isFirstRow = rowIdx === 0;
    const isLastRow = rowIdx === (record.rows?.length || 1) - 1;

    const topVal = isFirstRow ? outerBorder?.val : insideHBorder;
    const bottomVal = isLastRow ? (readTblBorder('bottom')?.val || outerBorder?.val) : insideHBorder;
    const leftVal = isFirstCol ? (readTblBorder('left')?.val || outerBorder?.val) : insideVBorder;
    const rightVal = isLastCol ? (readTblBorder('right')?.val || outerBorder?.val) : insideVBorder;

    if (topVal || bottomVal || leftVal || rightVal) {
      const tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
      tcPr.appendChild(tcBorders);
      const appendBorderSide = (side, val) => {
        if (!val) return;
        const bEl = doc.createElementNS(W_NS, `w:${side}`);
        bEl.setAttributeNS(W_NS, 'w:val', String(val));
        bEl.setAttributeNS(W_NS, 'w:sz', val === 'none' ? '0' : defaultBorderSz);
        bEl.setAttributeNS(W_NS, 'w:space', '0');
        bEl.setAttributeNS(W_NS, 'w:color', defaultBorderColor);
        tcBorders.appendChild(bEl);
      };
      appendBorderSide('top', topVal);
      appendBorderSide('bottom', bottomVal);
      appendBorderSide('left', leftVal);
      appendBorderSide('right', rightVal);
    }

    const pNode = doc.createElementNS(W_NS, 'w:p');
    tcNode.appendChild(pNode);

    const newCell = {
      node: tcNode,
      text: '',
      bold: isFirstCol && rowIdx > 0
    };
    row.cells.push(newCell);
  });

  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum, rowIndex: rowIdx, columnCount: targetWidths.length };
}

/**
 * 行插入通道 (Insert Row After - 便捷通道)
 */
export function insertRowAfter(session, secNum, rowIdx, cloneFromRowIdx = null) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) throw new Error(`Section ${secNum} not found in session`);

  const targetIdx = rowIdx + 1;
  const cloneSource = cloneFromRowIdx !== null ? cloneFromRowIdx : rowIdx;
  cloneAndInsertRow(session.engine, record, targetIdx, cloneSource);

  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum, insertedRowIndex: targetIdx };
}

/**
 * 物理行删除通道 (Delete Row - 便捷通道)
 */
export function deleteRow(session, secNum, rowIdx) {
  return deleteRowFromSession(session, { sectionNumber: secNum, rowIndex: rowIdx });
}

/**
 * 单元格合并通道 (Merge Cells - 便捷通道)
 */
export function mergeCells(session, secNum, rowIdx, fromCol, toCol) {
  const colSpan = (toCol - fromCol) + 1;
  return mergeCellsInSession(session, { sectionNumber: secNum, rowIndex: rowIdx, colStart: fromCol, colSpan });
}

/**
 * 将拓扑识别层提取的语义角色样式原型 (stylePrototype) 精准复用至目标单元格
 * 优先读取该节自身 stylePrototypes，其次读取文档级众数 stylePrototypes
 */
export function applyRoleStylePrototype(session, { sectionNumber, rowIndex, cellIndex, role }) {
  const secProfile = (session?.templateProfile?.sections || []).find(s => s.sectionNumber === sectionNumber);
  const proto = secProfile?.stylePrototypes?.[role] || session?.templateProfile?.stylePrototypes?.[role];
  if (!proto) return { applied: false, reason: `No stylePrototype for role ${role}` };
  const record = (session.engine?.records || []).find(r => r.sectionNumber === sectionNumber);
  const cell = record?.rows?.[rowIndex]?.cells?.[cellIndex];
  if (!cell?.node) return { applied: false, reason: 'Target cell not found' };

  const doc = session.engine.documentXml;
  if (proto.shadingFill || proto.vAlign) {
    let tcPr = cell.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
    if (!tcPr) {
      tcPr = doc.createElementNS(W_NS, 'w:tcPr');
      cell.node.insertBefore(tcPr, cell.node.firstChild);
    }
    if (proto.shadingFill) {
      let shd = tcPr.getElementsByTagNameNS(W_NS, 'shd')?.[0];
      if (!shd) {
        shd = doc.createElementNS(W_NS, 'w:shd');
        tcPr.appendChild(shd);
      }
      shd.setAttributeNS(W_NS, 'w:val', 'clear');
      shd.setAttributeNS(W_NS, 'w:fill', proto.shadingFill);
    }
    if (proto.vAlign) {
      let va = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')?.[0];
      if (!va) {
        va = doc.createElementNS(W_NS, 'w:vAlign');
        tcPr.appendChild(va);
      }
      va.setAttributeNS(W_NS, 'w:val', proto.vAlign);
    }
  }

  const p = cell.node.getElementsByTagNameNS(W_NS, 'p')?.[0];
  if (p) {
    let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
    if (!pPr) {
      pPr = doc.createElementNS(W_NS, 'w:pPr');
      p.insertBefore(pPr, p.firstChild);
    }
    if (proto.align) {
      let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')?.[0];
      if (!jc) {
        jc = doc.createElementNS(W_NS, 'w:jc');
        pPr.appendChild(jc);
      }
      jc.setAttributeNS(W_NS, 'w:val', proto.align);
    }
    if (proto.lineSpacing) {
      let sp = pPr.getElementsByTagNameNS(W_NS, 'spacing')?.[0];
      if (!sp) {
        sp = doc.createElementNS(W_NS, 'w:spacing');
        pPr.appendChild(sp);
      }
      sp.setAttributeNS(W_NS, 'w:line', String(proto.lineSpacing));
    }
    if (proto.indentLeft > 0 || proto.indentHanging > 0 || proto.indentFirstLine > 0) {
      let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
      if (!ind) {
        ind = doc.createElementNS(W_NS, 'w:ind');
        pPr.appendChild(ind);
      }
      ind.setAttributeNS(W_NS, 'w:left', String(proto.indentLeft || 0));
      if (proto.indentHanging > 0) ind.setAttributeNS(W_NS, 'w:hanging', String(proto.indentHanging));
      if (proto.indentFirstLine > 0) ind.setAttributeNS(W_NS, 'w:firstLine', String(proto.indentFirstLine));
    }
    const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
    for (const r of runs) {
      let rPr = r.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
      if (!rPr) {
        rPr = doc.createElementNS(W_NS, 'w:rPr');
        r.insertBefore(rPr, r.firstChild);
      }
      if (proto.font || proto.asciiFont) {
        let rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
        if (!rFonts) {
          rFonts = doc.createElementNS(W_NS, 'w:rFonts');
          rPr.appendChild(rFonts);
        }
        if (proto.font) rFonts.setAttributeNS(W_NS, 'w:eastAsia', proto.font);
        if (proto.asciiFont) rFonts.setAttributeNS(W_NS, 'w:ascii', proto.asciiFont);
      }
      if (proto.sz) {
        let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')?.[0];
        if (!sz) {
          sz = doc.createElementNS(W_NS, 'w:sz');
          rPr.appendChild(sz);
        }
        sz.setAttributeNS(W_NS, 'w:val', String(proto.sz));
      }
      if (proto.color) {
        let clr = rPr.getElementsByTagNameNS(W_NS, 'color')?.[0];
        if (!clr) {
          clr = doc.createElementNS(W_NS, 'w:color');
          rPr.appendChild(clr);
        }
        clr.setAttributeNS(W_NS, 'w:val', proto.color);
      }
      const existingB = rPr.getElementsByTagNameNS(W_NS, 'b')?.[0];
      if (proto.bold && !existingB) {
        rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
      } else if (!proto.bold && existingB) {
        rPr.removeChild(existingB);
      }
      const existingI = rPr.getElementsByTagNameNS(W_NS, 'i')?.[0];
      if (proto.italic && !existingI) {
        rPr.appendChild(doc.createElementNS(W_NS, 'w:i'));
      } else if (!proto.italic && existingI) {
        rPr.removeChild(existingI);
      }
    }
  }
  return { applied: true, role };
}

/**
 * 自适应排版标尺自检与注入 (Adaptive Ruler)
 * 探测章节最大序号位数，按模板拓扑提取的 tiers 动态注入（未提取到缩进档位时保持 0）
 */
export function applyAdaptiveRuler(session, secNum) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) return { success: false, reason: `Section ${secNum} not found` };

  let maxSeqChars = 0;
  let maxSeqText = '';
  for (const row of record.rows || []) {
    const c0Text = (row.cells?.[0]?.text || '').trim();
    const m = c0Text.match(/^(\d+(?:\.\d+)+)/);
    if (m) {
      const seqCharLen = m[1].length;
      if (seqCharLen > maxSeqChars) {
        maxSeqChars = seqCharLen;
        maxSeqText = m[1];
      }
    }
  }

  const activeTypoRuler = session.topology?.typographyProfile || session.templateProfile?.typographyProfile || null;
  const ruler = activeTypoRuler?.tabStops || null;
  const alignPolicy = activeTypoRuler?.outlineAlignmentPolicy || null;
  const seqSz = activeTypoRuler?.seqFontSize || activeTypoRuler?.labelFontSize || null;
  const seqFamily = activeTypoRuler?.seqAsciiFontFamily || activeTypoRuler?.seqFontFamily || null;
  const fontMetrics = activeTypoRuler?.fontMetrics || session.userPolicy?.fontMetrics || null;
  const computedIndent = computeSafeSeqTabStopDxa({
    seqText: maxSeqText,
    tabStops: ruler,
    seqFontSize: seqSz,
    seqFontFamily: seqFamily,
    fontMetrics,
    fallbackIndentDxa: alignPolicy?.indentTiersDxa?.[1] || null
  });
  const targetIndent = String(computedIndent || 0);
  const alignSubWithParent = alignPolicy?.subLabelAlignWithParentTextStart !== false;

  let seenSequencedParent = false;
  for (let rIdx = 1; rIdx < (record.rows || []).length; rIdx++) {
    const row = record.rows[rIdx];
    const c0 = row.cells?.[0];
    if (!c0?.node) continue;
    const c0Txt = (c0.text || '').trim();
    const hasSeqPrefix = /^\d+(?:\.\d+)+/.test(c0Txt);
    if (hasSeqPrefix) seenSequencedParent = true;

    const ps = Array.from(c0.node.getElementsByTagNameNS(W_NS, 'p'));
    if ((row.cells?.length || 0) === 1 && ps.length > 1) continue;
    for (const p of ps) {
      let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
      if (!pPr) continue;

      Array.from(pPr.getElementsByTagNameNS(W_NS, 'numPr')).forEach(n => pPr.removeChild(n));

      let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
      if (hasSeqPrefix && ind) {
        ind.setAttributeNS(W_NS, 'w:left', targetIndent);
        ind.setAttributeNS(W_NS, 'w:hanging', targetIndent);
        ind.removeAttributeNS(W_NS, 'leftChars');
        ind.removeAttribute('w:leftChars');
        ind.removeAttributeNS(W_NS, 'hangingChars');
        ind.removeAttribute('w:hangingChars');
        ind.removeAttributeNS(W_NS, 'firstLineChars');
        ind.removeAttribute('w:firstLineChars');
      } else if (!hasSeqPrefix && seenSequencedParent && alignSubWithParent && c0Txt && (row.cells?.length || 0) === 2) {
        // 无序号子标签（如 中文名称：）与上级序号标签（1.1\t产品名称：）正文首字垂直对齐
        const doc = c0.node.ownerDocument || session.engine.documentXml;
        if (!ind) {
          ind = doc.createElementNS(W_NS, 'w:ind');
          pPr.appendChild(ind);
        }
        const curLeft = Number(ind.getAttributeNS(W_NS, 'w:left') || ind.getAttribute('w:left') || 0);
        if (curLeft < 240) {
          ind.setAttributeNS(W_NS, 'w:left', targetIndent);
          ind.setAttributeNS(W_NS, 'w:hanging', '0');
        }
      }

      const tabsNodes = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
      tabsNodes.forEach(n => pPr.removeChild(n));
      const hasTabRun = p.getElementsByTagNameNS(W_NS, 'tab').length > 0;
      if (hasSeqPrefix && hasTabRun && Number(targetIndent) > 0) {
        const doc = c0.node.ownerDocument || session.engine.documentXml;
        const tabsNode = doc.createElementNS(W_NS, 'w:tabs');
        const tabNode = doc.createElementNS(W_NS, 'w:tab');
        setWAttr(tabNode, 'val', 'left');
        setWAttr(tabNode, 'pos', targetIndent);
        tabsNode.appendChild(tabNode);
        pPr.appendChild(tabsNode);
      }
    }
  }

  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum, maxDigits: maxSeqChars, targetIndentDxa: targetIndent };
}

/**
 * 多列值格顶格左对齐强制规范 (Enforce Flush Left Values)
 */
export function enforceFlushLeftValues(session, secNum) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) return { success: false, reason: `Section ${secNum} not found` };

  for (let rIdx = 1; rIdx < (record.rows || []).length; rIdx++) {
    const row = record.rows[rIdx];
    const rCells = row.cells || [];
    if (rCells.length === 1 && (rCells[0]?.node?.getElementsByTagNameNS(W_NS, 'p')?.length || 0) > 1) continue;
    const startCol = (rCells.length === 1) ? 0 : 1;
    for (let cIdx = startCol; cIdx < rCells.length; cIdx++) {
      const cell = row.cells[cIdx];
      if (!cell?.node) continue;

      const doc = cell.node.ownerDocument || session.engine.documentXml;
      const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
      for (const p of ps) {
        let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
        if (!pPr) {
          pPr = doc.createElementNS(W_NS, 'w:pPr');
          p.insertBefore(pPr, p.firstChild);
        }
        Array.from(pPr.getElementsByTagNameNS(W_NS, 'numPr')).forEach(n => pPr.removeChild(n));
        let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
        if (!ind) {
          ind = doc.createElementNS(W_NS, 'w:ind');
          pPr.appendChild(ind);
        }
        setWAttr(ind, 'left', '0');
        setWAttr(ind, 'firstLine', '0');
        setWAttr(ind, 'hanging', '0');
        setWAttr(ind, 'leftChars', '0');
        setWAttr(ind, 'firstLineChars', '0');
        setWAttr(ind, 'hangingChars', '0');
        const tabsNodes = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
        tabsNodes.forEach(n => pPr.removeChild(n));

        // 核心排版硬指标：清除 both/center 等异常对齐，强制设置为 left 靠左对齐 (INV-VALUE-INDENT-DICHOTOMY)
        let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')?.[0];
        if (!jc) {
          jc = doc.createElementNS(W_NS, 'w:jc');
          pPr.appendChild(jc);
        }
        jc.setAttributeNS(W_NS, 'w:val', 'left');

        const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
        for (const r of runs) {
          const tabs = Array.from(r.getElementsByTagNameNS(W_NS, 'tab'));
          tabs.forEach(t => r.removeChild(t));
        }
      }
    }
  }

  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum };
}

/**
 * 拓扑不变量自检器 (Validate Topological Invariants)
 * 严格审查: 零 <w:numPr> 污染、零显式 <w:tabs> 标签污染、值格零非法悬挂缩进
 */
export function validateTopologicalInvariants(session, secNum = null) {
  const records = secNum !== null
    ? (session.engine.records || []).filter(r => r.sectionNumber === secNum)
    : (session.engine.records || []);

  const violations = [];

  for (const record of records) {
    const sNum = record.sectionNumber;
    const tblNode = record.tableNode || record.node || record.rows?.[0]?.node?.parentNode;
    if (!tblNode) continue;

    // 1. 零 <w:numPr> 污染
    const numPrs = tblNode.getElementsByTagNameNS(W_NS, 'numPr');
    if (numPrs.length > 0) {
      violations.push({
        sectionNumber: sNum,
        code: 'NUMPR_POLLUTION',
        message: `Section ${sNum} contains ${numPrs.length} prohibited <w:numPr> nodes`
      });
    }

    // 2. 零非对齐 <w:tabs> 漂移 (允许且仅允许与段落 w:ind left/hanging 精确对齐的单一悬挂制表位)
    for (let rIdx = 0; rIdx < (record.rows || []).length; rIdx++) {
      const row = record.rows[rIdx];
      const cells = row.cells || [];
      for (let cIdx = 0; cIdx < cells.length; cIdx++) {
        const cell = cells[cIdx];
        const ps = Array.from(cell.node?.getElementsByTagNameNS(W_NS, 'p') || []);
        for (const p of ps) {
          const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
          const tabsNodes = Array.from(pPr?.getElementsByTagNameNS(W_NS, 'tabs') || []);
          if (tabsNodes.length === 0) continue;
          const ind = pPr?.getElementsByTagNameNS(W_NS, 'ind')?.[0];
          const indLeft = Number(ind?.getAttributeNS(W_NS, 'left') || ind?.getAttribute('w:left') || 0);
          const indHanging = Number(ind?.getAttributeNS(W_NS, 'hanging') || ind?.getAttribute('w:hanging') || 0);
          const hasTabRun = p.getElementsByTagNameNS(W_NS, 'tab').length > 0;
          const tabChildren = tabsNodes.flatMap((tn) => Array.from(tn.getElementsByTagNameNS(W_NS, 'tab')));
          const isValidSingleAlignedTab = (
            (cIdx === 0 || cells.length === 1)
            && hasTabRun
            && indLeft > 0
            && indHanging > 0
            && tabsNodes.length === 1
            && tabChildren.length === 1
            && (tabChildren[0].getAttributeNS(W_NS, 'val') || tabChildren[0].getAttribute('w:val') || 'left') === 'left'
            && Math.abs(Number(tabChildren[0].getAttributeNS(W_NS, 'pos') || tabChildren[0].getAttribute('w:pos') || -1) - indLeft) <= 5
          );
          if (!isValidSingleAlignedTab) {
            violations.push({
              sectionNumber: sNum,
              rowIndex: rIdx,
              cellIndex: cIdx,
              code: 'EXPLICIT_TABS_TAG_DETECTED',
              message: `Section ${sNum} Row ${rIdx} Cell ${cIdx} contains unaligned or prohibited <w:tabs> nodes`
            });
          }
        }
      }
    }

    // 3. 值单元格零非法悬挂缩进
    for (let rIdx = 1; rIdx < (record.rows || []).length; rIdx++) {
      const row = record.rows[rIdx];
      if (row.cells.length <= 1) continue;

      for (let cIdx = 1; cIdx < row.cells.length; cIdx++) {
        const cell = row.cells[cIdx];
        const ps = Array.from(cell.node?.getElementsByTagNameNS(W_NS, 'p') || []);
        for (const p of ps) {
          const ind = p.getElementsByTagNameNS(W_NS, 'ind')?.[0];
          const hanging = ind?.getAttributeNS(W_NS, 'hanging') || ind?.getAttribute('w:hanging');
          if (hanging && Number(hanging) > 0) {
            violations.push({
              sectionNumber: sNum,
              rowIndex: rIdx,
              cellIndex: cIdx,
              code: 'VALUE_CELL_HANGING_INDENT',
              message: `Section ${sNum} Row ${rIdx} Cell ${cIdx} has illegal hanging indent: ${hanging}`
            });
          }
        }
      }
    }
  }

  return {
    valid: violations.length === 0,
    violationCount: violations.length,
    violations
  };
}

/**
 * 事务快照通道 (Checkpoint - 便捷别名)
 */
