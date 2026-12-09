import JSZip from 'jszip';
import domainPack from '../packs/msds-chemical-domain-pack.json' with { type: 'json' };
import {
  W_NS,
  A_NS,
  R_NS,
  PKG_REL_NS,
  WP_NS,
  parser,
  serializer,
  DocxEngineError,
  localName,
  directChildren,
  descendants,
  descendantsAny,
  firstChild,
  attr,
  anyAttr,
  boolValue,
  numberValue,
  parseXml,
  parseRunFormat,
  parseParagraph,
  cellRole,
  portableModel,
  extractHeaderFooterData as baseExtractHeaderFooterData,
  normalizeDateString,
  extractAdaptiveRevisionDate as baseExtractAdaptiveRevisionDate,
  updateHeaderFooterData as baseUpdateHeaderFooterData,
  stampDocumentIdentity as baseStampDocumentIdentity,
  loadDocx as baseLoadDocx,
  refreshCellText,
  replaceCellValueContent,
  suppressTrailingDocumentParagraph,
  enableCrossPageBreaksForAllSections,
  transferDrawingToCell,
  transferDrawingNodesToParagraph,
  applyStandardHangingIndent,
  writeCellValue,
  writeCellLabel,
  sequenceMatch,
  healAllTableTopologies,
  renumberRecord as baseRenumberRecord,
  deleteRow as baseDeleteRow,
  restoreSectionToTemplate as baseRestoreSectionToTemplate,
  normalizedSequence,
  classifyLabelTier,
  extractProductModelFromEngine,
  extractModelFromText,
  clearCellValue,
  clearSectionValues,
  enforceTableStandardBorders
} from '../ooxml-io.js';
import {
  suppressOversizedRowHeights,
  formatSection9LabelCell,
  renderFullWidthRow
} from './docx-compat-helpers.js';

const LEGACY_OOXML_DOMAIN_RULES = domainPack?.ooxmlDomainRules || {};

export function extractHeaderFooterData(engine, options = {}) {
  return baseExtractHeaderFooterData(engine, {
    ooxmlDomainRules: LEGACY_OOXML_DOMAIN_RULES,
    ...options
  });
}

export function extractAdaptiveRevisionDate(engine, options = {}) {
  return baseExtractAdaptiveRevisionDate(engine, {
    ooxmlDomainRules: LEGACY_OOXML_DOMAIN_RULES,
    ...options
  });
}

export function updateHeaderFooterData(engine, patch = {}, options = {}) {
  return baseUpdateHeaderFooterData(engine, patch, {
    ooxmlDomainRules: LEGACY_OOXML_DOMAIN_RULES,
    ...options
  });
}

export function stampDocumentIdentity(engine, info = {}, options = {}) {
  return baseStampDocumentIdentity(engine, info, {
    ooxmlDomainRules: LEGACY_OOXML_DOMAIN_RULES,
    ...options
  });
}

export async function loadDocx(source, sourceName = 'document.docx', options = {}) {
  return baseLoadDocx(source, sourceName, {
    ooxmlDomainRules: LEGACY_OOXML_DOMAIN_RULES,
    sectionLabelFormatter: (n) => (n ? `第 ${n} 部分` : '未分类'),
    ...options
  });
}

const LEGACY_RENUMBER_OPTIONS = {
  ooxmlDomainRules: LEGACY_OOXML_DOMAIN_RULES,
  protectedSections: LEGACY_OOXML_DOMAIN_RULES.protectedSectionsForRenumber || [2],
  formatLabelCell: (cell, seqStr, rest, rec) => {
    if (rec?.sectionNumber === 9) {
      const isEnglish = /Appearance/i.test(cell.text) || /Physical/i.test(rec.rows?.[0]?.cells?.[0]?.text || '');
      formatSection9LabelCell(cell, seqStr, rest, isEnglish, {
        noTrailingColonExceptions: LEGACY_OOXML_DOMAIN_RULES.noTrailingColonExceptions
      });
      return true;
    }
    return false;
  }
};

export function renumberRecord(record, options = {}) {
  return baseRenumberRecord(record, {
    ...LEGACY_RENUMBER_OPTIONS,
    ...options
  });
}

export function deleteRow(engine, record, rowIndex, options = {}) {
  return baseDeleteRow(engine, record, rowIndex, {
    ...LEGACY_RENUMBER_OPTIONS,
    ...options
  });
}

export function restoreSectionToTemplate(engine, baselineEngine, sectionIdentifier, options = {}) {
  return baseRestoreSectionToTemplate(engine, baselineEngine, sectionIdentifier, {
    ...LEGACY_RENUMBER_OPTIONS,
    ...options
  });
}

export {
  W_NS,
  A_NS,
  R_NS,
  PKG_REL_NS,
  WP_NS,
  DocxEngineError,
  cellRole,
  portableModel,
  normalizeDateString,
  suppressOversizedRowHeights,
  suppressTrailingDocumentParagraph,
  enableCrossPageBreaksForAllSections,
  transferDrawingToCell,
  transferDrawingNodesToParagraph,
  applyStandardHangingIndent,
  writeCellValue,
  writeCellLabel,
  healAllTableTopologies,
  formatSection9LabelCell,
  renderFullWidthRow,
  normalizedSequence,
  classifyLabelTier,
  extractProductModelFromEngine,
  extractModelFromText,
  clearCellValue,
  clearSectionValues,
  enforceTableStandardBorders
};

function partXmlKey(name) {
  return name.startsWith('/') ? name.slice(1) : name;
}


function createBoldRun(doc, text, isEnglish = false) {
  const r = doc.createElementNS(W_NS, 'w:r');
  const rPr = doc.createElementNS(W_NS, 'w:rPr');
  const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
  if (isEnglish) {
    rFonts.setAttributeNS(W_NS, 'w:ascii', 'Arial');
    rFonts.setAttributeNS(W_NS, 'w:hAnsi', 'Arial');
  } else {
    rFonts.setAttributeNS(W_NS, 'w:ascii', '宋体');
    rFonts.setAttributeNS(W_NS, 'w:hAnsi', '宋体');
    rFonts.setAttributeNS(W_NS, 'w:eastAsia', '宋体');
  }
  rPr.appendChild(rFonts);
  const b = doc.createElementNS(W_NS, 'w:b');
  rPr.appendChild(b);
  const sz = doc.createElementNS(W_NS, 'w:sz');
  sz.setAttributeNS(W_NS, 'w:val', isEnglish ? '19' : '24');
  rPr.appendChild(sz);
  r.appendChild(rPr);
  const t = doc.createElementNS(W_NS, 'w:t');
  t.setAttribute('xml:space', 'preserve');
  t.textContent = text;
  r.appendChild(t);
  return r;
}


function createRegularRun(doc, text, isEnglish = false) {
  const r = doc.createElementNS(W_NS, 'w:r');
  const rPr = doc.createElementNS(W_NS, 'w:rPr');
  const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
  if (isEnglish) {
    rFonts.setAttributeNS(W_NS, 'w:ascii', 'Arial');
    rFonts.setAttributeNS(W_NS, 'w:hAnsi', 'Arial');
  } else {
    rFonts.setAttributeNS(W_NS, 'w:ascii', '宋体');
    rFonts.setAttributeNS(W_NS, 'w:hAnsi', '宋体');
    rFonts.setAttributeNS(W_NS, 'w:eastAsia', '宋体');
  }
  rPr.appendChild(rFonts);
  const b = doc.createElementNS(W_NS, 'w:b');
  b.setAttributeNS(W_NS, 'w:val', '0');
  rPr.appendChild(b);
  const sz = doc.createElementNS(W_NS, 'w:sz');
  sz.setAttributeNS(W_NS, 'w:val', isEnglish ? '19' : '24');
  rPr.appendChild(sz);
  const szCs = doc.createElementNS(W_NS, 'w:szCs');
  szCs.setAttributeNS(W_NS, 'w:val', isEnglish ? '19' : '24');
  rPr.appendChild(szCs);
  r.appendChild(rPr);
  const t = doc.createElementNS(W_NS, 'w:t');
  t.setAttribute('xml:space', 'preserve');
  t.textContent = text;
  r.appendChild(t);
  return r;
}


export function writeStructuredToxicologyCellValue(cell, value, options = {}) {
  if (!cell?.node) return;
  const isEnglish = Boolean(options.isEnglish || /^[A-Za-z0-9\s:;,./()%-]+$/.test(String(value || '').slice(0, 30)));
  let text = String(value || '').trim();
  if (!text) {
    replaceCellValueContent(cell, '', null, true);
    return;
  }

  // 1. 规整换行符：统一 \r\n 为 \n
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');

  // 2. 智能探测试验/研究分界（如：在"对类似产品研究"与紧随的下一个试验标题/测试种类之间，确保存在空行分隔；中英文共用统一规则）
  text = text.replace(/((?:对类似产品(?:的)?(?:毒理学)?研究|Stud(?:y|ies)\s+on\s+(?:a\s+)?similar\s+products?)[.。]?)\s*\n(?!\n)/gi, '$1\n\n');

  // 规整连续空行：最多保留 1 个语义空行
  text = text.replace(/\n\s*\n\s*\n+/g, '\n\n');

  // 3. 拆分为独立的子条目，保留空行分隔标记
  let rawItems = [];
  if (text.includes('\n')) {
    rawItems = text.split('\n').map(l => l.trim());
  } else if (text.includes('；') || text.includes(';')) {
    rawItems = text.split(/[；;]/).map(l => l.trim()).filter(Boolean);
  } else {
    const splitted = text.split(/(?=(?:物种|Species|重复剂量中毒|Repeated dose toxicity)[：:])/i).map(l => l.trim()).filter(Boolean);
    if (splitted.length > 1) {
      rawItems = splitted;
    } else {
      rawItems = [text];
    }
  }

  // 4. 清洗与净化条目，保留空行占位符
  const cleanItems = [];
  let prevWasEmpty = false;
  for (const it of rawItems) {
    if (!it) {
      if (!prevWasEmpty && cleanItems.length > 0) {
        cleanItems.push('');
        prevWasEmpty = true;
      }
      continue;
    }
    let subParts = [it];
    if (it.includes('；') || it.includes(';')) {
      subParts = it.split(/[；;]/).map(p => p.trim()).filter(Boolean);
    }
    for (const part of subParts) {
      const cleaned = part.replace(/^(?:致敏性|Sensitization)[:：\s]*/i, '').trim();
      if (cleaned) {
        cleanItems.push(cleaned);
        prevWasEmpty = false;
      }
    }
  }
  // 剔除末尾多余的空行标记
  while (cleanItems.length > 0 && cleanItems[cleanItems.length - 1] === '') {
    cleanItems.pop();
  }

  const doc = cell.node.ownerDocument;
  const tcPr = cell.node.getElementsByTagNameNS(W_NS, 'tcPr')[0];
  const oldChildren = Array.from(cell.node.childNodes);
  for (const child of oldChildren) {
    if (child !== tcPr) {
      cell.node.removeChild(child);
    }
  }

  for (const itemText of cleanItems) {
    const p = doc.createElementNS(W_NS, 'w:p');
    const pPr = doc.createElementNS(W_NS, 'w:pPr');
    const spacing = doc.createElementNS(W_NS, 'w:spacing');
    if (itemText) {
      spacing.setAttributeNS(W_NS, 'w:line', '300');
      spacing.setAttributeNS(W_NS, 'w:lineRule', 'auto');
    } else {
      // 空白段落高度校准为值规定字号等高：中文 12pt (240 dxa)，英文 9.5pt (190 dxa) (REQ-LH-01)
      spacing.setAttributeNS(W_NS, 'w:before', '0');
      spacing.setAttributeNS(W_NS, 'w:after', '0');
      spacing.setAttributeNS(W_NS, 'w:line', isEnglish ? '190' : '240');
      spacing.setAttributeNS(W_NS, 'w:lineRule', 'exact');
    }
    pPr.appendChild(spacing);
    const ind = doc.createElementNS(W_NS, 'w:ind');
    ind.setAttributeNS(W_NS, 'w:right', '480');
    pPr.appendChild(ind);
    const jc = doc.createElementNS(W_NS, 'w:jc');
    jc.setAttributeNS(W_NS, 'w:val', 'left');
    pPr.appendChild(jc);
    const pRPr = doc.createElementNS(W_NS, 'w:rPr');
    const pSz = doc.createElementNS(W_NS, 'w:sz');
    pSz.setAttributeNS(W_NS, 'w:val', isEnglish ? '19' : '24');
    pRPr.appendChild(pSz);
    const pSzCs = doc.createElementNS(W_NS, 'w:szCs');
    pSzCs.setAttributeNS(W_NS, 'w:val', isEnglish ? '19' : '24');
    pRPr.appendChild(pSzCs);
    pPr.appendChild(pRPr);
    p.appendChild(pPr);

    if (itemText) {
      // 填写值整行全为常规体（Regular，严禁加粗，严格遵守表格二元分类法则与值格字体分离公理 G-29）
      const rVal = createRegularRun(doc, itemText, isEnglish);
      p.appendChild(rVal);
    }

    cell.node.appendChild(p);
  }

  cell.paragraphs = directChildren(cell.node, 'p').map((p) => parseParagraph(p));
  refreshCellText(cell);
}


