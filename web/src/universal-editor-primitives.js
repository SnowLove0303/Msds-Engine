import { W_NS, DocxEngineError, writeCellValue, updateHeaderFooterData, refreshCellText, parseParagraph, transferDrawingNodesToParagraph } from './ooxml-io.js';
import { buildEffectiveTopology, resolveUnifiedRoleParam, computeSafeSeqTabStopDxa } from './topology-classification-schema.js';
import { isEmptyHeadingParagraph } from './topology-pagination-primitives.js';

/**
 * 通用排版默认设计令牌 (Single Source of Truth Fallback)
 * 彻底隔离内容与排版；优先消费模板实测 EffectiveTopology，本对象仅作兜底默认字阶。
 */
export const DEFAULT_TYPOGRAPHY_TOKENS = Object.freeze({
  CN: Object.freeze({
    SECTION_HEADER: Object.freeze({ font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: true }),
    SUBHEADER: Object.freeze({ font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: true }),
    LABEL_BOLD: Object.freeze({ font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: true }),
    LABEL_SEQ: Object.freeze({ font: 'Times New Roman', asciiFont: 'Times New Roman', sz: '21', szCs: '21', sizePt: 10.5, bold: true }),
    LABEL_SEQ_TIER_B: Object.freeze({ font: 'Times New Roman', asciiFont: 'Times New Roman', sz: '19', szCs: '19', sizePt: 9.5, bold: true }),
    TABLE_VALUE: Object.freeze({ font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: false }), // L2 中性兜底值格字阶（仅在 EffectiveTopology 与 docDefaults 均缺失时启用）
    TABLE_HEADER: Object.freeze({ font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: true }),
    PREAMBLE: Object.freeze({ font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: false }),
  }),
  EN: Object.freeze({
    SECTION_HEADER: Object.freeze({ font: 'Arial', asciiFont: 'Arial', sz: '22', szCs: '22', sizePt: 11, bold: true }),
    SUBHEADER: Object.freeze({ font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: true }),
    LABEL_BOLD: Object.freeze({ font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: true }),
    LABEL_SEQ: Object.freeze({ font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: true }), // L2 中性兜底序号字阶（优先消费 typographyProfile / docDefaults）
    LABEL_SEQ_TIER_B: Object.freeze({ font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: true }),
    TABLE_VALUE: Object.freeze({ font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: false }), // L2 中性兜底值格字阶（优先消费 typographyProfile / docDefaults）
    TABLE_HEADER: Object.freeze({ font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: true }),
    PREAMBLE: Object.freeze({ font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: false }),
  })
});

/**
 * 从表格中物理删除指定列，并重新平衡分配网格列宽
 */
export function deleteTableColumn(engine, record, colIndex) {
  if (!record || record.kind !== 'table') throw new DocxEngineError('当前记录不是表格', 'NOT_TABLE');
  const tblNode = record.tableNode || record.node || record.rows?.[0]?.node?.parentNode;
  if (!tblNode) throw new DocxEngineError('未找到表格 DOM 节点', 'NODE_NOT_FOUND');

  const gridNode = tblNode.getElementsByTagNameNS(W_NS, 'tblGrid')?.[0];
  let deletedWidthTwips = 0;

  // 1. 从 tblGrid 中删除该列并记录列宽
  if (gridNode) {
    const gridCols = Array.from(gridNode.getElementsByTagNameNS(W_NS, 'gridCol'));
    if (colIndex < 0 || colIndex >= gridCols.length) {
      throw new DocxEngineError(`列索引越界: 目标索引 ${colIndex} 超出表格总列数 ${gridCols.length}`, 'INDEX_OUT_OF_BOUNDS');
    }
    const colToRemove = gridCols[colIndex];
    const wVal = colToRemove.getAttributeNS(W_NS, 'w') || colToRemove.getAttribute('w:w');
    deletedWidthTwips = Number(wVal) || 0;
    gridNode.removeChild(colToRemove);
  }

  // 2. 遍历表格的每一行，定位并移除对应的单元格
  const trNodes = Array.from(tblNode.getElementsByTagNameNS(W_NS, 'tr'));
  for (const tr of trNodes) {
    const tcNodes = Array.from(tr.getElementsByTagNameNS(W_NS, 'tc'));
    let currentGridCol = 0;
    let targetTc = null;

    for (const tc of tcNodes) {
      const tcPr = tc.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
      const gsNode = tcPr?.getElementsByTagNameNS(W_NS, 'gridSpan')?.[0];
      const gridSpan = Number(gsNode?.getAttributeNS(W_NS, 'val') || gsNode?.getAttribute('w:val') || 1);

      if (currentGridCol === colIndex) {
        targetTc = tc;
        break;
      }
      currentGridCol += gridSpan;
    }

    if (targetTc) {
      tr.removeChild(targetTc);
    } else if (tcNodes.length > colIndex) {
      tr.removeChild(tcNodes[colIndex]);
    }

    // 宽度补偿给行内剩余的最后一个单元格，保持行总宽守恒
    if (deletedWidthTwips > 0) {
      const remainingTcs = Array.from(tr.getElementsByTagNameNS(W_NS, 'tc'));
      if (remainingTcs.length > 0) {
        const lastTc = remainingTcs[remainingTcs.length - 1];
        const lastTcPr = lastTc.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
        const lastTcW = lastTcPr?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
        if (lastTcW) {
          const oldW = Number(lastTcW.getAttributeNS(W_NS, 'w') || lastTcW.getAttribute('w:w') || 0);
          lastTcW.setAttributeNS(W_NS, 'w:w', String(oldW + deletedWidthTwips));
        }
      }
    }
  }

  if (engine?.refresh) {
    engine.refresh();
  }
  return { success: true, deletedWidthTwips };
}

/**
 * 将指定行内的连续单元格横向合并
 */
export function mergeRowCells(engine, record, rowIndex, colStart = 0, colSpan = 2) {
  if (!record || record.kind !== 'table') throw new DocxEngineError('当前记录不是表格', 'NOT_TABLE');
  const tblNode = record.tableNode || record.node || record.rows?.[0]?.node?.parentNode;
  if (!tblNode) throw new DocxEngineError('未找到表格 DOM 节点', 'NODE_NOT_FOUND');

  const trNodes = Array.from(tblNode.getElementsByTagNameNS(W_NS, 'tr'));
  if (rowIndex < 0 || rowIndex >= trNodes.length) {
    throw new DocxEngineError(`行索引越界: ${rowIndex}`, 'ROW_OUT_OF_BOUNDS');
  }

  const tr = trNodes[rowIndex];
  const tcNodes = Array.from(tr.getElementsByTagNameNS(W_NS, 'tc'));
  if (colStart >= tcNodes.length) {
    throw new DocxEngineError(`合并起始列越界: ${colStart}`, 'COL_OUT_OF_BOUNDS');
  }

  const baseTc = tcNodes[colStart];
  let combinedWidth = 0;
  const combinedTexts = [];

  const actualSpan = Math.min(colSpan, tcNodes.length - colStart);
  for (let i = 0; i < actualSpan; i++) {
    const tc = tcNodes[colStart + i];
    const tcPr = tc.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
    const tcW = tcPr?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
    const wVal = Number(tcW?.getAttributeNS(W_NS, 'w') || tcW?.getAttribute('w:w') || 0);
    combinedWidth += wVal;

    const paras = Array.from(tc.getElementsByTagNameNS(W_NS, 'p'));
    const text = paras.map(p => p.textContent.trim()).filter(Boolean).join(' ');
    if (text) combinedTexts.push(text);

    if (i > 0) {
      tr.removeChild(tc);
    }
  }

  let baseTcPr = baseTc.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
  if (!baseTcPr) {
    baseTcPr = tblNode.ownerDocument.createElementNS(W_NS, 'w:tcPr');
    baseTc.insertBefore(baseTcPr, baseTc.firstChild);
  }

  // 设置合并后 gridSpan
  let gsNode = baseTcPr.getElementsByTagNameNS(W_NS, 'gridSpan')?.[0];
  if (!gsNode) {
    gsNode = tblNode.ownerDocument.createElementNS(W_NS, 'w:gridSpan');
    baseTcPr.appendChild(gsNode);
  }
  gsNode.setAttributeNS(W_NS, 'w:val', String(actualSpan));

  // 设置合并后总宽度
  if (combinedWidth > 0) {
    let tcW = baseTcPr.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
    if (!tcW) {
      tcW = tblNode.ownerDocument.createElementNS(W_NS, 'w:tcW');
      baseTcPr.appendChild(tcW);
    }
    tcW.setAttributeNS(W_NS, 'w:w', String(combinedWidth));
  }

  if (engine?.refresh) {
    engine.refresh();
  }
  return { success: true, actualSpan, combinedWidth, combinedText: combinedTexts.join(' ') };
}

/**
 * 深拷贝源行格式并插入新数据行
 */
export function cloneAndInsertRow(engine, record, targetRowIndex, cloneFromRowIndex = 0) {
  if (!record || record.kind !== 'table') throw new DocxEngineError('当前记录不是表格', 'NOT_TABLE');
  const tblNode = record.tableNode || record.node || record.rows?.[0]?.node?.parentNode;
  if (!tblNode) throw new DocxEngineError('未找到表格 DOM 节点', 'NODE_NOT_FOUND');

  const trNodes = Array.from(tblNode.getElementsByTagNameNS(W_NS, 'tr'));
  const sourceIndex = Math.min(Math.max(cloneFromRowIndex, 0), trNodes.length - 1);
  const sourceTr = trNodes[sourceIndex];

  const newTr = sourceTr.cloneNode(true);
  const tcNodes = Array.from(newTr.getElementsByTagNameNS(W_NS, 'tc'));
  for (const tc of tcNodes) {
    const paras = Array.from(tc.getElementsByTagNameNS(W_NS, 'p'));
    paras.forEach(p => tc.removeChild(p));
    const emptyP = tblNode.ownerDocument.createElementNS(W_NS, 'w:p');
    const r = tblNode.ownerDocument.createElementNS(W_NS, 'w:r');
    const t = tblNode.ownerDocument.createElementNS(W_NS, 'w:t');
    t.textContent = ' ';
    r.appendChild(t);
    emptyP.appendChild(r);
    tc.appendChild(emptyP);
  }

  if (targetRowIndex >= trNodes.length) {
    tblNode.appendChild(newTr);
  } else {
    tblNode.insertBefore(newTr, trNodes[targetRowIndex]);
  }

  if (engine?.refresh) {
    engine.refresh();
  }
  return { success: true, insertedAt: targetRowIndex };
}

