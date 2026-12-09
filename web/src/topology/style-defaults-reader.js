import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DOMParser } from '@xmldom/xmldom';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const REPO_ROOT = path.resolve(__dirname, '../..');

export const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
export const WP_NS = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';

export const TOPOLOGY_SCHEMA_VERSION = '2.1.0';

export function buildStructuralSlotKey(sectionNumber, rowIndex, cellIndex) {
  return `sec${sectionNumber}_r${rowIndex}_c${cellIndex}`;
}

export function electModeValue(values, fallback = null) {
  const counts = new Map();
  let best = fallback;
  let max = 0;
  for (const v of values) {
    if (v === null || v === undefined || v === '') continue;
    const key = typeof v === 'object' ? JSON.stringify(v) : String(v);
    const entry = counts.get(key) || { count: 0, value: v };
    entry.count += 1;
    counts.set(key, entry);
    if (entry.count > max) {
      max = entry.count;
      best = v;
    }
  }
  return best;
}

export function electModeStylePrototype(samples, docDefaults = null) {
  const valid = (samples || []).filter(Boolean);
  if (valid.length === 0) return null;
  const pick = (prop, fallback = null) => electModeValue(valid.map(s => s[prop]), fallback);
  return {
    rowHeightDxa: pick('rowHeightDxa', null),
    hRule: pick('hRule', null),
    cantSplit: pick('cantSplit', false),
    tblHeader: pick('tblHeader', false),
    widthTwips: pick('widthTwips', null),
    widthType: pick('widthType', null),
    vAlign: pick('vAlign', null),
    textDirection: pick('textDirection', null),
    noWrap: pick('noWrap', false),
    shadingFill: pick('shadingFill', null),
    tcBorders: pick('tcBorders', null),
    tcMar: pick('tcMar', null),
    align: pick('align', null),
    indentLeft: pick('indentLeft', 0),
    indentFirstLine: pick('indentFirstLine', 0),
    indentHanging: pick('indentHanging', 0),
    tabs: pick('tabs', []),
    lineSpacing: pick('lineSpacing', docDefaults?.lineSpacing ?? null),
    lineRule: pick('lineRule', docDefaults?.lineRule ?? null),
    spaceBefore: pick('spaceBefore', docDefaults?.spaceBefore ?? null),
    spaceAfter: pick('spaceAfter', docDefaults?.spaceAfter ?? null),
    keepNext: pick('keepNext', false),
    keepLines: pick('keepLines', false),
    pBdr: pick('pBdr', null),
    numPr: pick('numPr', null),
    font: pick('font', docDefaults?.font ?? null),
    asciiFont: pick('asciiFont', docDefaults?.asciiFont ?? null),
    hAnsiFont: pick('hAnsiFont', docDefaults?.hAnsiFont ?? null),
    csFont: pick('csFont', docDefaults?.csFont ?? null),
    sz: pick('sz', docDefaults?.sz ?? null),
    szCs: pick('szCs', docDefaults?.szCs ?? null),
    bold: pick('bold', false),
    bCs: pick('bCs', false),
    italic: pick('italic', false),
    iCs: pick('iCs', false),
    u: pick('u', null),
    strike: pick('strike', false),
    vertAlign: pick('vertAlign', null),
    color: pick('color', null),
    highlight: pick('highlight', null),
    charSpacing: pick('charSpacing', null),
    hasMixedRuns: pick('hasMixedRuns', false),
    lineBreakMode: pick('lineBreakMode', 'single'),
    separator: pick('separator', 'none')
  };
}

export function getAttr(node, localName) {
  if (!node) return null;
  return node.getAttributeNS(W_NS, localName) || node.getAttribute(`w:${localName}`) || node.getAttribute(localName) || null;
}

export function readBorderNode(borderNode) {
  if (!borderNode) return null;
  const val = getAttr(borderNode, 'val');
  if (!val) return null;
  return {
    val,
    sz: Number(getAttr(borderNode, 'sz')) || null,
    color: getAttr(borderNode, 'color')
  };
}