export function formatSection11PreambleRow(row, text, isEnglish = false, leftIndentTwips = 34) {
  if (!row?.node) return;
  const doc = row.node.ownerDocument;
  const tcs = Array.from(row.node.getElementsByTagNameNS(W_NS, 'tc'));
  if (tcs.length === 0) return;
  for (let i = 1; i < tcs.length; i++) {
    row.node.removeChild(tcs[i]);
  }
  const tc = tcs[0];
  let tcPr = tc.getElementsByTagNameNS(W_NS, 'tcPr')[0];
  if (!tcPr) {
    tcPr = doc.createElementNS(W_NS, 'w:tcPr');
    tc.insertBefore(tcPr, tc.firstChild);
  }
  let gridSpan = tcPr.getElementsByTagNameNS(W_NS, 'w:gridSpan')[0];
  if (!gridSpan) {
    gridSpan = doc.createElementNS(W_NS, 'w:gridSpan');
    tcPr.appendChild(gridSpan);
  }
  gridSpan.setAttributeNS(W_NS, 'w:val', '4');

  let tcW = tcPr.getElementsByTagNameNS(W_NS, 'w:tcW')[0];
  if (!tcW) {
    tcW = doc.createElementNS(W_NS, 'w:tcW');
    tcPr.appendChild(tcW);
  }
  tcW.setAttributeNS(W_NS, 'w:w', '9781');
  tcW.setAttributeNS(W_NS, 'w:type', 'dxa');

  const oldPs = Array.from(tc.getElementsByTagNameNS(W_NS, 'p'));
  for (const p of oldPs) tc.removeChild(p);

  // G-35: 英文版说明行统一采用 9.5pt (sz="19", szCs="19")，中文版维持五号字 12pt (sz="24")
  const targetSz = isEnglish ? '19' : '24';

  const p = doc.createElementNS(W_NS, 'w:p');
  const pPr = doc.createElementNS(W_NS, 'w:pPr');
  const spacing = doc.createElementNS(W_NS, 'w:spacing');
  spacing.setAttributeNS(W_NS, 'w:line', '300');
  spacing.setAttributeNS(W_NS, 'w:lineRule', 'auto');
  pPr.appendChild(spacing);

  if (leftIndentTwips > 0) {
    const ind = doc.createElementNS(W_NS, 'w:ind');
    ind.setAttributeNS(W_NS, 'w:left', String(leftIndentTwips));
    ind.setAttributeNS(W_NS, 'w:leftChars', '16');
    ind.setAttributeNS(W_NS, 'w:right', '480');
    pPr.appendChild(ind);
  }

  const jc = doc.createElementNS(W_NS, 'w:jc');
  jc.setAttributeNS(W_NS, 'w:val', 'left');
  pPr.appendChild(jc);

  const pRPr = doc.createElementNS(W_NS, 'w:rPr');
  const pSz = doc.createElementNS(W_NS, 'w:sz');
  pSz.setAttributeNS(W_NS, 'w:val', targetSz);
  pRPr.appendChild(pSz);
  pPr.appendChild(pRPr);
  p.appendChild(pPr);

  const r = doc.createElementNS(W_NS, 'w:r');
  const rPr = doc.createElementNS(W_NS, 'w:rPr');
  const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
  if (isEnglish) {
    rFonts.setAttributeNS(W_NS, 'w:ascii', 'Arial');
    rFonts.setAttributeNS(W_NS, 'w:hAnsi', 'Arial');
    rFonts.setAttributeNS(W_NS, 'w:cs', 'Arial');
  } else {
    rFonts.setAttributeNS(W_NS, 'w:ascii', '宋体');
    rFonts.setAttributeNS(W_NS, 'w:hAnsi', '宋体');
    rFonts.setAttributeNS(W_NS, 'w:eastAsia', '宋体');
    rFonts.setAttributeNS(W_NS, 'w:cs', '宋体');
  }
  rPr.appendChild(rFonts);
  const b = doc.createElementNS(W_NS, 'w:b');
  b.setAttributeNS(W_NS, 'w:val', '0');
  rPr.appendChild(b);
  const sz = doc.createElementNS(W_NS, 'w:sz');
  sz.setAttributeNS(W_NS, 'w:val', targetSz);
  rPr.appendChild(sz);
  const szCs = doc.createElementNS(W_NS, 'w:szCs');
  szCs.setAttributeNS(W_NS, 'w:val', targetSz);
  rPr.appendChild(szCs);
  r.appendChild(rPr);

  const t = doc.createElementNS(W_NS, 'w:t');
  t.setAttribute('xml:space', 'preserve');
  t.textContent = text;
  r.appendChild(t);
  p.appendChild(r);

  tc.appendChild(p);
  if (row.cells && row.cells.length > 0) {
    row.cells[0].text = text;
    row.cells[0].node = tc;
    row.cells.length = 1;
  }
}

/**
 * G-35: 英文版表格说明行与前言行字号统一赋值器 (除 Section 2 外均一化为 9.5pt sz="19")
 */

export function setCellPreambleTypography(cell, isEnglish = false) {
  if (!cell?.node) return;
  const targetSz = isEnglish ? '19' : '24';

  const allSz = Array.from(cell.node.getElementsByTagName('w:sz'));
  for (const s of allSz) {
    s.setAttribute('w:val', targetSz);
  }
  const allSzCs = Array.from(cell.node.getElementsByTagName('w:szCs'));
  for (const s of allSzCs) {
    s.setAttribute('w:val', targetSz);
  }
}


export function harmonizeTableLabels(engine) {
  if (!engine?.documentXml) return;
  const isEn = /Identification|SECTION|Composition/i.test(engine.records?.[0]?.title || '')
    || engine.records?.some((r) => /IDENTIFICATION/i.test(r.title || ''));

  const tables = Array.from(engine.documentXml.getElementsByTagNameNS(W_NS, 'tbl'));
  for (const tbl of tables) {
    const rows = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
    for (let rIdx = 1; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const cells = Array.from(row.getElementsByTagNameNS(W_NS, 'tc'));
      if (cells.length === 0) continue;

      const labelCell = cells[0];
      const ps = Array.from(labelCell.getElementsByTagNameNS(W_NS, 'p'));
      if (ps.length === 0) continue;

      let fullText = '';
      const pTexts = [];
      for (const p of ps) {
        const textNodes = Array.from(p.getElementsByTagNameNS(W_NS, 't'));
        let pText = textNodes.map((t) => t.textContent || '').join('').trim();
        if (pText) pTexts.push(pText);
      }

      if (pTexts.length === 0) continue;

      if (pTexts.length > 1) {
        fullText = pTexts.reduce((acc, cur) => {
          if (!acc) return cur;
          if (/[a-zA-Z0-9]$/.test(acc) && /^[a-zA-Z0-9]/.test(cur)) {
            return `${acc} ${cur}`;
          }
          return `${acc} ${cur}`;
        }, '');
      } else {
        fullText = pTexts[0];
      }

      fullText = fullText.replace(/\s+/g, ' ').trim();

      const seqMatch = fullText.match(/^(\d+(?:\.\d+)+)(?:\s+|[：:])*(.*)$/);
      if (seqMatch || ps.length > 1) {
        const primaryP = ps[0];
        for (let i = 1; i < ps.length; i++) {
          labelCell.removeChild(ps[i]);
        }

        const existingRuns = Array.from(primaryP.getElementsByTagNameNS(W_NS, 'r'));
        existingRuns.forEach((r) => primaryP.removeChild(r));

        let pPr = primaryP.getElementsByTagNameNS(W_NS, 'pPr')[0];
        if (!pPr) {
          pPr = primaryP.ownerDocument.createElementNS(W_NS, 'w:pPr');
          primaryP.insertBefore(pPr, primaryP.firstChild);
        }

        // 物理清除任何继承的自动编号属性 (numPr)，杜绝 Word/WPS 动态编号与静态序号双重渲染 (REQ-S3-DUP-PURGE)
  const existingNumPrs = Array.from(pPr.getElementsByTagNameNS(W_NS, 'numPr'));
  existingNumPrs.forEach(node => pPr.removeChild(node));
  const localNumPrs = Array.from(pPr.getElementsByTagName('numPr'));
  localNumPrs.forEach(node => pPr.removeChild(node));

  const existingInds = Array.from(pPr.getElementsByTagNameNS(W_NS, 'ind'));
        existingInds.forEach((n) => pPr.removeChild(n));
        const ind = primaryP.ownerDocument.createElementNS(W_NS, 'w:ind');
        ind.setAttributeNS(W_NS, 'w:left', '457');
        ind.setAttributeNS(W_NS, 'w:hanging', '457');
        pPr.appendChild(ind);

        const existingTabs = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
        existingTabs.forEach((n) => pPr.removeChild(n));
        const tabs = primaryP.ownerDocument.createElementNS(W_NS, 'w:tabs');
        const tab = primaryP.ownerDocument.createElementNS(W_NS, 'w:tab');
        tab.setAttributeNS(W_NS, 'w:val', 'left');
        tab.setAttributeNS(W_NS, 'w:pos', '459');
        tabs.appendChild(tab);
        pPr.appendChild(tabs);

        if (seqMatch) {
          const numStr = seqMatch[1];
          let labelBody = seqMatch[2].trim();
          if (isEn && !labelBody.endsWith(':') && !labelBody.endsWith('?')) {
            labelBody += ':';
          } else if (!isEn && !labelBody.endsWith('：') && !labelBody.endsWith('?') && !labelBody.includes('其他危害')) {
            labelBody += '：';
          }

          // 1. 编号 Run: Times New Roman, 10.5pt (sz=21), Bold (b=1)
          const runNum = primaryP.ownerDocument.createElementNS(W_NS, 'w:r');
          const rPrNum = primaryP.ownerDocument.createElementNS(W_NS, 'w:rPr');
          const rFontsNum = primaryP.ownerDocument.createElementNS(W_NS, 'w:rFonts');
          rFontsNum.setAttributeNS(W_NS, 'w:ascii', 'Times New Roman');
          rFontsNum.setAttributeNS(W_NS, 'w:hAnsi', 'Times New Roman');
          rFontsNum.setAttributeNS(W_NS, 'w:eastAsia', isEn ? 'Times New Roman' : '宋体');
          rPrNum.appendChild(rFontsNum);
          const bNum = primaryP.ownerDocument.createElementNS(W_NS, 'w:b');
          rPrNum.appendChild(bNum);
          const szNum = primaryP.ownerDocument.createElementNS(W_NS, 'w:sz');
          szNum.setAttributeNS(W_NS, 'w:val', '21');
          rPrNum.appendChild(szNum);
          const szCsNum = primaryP.ownerDocument.createElementNS(W_NS, 'w:szCs');
          szCsNum.setAttributeNS(W_NS, 'w:val', '21');
          rPrNum.appendChild(szCsNum);
          runNum.appendChild(rPrNum);

          const tNum = primaryP.ownerDocument.createElementNS(W_NS, 'w:t');
          tNum.textContent = numStr;
          runNum.appendChild(tNum);
          const tabNode = primaryP.ownerDocument.createElementNS(W_NS, 'w:tab');
          runNum.appendChild(tabNode);
          primaryP.appendChild(runNum);

          // 2. 标签文本 Run: Arial (EN) / 黑体 (CN), 12pt (sz=24), Bold (b=1)
          const runBody = primaryP.ownerDocument.createElementNS(W_NS, 'w:r');
          const rPrBody = primaryP.ownerDocument.createElementNS(W_NS, 'w:rPr');
          const rFontsBody = primaryP.ownerDocument.createElementNS(W_NS, 'w:rFonts');
          const bodyFont = isEn ? 'Arial' : '黑体';
          rFontsBody.setAttributeNS(W_NS, 'w:ascii', bodyFont);
          rFontsBody.setAttributeNS(W_NS, 'w:hAnsi', bodyFont);
          rFontsBody.setAttributeNS(W_NS, 'w:eastAsia', bodyFont);
          rPrBody.appendChild(rFontsBody);
          const bBody = primaryP.ownerDocument.createElementNS(W_NS, 'w:b');
          rPrBody.appendChild(bBody);
          const szBody = primaryP.ownerDocument.createElementNS(W_NS, 'w:sz');
          szBody.setAttributeNS(W_NS, 'w:val', '24');
          rPrBody.appendChild(szBody);
          const szCsBody = primaryP.ownerDocument.createElementNS(W_NS, 'w:szCs');
          szCsBody.setAttributeNS(W_NS, 'w:val', '24');
          rPrBody.appendChild(szCsBody);
          runBody.appendChild(rPrBody);

          const tBody = primaryP.ownerDocument.createElementNS(W_NS, 'w:t');
          tBody.textContent = labelBody;
          runBody.appendChild(tBody);
          primaryP.appendChild(runBody);
        } else {
          const run = primaryP.ownerDocument.createElementNS(W_NS, 'w:r');
          const rPr = primaryP.ownerDocument.createElementNS(W_NS, 'w:rPr');
          const rFonts = primaryP.ownerDocument.createElementNS(W_NS, 'w:rFonts');
          const bodyFont = isEn ? 'Arial' : '黑体';
          rFonts.setAttributeNS(W_NS, 'w:ascii', bodyFont);
          rFonts.setAttributeNS(W_NS, 'w:hAnsi', bodyFont);
          rFonts.setAttributeNS(W_NS, 'w:eastAsia', bodyFont);
          rPr.appendChild(rFonts);
          const b = primaryP.ownerDocument.createElementNS(W_NS, 'w:b');
          rPr.appendChild(b);
          const sz = primaryP.ownerDocument.createElementNS(W_NS, 'w:sz');
          sz.setAttributeNS(W_NS, 'w:val', '24');
          rPr.appendChild(sz);
          run.appendChild(rPr);
          const t = primaryP.ownerDocument.createElementNS(W_NS, 'w:t');
          t.textContent = fullText;
          run.appendChild(t);
          primaryP.appendChild(run);
        }
      }
    }
  }
}