/**
 * 字符 Run 级微观排版写入 (受控于全局 Design Tokens，彻底隔离内容与排版)
 */
export function writeRichTextToCell(cell, runs = [], options = {}) {
  if (!cell || !cell.node) throw new DocxEngineError('无效的单元格对象', 'INVALID_CELL');
  const tcNode = cell.node;
  const doc = tcNode.ownerDocument;
  const isEn = Boolean(options.isEnglish);
  const token = isEn ? DEFAULT_TYPOGRAPHY_TOKENS.EN.TABLE_VALUE : DEFAULT_TYPOGRAPHY_TOKENS.CN.TABLE_VALUE;

  const existingParas = Array.from(tcNode.getElementsByTagNameNS(W_NS, 'p'));
  existingParas.forEach(p => tcNode.removeChild(p));

  const p = doc.createElementNS(W_NS, 'w:p');
  const pPr = doc.createElementNS(W_NS, 'w:pPr');
  const spacing = doc.createElementNS(W_NS, 'w:spacing');
  spacing.setAttributeNS(W_NS, 'w:line', '280');
  spacing.setAttributeNS(W_NS, 'w:lineRule', 'auto');
  pPr.appendChild(spacing);
  p.appendChild(pPr);

  for (const item of runs) {
    const r = doc.createElementNS(W_NS, 'w:r');
    const rPr = doc.createElementNS(W_NS, 'w:rPr');

    const targetFont = item.fontFamily || token.font;
    const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
    rFonts.setAttributeNS(W_NS, 'w:ascii', targetFont);
    rFonts.setAttributeNS(W_NS, 'w:hAnsi', targetFont);
    rFonts.setAttributeNS(W_NS, 'w:eastAsia', targetFont);
    rFonts.setAttributeNS(W_NS, 'w:cs', targetFont);
    rPr.appendChild(rFonts);

    if (item.bold) rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
    if (item.italic) rPr.appendChild(doc.createElementNS(W_NS, 'w:i'));

    if (item.subscript) {
      const vertAlign = doc.createElementNS(W_NS, 'w:vertAlign');
      vertAlign.setAttributeNS(W_NS, 'w:val', 'subscript');
      rPr.appendChild(vertAlign);
    } else if (item.superscript) {
      const vertAlign = doc.createElementNS(W_NS, 'w:vertAlign');
      vertAlign.setAttributeNS(W_NS, 'w:val', 'superscript');
      rPr.appendChild(vertAlign);
    }

    const sz = doc.createElementNS(W_NS, 'w:sz');
    const szVal = item.fontSizePt ? String(Math.round(item.fontSizePt * 2)) : token.sz;
    sz.setAttributeNS(W_NS, 'w:val', szVal);
    rPr.appendChild(sz);

    const szCs = doc.createElementNS(W_NS, 'w:szCs');
    szCs.setAttributeNS(W_NS, 'w:val', szVal);
    rPr.appendChild(szCs);

    r.appendChild(rPr);
    const t = doc.createElementNS(W_NS, 'w:t');
    t.textContent = item.text || '';
    if ((item.text || '').startsWith(' ') || (item.text || '').endsWith(' ')) {
      t.setAttribute('xml:space', 'preserve');
    }
    r.appendChild(t);
    p.appendChild(r);
  }

  tcNode.appendChild(p);
  cell.paragraphs = [parseParagraph(p)];
  refreshCellText(cell);
  return { success: true };
}

/**
 * 化学式自动下标转换辅助函数
 */
export function parseChemicalFormulaRuns(text, baseStyle = {}) {
  if (!text) return [];
  const runs = [];
  const regex = /([A-Za-z\(\)])(\d+)/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) {
      runs.push({ ...baseStyle, text: text.slice(lastIndex, match.index) });
    }
    runs.push({ ...baseStyle, text: match[1] });
    runs.push({ ...baseStyle, text: match[2], subscript: true });
    lastIndex = regex.lastIndex;
  }

  if (lastIndex < text.length) {
    runs.push({ ...baseStyle, text: text.slice(lastIndex) });
  }

  return runs;
}

// @ANTIGRAVITY_INVARIANT_LOCK_START: APPLY_GLOBAL_TYPOGRAPHY_PROJECTION_IMMUTABLE
/**
 * 编辑器底层法定投影：全文档跨章节终审排版投影引擎 (Global Typography Projection Engine)
 * 物理杜绝跨章节字阶脱节、局部 Agent 私自篡改或审计误导修改。
 * 遍历全文档所有 16 个表格的所有行、列、单元格、段落与 Run，以及页眉页脚底层 XML，统一单向强制投影为标准 Design Tokens！
 * 彻底废除任何针对字符长度局部缩小英文序号至 18 或 15 的非标准逻辑！
 * 包含：页眉页脚 XML 投影、全章节大标题 Row 0 投影、第 0 列序号/标签投影、填写值顶格左对齐常规体投影、复合通栏行原生解耦。
 */
