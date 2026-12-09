import { DOMParser } from '@xmldom/xmldom';
import {
  W_NS,
  R_NS,
  A_NS,
  WP_NS,
  getAttr,
  readBordersBlock,
  readRelsMap,
  extractParagraphStyle
} from './style-defaults-reader.js';

export function extractDrawingsFromNode(node, relsMap) {
  const drawings = Array.from(node.getElementsByTagNameNS(W_NS, 'drawing'));
  return drawings.map(d => {
    const inline = d.getElementsByTagNameNS(WP_NS, 'inline')?.[0];
    const anchor = d.getElementsByTagNameNS(WP_NS, 'anchor')?.[0];
    const box = inline || anchor;
    const extent = box?.getElementsByTagNameNS(WP_NS, 'extent')?.[0];
    const blip = d.getElementsByTagNameNS(A_NS, 'blip')?.[0];
    const rId = blip?.getAttributeNS(R_NS, 'embed') || blip?.getAttribute('r:embed') || null;
    return {
      wrapMode: inline ? 'inline' : 'anchor',
      cxEmu: extent ? Number(extent.getAttribute('cx')) || null : null,
      cyEmu: extent ? Number(extent.getAttribute('cy')) || null : null,
      rId,
      mediaTarget: rId ? relsMap?.[rId]?.target || null : null
    };
  });
}

export function scanHeaderOrFooterPart(xmlText, partName, refType, kind, parser, docDefaults, partRelsMap) {
  const fdoc = parser.parseFromString(xmlText, 'application/xml');
  const tblNodes = Array.from(fdoc.getElementsByTagNameNS(W_NS, 'tbl'));
  const slots = [];
  let containerType = 'NONE';
  let tableMetrics = null;

  const readPara = (p) => {
    const pStyleMeta = extractParagraphStyle(p, docDefaults);
    const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
    const fldSimples = Array.from(p.getElementsByTagNameNS(W_NS, 'fldSimple'));
    const instrTexts = runs.map(r => r.getElementsByTagNameNS(W_NS, 'instrText')?.[0]?.textContent || '').join(' ');
    const allInstr = `${fldSimples.map(fs => getAttr(fs, 'instr') || '').join(' ')} ${instrTexts}`.trim();
    const fieldTypes = [];
    if (/PAGE/i.test(allInstr)) fieldTypes.push('PAGE');
    if (/NUMPAGES/i.test(allInstr)) fieldTypes.push('NUMPAGES');
    if (/DATE/i.test(allInstr)) fieldTypes.push('DATE');
    if (/FILENAME/i.test(allInstr)) fieldTypes.push('FILENAME');
    const drawings = extractDrawingsFromNode(p, partRelsMap);

    return {
      align: pStyleMeta.align,
      tabs: pStyleMeta.tabs,
      pBdr: pStyleMeta.pBdr,
      lineSpacing: pStyleMeta.lineSpacing,
      hasPageField: fieldTypes.includes('PAGE'),
      fieldTypes,
      drawings,
      style: {
        font: pStyleMeta.font,
        asciiFont: pStyleMeta.asciiFont,
        sz: pStyleMeta.sz,
        szCs: pStyleMeta.szCs,
        bold: pStyleMeta.bold,
        color: pStyleMeta.color
      }
    };
  };

  if (tblNodes.length > 0) {
    containerType = 'table';
    const mainTbl = tblNodes[0];
    const trNodes = Array.from(mainTbl.getElementsByTagNameNS(W_NS, 'tr'));
    const tblPr = mainTbl.getElementsByTagNameNS(W_NS, 'tblPr')?.[0];
    const tblW = getAttr(tblPr?.getElementsByTagNameNS(W_NS, 'tblW')?.[0], 'w');
    tableMetrics = {
      totalRows: trNodes.length,
      totalCols: trNodes[0] ? Array.from(trNodes[0].getElementsByTagNameNS(W_NS, 'tc')).length : 0,
      tableWidthDxa: tblW ? Number(tblW) : null,
      borders: readBordersBlock(tblPr?.getElementsByTagNameNS(W_NS, 'tblBorders')?.[0])
    };
    trNodes.forEach((tr, rIdx) => {
      const trH = getAttr(tr.getElementsByTagNameNS(W_NS, 'trPr')?.[0]?.getElementsByTagNameNS(W_NS, 'trHeight')?.[0], 'val');
      const tcNodes = Array.from(tr.getElementsByTagNameNS(W_NS, 'tc'));
      tcNodes.forEach((tc, cIdx) => {
        const tcPr = tc.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
        const tcW = getAttr(tcPr?.getElementsByTagNameNS(W_NS, 'tcW')?.[0], 'w');
        const vAlign = getAttr(tcPr?.getElementsByTagNameNS(W_NS, 'vAlign')?.[0], 'val');
        const shadingFill = getAttr(tcPr?.getElementsByTagNameNS(W_NS, 'shd')?.[0], 'fill');
        const tcBorders = readBordersBlock(tcPr?.getElementsByTagNameNS(W_NS, 'tcBorders')?.[0]);
        const ps = Array.from(tc.getElementsByTagNameNS(W_NS, 'p'));
        ps.forEach((p, pIdx) => {
          const pMeta = readPara(p);
          const slotRole = pMeta.drawings.length > 0 ? 'MEDIA_SLOT' : (pMeta.hasPageField ? 'PAGE_NUMBER_FIELD' : 'TEXT_SLOT');
          slots.push({
            slotId: `${kind}_r${rIdx}_c${cIdx}_p${pIdx}`,
            kind,
            container: 'table',
            tableIndex: 0,
            rowIndex: rIdx,
            cellIndex: cIdx,
            paragraphIndex: pIdx,
            widthDxa: tcW ? Number(tcW) : null,
            rowHeightDxa: trH ? Number(trH) : null,
            vAlign,
            shadingFill,
            tcBorders,
            slotRole,
            ...pMeta
          });
        });
      });
    });
  } else {
    const rootPs = Array.from(fdoc.getElementsByTagNameNS(W_NS, 'p'));
    if (rootPs.length > 0) {
      containerType = 'paragraph';
      rootPs.forEach((p, pIdx) => {
        const pMeta = readPara(p);
        const slotRole = pMeta.drawings.length > 0 ? 'MEDIA_SLOT' : (pMeta.hasPageField ? 'PAGE_NUMBER_FIELD' : 'TEXT_SLOT');
        slots.push({
          slotId: `${kind}_p${pIdx}`,
          kind,
          container: 'paragraph',
          paragraphIndex: pIdx,
          slotRole,
          ...pMeta
        });
      });
    }
  }

  return { found: true, kind, partName, refType, containerType, tableMetrics, slots };
}