/**
 * 消除底模中遗留的 26pt (sz=52) 等异常超大字号，防止空行或空格撑爆行高
 */

export function setCellAlignment(cell, align = 'center') {
  if (!cell?.node) return;
  const ps = cell.node.getElementsByTagNameNS(W_NS, 'p');
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    let pPr = firstChild(p, 'pPr');
    if (!pPr) {
      pPr = cell.node.ownerDocument.createElementNS(W_NS, 'w:pPr');
      p.insertBefore(pPr, p.firstChild);
    }
    let jc = firstChild(pPr, 'jc');
    if (!jc) {
      jc = cell.node.ownerDocument.createElementNS(W_NS, 'w:jc');
      pPr.appendChild(jc);
    }
    jc.setAttributeNS(W_NS, 'w:val', align);
  }
  cell.align = align;
  if (cell.paragraphs) {
    for (const para of cell.paragraphs) {
      if (!para.format) para.format = {};
      para.format.alignment = align;
    }
  }
}


export function normalizeRowGeometry(row, options = {}) {
  if (!row?.node || !Array.isArray(row.cells) || row.cells.length === 0) return;
  const secNum = row.record?.sectionNumber;

  // 1. 彻底清除所有单元格上的悬空 vMerge（若无后续行进行纵向合并，剥除 vMerge="restart" / "continue"）
  for (const cell of row.cells) {
    if (!cell?.node) continue;
    const vmNodes = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'vMerge'));
    vmNodes.forEach((n) => n.parentNode?.removeChild(n));
    const localVmNodes = Array.from(cell.node.getElementsByTagName('vMerge'));
    localVmNodes.forEach((n) => n.parentNode?.removeChild(n));
  }

  // 2. 当行被收敛为标准双列（Label + Value）时，实施网格宽度与跨列自愈
  if (row.cells.length === 2) {
    const cell0 = row.cells[0];
    const cell1 = row.cells[1];

    if (secNum === 11 || options.isSection11 || /生殖毒性|Reproductive/i.test(cell0?.text || '')) {
      // Section 11 标准双列定义：Cell 0 宽 3519 dxa，Cell 1 宽 6262 dxa 且跨 3 列 (gridSpan="3")
      if (cell0?.node) {
        let tcPr0 = cell0.node.getElementsByTagNameNS(W_NS, 'tcPr')[0] || cell0.node.querySelector('tcPr');
        if (!tcPr0) {
          tcPr0 = cell0.node.ownerDocument.createElementNS(W_NS, 'w:tcPr');
          cell0.node.insertBefore(tcPr0, cell0.node.firstChild);
        }
        let tcW0 = tcPr0.getElementsByTagNameNS(W_NS, 'tcW')[0] || tcPr0.querySelector('tcW');
        if (!tcW0) {
          tcW0 = cell0.node.ownerDocument.createElementNS(W_NS, 'w:tcW');
          tcPr0.appendChild(tcW0);
        }
        tcW0.setAttributeNS(W_NS, 'w:w', '3519');
        tcW0.setAttributeNS(W_NS, 'w:type', 'dxa');
      }

      if (cell1?.node) {
        let tcPr1 = cell1.node.getElementsByTagNameNS(W_NS, 'tcPr')[0] || cell1.node.querySelector('tcPr');
        if (!tcPr1) {
          tcPr1 = cell1.node.ownerDocument.createElementNS(W_NS, 'w:tcPr');
          cell1.node.insertBefore(tcPr1, cell1.node.firstChild);
        }

        // 补齐宽度为 6262 dxa，与全表其他双列行 100% 齐平
        let tcW1 = tcPr1.getElementsByTagNameNS(W_NS, 'tcW')[0] || tcPr1.querySelector('tcW');
        if (!tcW1) {
          tcW1 = cell1.node.ownerDocument.createElementNS(W_NS, 'w:tcW');
          tcPr1.appendChild(tcW1);
        }
        tcW1.setAttributeNS(W_NS, 'w:w', '6262');
        tcW1.setAttributeNS(W_NS, 'w:type', 'dxa');

        // 补齐 gridSpan="3"
        let gridSpan1 = tcPr1.getElementsByTagNameNS(W_NS, 'gridSpan')[0] || tcPr1.querySelector('gridSpan');
        if (!gridSpan1) {
          gridSpan1 = cell1.node.ownerDocument.createElementNS(W_NS, 'w:gridSpan');
          tcPr1.appendChild(gridSpan1);
        }
        gridSpan1.setAttributeNS(W_NS, 'w:val', '3');
      }
    }
  }
}


export function removeCellFromRow(row, cellIndex) {
  if (!row?.node || cellIndex < 0 || cellIndex >= row.cells.length) return false;
  const targetCell = row.cells[cellIndex];
  if (targetCell?.node && targetCell.node.parentNode) {
    targetCell.node.parentNode.removeChild(targetCell.node);
  }
  row.cells.splice(cellIndex, 1);
  // 删列后自动执行几何拓扑与跨列自愈
  normalizeRowGeometry(row);
  return true;
}


/**
 * 规整表格行为标准纯净的双列结构 (消除底模继承的 vMerge、多余单元格或列宽漂移)
 */

export function normalizeTwoColumnRow(rowNode, w0 = 2800, w1 = 6981) {
  let cNodes = Array.from(rowNode.getElementsByTagNameNS(W_NS, 'tc'));
  while (cNodes.length > 2) {
    rowNode.removeChild(cNodes[cNodes.length - 1]);
    cNodes = Array.from(rowNode.getElementsByTagNameNS(W_NS, 'tc'));
  }
  while (cNodes.length < 2) {
    const newTc = rowNode.ownerDocument.createElementNS(W_NS, 'w:tc');
    const newP = rowNode.ownerDocument.createElementNS(W_NS, 'w:p');
    newTc.appendChild(newP);
    rowNode.appendChild(newTc);
    cNodes = Array.from(rowNode.getElementsByTagNameNS(W_NS, 'tc'));
  }
  [w0, w1].forEach((wVal, idx) => {
    const tc = cNodes[idx];
    let tcPr = tc.getElementsByTagNameNS(W_NS, 'tcPr')[0];
    if (!tcPr) {
      tcPr = rowNode.ownerDocument.createElementNS(W_NS, 'w:tcPr');
      tc.insertBefore(tcPr, tc.firstChild);
    }
    const span = tcPr.getElementsByTagNameNS(W_NS, 'gridSpan')[0];
    if (span) tcPr.removeChild(span);

    const vMerge = tcPr.getElementsByTagNameNS(W_NS, 'vMerge')[0];
    if (vMerge) tcPr.removeChild(vMerge);

    let tcW = tcPr.getElementsByTagNameNS(W_NS, 'w:tcW')[0];
    if (!tcW) {
      tcW = rowNode.ownerDocument.createElementNS(W_NS, 'w:tcW');
      tcPr.appendChild(tcW);
    }
    tcW.setAttributeNS(W_NS, 'w:w', String(wVal));
    tcW.setAttributeNS(W_NS, 'w:type', 'dxa');
  });
}

/**
 * 中文毒理学标签英译映射表 (严格遵循法定 GHS 术语与主审计断言)
 */

export function mapToxicologyLabelToEnglish(cnLabel) {
  const clean = cnLabel.replace(/^\s*11\.\d+\s*/, '').replace(/[:：]$/, '').trim();
  if (/经口/i.test(clean)) return 'Acute toxicity, oral';
  if (/经皮/i.test(clean)) return 'Acute toxicity, dermal';
  if (/吸入/i.test(clean) && !/危害|危险/i.test(clean)) return 'Acute toxicity, inhalation';
  if (/急性毒性/i.test(clean)) return 'Acute toxicity';
  if (/主要皮肤刺激|原发性皮肤刺激|皮肤刺激/i.test(clean)) return 'Primary skin irritation';
  if (/主要粘膜刺激|主要眼睛刺激|原发性粘膜刺激|眼睛刺激/i.test(clean)) return 'Primary mucosal irritation';
  if (/致敏/i.test(clean)) return 'Respiratory or skin sensitization';
  if (/亚急性/i.test(clean)) return 'Subacute, subchronic and prolonged toxicity';
  if (/致癌/i.test(clean)) return 'Carcinogenicity';
  if (/生育力/i.test(clean)) return 'Reproductive toxicity - fertility';
  if (/致畸/i.test(clean)) return 'Reproductive toxicity - teratogenicity';
  if (/生殖毒性/i.test(clean)) return 'Reproductive toxicity';
  if (/体外/i.test(clean)) return 'Germ cell mutagenicity (in vitro)';
  if (/体内/i.test(clean)) return 'Germ cell mutagenicity (in vivo)';
  if (/致突变|遗传毒性/i.test(clean)) return 'Germ cell mutagenicity';
  if (/一次性接触/i.test(clean)) return 'Specific target organ toxicity (single exposure)';
  if (/重复性接触|反复接触/i.test(clean)) return 'Specific target organ toxicity (repeated exposure)';
  if (/吸入危/i.test(clean)) return 'Aspiration hazard';
  if (/CMR/i.test(clean)) return 'CMR assessment';
  if (/附加信息|其它信息/i.test(clean)) return 'Additional information';
  return clean;
}

/**
 * 格式化 Section 11 标签单元格 (统一 9.1 外观黄金基准 420/420、激光垂直对齐、字号、加粗)
 */

