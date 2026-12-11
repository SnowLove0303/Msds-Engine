import {
  W_NS,
  DocxEngineError,
  writeCellValue,
  updateHeaderFooterData,
  refreshCellText,
  parseParagraph
} from '../ooxml-io.js';
import { computeSafeSeqTabStopDxa } from '../topology-classification-schema.js';

export function resolveSectionHasExternalTitle({ record = null, session = null, sectionNumber = null } = {}) {
  if (record?.hasExternalTitle !== undefined) return Boolean(record.hasExternalTitle);
  const secList = session?.topology?.sections || session?.templateProfile?.sections || [];
  const topoSec = secList.find((s) => Number(s.sectionNumber) === Number(sectionNumber));
  return Boolean(topoSec?.hasExternalTitle);
}

export function formatDateBySchema({ dateFormat = null, headerFooterSchema = null, lang = 'zh', date = new Date() } = {}) {
  const yyyy = String(date.getFullYear());
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const normLang = String(lang || '').trim().toLowerCase();
  const baseLang = normLang.split(/[-_]/)[0];
  const tpl = dateFormat
    || headerFooterSchema?.dateSlot?.dateFormats?.[normLang]
    || headerFooterSchema?.dateSlot?.dateFormats?.[baseLang]
    || headerFooterSchema?.dateSlot?.dateFormats?.default
    || headerFooterSchema?.dateSlot?.fallbackDateTemplate
    || '{YYYY}-{MM}-{DD}';
  return String(tpl)
    .replace(/\{YYYY\}/g, yyyy)
    .replace(/\{MM\}/g, mm)
    .replace(/\{DD\}/g, dd);
}

export function resolveLocalizedSlotValue(slot, lang = 'zh', languageFieldSuffixes = null) {
  if (!slot || typeof slot !== 'object') return '';
  const normLang = String(lang || '').trim().toLowerCase();
  const baseLang = normLang.split(/[-_]/)[0];
  const mappedSuffix = languageFieldSuffixes?.[normLang] || languageFieldSuffixes?.[baseLang] || null;
  const capSuffix = baseLang ? (baseLang[0].toUpperCase() + baseLang.slice(1)) : '';
  for (const sfx of [mappedSuffix, capSuffix]) {
    if (sfx && slot[`value${sfx}`] !== undefined && slot[`value${sfx}`] !== null) {
      return slot[`value${sfx}`];
    }
  }
  if (slot.value !== undefined && slot.value !== null) return slot.value;
  for (const [k, v] of Object.entries(slot)) {
    if (/^value[A-Z]/.test(k) && v !== undefined && v !== null) return v;
  }
  return '';
}

export function setWAttr(el, localName, val) {
  if (!el) return;
  if (el.hasAttribute(`w:${localName}`)) el.removeAttribute(`w:${localName}`);
  if (el.hasAttributeNS(W_NS, localName)) el.removeAttributeNS(W_NS, localName);
  el.setAttributeNS(W_NS, `w:${localName}`, String(val));
}

export function clearParagraphIndent(pPr) {
  if (!pPr) return;
  const oldInds = Array.from(pPr.getElementsByTagNameNS(W_NS, 'ind'));
  for (const indEl of oldInds) {
    pPr.removeChild(indEl);
  }
}

export function zeroParagraphIndent(doc, pPr) {
  if (!doc || !pPr) return;
  clearParagraphIndent(pPr);
  const ind = doc.createElementNS(W_NS, 'w:ind');
  ['left', 'firstLine', 'hanging', 'leftChars', 'firstLineChars', 'hangingChars'].forEach((a) => {
    setWAttr(ind, a, '0');
  });
  pPr.appendChild(ind);
}

export function setCellVerticalCenter(cellNode, doc) {
  if (!cellNode) return;
  let tcPr = cellNode.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
  if (!tcPr) {
    tcPr = doc.createElementNS(W_NS, 'w:tcPr');
    cellNode.insertBefore(tcPr, cellNode.firstChild);
  }
  let vAlignEl = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')?.[0];
  if (!vAlignEl) {
    vAlignEl = doc.createElementNS(W_NS, 'w:vAlign');
    tcPr.appendChild(vAlignEl);
  }
  vAlignEl.setAttributeNS(W_NS, 'w:val', 'center');
}

