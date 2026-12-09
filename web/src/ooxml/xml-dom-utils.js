export const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
export const A_NS = 'http://schemas.openxmlformats.org/drawingml/2006/main';
export const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
export const PKG_REL_NS = 'http://schemas.openxmlformats.org/package/2006/relationships';
export const WP_NS = 'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing';

export const parser = () => new DOMParser();
export const serializer = () => new XMLSerializer();

export class DocxEngineError extends Error {
  constructor(message, code = 'DOCX_ERROR') {
    super(message);
    this.name = 'DocxEngineError';
    this.code = code;
  }
}

export const localName = (node) => (node?.localName || node?.nodeName || '').split(':').pop();
export const directChildren = (node, name) => Array.from(node?.childNodes || []).filter((child) => child.nodeType === 1 && (!name || localName(child) === name));
export const descendants = (node, name) => Array.from(node?.getElementsByTagNameNS?.(W_NS, name) || []);
export const descendantsAny = (node, name) => Array.from(node?.getElementsByTagName?.(`w:${name}`) || []);
export const firstChild = (node, name) => directChildren(node, name)[0] || null;

export function attr(node, namespace, name, fallback = null) {
  if (!node) return fallback;
  return node.getAttributeNS?.(namespace, name)
    ?? node.getAttribute?.(`w:${name}`)
    ?? node.getAttribute?.(name)
    ?? fallback;
}

export function anyAttr(node, namespace, name, fallback = null) {
  if (!node) return fallback;
  return node.getAttributeNS?.(namespace, name)
    ?? node.getAttribute?.(name)
    ?? fallback;
}

export function boolValue(node, fallback = true) {
  if (!node) return fallback;
  const value = attr(node, W_NS, 'val');
  return value == null || !['0', 'false', 'off', 'no'].includes(String(value).toLowerCase());
}

export function numberValue(node, name) {
  const value = attr(node, W_NS, name);
  return value == null ? null : Number.isNaN(Number(value)) ? value : Number(value);
}

export function parseXml(text, label) {
  const xml = parser().parseFromString(text, 'application/xml');
  const parserError = xml.getElementsByTagName?.('parsererror')?.[0];
  if (parserError) throw new DocxEngineError(`${label} 不是有效的 XML：${parserError.textContent}`, 'INVALID_XML');
  return xml;
}

function formatNumber(value, format) {
  const number = Number(value || 1);
  if (format === 'lowerLetter' || format === 'upperLetter') {
    let result = '';
    let current = number;
    while (current > 0) {
      current -= 1;
      result = String.fromCharCode(97 + (current % 26)) + result;
      current = Math.floor(current / 26);
    }
    return format === 'upperLetter' ? result.toUpperCase() : result;
  }
  if (format === 'lowerRoman' || format === 'upperRoman') {
    const values = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
    let result = '';
    let current = number;
    for (const [unit, glyph] of values) {
      while (current >= unit) {
        result += glyph;
        current -= unit;
      }
    }
    return format === 'upperRoman' ? result.toUpperCase() : result;
  }
  return String(number);
}


export function parseNumberingDefinitions(xmlText) {
  if (!xmlText) return { nums: new Map(), abstracts: new Map() };
  const xml = parseXml(xmlText, 'word/numbering.xml');
  const abstracts = new Map();
  for (const abstract of descendants(xml, 'abstractNum')) {
    const id = attr(abstract, W_NS, 'abstractNumId');
    const levels = new Map();
    for (const level of directChildren(abstract, 'lvl')) {
      const ilvl = Number(attr(level, W_NS, 'ilvl') || 0);
      levels.set(ilvl, {
        start: Number(attr(firstChild(level, 'start'), W_NS, 'val') || 1),
        format: attr(firstChild(level, 'numFmt'), W_NS, 'val') || 'decimal',
        text: attr(firstChild(level, 'lvlText'), W_NS, 'val') || `%${ilvl + 1}`,
      });
    }
    abstracts.set(String(id), levels);
  }
  const nums = new Map();
  for (const num of descendants(xml, 'num')) {
    const id = attr(num, W_NS, 'numId');
    const abstractId = attr(firstChild(num, 'abstractNumId'), W_NS, 'val');
    nums.set(String(id), abstracts.get(String(abstractId)) || new Map());
  }
  return { nums, abstracts };
}