export function formatSection11LabelCell(cell, numberStr, labelText, isEnglish = false, customIndent = null) {
  if (!cell?.node) return;
  // 4 位数扩展层级专属标尺：560 dxa 悬挂缩进 + <w:tab/> 激光垂直对齐与舒适呼吸间距 (REQ-TIER-4DIGIT-SPACING-ALIGN)
  // 动态自适应标尺：纯数字位数 >= 4 (如 11.10) 为 560 dxa，<= 3 (如 11.1~11.9) 为 420 dxa (REQ-DYNAMIC-ALIGN-01)
  const digitsOnly = (numberStr || '').replace(/\D/g, '');
  const indent = customIndent || (digitsOnly.length >= 4 ? '560' : '420');
  applyStandardHangingIndent(cell, indent, indent);
  const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
  if (ps.length === 0) return;
  const p = ps[0];
  const pNumPrs = Array.from(p.getElementsByTagNameNS(W_NS, 'numPr'));
  pNumPrs.forEach(n => n.parentNode?.removeChild(n));
  for (let i = 1; i < ps.length; i++) {
    ps[i].parentNode?.removeChild(ps[i]);
  }
  Array.from(p.getElementsByTagNameNS(W_NS, 'r')).forEach(r => p.removeChild(r));

  let cleanLabel = labelText.trim();
  if (isEnglish) {
    cleanLabel = cleanLabel.replace(/：/g, ':');
    if (!cleanLabel.endsWith(':')) cleanLabel += ':';
  } else {
    cleanLabel = cleanLabel.replace(/:/g, '：');
    if (!cleanLabel.endsWith('：')) cleanLabel += '：';
  }

  // Run 1: 序号 Run + <w:tab/>
  const r1 = p.ownerDocument.createElementNS(W_NS, 'w:r');
  const rPr1 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
  const rFonts1 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
  rFonts1.setAttributeNS(W_NS, 'w:ascii', isEnglish ? 'Arial' : 'Times New Roman');
  rFonts1.setAttributeNS(W_NS, 'w:hAnsi', isEnglish ? 'Arial' : 'Times New Roman');
  rFonts1.setAttributeNS(W_NS, 'w:eastAsia', isEnglish ? 'Arial' : '宋体');
  rFonts1.setAttributeNS(W_NS, 'w:cs', isEnglish ? 'Arial' : 'Times New Roman');
  rPr1.appendChild(rFonts1);
  const b1 = p.ownerDocument.createElementNS(W_NS, 'w:b');
  rPr1.appendChild(b1);
  const seqSz = !isEnglish ? '21' : '19';
  const sz1 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
  sz1.setAttributeNS(W_NS, 'w:val', seqSz);
  rPr1.appendChild(sz1);
  const szCs1 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
  szCs1.setAttributeNS(W_NS, 'w:val', seqSz);
  rPr1.appendChild(szCs1);
  const bCs1 = p.ownerDocument.createElementNS(W_NS, 'w:bCs');
  rPr1.appendChild(bCs1);
  r1.appendChild(rPr1);

  const t1 = p.ownerDocument.createElementNS(W_NS, 'w:t');
  t1.textContent = numberStr;
  r1.appendChild(t1);
  const tab = p.ownerDocument.createElementNS(W_NS, 'w:tab');
  r1.appendChild(tab);
  p.appendChild(r1);

  // Run 2: 标签 Run
  const r2 = p.ownerDocument.createElementNS(W_NS, 'w:r');
  const rPr2 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
  const rFonts2 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
  rFonts2.setAttributeNS(W_NS, 'w:ascii', isEnglish ? 'Arial' : 'Times New Roman');
  rFonts2.setAttributeNS(W_NS, 'w:hAnsi', isEnglish ? 'Arial' : 'Times New Roman');
  rFonts2.setAttributeNS(W_NS, 'w:eastAsia', isEnglish ? 'Arial' : '宋体');
  rFonts2.setAttributeNS(W_NS, 'w:cs', isEnglish ? 'Arial' : 'Times New Roman');
  rPr2.appendChild(rFonts2);
  const b2 = p.ownerDocument.createElementNS(W_NS, 'w:b');
  rPr2.appendChild(b2);
  const targetLblSz = isEnglish ? '19' : '24';
  const sz2 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
  sz2.setAttributeNS(W_NS, 'w:val', targetLblSz);
  rPr2.appendChild(sz2);
  const szCs2 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
  szCs2.setAttributeNS(W_NS, 'w:val', targetLblSz);
  rPr2.appendChild(szCs2);
  r2.appendChild(rPr2);

  const t2 = p.ownerDocument.createElementNS(W_NS, 'w:t');
  t2.textContent = cleanLabel;
  r2.appendChild(t2);
  p.appendChild(r2);
}

/**
 * 格式化 Section 14 标签单元格 (统一 9.1 外观黄金基准 420/420、加粗、法定字号)
 */

export function formatSection14LabelCell(cell, numberStr, labelText, isEnglish = false) {
  if (!cell?.node) return;
  const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
  if (ps.length === 0) return;
  const p = ps[0];
  const pNumPrs = Array.from(p.getElementsByTagNameNS(W_NS, 'numPr'));
  pNumPrs.forEach(n => n.parentNode?.removeChild(n));
  for (let i = 1; i < ps.length; i++) {
    ps[i].parentNode?.removeChild(ps[i]);
  }
  Array.from(p.getElementsByTagNameNS(W_NS, 'r')).forEach(r => p.removeChild(r));

  if (!numberStr) {
    // 子标签无序号形态 (如 附加信息：)：左缩进 420 dxa 纯净对齐父标签文字起笔线
    const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
    if (pPr) {
      let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')[0];
      if (!ind) {
        ind = p.ownerDocument.createElementNS(W_NS, 'w:ind');
        pPr.appendChild(ind);
      }
      ind.setAttributeNS(W_NS, 'w:left', '420');
      ind.removeAttributeNS(W_NS, 'w:hanging');
      ind.removeAttributeNS(W_NS, 'w:firstLine');
    }
  } else {
    // 9.1 外观黄金几何标尺：420 dxa 悬挂缩进 + <w:tab/> 激光垂直对齐 (REQ-GOLDEN-ANCHOR)
    applyStandardHangingIndent(cell, '420', '420');
  }

  const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
  if (pPr) {
    let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
    if (!jc) {
      jc = p.ownerDocument.createElementNS(W_NS, 'w:jc');
      pPr.appendChild(jc);
    }
    jc.setAttributeNS(W_NS, 'w:val', 'left');
  }

  let cleanLabel = labelText.trim();
  if (isEnglish) {
    cleanLabel = cleanLabel.replace(/：/g, ':');
    if (!cleanLabel.endsWith(':')) cleanLabel += ':';
  } else {
    cleanLabel = cleanLabel.replace(/:/g, '：');
    if (!cleanLabel.endsWith('：')) cleanLabel += '：';
  }

  // Run 1: 序号 Run + <w:tab/> (仅当存在序号时添加)
  if (numberStr) {
    const r1 = p.ownerDocument.createElementNS(W_NS, 'w:r');
    const rPr1 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
    const rFonts1 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
    rFonts1.setAttributeNS(W_NS, 'w:ascii', isEnglish ? 'Arial' : 'Times New Roman');
    rFonts1.setAttributeNS(W_NS, 'w:hAnsi', isEnglish ? 'Arial' : 'Times New Roman');
    rFonts1.setAttributeNS(W_NS, 'w:eastAsia', isEnglish ? 'Arial' : '宋体');
    rFonts1.setAttributeNS(W_NS, 'w:cs', isEnglish ? 'Arial' : 'Times New Roman');
    rPr1.appendChild(rFonts1);
    const b1 = p.ownerDocument.createElementNS(W_NS, 'w:b');
    rPr1.appendChild(b1);
    const seqSz = !isEnglish ? (numberStr.length >= 5 ? '19' : '21') : '19';
    const sz1 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
    sz1.setAttributeNS(W_NS, 'w:val', seqSz);
    rPr1.appendChild(sz1);
    const szCs1 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
    szCs1.setAttributeNS(W_NS, 'w:val', seqSz);
    rPr1.appendChild(szCs1);
    const bCs1 = p.ownerDocument.createElementNS(W_NS, 'w:bCs');
    rPr1.appendChild(bCs1);
    r1.appendChild(rPr1);

    const t1 = p.ownerDocument.createElementNS(W_NS, 'w:t');
    t1.textContent = numberStr;
    r1.appendChild(t1);
    const tab = p.ownerDocument.createElementNS(W_NS, 'w:tab');
    r1.appendChild(tab);
    p.appendChild(r1);
  }

  // Run 2: 标签 Run
  const r2 = p.ownerDocument.createElementNS(W_NS, 'w:r');
  const rPr2 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
  const rFonts2 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
  rFonts2.setAttributeNS(W_NS, 'w:ascii', isEnglish ? 'Arial' : 'Times New Roman');
  rFonts2.setAttributeNS(W_NS, 'w:hAnsi', isEnglish ? 'Arial' : 'Times New Roman');
  rFonts2.setAttributeNS(W_NS, 'w:eastAsia', isEnglish ? 'Arial' : '宋体');
  rFonts2.setAttributeNS(W_NS, 'w:cs', isEnglish ? 'Arial' : 'Times New Roman');
  rPr2.appendChild(rFonts2);
  const b2 = p.ownerDocument.createElementNS(W_NS, 'w:b');
  rPr2.appendChild(b2);
  const targetLblSz = isEnglish ? '19' : '24';
  const sz2 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
  sz2.setAttributeNS(W_NS, 'w:val', targetLblSz);
  rPr2.appendChild(sz2);
  const szCs2 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
  szCs2.setAttributeNS(W_NS, 'w:val', targetLblSz);
  rPr2.appendChild(szCs2);
  r2.appendChild(rPr2);

  const t2 = p.ownerDocument.createElementNS(W_NS, 'w:t');
  t2.textContent = cleanLabel;
  r2.appendChild(t2);
  p.appendChild(r2);
}

/**
 * 从源文件中 1:1 物理提取所有毒理学终点 (自适应多行表格与叙述性通栏单单元格)
 */
/**
 * 全局数据归类科学纠偏 (REQ-LH-02):
 * 识别误归类至急性经口毒性中的吸入毒性实测数据 (如乙醇 LC50 吸入测试)，
 * 科学分流剥离并追加合并至 11.3 急性毒性，吸入
 */