export function setRunStyleNodes(doc, runNode, { fontFamily, asciiFontFamily, fontSize, bold } = {}) {
  if (!runNode) return;
  let rPr = runNode.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
  if (!rPr) {
    rPr = doc.createElementNS(W_NS, 'w:rPr');
    runNode.insertBefore(rPr, runNode.firstChild);
  }
  const targetEa = fontFamily || asciiFontFamily || null;
  const targetAsc = asciiFontFamily || fontFamily || null;
  if (targetEa || targetAsc) {
    let rf = rPr.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
    if (!rf) {
      rf = doc.createElementNS(W_NS, 'w:rFonts');
      rPr.appendChild(rf);
    }
    ['ascii', 'hAnsi', 'eastAsia', 'cs', 'hint'].forEach(a => {
      if (rf.hasAttribute(`w:${a}`)) rf.removeAttribute(`w:${a}`);
      if (rf.hasAttributeNS(W_NS, a)) rf.removeAttributeNS(W_NS, a);
    });
    if (targetAsc) {
      rf.setAttributeNS(W_NS, 'w:ascii', targetAsc);
      rf.setAttributeNS(W_NS, 'w:hAnsi', targetAsc);
      rf.setAttributeNS(W_NS, 'w:cs', targetAsc);
    }
    if (targetEa) {
      rf.setAttributeNS(W_NS, 'w:eastAsia', targetEa);
    }
  }
  if (fontSize) {
    let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')?.[0];
    if (!sz) {
      sz = doc.createElementNS(W_NS, 'w:sz');
      rPr.appendChild(sz);
    }
    setWAttr(sz, 'val', String(fontSize));

    let szCs = rPr.getElementsByTagNameNS(W_NS, 'szCs')?.[0];
    if (!szCs) {
      szCs = doc.createElementNS(W_NS, 'w:szCs');
      rPr.appendChild(szCs);
    }
    setWAttr(szCs, 'val', String(fontSize));
  }
  if (bold === true) {
    if (!rPr.getElementsByTagNameNS(W_NS, 'b')?.[0]) {
      rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
    }
  } else if (bold === false) {
    Array.from(rPr.getElementsByTagNameNS(W_NS, 'b')).forEach(n => rPr.removeChild(n));
    Array.from(rPr.getElementsByTagNameNS(W_NS, 'bCs')).forEach(n => rPr.removeChild(n));
  }
}

export function setParagraphMarkStyleNodes(doc, pOrPPr, { fontFamily, asciiFontFamily, fontSize, bold = undefined, ensureCreate = false } = {}) {
  if (!doc || !pOrPPr) return;
  const isPPr = pOrPPr.localName === 'pPr';
  const pPr = isPPr ? pOrPPr : (pOrPPr.getElementsByTagNameNS(W_NS, 'pPr')[0] || (ensureCreate ? doc.createElementNS(W_NS, 'w:pPr') : null));
  if (!pPr) return;
  if (!pPr.parentNode && !isPPr) pOrPPr.insertBefore(pPr, pOrPPr.firstChild);
  let pRPr = pPr.getElementsByTagNameNS(W_NS, 'rPr')[0];
  if (!pRPr) {
    if (!ensureCreate) return;
    pRPr = doc.createElementNS(W_NS, 'w:rPr');
    pPr.appendChild(pRPr);
  }
  const targetEa = fontFamily || asciiFontFamily || null;
  const targetAsc = asciiFontFamily || fontFamily || null;
  if (targetEa || targetAsc) {
    let pRf = pRPr.getElementsByTagNameNS(W_NS, 'rFonts')[0];
    if (!pRf) {
      pRf = doc.createElementNS(W_NS, 'w:rFonts');
      pRPr.appendChild(pRf);
    }
    ['ascii', 'hAnsi', 'eastAsia', 'cs', 'hint'].forEach((a) => {
      if (pRf.hasAttribute(`w:${a}`)) pRf.removeAttribute(`w:${a}`);
      if (pRf.hasAttributeNS(W_NS, a)) pRf.removeAttributeNS(W_NS, a);
    });
    if (targetAsc) {
      pRf.setAttributeNS(W_NS, 'w:ascii', targetAsc);
      pRf.setAttributeNS(W_NS, 'w:hAnsi', targetAsc);
      pRf.setAttributeNS(W_NS, 'w:cs', targetAsc);
    }
    if (targetEa) {
      pRf.setAttributeNS(W_NS, 'w:eastAsia', targetEa);
    }
  }
  if (fontSize) {
    let sz = pRPr.getElementsByTagNameNS(W_NS, 'sz')[0];
    if (!sz && ensureCreate) {
      sz = doc.createElementNS(W_NS, 'w:sz');
      pRPr.appendChild(sz);
    }
    if (sz) setWAttr(sz, 'val', String(fontSize));

    let szCs = pRPr.getElementsByTagNameNS(W_NS, 'szCs')[0];
    if (!szCs && ensureCreate) {
      szCs = doc.createElementNS(W_NS, 'w:szCs');
      pRPr.appendChild(szCs);
    }
    if (szCs) setWAttr(szCs, 'val', String(fontSize));
  }
  if (bold === false) {
    ['b', 'bCs'].forEach((tag) => {
      Array.from(pRPr.getElementsByTagNameNS(W_NS, tag)).forEach((el) => pRPr.removeChild(el));
    });
  } else if (bold === true) {
    if (!pRPr.getElementsByTagNameNS(W_NS, 'b')[0]) {
      pRPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
    }
    if (!pRPr.getElementsByTagNameNS(W_NS, 'bCs')[0]) {
      pRPr.appendChild(doc.createElementNS(W_NS, 'w:bCs'));
    }
  }
}