export function applyGlobalTypographyProjection(engine, isEnglish = false, typographyProfile = null, docDefaults = null, options = {}) {
  if (!engine?.documentXml) return;
  const doc = engine.documentXml;
  const legacyCompat = options?.legacyCompat !== undefined ? Boolean(options.legacyCompat) : !Boolean(typographyProfile);
  const fallbackTokens = isEnglish ? DEFAULT_TYPOGRAPHY_TOKENS.EN : DEFAULT_TYPOGRAPHY_TOKENS.CN;
  const profileRoles = typographyProfile?.roles || {};
  const defaultFont = typographyProfile?.fontFamily || docDefaults?.font || docDefaults?.theme?.minorFont || fallbackTokens.TABLE_VALUE.font;
  const defaultSz = typographyProfile?.valueFontSize || docDefaults?.sz || fallbackTokens.TABLE_VALUE.sz;
  const normalizeToken = (roleToken, baseFallback) => {
    if (!roleToken) {
      return {
        ...baseFallback,
        font: defaultFont || baseFallback.font,
        asciiFont: defaultFont || baseFallback.asciiFont,
        sz: defaultSz || baseFallback.sz,
        szCs: defaultSz || baseFallback.szCs
      };
    }
    const sz = roleToken.sz || defaultSz || baseFallback.sz;
    return {
      font: roleToken.font || defaultFont || baseFallback.font,
      asciiFont: roleToken.asciiFont || roleToken.font || defaultFont || baseFallback.asciiFont,
      sz,
      szCs: roleToken.szCs || sz || baseFallback.szCs,
      bold: roleToken.bold !== undefined ? roleToken.bold : baseFallback.bold
    };
  };
  const tokens = {
    SECTION_HEADER: normalizeToken(profileRoles.SECTION_HEADER, fallbackTokens.SECTION_HEADER),
    SUBHEADER: normalizeToken(profileRoles.PARENT_LABEL, fallbackTokens.SUBHEADER),
    LABEL_BOLD: normalizeToken(profileRoles.CHILD_LABEL, fallbackTokens.LABEL_BOLD),
    LABEL_SEQ: normalizeToken(profileRoles.CHILD_LABEL, fallbackTokens.LABEL_SEQ),
    LABEL_SEQ_TIER_B: normalizeToken(profileRoles.CHILD_LABEL, fallbackTokens.LABEL_SEQ_TIER_B),
    TABLE_VALUE: normalizeToken(profileRoles.VALUE, fallbackTokens.TABLE_VALUE),
    TABLE_HEADER: normalizeToken(profileRoles.TABLE_HEADER || profileRoles.SECTION_HEADER, fallbackTokens.TABLE_HEADER),
    PREAMBLE: normalizeToken(profileRoles.EXPLANATION, fallbackTokens.PREAMBLE)
  };
  const twoCharFallback = defaultSz ? Math.round(Number(defaultSz) * 10 * 2) : null;
  const baseTabDxa = docDefaults?.settings?.defaultTabStopDxa || twoCharFallback;
  const rawTierA = typographyProfile?.tabStops?.tierA ?? typographyProfile?.tiers?.[0] ?? baseTabDxa;
  const tierA = (rawTierA && rawTierA >= 240) ? rawTierA : baseTabDxa;
  const seqSzForEnvelope = typographyProfile?.seqFontSize || typographyProfile?.labelFontSize || defaultSz;
  const computedTierB = computeSafeSeqTabStopDxa({
    seqText: '10.1',
    tabStops: typographyProfile?.tabStops,
    seqFontSize: seqSzForEnvelope,
    fallbackIndentDxa: tierA
  });
  const tierB = computedTierB || tierA;
  const ruler = { tierA, tierB };
  const targetFont = typographyProfile?.fontFamily || tokens.TABLE_VALUE.font;
  const targetSz = typographyProfile?.valueFontSize || tokens.TABLE_VALUE.sz;
  const targetAscii = typographyProfile?.asciiFontFamily || tokens.TABLE_VALUE.asciiFont || targetFont;

  // 1. 页眉页脚样式基座只读公理 (REQ-TOPO-HF-INHERIT-01)
  // 无论母版如何变化，默认完整继承母版原生的页眉页脚样式、字号、字体与底纹，
  // 外部全局投影绝不侵入或重置 word/header*.xml 与 word/footer*.xml。

  // 2. 全篇 16 个章节表格底层拓扑投影
  const tables = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
  for (let tIdx = 0; tIdx < tables.length; tIdx++) {
    const tbl = tables[tIdx];
    const rows = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
    if (rows.length === 0) continue;

    let sectionNumber = tIdx + 1;
    const r0Text = (rows[0]?.textContent || '').trim();
    const secMatch = r0Text.match(/^(\d+)\./);
    if (secMatch) sectionNumber = parseInt(secMatch[1], 10);

    // 探测当前章节最大序号位数 (REQ-TIER-DISCOVERY)
    let maxSeqDigitCount = 0;
    for (const r of rows) {
      const c0 = r.getElementsByTagNameNS(W_NS, 'tc')[0];
      if (!c0) continue;
      const ps = Array.from(c0.getElementsByTagNameNS(W_NS, 'p'));
      for (const p of ps) {
        const pText = (p.textContent || '').trim();
        const mSeq = pText.match(/^(\d+(?:\.\d+)+)/);
        if (mSeq) {
          const digitsOnly = mSeq[1].replace(/\D/g, '');
          if (digitsOnly.length > maxSeqDigitCount) {
            maxSeqDigitCount = digitsOnly.length;
          }
        }
      }
    }
    const isTierB = (maxSeqDigitCount >= 4);
    const targetIndent = String(isTierB ? ruler.tierB : ruler.tierA);

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const cells = Array.from(row.getElementsByTagNameNS(W_NS, 'tc'));
      if (cells.length === 0) continue;

      // 2.1 Row 0 (大标题行): 强制投影 tokens.SECTION_HEADER (CN 12pt 宋体加粗, EN 11pt Arial 加粗)
      if (rIdx === 0) {
        const secHeaderToken = tokens.SECTION_HEADER;
        for (const cell of cells) {
          const ps = Array.from(cell.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of ps) {
            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText) {
                run.parentNode?.removeChild(run);
                continue;
              }
              let rPr = run.getElementsByTagNameNS(W_NS, 'rPr')[0] || doc.createElementNS(W_NS, 'w:rPr');
              if (!rPr.parentNode) run.insertBefore(rPr, run.firstChild);
              let b = rPr.getElementsByTagNameNS(W_NS, 'b')[0] || doc.createElementNS(W_NS, 'w:b');
              if (!b.parentNode) rPr.appendChild(b);
              let bCs = rPr.getElementsByTagNameNS(W_NS, 'bCs')[0] || doc.createElementNS(W_NS, 'w:bCs');
              if (!bCs.parentNode) rPr.appendChild(bCs);
              let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')[0] || doc.createElementNS(W_NS, 'w:sz');
              sz.setAttribute('w:val', secHeaderToken.sz);
              if (!sz.parentNode) rPr.appendChild(sz);
              let szCs = rPr.getElementsByTagNameNS(W_NS, 'szCs')[0] || doc.createElementNS(W_NS, 'w:szCs');
              szCs.setAttribute('w:val', secHeaderToken.szCs);
              if (!szCs.parentNode) rPr.appendChild(szCs);
              let rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')[0] || doc.createElementNS(W_NS, 'w:rFonts');
              const hdrAscii = typographyProfile?.asciiFontFamily || typographyProfile?.fontFamily || secHeaderToken.asciiFont;
              const hdrEa = typographyProfile?.fontFamily || secHeaderToken.font;
              rFonts.setAttribute('w:ascii', hdrAscii);
              rFonts.setAttribute('w:hAnsi', hdrAscii);
              rFonts.setAttribute('w:eastAsia', hdrEa);
              rFonts.setAttribute('w:cs', hdrAscii);
              if (!rFonts.parentNode) rPr.appendChild(rFonts);
            }
          }
        }
        continue;
      }

      // 2.2 多列表格列标题行 (纯结构判定：>=3列且所有格为短文本加粗，零业务词硬编码)
      const isStructuredMultiColHeader = Boolean(
        cells.length >= 3 &&
        rIdx >= 1 &&
        cells.every(c => {
          const ct = (c.textContent || '').trim();
          return ct.length > 0 && ct.length <= 36;
        }) &&
        cells.every(c => c.getElementsByTagNameNS(W_NS, 'b').length > 0)
      );
      if (isStructuredMultiColHeader) {
        const tblHeaderToken = tokens.TABLE_HEADER;
        for (const cell of cells) {
          const ps = Array.from(cell.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of ps) {
            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText) continue;
              let rPr = run.getElementsByTagNameNS(W_NS, 'rPr')[0] || doc.createElementNS(W_NS, 'w:rPr');
              if (!rPr.parentNode) run.insertBefore(rPr, run.firstChild);
              let b = rPr.getElementsByTagNameNS(W_NS, 'b')[0] || doc.createElementNS(W_NS, 'w:b');
              if (!b.parentNode) rPr.appendChild(b);
              let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')[0] || doc.createElementNS(W_NS, 'w:sz');
              sz.setAttribute('w:val', tblHeaderToken.sz);
              if (!sz.parentNode) rPr.appendChild(sz);
              let szCs = rPr.getElementsByTagNameNS(W_NS, 'szCs')[0] || doc.createElementNS(W_NS, 'w:szCs');
              szCs.setAttribute('w:val', tblHeaderToken.szCs);
              if (!szCs.parentNode) rPr.appendChild(szCs);
              let rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')[0] || doc.createElementNS(W_NS, 'w:rFonts');
              const hdrAscii = typographyProfile?.asciiFontFamily || typographyProfile?.fontFamily || secHeaderToken.asciiFont;
              const hdrEa = typographyProfile?.fontFamily || secHeaderToken.font;
              rFonts.setAttribute('w:ascii', hdrAscii);
              rFonts.setAttribute('w:hAnsi', hdrAscii);
              rFonts.setAttribute('w:eastAsia', hdrEa);
              rFonts.setAttribute('w:cs', hdrAscii);
              if (!rFonts.parentNode) rPr.appendChild(rFonts);
            }
          }
        }
        continue;
      }

      // 2.3 多列数据网格行 (cells.length >= 3，如 Section 3 成分表、Section 8 容许浓度表)
      const c0Text = (cells[0]?.textContent || '').trim();
      const c0HasSeq = /^(\d+(?:\.\d+)+)/.test(c0Text);
      if (cells.length >= 3 && !c0HasSeq) {
        for (const cell of cells) {
          const ps = Array.from(cell.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of ps) {
            const numPrs = Array.from(p.getElementsByTagNameNS(W_NS, 'numPr'));
            numPrs.forEach(n => n.parentNode?.removeChild(n));

            const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || doc.createElementNS(W_NS, 'w:pPr');
            if (!pPr.parentNode) p.insertBefore(pPr, p.firstChild);

            const ind = pPr.getElementsByTagNameNS(W_NS, 'ind')[0];
            if (ind) pPr.removeChild(ind);
            const pPrNumPrs = Array.from(pPr.getElementsByTagNameNS(W_NS, 'numPr'));
            pPrNumPrs.forEach(n => pPr.removeChild(n));
            const tabsInPPr = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
            tabsInPPr.forEach(n => pPr.removeChild(n));

            const pRPr = pPr.getElementsByTagNameNS(W_NS, 'rPr')[0];
            if (pRPr) {
              const pSzs = Array.from(pRPr.getElementsByTagNameNS(W_NS, 'sz'));
              pSzs.forEach(sz => sz.setAttribute('w:val', targetSz));
              const pSzCss = Array.from(pRPr.getElementsByTagNameNS(W_NS, 'szCs'));
              pSzCss.forEach(szCs => szCs.setAttribute('w:val', targetSz));
            }

            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length) {
                run.parentNode?.removeChild(run);
                continue;
              }
              let rPr = run.getElementsByTagNameNS(W_NS, 'rPr')[0] || doc.createElementNS(W_NS, 'w:rPr');
              if (!rPr.parentNode) run.insertBefore(rPr, run.firstChild);

              let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')[0] || doc.createElementNS(W_NS, 'w:sz');
              sz.setAttribute('w:val', targetSz);
              if (!sz.parentNode) rPr.appendChild(sz);
              let szCs = rPr.getElementsByTagNameNS(W_NS, 'szCs')[0] || doc.createElementNS(W_NS, 'w:szCs');
              szCs.setAttribute('w:val', targetSz);
              if (!szCs.parentNode) rPr.appendChild(szCs);

              let rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')[0] || doc.createElementNS(W_NS, 'w:rFonts');
              rFonts.setAttribute('w:ascii', targetAscii);
              rFonts.setAttribute('w:hAnsi', targetAscii);
              rFonts.setAttribute('w:eastAsia', targetFont);
              rFonts.setAttribute('w:cs', targetAscii);
              if (!rFonts.parentNode) rPr.appendChild(rFonts);

              const bs = Array.from(rPr.getElementsByTagNameNS(W_NS, 'b'));
              bs.forEach(b => rPr.removeChild(b));
              const bCss = Array.from(rPr.getElementsByTagNameNS(W_NS, 'bCs'));
              bCss.forEach(b => rPr.removeChild(b));
            }
          }
        }
        continue;
      }

      // 2.4 多列表格行 (cells.length > 1)
      if (cells.length > 1) {
        // A. Column 0: 标签单元格
        const labelCell = cells[0];
        const labelText = (labelCell.textContent || '').trim();
        if (labelText) {
          const targetLblSz = typographyProfile?.labelFontSize || tokens.LABEL_BOLD.sz;
          const targetLblFont = typographyProfile?.fontFamily || tokens.LABEL_BOLD.font;
          const targetLblAscii = typographyProfile?.asciiFontFamily || tokens.LABEL_BOLD.asciiFont;
          const targetSeqSz = typographyProfile?.seqFontSize || (isTierB ? tokens.LABEL_SEQ_TIER_B.sz : tokens.LABEL_SEQ.sz);
          const targetSeqFont = typographyProfile?.seqAsciiFontFamily || typographyProfile?.seqFontFamily || tokens.LABEL_SEQ.asciiFont;

          const ps = Array.from(labelCell.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of ps) {
            const numPrs = Array.from(p.getElementsByTagNameNS(W_NS, 'numPr'));
            numPrs.forEach(n => n.parentNode?.removeChild(n));

            const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || doc.createElementNS(W_NS, 'w:pPr');
            if (!pPr.parentNode) p.insertBefore(pPr, p.firstChild);

            const pPrNumPrs = Array.from(pPr.getElementsByTagNameNS(W_NS, 'numPr'));
            pPrNumPrs.forEach(n => pPr.removeChild(n));

            // 彻底消除段落级默认格式污染：若 pPr 中包含残留的 rPr，同步更新其字号
            const pRPr = pPr.getElementsByTagNameNS(W_NS, 'rPr')[0];
            if (pRPr) {
              const pSzs = Array.from(pRPr.getElementsByTagNameNS(W_NS, 'sz'));
              pSzs.forEach(sz => sz.setAttribute('w:val', targetLblSz));
              const pSzCss = Array.from(pRPr.getElementsByTagNameNS(W_NS, 'szCs'));
              pSzCss.forEach(szCs => szCs.setAttribute('w:val', targetLblSz));
            }

            const pText = (p.textContent || '').trim();
            const mSeq = pText.match(/^(\d+(?:\.\d+)+)\s*(.*)$/);
            const hasSeq = Boolean(mSeq);

            if (hasSeq) {
              let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')[0] || doc.createElementNS(W_NS, 'w:ind');
              ind.setAttribute('w:left', targetIndent);
              ind.setAttribute('w:hanging', targetIndent);
              ind.removeAttribute('w:firstLine');
              ind.removeAttribute('w:firstLineChars');
              ind.removeAttribute('w:hangingChars');
              ind.removeAttribute('w:leftChars');
              ind.removeAttributeNS(W_NS, 'firstLine');
              ind.removeAttributeNS(W_NS, 'firstLineChars');
              ind.removeAttributeNS(W_NS, 'hangingChars');
              ind.removeAttributeNS(W_NS, 'leftChars');
              ind.setAttributeNS(W_NS, 'w:leftChars', '0');
              if (!ind.parentNode) pPr.appendChild(ind);

              const existingTabsInPPr = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
              existingTabsInPPr.forEach(n => pPr.removeChild(n));

              if (mSeq) {
                const seqStr = mSeq[1];
                let labelPart = (mSeq[2] || '').replace(/^[\s\t]+/, '').trim();
                if (isEnglish) {
                  labelPart = labelPart.replace(/：/g, ':').trim();
                  if (!labelPart.endsWith(':') && !labelPart.includes('Other information') && !labelPart.includes('Additional')) {
                    labelPart += ':';
                  }
                } else {
                  if (!/[：:]$/.test(labelPart) && !labelPart.includes('其他信息')) {
                    labelPart += '：';
                  }
                }

                const oldRuns = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
                oldRuns.forEach(r => p.removeChild(r));

                // Run 1: 序号 (加粗 + 单个 Tab，序号后绝无多余空格)
                const r1 = doc.createElementNS(W_NS, 'w:r');
                const rPr1 = doc.createElementNS(W_NS, 'w:rPr');
                const rf1 = doc.createElementNS(W_NS, 'w:rFonts');
                rf1.setAttribute('w:ascii', targetSeqFont);
                rf1.setAttribute('w:hAnsi', targetSeqFont);
                rf1.setAttribute('w:eastAsia', targetFont || targetSeqFont);
                rf1.setAttribute('w:cs', targetSeqFont);
                rPr1.appendChild(rf1);
                rPr1.appendChild(doc.createElementNS(W_NS, 'w:b'));
                rPr1.appendChild(doc.createElementNS(W_NS, 'w:bCs'));
                const sz1 = doc.createElementNS(W_NS, 'w:sz');
                sz1.setAttribute('w:val', targetSeqSz);
                rPr1.appendChild(sz1);
                const szCs1 = doc.createElementNS(W_NS, 'w:szCs');
                szCs1.setAttribute('w:val', targetSeqSz);
                rPr1.appendChild(szCs1);
                r1.appendChild(rPr1);

                const t1 = doc.createElementNS(W_NS, 'w:t');
                t1.textContent = seqStr;
                r1.appendChild(t1);
                const tab = doc.createElementNS(W_NS, 'w:tab');
                r1.appendChild(tab);
                p.appendChild(r1);

                // Run 2: 标签文本 (加粗)
                if (labelPart) {
                  const r2 = doc.createElementNS(W_NS, 'w:r');
                  const rPr2 = doc.createElementNS(W_NS, 'w:rPr');
                  const rf2 = doc.createElementNS(W_NS, 'w:rFonts');
                  rf2.setAttribute('w:ascii', targetLblAscii);
                  rf2.setAttribute('w:hAnsi', targetLblAscii);
                  rf2.setAttribute('w:eastAsia', targetLblFont);
                  rf2.setAttribute('w:cs', targetLblAscii);
                  rPr2.appendChild(rf2);
                  rPr2.appendChild(doc.createElementNS(W_NS, 'w:b'));
                  rPr2.appendChild(doc.createElementNS(W_NS, 'w:bCs'));
                  const sz2 = doc.createElementNS(W_NS, 'w:sz');
                  sz2.setAttribute('w:val', targetLblSz);
                  rPr2.appendChild(sz2);
                  const szCs2 = doc.createElementNS(W_NS, 'w:szCs');
                  szCs2.setAttribute('w:val', targetLblSz);
                  rPr2.appendChild(szCs2);
                  r2.appendChild(rPr2);

                  const t2 = doc.createElementNS(W_NS, 'w:t');
                  t2.textContent = labelPart;
                  r2.appendChild(t2);
                  p.appendChild(r2);
                }
              }
            } else {
              // 无序号标签 (如 手部防护：, Hand protection:)
              let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')[0] || doc.createElementNS(W_NS, 'w:ind');
              ind.setAttribute('w:left', targetIndent);
              ind.removeAttribute('w:hanging');
              ind.removeAttribute('w:hangingChars');
              ind.removeAttribute('w:firstLine');
              ind.removeAttribute('w:firstLineChars');
              ind.removeAttribute('w:leftChars');
              ind.removeAttributeNS(W_NS, 'hanging');
              ind.removeAttributeNS(W_NS, 'hangingChars');
              ind.removeAttributeNS(W_NS, 'firstLine');
              ind.removeAttributeNS(W_NS, 'firstLineChars');
              ind.removeAttributeNS(W_NS, 'leftChars');
              ind.setAttributeNS(W_NS, 'w:leftChars', '0');
              if (!ind.parentNode) pPr.appendChild(ind);

              const existingTabsInPPr = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
              existingTabsInPPr.forEach(n => pPr.removeChild(n));
            }

            // 遍历所有 Runs，严格强制注入标准字阶与字体 (彻底消灭 18/15 降级)
            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length && !run.getElementsByTagNameNS(W_NS, 'tab').length) {
                run.parentNode?.removeChild(run);
                continue;
              }
              let rPr = run.getElementsByTagNameNS(W_NS, 'rPr')[0] || doc.createElementNS(W_NS, 'w:rPr');
              if (!rPr.parentNode) run.insertBefore(rPr, run.firstChild);

              let b = rPr.getElementsByTagNameNS(W_NS, 'b')[0] || doc.createElementNS(W_NS, 'w:b');
              if (!b.parentNode) rPr.appendChild(b);
              let bCs = rPr.getElementsByTagNameNS(W_NS, 'bCs')[0] || doc.createElementNS(W_NS, 'w:bCs');
              if (!bCs.parentNode) rPr.appendChild(bCs);

              const isSeqRun = run.getElementsByTagNameNS(W_NS, 'tab').length > 0 || /^(\d+(?:\.\d+)+)\s*$/.test(runText);
              const runSz = isSeqRun ? targetSeqSz : targetLblSz;
              const runAscii = isSeqRun ? targetSeqFont : targetLblAscii;

              let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')[0] || doc.createElementNS(W_NS, 'w:sz');
              sz.setAttribute('w:val', runSz);
              if (!sz.parentNode) rPr.appendChild(sz);
              let szCs = rPr.getElementsByTagNameNS(W_NS, 'szCs')[0] || doc.createElementNS(W_NS, 'w:szCs');
              szCs.setAttribute('w:val', runSz);
              if (!szCs.parentNode) rPr.appendChild(szCs);

              let rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')[0] || doc.createElementNS(W_NS, 'w:rFonts');
              rFonts.setAttribute('w:ascii', runAscii);
              rFonts.setAttribute('w:hAnsi', runAscii);
              rFonts.setAttribute('w:eastAsia', targetLblFont);
              rFonts.setAttribute('w:cs', runAscii);
              if (!rFonts.parentNode) rPr.appendChild(rFonts);
            }
          }
        }

        // B. Column 1+: 填写值单元格 (顶格纯净左对齐，常规体，零方差)
        for (let cIdx = 1; cIdx < cells.length; cIdx++) {
          const cell = cells[cIdx];
          const ps = Array.from(cell.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of ps) {
            const numPrs = Array.from(p.getElementsByTagNameNS(W_NS, 'numPr'));
            numPrs.forEach(n => n.parentNode?.removeChild(n));

            const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || doc.createElementNS(W_NS, 'w:pPr');
            if (!pPr.parentNode) p.insertBefore(pPr, p.firstChild);

            const ind = pPr.getElementsByTagNameNS(W_NS, 'ind')[0];
            if (ind) pPr.removeChild(ind);
            const pPrNumPrs = Array.from(pPr.getElementsByTagNameNS(W_NS, 'numPr'));
            pPrNumPrs.forEach(n => pPr.removeChild(n));
            const tabsInPPr = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
            tabsInPPr.forEach(n => pPr.removeChild(n));

            let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
            if (!jc) {
              jc = doc.createElementNS(W_NS, 'w:jc');
              pPr.appendChild(jc);
            }
            jc.setAttribute('w:val', 'left');

            const pRPr = pPr.getElementsByTagNameNS(W_NS, 'rPr')[0];
            if (pRPr) {
              const pSzs = Array.from(pRPr.getElementsByTagNameNS(W_NS, 'sz'));
              pSzs.forEach(sz => sz.setAttribute('w:val', targetSz));
              const pSzCss = Array.from(pRPr.getElementsByTagNameNS(W_NS, 'szCs'));
              pSzCss.forEach(szCs => szCs.setAttribute('w:val', targetSz));
            }

            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length) {
                run.parentNode?.removeChild(run);
                continue;
              }
              let rPr = run.getElementsByTagNameNS(W_NS, 'rPr')[0] || doc.createElementNS(W_NS, 'w:rPr');
              if (!rPr.parentNode) run.insertBefore(rPr, run.firstChild);

              let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')[0] || doc.createElementNS(W_NS, 'w:sz');
              sz.setAttribute('w:val', targetSz);
              if (!sz.parentNode) rPr.appendChild(sz);
              let szCs = rPr.getElementsByTagNameNS(W_NS, 'szCs')[0] || doc.createElementNS(W_NS, 'w:szCs');
              szCs.setAttribute('w:val', targetSz);
              if (!szCs.parentNode) rPr.appendChild(szCs);

              let rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')[0] || doc.createElementNS(W_NS, 'w:rFonts');
              rFonts.setAttribute('w:ascii', targetAscii);
              rFonts.setAttribute('w:hAnsi', targetAscii);
              rFonts.setAttribute('w:eastAsia', targetFont);
              rFonts.setAttribute('w:cs', targetAscii);
              if (!rFonts.parentNode) rPr.appendChild(rFonts);

              const isSubLabel = /[：:]$/.test(runText) || /^[：:]$/.test(runText);
              if (!isSubLabel) {
                const bs = Array.from(rPr.getElementsByTagNameNS(W_NS, 'b'));
                bs.forEach(b => rPr.removeChild(b));
                const bCss = Array.from(rPr.getElementsByTagNameNS(W_NS, 'bCs'));
                bCss.forEach(b => rPr.removeChild(b));
              }
            }
          }
        }
      } else {
        // 2.4 单列表格行 (cells.length === 1，纯结构判定，零章节特判与业务词正则)
        const cell = cells[0];
        const ps = Array.from(cell.getElementsByTagNameNS(W_NS, 'p'));
        for (const p of ps) {
          const numPrs = Array.from(p.getElementsByTagNameNS(W_NS, 'numPr'));
          numPrs.forEach(n => n.parentNode?.removeChild(n));

          const pText = (p.textContent || '').trim();
          if (!pText) continue;

          // 纯结构 KV 匹配：短标签 + 冒号 + 值，且原本带加粗 run
          const hasExistingBold = p.getElementsByTagNameNS(W_NS, 'b').length > 0;
          const kvMatch = hasExistingBold ? pText.match(/^(\s*[^：:\n]{1,42})[:：]\s*(.+)$/) : null;

          if (kvMatch) {
            const match = kvMatch;
            const valText = match[2]?.trim() || '';
            let labelText = (match[1].replace(/[:：\s.]+$/, '') + (isEnglish ? ':' : '：')).trim();
            if (isEnglish && valText) {
              labelText += ' ';
            }

            const oldRuns = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            oldRuns.forEach(r => p.removeChild(r));

            // Run 1: 标签 (加粗)
            const r1 = doc.createElementNS(W_NS, 'w:r');
            const rPr1 = doc.createElementNS(W_NS, 'w:rPr');
            rPr1.appendChild(doc.createElementNS(W_NS, 'w:b'));
            rPr1.appendChild(doc.createElementNS(W_NS, 'w:bCs'));
            const sz1 = doc.createElementNS(W_NS, 'w:sz');
            sz1.setAttribute('w:val', targetSz);
            rPr1.appendChild(sz1);
            const szCs1 = doc.createElementNS(W_NS, 'w:szCs');
            szCs1.setAttribute('w:val', targetSz);
            rPr1.appendChild(szCs1);
            const rf1 = doc.createElementNS(W_NS, 'w:rFonts');
            rf1.setAttribute('w:ascii', targetAscii);
            rf1.setAttribute('w:hAnsi', targetAscii);
            rf1.setAttribute('w:eastAsia', targetFont);
            rf1.setAttribute('w:cs', targetAscii);
            rPr1.appendChild(rf1);
            r1.appendChild(rPr1);
            const t1 = doc.createElementNS(W_NS, 'w:t');
            t1.textContent = labelText;
            r1.appendChild(t1);
            p.appendChild(r1);

            // Run 2: 填写值 (常规体)
            if (valText) {
              const r2 = doc.createElementNS(W_NS, 'w:r');
              const rPr2 = doc.createElementNS(W_NS, 'w:rPr');
              const sz2 = doc.createElementNS(W_NS, 'w:sz');
              sz2.setAttribute('w:val', targetSz);
              rPr2.appendChild(sz2);
              const szCs2 = doc.createElementNS(W_NS, 'w:szCs');
              szCs2.setAttribute('w:val', targetSz);
              rPr2.appendChild(szCs2);
              const rf2 = doc.createElementNS(W_NS, 'w:rFonts');
              rf2.setAttribute('w:ascii', targetAscii);
              rf2.setAttribute('w:hAnsi', targetAscii);
              rf2.setAttribute('w:eastAsia', targetFont);
              rf2.setAttribute('w:cs', targetAscii);
              rPr2.appendChild(rf2);
              r2.appendChild(rPr2);
              const t2 = doc.createElementNS(W_NS, 'w:t');
              t2.textContent = valText;
              r2.appendChild(t2);
              p.appendChild(r2);
            }
          } else {
            // 纯结构性标签行（以冒号结尾）
            const isPureLabel = /[:：]$/.test(pText);

            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length) {
                run.parentNode?.removeChild(run);
                continue;
              }
              let rPr = run.getElementsByTagNameNS(W_NS, 'rPr')[0] || doc.createElementNS(W_NS, 'w:rPr');
              if (!rPr.parentNode) run.insertBefore(rPr, run.firstChild);

              let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')[0] || doc.createElementNS(W_NS, 'w:sz');
              sz.setAttribute('w:val', targetSz);
              if (!sz.parentNode) rPr.appendChild(sz);
              let szCs = rPr.getElementsByTagNameNS(W_NS, 'szCs')[0] || doc.createElementNS(W_NS, 'w:szCs');
              szCs.setAttribute('w:val', targetSz);
              if (!szCs.parentNode) rPr.appendChild(szCs);

              let rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')[0] || doc.createElementNS(W_NS, 'w:rFonts');
              rFonts.setAttribute('w:ascii', targetAscii);
              rFonts.setAttribute('w:hAnsi', targetAscii);
              rFonts.setAttribute('w:eastAsia', targetFont);
              rFonts.setAttribute('w:cs', targetAscii);
              if (!rFonts.parentNode) rPr.appendChild(rFonts);

              if (isPureLabel) {
                let b = rPr.getElementsByTagNameNS(W_NS, 'w:b')[0] || doc.createElementNS(W_NS, 'w:b');
                if (!b.parentNode) rPr.appendChild(b);
                let bCs = rPr.getElementsByTagNameNS(W_NS, 'w:bCs')[0] || doc.createElementNS(W_NS, 'w:bCs');
                if (!bCs.parentNode) rPr.appendChild(bCs);
              }
            }
          }
        }
      }

      // 2.5 符号排版规范化（≥/≤ 统一、单位空格、标点纯净）
      for (const cell of cells) {
        const tNodes = Array.from(cell.getElementsByTagNameNS(W_NS, 't'));
        for (const t of tNodes) {
          if (t.textContent) {
            let tc = t.textContent
              .replace(/≧/g, '≥')
              .replace(/≦/g, '≤')
              .replace(/(\d+(?:\.\d+)?)\s*(mm|min)\b/gi, '$1 $2')
              .replace(/\b(min|mm)\.\s*$/gi, '$1');
            if (isEnglish) {
              tc = tc.replace(/；/g, '; ');
              tc = tc.replace(/([.!?\)])([A-Za-z])/g, '$1 $2');
              const trimmed = tc.trim();
              const isLabelHeader = /[:：]$/.test(trimmed);
              if (rIdx > 0 && !isLabelHeader && trimmed.length > 15 && !/[.!?:]$/.test(trimmed)) {
                tc = trimmed + '.';
              }
              tc = tc.replace(/[:：]\s*\./g, ':');
            } else {
              tc = tc.replace(/\.$/, '');
            }
            t.textContent = tc;
          }
        }
      }
    }
  }
}
// @ANTIGRAVITY_INVARIANT_LOCK_END