export function readBordersBlock(bordersNode) {
  if (!bordersNode) return null;
  return {
    top: readBorderNode(bordersNode.getElementsByTagNameNS(W_NS, 'top')?.[0]),
    bottom: readBorderNode(bordersNode.getElementsByTagNameNS(W_NS, 'bottom')?.[0]),
    left: readBorderNode(bordersNode.getElementsByTagNameNS(W_NS, 'left')?.[0]),
    right: readBorderNode(bordersNode.getElementsByTagNameNS(W_NS, 'right')?.[0]),
    insideH: readBorderNode(bordersNode.getElementsByTagNameNS(W_NS, 'insideH')?.[0]),
    insideV: readBorderNode(bordersNode.getElementsByTagNameNS(W_NS, 'insideV')?.[0])
  };
}

export function readMarginsBlock(marNode) {
  if (!marNode) return null;
  const side = (tag) => {
    const n = marNode.getElementsByTagNameNS(W_NS, tag)?.[0];
    const w = n ? Number(getAttr(n, 'w')) : NaN;
    return Number.isFinite(w) ? w : null;
  };
  return { top: side('top'), bottom: side('bottom'), left: side('left'), right: side('right') };
}

export function readTabs(pPrNode) {
  const tabsNode = pPrNode?.getElementsByTagNameNS(W_NS, 'tabs')?.[0];
  if (!tabsNode) return [];
  return Array.from(tabsNode.getElementsByTagNameNS(W_NS, 'tab')).map(t => ({
    val: getAttr(t, 'val') || 'left',
    pos: Number(getAttr(t, 'pos')) || 0,
    leader: getAttr(t, 'leader') || null
  }));
}

export function readRelsMap(zip, relsPath, parser) {
  const map = {};
  const f = zip?.file(relsPath);
  if (!f) return map;
  return f.async('text').then(xml => {
    const rDoc = parser.parseFromString(xml, 'application/xml');
    for (const r of Array.from(rDoc.getElementsByTagName('Relationship'))) {
      map[r.getAttribute('Id')] = { type: r.getAttribute('Type'), target: r.getAttribute('Target') };
    }
    return map;
  }).catch((err) => {
    console.warn(`[template-topology-recognizer] readRelsMap failed for ${relsPath}:`, err?.message || err);
    return map;
  });
}

/**
 * Layer 1: 提取 theme1.xml、styles.xml (docDefaults + basedOn 继承 + tblStylePr)、settings.xml、numbering.xml
 */