function numberingTextForParagraph(paragraph, numbering) {
  if (!numbering?.definitions) return '';
  const pPr = firstChild(paragraph, 'pPr');
  const numPr = firstChild(pPr, 'numPr');
  if (!numPr) return '';
  const numId = attr(firstChild(numPr, 'numId'), W_NS, 'val');
  const ilvl = Number(attr(firstChild(numPr, 'ilvl'), W_NS, 'val') || 0);
  const levels = numbering.definitions.nums.get(String(numId));
  const level = levels?.get(ilvl);
  if (!level) return '';
  const key = String(numId);
  const counters = numbering.state[key] || (numbering.state[key] = []);
  const previous = counters[ilvl] || 0;
  counters[ilvl] = previous ? previous + 1 : level.start;
  for (let index = ilvl + 1; index < counters.length; index += 1) counters[index] = 0;
  const label = level.text.replace(/%(\d+)/g, (_, token) => {
    const index = Number(token) - 1;
    const referenced = levels.get(index) || level;
    return formatNumber(counters[index] || referenced.start, referenced.format);
  });
  return label;
}


function directProperties(node) {
  if (!node) return {};
  return Object.fromEntries(directChildren(node).map((child) => [localName(child), Object.fromEntries(
    Array.from(child.attributes || []).map((item) => [localName(item), item.value]),
  )]));
}


export function parseRunFormat(run) {
  const props = firstChild(run, 'rPr');
  const fonts = firstChild(props, 'rFonts');
  const color = firstChild(props, 'color');
  const size = firstChild(props, 'sz');
  const format = {
    bold: boolValue(firstChild(props, 'b'), false),
    italic: boolValue(firstChild(props, 'i'), false),
    underline: attr(firstChild(props, 'u'), W_NS, 'val'),
    strike: boolValue(firstChild(props, 'strike'), false),
    font: attr(fonts, W_NS, 'eastAsia') || attr(fonts, W_NS, 'ascii'),
    sizeHalfPoints: attr(size, W_NS, 'val'),
    color: attr(color, W_NS, 'val'),
    highlight: attr(firstChild(props, 'highlight'), W_NS, 'val'),
    verticalAlignment: attr(firstChild(props, 'vertAlign'), W_NS, 'val'),
    direct: directProperties(props),
  };
  return format;
}


export function parseParagraphFormat(paragraph) {
  const props = firstChild(paragraph, 'pPr');
  const indent = firstChild(props, 'ind');
  const spacing = firstChild(props, 'spacing');
  return {
    style: attr(firstChild(props, 'pStyle'), W_NS, 'val'),
    alignment: attr(firstChild(props, 'jc'), W_NS, 'val'),
    indent: Object.fromEntries(['left', 'right', 'firstLine', 'hanging'].map((name) => [name, attr(indent, W_NS, name)])),
    spacing: Object.fromEntries(['before', 'after', 'line', 'lineRule'].map((name) => [name, attr(spacing, W_NS, name)])),
    direct: directProperties(props),
  };
}


function parseBorderSet(node) {
  const result = {};
  for (const border of directChildren(node)) {
    result[localName(border)] = {
      val: attr(border, W_NS, 'val'),
      size: attr(border, W_NS, 'sz'),
      color: attr(border, W_NS, 'color'),
      space: attr(border, W_NS, 'space'),
    };
  }
  return result;
}


export function parseTableProperties(tbl) {
  const props = firstChild(tbl, 'tblPr');
  const borders = firstChild(props, 'tblBorders');
  const shading = firstChild(props, 'shd');
  const width = firstChild(props, 'tblW');
  return {
    width: { value: attr(width, W_NS, 'w'), type: attr(width, W_NS, 'type') },
    alignment: attr(firstChild(props, 'jc'), W_NS, 'val'),
    layout: attr(firstChild(props, 'tblLayout'), W_NS, 'type'),
    borders: parseBorderSet(borders),
    shading: { fill: attr(shading, W_NS, 'fill'), pattern: attr(shading, W_NS, 'val') },
    direct: directProperties(props),
  };
}