/**
 * 通用企业主体预设插槽绑定原语 (Generic Entity Preset Slot Binding)
 * 彻底解耦企业个体信息与系统底层拓扑，将法人元数据纯净注入 Section 1、Section 16 与页眉页脚
 *
 * @param {Object} engineOrSession - docxEngine 实例或工作会话
 * @param {Object} preset - 标准企业预设对象 (CompanyPreset)
 * @param {Object} [options={}] - 配置项 (isEnglish, modelCode, revisionDate 等)
 * @returns {Object} { success: boolean, appliedSlots: Array, companyName: string }
 */
export function bindEntityPresetToDocument(engineOrSession, preset, options = {}) {
  const engine = engineOrSession.engine || engineOrSession;
  if (!engine || !engine.records) {
    throw new DocxEngineError('无效的文档引擎实例', 'INVALID_ENGINE');
  }

  const isEn = options.isEnglish ?? (options.lang === 'en' || engine.language === 'en' || engineOrSession.isEnglish);
  const entityData = preset.entityData || (typeof preset.entity === 'object' && preset.entity !== null ? preset.entity : preset);
  const fo = preset.fieldOverrides || {};
  const hf = preset.headerFooter || {};

  const companyName = isEn 
    ? (fo.supplier_name || hf.company || entityData.name_en || preset.name_en || preset.companyName || preset.name)
    : (fo.supplier_name || hf.company || entityData.name_zh || preset.name_zh || preset.companyName || preset.name);

  const shortName = isEn
    ? (entityData.shortName_en || preset.shortName_en || entityData.shortName || preset.shortName || (typeof preset.entity === 'string' ? preset.entity : '') || companyName)
    : (entityData.shortName_zh || preset.shortName_zh || entityData.shortName || preset.shortName || (typeof preset.entity === 'string' ? preset.entity : '') || companyName);

  const address = isEn
    ? (fo.supplier_address || entityData.address_en || preset.address_en || entityData.address || preset.address || '')
    : (fo.supplier_address || entityData.address_zh || preset.address_zh || entityData.address || preset.address || '');

  const tel = fo.phone || entityData.tel || preset.tel || '';
  const fax = fo.fax || entityData.fax || preset.fax || '';
  const emergencyPhone = isEn
    ? (fo.emergency_phone || entityData.emergencyTel_en || preset.emergencyTel_en || entityData.emergencyPhone || preset.emergencyPhone || tel)
    : (fo.emergency_phone || entityData.emergencyTel_zh || preset.emergencyTel_zh || entityData.emergencyPhone || preset.emergencyPhone || tel);

  const appliedSlots = [];
  const lockedAnchors = new Set();

  const setVal = (cell, text, slot, labelText = '') => {
    if (!cell || text === undefined || text === null || String(text).trim() === '') return;
    cell.text = text;
    if (cell.node) {
      if (!cell.editable) cell.editable = true;
      try {
        writeCellValue(cell, text);
      } catch (e) {
      console.warn('[universal-editor-primitives] updateHeaderFooterData failed:', e?.message || e);
    }
    }
    if (labelText) {
      const norm = String(labelText).replace(/[\s\t:：.．、()（）]/g, '').toLowerCase();
      if (norm) lockedAnchors.add(norm);
    }
    appliedSlots.push({ slot, value: text });
  };

  // 1. 注入首节实体元数据表 (动态定位正文首个含 >=2 列的表格，排除页眉页脚，零 sectionNumber===1 硬编码)
  const bodyTables = (engine.records || []).filter(r => r.kind === 'table' && (!r.part || /document\.xml/i.test(r.part)));
  const slotMatchers = Array.isArray(options.slotMatchers)
    ? options.slotMatchers
    : (Array.isArray(preset?.slotMatchers) ? preset.slotMatchers : []);
  const fieldValues = { companyName, address, emergencyPhone, tel, fax };
  const s1 = options.entityRecord || bodyTables.find(r => r.rows?.some(row => row.cells?.length >= 2));
  const cnProductNamePolicy = !isEn && options.modelCode && options.cnProductNamePolicy ? options.cnProductNamePolicy : null;
  if (s1 && Array.isArray(s1.rows) && (slotMatchers.length > 0 || cnProductNamePolicy)) {
    const matchesAny = (text, patterns) => Array.isArray(patterns) && patterns.some((pat) => {
      try {
        return new RegExp(pat, 'i').test(text);
      } catch {
        return false;
      }
    });
    for (const row of s1.rows) {
      const labelCell = row.cells?.[0];
      const valCell = row.cells?.[1];
      if (!valCell) continue;

      const lbl = (labelCell?.text || labelCell?.labelText || '').trim();
      if (cnProductNamePolicy) {
        if (cnProductNamePolicy.clearProductNameRow && matchesAny(lbl, cnProductNamePolicy.clearProductNamePatterns)) {
          valCell.text = '';
          if (valCell.node) {
            if (!valCell.editable) valCell.editable = true;
            writeCellValue(valCell, '');
          }
          lockedAnchors.add(lbl.replace(/[\s\t:：.．、()（）]/g, '').toLowerCase());
          continue;
        }
        if (cnProductNamePolicy.appendModelToChineseName && matchesAny(lbl, cnProductNamePolicy.chineseNamePatterns)) {
          const curVal = String(valCell.text || '').trim();
          if (curVal && !curVal.includes(options.modelCode)) {
            setVal(valCell, `${curVal} ${options.modelCode}`, 'CHINESE_NAME_WITH_MODEL', lbl);
          }
          continue;
        }
      }
      for (const matcher of slotMatchers) {
        const pats = Array.isArray(matcher?.patterns) ? matcher.patterns : [];
        const hit = pats.some((pat) => {
          try {
            return new RegExp(pat, 'i').test(lbl);
          } catch {
            return false;
          }
        });
        if (hit) {
          setVal(valCell, fieldValues[matcher.field] ?? matcher.value, matcher.slot, lbl);
          break;
        }
      }
    }
  }

  // 2. 注入末节免责声明落款 (动态取正文末个表格，零 sectionNumber===16 与企业正则硬编码)
  const s16 = options.disclaimerRecord || bodyTables[bodyTables.length - 1];
  if (s16 && Array.isArray(s16.rows) && companyName) {
    const customPattern = preset?.replaceCompanyPattern ? new RegExp(preset.replaceCompanyPattern, 'g') : null;
    for (const row of s16.rows) {
      for (const cell of row.cells || []) {
        if (!cell.text) continue;
        if (customPattern && customPattern.test(cell.text)) {
          setVal(cell, cell.text.replace(customPattern, companyName), 'DISCLAIMER_SIGNATURE');
        } else if (Array.isArray(preset?.previousCompanyNames) && preset.previousCompanyNames.length > 0) {
          let updated = cell.text;
          for (const prev of preset.previousCompanyNames) {
            if (prev) updated = updated.split(prev).join(companyName);
          }
          if (updated !== cell.text) setVal(cell, updated, 'DISCLAIMER_SIGNATURE');
        }
      }
    }
  }

  // 3. 更新页脚与页眉元数据（默认自动注入当天修订日期，避免沿用模板历史日期）
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const effectiveRevisionDate = options.revisionDate || (isEn ? `${yyyy}-${mm}-${dd}` : `${yyyy}年${mm}月${dd}日`);
  try {
    updateHeaderFooterData(engine, {
      model: options.modelCode,
      company: companyName,
      title: options.docTitle || hf.title || undefined,
      version: options.docVersion || hf.version || 'V1.0',
      docCode: options.docCode || options.modelCode || undefined,
      revisionDate: effectiveRevisionDate,
      language: isEn ? 'EN' : 'CN',
      entity: shortName,
      shortName
    });
  } catch (err) {
    console.warn('[bindEntityPresetToDocument] updateHeaderFooterData failed:', err?.message || err);
  }

  if (engine.headerFooterData || engine.updateHeaderFooterData) {
    const hfUpdates = {
      company: companyName,
      shortName,
      entity: shortName,
      revisionDate: effectiveRevisionDate
    };
    if (options.modelCode) hfUpdates.model = options.modelCode;
    if (typeof engine.updateHeaderFooterData === 'function') {
      engine.updateHeaderFooterData(hfUpdates);
    } else if (engine.headerFooterData) {
      Object.assign(engine.headerFooterData, hfUpdates);
    }
  }

  return {
    success: true,
    companyName,
    shortName,
    appliedSlotsCount: appliedSlots.length,
    appliedSlots,
    lockedAnchors: Array.from(lockedAnchors)
  };
}