export async function extractDocumentStyleDefaults(zip, parser = new DOMParser()) {
  const defaults = {
    font: null,
    asciiFont: null,
    hAnsiFont: null,
    csFont: null,
    sz: null,
    szCs: null,
    lineSpacing: null,
    lineRule: null,
    spaceBefore: null,
    spaceAfter: null,
    theme: { majorFont: null, minorFont: null, colors: {} },
    settings: { evenAndOddHeaders: false, defaultTabStopDxa: null, characterSpacingControl: null },
    numbering: {},
    stylesMap: {},
    tableStylesMap: {},
    warnings: []
  };

  // 1.1 word/theme/theme1.xml
  const themeFile = zip?.file('word/theme/theme1.xml');
  if (themeFile) {
    try {
      const tXml = await themeFile.async('text');
      const tDoc = parser.parseFromString(tXml, 'application/xml');
      const major = tDoc.getElementsByTagNameNS(A_NS, 'majorFont')?.[0]?.getElementsByTagNameNS(A_NS, 'latin')?.[0]?.getAttribute('typeface') || null;
      const minor = tDoc.getElementsByTagNameNS(A_NS, 'minorFont')?.[0]?.getElementsByTagNameNS(A_NS, 'latin')?.[0]?.getAttribute('typeface') || null;
      defaults.theme.majorFont = major;
      defaults.theme.minorFont = minor;
      const clrScheme = tDoc.getElementsByTagNameNS(A_NS, 'clrScheme')?.[0];
      if (clrScheme) {
        for (const child of Array.from(clrScheme.childNodes).filter(n => n.nodeType === 1)) {
          const srgb = child.getElementsByTagNameNS(A_NS, 'srgbClr')?.[0]?.getAttribute('val');
          const sysClr = child.getElementsByTagNameNS(A_NS, 'sysClr')?.[0]?.getAttribute('lastClr');
          if (srgb || sysClr) defaults.theme.colors[child.localName] = srgb || sysClr;
        }
      }
    } catch (err) {
      defaults.warnings.push({ part: 'word/theme/theme1.xml', code: 'OPTIONAL_PART_PARSE_FAILED', message: err?.message || String(err) });
    }
  }

  // 1.2 word/settings.xml
  const settingsFile = zip?.file('word/settings.xml');
  if (settingsFile) {
    try {
      const stXml = await settingsFile.async('text');
      const stDoc = parser.parseFromString(stXml, 'application/xml');
      defaults.settings.evenAndOddHeaders = stDoc.getElementsByTagNameNS(W_NS, 'evenAndOddHeaders').length > 0;
      const defTab = stDoc.getElementsByTagNameNS(W_NS, 'defaultTabStop')?.[0];
      if (defTab) defaults.settings.defaultTabStopDxa = Number(getAttr(defTab, 'val')) || null;
      const charSp = stDoc.getElementsByTagNameNS(W_NS, 'characterSpacingControl')?.[0];
      if (charSp) defaults.settings.characterSpacingControl = getAttr(charSp, 'val');
    } catch (err) {
      defaults.warnings.push({ part: 'word/settings.xml', code: 'OPTIONAL_PART_PARSE_FAILED', message: err?.message || String(err) });
    }
  }

  // 1.3 word/numbering.xml
  const numFile = zip?.file('word/numbering.xml');
  if (numFile) {
    try {
      const nXml = await numFile.async('text');
      const nDoc = parser.parseFromString(nXml, 'application/xml');
      const abstractMap = {};
      for (const ab of Array.from(nDoc.getElementsByTagNameNS(W_NS, 'abstractNum'))) {
        const abId = getAttr(ab, 'abstractNumId');
        const lvls = {};
        for (const lvl of Array.from(ab.getElementsByTagNameNS(W_NS, 'lvl'))) {
          const ilvl = getAttr(lvl, 'ilvl') || '0';
          const ind = lvl.getElementsByTagNameNS(W_NS, 'pPr')?.[0]?.getElementsByTagNameNS(W_NS, 'ind')?.[0];
          lvls[ilvl] = {
            numFmt: getAttr(lvl.getElementsByTagNameNS(W_NS, 'numFmt')?.[0], 'val'),
            lvlText: getAttr(lvl.getElementsByTagNameNS(W_NS, 'lvlText')?.[0], 'val'),
            indentLeft: ind ? Number(getAttr(ind, 'left')) || 0 : 0,
            indentHanging: ind ? Number(getAttr(ind, 'hanging')) || 0 : 0
          };
        }
        if (abId) abstractMap[abId] = lvls;
      }
      for (const num of Array.from(nDoc.getElementsByTagNameNS(W_NS, 'num'))) {
        const numId = getAttr(num, 'numId');
        const abRef = getAttr(num.getElementsByTagNameNS(W_NS, 'abstractNumId')?.[0], 'val');
        if (numId && abRef && abstractMap[abRef]) {
          defaults.numbering[numId] = abstractMap[abRef];
        }
      }
    } catch (err) {
      defaults.warnings.push({ part: 'word/numbering.xml', code: 'OPTIONAL_PART_PARSE_FAILED', message: err?.message || String(err) });
    }
  }

  // 1.4 word/styles.xml (docDefaults + basedOn 继承 + tblStylePr)
  const stylesFile = zip?.file('word/styles.xml');
  if (stylesFile) {
    try {
      const xml = await stylesFile.async('text');
      const sDoc = parser.parseFromString(xml, 'application/xml');
      const docDefaults = sDoc.getElementsByTagNameNS(W_NS, 'docDefaults')?.[0];
      if (docDefaults) {
        const rPr = docDefaults.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
        if (rPr) {
          const rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
          defaults.font = getAttr(rFonts, 'eastAsia') || getAttr(rFonts, 'ascii') || null;
          defaults.asciiFont = getAttr(rFonts, 'ascii') || defaults.font;
          defaults.hAnsiFont = getAttr(rFonts, 'hAnsi') || defaults.asciiFont;
          defaults.csFont = getAttr(rFonts, 'cs') || defaults.asciiFont;
          defaults.sz = getAttr(rPr.getElementsByTagNameNS(W_NS, 'sz')?.[0], 'val');
          defaults.szCs = getAttr(rPr.getElementsByTagNameNS(W_NS, 'szCs')?.[0], 'val');
        }
        const pPr = docDefaults.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
        if (pPr) {
          const spacing = pPr.getElementsByTagNameNS(W_NS, 'spacing')?.[0];
          if (spacing) {
            const line = Number(getAttr(spacing, 'line'));
            const before = Number(getAttr(spacing, 'before'));
            const after = Number(getAttr(spacing, 'after'));
            if (Number.isFinite(line) && line > 0) defaults.lineSpacing = line;
            defaults.lineRule = getAttr(spacing, 'lineRule');
            if (Number.isFinite(before) && before >= 0) defaults.spaceBefore = before;
            if (Number.isFinite(after) && after >= 0) defaults.spaceAfter = after;
          }
        }
      }

      const rawStyles = {};
      for (const stNode of Array.from(sDoc.getElementsByTagNameNS(W_NS, 'style'))) {
        const styleId = getAttr(stNode, 'styleId');
        const styleType = getAttr(stNode, 'type');
        if (!styleId) continue;
        const basedOn = getAttr(stNode.getElementsByTagNameNS(W_NS, 'basedOn')?.[0], 'val');
        const rPr = stNode.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
        const pPr = stNode.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
        const rFonts = rPr?.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
        rawStyles[styleId] = {
          styleId,
          styleType,
          basedOn,
          font: getAttr(rFonts, 'eastAsia') || getAttr(rFonts, 'ascii'),
          asciiFont: getAttr(rFonts, 'ascii'),
          hAnsiFont: getAttr(rFonts, 'hAnsi'),
          csFont: getAttr(rFonts, 'cs'),
          sz: getAttr(rPr?.getElementsByTagNameNS(W_NS, 'sz')?.[0], 'val'),
          szCs: getAttr(rPr?.getElementsByTagNameNS(W_NS, 'szCs')?.[0], 'val'),
          align: getAttr(pPr?.getElementsByTagNameNS(W_NS, 'jc')?.[0], 'val'),
          outlineLvl: getAttr(pPr?.getElementsByTagNameNS(W_NS, 'outlineLvl')?.[0], 'val')
        };

        if (styleType === 'table') {
          const tblBorders = readBordersBlock(stNode.getElementsByTagNameNS(W_NS, 'tblBorders')?.[0]);
          const tblStylePrs = {};
          for (const tsp of Array.from(stNode.getElementsByTagNameNS(W_NS, 'tblStylePr'))) {
            const cond = getAttr(tsp, 'type');
            const shd = getAttr(tsp.getElementsByTagNameNS(W_NS, 'shd')?.[0], 'fill');
            if (cond) tblStylePrs[cond] = { shadingFill: shd };
          }
          defaults.tableStylesMap[styleId] = { basedOn, tblBorders, conditionalFormats: tblStylePrs };
        }
      }

      // 解析 basedOn 多级继承链
      const resolveChain = (id, visited = new Set()) => {
        const s = rawStyles[id];
        if (!s || visited.has(id)) return {};
        visited.add(id);
        const parent = s.basedOn ? resolveChain(s.basedOn, visited) : {};
        return {
          font: s.font || parent.font || null,
          asciiFont: s.asciiFont || parent.asciiFont || null,
          hAnsiFont: s.hAnsiFont || parent.hAnsiFont || null,
          csFont: s.csFont || parent.csFont || null,
          sz: s.sz || parent.sz || null,
          szCs: s.szCs || parent.szCs || null,
          align: s.align || parent.align || null,
          outlineLvl: s.outlineLvl ?? parent.outlineLvl ?? null
        };
      };
      for (const id of Object.keys(rawStyles)) {
        defaults.stylesMap[id] = resolveChain(id);
      }
    } catch (err) {
      defaults.warnings.push({ part: 'word/styles.xml', code: 'OPTIONAL_PART_PARSE_FAILED', message: err?.message || String(err) });
    }
  }

  return defaults;
}