function applyInhalationReclassification(endpoints) {
  if (!Array.isArray(endpoints)) return;
  const oralEp = endpoints.find(e => e.key === 'acute_oral' || /急性毒性.*经口|经口/i.test(e.cnLabel));
  const inhEp = endpoints.find(e => e.key === 'acute_inhalation' || /急性毒性.*吸入|吸入/i.test(e.cnLabel));

  if (oralEp && inhEp && oralEp.content) {
    // 探测是否含有 LC50 吸入测试数据块及紧随的方法/导则说明 (REQ-LH-02)
    const inhBlockRegex = /(?:\n\s*)?((?:LC50|半数致死浓度)\s*[（(]?\s*吸入[^\n]*(?:\n\s*(?:[(（]OECD[^\n]+|方法[^\n]+|Method[^\n]+))?)/i;
    const match = oralEp.content.match(inhBlockRegex);
    if (match && match[1]) {
      const extractedInhData = match[1].trim();
      oralEp.content = oralEp.content.replace(match[0], '').trim();

      const componentNameMatch = oralEp.content.match(/(乙醇|Ethanol)/i);
      const componentHeader = componentNameMatch ? `${componentNameMatch[1]}\n` : '';

      if (inhEp.content) {
        inhEp.content = `${inhEp.content.trim()}\n\n${componentHeader}${extractedInhData}`.trim();
      } else {
        inhEp.content = `${componentHeader}${extractedInhData}`.trim();
      }
    }
  }
}


export function extractToxicologicalEndpointsFromSource(srcEngine) {
  const s11Src = srcEngine?.records?.find(r => r.sectionNumber === 11 && r.rows);
  const s11Recs = srcEngine?.records?.filter(r => r.sectionNumber === 11) || [];
  if (!s11Src && s11Recs.length === 0) return [];

  // 1. 若源文件为标准多行表格 (行数 >= 4 且有独立端点行，且具有多列键值结构)
  const isMultiRowEndpointTable = s11Src && s11Src.rows && s11Src.rows.length >= 4 &&
    s11Src.rows.slice(3).some(r => r.cells && r.cells.length >= 2 && (r.cells[0]?.text || '').trim() !== (r.cells[r.cells.length - 1]?.text || '').trim());

  if (isMultiRowEndpointTable) {
    const endpoints = [];
    for (let rIdx = 3; rIdx < s11Src.rows.length; rIdx++) {
      const row = s11Src.rows[rIdx];
      if (!row.cells || row.cells.length < 2) continue;
      const rawLbl = (row.cells[0]?.text || '').trim();
      const rawVal = (row.cells[row.cells.length - 1]?.text || '').trim();
      if (!rawLbl) continue;
      const cleanLbl = rawLbl.replace(/^\s*11\.\d+\s*/, '').replace(/[:：]$/, '');
      endpoints.push({
        cnLabel: cleanLbl,
        enLabel: mapToxicologyLabelToEnglish(cleanLbl),
        content: rawVal
      });
    }
    if (endpoints.length > 0) {
      applyInhalationReclassification(endpoints);
      return endpoints;
    }
  }

  // 2. 若源文件为叙述性单单元格大文本块或纯段落记录 (kind === 'text')
  let rawText = '';
  if (s11Src && s11Src.rows) {
    rawText = s11Src.rows.map(r => r.cells.map(c => c.text).join('\n')).join('\n');
  } else {
    rawText = s11Recs.map(r => r.text || '').join('\n');
  }

  const endpointDefs = [
    { key: 'acute_oral', cnLabel: '急性毒性，经口', enLabel: 'Acute toxicity, oral', match: /(?:^|\n)\s*(?:11\.\d+\s*)?(?:急性毒性[：:，, ]*(?:经口)?|经口毒性)[：:]?/i },
    { key: 'acute_dermal', cnLabel: '急性毒性，经皮', enLabel: 'Acute toxicity, dermal', match: /(?:^|\n)\s*(?:11\.\d+\s*)?(?:急性毒性[：:，, ]*经皮|经皮毒性)[：:]?/i },
    { key: 'acute_inhalation', cnLabel: '急性毒性，吸入', enLabel: 'Acute toxicity, inhalation', match: /(?:^|\n)\s*(?:11\.\d+\s*)?(?:急性毒性[：:，, ]*吸入|吸入毒性)[：:]?/i },
    { key: 'skin_irritation', cnLabel: '主要皮肤刺激性', enLabel: 'Primary skin irritation', match: /(?:^|\n)\s*(?:11\.\d+\s*)?(?:原发性皮肤刺激|主要皮肤刺激性?|皮肤刺激)[：:]?/i },
    { key: 'eye_irritation', cnLabel: '主要粘膜刺激性', enLabel: 'Primary mucosal irritation', match: /(?:^|\n)\s*(?:11\.\d+\s*)?(?:原发性粘膜刺激|主要(?:粘膜|眼睛)刺激性?|眼睛刺激)[：:]?/i },
    { key: 'sensitization', cnLabel: '致敏性', enLabel: 'Respiratory or skin sensitization', match: /(?:^|\n)\s*(?:11\.\d+\s*)?(?:致敏性|皮肤致敏性|呼吸道或皮肤致敏)[：:]?/i },
    { key: 'mutagenicity', cnLabel: '致突变性', enLabel: 'Germ cell mutagenicity', match: /(?:^|\n)\s*(?:11\.\d+\s*)?(?:致突变性|生殖细胞致突变性)[：:]?/i },
    { key: 'carcinogenicity', cnLabel: '致癌性', enLabel: 'Carcinogenicity', match: /(?:^|\n)\s*(?:11\.\d+\s*)?(?:致癌性(?:\/生殖毒性)?)(?!\s*[:：]\s*无数据资料)[：:]?/i },
    { key: 'repro_fertility', cnLabel: '生殖毒性/生育力', enLabel: 'Reproductive toxicity - fertility', match: /(?:^|\n)\s*(?:11\.\d+\s*)?生殖毒性[\/／]生育力[：:]?/i },
    { key: 'repro_terato', cnLabel: '生殖毒性/致畸形', enLabel: 'Reproductive toxicity - teratogenicity', match: /(?:^|\n)\s*(?:11\.\d+\s*)?生殖毒性[\/／]致畸形[：:]?/i },
    { key: 'in_vitro_mutagenicity', cnLabel: '体外遗传毒性', enLabel: 'Germ cell mutagenicity (in vitro)', match: /(?:^|\n)\s*(?:11\.\d+\s*)?体外遗传毒性[：:]?/i },
    { key: 'in_vivo_mutagenicity', cnLabel: '体内基因毒性', enLabel: 'Germ cell mutagenicity (in vivo)', match: /(?:^|\n)\s*(?:11\.\d+\s*)?体内基因毒性[：:]?/i },
    { key: 'subacute', cnLabel: '亚急性、亚慢性和延迟毒性', enLabel: 'Subacute, subchronic and prolonged toxicity', match: /(?:^|\n)\s*(?:11\.\d+\s*)?(?:亚急性[，,、]亚慢性和延迟毒性|亚急性毒性)[：:]?/i },
    { key: 'stot_single', cnLabel: 'STOT评估-一次性接触', enLabel: 'Specific target organ toxicity (single exposure)', match: /(?:^|\n)\s*(?:11\.\d+\s*)?STOT评估-一次性接触[：:]?/i },
    { key: 'stot_repeated', cnLabel: 'STOT评估-重复性接触', enLabel: 'Specific target organ toxicity (repeated exposure)', match: /(?:^|\n)\s*(?:11\.\d+\s*)?STOT评估-重复性接触[：:]?/i },
    { key: 'aspiration', cnLabel: '吸入危害', enLabel: 'Aspiration hazard', match: /(?:^|\n)\s*(?:11\.\d+\s*)?(?:吸入危害|吸入危险)[：:]?/i },
    { key: 'cmr', cnLabel: 'CMR评估', enLabel: 'CMR assessment', match: /(?:^|\n)\s*(?:11\.\d+\s*)?CMR评估[：:]?/i },
    { key: 'additional_info', cnLabel: '附加信息', enLabel: 'Additional information', match: /(?:^|\n)\s*(?:11\.\d+\s*)?附加信息[：:]?/i }
  ];

  const occurrences = [];
  for (const def of endpointDefs) {
    const m = rawText.match(def.match);
    if (m) {
      occurrences.push({
        ...def,
        startIndex: m.index,
        endIndex: m.index + m[0].length
      });
    }
  }
  occurrences.sort((a, b) => a.startIndex - b.startIndex);

  const endpoints = [];
  for (let i = 0; i < occurrences.length; i++) {
    const cur = occurrences[i];
    const nextStart = (i + 1 < occurrences.length) ? occurrences[i + 1].startIndex : rawText.length;
    let body = rawText.slice(cur.endIndex, nextStart).trim();
    if (cur.key === 'acute_oral') {
      body = body.replace(/^(?:经口|经口毒性)[：:\s]*/i, '').trim();
    }
    if (cur.key === 'additional_info') {
      body = body.replace(/^(?:附加信息|Additional information)[：:\s]*/i, '').trim();
    }
    endpoints.push({
      key: cur.key,
      cnLabel: cur.cnLabel,
      enLabel: cur.enLabel,
      content: body
    });
  }
  applyInhalationReclassification(endpoints);
  return endpoints;
}


export function applySemanticCellFormat(cell, semanticType, content, isEnglish = false) {
  if (!cell?.node) return;
  if (semanticType === 'section9-label') {
    const match = String(content || '').match(/^(d+.d+)s*(.*)$/);
    const legacyS9Opts = {
      noTrailingColonExceptions: LEGACY_OOXML_DOMAIN_RULES.noTrailingColonExceptions
    };
    if (match) {
      formatSection9LabelCell(cell, match[1], match[2], isEnglish, legacyS9Opts);
    } else {
      formatSection9LabelCell(cell, '', String(content || ''), isEnglish, legacyS9Opts);
    }
    return;
  }

  const p = cell.node.getElementsByTagNameNS(W_NS, 'p')[0] || cell.node.querySelector('p');
  if (!p) return;

  // 统一行间距为母版 300 dxa
  let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || p.querySelector('pPr');
  if (!pPr) {
    pPr = p.ownerDocument.createElementNS(W_NS, 'w:pPr');
    p.insertBefore(pPr, p.firstChild);
  }
  let spacing = pPr.getElementsByTagNameNS(W_NS, 'spacing')[0] || pPr.querySelector('spacing');
  if (!spacing) {
    spacing = p.ownerDocument.createElementNS(W_NS, 'w:spacing');
    pPr.appendChild(spacing);
  }
  spacing.setAttributeNS(W_NS, 'w:line', '300');
  spacing.setAttributeNS(W_NS, 'w:lineRule', 'auto');

  const szVal = isEnglish ? '19' : '24';
  const fontName = isEnglish ? 'Arial' : '宋体';
  const asciiFont = isEnglish ? 'Arial' : 'Times New Roman';

  if (semanticType === 'label') {
    // 标签：强制加粗，字号 12pt (sz=24 for CN) / 9.5pt (sz=19 for EN)
    const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
    for (const r of runs) {
      let rPr = r.getElementsByTagNameNS(W_NS, 'w:rPr')[0] || r.querySelector('rPr');
      if (!rPr) {
        rPr = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
        p.insertBefore(rPr, r.firstChild);
      }
      let b = rPr.getElementsByTagNameNS(W_NS, 'w:b')[0] || rPr.querySelector('b');
      if (!b) {
        b = p.ownerDocument.createElementNS(W_NS, 'w:b');
        rPr.appendChild(b);
      }
      let bCs = rPr.getElementsByTagNameNS(W_NS, 'w:bCs')[0] || rPr.querySelector('bCs');
      if (!bCs) {
        bCs = p.ownerDocument.createElementNS(W_NS, 'w:bCs');
        rPr.appendChild(bCs);
      }
      let sz = rPr.getElementsByTagNameNS(W_NS, 'w:sz')[0] || rPr.querySelector('sz');
      if (!sz) {
        sz = p.ownerDocument.createElementNS(W_NS, 'w:sz');
        rPr.appendChild(sz);
      }
      sz.setAttributeNS(W_NS, 'w:val', szVal);
      let szCs = rPr.getElementsByTagNameNS(W_NS, 'w:szCs')[0] || rPr.querySelector('szCs');
      if (!szCs) {
        szCs = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
        rPr.appendChild(szCs);
      }
      szCs.setAttributeNS(W_NS, 'w:val', szVal);
      let rFonts = rPr.getElementsByTagNameNS(W_NS, 'w:rFonts')[0] || rPr.querySelector('rFonts');
      if (!rFonts) {
        rFonts = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
        rPr.appendChild(rFonts);
      }
      rFonts.setAttributeNS(W_NS, 'w:ascii', asciiFont);
      rFonts.setAttributeNS(W_NS, 'w:hAnsi', asciiFont);
      rFonts.setAttributeNS(W_NS, 'w:eastAsia', fontName);
      rFonts.setAttributeNS(W_NS, 'w:cs', asciiFont);
    }
  } else if (semanticType === 'value') {
    // 值：强制非加粗，字号 12pt (sz=24 for CN) / 9.5pt (sz=19 for EN)，无悬挂缩进
    const existingInds = Array.from(pPr.getElementsByTagNameNS(W_NS, 'ind'));
    existingInds.forEach(node => pPr.removeChild(node));
    const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
    for (const r of runs) {
      let rPr = r.getElementsByTagNameNS(W_NS, 'w:rPr')[0] || r.querySelector('rPr');
      if (rPr) {
        const bs = Array.from(rPr.getElementsByTagNameNS(W_NS, 'b'));
        bs.forEach(bNode => rPr.removeChild(bNode));
        const bcss = Array.from(rPr.getElementsByTagNameNS(W_NS, 'bCs'));
        bcss.forEach(bNode => rPr.removeChild(bNode));
        let sz = rPr.getElementsByTagNameNS(W_NS, 'w:sz')[0] || rPr.querySelector('sz');
        if (!sz) {
          sz = p.ownerDocument.createElementNS(W_NS, 'w:sz');
          rPr.appendChild(sz);
        }
        sz.setAttributeNS(W_NS, 'w:val', szVal);
        let szCs = rPr.getElementsByTagNameNS(W_NS, 'w:szCs')[0] || rPr.querySelector('szCs');
        if (!szCs) {
          szCs = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
          rPr.appendChild(szCs);
        }
        szCs.setAttributeNS(W_NS, 'w:val', szVal);
        let rFonts = rPr.getElementsByTagNameNS(W_NS, 'w:rFonts')[0] || rPr.querySelector('rFonts');
        if (!rFonts) {
          rFonts = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
          rPr.appendChild(rFonts);
        }
        rFonts.setAttributeNS(W_NS, 'w:ascii', asciiFont);
        rFonts.setAttributeNS(W_NS, 'w:hAnsi', asciiFont);
        rFonts.setAttributeNS(W_NS, 'w:eastAsia', fontName);
        rFonts.setAttributeNS(W_NS, 'w:cs', asciiFont);
      }
    }
  }
}


function clearNonBoldText(rowNode) {
  for (const run of descendants(rowNode, 'r')) {
    const format = parseRunFormat(run);
    if (format.bold) continue;
    for (const text of descendants(run, 't')) text.textContent = '';
  }
}


export function addRowAfter(engine, record, rowIndex) {
  if (!record || record.kind !== 'table') throw new DocxEngineError('当前记录不是表格', 'NOT_TABLE');
  const row = record.rows[rowIndex];
  if (!row) throw new DocxEngineError('未找到要复制的行', 'ROW_NOT_FOUND');
  const clone = row.node.cloneNode(true);
  clearNonBoldText(clone);
  row.node.parentNode.insertBefore(clone, row.node.nextSibling);
  engine.refresh();
  let updated = engine.records.find((item) => item.id === record.id);
  if (updated) {
    renumberRecord(updated);
    engine.refresh();
    updated = engine.records.find((item) => item.id === record.id);
  }
  return updated;
}


export function enforceSection13DoubleCenter(cellNode) {
  if (!cellNode) return;
  let tcPr = cellNode.getElementsByTagNameNS(W_NS, 'tcPr')[0];
  if (!tcPr) {
    tcPr = cellNode.ownerDocument.createElementNS(W_NS, 'w:tcPr');
    cellNode.insertBefore(tcPr, cellNode.firstChild);
  }
  let vAlign = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')[0];
  if (!vAlign) {
    vAlign = cellNode.ownerDocument.createElementNS(W_NS, 'w:vAlign');
    tcPr.appendChild(vAlign);
  }
  vAlign.setAttributeNS(W_NS, 'w:val', 'center');

  const ps = cellNode.getElementsByTagNameNS(W_NS, 'p');
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
    if (!pPr) {
      pPr = cellNode.ownerDocument.createElementNS(W_NS, 'w:pPr');
      p.insertBefore(pPr, p.firstChild);
    }
    let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
    if (!jc) {
      jc = cellNode.ownerDocument.createElementNS(W_NS, 'w:jc');
      pPr.appendChild(jc);
    }
    jc.setAttributeNS(W_NS, 'w:val', 'left');

    const tabs = pPr.getElementsByTagNameNS(W_NS, 'tabs')[0];
    if (tabs) pPr.removeChild(tabs);
    const ind = pPr.getElementsByTagNameNS(W_NS, 'ind')[0];
    if (ind) pPr.removeChild(ind);
  }
}

/**
 * 对 Section 13 废弃处置原则/方法内容单元格注入两端对齐 (w:jc val="both")，对齐手做版基准
 */

export function enforceSection13JustifiedContent(cellNode, isEnglish = false) {
  if (!cellNode) return;
  const ps = cellNode.getElementsByTagNameNS(W_NS, 'p');
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
    if (!pPr) {
      pPr = cellNode.ownerDocument.createElementNS(W_NS, 'w:pPr');
      p.insertBefore(pPr, p.firstChild);
    }
    let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
    if (!jc) {
      jc = cellNode.ownerDocument.createElementNS(W_NS, 'w:jc');
      pPr.appendChild(jc);
    }
    // 英文版严格左对齐 (left)，彻底消除 both 两端分散对齐引发的假性居中失真；中文版保持两端对齐 (both)
    // 废弃处置叙述性长文本中英文统一规范为靠左对齐 (left)，彻底消除 both 两端分散对齐引发的横向拉伸走样
    jc.setAttributeNS(W_NS, 'w:val', 'left');
  }
}