export function parseRowProperties(row) {
  const props = firstChild(row, 'trPr');
  const height = firstChild(props, 'trHeight');
  return {
    height: { value: attr(height, W_NS, 'val'), rule: attr(height, W_NS, 'hRule') },
    cantSplit: boolValue(firstChild(props, 'cantSplit'), false),
    header: boolValue(firstChild(props, 'tblHeader'), false),
    gridBefore: numberValue(firstChild(props, 'gridBefore'), 'val') || 0,
    gridAfter: numberValue(firstChild(props, 'gridAfter'), 'val') || 0,
    direct: directProperties(props),
  };
}


export function parseCellProperties(cell) {
  const props = firstChild(cell, 'tcPr');
  const width = firstChild(props, 'tcW');
  const span = firstChild(props, 'gridSpan');
  const vertical = firstChild(props, 'vMerge');
  const shading = firstChild(props, 'shd');
  const margins = firstChild(props, 'tcMar');
  return {
    width: { value: attr(width, W_NS, 'w'), type: attr(width, W_NS, 'type') },
    gridSpan: Math.max(1, Number(attr(span, W_NS, 'val') || 1)),
    vMerge: vertical ? (attr(vertical, W_NS, 'val') || 'continue') : null,
    shading: { fill: attr(shading, W_NS, 'fill'), pattern: attr(shading, W_NS, 'val') },
    margins: Object.fromEntries(directChildren(margins).map((item) => [localName(item), {
      value: attr(item, W_NS, 'w'), type: attr(item, W_NS, 'type'),
    }])),
    borders: parseBorderSet(firstChild(props, 'tcBorders')),
    verticalAlignment: attr(firstChild(props, 'vAlign'), W_NS, 'val'),
    direct: directProperties(props),
  };
}


export function parseRun(run) {
  const textNodes = descendants(run, 't');
  const textParts = [];
  for (const child of Array.from(run.childNodes || [])) {
    if (child.nodeType !== 1) continue;
    if (localName(child) === 't') textParts.push(child.textContent || '');
    if (localName(child) === 'tab') textParts.push('\t');
    if (localName(child) === 'br' || localName(child) === 'cr') textParts.push('\n');
  }
  const blips = Array.from(run.getElementsByTagNameNS?.(A_NS, 'blip') || []);
  const images = blips.map((blip) => ({
    rid: blip.getAttributeNS?.(R_NS, 'embed') || blip.getAttribute?.('r:embed'),
    node: blip,
    extent: (() => {
      const drawing = blip.parentNode?.parentNode?.parentNode;
      const extent = drawing?.getElementsByTagNameNS?.(WP_NS, 'extent')?.[0];
      return extent ? { widthEmu: extent.getAttribute('cx'), heightEmu: extent.getAttribute('cy') } : null;
    })(),
  })).filter((image) => image.rid);
  return {
    node: run,
    textNodes,
    text: textParts.join(''),
    bold: parseRunFormat(run).bold,
    format: parseRunFormat(run),
    images,
  };
}


export function parseParagraph(paragraph, numbering = null, options = {}) {
  const runs = descendants(paragraph, 'r').map(parseRun);
  const segments = [];
  for (const run of runs) {
    if (run.text) segments.push({ type: 'text', text: run.text, run });
    for (const image of run.images) segments.push({ type: 'image', image, run });
  }
  const hasImages = segments.some((segment) => segment.type === 'image');
  let rawText = segments.filter((segment) => segment.type === 'text').map((segment) => segment.text).join('');
  const imgPlaceholder = options?.imagePlaceholderText ? String(options.imagePlaceholderText) : '';
  if (!rawText && hasImages && imgPlaceholder) {
    rawText = imgPlaceholder;
  }
  const numberingText = numberingTextForParagraph(paragraph, numbering);
  return {
    node: paragraph,
    text: `${numberingText}${rawText}`,
    rawText,
    numberingText,
    hasImages,
    runs,
    segments,
    format: parseParagraphFormat(paragraph),
  };
}