export function extractParagraphStyle(pNode, docDefaults) {
  const pPr = pNode?.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
  const pStyleId = getAttr(pPr?.getElementsByTagNameNS(W_NS, 'pStyle')?.[0], 'val');
  const namedStyle = pStyleId ? docDefaults?.stylesMap?.[pStyleId] : null;
  const align = getAttr(pPr?.getElementsByTagNameNS(W_NS, 'jc')?.[0], 'val') || namedStyle?.align || null;
  const indNode = pPr?.getElementsByTagNameNS(W_NS, 'ind')?.[0];
  const indentLeft = indNode ? Number(getAttr(indNode, 'left')) || 0 : 0;
  const indentFirstLine = indNode ? Number(getAttr(indNode, 'firstLine')) || 0 : 0;
  const indentHanging = indNode ? Number(getAttr(indNode, 'hanging')) || 0 : 0;
  const tabs = readTabs(pPr);

  const spacingNode = pPr?.getElementsByTagNameNS(W_NS, 'spacing')?.[0];
  const lineSpacing = spacingNode ? Number(getAttr(spacingNode, 'line')) || null : docDefaults?.lineSpacing ?? null;
  const lineRule = getAttr(spacingNode, 'lineRule') || docDefaults?.lineRule || null;
  const spaceBefore = spacingNode ? Number(getAttr(spacingNode, 'before')) || null : docDefaults?.spaceBefore ?? null;
  const spaceAfter = spacingNode ? Number(getAttr(spacingNode, 'after')) || null : docDefaults?.spaceAfter ?? null;

  const keepNext = Boolean(pPr?.getElementsByTagNameNS(W_NS, 'keepNext')?.length);
  const keepLines = Boolean(pPr?.getElementsByTagNameNS(W_NS, 'keepLines')?.length);
  const pBdr = readBordersBlock(pPr?.getElementsByTagNameNS(W_NS, 'pBdr')?.[0]);
  const numPrNode = pPr?.getElementsByTagNameNS(W_NS, 'numPr')?.[0];
  const numPr = numPrNode
    ? { numId: getAttr(numPrNode.getElementsByTagNameNS(W_NS, 'numId')?.[0], 'val'), ilvl: getAttr(numPrNode.getElementsByTagNameNS(W_NS, 'ilvl')?.[0], 'val') || '0' }
    : null;

  const runs = pNode ? Array.from(pNode.getElementsByTagNameNS(W_NS, 'r')) : [];
  const hasTabNode = Boolean(pNode && pNode.getElementsByTagNameNS(W_NS, 'tab')?.length > 0);
  const pText = (pNode?.textContent || '').trim();
  const separator = hasTabNode ? 'tab' : (/^\d+(?:\.\d+)*\s+\S/.test(pText) ? 'space' : 'none');

  const extractRunProps = (rPr) => {
    if (!rPr) return null;
    const rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
    const eastAsia = getAttr(rFonts, 'eastAsia') || getAttr(rFonts, 'ascii') || namedStyle?.font || docDefaults?.font || null;
    const ascii = getAttr(rFonts, 'ascii') || eastAsia || namedStyle?.asciiFont || docDefaults?.asciiFont || null;
    const hAnsi = getAttr(rFonts, 'hAnsi') || ascii || namedStyle?.hAnsiFont || docDefaults?.hAnsiFont || null;
    const cs = getAttr(rFonts, 'cs') || ascii || namedStyle?.csFont || docDefaults?.csFont || null;
    const sz = getAttr(rPr.getElementsByTagNameNS(W_NS, 'sz')?.[0], 'val') || namedStyle?.sz || docDefaults?.sz || null;
    const szCs = getAttr(rPr.getElementsByTagNameNS(W_NS, 'szCs')?.[0], 'val') || namedStyle?.szCs || docDefaults?.szCs || null;
    const bNode = rPr.getElementsByTagNameNS(W_NS, 'b')?.[0];
    const bold = Boolean(bNode && getAttr(bNode, 'val') !== '0');
    const bCsNode = rPr.getElementsByTagNameNS(W_NS, 'bCs')?.[0];
    const bCs = Boolean(bCsNode && getAttr(bCsNode, 'val') !== '0');
    const iNode = rPr.getElementsByTagNameNS(W_NS, 'i')?.[0];
    const italic = Boolean(iNode && getAttr(iNode, 'val') !== '0');
    const iCsNode = rPr.getElementsByTagNameNS(W_NS, 'iCs')?.[0];
    const iCs = Boolean(iCsNode && getAttr(iCsNode, 'val') !== '0');
    const u = getAttr(rPr.getElementsByTagNameNS(W_NS, 'u')?.[0], 'val');
    const strike = Boolean(rPr.getElementsByTagNameNS(W_NS, 'strike')?.length);
    const vertAlign = getAttr(rPr.getElementsByTagNameNS(W_NS, 'vertAlign')?.[0], 'val');
    const color = getAttr(rPr.getElementsByTagNameNS(W_NS, 'color')?.[0], 'val');
    const highlight = getAttr(rPr.getElementsByTagNameNS(W_NS, 'highlight')?.[0], 'val');
    const charSpacing = Number(getAttr(rPr.getElementsByTagNameNS(W_NS, 'spacing')?.[0], 'val')) || null;
    return { font: eastAsia, asciiFont: ascii, hAnsiFont: hAnsi, csFont: cs, sz, szCs, bold, bCs, italic, iCs, u, strike, vertAlign, color, highlight, charSpacing };
  };

  const runEntries = runs.map((r) => {
    const style = extractRunProps(r.getElementsByTagNameNS(W_NS, 'rPr')?.[0]);
    if (!style) return null;
    const rawT = (r.textContent || '').replace(/\s+/g, '');
    const hasAlphaOrCjk = /[A-Za-z\u4e00-\u9fff]/.test(rawT);
    const weight = rawT.length * (hasAlphaOrCjk ? 10 : 1);
    return { style, weight };
  }).filter(Boolean);
  const runStyles = runEntries.map((e) => e.style);
  const dominantEntry = runEntries.reduce((best, cur) => (!best || cur.weight > best.weight ? cur : best), null);
  const firstR = dominantEntry?.style || extractRunProps(pPr?.getElementsByTagNameNS(W_NS, 'rPr')?.[0]) || {
    font: namedStyle?.font || docDefaults?.font || null,
    asciiFont: namedStyle?.asciiFont || docDefaults?.asciiFont || null,
    hAnsiFont: namedStyle?.hAnsiFont || docDefaults?.hAnsiFont || null,
    csFont: namedStyle?.csFont || docDefaults?.csFont || null,
    sz: namedStyle?.sz || docDefaults?.sz || null,
    szCs: namedStyle?.szCs || docDefaults?.szCs || null,
    bold: false, bCs: false, italic: false, iCs: false, u: null, strike: false, vertAlign: null, color: null, highlight: null, charSpacing: null
  };
  const hasMixedRuns = new Set(runStyles.map(rs => `${rs.bold}|${rs.sz}|${rs.color}|${rs.vertAlign}`)).size > 1;
  const seqRunMatch = pText.match(/^(\d+(?:\.\d+)+)/);
  const firstRunText = (runs[0]?.textContent || '').trim();
  const seqStyle = (seqRunMatch && /^\d/.test(firstRunText))
    ? extractRunProps(runs[0].getElementsByTagNameNS(W_NS, 'rPr')?.[0])
    : null;
  const seqDigitsLen = seqRunMatch ? seqRunMatch[1].replace(/\D/g, '').length : null;
  const seqTextLen = seqRunMatch ? seqRunMatch[1].length : null;
  const seqTabPos = seqRunMatch ? (tabs[0]?.pos || indentLeft || null) : null;

  return {
    text: pText,
    align,
    indentLeft,
    indentFirstLine,
    indentHanging,
    tabs,
    lineSpacing,
    lineRule,
    spaceBefore,
    spaceAfter,
    keepNext,
    keepLines,
    pBdr,
    numPr,
    separator,
    hasMixedRuns,
    seqStyle,
    seqDigitsLen,
    seqTextLen,
    seqTabPos,
    ...firstR
  };
}