export function formatSequencedLabelParagraph({
  doc,
  p,
  pPr,
  seqStr,
  rawLabelPart,
  rowIndentDxa,
  seqStyle,
  labelStyle,
  emitExplicitTabStop = false
}) {
  let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')[0] || doc.createElementNS(W_NS, 'w:ind');
  setWAttr(ind, 'left', rowIndentDxa);
  setWAttr(ind, 'hanging', rowIndentDxa);
  ['firstLine', 'firstLineChars', 'hangingChars', 'leftChars'].forEach((a) => {
    ind.removeAttribute(`w:${a}`);
    ind.removeAttributeNS(W_NS, a);
  });
  ind.setAttributeNS(W_NS, 'w:leftChars', '0');
  if (!ind.parentNode) pPr.appendChild(ind);

  Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs')).forEach(n => pPr.removeChild(n));
  if (emitExplicitTabStop && Number(rowIndentDxa) > 0) {
    const tabsNode = doc.createElementNS(W_NS, 'w:tabs');
    const tabNode = doc.createElementNS(W_NS, 'w:tab');
    setWAttr(tabNode, 'val', 'left');
    setWAttr(tabNode, 'pos', rowIndentDxa);
    tabsNode.appendChild(tabNode);
    pPr.appendChild(tabsNode);
  }

  const labelPart = String(rawLabelPart || '').replace(/^[\s\t]+/, '').trim();

  Array.from(p.getElementsByTagNameNS(W_NS, 'r')).forEach(r => p.removeChild(r));

  const r1 = doc.createElementNS(W_NS, 'w:r');
  const t1 = doc.createElementNS(W_NS, 'w:t');
  t1.textContent = seqStr;
  r1.appendChild(t1);
  r1.appendChild(doc.createElementNS(W_NS, 'w:tab'));
  setRunStyleNodes(doc, r1, seqStyle);
  p.appendChild(r1);

  if (labelPart) {
    const r2 = doc.createElementNS(W_NS, 'w:r');
    const t2 = doc.createElementNS(W_NS, 'w:t');
    t2.setAttribute('xml:space', 'preserve');
    t2.textContent = labelPart;
    r2.appendChild(t2);
    setRunStyleNodes(doc, r2, labelStyle);
    p.appendChild(r2);
  }
}