export function addNoteRowAfter(engine, record, rowIndex, initialText = '说明：') {
  if (!record || record.kind !== 'table') throw new DocxEngineError('当前记录不是表格', 'NOT_TABLE');
  const targetRow = record.rows[rowIndex];
  if (!targetRow) throw new DocxEngineError('未找到目标行', 'ROW_NOT_FOUND');

  const totalCols = (record.structure?.gridWidthsTwips?.length) || record.columns || 1;
  const totalWidthTwips = (record.structure?.gridWidthsTwips || []).reduce((sum, w) => sum + (Number(w) || 0), 0) || 9781;

  const doc = targetRow.node.ownerDocument;
  const tr = doc.createElementNS(W_NS, 'w:tr');

  const trPr = doc.createElementNS(W_NS, 'w:trPr');
  tr.appendChild(trPr);

  const tc = doc.createElementNS(W_NS, 'w:tc');
  const tcPr = doc.createElementNS(W_NS, 'w:tcPr');

  const tcW = doc.createElementNS(W_NS, 'w:tcW');
  tcW.setAttributeNS(W_NS, 'w:w', String(totalWidthTwips));
  tcW.setAttributeNS(W_NS, 'w:type', 'dxa');
  tcPr.appendChild(tcW);

  const spanVal = options.gridSpan || totalCols;
  if (spanVal > 1) {
    const gridSpan = doc.createElementNS(W_NS, 'w:gridSpan');
    gridSpan.setAttributeNS(W_NS, 'w:val', String(spanVal));
    tcPr.appendChild(gridSpan);
  }

  const tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
  for (const borderType of ['top', 'bottom']) {
    const border = doc.createElementNS(W_NS, `w:${borderType}`);
    border.setAttributeNS(W_NS, 'w:val', 'dotted');
    border.setAttributeNS(W_NS, 'w:color', 'auto');
    border.setAttributeNS(W_NS, 'w:sz', '4');
    border.setAttributeNS(W_NS, 'w:space', '0');
    tcBorders.appendChild(border);
  }
  tcPr.appendChild(tcBorders);
  tc.appendChild(tcPr);

  const p = doc.createElementNS(W_NS, 'w:p');
  const pPr = doc.createElementNS(W_NS, 'w:pPr');
  const spacing = doc.createElementNS(W_NS, 'w:spacing');
  spacing.setAttributeNS(W_NS, 'w:line', '300');
  spacing.setAttributeNS(W_NS, 'w:lineRule', 'auto');
  pPr.appendChild(spacing);
  const ind = doc.createElementNS(W_NS, 'w:ind');
  ind.setAttributeNS(W_NS, 'w:left', '34');
  ind.setAttributeNS(W_NS, 'w:leftChars', '16');
  ind.setAttributeNS(W_NS, 'w:right', '480');
  pPr.appendChild(ind);
  const jc = doc.createElementNS(W_NS, 'w:jc');
  jc.setAttributeNS(W_NS, 'w:val', 'left');
  pPr.appendChild(jc);
  const pRPr = doc.createElementNS(W_NS, 'w:rPr');
  const pSz = doc.createElementNS(W_NS, 'w:sz');
  pSz.setAttributeNS(W_NS, 'w:val', '24');
  pRPr.appendChild(pSz);
  pPr.appendChild(pRPr);
  p.appendChild(pPr);

  const r = doc.createElementNS(W_NS, 'w:r');
  const rPr = doc.createElementNS(W_NS, 'w:rPr');
  const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
  rFonts.setAttributeNS(W_NS, 'w:ascii', '宋体');
  rFonts.setAttributeNS(W_NS, 'w:hAnsi', '宋体');
  rFonts.setAttributeNS(W_NS, 'w:eastAsia', '宋体');
  rFonts.setAttributeNS(W_NS, 'w:cs', '宋体');
  rPr.appendChild(rFonts);
  const rSz = doc.createElementNS(W_NS, 'w:sz');
  rSz.setAttributeNS(W_NS, 'w:val', '24');
  rPr.appendChild(rSz);
  const rSzCs = doc.createElementNS(W_NS, 'w:szCs');
  rSzCs.setAttributeNS(W_NS, 'w:val', '24');
  rPr.appendChild(rSzCs);
  const rB = doc.createElementNS(W_NS, 'w:b');
  rB.setAttributeNS(W_NS, 'w:val', '0');
  rPr.appendChild(rB);
  r.appendChild(rPr);

  const t = doc.createElementNS(W_NS, 'w:t');
  t.setAttribute('xml:space', 'preserve');
  t.textContent = initialText;
  r.appendChild(t);
  p.appendChild(r);
  tc.appendChild(p);

  tr.appendChild(tc);
  targetRow.node.parentNode.insertBefore(tr, targetRow.node.nextSibling);

  engine.refresh();
  let updated = engine.records.find((item) => item.id === record.id);
  if (updated) {
    renumberRecord(updated);
    engine.refresh();
    updated = engine.records.find((item) => item.id === record.id);
  }
  return updated;
}


export function moveRow(engine, record, rowIndex, direction) {
  if (!record || record.kind !== 'table') throw new DocxEngineError('当前记录不是表格', 'NOT_TABLE');
  if (rowIndex === 0) throw new DocxEngineError('禁止移动章节标题行', 'PROTECTED_ROW');
  const targetRow = record.rows[rowIndex];
  if (!targetRow) throw new DocxEngineError('未找到目标行', 'ROW_NOT_FOUND');

  if (direction === 'up') {
    if (rowIndex <= 1) throw new DocxEngineError('该行已处于第一项，无法继续上移', 'CANNOT_MOVE');
    const prevRow = record.rows[rowIndex - 1];
    prevRow.node.parentNode.insertBefore(targetRow.node, prevRow.node);
  } else if (direction === 'down') {
    if (rowIndex >= record.rows.length - 1) throw new DocxEngineError('该行已处于末尾，无法继续下移', 'CANNOT_MOVE');
    const nextRow = record.rows[rowIndex + 1];
    nextRow.node.parentNode.insertBefore(targetRow.node, nextRow.node.nextSibling);
  } else {
    throw new DocxEngineError('未知的移动方向', 'INVALID_DIRECTION');
  }

  engine.refresh();
  let updated = engine.records.find((item) => item.id === record.id);
  if (updated) {
    renumberRecord(updated);
    engine.refresh();
    updated = engine.records.find((item) => item.id === record.id);
  }
  return updated;
}


export function moveRowUp(engine, record, rowIndex) {
  return moveRow(engine, record, rowIndex, 'up');
}


export function moveRowDown(engine, record, rowIndex) {
  return moveRow(engine, record, rowIndex, 'down');
}


export function auditRecord(record) {
  const errors = [];
  const section = record?.sectionNumber;
  if (!section || record.kind !== 'table') return errors;
  let expected = 1;
  let lastItem = null;
  for (const row of record.rows.slice(1)) {
    const cell = row.cells[0];
    if (!cell || row.cells.length === 1) continue;
    const match = sequenceMatch(cell.text);
    if (!match || Number(match[2]) !== section) continue;
    const item = Number(match[3]);
    if (item === lastItem) continue;
    if ([11, 12].includes(section)) {
      if (item < 1) errors.push(`Section ${section} 第 ${row.index} 行序号无效`);
      lastItem = item;
      continue;
    }
    if (item !== expected) errors.push(`Section ${section} 序号断号：应为 ${section}.${expected}，当前为 ${section}.${item}`);
    expected += 1;
    lastItem = item;
  }
  return errors;
}


export function auditEngine(engine) {
  return engine.records.filter((record) => record.kind === 'table').flatMap((record) => auditRecord(record).map((message) => ({ recordId: record.id, section: record.section, message })));
}


export function recordById(engine, id) {
  return engine.records.find((record) => record.id === id) || null;
}


export function editableFields(record) {
  if (!record || record.kind !== 'table') return [];
  return record.rows.flatMap((row) => row.cells.flatMap((cell) => {
    const fields = [];
    if (cell.valueNodes.length) fields.push({ type: 'value', row: row.index, col: cell.col, cell });
    if (cell.labelNodes.length) fields.push({ type: 'label', row: row.index, col: cell.col, cell });
    return fields;
  }));
}


export function buildExportDocxName(engine, options = {}) {
  // 0. 用户显式指定的自定义文件名优先
  if (options.customFileName && typeof options.customFileName === 'string') {
    let custom = options.customFileName.trim();
    if (custom) {
      if (!/\.docx$/i.test(custom)) custom += '.docx';
      return custom;
    }
  }

  // 1. Language: CN or EN
  let lang = options.lang || (options.language ? (options.language.toUpperCase().startsWith('EN') ? 'EN' : 'CN') : '');
  const tplName = options.templateName || '';
  const srcName = engine?.sourceName || '';
  if (!lang) {
    if (/EN|English/i.test(tplName) || /_EN_|_EN\b/i.test(srcName) || engine?.headerFooterData?.language === 'EN') {
      lang = 'EN';
    } else {
      const sec1 = engine?.records?.find((r) => r.sectionNumber === 1);
      if (sec1 && /Identification/i.test(sec1.title || '')) {
        lang = 'EN';
      } else {
        lang = 'CN';
      }
    }
  }

  // 2. Entity: 冠志 / 国彩 / Guanzhi / Guocai
  let entity = options.entity || '';
  if (!entity) {
    if (/国彩|Guocai/i.test(tplName) || /国彩|Guocai/i.test(srcName) || engine?.headerFooterData?.entity === '国彩') {
      entity = lang === 'EN' ? 'Guocai' : '国彩';
    } else if (engine) {
      const sec1 = engine.records?.find((r) => r.sectionNumber === 1 && r.rows);
      if (sec1 && sec1.rows) {
        const allText = sec1.rows.flatMap((r) => r.cells.map((c) => cellRole(c).valueText || '')).join(' ');
        if (/国彩/i.test(allText)) {
          entity = lang === 'EN' ? 'Guocai' : '国彩';
        } else if (/GUOCAI/i.test(allText)) {
          entity = 'Guocai';
        } else if (/GUANZHI/i.test(allText) && lang === 'EN') {
          entity = 'Guanzhi';
        }
      }
    }
    if (!entity) {
      entity = (lang === 'EN' && /Guanzhi/i.test(tplName)) ? 'Guanzhi' : '冠志';
    }
  }

  // 3. Product Model
  let model = '';
  if (options.productModel && !/^(?:MSDS|模板|正式模板|Template)$/i.test(options.productModel.trim())) {
    model = extractModelFromText(options.productModel) || options.productModel.trim();
  }
  if (!model && engine?.headerFooterData?.model) {
    model = engine.headerFooterData.model;
  }
  if (!model && engine) {
    model = extractProductModelFromEngine(engine);
  }
  if (!model && options.sourcePreviewName) {
    model = extractModelFromText(options.sourcePreviewName);
  }
  if (!model && srcName) {
    model = extractModelFromText(srcName);
  }
  if (model) {
    model = model.replace(/^[\s_-]+|[\s_-]+$/g, '');
  }
  if (!model || model === '_' || /^(?:MSDS|模板|正式模板)$/i.test(model)) {
    model = 'MSDS';
  }

  // Output format reference: "OS-1030 msds_CN 冠志.docx"
  return `${model} msds_${lang} ${entity}.docx`;
}

// =============================================================================
// 编辑器局部同步覆写模式 (Template-Agnostic Local Preset Overlay System)
// =============================================================================