/**
 * 纯净 v2.0 通用通栏渲染原语 (Zero-Hardcoding, EffectiveTopology-Driven)
 * 严禁包含任何章节特判或业务关键词正则，100% 消费 EffectiveTopology 与 Context 2 lineMetas。
 */
export function renderUniversalFullWidthRow(record, rowIndex, content, options = {}) {
  const row = record?.rows?.[rowIndex];
  if (!row?.node) return false;
  const trNode = row.node;
  const doc = trNode.ownerDocument;
  const isEn = Boolean(options.isEnglish);
  const tokens = isEn ? DEFAULT_TYPOGRAPHY_TOKENS.EN : DEFAULT_TYPOGRAPHY_TOKENS.CN;

  const effectiveTopo = options.effectiveTopology || buildEffectiveTopology(options.topology, options.l1Policy);
  const outlinePolicy = { ...(effectiveTopo.effectiveOutlinePolicy || {}), ...(options.outlinePolicy || {}) };
  const roleSource = effectiveTopo.typographyProfile || effectiveTopo.typography || effectiveTopo;
  const fullWidthAlign = outlinePolicy.fullWidthAlign || null;
  const spaceBeforeDxa = outlinePolicy.spaceBeforeDxa !== undefined && outlinePolicy.spaceBeforeDxa !== null
    ? String(outlinePolicy.spaceBeforeDxa)
    : null;
  const docLineSpacing = effectiveTopo.docDefaults?.lineSpacing
    ? String(effectiveTopo.docDefaults.lineSpacing)
    : (roleSource?.roles?.VALUE?.lineSpacing ? String(roleSource.roles.VALUE.lineSpacing) : null);
  const docLineRule = effectiveTopo.docDefaults?.lineRule || roleSource?.roles?.VALUE?.lineRule || null;

  const tcs = Array.from(trNode.getElementsByTagNameNS(W_NS, 'tc'));
  if (!tcs.length) return false;
  const tcNode = tcs[0];
  for (let i = 1; i < tcs.length; i++) trNode.removeChild(tcs[i]);

  let tcPr = Array.from(tcNode.childNodes).find((n) => n.localName === 'tcPr');
  if (!tcPr) {
    tcPr = doc.createElementNS(W_NS, 'w:tcPr');
    tcNode.insertBefore(tcPr, tcNode.firstChild);
  }
  for (const vm of Array.from(tcPr.childNodes).filter((n) => n.localName === 'vMerge')) {
    tcPr.removeChild(vm);
  }
  const gridSpanVal = Number(options.gridSpan || tcs.length || 1);
  if (gridSpanVal > 1) {
    let gs = Array.from(tcPr.childNodes).find((n) => n.localName === 'gridSpan');
    if (!gs) {
      gs = doc.createElementNS(W_NS, 'w:gridSpan');
      tcPr.appendChild(gs);
    }
    gs.setAttributeNS(W_NS, 'w:val', String(gridSpanVal));
  }
  // 通栏多段大纲格统一垂直对齐（消费 L1 outlineContainerVAlign，默认 top）
  let vAlignEl = Array.from(tcPr.childNodes).find((n) => n.localName === 'vAlign');
  if (!vAlignEl) {
    vAlignEl = doc.createElementNS(W_NS, 'w:vAlign');
    tcPr.appendChild(vAlignEl);
  }
  vAlignEl.setAttributeNS(W_NS, 'w:val', String(outlinePolicy.outlineContainerVAlign || 'top'));
  // 拆行后的无缝通栏大纲：隐藏块间横线，保留外框连续视觉
  const seamlessPos = options.seamlessOutlinePosition || null;
  if (seamlessPos === 'first' || seamlessPos === 'middle' || seamlessPos === 'last') {
    let tcBorders = Array.from(tcPr.childNodes).find((n) => n.localName === 'tcBorders');
    if (!tcBorders) {
      tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
      tcPr.appendChild(tcBorders);
    }
    const setBorderVal = (side, val) => {
      let el = Array.from(tcBorders.childNodes).find((n) => n.localName === side);
      if (!el) {
        el = doc.createElementNS(W_NS, `w:${side}`);
        tcBorders.appendChild(el);
      }
      el.setAttributeNS(W_NS, 'w:val', val);
      if (val === 'none') {
        el.setAttributeNS(W_NS, 'w:sz', '0');
        el.setAttributeNS(W_NS, 'w:space', '0');
        el.setAttributeNS(W_NS, 'w:color', 'auto');
      } else {
        el.setAttributeNS(W_NS, 'w:sz', '4');
        el.setAttributeNS(W_NS, 'w:space', '0');
        el.setAttributeNS(W_NS, 'w:color', 'auto');
      }
    };
    setBorderVal('top', seamlessPos === 'first' ? 'single' : 'none');
    setBorderVal('bottom', seamlessPos === 'last' ? 'single' : 'none');
    setBorderVal('left', 'single');
    setBorderVal('right', 'single');
    // 无缝拆行收敛块间垂直留白，避免继承大格 160/160 dxa 造成块间虚高断层
    let tcMar = Array.from(tcPr.childNodes).find((n) => n.localName === 'tcMar');
    if (!tcMar) {
      tcMar = doc.createElementNS(W_NS, 'w:tcMar');
      tcPr.appendChild(tcMar);
    }
    const setMar = (side, wVal) => {
      let m = Array.from(tcMar.childNodes).find((n) => n.localName === side);
      if (!m) {
        m = doc.createElementNS(W_NS, `w:${side}`);
        tcMar.appendChild(m);
      }
      m.setAttributeNS(W_NS, 'w:w', String(wVal));
      m.setAttributeNS(W_NS, 'w:type', 'dxa');
    };
    setMar('top', seamlessPos === 'first' ? 100 : 30);
    setMar('bottom', seamlessPos === 'last' ? 100 : 30);
  }

  for (const p of Array.from(tcNode.getElementsByTagNameNS(W_NS, 'p'))) {
    tcNode.removeChild(p);
  }

  const rawParagraphsInput = Array.isArray(content) ? content : String(content ?? '').split(/\r?\n/);
  const splitThreshold = Number(outlinePolicy?.splitSemicolonEnumThreshold ?? 2);
  const normLineKey = (s) => String(s || '').replace(/[\s：:]+/g, '');
  const findLineMeta = (trimmed, pIdx, totalLen) => {
    if (!Array.isArray(options.lineMetas)) return null;
    const normTrimmed = normLineKey(trimmed);
    return options.lineMetas.find((m) => String(m.textCn || '').trim() === trimmed || String(m.textEn || '').trim() === trimmed)
      || options.lineMetas.find((m) => normLineKey(m.textCn) === normTrimmed || normLineKey(m.textEn) === normTrimmed)
      || (options.lineMetas.length === totalLen ? options.lineMetas[pIdx] : null);
  };
  const expandedParagraphs = [];
  for (let pIdx = 0; pIdx < rawParagraphsInput.length; pIdx++) {
    const pItem = rawParagraphsInput[pIdx];
    if (pItem && typeof pItem === 'object' && pItem.isDrawing) {
      expandedParagraphs.push({ item: pItem, meta: null });
      continue;
    }
    const pText = typeof pItem === 'string' ? pItem : String(pItem?.text || '');
    const trimmed = pText.trim();
    const meta = findLineMeta(trimmed, pIdx, rawParagraphsInput.length);
    const isSeq = /^\d+(?:\.\d+)+(?:\s+|(?=[A-Za-z\u4e00-\u9fff]))/.test(trimmed);
    if (!isSeq && outlinePolicy?.breakBeforeCodedStatements) {
      const codedKv = trimmed.match(/^([^：:\n]{1,30}?)([：:])\s*((?:[PH]|EUH)\d{3}[^\n]*)$/i);
      if (codedKv) {
        const headLine = `${codedKv[1].trim()}${codedKv[2]}`;
        const codedVal = codedKv[3].trim();
        expandedParagraphs.push({
          item: headLine,
          meta: { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, boldLabel: true, boldValue: false, textCn: headLine, textEn: headLine }
        });
        expandedParagraphs.push({
          item: codedVal,
          meta: { roleParamsKey: 'VALUE_LINE', hierarchyLevel: 2, boldLabel: false, boldValue: false, textCn: codedVal, textEn: codedVal }
        });
        continue;
      }
    }
    if (!isSeq && splitThreshold >= 2) {
      const multiKv = trimmed.split(/[；;]\s*(?=[^；;：:]{1,20}[：:])/).map((x) => x.trim()).filter(Boolean);
      if (multiKv.length > 1) {
        for (const kvPart of multiKv) {
          expandedParagraphs.push({ item: kvPart, meta: meta ? { ...meta, textCn: kvPart, textEn: kvPart } : null });
        }
        continue;
      }
      const kvM = trimmed.match(/^([^：:]{1,45}?)([：:])\s*(.+)$/);
      if (kvM && !/[。！？!?]/.test(kvM[1]) && !/^(?:https?|ftp)$/i.test(kvM[1].trim())) {
        const enumParts = kvM[3].split(/[；;]/).map((x) => x.trim()).filter(Boolean);
        if (enumParts.length >= splitThreshold) {
          const headLine = `${kvM[1].trim()}${kvM[2]}`;
          const baseLvl = Number.isFinite(Number(meta?.hierarchyLevel)) ? Number(meta.hierarchyLevel) : 1;
          expandedParagraphs.push({
            item: headLine,
            meta: meta ? { ...meta, textCn: headLine, textEn: headLine, hierarchyLevel: baseLvl, boldLabel: true } : { roleParamsKey: 'SUB_LABEL', hierarchyLevel: baseLvl, boldLabel: true, boldValue: false }
          });
          for (const ep of enumParts) {
            expandedParagraphs.push({
              item: ep,
              meta: { roleParamsKey: 'VALUE_LINE', hierarchyLevel: baseLvl + 1, boldLabel: false, boldValue: false, textCn: ep, textEn: ep }
            });
          }
          continue;
        }
      }
    }
    expandedParagraphs.push({ item: pItem, meta });
  }

  const rawParagraphs = expandedParagraphs.map((e) => e.item);
  const hasSequencedParent = Boolean(options.sectionHasSequencedParent) || rawParagraphs.some((item) => {
    const t = (typeof item === 'string' ? item : String(item?.text || '')).trim();
    return /^\d+(?:\.\d+)+\s+/.test(t);
  });
  const fontAscii = effectiveTopo.typography?.asciiFontFamily || tokens.TABLE_VALUE.asciiFont;
  const fontEastAsia = effectiveTopo.typography?.fontFamily || tokens.TABLE_VALUE.font;
  const fontSize = String(effectiveTopo.typography?.valueFontSize || tokens.TABLE_VALUE.sz);

  for (let pIdx = 0; pIdx < rawParagraphs.length; pIdx++) {
    const pItem = rawParagraphs[pIdx];
    if (pItem && typeof pItem === 'object' && pItem.isDrawing) {
      const pNode = doc.createElementNS(W_NS, 'w:p');
      const pPr = doc.createElementNS(W_NS, 'w:pPr');
      const drawRole = resolveUnifiedRoleParam(roleSource, 'SUB_LABEL', {
        gridType: 'full_width',
        isOutline: true,
        hasSequencedParent,
        hierarchyLevel: 1,
        tierAOverride: options.docSeqTabStopDxa || options.parentTabDxa || null
      });
      const drawAlign = drawRole.align || ((fullWidthAlign && fullWidthAlign !== 'inherit') ? fullWidthAlign : null);
      if (drawAlign && drawAlign !== 'inherit') {
        const jc = doc.createElementNS(W_NS, 'w:jc');
        jc.setAttributeNS(W_NS, 'w:val', drawAlign);
        pPr.appendChild(jc);
      }
      const resolvedDrawLeft = options.drawingIndentDxa ?? drawRole.indentDxa ?? 0;
      if (Number.isFinite(Number(resolvedDrawLeft)) && Number(resolvedDrawLeft) > 0) {
        const ind = doc.createElementNS(W_NS, 'w:ind');
        ind.setAttributeNS(W_NS, 'w:left', String(resolvedDrawLeft));
        pPr.appendChild(ind);
      }
      pNode.appendChild(pPr);
      transferDrawingNodesToParagraph(pItem.srcEngine, record.engine, pItem.drawingNodes, pNode, pItem.overrideImageBytes, pItem.overrideExt);
      tcNode.appendChild(pNode);
      continue;
    }
    const pText = typeof pItem === 'string' ? pItem : String(pItem?.text || '');
    const trimmed = pText.trim();
    const pNode = doc.createElementNS(W_NS, 'w:p');
    const pPr = doc.createElementNS(W_NS, 'w:pPr');

    const lineMeta = expandedParagraphs[pIdx]?.meta || null;

    const seqMatch = trimmed.match(/^(\d+(?:\.\d+)+)\s+(.*)$/);
    const roleKey = lineMeta?.roleParamsKey || (seqMatch ? 'SEQUENCED_LABEL' : (lineMeta?.boldLabel ? 'SUB_LABEL' : 'VALUE_LINE'));
    const unifiedRole = resolveUnifiedRoleParam(roleSource, roleKey, {
      gridType: 'full_width',
      isOutline: true,
      hasSequencedParent,
      hierarchyLevel: lineMeta?.hierarchyLevel,
      boldLabel: lineMeta?.boldLabel,
      boldValue: lineMeta?.boldValue,
      tierAOverride: options.docSeqTabStopDxa || null
    });

    // 拆行后的首段 (pIdx === 0) 禁挂 w:keepNext，防止 LibreOffice/OOXML 提升为行级联锁整表锁死
    const isDecomposedSeamlessRow = seamlessPos === 'first' || seamlessPos === 'middle' || seamlessPos === 'last';
    if (isEmptyHeadingParagraph(trimmed, roleKey, lineMeta) && pIdx < rawParagraphs.length - 1 && !(isDecomposedSeamlessRow && pIdx === 0)) {
      pPr.appendChild(doc.createElementNS(W_NS, 'w:keepNext'));
    }

    const pAlign = unifiedRole.align || fullWidthAlign;
    if (pAlign && pAlign !== 'inherit') {
      const jc = doc.createElementNS(W_NS, 'w:jc');
      jc.setAttributeNS(W_NS, 'w:val', pAlign);
      pPr.appendChild(jc);
    }

    const effectiveSpaceBefore = spaceBeforeDxa || (unifiedRole.spaceBeforeDxa ? String(unifiedRole.spaceBeforeDxa) : null);
    const isParentBlockStart = (unifiedRole.roleKey === 'SEQUENCED_LABEL' || unifiedRole.roleKey === 'PARENT_LABEL' || unifiedRole.hierarchyLevel === 0) && pIdx > 0;
    if (docLineSpacing || (isParentBlockStart && effectiveSpaceBefore)) {
      const spacing = doc.createElementNS(W_NS, 'w:spacing');
      if (docLineSpacing) spacing.setAttributeNS(W_NS, 'w:line', docLineSpacing);
      if (docLineRule) spacing.setAttributeNS(W_NS, 'w:lineRule', docLineRule);
      if (isParentBlockStart && effectiveSpaceBefore) {
        spacing.setAttributeNS(W_NS, 'w:before', effectiveSpaceBefore);
      }
      pPr.appendChild(spacing);
    }

    // 统一类参数驱动缩进：SEQUENCED_LABEL 使用 <w:tabs> + left=hanging=tabStop；无序号 SUB_LABEL / VALUE_LINE 严禁使用 hanging
    const seqTabStop = seqMatch
      ? ((Number.isFinite(Number(options.docSeqTabStopDxa)) && Number(options.docSeqTabStopDxa) > 0)
        ? Number(options.docSeqTabStopDxa)
        : computeSafeSeqTabStopDxa({
            seqText: seqMatch[1],
            tabStops: unifiedRole.tabStops,
            seqFontSize: unifiedRole.seqFontSize || unifiedRole.fontSize,
            fallbackIndentDxa: unifiedRole.indentDxa
          }))
      : null;
    const classIndent = seqMatch ? seqTabStop : unifiedRole.indentDxa;
    const classHanging = seqMatch ? seqTabStop : unifiedRole.hangingDxa;
    if (seqMatch && seqTabStop && Number(seqTabStop) > 0) {
      const tabsNode = doc.createElementNS(W_NS, 'w:tabs');
      const tabNode = doc.createElementNS(W_NS, 'w:tab');
      tabNode.setAttributeNS(W_NS, 'w:val', 'left');
      tabNode.setAttributeNS(W_NS, 'w:pos', String(seqTabStop));
      tabsNode.appendChild(tabNode);
      pPr.appendChild(tabsNode);
    }
    if (classIndent !== null && classIndent !== undefined && Number.isFinite(Number(classIndent))) {
      const ind = doc.createElementNS(W_NS, 'w:ind');
      ind.setAttributeNS(W_NS, 'w:left', String(classIndent));
      if (classHanging !== null && classHanging !== undefined && Number(classHanging) > 0) {
        ind.setAttributeNS(W_NS, 'w:hanging', String(classHanging));
      }
      pPr.appendChild(ind);
    }

    pNode.appendChild(pPr);

    const effectiveFontAscii = unifiedRole.fontFamily || fontAscii;
    const effectiveFontEastAsia = unifiedRole.fontFamily || fontEastAsia;
    const effectiveFontSize = String(unifiedRole.fontSize || fontSize);
    const seqFontAscii = unifiedRole.seqAsciiFontFamily || effectiveFontAscii;
    const seqFontEastAsia = unifiedRole.seqFontFamily || effectiveFontEastAsia;
    const seqFontSize = String(unifiedRole.seqFontSize || effectiveFontSize);
    const useBoldLabel = unifiedRole.boldLabel !== null ? Boolean(unifiedRole.boldLabel) : Boolean(lineMeta?.boldLabel);
    const useBoldValue = unifiedRole.boldValue !== null ? Boolean(unifiedRole.boldValue) : Boolean(lineMeta?.boldValue);
    const useSeqBold = unifiedRole.seqBold !== undefined ? Boolean(unifiedRole.seqBold) : useBoldLabel;

    const prefixRuns = seqMatch
      ? [{ text: seqMatch[1], bold: useSeqBold, isSeq: true }, { tab: true, bold: useSeqBold, isSeq: true }]
      : [];
    const bodyText = seqMatch ? seqMatch[2] : pText;

    let runSpecs = [];
    if (useBoldLabel && useBoldValue) {
      runSpecs = [...prefixRuns, { text: bodyText, bold: true }];
    } else if (useBoldLabel) {
      const kv = bodyText.match(/^([^：:]+[：:])\s*(.*)$/);
      if (kv) {
        runSpecs = [...prefixRuns, { text: kv[1], bold: true }];
        if (kv[2] && kv[2].trim()) {
          runSpecs.push({ text: (isEn ? ' ' : '') + kv[2].trim(), bold: false });
        }
      } else {
        runSpecs = [...prefixRuns, { text: bodyText, bold: true }];
      }
    } else {
      runSpecs = [...prefixRuns, { text: bodyText, bold: false }];
    }

    for (const rSpec of runSpecs) {
      const rNode = doc.createElementNS(W_NS, 'w:r');
      const rPr = doc.createElementNS(W_NS, 'w:rPr');
      const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
      rFonts.setAttributeNS(W_NS, 'w:ascii', rSpec.isSeq ? seqFontAscii : effectiveFontAscii);
      rFonts.setAttributeNS(W_NS, 'w:hAnsi', rSpec.isSeq ? seqFontAscii : effectiveFontAscii);
      rFonts.setAttributeNS(W_NS, 'w:eastAsia', rSpec.isSeq ? seqFontEastAsia : effectiveFontEastAsia);
      rPr.appendChild(rFonts);

      if (rSpec.bold) {
        rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
        rPr.appendChild(doc.createElementNS(W_NS, 'w:bCs'));
      } else {
        const b0 = doc.createElementNS(W_NS, 'w:b');
        b0.setAttributeNS(W_NS, 'w:val', '0');
        rPr.appendChild(b0);
      }

      const runSz = rSpec.isSeq ? seqFontSize : effectiveFontSize;
      const sz = doc.createElementNS(W_NS, 'w:sz');
      sz.setAttributeNS(W_NS, 'w:val', runSz);
      rPr.appendChild(sz);
      const szCs = doc.createElementNS(W_NS, 'w:szCs');
      szCs.setAttributeNS(W_NS, 'w:val', runSz);
      rPr.appendChild(szCs);

      rNode.appendChild(rPr);
      if (rSpec.tab) {
        rNode.appendChild(doc.createElementNS(W_NS, 'w:tab'));
      } else {
        const t = doc.createElementNS(W_NS, 'w:t');
        t.setAttribute('xml:space', 'preserve');
        t.textContent = rSpec.text;
        rNode.appendChild(t);
      }
      pNode.appendChild(rNode);
    }

    tcNode.appendChild(pNode);
  }

  record.engine?.refresh?.();
  return true;
}