export function inferDomTypographyFallback(engine, docDefaults = null) {
  const fontCounts = new Map();
  const asciiCounts = new Map();
  const szCounts = new Map();
  const seqSzCounts = new Map();
  const seqFontCounts = new Map();
  const hdrSzCounts = new Map();
  const pickMode = (m, fb = null) => {
    let best = fb;
    let maxC = 0;
    for (const [k, c] of m.entries()) {
      if (c > maxC) {
        maxC = c;
        best = k;
      }
    }
    return best;
  };
  let defaultTabStopDxa = Number(docDefaults?.settings?.defaultTabStopDxa || 0) || null;
  const settingsXml = engine?.supportingXml?.['word/settings.xml'];
  if (!defaultTabStopDxa && typeof settingsXml === 'string') {
    const m = settingsXml.match(/<w:defaultTabStop\b[^>]*w:val="(\d+)"/i);
    if (m) defaultTabStopDxa = Number(m[1]) || null;
  }
  let docDefFont = docDefaults?.font || docDefaults?.theme?.minorFont || null;
  let docDefAsc = docDefaults?.asciiFont || docDefFont;
  let docDefSz = docDefaults?.sz ? String(docDefaults.sz) : null;
  const stylesXml = engine?.supportingXml?.['word/styles.xml'];
  if ((!docDefFont || !docDefSz) && typeof stylesXml === 'string') {
    const rPrDef = stylesXml.match(/<w:rPrDefault>([\s\S]*?)<\/w:rPrDefault>/i)?.[1] || '';
    if (!docDefFont) {
      const mEa = rPrDef.match(/w:eastAsia="([^"]+)"/i) || rPrDef.match(/w:ascii="([^"]+)"/i);
      if (mEa) docDefFont = mEa[1];
    }
    if (!docDefAsc) {
      const mAsc = rPrDef.match(/w:ascii="([^"]+)"/i);
      if (mAsc) docDefAsc = mAsc[1];
    }
    if (!docDefSz) {
      const mSz = rPrDef.match(/<w:sz\b[^>]*w:val="(\d+)"/i);
      if (mSz) docDefSz = mSz[1];
    }
  }
  const tables = engine?.documentXml ? Array.from(engine.documentXml.getElementsByTagNameNS(W_NS, 'tbl')) : [];
  for (const tbl of tables) {
    const rows = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
    rows.forEach((tr, rIdx) => {
      const tcs = Array.from(tr.getElementsByTagNameNS(W_NS, 'tc'));
      tcs.forEach((tc, cIdx) => {
        const ps = Array.from(tc.getElementsByTagNameNS(W_NS, 'p'));
        for (const p of ps) {
          const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
          for (const r of runs) {
            const txt = (r.textContent || '').trim();
            const hasTab = r.getElementsByTagNameNS(W_NS, 'tab').length > 0;
            if (!txt && !hasTab) continue;
            const rPr = r.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
            const szEl = rPr?.getElementsByTagNameNS(W_NS, 'sz')?.[0];
            const sz = szEl?.getAttributeNS(W_NS, 'val') || szEl?.getAttribute('w:val') || null;
            const rf = rPr?.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
            const asc = rf?.getAttributeNS(W_NS, 'ascii') || rf?.getAttribute('w:ascii') || null;
            const ea = rf?.getAttributeNS(W_NS, 'eastAsia') || rf?.getAttribute('w:eastAsia') || asc || null;
            if (rIdx === 0) {
              if (sz) hdrSzCounts.set(sz, (hdrSzCounts.get(sz) || 0) + 1);
            } else if (cIdx === 0 && (hasTab || /^\d+(?:\.\d+)+$/.test(txt))) {
              if (sz) seqSzCounts.set(sz, (seqSzCounts.get(sz) || 0) + 1);
              if (asc || ea) seqFontCounts.set(asc || ea, (seqFontCounts.get(asc || ea) || 0) + 1);
            } else {
              if (sz) szCounts.set(sz, (szCounts.get(sz) || 0) + 1);
              if (ea) fontCounts.set(ea, (fontCounts.get(ea) || 0) + 1);
              if (asc) asciiCounts.set(asc, (asciiCounts.get(asc) || 0) + 1);
            }
          }
        }
      });
    });
  }
  const fontFamily = pickMode(fontCounts, docDefFont) || null;
  const asciiFontFamily = pickMode(asciiCounts, docDefAsc || fontFamily) || fontFamily;
  const valueFontSize = pickMode(szCounts, docDefSz) || null;
  const headerFontSize = pickMode(hdrSzCounts, valueFontSize) || valueFontSize;
  const seqFontSize = pickMode(seqSzCounts, valueFontSize) || valueFontSize;
  const seqFontFamily = pickMode(seqFontCounts, asciiFontFamily || fontFamily) || asciiFontFamily || fontFamily;
  return {
    fontFamily,
    asciiFontFamily,
    headerFontSize,
    labelFontSize: valueFontSize,
    seqFontSize,
    seqFontFamily,
    seqAsciiFontFamily: seqFontFamily,
    valueFontSize,
    tabStops: defaultTabStopDxa ? { tierA: defaultTabStopDxa } : null
  };
}