/**
 * Layer 6-8: 从单元格 OOXML 节点提取完整样式原型（含多段 outlineLevels、富文本、表格行属性）
 */
export function extractCellStylePrototype(tcNode, trNode = null, docDefaults = null) {
  if (!tcNode) return null;
  const trPr = trNode?.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
  const trHeightNode = trPr?.getElementsByTagNameNS(W_NS, 'trHeight')?.[0];
  const rowHeightDxa = trHeightNode ? Number(getAttr(trHeightNode, 'val')) || null : null;
  const hRule = trHeightNode ? getAttr(trHeightNode, 'hRule') : null;
  const cantSplit = Boolean(trPr?.getElementsByTagNameNS(W_NS, 'cantSplit')?.length);
  const tblHeader = Boolean(trPr?.getElementsByTagNameNS(W_NS, 'tblHeader')?.length);

  const tcPr = tcNode.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
  const tcWNode = tcPr?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
  const widthTwips = tcWNode ? Number(getAttr(tcWNode, 'w')) || null : null;
  const widthType = tcWNode ? getAttr(tcWNode, 'type') : null;
  const gridSpan = Number(getAttr(tcPr?.getElementsByTagNameNS(W_NS, 'gridSpan')?.[0], 'val') || 1);
  const vMergeNode = tcPr?.getElementsByTagNameNS(W_NS, 'vMerge')?.[0];
  const vMerge = vMergeNode ? (getAttr(vMergeNode, 'val') || 'continue') : null;
  const vAlign = getAttr(tcPr?.getElementsByTagNameNS(W_NS, 'vAlign')?.[0], 'val');
  const textDirection = getAttr(tcPr?.getElementsByTagNameNS(W_NS, 'textDirection')?.[0], 'val');
  const noWrap = Boolean(tcPr?.getElementsByTagNameNS(W_NS, 'noWrap')?.length);
  const shadingFill = getAttr(tcPr?.getElementsByTagNameNS(W_NS, 'shd')?.[0], 'fill');
  const tcBorders = readBordersBlock(tcPr?.getElementsByTagNameNS(W_NS, 'tcBorders')?.[0]);
  const tcMar = readMarginsBlock(tcPr?.getElementsByTagNameNS(W_NS, 'tcMar')?.[0]);

  const ps = Array.from(tcNode.getElementsByTagNameNS(W_NS, 'p'));
  const paragraphs = ps.map(p => extractParagraphStyle(p, docDefaults));
  const firstP = paragraphs[0] || {};
  const hasSoftBr = Boolean(tcNode.getElementsByTagNameNS(W_NS, 'br')?.length);
  const lineBreakMode = ps.length > 1 ? 'multi_p' : (hasSoftBr ? 'soft_br' : 'single');

  return {
    rowHeightDxa,
    hRule,
    cantSplit,
    tblHeader,
    widthTwips,
    widthType,
    gridSpan,
    vMerge,
    vAlign,
    textDirection,
    noWrap,
    shadingFill,
    tcBorders,
    tcMar,
    lineBreakMode,
    paragraphsCount: ps.length,
    paragraphs,
    ...firstP
  };
}

export function isCellNodeExplicitlyBold(tcNode) {
  if (!tcNode || typeof tcNode.getElementsByTagNameNS !== 'function') return false;
  const bNodes = Array.from(tcNode.getElementsByTagNameNS(W_NS, 'b'));
  if (bNodes.length === 0) return false;
  return bNodes.some((b) => {
    const v = b.getAttributeNS(W_NS, 'val') || b.getAttribute('w:val');
    return v !== '0' && v !== 'false';
  });
}

export function hasCellNodeShading(tcNode) {
  if (!tcNode || typeof tcNode.getElementsByTagNameNS !== 'function') return false;
  const shd = tcNode.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'shd')?.[0];
  if (!shd) return false;
  const fill = shd.getAttributeNS(W_NS, 'fill') || shd.getAttribute('w:fill') || '';
  return Boolean(fill && fill !== 'auto');
}