/**
 * Layer 3: 纯结构化识别母版所有页眉与页脚物理插槽（含 tabs、pBdr、drawing 媒体与 fldChar）
 */
export async function recognizeHeaderFooterTopology(zip, doc, parser = new DOMParser(), docDefaults = null) {
  const empty = { headers: [], footers: [], found: false, containerType: 'NONE', slots: [] };
  if (!zip || !doc) return empty;

  const relsMap = await readRelsMap(zip, 'word/_rels/document.xml.rels', parser);
  const sectPrNodes = Array.from(doc.getElementsByTagNameNS(W_NS, 'sectPr'));
  const sectPr = sectPrNodes[sectPrNodes.length - 1];
  const collectParts = (refTag, kind, fallbackRe) => {
    const refs = sectPr ? Array.from(sectPr.getElementsByTagNameNS(W_NS, refTag)) : [];
    const seen = new Set();
    const out = [];
    for (const ref of refs) {
      const rId = ref.getAttributeNS(R_NS, 'id') || ref.getAttribute('r:id');
      const refType = getAttr(ref, 'type') || 'default';
      const target = relsMap[rId]?.target;
      const partName = target ? (target.startsWith('word/') ? target : `word/${target}`) : null;
      if (partName && zip.file(partName) && !seen.has(partName)) {
        seen.add(partName);
        out.push({ partName, refType, kind });
      }
    }
    if (out.length === 0) {
      Object.keys(zip.files).filter(k => fallbackRe.test(k)).sort().forEach(partName => out.push({ partName, refType: 'default', kind }));
    }
    return out;
  };

  const headers = [];
  for (const h of collectParts('headerReference', 'header', /^word\/header\d+\.xml$/)) {
    const xml = await zip.file(h.partName).async('text');
    const partRels = await readRelsMap(zip, h.partName.replace(/^word\//, 'word/_rels/') + '.rels', parser);
    headers.push(scanHeaderOrFooterPart(xml, h.partName, h.refType, 'header', parser, docDefaults, partRels));
  }
  const footers = [];
  for (const f of collectParts('footerReference', 'footer', /^word\/footer\d+\.xml$/)) {
    const xml = await zip.file(f.partName).async('text');
    const partRels = await readRelsMap(zip, f.partName.replace(/^word\//, 'word/_rels/') + '.rels', parser);
    footers.push(scanHeaderOrFooterPart(xml, f.partName, f.refType, 'footer', parser, docDefaults, partRels));
  }

  const primaryFooter = footers[0] || null;
  return {
    found: headers.length > 0 || footers.length > 0,
    headers,
    footers,
    partName: primaryFooter?.partName || null,
    containerType: primaryFooter?.containerType || 'NONE',
    tableMetrics: primaryFooter?.tableMetrics || null,
    slots: primaryFooter?.slots || []
  };
}

export async function recognizeFooterTopology(zip, doc, parser = new DOMParser()) {
  return recognizeHeaderFooterTopology(zip, doc, parser, null);
}

/**
 * Layer 4: 正文流全量分析（含前置标题区、后置落款区、分页符/空行、表内/表外标题、一节多表）
 */