export function formatRunsWithSuperSubRules(doc, paragraph, formulaSuperSubRules = [], resolveStyleFn = null) {
  if (!doc || !paragraph || !Array.isArray(formulaSuperSubRules) || formulaSuperSubRules.length === 0) return;
  const compiledRules = [];
  for (const rule of formulaSuperSubRules) {
    if (!rule?.pattern || !Array.isArray(rule.parts) || rule.parts.length === 0) continue;
    const rawFlags = String(rule.flags || 'g');
    const flags = rawFlags.includes('g') ? rawFlags : `${rawFlags}g`;
    compiledRules.push({ re: new RegExp(rule.pattern, flags), parts: rule.parts });
  }
  if (compiledRules.length === 0) return;

  for (const rule of compiledRules) {
    const pRunsNow = Array.from(paragraph.getElementsByTagNameNS(W_NS, 'r'));
    for (const rNode of pRunsNow) {
      const rPrNode = rNode.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
      if (rPrNode?.getElementsByTagNameNS(W_NS, 'vertAlign')?.[0]) continue;
      const tNodes = Array.from(rNode.getElementsByTagNameNS(W_NS, 't'));
      if (tNodes.length !== 1) continue;
      const rawT = tNodes[0].textContent || '';
      rule.re.lastIndex = 0;
      if (!rule.re.test(rawT)) continue;
      rule.re.lastIndex = 0;
      const segments = [];
      let cursor = 0;
      let m;
      while ((m = rule.re.exec(rawT)) !== null) {
        if (m[0].length === 0) break;
        if (m.index > cursor) segments.push({ txt: rawT.slice(cursor, m.index), va: null });
        for (const pt of rule.parts) {
          const pieceText = pt.literal !== undefined ? String(pt.literal) : (pt.group !== undefined ? (m[pt.group] || '') : '');
          if (pieceText) segments.push({ txt: pieceText, va: pt.vertAlign || null });
        }
        cursor = m.index + m[0].length;
      }
      if (cursor < rawT.length) segments.push({ txt: rawT.slice(cursor), va: null });
      if (segments.length > 1) {
        const bEl = rPrNode?.getElementsByTagNameNS(W_NS, 'b')?.[0];
        const bVal = bEl ? (bEl.getAttributeNS(W_NS, 'val') || bEl.getAttribute('w:val')) : null;
        const originalBold = bEl ? (bVal !== '0' && bVal !== 'false') : false;
        const szEl = rPrNode?.getElementsByTagNameNS(W_NS, 'sz')?.[0];
        const origSz = szEl?.getAttributeNS(W_NS, 'val') || szEl?.getAttribute('w:val') || null;
        const rfEl = rPrNode?.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
        const origEa = rfEl?.getAttributeNS(W_NS, 'eastAsia') || rfEl?.getAttribute('w:eastAsia') || null;
        const origAsc = rfEl?.getAttributeNS(W_NS, 'ascii') || rfEl?.getAttribute('w:ascii') || null;
        const styleSpec = typeof resolveStyleFn === 'function'
          ? resolveStyleFn({ originalBold, origSz, origEa, origAsc })
          : { fontFamily: origEa, asciiFontFamily: origAsc, fontSize: origSz, bold: originalBold };
        for (const seg of segments) {
          const cloneR = doc.createElementNS(W_NS, 'w:r');
          const cloneT = doc.createElementNS(W_NS, 'w:t');
          cloneT.setAttribute('xml:space', 'preserve');
          cloneT.textContent = seg.txt;
          cloneR.appendChild(cloneT);
          setRunStyleNodes(doc, cloneR, styleSpec);
          if (seg.va) {
            let crPr = cloneR.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
            if (!crPr) {
              crPr = doc.createElementNS(W_NS, 'w:rPr');
              cloneR.insertBefore(crPr, cloneR.firstChild);
            }
            const vaEl = doc.createElementNS(W_NS, 'w:vertAlign');
            vaEl.setAttributeNS(W_NS, 'w:val', seg.va);
            crPr.appendChild(vaEl);
          }
          paragraph.insertBefore(cloneR, rNode);
        }
        paragraph.removeChild(rNode);
      }
    }
  }
}