export const SEMANTIC_KEY_PATTERNS = {
  'sec1.product_name': /^(?:1\.1\s*)?(?:产品名称|中文名称|Product\s*name|Trade\s*name|Product\s*Identifier)/i,
  'sec1.chemical_category': /^(?:化学品分类|Chemical\s*category|Chemical\s*Family|Chemical\s*Classification)/i,
  'sec1.recommended_use': /^(?:1\.2\s*)?(?:产品使用建议|使用建议和使用限制|Product\s*use|Recommended\s*Use)/i,
  'sec1.supplier.name': /^(?:供应商名称|Name\s*of\s*supplier|Supplier\s*Name)/i,
  'sec1.supplier.address': /^(?:供应商地址|Supplier\s*address)/i,
  'sec1.supplier.tel': /^(?:电话|Tel|Telephone)/i,
  'sec1.supplier.fax': /^(?:传真|Fax)/i,
  'sec2.ghs_classification': /^(?:2\.1\s*)?(?:GHS\s*危险性类别|GHS\s*Hazard\s*Classification)/i,
  'sec2.ghs_pictograms': /^(?:GHS\s*象形图|GHS\s*Hazard\s*Pictograms|GHS\s*Pictograms)/i,
  'sec2.other_hazards': /^(?:2\.2\s*)?(?:其他危害|Other\s*Hazards)/i,
  'sec3.product_type': /^(?:3\.1\s*)?(?:产品类型|Product\s*type)/i,
  'sec9.appearance': /^(?:9\.1\s*)?(?:外观|Appearance)/i,
  'sec9.ph': /^(?:9\.2\s*|9\.3\s*)?(?:pH\s*值|pH\s*value|pH)/i,
  'sec9.ionicity': /^(?:9\.3\s*|9\.4\s*)?(?:离子性|Ionicity|Ionic\s*Character)/i,
  'sec9.flammability': /^(?:9\.4\s*|9\.8\s*)?(?:可燃性|Flammability)/i,
  'sec9.density': /^(?:9\.5\s*|9\.12\s*)?(?:密度|Density)/i,
  'sec9.water_solubility': /^(?:9\.6\s*|9\.13\s*)?(?:水溶性|Solubility\s*in\s*water|Water\s*Solubility)/i,
  'sec9.viscosity': /^(?:9\.7\s*|9\.19\s*)?(?:粘度|Viscosity|Dynamic\s*viscosity)/i,
  'sec9.auto_ignition': /^(?:9\.8\s*|9\.16\s*)?(?:自燃温度|Auto-ignition)/i,
  'sec9.ignition_temp': /^(?:9\.9\s*|9\.17\s*)?(?:引燃温度|Ignition\s*Temperature)/i,
  'sec9.explosive_props': /^(?:9\.10\s*|9\.20\s*)?(?:爆炸特性|Explosive\s*properties)/i,
  'sec9.dust_explosion': /^(?:9\.11\s*|9\.21\s*)?(?:粉尘爆炸级别|Dust\s*explosion\s*class)/i,
  'sec9.solids': /^(?:9\.12\s*|9\.22\s*)?(?:固体含量|Solid\s*content|Solids\s*Content)/i,
  'sec9.other_info': /^(?:9\.13\s*|9\.24\s*)?(?:其他信息|Other\s*information)/i,
  'sec10.chemical_stability': /^(?:10\.1\s*)?(?:化学稳定性|Chemical\s*stability)/i,
  'sec10.decomposition_products': /^(?:10\.2\s*)?(?:危险分解产物|Hazardous\s*decomposition)/i,
  'sec10.possible_reactions': /^(?:10\.3\s*)?(?:可能的危害反应|Possible\s*hazardous\s*reactions|Possibility\s*of\s*Hazardous)/i,
  'sec11.acute_toxicity': /^(?:11\.1\s*)?(?:急性毒性|Acute\s*toxicity)/i,
  'sec11.skin_irritation': /^(?:11\.2\s*)?(?:主要皮肤刺激性|Primary\s*skin\s*irritation)/i,
  'sec11.eye_irritation': /^(?:11\.3\s*)?(?:主要眼睛刺激性|主要粘膜刺激性|Primary\s*eye\s*irritation)/i,
  'sec11.sensitization': /^(?:11\.4\s*)?(?:致敏性|Sensitization)/i,
  'sec11.mutagenicity': /^(?:11\.5\s*)?(?:致突变性|Mutagenicity)/i,
  'sec12.ecotoxicity': /^(?:12\.1\s*)?(?:生态毒性|Ecotoxicity)/i,
  'sec12.persistence': /^(?:12\.2\s*)?(?:持久性和降解性|Persistence\s*and\s*degradability)/i,
  'sec12.other_effects': /^(?:12\.3\s*)?(?:其他不利的影响|Other\s*adverse\s*effects)/i,
  'sec13.disposal_methods': /^(?:处理方法|Disposal\s*methods)/i,
  'sec14.road_rail': /^(?:14\.1\s*)?(?:公路和铁路运输|Road\s*and\s*rail\s*transport)/i,
  'sec14.sea': /^(?:14\.2\s*)?(?:海上运输|Maritime\s*transport|Sea\s*Transport)/i,
  'sec14.air': /^(?:14\.3\s*)?(?:空运|Air\s*transport)/i,
  'sec14.special_precautions': /^(?:14\.4\s*)?(?:用户特殊注意事项|Special\s*precautions\s*for\s*user)/i,
};


export function getCellSemanticKey(cell) {
  if (!cell) return null;
  const sec = cell.record?.sectionNumber;
  if (!sec) return null;
  const row = cell.record.rows[cell.row];
  if (!row) return null;

  // 1. Identify label text for the row / cell
  const labelCell =
    row.cells.find((c) => c.role === 'label' || c.isLabel) ||
    row.cells.slice(0, cell.col).reverse().find((c) => !c.editable && (c.labelText || c.text)?.trim()) ||
    row.cells.find((c) => !c.editable && (c.labelText || c.text)?.trim()) ||
    row.cells[0];
  const rawLabel = (cell.labelText || (cell.editable ? (labelCell?.labelText || labelCell?.text) : cell.text) || '').trim();

  // 2. Match canonical patterns
  for (const [key, pattern] of Object.entries(SEMANTIC_KEY_PATTERNS)) {
    if (key.startsWith(`sec${sec}.`) && pattern.test(rawLabel)) {
      return key;
    }
  }

  // 3. Fallback: normalized clean label key
  if (rawLabel) {
    const clean = rawLabel
      .replace(/^[0-9.]+\s*/, '')
      .replace(/[:：]/g, '')
      .replace(/[^\u4e00-\u9fa5a-zA-Z0-9]/g, '_')
      .toLowerCase()
      .slice(0, 32);
    if (clean) return `sec${sec}.lbl_${clean}`;
  }

  return `sec${sec}.r${cell.row}_c${cell.col}`;
}


export function findCellBySemanticKey(engine, semanticKey) {
  if (!engine?.records || !semanticKey) return null;
  const [secPart] = semanticKey.split('.');
  const secNum = parseInt(secPart.replace('sec', ''), 10);
  const matchingRecords = engine.records.filter((r) => r.sectionNumber === secNum && Array.isArray(r.rows));
  if (matchingRecords.length === 0) return null;

  // 1. Try exact match using getCellSemanticKey on editable cells across matching records
  let fallbackCandidate = null;
  for (const record of matchingRecords) {
    for (const row of record.rows) {
      for (const cell of row.cells) {
        if (cell.editable && getCellSemanticKey(cell) === semanticKey) {
          if (cell.text && cell.text.trim()) {
            return cell;
          }
          if (!fallbackCandidate) fallbackCandidate = cell;
        }
      }
    }
  }
  if (fallbackCandidate) return fallbackCandidate;

  // 2. Pattern fallback
  const pattern = SEMANTIC_KEY_PATTERNS[semanticKey];
  if (pattern) {
    for (const record of matchingRecords) {
      for (const row of record.rows) {
        const rowLabelCell =
          row.cells.find((c) => c.role === 'label' || c.isLabel) ||
          row.cells.find((c) => !c.editable && (c.labelText || c.text)?.trim()) ||
          row.cells[0];
        const rowLabel = (rowLabelCell?.labelText || rowLabelCell?.text || '').trim();
        if (pattern.test(rowLabel)) {
          const valCell = row.cells.find((c) => c.editable);
          if (valCell) return valCell;
        }
      }
    }
  }

  return null;
}


export function extractSemanticSnapshot(engine) {
  const snapshot = {};
  if (!engine?.records) return snapshot;
  for (const record of engine.records) {
    if (!Array.isArray(record.rows)) continue;
    for (const row of record.rows) {
      for (const cell of row.cells) {
        if (cell.editable) {
          const key = getCellSemanticKey(cell);
          if (key) {
            // 优先记录具有实质有效文本的单元格，防止小节空标题行遮蔽具体数据值行
            const val = (cell.valueText !== undefined ? cell.valueText : cell.text) || '';
            if (!(key in snapshot) || (!snapshot[key]?.trim() && val.trim())) {
              snapshot[key] = val;
            }
          }
        }
      }
    }
  }
  return snapshot;
}


export function applySemanticOverrides(engine, fieldOverrides = {}) {
  if (!engine?.records || !fieldOverrides) return 0;
  let count = 0;
  for (const [key, value] of Object.entries(fieldOverrides)) {
    if (value === undefined || value === null) continue;
    const cell = findCellBySemanticKey(engine, key);
    if (cell && cell.editable) {
      writeCellValue(cell, value);
      count++;
    }
  }
  return count;
}


export const SYSTEM_DEFAULT_PRESETS = [
  {
    id: 'preset_guocai_cn',
    name: '国彩中文标准预设',
    entity: '国彩',
    language: 'CN',
    baselineId: 'baseline_cn_guanzhi',
    targetTemplate: 'CN 国彩',
    isBuiltin: true,
    enabledForExport: true,
    headerFooterOverrides: {
      company: '英德市国彩精细化工有限公司',
      title: '物料安全数据表',
      version: 'V1.0',
      customFileNamePattern: '{model} msds_CN 国彩.docx',
    },
    fieldOverrides: {
      supplier_name: '英德市国彩精细化工有限公司',
      supplier_address: '广东省英德市白沙镇太平村更古坑凯迪工业园区',
      emergency_phone: '86-763-2811205',
      phone: '86-763-2811205',
      fax: '86-763-2811024',
      postal_code: '513038',
    },
  },
  {
    id: 'preset_guocai_en',
    name: '国彩英文标准预设',
    entity: '国彩',
    language: 'EN',
    baselineId: 'baseline_en_guanzhi',
    targetTemplate: 'EN 国彩',
    isBuiltin: true,
    enabledForExport: true,
    headerFooterOverrides: {
      company: 'Yingde Guocai Fine Chemical Co., Ltd.',
      title: 'MATERIAL SAFETY DATA SHEET',
      version: 'V1.0',
      customFileNamePattern: '{model} msds_EN 国彩.docx',
    },
    fieldOverrides: {
      supplier_name: 'Yingde Guocai Fine Chemical Co., Ltd.',
      supplier_address: 'Kaidi Industrial Park, Genggukeng, Taiping Village, Baisha Town, Yingde, Guangdong, China',
      emergency_phone: '86-763-2811205',
      phone: '86-763-2811205',
      fax: '86-763-2811024',
      postal_code: '513038',
    },
  },
  {
    id: 'preset_guanzhi_cn',
    name: '冠志中文基准预设',
    entity: '冠志',
    language: 'CN',
    baselineId: 'baseline_cn_guanzhi',
    targetTemplate: 'CN 冠志',
    isBuiltin: true,
    enabledForExport: true,
    headerFooterOverrides: {
      company: '广州冠志新材料科技有限公司',
      title: '物料安全数据表',
      version: 'V1.0',
      customFileNamePattern: '{model} msds_CN 冠志.docx',
    },
    fieldOverrides: {
      supplier_name: '广州冠志新材料科技有限公司',
    },
  },
  {
    id: 'preset_guanzhi_en',
    name: '冠志英文基准预设',
    entity: '冠志',
    language: 'EN',
    baselineId: 'baseline_en_guanzhi',
    targetTemplate: 'EN 冠志',
    isBuiltin: true,
    enabledForExport: true,
    headerFooterOverrides: {
      company: 'Guangzhou Guanzhi New Materials Technology Co., Ltd.',
      title: 'MATERIAL SAFETY DATA SHEET',
      version: 'V1.0',
      customFileNamePattern: '{model} msds_EN 冠志.docx',
    },
    fieldOverrides: {
      supplier_name: 'Guangzhou Guanzhi New Materials Technology Co., Ltd.',
    },
  },
];

export const TEMPLATE_BASELINES = [
  {
    id: 'baseline_cn_guanzhi',
    label: '中文基准 (CN 冠志)',
    displayName: '正式模板 · CN 冠志 (国标 GHS)',
    templateFile: '正式模板_MSDS_CN_冠志(1).docx',
    language: 'CN',
    entity: '冠志',
    defaultFileNamePattern: '{model} msds_CN 冠志.docx',
  },
  {
    id: 'baseline_en_guanzhi',
    label: '英文基准 (EN 冠志)',
    displayName: '正式模板 · EN 冠志 (OSHA GHS)',
    templateFile: '正式模板_MSDS_EN_冠志(1).docx',
    language: 'EN',
    entity: '冠志',
    defaultFileNamePattern: '{model} msds_EN 冠志.docx',
  },
];


export const SYSTEM_BUILTIN_PRESETS = SYSTEM_DEFAULT_PRESETS;


export class PresetStore {
  static STORAGE_KEY = 'msds_editor_presets_v2';