export function applyHeaderFooterLayoutPolicies(supportingXml, headerFooterLayoutPolicy, isEnglish = false) {
  if (!supportingXml || !headerFooterLayoutPolicy) return;
  const rules = Array.isArray(headerFooterLayoutPolicy?.rules)
    ? headerFooterLayoutPolicy.rules
    : (Array.isArray(headerFooterLayoutPolicy) ? headerFooterLayoutPolicy : []);
  if (rules.length === 0) return;
  const langTag = isEnglish ? 'en' : 'zh';
  for (const rule of rules) {
    if (!rule || (rule.language && String(rule.language).toLowerCase() !== langTag)) continue;
    const partRe = rule.partPattern ? new RegExp(rule.partPattern) : null;
    for (const [partName, xmlText] of Object.entries(supportingXml)) {
      if (!xmlText || (partRe && !partRe.test(partName))) continue;
      let nextXml = xmlText;
      if (Array.isArray(rule.matchWidthPairDxa) && rule.matchWidthPairDxa.length === 2 && Array.isArray(rule.targetColumnWidthsDxa) && rule.targetColumnWidthsDxa.length === 2) {
        const [m0, m1] = rule.matchWidthPairDxa.map(String);
        const [t0, t1] = rule.targetColumnWidthsDxa.map(String);
        if (nextXml.includes(m0) && nextXml.includes(m1)) {
          const gridRe = new RegExp(`<w:gridCol\\s+w:w="${m0}"\\s*\\/>\\s*<w:gridCol\\s+w:w="${m1}"\\s*\\/>`, 'g');
          const tcWRe = new RegExp(`(<w:tr\\b[\\s\\S]*?<w:tc\\b[\\s\\S]*?<w:tcW\\s+w:w=")${m0}("[\\s\\S]*?<\\/w:tc>\\s*<w:tc\\b[\\s\\S]*?<w:tcW\\s+w:w=")${m1}(")`, 'g');
          nextXml = nextXml
            .replace(gridRe, `<w:gridCol w:w="${t0}"/><w:gridCol w:w="${t1}"/>`)
            .replace(tcWRe, `$1${t0}$2${t1}$3`);
        }
      }
      if (rule.fontSizeReplaceMap && typeof rule.fontSizeReplaceMap === 'object') {
        for (const [fromSz, toSz] of Object.entries(rule.fontSizeReplaceMap)) {
          const szRe = new RegExp(`(<w:sz(?:Cs)?\\s+w:val=")${String(fromSz).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(")`, 'g');
          nextXml = nextXml.replace(szRe, `$1${String(toSz)}$2`);
        }
      }
      supportingXml[partName] = nextXml;
    }
  }
}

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
  const fbMap = options.typographyFallbacks || options.l1Policy?.typographyFallbacks || null;
  const langFb = fbMap?.[isEn ? 'EN' : 'CN'] || fbMap || null;
  const token = options.typographyProfile
    ? {
        font: options.typographyProfile.fontFamily || langFb?.TABLE_VALUE?.font || null,
        asciiFont: options.typographyProfile.asciiFontFamily || options.typographyProfile.fontFamily || langFb?.TABLE_VALUE?.asciiFont || null,
        sz: options.typographyProfile.valueFontSize ? String(options.typographyProfile.valueFontSize) : (langFb?.TABLE_VALUE?.sz || null)
      }
    : (langFb?.TABLE_VALUE || {});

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

    const targetFont = item.fontFamily || token.font || null;
    const targetAscii = item.asciiFontFamily || item.fontFamily || token.asciiFont || targetFont;
    if (targetFont || targetAscii) {
      const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
      if (targetAscii) {
        rFonts.setAttributeNS(W_NS, 'w:ascii', targetAscii);
        rFonts.setAttributeNS(W_NS, 'w:hAnsi', targetAscii);
        rFonts.setAttributeNS(W_NS, 'w:cs', targetAscii);
      }
      if (targetFont) {
        rFonts.setAttributeNS(W_NS, 'w:eastAsia', targetFont);
      }
      rPr.appendChild(rFonts);
    }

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

    const szVal = item.fontSizePt ? String(Math.round(item.fontSizePt * 2)) : (token.sz ? String(token.sz) : null);
    if (szVal) {
      const sz = doc.createElementNS(W_NS, 'w:sz');
      sz.setAttributeNS(W_NS, 'w:val', szVal);
      rPr.appendChild(sz);

      const szCs = doc.createElementNS(W_NS, 'w:szCs');
      szCs.setAttributeNS(W_NS, 'w:val', szVal);
      rPr.appendChild(szCs);
    }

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