  static loadPresets() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(this.STORAGE_KEY);
        if (raw) {
          const list = JSON.parse(raw);
          if (Array.isArray(list) && list.length > 0) {
            return this._mergeWithBuiltins(list);
          }
        }
      }
    } catch (e) {
      console.warn('Failed to load presets from localStorage', e);
    }
    return JSON.parse(JSON.stringify(SYSTEM_DEFAULT_PRESETS));
  }

  static async fetchPresetsFromApi() {
    try {
      if (typeof fetch !== 'undefined') {
        const resp = await fetch('/api/msds/presets');
        if (resp.ok) {
          const data = await resp.json();
          if (data && data.success && Array.isArray(data.presets) && data.presets.length > 0) {
            const list = data.presets.map((p) => ({
              id: p.id,
              name: p.name,
              entity: p.entity,
              language: p.language,
              targetTemplate: p.target_template || (p.language === 'en' ? `EN ${p.entity === 'guocai' ? '国彩' : '冠志'}` : `CN ${p.entity === 'guocai' ? '国彩' : '冠志'}`),
              isBuiltin: Boolean(p.is_builtin),
              enabledForExport: Boolean(p.enabled),
              headerFooterOverrides: {
                company: p.footer_company || '',
                title: p.header_title || '',
                customFileNamePattern: p.file_name_template || '',
              },
              fieldOverrides: p.company_info || {},
            }));
            this.savePresets(list);
            return list;
          }
        }
      }
    } catch (e) {
      // offline or backend API inactive, gracefully keep local presets
    }
    return null;
  }

  static createPreset(name = '新建自定义预设', baselineIdOrTemplate = 'baseline_cn_guanzhi') {
    const baseline = TEMPLATE_BASELINES.find((b) => b.id === baselineIdOrTemplate)
      || (baselineIdOrTemplate.includes('EN') ? TEMPLATE_BASELINES[1] : TEMPLATE_BASELINES[0]);
    return {
      id: `preset_${Date.now()}`,
      name: (name || '新建自定义预设').trim(),
      baselineId: baseline.id,
      language: baseline.language,
      entity: baseline.entity,
      targetTemplate: `${baseline.language} ${baseline.entity}`,
      isBuiltin: false,
      enabledForExport: true,
      headerFooterOverrides: {},
      fieldOverrides: {},
    };
  }

  static savePresets(presets) {
    let saved = false;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(presets));
        saved = true;
      }
    } catch (e) {
      console.warn('Failed to save presets to localStorage', e);
    }
    return saved;
  }

  static _mergeWithBuiltins(userList) {
    const result = [...userList];
    for (const b of SYSTEM_BUILTIN_PRESETS) {
      if (!result.some((p) => p.id === b.id)) {
        result.push(JSON.parse(JSON.stringify(b)));
      }
    }
    for (const p of result) {
      if (!p.baselineId) {
        p.baselineId = (p.language === 'EN' || p.targetTemplate?.includes('EN')) ? 'baseline_en_guanzhi' : 'baseline_cn_guanzhi';
      }
    }
    return result;
  }
}


// ============================================================
// 值清空功能 (Clear Value Functions) - 支持普通与预设编辑模式
// ============================================================


export function applyPresetPriorityOverlay(baseEngine, preset, targetEngine) {
  if (!baseEngine || !preset || !targetEngine) return 0;

  // 1. 提取普通基准模式全部语义快照
  const baseSnapshot = extractSemanticSnapshot(baseEngine);

  // 2. 准备最终合并键值对：优先采用预设的非空值，未填项继承普通基准
  const mergedValues = { ...baseSnapshot };
  const presetValues = preset.fieldOverrides || preset.values || {};
  for (const [key, val] of Object.entries(presetValues)) {
    if (val !== undefined && val !== null && String(val).trim() !== '') {
      mergedValues[key] = String(val); // 优先级覆盖！
    }
  }

  // 3. 应用到目标引擎
  const appliedCount = applySemanticOverrides(targetEngine, mergedValues);

  // 4. 合并页眉页脚
  const baseHf = baseEngine.headerFooterData || {};
  const presetHf = preset.headerFooterOverrides || preset.headerFooterData || {};
  const mergedHf = {
    ...baseHf,
    company: presetHf.company?.trim() || baseHf.company || '',
    title: presetHf.title?.trim() || baseHf.title || '物料安全数据表',
    version: presetHf.version?.trim() || baseHf.version || 'V1.0',
    revisionDate: presetHf.revisionDate?.trim() || baseHf.revisionDate || '',
    model: baseHf.model || '', // 型号始终继承主文档
  };
  updateHeaderFooterData(targetEngine, mergedHf);

  return appliedCount;
}



export class DraftStore {
  static STORAGE_KEY = 'msds_editor_drafts_v1';

  static loadAllDraftsMeta() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const raw = window.localStorage.getItem(this.STORAGE_KEY);
        if (raw) return JSON.parse(raw);
      }
    } catch (e) {
      console.warn('Failed to load drafts meta from localStorage', e);
    }
    return {};
  }

  static saveDraftMeta(baselineId, meta) {
    if (!baselineId) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const all = this.loadAllDraftsMeta();
        all[baselineId] = {
          ...all[baselineId],
          ...meta,
          baselineId,
          updatedAt: Date.now(),
        };
        window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
      }
    } catch (e) {
      console.warn('Failed to save draft meta to localStorage', e);
    }
  }

  static clearDraftMeta(baselineId) {
    if (!baselineId) return;
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const all = this.loadAllDraftsMeta();
        delete all[baselineId];
        window.localStorage.setItem(this.STORAGE_KEY, JSON.stringify(all));
      }
    } catch (e) {
      console.warn('Failed to clear draft meta', e);
    }
  }
}

/**
 * 将表格的相邻两行重构为标准三列垂直合并结构 (如 11.7 生殖毒性的 生育力 与 致畸性)
 * 底层 4 列网格拓扑：
 * Row 1 (mainRow):
 *   tc[0]: gridSpan=1, vMerge=restart, width=3519, 文本为 mainLabel (加粗)
 *   tc[1]: gridSpan=1, width=1311, 文本为 sub1Label (加粗)
 *   tc[2]: gridSpan=2, width=4951, 文本为 sub1Value (常规体)
 * Row 2 (subRow):
 *   tc[0]: gridSpan=1, vMerge=continue, width=3519, 内容为空 <w:p/>
 *   tc[1]: gridSpan=1, width=1311, 文本为 sub2Label (加粗)
 *   tc[2]: gridSpan=2, width=4951, 文本为 sub2Value (常规体)
 */

export function renderThreeColumnVMergeSubRows(record, mainRowIndex, subRowIndex, config = {}) {
  if (!record || record.kind !== 'table') return;
  const mainRow = record.rows[mainRowIndex];
  const subRow = record.rows[subRowIndex];
  if (!mainRow?.node || !subRow?.node) return;

  const doc = mainRow.node.ownerDocument;
  const isEn = Boolean(config.isEnglish);
  const fontAscii = isEn ? 'Arial' : 'Times New Roman';
  const fontEastAsia = isEn ? 'Arial' : '宋体';
  const fontSize = isEn ? '19' : '24'; // 英文 9.5pt，中文 12pt

  function createCell(width, gridSpan, vMergeVal) {
    const tc = doc.createElementNS(W_NS, 'w:tc');
    const tcPr = doc.createElementNS(W_NS, 'w:tcPr');
    const tcW = doc.createElementNS(W_NS, 'w:tcW');
    tcW.setAttributeNS(W_NS, 'w:w', String(width));
    tcW.setAttributeNS(W_NS, 'w:type', 'dxa');
    tcPr.appendChild(tcW);

    if (gridSpan > 1) {
      const gs = doc.createElementNS(W_NS, 'w:gridSpan');
      gs.setAttributeNS(W_NS, 'w:val', String(gridSpan));
      tcPr.appendChild(gs);
    }
    if (vMergeVal) {
      const vm = doc.createElementNS(W_NS, 'w:vMerge');
      if (vMergeVal !== 'continue') {
        vm.setAttributeNS(W_NS, 'w:val', vMergeVal);
      }
      tcPr.appendChild(vm);
    }

    const tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
    ['top', 'left', 'bottom', 'right'].forEach(side => {
      const b = doc.createElementNS(W_NS, `w:${side}`);
      b.setAttributeNS(W_NS, 'w:val', 'dotted');
      b.setAttributeNS(W_NS, 'w:sz', '4');
      b.setAttributeNS(W_NS, 'w:space', '0');
      b.setAttributeNS(W_NS, 'w:color', 'auto');
      tcBorders.appendChild(b);
    });
    tcPr.appendChild(tcBorders);

    const vAlign = doc.createElementNS(W_NS, 'w:vAlign');
    vAlign.setAttributeNS(W_NS, 'w:val', 'center');
    tcPr.appendChild(vAlign);

    tc.appendChild(tcPr);
    return tc;
  }

  function appendPara(tc, text, isBold = false, hanging = null) {
    const p = doc.createElementNS(W_NS, 'w:p');
    const pPr = doc.createElementNS(W_NS, 'w:pPr');
    const spacing = doc.createElementNS(W_NS, 'w:spacing');
    spacing.setAttributeNS(W_NS, 'w:line', '300');
    spacing.setAttributeNS(W_NS, 'w:lineRule', 'auto');
    pPr.appendChild(spacing);

    const jc = doc.createElementNS(W_NS, 'w:jc');
    jc.setAttributeNS(W_NS, 'w:val', 'left');
    pPr.appendChild(jc);

    if (hanging) {
      const ind = doc.createElementNS(W_NS, 'w:ind');
      ind.setAttributeNS(W_NS, 'w:left', hanging.left || '420');
      ind.setAttributeNS(W_NS, 'w:hanging', hanging.hanging || '420');
      pPr.appendChild(ind);
    }

    p.appendChild(pPr);

    if (text) {
      const r = doc.createElementNS(W_NS, 'w:r');
      const rPr = doc.createElementNS(W_NS, 'w:rPr');
      const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
      rFonts.setAttributeNS(W_NS, 'w:ascii', fontAscii);
      rFonts.setAttributeNS(W_NS, 'w:hAnsi', fontAscii);
      rFonts.setAttributeNS(W_NS, 'w:eastAsia', fontEastAsia);
      rPr.appendChild(rFonts);

      if (isBold) {
        rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
      } else {
        const b0 = doc.createElementNS(W_NS, 'w:b');
        b0.setAttributeNS(W_NS, 'w:val', '0');
        rPr.appendChild(b0);
      }

      const sz = doc.createElementNS(W_NS, 'w:sz');
      sz.setAttributeNS(W_NS, 'w:val', fontSize);
      rPr.appendChild(sz);
      const szCs = doc.createElementNS(W_NS, 'w:szCs');
      szCs.setAttributeNS(W_NS, 'w:val', fontSize);
      rPr.appendChild(szCs);

      r.appendChild(rPr);
      const t = doc.createElementNS(W_NS, 'w:t');
      t.textContent = text;
      r.appendChild(t);
      p.appendChild(r);
    }
    tc.appendChild(p);
  }

  // 清空 mainRow 旧单元格
  Array.from(mainRow.node.getElementsByTagNameNS(W_NS, 'tc')).forEach(tc => mainRow.node.removeChild(tc));
  // 清空 subRow 旧单元格
  Array.from(subRow.node.getElementsByTagNameNS(W_NS, 'tc')).forEach(tc => subRow.node.removeChild(tc));

  // 1. 构建 mainRow (3 列)
  const mCell0 = createCell(3519, 1, 'restart');
  appendPara(mCell0, config.mainLabel || (isEn ? '11.7  Reproductive toxicity:' : '11.7  生殖毒性：'), true, { left: config.indent || '420', hanging: config.indent || '420' });
  mainRow.node.appendChild(mCell0);

  const mCell1 = createCell(1311, 1, null);
  appendPara(mCell1, config.sub1Label || (isEn ? 'Fertility:' : '生育力：'), true);
  mainRow.node.appendChild(mCell1);

  const mCell2 = createCell(4951, 2, null);
  appendPara(mCell2, config.sub1Value || '', false);
  mainRow.node.appendChild(mCell2);

  // 2. 构建 subRow (3 列)
  const sCell0 = createCell(3519, 1, 'continue');
  appendPara(sCell0, '', false); // 空段落
  subRow.node.appendChild(sCell0);

  const sCell1 = createCell(1311, 1, null);
  appendPara(sCell1, config.sub2Label || (isEn ? 'Teratogenicity:' : '致畸性：'), true);
  subRow.node.appendChild(sCell1);

  const sCell2 = createCell(4951, 2, null);
  appendPara(sCell2, config.sub2Value || '', false);
  subRow.node.appendChild(sCell2);

  if (record.engine?.refresh) {
    record.engine.refresh();
  }
}


/**
 * 全局表格边框规范强化 (各 section 表格外框实线，内框统一虚线)
 * @param {Object} record - 表格 record
 */

export * from '../universal-editor-primitives.js';
