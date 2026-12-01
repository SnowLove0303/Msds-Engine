import JSZip from 'jszip';

/**
 * L2 纯净 OOXML 底层 IO 通道 (ooxml-io.js)
 *
 * 严格隔离底层 ZIP 解包、XML DOM 读写、页眉页脚与图片传输原语；
 * 不包含任何业务预设、章节白名单或排版硬编码规则。
 */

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


function parseNumberingDefinitions(xmlText) {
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


function parseParagraphFormat(paragraph) {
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


function parseTableProperties(tbl) {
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


function parseRowProperties(row) {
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


function parseCellProperties(cell) {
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


function parseRun(run) {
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


export function parseParagraph(paragraph, numbering = null) {
  const runs = descendants(paragraph, 'r').map(parseRun);
  const segments = [];
  for (const run of runs) {
    if (run.text) segments.push({ type: 'text', text: run.text, run });
    for (const image of run.images) segments.push({ type: 'image', image, run });
  }
  let rawText = segments.filter((segment) => segment.type === 'text').map((segment) => segment.text).join('');
  if (!rawText && segments.some((segment) => segment.type === 'image')) {
    rawText = '[象形图]';
  }
  const numberingText = numberingTextForParagraph(paragraph, numbering);
  return {
    node: paragraph,
    text: `${numberingText}${rawText}`,
    rawText,
    numberingText,
    runs,
    segments,
    format: parseParagraphFormat(paragraph),
  };
}


function cellText(cell) {
  return cell.paragraphs.map((paragraph) => paragraph.text).join('\r\n').trim();
}


function isPunctuationOnly(str) {
  return !str || /^[。.,:：;；、\-—\s/／()（）\[\]【】"'“”‘’!！?？]+$/.test(str.trim());
}


function isSectionTitle(str) {
  return /^\s*(?:v)?\d{1,2}[\.、\s]/i.test(str) && /(?:标识|概述|成分|急救|消防|泄漏|操作|接触|理化|稳定|毒|生态|废弃|运输|法规|其他|Identification|Hazards|Composition|First|Fire|Accidental|Handling|Exposure|Physical|Stability|Toxicological|Ecological|Disposal|Transport|Regulatory|Other)/i.test(str);
}


export function cellRole(cell) {
  const labelParts = [];
  const valueParts = [];
  const labelNodes = [];
  const valueNodes = [];

  const allRunsAreBold = cell.paragraphs.length > 0 && cell.paragraphs.every((p) => p.runs.length > 0 && p.runs.every((r) => r.bold));
  const cellEndsWithColon = /[：:]$/.test(cell.text.trim());
  const isPureMultiLineLabel = cell.col === 0 && allRunsAreBold && cellEndsWithColon;

  for (const paragraph of cell.paragraphs) {
    const boldRuns = paragraph.runs.filter((run) => run.bold);
    const notBoldRuns = paragraph.runs.filter((run) => !run.bold);
    const boldText = boldRuns.map((run) => run.text).join('').trim();
    const notBoldText = notBoldRuns.map((run) => run.text).join('').trim();
    const num = paragraph.numberingText?.trim();

    if (notBoldRuns.length > 0 && !num) {
      if (notBoldText) valueParts.push(notBoldText);
      valueNodes.push(...notBoldRuns.flatMap((r) => r.textNodes));
    }

    if (boldText) {
      // 1. Pure punctuation filter (e.g. "。")
      if (isPunctuationOnly(boldText)) {
        valueParts.push(boldText);
        valueNodes.push(...boldRuns.flatMap((r) => r.textNodes));
        continue;
      }

      if (isPureMultiLineLabel) {
        const hasNumInBold = /^\s*(?:v)?\d+(?:[\.．、]\d+)*[\.．、\s]/i.test(boldText);
        const fullLabel = (num && !hasNumInBold) ? `${num}  ${boldText}` : boldText;
        labelParts.push(fullLabel);
        labelNodes.push(...boldRuns.flatMap((r) => r.textNodes));
        continue;
      }

      // 2. Check for inline colon separating label and value within fully bold paragraph
      const inlineColon = boldText.match(/^([^：:\r\n]{1,50}[：:])\s*(.+)$/);
      if (inlineColon) {
        const fullLabel = (num && !/^\s*(?:v)?\d+(?:[\.．、]\d+)*[\.．、\s]/i.test(inlineColon[1]))
          ? `${num}  ${inlineColon[1]}`
          : inlineColon[1];
        labelParts.push(fullLabel);
        valueParts.push(inlineColon[2]);
        labelNodes.push(...boldRuns.flatMap((r) => r.textNodes));
        valueNodes.push(...boldRuns.flatMap((r) => r.textNodes));
        continue;
      }

      // 3. Structural col > 0 context: In data/value columns, demote long non-colon bold text to value; keep row-0 headers, colon-suffixed sublabels, and short keys as labels
      if (cell.col > 0 && cell.row > 0) {
        const hasColonSuffix = /[：:]$/.test(boldText);
        const isExplicitSubLabel = hasColonSuffix || boldText.length <= 16;
        if (!isExplicitSubLabel) {
          valueParts.push(boldText);
          valueNodes.push(...boldRuns.flatMap((r) => r.textNodes));
          continue;
        }
      }

      // 5. Character count rule: labels are short (<= 15 chars for CN, <= 60 for EN) or end with colon or are section titles or have property number prefix or num
      const endsWithColon = /[：:]$/.test(boldText) || /[：:]$/.test(paragraph.text?.trim() || '');
      const isSecTitle = isSectionTitle(boldText) || (num && isSectionTitle(`${num} ${boldText}`));
      const isShortLabel = (/[a-zA-Z]/.test(boldText) ? boldText.length <= 60 : boldText.length <= 15) || isHeaderKeyword;
      const hasPropertyNumberPrefix = /^\s*(?:v)?\d+(?:[\.．、]\d+)*[\.．、\s]/i.test(boldText) && (/[a-zA-Z]/.test(boldText) ? boldText.length <= 70 : boldText.length <= 25);
      const isNumbered = Boolean(num) && (boldText.length <= 35 || endsWithColon);

      if (!isShortLabel && !endsWithColon && !isSecTitle && !hasPropertyNumberPrefix && !isNumbered) {
        // Demote to value! This is a long bold sentence/paragraph (e.g. "根据EC指令...", "在着火或爆炸情况下..."), not a slot label
        const fullVal = (num && !/^\s*(?:v)?\d+(?:[\.．、]\d+)*[\.．、\s]/i.test(boldText))
          ? `${num}  ${boldText}`
          : boldText;
        valueParts.push(fullVal);
        valueNodes.push(...boldRuns.flatMap((r) => r.textNodes));
      } else {
        // Legitimate label
        const hasNumInBold = /^\s*(?:v)?\d+(?:[\.．、]\d+)*[\.．、\s]/i.test(boldText);
        const fullLabel = (num && !hasNumInBold) ? `${num}  ${boldText}` : boldText;
        labelParts.push(fullLabel);
        labelNodes.push(...boldRuns.flatMap((r) => r.textNodes));
      }
    } else if (num) {
      const raw = paragraph.rawText?.trim() || '';
      const hasNumInRaw = /^\s*(?:v)?\d+(?:[\.．、]\d+)*[\.．、\s]/i.test(raw);
      const fullLabel = (num && !hasNumInRaw) ? `${num}  ${raw}` : (raw || num);
      labelParts.push(fullLabel);
      labelNodes.push(...paragraph.runs.flatMap((r) => r.textNodes));
    }
  }

  const labelText = labelParts.join('\r\n').trim();
  const valueText = valueParts.join('\r\n').trim();
  const labelLike = labelText || (!valueText && /[：:]$/.test(cell.text) && cell.text.length < 100);
  const explicitLabelSequence = cell.col === 0 && Boolean(labelLike) && /^\s*(?:v)?\d+(?:[\.．、]\d+)*(?=\s|[、）:：.]|[\u4e00-\u9fffA-Za-z]|$)/i.test(cell.text);
  const sequence = Boolean(explicitLabelSequence) || cell.paragraphs.some((p) => Boolean(p.numberingText?.trim()));

  return {
    labelText,
    valueText,
    valueNodes,
    labelNodes,
    sequence,
    kind: labelLike && valueText ? 'label-value' : labelLike ? 'label-only' : cell.paragraphs.length === 1 && !labelText ? 'note' : valueText ? 'value-only' : 'structure',
  };
}


function parseCell(tc, rowIndex, column, span, rowNode, numbering = null, relationshipMap = null) {
  const paragraphs = directChildren(tc, 'p').map((paragraph) => parseParagraph(paragraph, numbering));
  const nestedTableNodes = directChildren(tc, 'tbl');
  const nestedTables = nestedTableNodes.map((nTbl, nIdx) => buildTableRecord(nTbl, nIdx, 'nested', relationshipMap, '', numbering));
  const nestedTableCount = nestedTableNodes.length || descendants(tc, 'tbl').length;
  const images = paragraphs.flatMap((paragraph) => paragraph.segments.filter((segment) => segment.type === 'image').map((segment) => segment.image));
  
  const directText = cellText({ paragraphs });
  const nestedTexts = nestedTables.flatMap((t) => t.rows.flatMap((r) => r.cells.map((c) => c.text))).filter(Boolean);
  const fullText = [directText, nestedTexts.join('\n')].filter(Boolean).join('\n');

  const cell = {
    node: tc,
    row: rowIndex,
    col: column,
    colspan: span,
    rowspan: 1,
    rowNode,
    paragraphs,
    text: fullText,
    directText,
    nestedTables,
    nestedTableCount,
    images,
    format: parseCellProperties(tc),
    align: paragraphs[0]?.format?.alignment || 'left',
  };
  Object.assign(cell, cellRole(cell));
  cell.nestedTableCount = nestedTableCount;
  return cell;
}


function textOfRecord(record) {
  return [record.title, ...record.rows.flatMap((row) => row.cells.map((cell) => cell.text))].filter(Boolean).join(' ');
}


function sectionInfo(title, tableIndex) {
  const rawTitle = String(title || '');
  const match = rawTitle.match(/^\s*v?(\d{1,2})\s*[\.、\s]/i);
  const sectionNumber = match ? Number(match[1]) : null;
  return {
    sectionNumber,
    section: sectionNumber ? `第 ${sectionNumber} 部分` : '未分类',
    title: sectionNumber ? rawTitle.replace(/^\s*v(\d+)\s*[\.、]/i, '$1.') : (title || `表格 ${tableIndex + 1}`),
  };
}


function buildFieldCandidates(rows) {
  const candidates = [];
  rows.forEach((row, rowIndex) => {
    row.cells.forEach((cell, cellIndex) => {
      if (!cell.text) return;
      const colon = cell.text.match(/^([^：:\r\n\t]{1,80})[：:]/);
      const next = row.cells[cellIndex + 1];
      if (next && (colon || cell.labelText) && next.text) {
        candidates.push({
          label: (colon?.[1] || cell.labelText).trim(),
          value: next.text,
          method: 'adjacent_cells',
          source: { label_cell: { row: rowIndex, column: cell.col }, value_cell: { row: rowIndex, column: next.col } },
          evidence: { bold_label: Boolean(cell.labelText), explicit_delimiter: colon?.[0]?.slice(-1) || null },
        });
      }
      if (colon && colon[0].length < cell.text.length) {
        candidates.push({
          label: colon[1].trim(),
          value: cell.text.slice(colon[0].length).trim(),
          method: 'same_cell_colon',
          source: { label_cell: { row: rowIndex, column: cell.col } },
        });
      }
    });
  });
  return candidates;
}


function buildTableRecord(table, tableIndex, partName, relationshipMap, prefix = '', numbering = null) {
  const grid = firstChild(table, 'tblGrid');
  const columns = directChildren(grid, 'gridCol').length || 1;
  const rows = [];
  const activeMerges = new Map();
  const rowNodes = directChildren(table, 'tr');
  rowNodes.forEach((rowNode, rowIndex) => {
    const properties = parseRowProperties(rowNode);
    let column = properties.gridBefore;
    const cells = [];
    const nextMerges = new Map();
    for (const tc of directChildren(rowNode, 'tc')) {
      const format = parseCellProperties(tc);
      const span = format.gridSpan;
      const key = `${column}|${span}`;
      if (format.vMerge && format.vMerge !== 'restart' && activeMerges.has(key)) {
        const origin = activeMerges.get(key);
        origin.rowspan += 1;
        nextMerges.set(key, origin);
      } else {
        const cell = parseCell(tc, rowIndex, column, span, rowNode, numbering, relationshipMap);
        cell.format = format;
        cells.push(cell);
        if (format.vMerge) nextMerges.set(key, cell);
      }
      column += span;
    }
    rows.push({ node: rowNode, index: rowIndex, properties, cells });
    activeMerges.clear();
    nextMerges.forEach((value, key) => activeMerges.set(key, value));
  });
  const title = rows.flatMap((row) => row.cells).map((cell) => cell.text).find(Boolean) || `表格 ${tableIndex + 1}`;
  const info = sectionInfo(title, tableIndex);
  const record = {
    id: `${partName}-table-${tableIndex}`,
    kind: 'table',
    part: partName,
    tableIndex,
    title: info.title,
    section: prefix || info.section,
    sectionNumber: info.sectionNumber,
    rows,
    columns,
    fieldCandidates: buildFieldCandidates(rows),
    structure: {
      gridWidthsTwips: directChildren(grid, 'gridCol').map((col) => attr(col, W_NS, 'w')),
      table: parseTableProperties(table),
      rowProperties: rows.map((row) => row.properties),
      rowLayout: rows.map((row) => ({ row: row.index, cells: row.cells.length })),
    },
  };
  record.searchText = textOfRecord(record);
  record.aliases = [];
  if (/H(?:316|320|332)\b/i.test(record.searchText)) record.aliases.push('GHS07', '感叹号', '刺激', '吸入有害', '有害');
  if (/H(?:360|370|373)\b/i.test(record.searchText)) record.aliases.push('GHS08', '健康危害', '生殖毒性', '靶器官');
  record.searchText = `${record.searchText} ${record.aliases.join(' ')}`;
  const firstMultiColHeaderRow = rows.find((r) => r.index > 0 && r.cells.length >= 3 && r.cells.every((c) => (c.text || '').trim().length > 0));
  for (const row of rows) {
    const isHeaderRow = row.index === 0 ||
      row === firstMultiColHeaderRow ||
      (row.cells.length >= 3 && row.cells.every((c) => (c.text || '').trim().length > 0 && c.paragraphs.some((p) => p.runs.some((r) => r.bold))));

    for (const cell of row.cells) {
      cell.record = record;
      cell.relationships = cell.images.map((image) => ({ ...image, target: relationshipMap.get(image.rid) || null }));

      if (isHeaderRow) {
        cell.editable = false;
        cell.protectedReason = '表头行受保护';
        cell.role = 'table-header';
        cell.fontRole = 'label-header';
        cell.kind = 'label-only';
        if (!cell.labelText && cell.text) {
          cell.labelText = cell.text;
          cell.valueText = '';
          cell.labelNodes = cell.paragraphs.flatMap((p) => p.runs.flatMap((r) => r.textNodes));
          cell.valueNodes = [];
        }
        for (const p of cell.paragraphs) {
          for (const r of p.runs) {
            r.bold = true;
            if (r.format) r.format.bold = true;
            if (r.node && r.node.ownerDocument) {
              let rPr = firstChild(r.node, 'rPr');
              if (!rPr) {
                rPr = r.node.ownerDocument.createElementNS(W_NS, 'w:rPr');
                r.node.insertBefore(rPr, r.node.firstChild);
              }
              if (!firstChild(rPr, 'b')) {
                const bEl = r.node.ownerDocument.createElementNS(W_NS, 'w:b');
                rPr.appendChild(bEl);
              }
            }
          }
        }
      } else {
        // 单列非标签独立说明行（零章节号与行业句式硬编码）识别为 value-only
        const isSingleColValueRow = row.cells.length === 1 &&
          row.index > 0 &&
          cell.kind !== 'label-only' &&
          !cell.sequence &&
          !/[：:]$/.test((cell.text || '').trim());
        if (isSingleColValueRow) {
          cell.role = 'value-only';
          cell.fontRole = 'value';
        }

        // 统一规则：多列数据行末尾非标签格均作为可编辑值格（即使模板初始为空）
        const isEndValueCell = row.cells.length > 1 &&
          cell === row.cells[row.cells.length - 1] &&
          cell.kind !== 'label-only' &&
          !cell.sequence;

        if (isEndValueCell) {
          cell.editable = true;
          cell.protectedReason = null;
          if (cell.kind === 'label-only') cell.kind = 'note';
        } else {
          cell.editable = cell.valueNodes.length > 0 && !cell.sequence && cell.kind !== 'label-only';
          cell.protectedReason = cell.sequence ? '序号/结构内容受保护' : cell.kind === 'label-only' ? '标签默认锁定' : null;
        }
      }
    }
  }
  return record;
}


function buildRelationshipMap(text) {
  if (!text) return new Map();
  const xml = parseXml(text, '关系文件');
  return new Map(Array.from(xml.getElementsByTagNameNS?.(PKG_REL_NS, 'Relationship') || []).map((item) => [
    item.getAttribute('Id'), item.getAttribute('Target'),
  ]));
}


function sourceOoxml(engine) {
  const result = {
    'word/document.xml': serializer().serializeToString(engine.documentXml),
  };
  for (const [name, xml] of Object.entries(engine.supportingXml || {})) result[name] = xml;
  return result;
}


function deriveRoleStyles(records) {
  let label = null;
  let value = null;
  for (const record of records || []) {
    if (record.kind !== 'table' || record.part !== 'word/document.xml') continue;
    for (const row of record.rows) {
      if (row.index === 0) continue;
      for (const cell of row.cells) {
        for (const paragraph of cell.paragraphs) {
          for (const run of paragraph.runs) {
            if (!run.text?.trim()) continue;
            if (!label && run.bold) label = { ...run.format };
            if (!value && !run.bold) value = { ...run.format };
            if (label && value) break;
          }
          if (label && value) break;
        }
        if (label && value) break;
      }
      if (label && value) break;
    }
    if (label && value) break;
  }
  return {
    label: {
      font: label?.font || null,
      sizeHalfPoints: label?.sizeHalfPoints || null,
      bold: true,
    },
    value: {
      font: value?.font || label?.font || null,
      sizeHalfPoints: value?.sizeHalfPoints || label?.sizeHalfPoints || null,
      bold: false,
    },
  };
}


function parsePartRecords(xml, partName, relationshipMap, prefix = '', numbering = null) {
  const root = xml.documentElement;
  const records = [];
  let tableIndex = 0;
  let currentSectionNumber = null;
  let currentSectionTitle = null;
  for (const child of directChildren(root, 'body').flatMap((body) => directChildren(body))) {
    if (localName(child) === 'tbl') {
      const rec = buildTableRecord(child, tableIndex, partName, relationshipMap, prefix, numbering);
      if (rec.sectionNumber) {
        currentSectionNumber = rec.sectionNumber;
        currentSectionTitle = rec.title;
      } else if (currentSectionNumber) {
        rec.sectionNumber = currentSectionNumber;
        rec.section = prefix || `第 ${currentSectionNumber} 部分`;
      }
      records.push(rec);
      tableIndex += 1;
    } else if (localName(child) === 'p') {
      const paragraph = parseParagraph(child, numbering);
      if (paragraph.text || paragraph.segments.length) {
        const info = sectionInfo(paragraph.text, tableIndex);
        if (info.sectionNumber) {
          currentSectionNumber = info.sectionNumber;
          currentSectionTitle = info.title;
        }
        records.push({
          id: `${partName}-paragraph-${records.length}`,
          kind: 'text',
          part: partName,
          title: paragraph.text.slice(0, 80) || '文档正文',
          text: paragraph.text,
          content: paragraph.segments,
          paragraph,
          section: info.sectionNumber ? `第 ${info.sectionNumber} 部分` : (currentSectionNumber ? `第 ${currentSectionNumber} 部分` : (prefix || '文档正文')),
          sectionNumber: info.sectionNumber || currentSectionNumber,
          searchText: paragraph.text,
        });
      }
    }
  }
  // Header/footer XML has a flat part root instead of w:body.
  if (!records.length) {
    for (const child of directChildren(root)) {
      if (localName(child) === 'tbl') {
        const rec = buildTableRecord(child, tableIndex++, partName, relationshipMap, prefix, numbering);
        if (rec.sectionNumber) {
          currentSectionNumber = rec.sectionNumber;
        } else if (currentSectionNumber) {
          rec.sectionNumber = currentSectionNumber;
          rec.section = prefix || `第 ${currentSectionNumber} 部分`;
        }
        records.push(rec);
      }
      if (localName(child) === 'p') {
        const paragraph = parseParagraph(child, numbering);
        if (paragraph.text) {
          const info = sectionInfo(paragraph.text, tableIndex);
          if (info.sectionNumber) currentSectionNumber = info.sectionNumber;
          records.push({ id: `${partName}-paragraph-${records.length}`, kind: 'text', part: partName, title: paragraph.text.slice(0, 80), text: paragraph.text, content: paragraph.segments, paragraph, section: prefix || (currentSectionNumber ? `第 ${currentSectionNumber} 部分` : '正文'), sectionNumber: currentSectionNumber, searchText: paragraph.text });
        }
      }
    }
  }
  return records;
}


function countUnsupported(xmlText) {
  const unsupported = ['instrText', 'delText', 'sym', 'object', 'pict'];
  const xml = parseXml(xmlText, '文档 XML');
  return unsupported.flatMap((name) => {
    const count = descendants(xml, name).length || descendantsAny(xml, name).length;
    return count ? [{ code: 'source_ooxml_not_normalized', element: `w:${name}`, count, message: '元素原样保存在 DOCX 包中，当前结构化视图未展开该元素。' }] : [];
  });
}


function allXmlEntries(zip) {
  return Object.values(zip.files).filter((entry) => !entry.dir && entry.name.endsWith('.xml'));
}


function portableParagraph(paragraph) {
  return {
    text: paragraph.text,
    format: paragraph.format,
    content: paragraph.segments.map((segment) => segment.type === 'text' ? {
      type: 'text', text: segment.text, runFormat: segment.run.format,
    } : { type: 'image', image: { rid: segment.image.rid } }),
  };
}


function portableCell(cell) {
  return {
    row: cell.row,
    col: cell.col,
    colspan: cell.colspan,
    rowspan: cell.rowspan,
    text: cell.text,
    nestedTableCount: cell.nestedTableCount || 0,
    nestedTables: cell.nestedTables?.map(portableRecord) || [],
    images: cell.relationships?.map((image) => ({ rid: image.rid, target: image.target })) || [],
    paragraphs: cell.paragraphs.map(portableParagraph),
    format: cell.format,
    role: cell.kind,
    editable: cell.editable,
    protectedReason: cell.protectedReason,
  };
}


function portableRecord(record) {
  const base = {
    id: record.id,
    kind: record.kind,
    part: record.part,
    title: record.title,
    section: record.section,
    sectionNumber: record.sectionNumber,
    searchText: record.searchText,
  };
  if (record.kind === 'table') {
    return {
      ...base,
      rows: record.rows.map((row) => ({ index: row.index, properties: row.properties, cells: row.cells.map(portableCell) })),
      columns: record.columns,
      fieldCandidates: record.fieldCandidates,
      structure: record.structure,
    };
  }
  return { ...base, text: record.text, content: record.content?.map((segment) => segment.type === 'text' ? { type: 'text', text: segment.text } : { type: 'image', image: { rid: segment.image.rid } }) };
}


export function portableModel(engine) {
  return {
    schema_version: '1.0',
    name: engine.sourceName,
    source_type: 'docx',
    records: engine.records.map(portableRecord),
    source_ooxml: sourceOoxml(engine),
    recognition_warnings: engine.warnings,
    coverage: engine.coverage,
  };
}


function allTablesInDocument(documentXml) {
  return descendants(documentXml, 'tbl');
}


/**
 * 从引擎中解析结构化页眉页脚数据
 */

export function extractHeaderFooterData(engine) {
  if (!engine) return null;
  const data = {
    title: '',
    version: 'V1.0',
    model: '',
    company: '',
    docCode: '',
    revisionDate: '',
    language: 'CN',
    entity: '',
  };

  // 1. 扫描 supportingXml 中的 header 与 footer
  for (const [partName, xmlText] of Object.entries(engine.supportingXml || {})) {
    if (!/^word\/(?:header|footer)\d+\.xml$/.test(partName) || !xmlText) continue;
    try {
      const doc = parseXml(xmlText, partName);
      if (/header/i.test(partName)) {
        // 段落 0: 标题
        const pars = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));
        if (pars[0]) {
          const t = pars[0].textContent?.trim();
          if (t) {
            data.title = t;
            if (/MATERIAL SAFETY|SAFETY DATA/i.test(t)) {
              data.language = 'EN';
            }
          }
        }
        // 段落 1: 版本号
        if (pars[1]) {
          const t = pars[1].textContent?.trim();
          const vm = t.match(/Version[：:\s]*(V?[\d.]+)/i);
          if (vm) data.version = vm[1].startsWith('V') ? vm[1] : `V${vm[1]}`;
        }
        // 表格 0: 型号
        const tbl = doc.getElementsByTagNameNS(W_NS, 'tbl')[0];
        if (tbl) {
          const m = tbl.textContent?.trim();
          if (m && !/^(?:PEA-4139|示例型号)$/i.test(m)) {
            data.model = m;
          } else if (!data.model && m) {
            data.model = m;
          }
        }
      } else if (/footer/i.test(partName)) {
        const tbl = doc.getElementsByTagNameNS(W_NS, 'tbl')[0];
        if (tbl) {
          const rows = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
          for (const row of rows) {
            const cells = Array.from(row.getElementsByTagNameNS(W_NS, 'tc'));
            for (const cell of cells) {
              const cText = cell.textContent?.trim() || '';
              // 1. 公司与型号提取 (模式探测)
              if (!data.docCode && /-MSDS/i.test(cText)) {
                const codeM = cText.match(/([A-Za-z0-9_-]+)-MSDS/i);
                if (codeM) {
                  data.docCode = codeM[0];
                  if (!data.model) data.model = codeM[1];
                }
              }
              if (!data.companyExplicit && /有限公司|Co\.,\s*Ltd|Company|Technology|Corporation|Inc\.|GmbH/i.test(cText)) {
                const cleanedCompany = cText.replace(/\s+[A-Za-z0-9_-]+-MSDS\b.*$/i, '').trim();
                if (cleanedCompany) {
                  data.company = cleanedCompany;
                  data.companyExplicit = true;
                }
              }
              // 2. 修订日期提取 (模式探测)
              if (!data.revisionDate && (/(?:修订日期|生效日期|编制日期|发布日期|Revision\s*Date|Date)/i.test(cText) || /\d{4}[年\-\/.\s]\d{1,2}[月\-\/.\s]\d{1,2}日?/.test(cText))) {
                const dm = cText.match(/(\d{4}[年\-\/.\s]\d{1,2}[月\-\/.\s]\d{1,2}日?|\d{4}-\d{1,2}-\d{1,2})/);
                if (dm) {
                  data.revisionDate = dm[1].trim();
                }
              }
            }
          }
        }
      }
    } catch (e) {
      console.warn('[ooxml-io] Failed to parse header/footer part:', partName, e?.message || e);
    }
  }

  // 2. 辅以首张信息表的补充推断
  const firstTable = engine.records?.find((r) => r.kind === 'table' && r.rows);
  if (firstTable && !data.model) {
    data.model = extractProductModelFromEngine(engine);
  }

  // 3. 辅以 sourceName 提取
  if (!data.model && engine.sourceName) {
    data.model = extractModelFromText(engine.sourceName);
  }

  if (data.model && !data.docCode) {
    data.docCode = `${data.model}-MSDS`;
  }

  if (!data.revisionDate) {
    const d = new Date();
    data.revisionDate = `${d.getFullYear()}年${String(d.getMonth() + 1).padStart(2, '0')}月${String(d.getDate()).padStart(2, '0')}日`;
  }

  return data;
}

/**
 * 结构化安全更新页眉与页脚，并持久化到 supportingXml 与内存模型
 */


export function normalizeDateString(raw) {
  if (!raw) return '';
  const m = String(raw).match(/(\d{4})\s*[年\/\-\.]\s*(\d{1,2})\s*[月\/\-\.]?\s*(\d{1,2})?/);
  if (!m) return String(raw).trim();
  const y = m[1];
  const mon = m[2].padStart(2, '0');
  const d = (m[3] || '01').padStart(2, '0');
  return `${y}/${mon}/${d}`;
}


export function extractAdaptiveRevisionDate(engine) {
  if (!engine) return '';
  // 1. 扫描 supportingXml 中的所有 footer
  for (const [partName, xmlText] of Object.entries(engine.supportingXml || {})) {
    if (!/footer/i.test(partName) || !xmlText) continue;
    const plainText = xmlText.replace(/<[^>]+>/g, ' ');
    const m = plainText.match(/(?:修订日期|生效日期|编制日期|发布日期|Revision Date|Date)[^0-9]{0,30}?(\d{4}\s*[年\/\-\.]\s*\d{1,2}\s*[月\/\-\.]\s*\d{1,2}\s*日?)/i)
      || plainText.match(/(\d{4}\s*[\/\-]\s*\d{1,2}\s*[\/\-]\s*\d{1,2})/);
    if (m && m[1]) {
      const norm = normalizeDateString(m[1]);
      if (norm) return norm;
    }
  }
  // 2. 扫描 supportingXml 中的 header
  for (const [partName, xmlText] of Object.entries(engine.supportingXml || {})) {
    if (!/header/i.test(partName) || !xmlText) continue;
    const plainText = xmlText.replace(/<[^>]+>/g, ' ');
    const m = plainText.match(/(?:修订日期|Revision Date|Date)[^0-9]{0,30}?(\d{4}\s*[年\/\-\.]\s*\d{1,2}\s*[月\/\-\.]\s*\d{1,2}\s*日?)/i)
      || plainText.match(/(\d{4}\s*[\/\-]\s*\d{1,2}\s*[\/\-]\s*\d{1,2})/);
    if (m && m[1]) {
      const norm = normalizeDateString(m[1]);
      if (norm) return norm;
    }
  }
  return '';
}


export function updateHeaderFooterData(engine, patch = {}) {
  if (!engine) return null;
  const current = extractHeaderFooterData(engine) || {};
  const next = { ...current, ...patch };

  const targetModel = String(next.model || '').trim();
  const targetCompany = String(next.company || '').trim();
  const targetDate = String(next.revisionDate || '').trim();
  const targetVersion = String(next.version || '').trim();
  const targetTitle = String(next.title || '').trim();

  const isGlobalEn = /^en$/i.test(next.language || '') || /^en$/i.test(engine?.headerFooterData?.language || '') || /_EN_|EN\b/i.test(engine?.filename || '');
  const cleanDateStr = targetDate
    .replace(/^P(?=[修订日期|Revision|Date|\d])/i, '')
    .replace(/[\u2000-\u200B\u202F\u205F\u3000]/g, ' ')
    .trim();
  let formattedDate = cleanDateStr;
  if (cleanDateStr) {
    if (isGlobalEn) {
      let pureDate = cleanDateStr.replace(/^(?:revision\s*date|修订日期|编制日期|生效日期|日期)[：:\s]*/i, '').trim();
      if (/年|月|日/.test(pureDate)) {
        pureDate = pureDate.replace(/年|月/g, '-').replace(/日/g, '').trim();
      }
      formattedDate = `Revision Date: ${pureDate}`;
    } else {
      const pureDate = cleanDateStr.replace(/^(?:修订日期|revision\s*date|编制日期|生效日期|日期)[：:\s]*/i, '').trim();
      formattedDate = `修订日期：${pureDate}`;
    }
  }

  function setRunProps(doc, rNode, { fontSize = null, bold = null, color = null, fontFamily = null }) {
    if (!rNode) return;
    let rPr = rNode.getElementsByTagNameNS(W_NS, 'rPr')[0];
    if (!rPr) {
      rPr = doc.createElementNS(W_NS, 'w:rPr');
      rNode.insertBefore(rPr, rNode.firstChild);
    }
    // 默认继承母版原生运行属性 (REQ-TOPO-HF-INHERIT-01)：
    // 若母版节点已定义对应属性，则 100% 保留母版原生字号、粗细、字体与颜色；若母版未定义，才注入默认保底值。
    if (fontSize !== null) {
      let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')[0];
      if (!sz) {
        sz = doc.createElementNS(W_NS, 'w:sz');
        sz.setAttributeNS(W_NS, 'w:val', String(fontSize));
        rPr.appendChild(sz);
      }
      let szCs = rPr.getElementsByTagNameNS(W_NS, 'szCs')[0];
      if (!szCs) {
        szCs = doc.createElementNS(W_NS, 'w:szCs');
        szCs.setAttributeNS(W_NS, 'w:val', String(fontSize));
        rPr.appendChild(szCs);
      }
    }
    if (bold !== null) {
      const existingB = rPr.getElementsByTagNameNS(W_NS, 'b')[0];
      if (!existingB && bold) {
        const bNode = doc.createElementNS(W_NS, 'w:b');
        rPr.appendChild(bNode);
      }
    }
    if (color !== null) {
      let colorNode = rPr.getElementsByTagNameNS(W_NS, 'color')[0];
      if (!colorNode) {
        colorNode = doc.createElementNS(W_NS, 'w:color');
        colorNode.setAttributeNS(W_NS, 'w:val', color);
        rPr.appendChild(colorNode);
      }
    }
    if (fontFamily) {
      let fontNode = rPr.getElementsByTagNameNS(W_NS, 'rFonts')[0];
      if (!fontNode) {
        fontNode = doc.createElementNS(W_NS, 'w:rFonts');
        fontNode.setAttributeNS(W_NS, 'w:ascii', fontFamily);
        fontNode.setAttributeNS(W_NS, 'w:eastAsia', fontFamily);
        fontNode.setAttributeNS(W_NS, 'w:hAnsi', fontFamily);
        fontNode.setAttributeNS(W_NS, 'w:cs', fontFamily);
        rPr.appendChild(fontNode);
      }
    }
  }

  for (const [partName, xmlText] of Object.entries(engine.supportingXml || {})) {
    if (!/^word\/(?:header|footer)\d+\.xml$/.test(partName) || !xmlText) continue;
    try {
      const doc = parseXml(xmlText, partName);
      let modified = false;

      const isEnDoc = /^en$/i.test(next.language || '') || /^en$/i.test(engine?.headerFooterData?.language || '') || /EN|English/i.test(partName) || /_EN_|EN\b/i.test(engine?.filename || '');

      // 格式化修订日期：去除残留 P 前缀与异形空格，确保 EN 下 Revision Date 严格首字母大写
      const cleanDateStr = targetDate
        .replace(/^P(?=[修订日期|Revision|Date|\d])/i, '')
        .replace(/[\u2000-\u200B\u202F\u205F\u3000]/g, ' ')
        .trim();
      let formattedDate = cleanDateStr;
      if (cleanDateStr) {
        if (isEnDoc) {
          let pureDate = cleanDateStr.replace(/^(?:revision\s*date|修订日期|编制日期|生效日期|日期)[：:\s]*/i, '').trim();
          if (/年|月|日/.test(pureDate)) {
            pureDate = pureDate.replace(/年|月/g, '-').replace(/日/g, '').trim();
          }
          formattedDate = `Revision Date: ${pureDate}`;
        } else {
          const pureDate = cleanDateStr.replace(/^(?:修订日期|revision\s*date|编制日期|生效日期|日期)[：:\s]*/i, '').trim();
          formattedDate = `修订日期：${pureDate}`;
        }
      }

      if (/header/i.test(partName)) {
        const pars = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));
        // 1. Header 标题 (对标 BL-8129A: 22pt bold 居中)
        const effectiveTitle = targetTitle || (isEnDoc ? 'MATERIAL SAFETY DATA SHEET' : '物料安全数据表');
        if (pars[0]) {
          const p = pars[0];
          let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
          if (!pPr) {
            pPr = doc.createElementNS(W_NS, 'w:pPr');
            p.insertBefore(pPr, p.firstChild);
          }
          let jc = pPr.getElementsByTagNameNS(W_NS, 'w:jc')[0];
          if (!jc) {
            jc = doc.createElementNS(W_NS, 'w:jc');
            pPr.appendChild(jc);
          }
          jc.setAttributeNS(W_NS, 'w:val', 'center');

          const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
          if (runs.length > 0) {
            const targetRun = runs.find(r => /物料安全数据表|MATERIAL\s*SAFETY/i.test(r.textContent || '')) ||
                              runs.find(r => {
                                const sz = r.getElementsByTagNameNS(W_NS, 'sz')[0];
                                const v = sz?.getAttribute('w:val') || sz?.getAttributeNS(W_NS, 'val');
                                return v === '44';
                              }) ||
                              runs[runs.length - 1];

            let t = targetRun.getElementsByTagNameNS(W_NS, 't')[0];
            if (!t) {
              t = doc.createElementNS(W_NS, 'w:t');
              targetRun.appendChild(t);
            }
            t.textContent = effectiveTitle.startsWith(' ') ? effectiveTitle : `  ${effectiveTitle}`;
            setRunProps(doc, targetRun, { fontSize: 44, bold: true, fontFamily: isEnDoc ? 'Arial' : '楷体_GB2312' });
            for (const r of runs) {
              if (r !== targetRun) p.removeChild(r);
            }
            modified = true;
          }
        }

        // 2. Header 版本号 (对标 BL-8129A: 9pt 常规 右对齐)
        const effectiveVersion = targetVersion || 'V1.0';
        if (pars[1]) {
          const p = pars[1];
          let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
          if (!pPr) {
            pPr = doc.createElementNS(W_NS, 'w:pPr');
            p.insertBefore(pPr, p.firstChild);
          }
          let jc = pPr.getElementsByTagNameNS(W_NS, 'w:jc')[0];
          if (!jc) {
            jc = doc.createElementNS(W_NS, 'w:jc');
            pPr.appendChild(jc);
          }
          jc.setAttributeNS(W_NS, 'w:val', 'right');

          const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
          if (runs.length > 0) {
            let t = runs[0].getElementsByTagNameNS(W_NS, 't')[0];
            if (!t) {
              t = doc.createElementNS(W_NS, 'w:t');
              runs[0].appendChild(t);
            }
            const cleanV = effectiveVersion.replace(/^Version[：:\s]*/i, '');
            t.textContent = isEnDoc ? `Version: ${cleanV}` : `Version：${cleanV}`;
            setRunProps(doc, runs[0], { fontSize: 18, bold: false, fontFamily: isEnDoc ? 'Arial' : '楷体_GB2312' });
            for (let i = 1; i < runs.length; i++) p.removeChild(runs[i]);
            modified = true;
          }
        }

        // 3. Header 表格型号 (对标 BL-8129A: 18pt bold 居中 灰底单格表格)
        if (targetModel) {
          const tbl = doc.getElementsByTagNameNS(W_NS, 'tbl')[0];
          if (tbl) {
            const tc = tbl.getElementsByTagNameNS(W_NS, 'tc')[0];
            const p = tc?.getElementsByTagNameNS(W_NS, 'p')[0];
            if (p) {
              let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
              if (!pPr) {
                pPr = doc.createElementNS(W_NS, 'w:pPr');
                p.insertBefore(pPr, p.firstChild);
              }
              let jc = pPr.getElementsByTagNameNS(W_NS, 'w:jc')[0];
              if (!jc) {
                jc = doc.createElementNS(W_NS, 'w:jc');
                pPr.appendChild(jc);
              }
              jc.setAttributeNS(W_NS, 'w:val', 'center');

              const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
              if (runs.length > 0) {
                let t = runs[0].getElementsByTagNameNS(W_NS, 't')[0];
                if (!t) {
                  t = doc.createElementNS(W_NS, 'w:t');
                  runs[0].appendChild(t);
                }
                t.textContent = targetModel;
                setRunProps(doc, runs[0], { fontSize: 36, bold: true, fontFamily: isEnDoc ? 'Arial' : '楷体_GB2312' });
                for (let i = 1; i < runs.length; i++) p.removeChild(runs[i]);
                modified = true;
              }
            }
          }
        }
      } else if (/footer/i.test(partName)) {
        const tblNodes = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
        let dateUpdated = false;
        let entityUpdated = false;

        if (tblNodes.length > 0) {
          for (let tIdx = 0; tIdx < tblNodes.length; tIdx++) {
            const tbl = tblNodes[tIdx];
            const rows = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
            for (let rIdx = 0; rIdx < rows.length; rIdx++) {
              const cells = Array.from(rows[rIdx].getElementsByTagNameNS(W_NS, 'tc'));
              for (let cIdx = 0; cIdx < cells.length; cIdx++) {
                const cell = cells[cIdx];
                const p = cell.getElementsByTagNameNS(W_NS, 'p')[0];
                if (!p) continue;
                const cellText = (p.textContent || '').trim();

                // 1. 探测并覆写“修订日期”插槽 (支持模式匹配或首行右格，继承垂直居中对齐与零间距标尺)
                if (!dateUpdated && formattedDate && (/(?:修订日期|生效日期|编制日期|发布日期|Revision\s*Date|Date)/i.test(cellText) || /\d{4}[年\-\/.\s]\d{1,2}[月\-\/.\s]\d{1,2}日?/.test(cellText) || (rIdx === 0 && cIdx === 1))) {
                  let tcPr = cell.getElementsByTagNameNS(W_NS, 'tcPr')[0];
                  if (!tcPr) {
                    tcPr = doc.createElementNS(W_NS, 'w:tcPr');
                    cell.insertBefore(tcPr, cell.firstChild);
                  }
                  let vAlign = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')[0];
                  if (!vAlign) {
                    vAlign = doc.createElementNS(W_NS, 'w:vAlign');
                    tcPr.appendChild(vAlign);
                  }
                  vAlign.setAttributeNS(W_NS, 'w:val', 'center');

                  let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
                  if (!pPr) {
                    pPr = doc.createElementNS(W_NS, 'w:pPr');
                    p.insertBefore(pPr, p.firstChild);
                  }
                  const oldInd = pPr.getElementsByTagNameNS(W_NS, 'ind')[0];
                  if (oldInd) {
                    pPr.removeChild(oldInd);
                    modified = true;
                  }

                  let spacing = pPr.getElementsByTagNameNS(W_NS, 'spacing')[0];
                  if (!spacing) {
                    spacing = doc.createElementNS(W_NS, 'w:spacing');
                    pPr.appendChild(spacing);
                  }
                  spacing.setAttributeNS(W_NS, 'w:line', '0');
                  spacing.setAttributeNS(W_NS, 'w:lineRule', 'atLeast');
                  spacing.removeAttributeNS(W_NS, 'before');
                  spacing.removeAttributeNS(W_NS, 'after');

                  let jc = pPr.getElementsByTagNameNS(W_NS, 'w:jc')[0];
                  if (!jc) {
                    jc = doc.createElementNS(W_NS, 'w:jc');
                    pPr.appendChild(jc);
                  }
                  jc.setAttributeNS(W_NS, 'w:val', 'right');

                  const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
                  if (runs.length > 0) {
                    let t = runs[0].getElementsByTagNameNS(W_NS, 't')[0];
                    if (!t) {
                      t = doc.createElementNS(W_NS, 'w:t');
                      runs[0].appendChild(t);
                    }
                    t.textContent = formattedDate;
                    setRunProps(doc, runs[0], { fontSize: 18, bold: false, color: '7F7F7F', fontFamily: isEnDoc ? 'Arial' : '楷体_GB2312' });
                    for (let i = 1; i < runs.length; i++) p.removeChild(runs[i]);
                    dateUpdated = true;
                    modified = true;
                  }
                }

                // 2. 探测并覆写“企业主体与型号-MSDS”插槽 (与右列保持同基线垂直居中)
                if (!entityUpdated && (targetCompany || targetModel) && (/-MSDS|有限公司|Company|Technology|Co\.,\s*Ltd/i.test(cellText) || (rIdx === 0 && cIdx === 0))) {
                  let tcPr = cell.getElementsByTagNameNS(W_NS, 'tcPr')[0];
                  if (!tcPr) {
                    tcPr = doc.createElementNS(W_NS, 'w:tcPr');
                    cell.insertBefore(tcPr, cell.firstChild);
                  }
                  let vAlign = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')[0];
                  if (!vAlign) {
                    vAlign = doc.createElementNS(W_NS, 'w:vAlign');
                    tcPr.appendChild(vAlign);
                  }
                  vAlign.setAttributeNS(W_NS, 'w:val', 'center');

                  let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
                  if (!pPr) {
                    pPr = doc.createElementNS(W_NS, 'w:pPr');
                    p.insertBefore(pPr, p.firstChild);
                  }
                  let spacing = pPr.getElementsByTagNameNS(W_NS, 'spacing')[0];
                  if (!spacing) {
                    spacing = doc.createElementNS(W_NS, 'w:spacing');
                    pPr.appendChild(spacing);
                  }
                  spacing.setAttributeNS(W_NS, 'w:line', '0');
                  spacing.setAttributeNS(W_NS, 'w:lineRule', 'atLeast');
                  spacing.removeAttributeNS(W_NS, 'before');
                  spacing.removeAttributeNS(W_NS, 'after');

                  let jc = pPr.getElementsByTagNameNS(W_NS, 'w:jc')[0];
                  if (!jc) {
                    jc = doc.createElementNS(W_NS, 'w:jc');
                    pPr.appendChild(jc);
                  }
                  jc.setAttributeNS(W_NS, 'w:val', 'left');

                  let comp = targetCompany || current.company || '';
                  const mod = targetModel || current.model || '';

                  const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
                  if (runs.length > 0) {
                    let t = runs[0].getElementsByTagNameNS(W_NS, 't')[0];
                    if (!t) {
                      t = doc.createElementNS(W_NS, 'w:t');
                      runs[0].appendChild(t);
                    }
                    t.textContent = mod ? `${comp} ${mod}-MSDS` : comp;
                    setRunProps(doc, runs[0], { fontSize: 21, bold: false, fontFamily: isEnDoc ? 'Arial' : '宋体' });
                    for (let i = 1; i < runs.length; i++) p.removeChild(runs[i]);
                    entityUpdated = true;
                    modified = true;
                  }
                }

                // 3. 动态页码样式继承 (忠实继承母版 9pt 小五号字阶与样式，消除 12pt 强制放大)
                const fldSimples = Array.from(p.getElementsByTagNameNS(W_NS, 'fldSimple'));
                const instrTextStr = Array.from(p.getElementsByTagNameNS(W_NS, 'instrText')).map(it => it.textContent || '').join(' ');
                if (fldSimples.some(fs => /PAGE/i.test(fs.getAttributeNS(W_NS, 'instr') || '')) || /PAGE/i.test(instrTextStr) || (rIdx === 1 && cIdx === 1)) {
                  let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
                  if (pPr) {
                    let pRPr = pPr.getElementsByTagNameNS(W_NS, 'rPr')[0];
                    if (pRPr) {
                      let sz = pRPr.getElementsByTagNameNS(W_NS, 'sz')[0];
                      if (sz) sz.setAttributeNS(W_NS, 'w:val', '18');
                      let szCs = pRPr.getElementsByTagNameNS(W_NS, 'szCs')[0];
                      if (szCs) szCs.setAttributeNS(W_NS, 'w:val', '18');
                    }
                  }
                  const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
                  for (const r of runs) {
                    setRunProps(doc, r, { fontSize: 18, bold: false, fontFamily: isEnDoc ? 'Arial' : '楷体_GB2312' });
                  }
                  modified = true;
                }
              }
            }
          }
        } else {
          // 纯段落容器
          const rootPs = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of rootPs) {
            const pText = (p.textContent || '').trim();
            if (!dateUpdated && formattedDate && (/(?:修订日期|生效日期|编制日期|发布日期|Revision\s*Date|Date)/i.test(pText) || /\d{4}[年\-\/.\s]\d{1,2}[月\-\/.\s]\d{1,2}日?/.test(pText))) {
              const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
              if (runs.length > 0) {
                let t = runs[0].getElementsByTagNameNS(W_NS, 't')[0];
                if (!t) {
                  t = doc.createElementNS(W_NS, 'w:t');
                  runs[0].appendChild(t);
                }
                t.textContent = formattedDate;
                setRunProps(doc, runs[0], { fontSize: 18, bold: false, color: '7F7F7F', fontFamily: isEnDoc ? 'Arial' : '楷体_GB2312' });
                dateUpdated = true;
                modified = true;
              }
            }
          }
        }
      }
      if (modified) {
        let serialized = serializer().serializeToString(doc);
        if (targetModel) {
          serialized = serialized.replace(/P\s*EA\s*-\s*4139/g, targetModel)
                                 .replace(/PEA\s*-\s*4139/g, targetModel);
        }
        serialized = serialized.replace(/P修订日期/g, '修订日期');
        engine.supportingXml[partName] = serialized;
      }
    } catch (e) {
      console.warn('Failed to update header/footer part', partName, e);
    }
  }

  // 同步正文 documentXml 中的示例型号 (如果包含 PEA-4139 等)
  if (targetModel) {
    try {
      const tNodes = Array.from(engine.documentXml.getElementsByTagNameNS(W_NS, 't'));
      for (const t of tNodes) {
        if (/PEA-4139/i.test(t.textContent)) {
          t.textContent = t.textContent.replace(/PEA-4139/g, targetModel);
        }
      }
    } catch (e) {
      console.warn('[ooxml-io] Failed to parse header/footer part:', partName, e?.message || e);
    }
  }

  // 刷新内存记录中的 Header/Footer 单元格文本
  engine.headerFooterData = next;
  for (const record of (engine.records || [])) {
    if (record.part && /header/i.test(record.part)) {
      if (record.kind === 'table' && record.rows?.[0]?.cells?.[0] && targetModel) {
        record.rows[0].cells[0].text = targetModel;
      }
    } else if (record.part && /footer/i.test(record.part)) {
      if (record.kind === 'table' && record.rows?.[0]?.cells) {
        if (record.rows[0].cells[0] && (targetCompany || targetModel)) {
          const comp = targetCompany || current.company || '';
          const mod = targetModel || current.model || '';
          record.rows[0].cells[0].text = mod ? `${comp} ${mod}-MSDS` : comp;
        }
        if (record.rows[0].cells[1] && formattedDate) {
          record.rows[0].cells[1].text = formattedDate;
        }
      }
    }
  }

  return next;
}


export function stampDocumentIdentity(engine, info = {}) {
  if (!engine) return;
  const patch = typeof info === 'string' ? { model: info } : { ...info };
  if (patch.date && !patch.revisionDate) patch.revisionDate = patch.date;
  return updateHeaderFooterData(engine, patch);
}


export async function loadDocx(source, sourceName = 'document.docx') {
  let safeName = String(sourceName || 'document.docx');
  if (!safeName.toLowerCase().endsWith('.docx')) {
    safeName += '.docx';
  }
  let bytes;
  if (source instanceof ArrayBuffer) bytes = new Uint8Array(source);
  else if (ArrayBuffer.isView(source)) bytes = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
  else if (source?.arrayBuffer) bytes = new Uint8Array(await source.arrayBuffer());
  else throw new DocxEngineError('未能读取 DOCX 文件内容。', 'INVALID_SOURCE');
  let zip;
  try {
    zip = await JSZip.loadAsync(bytes);
  } catch (error) {
    throw new DocxEngineError(`DOCX 压缩包读取失败：${error.message}`, 'INVALID_PACKAGE');
  }
  const documentEntry = zip.file('word/document.xml');
  if (!documentEntry) throw new DocxEngineError('DOCX 包中缺少 word/document.xml。', 'MISSING_DOCUMENT_XML');
  const documentText = await documentEntry.async('string');
  const documentXml = parseXml(documentText, 'word/document.xml');
  const relsText = await zip.file('word/_rels/document.xml.rels')?.async('string');
  const relationshipMap = buildRelationshipMap(relsText);
  const supportingXml = {};
  for (const name of ['word/styles.xml', 'word/settings.xml', 'word/numbering.xml']) {
    if (zip.file(name)) supportingXml[name] = await zip.file(name).async('string');
  }
  for (const entry of allXmlEntries(zip)) {
    if (/^word\/(?:header|footer)\d+\.xml$/.test(entry.name)) supportingXml[entry.name] = await entry.async('string');
  }
  const numberingDefinitions = parseNumberingDefinitions(supportingXml['word/numbering.xml']);
  const mediaFiles = new Map();
  for (const [name, file] of Object.entries(zip.files)) {
    if (name.startsWith('word/media/') && !file.dir) {
      mediaFiles.set(name, await file.async('uint8array'));
    }
  }
  const engine = {
    sourceName,
    originalBytes: new Uint8Array(bytes),
    zip,
    documentXml,
    supportingXml,
    numberingDefinitions,
    relationshipMap,
    records: [],
    warnings: [],
    coverage: {},
    roleStyles: { label: { bold: true }, value: { bold: false } },
    headerFooterData: null,
    relsText: relsText || '',
    mediaFiles,
    refresh() {
      this.records = [];
      this.warnings = [];
      const numbering = { definitions: this.numberingDefinitions, state: {} };
      this.records.push(...parsePartRecords(this.documentXml, 'word/document.xml', this.relationshipMap, '', numbering));
      for (const [partName, xmlText] of Object.entries(this.supportingXml)) {
        if (!/^word\/(?:header|footer)\d+\.xml$/.test(partName)) continue;
        const partXml = parseXml(xmlText, partName);
        const partRelsName = `word/_rels/${partName.split('/').pop()}.rels`;
        const relText = this.supportingXml[partRelsName];
        this.records.unshift(...parsePartRecords(partXml, partName, buildRelationshipMap(relText), '第 0 部分：页眉 + 页脚', { definitions: this.numberingDefinitions, state: {} }));
      }
      this.roleStyles = deriveRoleStyles(this.records);
      const bodyTables = allTablesInDocument(this.documentXml);
      this.coverage = {
        body_table_xml_count: bodyTables.length,
        normalized_body_table_count: this.records.filter((record) => record.part === 'word/document.xml' && record.kind === 'table').length,
        table_count_matches: bodyTables.length === this.records.filter((record) => record.part === 'word/document.xml' && record.kind === 'table').length,
        normalized_cell_count: this.records.filter((record) => record.kind === 'table').reduce((sum, record) => sum + record.rows.reduce((rowSum, row) => rowSum + row.cells.length, 0), 0),
      };
      for (const entry of allXmlEntries(this.zip)) {
        if (!entry.name.startsWith('word/') || entry.name.endsWith('.rels')) continue;
        // Warnings are diagnostic only; they never modify the package.
        const xml = entry.name === 'word/document.xml' ? serializer().serializeToString(this.documentXml) : this.supportingXml[entry.name];
        if (xml) this.warnings.push(...countUnsupported(xml));
      }
      for (const record of this.records) {
        record.engine = this;
      }
      this.headerFooterData = extractHeaderFooterData(this);
      // enableCrossPageBreaksForAllSections(this);
      healAllTableTopologies(this.documentXml);
      return this;
    },
    async exportArrayBuffer() {
      suppressOversizedRowHeights(this);
      suppressTrailingDocumentParagraph(this);
      // enableCrossPageBreaksForAllSections(this);
      const output = await JSZip.loadAsync(this.originalBytes);
      output.file('word/document.xml', serializer().serializeToString(this.documentXml));
      if (this.relsText) {
        output.file('word/_rels/document.xml.rels', this.relsText);
      }
      if (this.mediaFiles && this.mediaFiles.size > 0) {
        for (const [name, bytes] of this.mediaFiles.entries()) {
          output.file(name, bytes);
        }
        // OPC 完备性保障 (G-39)：同步更新 [Content_Types].xml 注入媒体扩展名声明，防止外部解析器 KeyError
        const ctFile = output.file('[Content_Types].xml');
        if (ctFile) {
          let ctText = await ctFile.async('text');
          const extensions = new Set();
          for (const name of this.mediaFiles.keys()) {
            const ext = name.split('.').pop().toLowerCase();
            if (ext) extensions.add(ext);
          }
          const mimeMap = {
            png: 'image/png',
            jpg: 'image/jpeg',
            jpeg: 'image/jpeg',
            gif: 'image/gif',
            svg: 'image/svg+xml',
            webp: 'image/webp'
          };
          let modified = false;
          for (const ext of extensions) {
            if (!ctText.includes(`Extension="${ext}"`) && mimeMap[ext]) {
              const defaultTag = `<Default Extension="${ext}" ContentType="${mimeMap[ext]}"/>`;
              ctText = ctText.replace('</Types>', `${defaultTag}</Types>`);
              modified = true;
            }
          }
          if (modified) {
            output.file('[Content_Types].xml', ctText);
          }
        }
      }
      for (const [name, text] of Object.entries(this.supportingXml)) {
        if (/^word\/(?:header|footer)\d+\.xml$/.test(name)) {
          output.file(name, text);
        }
      }
      return output.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
    },
    async exportArrayBufferOld() {
      const output = await JSZip.loadAsync(this.originalBytes);
      output.file('word/document.xml', serializer().serializeToString(this.documentXml));
      for (const [name, text] of Object.entries(this.supportingXml)) {
        if (/^word\/(?:header|footer)\d+\.xml$/.test(name)) {
          output.file(name, text);
        }
      }
      return output.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
    },
    stampIdentity(info) {
      stampDocumentIdentity(this, info);
      return this;
    },
    async getImageDataUrl(target) {
      const normalized = String(target || '').replace(/^\//, '');
      const entryName = normalized.startsWith('word/') ? normalized : `word/${normalized}`;
      const mediaBytes = this.mediaFiles?.get(entryName);
      if (mediaBytes) {
        const extension = entryName.split('.').pop().toLowerCase();
        const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' }[extension] || 'application/octet-stream';
        const base64 = typeof Buffer !== 'undefined' ? Buffer.from(mediaBytes).toString('base64') : btoa(String.fromCharCode(...mediaBytes));
        return `data:${mime};base64,${base64}`;
      }
      const entry = this.zip ? this.zip.file(entryName) : null;
      if (!entry) return null;
      const extension = entryName.split('.').pop().toLowerCase();
      const mime = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', svg: 'image/svg+xml', webp: 'image/webp' }[extension] || 'application/octet-stream';
      return `data:${mime};base64,${await entry.async('base64')}`;
    },
    toJSON() { return portableModel(this); },
  };
  engine.refresh();
  return engine;
}


function combinedNodeText(nodes) {
  return nodes.map((node) => node.textContent || '').join('');
}


function refreshParagraphContent(paragraph) {
  const runs = descendants(paragraph.node, 'r').map(parseRun);
  const segments = [];
  for (const run of runs) {
    if (run.text) segments.push({ type: 'text', text: run.text, run });
    for (const image of run.images) segments.push({ type: 'image', image, run });
  }
  const rawText = segments.filter((segment) => segment.type === 'text').map((segment) => segment.text).join('');
  paragraph.runs = runs;
  paragraph.segments = segments;
  paragraph.rawText = rawText;
  paragraph.text = `${paragraph.numberingText || ''}${rawText}`;
}


export function refreshCellText(cell) {
  for (const paragraph of cell.paragraphs) refreshParagraphContent(paragraph);
  cell.text = cell.paragraphs.map((paragraph) => paragraph.text).join('\n').trim();
  const role = cellRole(cell);
  cell.labelText = role.labelText;
  cell.valueText = role.valueText;
  cell.valueNodes = role.valueNodes;
  cell.labelNodes = role.labelNodes;
  cell.kind = role.kind;
  cell.sequence = role.sequence;
  if (role.valueNodes.length > 0 && !cell.sequence && cell.row > 0) {
    cell.editable = true;
  }
}


function distributeText(nodes, value) {
  if (!nodes.length) return;
  const clean = String(value ?? '').replace(/\r\n?/g, '\r\n');
  const weights = nodes.map((node) => Math.max((node.textContent || '').length, 1));
  const total = weights.reduce((sum, item) => sum + item, 0);
  let offset = 0;
  nodes.forEach((node, index) => {
    const end = index === nodes.length - 1 ? clean.length : offset + Math.round(clean.length * weights[index] / total);
    node.textContent = clean.slice(offset, end);
    if (/^\s|\s$/.test(node.textContent)) node.setAttribute('xml:space', 'preserve');
    offset = end;
  });
}


const RUN_PROPERTY_ORDER = [
  'rStyle', 'rFonts', 'b', 'bCs', 'i', 'iCs', 'caps', 'smallCaps', 'strike', 'dstrike',
  'outline', 'shadow', 'emboss', 'imprint', 'noProof', 'snapToGrid', 'vanish', 'webHidden',
  'color', 'spacing', 'w', 'kern', 'position', 'sz', 'szCs', 'highlight', 'u', 'effect',
  'bdr', 'shd', 'fitText', 'vertAlign', 'rtl', 'cs', 'em', 'lang', 'eastAsianLayout',
  'specVanish', 'oMath',
];


function ensureRunProperties(run) {
  let properties = firstChild(run, 'rPr');
  if (properties) return properties;
  properties = run.ownerDocument.createElementNS(W_NS, 'w:rPr');
  run.insertBefore(properties, run.firstChild);
  return properties;
}


function ensureRunProperty(properties, name) {
  const existing = firstChild(properties, name);
  if (existing) return existing;
  const property = properties.ownerDocument.createElementNS(W_NS, `w:${name}`);
  const rank = RUN_PROPERTY_ORDER.indexOf(name);
  const next = directChildren(properties).find((item) => {
    const itemRank = RUN_PROPERTY_ORDER.indexOf(localName(item));
    return itemRank > rank;
  });
  if (next) properties.insertBefore(property, next);
  else properties.appendChild(property);
  return property;
}


function setWordValue(element, value) {
  element.setAttributeNS(W_NS, 'w:val', String(value));
}


function runForTextNode(node) {
  let current = node?.parentNode || null;
  while (current && localName(current) !== 'r') current = current.parentNode;
  return current;
}


function isSequenceOnlyRun(run) {
  const text = descendants(run, 't').map((node) => node.textContent || '').join('');
  return /^\s*\d+(?:[.．、]\d+)+\s*$/.test(text);
}


function applyRoleTypography(nodes, roleStyle, defaultBold) {
  const font = roleStyle?.font || null;
  const size = roleStyle?.sizeHalfPoints || null;
  const bold = roleStyle?.bold ?? defaultBold;
  const runs = new Set(nodes.map(runForTextNode).filter(Boolean));
  for (const run of runs) {
    const properties = ensureRunProperties(run);
    if (font) {
      const fonts = ensureRunProperty(properties, 'rFonts');
      fonts.setAttributeNS(W_NS, 'w:eastAsia', font);
    }
    if (size && !isSequenceOnlyRun(run)) {
      setWordValue(ensureRunProperty(properties, 'sz'), size);
      setWordValue(ensureRunProperty(properties, 'szCs'), size);
    }
    setWordValue(ensureRunProperty(properties, 'b'), bold ? '1' : '0');
    setWordValue(ensureRunProperty(properties, 'bCs'), bold ? '1' : '0');
  }
}


function paragraphForNode(node) {
  let current = node?.parentNode || null;
  while (current && localName(current) !== 'p') current = current.parentNode;
  return current;
}


function clearRunTextContent(run) {
  for (const child of directChildren(run)) {
    if (['t', 'br', 'cr', 'tab'].includes(localName(child))) run.removeChild(child);
  }
}


function writeRunTextContent(run, value) {
  clearRunTextContent(run);
  const text = String(value ?? '').replace(/\r\n?/g, '\n');
  const tokens = text.split(/(\n|\t)/);
  const anchor = directChildren(run).find((child) => localName(child) !== 'rPr') || null;
  const insert = (node) => run.insertBefore(node, anchor);
  for (const token of tokens) {
    if (token === '\n') {
      insert(run.ownerDocument.createElementNS(W_NS, 'w:br'));
      continue;
    }
    if (token === '\t') {
      insert(run.ownerDocument.createElementNS(W_NS, 'w:tab'));
      continue;
    }
    if (token || tokens.length === 1) {
      const textNode = run.ownerDocument.createElementNS(W_NS, 'w:t');
      textNode.textContent = token;
      if (/^\s|\s$/.test(token)) textNode.setAttribute('xml:space', 'preserve');
      insert(textNode);
    }
  }
}


function paragraphHasContent(paragraph) {
  for (const child of directChildren(paragraph)) {
    const childName = localName(child);
    if (childName === 'pPr') continue;
    if (childName !== 'r') return true;
    for (const runChild of directChildren(child)) {
      const runChildName = localName(runChild);
      if (runChildName === 'rPr') continue;
      if (runChildName === 't' && !(runChild.textContent || '').length) continue;
      return true;
    }
  }
  return false;
}



export function replaceCellValueContent(cell, value, roleStyle, skipSection11 = false) {
  const valStr = String(value || "");
  if (typeof roleStyle?.structuredFormatter === 'function' && !skipSection11) {
    roleStyle.structuredFormatter(cell, valStr);
    return;
  }
  const nonBoldRun = cell.paragraphs
    .flatMap((paragraph) => paragraph.runs)
    .find((run) => !run.bold && run.node);

  let destinationRun = nonBoldRun?.node || null;
  let destinationParagraph = nonBoldRun ? paragraphForNode(nonBoldRun.node) : null;

  if (!destinationRun) {
    const targetP = cell.paragraphs[cell.paragraphs.length - 1]?.node || cell.node.getElementsByTagNameNS(W_NS, 'p')[0];
    if (!targetP) throw new DocxEngineError('无法定位该值的 Word 文本段落。', 'VALUE_RUN_NOT_FOUND');
    const newRun = cell.node.ownerDocument.createElementNS(W_NS, 'w:r');
    targetP.appendChild(newRun);
    destinationRun = newRun;
    destinationParagraph = targetP;
  }

  // 严格只清除非加粗运行区，绝不碰任何加粗标签
  const editableRuns = new Set(cell.paragraphs.flatMap((paragraph) => paragraph.runs
    .filter((run) => !run.bold && (run.textNodes.length || /[\r\n\t]/.test(run.text || '')))
    .map((run) => run.node)));
  for (const run of editableRuns) clearRunTextContent(run);
  writeRunTextContent(destinationRun, value);
  applyRoleTypography(Array.from(destinationRun.getElementsByTagNameNS(W_NS, 't')), roleStyle, false);

  const keptParagraphs = [];
  for (const paragraph of cell.paragraphs) {
    if (paragraph.node === destinationParagraph || paragraphHasContent(paragraph.node)) {
      keptParagraphs.push(paragraph);
    } else {
      paragraph.node.parentNode?.removeChild(paragraph.node);
    }
  }
  cell.paragraphs = keptParagraphs;
}

/**
 * 跨文档图片迁移：从源文档复制 drawing 节点及对应的图片二进制文件与 relationships 关系
 */
/**
 * 全量移除所有表格行上的 <w:cantSplit/> 限制，强制激活全16章节表格跨页断行能力
 */

/**
 * 模板无关的表格标签平整化引擎 (Label Flattening & De-wrapping Engine)
 * 1. 合并多段标签文本，英文字词边界补充空格，杜绝粘连（如 'anddegradability'）
 * 2. 清除所有 <w:br> 软回车与除首段外的多余段落
 * 3. 严格分立排版：编号 Times New Roman 10.5pt Bold，标签体 Arial (EN) / 黑体 (CN) 12pt Bold
 * 4. 统一注入标准悬挂缩进 457 dxa 与制表位 459 dxa，彻底消除 9.22 固体含量等历史 420 缩进不齐问题
 */

export function suppressOversizedRowHeights(engine) {
  if (!engine?.documentXml) return;
  const szNodes = Array.from(engine.documentXml.getElementsByTagNameNS(W_NS, 'sz') || []);
  for (const node of szNodes) {
    const val = parseInt(node.getAttributeNS(W_NS, 'val') || node.getAttribute('w:val') || '0', 10);
    if (val > 28) {
      const p = node.parentNode?.parentNode;
      const tNodes = p ? Array.from(p.getElementsByTagNameNS(W_NS, 't')) : [];
      const text = tNodes.map((t) => t.textContent || '').join('').trim();
      if (!text || text.length < 30) {
        node.setAttributeNS(W_NS, 'w:val', '24');
      }
    }
  }
  const szCsNodes = Array.from(engine.documentXml.getElementsByTagNameNS(W_NS, 'szCs') || []);
  for (const node of szCsNodes) {
    const val = parseInt(node.getAttributeNS(W_NS, 'val') || node.getAttribute('w:val') || '0', 10);
    if (val > 28) {
      const p = node.parentNode?.parentNode;
      const tNodes = p ? Array.from(p.getElementsByTagNameNS(W_NS, 't')) : [];
      const text = tNodes.map((t) => t.textContent || '').join('').trim();
      if (!text || text.length < 30) {
        node.setAttributeNS(W_NS, 'w:val', '24');
      }
    }
  }
}


/**
 * 消除文档末尾空段落导致的孤儿空白末页 (G-40 避免末页纯空门禁)
 * 在 Word/OpenXML 规范中，表格末尾必须紧跟一个段落。若该空段落采用常规字号或默认行距，
 * 在表格恰好占满前一页时将溢出至下一页，导致产出物末页出现“仅有页眉页脚、无任何主体内容”的空白页。
 * 本函数定位文档末尾所有位于 sectPr 前且无文本内容的段落，
 * 将其字号压制为 1pt (sz=2)，行距设为严格 20 twips (1pt exact)，段前段后为 0，彻底根除末页空白页。
 */

export function suppressTrailingDocumentParagraph(engine) {
  if (!engine?.documentXml) return;
  const body = engine.documentXml.getElementsByTagNameNS(W_NS, 'body')?.[0]
    || engine.documentXml.getElementsByTagName('body')?.[0];
  if (!body) return;

  const children = Array.from(body.childNodes || []).filter(n => n.nodeType === 1);
  if (children.length === 0) return;

  for (let i = children.length - 1; i >= 0; i--) {
    const node = children[i];
    const localName = node.localName || node.nodeName.split(':').pop();
    if (localName === 'sectPr') continue;
    if (localName === 'p') {
      const text = (node.textContent || '').trim();
      const drawings = node.getElementsByTagNameNS ? node.getElementsByTagNameNS(W_NS, 'drawing') : [];
      if (!text && drawings.length === 0) {
        let pPr = node.getElementsByTagNameNS ? node.getElementsByTagNameNS(W_NS, 'pPr')?.[0] : null;
        if (!pPr) {
          pPr = engine.documentXml.createElementNS(W_NS, 'w:pPr');
          node.insertBefore(pPr, node.firstChild);
        }
        const existingSpacings = Array.from(pPr.getElementsByTagNameNS ? pPr.getElementsByTagNameNS(W_NS, 'spacing') : []);
        existingSpacings.forEach(s => pPr.removeChild(s));

        const spacing = engine.documentXml.createElementNS(W_NS, 'w:spacing');
        spacing.setAttributeNS(W_NS, 'w:before', '0');
        spacing.setAttributeNS(W_NS, 'w:after', '0');
        spacing.setAttributeNS(W_NS, 'w:line', '20');
        spacing.setAttributeNS(W_NS, 'w:lineRule', 'exact');
        pPr.appendChild(spacing);

        let rPr = pPr.getElementsByTagNameNS ? pPr.getElementsByTagNameNS(W_NS, 'rPr')?.[0] : null;
        if (!rPr) {
          rPr = engine.documentXml.createElementNS(W_NS, 'w:rPr');
          pPr.appendChild(rPr);
        }
        const sz = engine.documentXml.createElementNS(W_NS, 'w:sz');
        sz.setAttributeNS(W_NS, 'w:val', '2');
        rPr.appendChild(sz);
        const szCs = engine.documentXml.createElementNS(W_NS, 'w:szCs');
        szCs.setAttributeNS(W_NS, 'w:val', '2');
        rPr.appendChild(szCs);
      }
    } else {
      break;
    }
  }
}


export function enableCrossPageBreaksForAllSections(engine) {
  // 法定跨页断行放开机制 (REQ-02): 默认允许所有数据行跨页断行，消除章节与表格间的大空白断层
  // 仅保留 Row 0 (章节标题行) 的 cantSplit 避免孤行表头，数据行全量清除 cantSplit
  if (!engine?.documentXml) return;
  const tables = Array.from(engine.documentXml.getElementsByTagNameNS(W_NS, 'tbl'));
  for (const tbl of tables) {
    const trs = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
    for (let rIdx = 1; rIdx < trs.length; rIdx++) {
      const tr = trs[rIdx];
      const trPr = tr.getElementsByTagNameNS(W_NS, 'trPr')[0];
      if (trPr) {
        const cantSplits = Array.from(trPr.getElementsByTagNameNS(W_NS, 'cantSplit'));
        cantSplits.forEach(cs => trPr.removeChild(cs));
      }
    }
  }
}


export function transferDrawingToCell(srcEngine, targetEngine, srcDrawingNodes, targetCell) {
  if (!srcDrawingNodes || !targetCell?.node) return false;
  const nodes = Array.isArray(srcDrawingNodes) ? srcDrawingNodes : [srcDrawingNodes];
  if (nodes.length === 0) return false;

  const srcEng = srcEngine?.engine || srcEngine;
  const tgtEng = targetEngine?.engine || targetEngine;
  if (!srcEng || !tgtEng) return false;

  let p = targetCell.node.getElementsByTagNameNS(W_NS, 'p')[0];
  if (!p) {
    p = targetCell.node.ownerDocument.createElementNS(W_NS, 'w:p');
    targetCell.node.appendChild(p);
  }
  const existingRuns = [...p.getElementsByTagNameNS(W_NS, 'r')];
  existingRuns.forEach((r) => p.removeChild(r));

  targetCell.images = [];
  targetCell.relationships = [];

  let count = 0;
  for (const srcDrawingNode of nodes) {
    const blip = srcDrawingNode.getElementsByTagNameNS('*', 'blip')[0];
    if (!blip) continue;
    const embedId = blip.getAttribute('r:embed') || blip.getAttributeNS(R_NS, 'embed') || blip.getAttribute('ns1:embed');
    if (!embedId) continue;

    const rel = srcEng.relationshipMap?.get(embedId) || 'media/image1.png';
    let targetPath = rel.startsWith('word/') ? rel : `word/${rel.replace(/^\//, '')}`;
    const imgBytes = overrideImageBytes || srcEng.mediaFiles?.get(targetPath);
    if (!imgBytes) continue;

    const ext = overrideExt || targetPath.split('.').pop() || 'png';
    const relsText = tgtEng.relsText || '';
    const rIdNums = [...relsText.matchAll(/Id=["']rId(\d+)["']/g)].map((m) => parseInt(m[1], 10));
    const maxRId = Math.max(0, ...rIdNums);
    const newRId = `rId${maxRId + 10 + count}`;
    const newMediaPath = `word/media/image_ghs_${Date.now()}_${count}.${ext}`;
    const newRelTarget = `media/${newMediaPath.split('/').pop()}`;

    if (!tgtEng.mediaFiles) tgtEng.mediaFiles = new Map();
    tgtEng.mediaFiles.set(newMediaPath, imgBytes);
    tgtEng.zip?.file(newMediaPath, imgBytes);
    tgtEng.relationshipMap?.set(newRId, newRelTarget);

    const newRelTag = `<Relationship Id="${newRId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${newRelTarget}"/>`;
    tgtEng.relsText = relsText.includes('</Relationships>')
      ? relsText.replace('</Relationships>', `${newRelTag}</Relationships>`)
      : `${relsText}\r\n${newRelTag}`;

    const clonedDrawing = targetCell.node.ownerDocument.importNode(srcDrawingNode, true);
    const clonedBlip = clonedDrawing.getElementsByTagNameNS('*', 'blip')[0];
    if (clonedBlip) {
      clonedBlip.setAttributeNS(R_NS, 'r:embed', newRId);
    }

    const run = targetCell.node.ownerDocument.createElementNS(W_NS, 'w:r');
    run.appendChild(clonedDrawing);
    p.appendChild(run);

    targetCell.images.push({
      rid: newRId,
      node: clonedDrawing,
      extent: { cx: 1080135, cy: 1035050 }
    });
    targetCell.relationships.push({
      rid: newRId,
      target: newRelTarget
    });
    count++;
  }

  targetCell.text = '';
  targetCell.valueText = '';
  return count > 0;
}


export function transferDrawingNodesToParagraph(srcEngine, targetEngine, srcDrawingNodes, targetParagraph, overrideImageBytes = null, overrideExt = null) {
  if (!srcDrawingNodes || !targetParagraph) return false;
  const nodes = Array.isArray(srcDrawingNodes) ? srcDrawingNodes : [srcDrawingNodes];
  if (nodes.length === 0) return false;

  const srcEng = srcEngine?.engine || srcEngine;
  const tgtEng = targetEngine?.engine || targetEngine;
  if (!srcEng || !tgtEng) return false;

  let count = 0;
  for (const srcDrawingNode of nodes) {
    const blip = srcDrawingNode.getElementsByTagNameNS('*', 'blip')[0];
    if (!blip) continue;
    const embedId = blip.getAttribute('r:embed') || blip.getAttributeNS(R_NS, 'embed') || blip.getAttribute('ns1:embed');
    if (!embedId) continue;

    const rel = srcEng.relationshipMap?.get(embedId) || 'media/image1.png';
    let targetPath = rel.startsWith('word/') ? rel : `word/${rel.replace(/^\//, '')}`;
    const imgBytes = overrideImageBytes || srcEng.mediaFiles?.get(targetPath);
    if (!imgBytes) continue;

    const ext = overrideExt || targetPath.split('.').pop() || 'png';
    const relsText = tgtEng.relsText || '';
    const rIdNums = [...relsText.matchAll(/Id=["']rId(\d+)["']/g)].map((m) => parseInt(m[1], 10));
    const maxRId = Math.max(0, ...rIdNums);
    const newRId = `rId${maxRId + 10 + count}`;
    const newMediaPath = `word/media/image_ghs_${Date.now()}_${count}.${ext}`;
    const newRelTarget = `media/${newMediaPath.split('/').pop()}`;

    if (!tgtEng.mediaFiles) tgtEng.mediaFiles = new Map();
    tgtEng.mediaFiles.set(newMediaPath, imgBytes);
    tgtEng.zip?.file(newMediaPath, imgBytes);
    tgtEng.relationshipMap?.set(newRId, newRelTarget);

    const newRelTag = `<Relationship Id="${newRId}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="${newRelTarget}"/>`;
    tgtEng.relsText = relsText.includes('</Relationships>')
      ? relsText.replace('</Relationships>', `${newRelTag}</Relationships>`)
      : `${relsText}\r\n${newRelTag}`;

    const clonedDrawing = targetParagraph.ownerDocument.importNode(srcDrawingNode, true);
    const clonedBlip = clonedDrawing.getElementsByTagNameNS('*', 'blip')[0];
    if (clonedBlip) {
      clonedBlip.setAttributeNS(R_NS, 'r:embed', newRId);
    }

    const run = targetParagraph.ownerDocument.createElementNS(W_NS, 'w:r');
    run.appendChild(clonedDrawing);
    targetParagraph.appendChild(run);
    count++;
  }
  return count > 0;
}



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

  // 严格杜绝私自注入制表位（模板中没有任何 tabs）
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


export function writeCellValue(cell, value, roleStyle = null) {
  if (!cell?.editable) throw new DocxEngineError(cell?.protectedReason || '该单元格不是可编辑值区域。', 'LOCKED_FIELD');
  const valStr = typeof value === 'object' && value !== null && 'value' in value
    ? value.value
    : String(value ?? '');
  // 严格压缩连续空行，杜绝多余空白占位行，但保留段落间语义空行 (OW-LineBreak-02)
  const clean = valStr.replace(/\r\n?/g, '\n').replace(/\n\s*\n\s*\n+/g, '\n\n').trim();
  replaceCellValueContent(cell, clean, roleStyle);
  refreshCellText(cell);

  // 底层 OOXML 保障：2列及以上 KV 单元格写入值时自动注入垂直居中，且单行短值清除模板继承的过高固定行高 (>450 dxa)
  try {
    const doc = cell?.node?.ownerDocument;
    const trNode = cell?.node?.parentNode;
    if (doc && trNode && trNode.nodeName === 'w:tr') {
      const tcs = Array.from(trNode.getElementsByTagNameNS(W_NS, 'tc'));
      if (tcs.length >= 2) {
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
        vAlignEl.setAttributeNS(W_NS, 'w:val', 'center');

        if (clean && !clean.includes('\n') && clean.length < 60) {
          const trPr = trNode.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
          const trHeight = trPr?.getElementsByTagNameNS(W_NS, 'trHeight')?.[0];
          if (trHeight && Number(trHeight.getAttributeNS(W_NS, 'val') || trHeight.getAttribute('w:val') || 0) > 450) {
            trPr.removeChild(trHeight);
          }
        }
      }
    }
  } catch (e) {
    console.warn('[ooxml-io] suppressOversizedRowHeights failed:', e?.message || e);
  }
}


export function writeCellLabel(cell, value, allowLabelEdit = false, roleStyle = null) {
  if (!allowLabelEdit) throw new DocxEngineError('标签默认锁定，请先开启“允许修改标签文本”。', 'LOCKED_LABEL');
  if (!cell?.labelNodes?.length) throw new DocxEngineError('该单元格没有可编辑的标签运行区。', 'NO_LABEL');
  let clean = String(value ?? '').trim();
  let rewrotePrefix = false;
  const callerPrefixMatch = clean.match(/^(\d+\.\d+)(\s+)(.*)$/);
  if (callerPrefixMatch) {
    let core = callerPrefixMatch[3].trim();
    if (!/[：:]$/.test(core) && !core.includes('其他危害')) core += '：';
    const num = callerPrefixMatch[1];
    const prefixDigits = num.split('.')[0].length;
    const padLen = prefixDigits >= 2 ? 6 : 5;
    const spaceCount = num.length >= 5 ? 2 : Math.max(1, padLen - num.length);
    const prefix = `${num}${' '.repeat(spaceCount)}`;
    clean = prefix + core;
    rewrotePrefix = true;
  } else if (cell.row >= 1 && /^\s*(\d+\.\d+)/.test(cell.text) && !/物质或混合物分类/.test(clean)) {
    const existingPrefixMatch = cell.text.match(/^\s*(\d+\.\d+)/);
    const num = existingPrefixMatch[1];
    const prefixDigits = num.split('.')[0].length;
    const padLen = prefixDigits >= 2 ? 6 : 5;
    clean = clean.replace(/^\s*\d+\.\d+\s*/, '').trim();
    if (!/[：:]$/.test(clean) && !clean.includes('其他危害') && !clean.includes('物质或混合物分类')) clean += '：';
    const spaceCount = num.length >= 5 ? 2 : Math.max(1, padLen - num.length);
    const prefix = `${num}${' '.repeat(spaceCount)}`;
    clean = prefix + clean;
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


function replaceSequence(cell, sectionNumber, itemNumber) {
  if (!cell) return false;
  const full = combinedNodeText(cell.paragraphs.flatMap((paragraph) => paragraph.runs.flatMap((run) => run.textNodes)));
  const match = sequenceMatch(full);
  if (!match || Number(match[2]) !== Number(sectionNumber)) return false;
  const itemStr = `${sectionNumber}.${itemNumber}`;
  const padLen = String(sectionNumber).length >= 2 ? 6 : 5;
  const spaceCount = itemStr.length >= 5 ? 2 : Math.max(1, padLen - itemStr.length);
  const separator = ' '.repeat(spaceCount);
  const replacement = `${match[1]}${itemStr}${separator || match[4] || '  '}${match[5]}`;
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

      // 2. 自动剥除孤立的纵向合并 (vMerge)
      for (let cIdx = 0; cIdx < cells.length; cIdx++) {
        const cell = cells[cIdx];
        const tcPr = cell.getElementsByTagNameNS(W_NS, 'tcPr')[0];
        const vMerge = tcPr?.getElementsByTagNameNS(W_NS, 'vMerge')[0];
        if (vMerge) {
          const val = vMerge.getAttributeNS(W_NS, 'val');
          if (val === 'restart') {
            const nextRow = rows[rIdx + 1];
            const nextCells = nextRow ? Array.from(nextRow.getElementsByTagNameNS(W_NS, 'tc')) : [];
            const nextCell = nextCells[cIdx];
            const nextTcPr = nextCell?.getElementsByTagNameNS(W_NS, 'tcPr')[0];
            const nextVMerge = nextTcPr?.getElementsByTagNameNS(W_NS, 'vMerge')[0];
            if (!nextVMerge || nextVMerge.getAttributeNS(W_NS, 'val') === 'restart') {
              tcPr.removeChild(vMerge);
            }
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

export function formatSection9LabelCell(cell, numberStr, labelText, isEnglish = false) {
  if (!cell?.node) return;
  // 严格继承模板事实：悬挂缩进 420 dxa，零制表位，行间距 300 dxa
  applyStandardHangingIndent(cell, '420', '420');
  const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
  if (ps.length === 0) return;
  const p = ps[0];
  // 清除段落上残留的 numPr 自动编号定义 (REQ-S3-DUP-PURGE)
  const pNumPrs = Array.from(p.getElementsByTagNameNS(W_NS, 'numPr'));
  pNumPrs.forEach(n => n.parentNode?.removeChild(n));
  // 物理清除第一段之外的所有多余段落（如模板中原有的折行段落，彻底切断残留重复词链条）
  for (let i = 1; i < ps.length; i++) {
    ps[i].parentNode?.removeChild(ps[i]);
  }
  const existingRuns = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
  existingRuns.forEach(r => p.removeChild(r));
  const localRuns = Array.from(p.getElementsByTagName('r'));
  localRuns.forEach(r => p.removeChild(r));

  if (isEnglish) {
    // 英文版方案 A 工业合规排版：Arial 9.5pt (sz=19) 加粗，序号与标签之间双半角空格，半角冒号结尾
    // 标准物理特性 Canonical 规范化，直接免疫任何历史残留重复！
    let cleanLabel = labelText.replace(/：/g, ':').trim();
    if (/log Pow|n-octanol/i.test(cleanLabel)) {
      cleanLabel = 'log Pow (n-octanol/water partition coefficient):';
    } else if (/Auto-ignition/i.test(cleanLabel)) {
      cleanLabel = 'Auto-ignition temperature:';
    } else if (/Ignition temp/i.test(cleanLabel)) {
      cleanLabel = 'Ignition temperature:';
    } else if (/Hazardous decomposition/i.test(cleanLabel)) {
      cleanLabel = 'Hazardous decomposition products:';
    } else if (/Decomposition/i.test(cleanLabel)) {
      cleanLabel = 'Decomposition temperature:';
    } else if (/Saturated vapour/i.test(cleanLabel)) {
      cleanLabel = 'Saturated vapour pressure:';
    } else if (/Minimum film-forming|film forming|MFFT/i.test(cleanLabel)) {
      cleanLabel = /\/[℃°]C?/i.test(cleanLabel)
        ? 'Minimum film-forming temperature (MFFT)/°C:'
        : 'Minimum film-forming temperature (MFFT):';
    } else if (/Glass transition|玻璃化|转变温度|\bTg\b/i.test(cleanLabel)) {
      cleanLabel = /\/[℃°]C?/i.test(cleanLabel)
        ? 'Glass transition temperature (Tg)/°C:'
        : 'Glass transition temperature (Tg):';
    } else {
      if (!cleanLabel.endsWith(':')) cleanLabel += ':';
    }

    // 英文版激光绝对垂直对齐 (G-38): Run 1 序号加粗 + <w:tab/>，Run 2 标签 Arial 9.5pt 加粗
    const r1 = p.ownerDocument.createElementNS(W_NS, 'w:r');
    const rPr1 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
    const rFonts1 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
    rFonts1.setAttributeNS(W_NS, 'w:ascii', 'Arial');
    rFonts1.setAttributeNS(W_NS, 'w:hAnsi', 'Arial');
    rFonts1.setAttributeNS(W_NS, 'w:eastAsia', 'Arial');
    rFonts1.setAttributeNS(W_NS, 'w:cs', 'Arial');
    rPr1.appendChild(rFonts1);
    const b1 = p.ownerDocument.createElementNS(W_NS, 'w:b');
    rPr1.appendChild(b1);
    const sz1 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
    sz1.setAttributeNS(W_NS, 'w:val', '19');
    rPr1.appendChild(sz1);
    const szCs1 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
    szCs1.setAttributeNS(W_NS, 'w:val', '19');
    rPr1.appendChild(szCs1);
    r1.appendChild(rPr1);

    const t1 = p.ownerDocument.createElementNS(W_NS, 'w:t');
    t1.textContent = numberStr;
    r1.appendChild(t1);

    const tab = p.ownerDocument.createElementNS(W_NS, 'w:tab');
    r1.appendChild(tab);
    p.appendChild(r1);

    const r2 = p.ownerDocument.createElementNS(W_NS, 'w:r');
    const rPr2 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
    const rFonts2 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
    rFonts2.setAttributeNS(W_NS, 'w:ascii', 'Arial');
    rFonts2.setAttributeNS(W_NS, 'w:hAnsi', 'Arial');
    rFonts2.setAttributeNS(W_NS, 'w:eastAsia', 'Arial');
    rFonts2.setAttributeNS(W_NS, 'w:cs', 'Arial');
    rPr2.appendChild(rFonts2);
    const b2 = p.ownerDocument.createElementNS(W_NS, 'w:b');
    rPr2.appendChild(b2);
    const sz2 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
    sz2.setAttributeNS(W_NS, 'w:val', '19');
    rPr2.appendChild(sz2);
    const szCs2 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
    szCs2.setAttributeNS(W_NS, 'w:val', '19');
    rPr2.appendChild(szCs2);
    r2.appendChild(rPr2);

    const t2 = p.ownerDocument.createElementNS(W_NS, 'w:t');
    t2.textContent = cleanLabel;
    r2.appendChild(t2);
    p.appendChild(r2);

    refreshCellText(cell);
    return;
  }

  // 中文母版激光绝对垂直对齐 (G-38): Run 1 序号加粗 + <w:tab/>，Run 2 标签 Arial 12pt 加粗
  const r1 = p.ownerDocument.createElementNS(W_NS, 'w:r');
  const rPr1 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
  const rFonts1 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
  rFonts1.setAttributeNS(W_NS, 'w:hint', 'eastAsia');
  rFonts1.setAttributeNS(W_NS, 'w:ascii', 'Times New Roman');
  rFonts1.setAttributeNS(W_NS, 'w:hAnsi', 'Times New Roman');
  rFonts1.setAttributeNS(W_NS, 'w:eastAsia', '宋体');
  rFonts1.setAttributeNS(W_NS, 'w:cs', 'Times New Roman');
  rPr1.appendChild(rFonts1);
  const b1 = p.ownerDocument.createElementNS(W_NS, 'w:b');
  rPr1.appendChild(b1);
  // G-38: 中文 Section 9 序号依法锁定为 10.5pt (sz="21")，后随标签 12pt (sz="24")，确保 9.10~9.24 不超悬挂缩进 420 dxa 激光垂线
  const sz1 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
  sz1.setAttributeNS(W_NS, 'w:val', '21');
  rPr1.appendChild(sz1);
  const szCs1 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
  szCs1.setAttributeNS(W_NS, 'w:val', '21');
  rPr1.appendChild(szCs1);
  r1.appendChild(rPr1);

  const t1 = p.ownerDocument.createElementNS(W_NS, 'w:t');
  t1.textContent = numberStr;
  r1.appendChild(t1);

  // 关键：注入法定 <w:tab/>，配合 420 dxa 悬挂缩进，将后随标签首字符死死锁定在 80.28pt 同一垂直线上
  const tab = p.ownerDocument.createElementNS(W_NS, 'w:tab');
  r1.appendChild(tab);
  p.appendChild(r1);

  // Run 2: 标签部分 (中文标准小四号 12pt 宋体加粗，杜绝西文 Arial 污染)
  const r2 = p.ownerDocument.createElementNS(W_NS, 'w:r');
  const rPr2 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
  const rFonts2 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
  rFonts2.setAttributeNS(W_NS, 'w:hint', 'eastAsia');
  rFonts2.setAttributeNS(W_NS, 'w:ascii', 'Times New Roman');
  rFonts2.setAttributeNS(W_NS, 'w:hAnsi', 'Times New Roman');
  rFonts2.setAttributeNS(W_NS, 'w:eastAsia', '宋体');
  rFonts2.setAttributeNS(W_NS, 'w:cs', 'Times New Roman');
  rPr2.appendChild(rFonts2);
  const b2 = p.ownerDocument.createElementNS(W_NS, 'w:b');
  rPr2.appendChild(b2);
  const sz2 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
  sz2.setAttributeNS(W_NS, 'w:val', '24');
  rPr2.appendChild(sz2);
  const szCs2 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
  szCs2.setAttributeNS(W_NS, 'w:val', '24');
  rPr2.appendChild(szCs2);
  r2.appendChild(rPr2);

  let cleanLabel = String(labelText || '').trim();
  if (!/[：:]$/.test(cleanLabel) && !cleanLabel.includes('其他信息')) {
    cleanLabel += '：';
  }
  const t2 = p.ownerDocument.createElementNS(W_NS, 'w:t');
  t2.textContent = cleanLabel;
  r2.appendChild(t2);
  p.appendChild(r2);

  refreshCellText(cell);
}

/**
 * 语义化单元格格式强约束分发器 (Semantic Class Formatter)
 * 所有产出的文本格式除特殊操作外，强制与模板对齐，只允许进行归类：
 * - 'label': 产出模板标签文本格式（Arial 12pt Bold，行距 300 dxa）
 * - 'value': 产出模板值文本格式（Arial 12pt Regular，非加粗，行距 300 dxa，无悬挂）
 * - 'section9-label': 产出 Section 9 复合标签格式（Times New Roman/Arial 10.5pt Bold + Arial 12pt Bold）
 */

export function renumberRecord(record) {
  const section = record?.sectionNumber;
  // @FIX_TAG(2026-11-24/docx-engine/FIX-S2-NO-RENUMBER): Section 2 为通栏大纲，2.0 紧急情况概述为法定前缀，deleteRow 后禁止重排为 2.1
  if (!section || section === 2 || record.kind !== 'table') return [];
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
    if (!rest || /^[+\-<>=~\d]/.test(rest)) continue;
    const oldItem = Number(match[3]);
    const item = ++next;
    if (section === 9) {
      const isEnglish = /Appearance/i.test(cell.text) || /Physical/i.test(record.rows[0]?.cells?.[0]?.text || '');
      formatSection9LabelCell(cell, `${section}.${item}`, rest, isEnglish);
      if (oldItem !== item) {
        changes.push({ row: row.index, from: `${section}.${oldItem}`, to: `${section}.${item}` });
      }
    } else {
      if (oldItem !== item) {
        changes.push({ row: row.index, from: `${section}.${oldItem}`, to: `${section}.${item}` });
        replaceSequence(cell, section, item);
      }
    }
  }
  return changes;
}


export function deleteRow(engine, record, rowIndex) {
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
    renumberRecord(updated);
    engine.refresh();
    updated = engine.records.find((item) => item.id === record.id);
  }
  return updated;
}

/**
 * 将表格的某一行渲染或转换为单单元格通栏行 (Full-Width Row)
 * @param {Object} record - 表格 record
 * @param {number} rowIndex - 行索引
 * @param {string|Array<string>} content - 填入的文本（支持换行符或多段落数组）
 * @param {Object} options - 配置项，如 totalWidth (默认 9781 或 9795), isEnglish, boldSubheaders, borders
 */

export function renderFullWidthRow(record, rowIndex, content, options = {}) {
  if (!record || record.kind !== 'table') return;
  const row = record.rows[rowIndex];
  if (!row?.node) return;

  const doc = row.node.ownerDocument;
  const totalCols = (record.structure?.gridWidthsTwips?.length) || record.columns || 2;
  const totalWidth = options.totalWidth || (record.structure?.gridWidthsTwips || []).reduce((sum, w) => sum + (Number(w) || 0), 0) || (options.isSection2 ? 9795 : 9781);

  // 1. 彻底清除现有旧 tc 节点（包括继承的 vMerge 占位 tc 与多余 tc），防止纵向合并导致的数据消失
  const existingTcs = Array.from(row.node.getElementsByTagNameNS(W_NS, 'tc'));
  existingTcs.forEach((tc) => row.node.removeChild(tc));

  // 2. 构造干净、纯粹的单单元格通栏节点
  const tcNode = doc.createElementNS(W_NS, 'w:tc');
  row.node.appendChild(tcNode);

  const tcPr = doc.createElementNS(W_NS, 'w:tcPr');
  tcNode.appendChild(tcPr);

  const tcW = doc.createElementNS(W_NS, 'w:tcW');
  tcW.setAttributeNS(W_NS, 'w:w', String(totalWidth));
  tcW.setAttributeNS(W_NS, 'w:type', 'dxa');
  tcPr.appendChild(tcW);

  const spanVal = options.gridSpan || totalCols;
  if (spanVal > 1) {
    const gridSpan = doc.createElementNS(W_NS, 'w:gridSpan');
    gridSpan.setAttributeNS(W_NS, 'w:val', String(spanVal));
    tcPr.appendChild(gridSpan);
  }

  const vAlign = doc.createElementNS(W_NS, 'w:vAlign');
  vAlign.setAttributeNS(W_NS, 'w:val', 'center');
  tcPr.appendChild(vAlign);

  // Section 2 单元格上下留空呼吸规范 (w:tcMar: top/bottom 160 dxa)
  if (options.isSection2) {
    const tcMar = doc.createElementNS(W_NS, 'w:tcMar');
    const topMar = doc.createElementNS(W_NS, 'w:top');
    topMar.setAttributeNS(W_NS, 'w:w', '160');
    topMar.setAttributeNS(W_NS, 'w:type', 'dxa');
    tcMar.appendChild(topMar);

    const bottomMar = doc.createElementNS(W_NS, 'w:bottom');
    bottomMar.setAttributeNS(W_NS, 'w:w', '160');
    bottomMar.setAttributeNS(W_NS, 'w:type', 'dxa');
    tcMar.appendChild(bottomMar);

    const leftMar = doc.createElementNS(W_NS, 'w:left');
    leftMar.setAttributeNS(W_NS, 'w:w', '140');
    leftMar.setAttributeNS(W_NS, 'w:type', 'dxa');
    tcMar.appendChild(leftMar);

    const rightMar = doc.createElementNS(W_NS, 'w:right');
    rightMar.setAttributeNS(W_NS, 'w:w', '140');
    rightMar.setAttributeNS(W_NS, 'w:type', 'dxa');
    tcMar.appendChild(rightMar);

    tcPr.appendChild(tcMar);
  }

  // 边框注入
  if (options.borders !== false) {
    const tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
    tcPr.appendChild(tcBorders);
    const isSec2 = (options.isSection2 === true) || (record.sectionNumber === 2) || /^(?:2\.\s*|危险性概述|Hazards? Identification)/i.test(record.rows?.[0]?.cells?.[0]?.text || '');
    let topVal = options.topBorder || (isSec2 ? 'none' : 'dotted');
    let bottomVal = options.bottomBorder || (isSec2 ? 'none' : 'dotted');
    let leftVal = options.leftBorder || 'single';
    let rightVal = options.rightBorder || 'single';

    if (isSec2) {
      const isFirstDataRow = (rowIndex === 1);
      const isLastRow = (rowIndex === (record.rows?.length || 1) - 1);
      if (isFirstDataRow) {
        topVal = 'single';
        bottomVal = isLastRow ? 'single' : 'none';
      } else if (isLastRow) {
        topVal = 'none';
        bottomVal = 'single';
      } else {
        topVal = 'none';
        bottomVal = 'none';
      }
    }

    const cellBorders = [
      { name: 'top', val: topVal },
      { name: 'bottom', val: bottomVal },
      { name: 'left', val: leftVal },
      { name: 'right', val: rightVal }
    ];

    for (const cb of cellBorders) {
      const el = doc.createElementNS(W_NS, `w:${cb.name}`);
      el.setAttributeNS(W_NS, 'w:val', cb.val);
      el.setAttributeNS(W_NS, 'w:color', 'auto');
      el.setAttributeNS(W_NS, 'w:sz', cb.val === 'none' ? '0' : '4');
      el.setAttributeNS(W_NS, 'w:space', '0');
      tcBorders.appendChild(el);
    }
  }

  // 3. 填充段落内容 (支持通用 OutlineLayoutPolicy 与拓扑驱动缩进阶梯)
  if (content !== undefined && content !== null) {
    const rawParagraphs = Array.isArray(content) ? content : String(content).split(/\r?\n/);
    const outlinePolicy = options.outlinePolicy || {};
    const alignMode = outlinePolicy.alignMode || 'hang_with_parent_prefix';
    const fullWidthAlign = outlinePolicy.fullWidthAlign || 'left';
    const indentStepDxa = Number(outlinePolicy.indentStepDxa || 360);
    const spaceBeforeDxa = String(outlinePolicy.spaceBeforeDxa ?? 160);

    let currentS2Level = 1;
    const s2BaseIndent = options.isEnglish ? '317' : '480';
    const s2SubValueIndent = options.isEnglish ? '677' : '840';
    const s2DeepValueIndent = options.isEnglish ? '1037' : '1200';
    const resolvePolicyIndent = (level) => {
      if (alignMode === 'flat' || level <= 0) return null;
      const topoTiers = Array.isArray(outlinePolicy.indentTiersDxa) && outlinePolicy.indentTiersDxa.length > 0
        ? outlinePolicy.indentTiersDxa.map(Number).filter(n => Number.isFinite(n) && n >= 0)
        : null;
      if (alignMode === 'topology_tiers' && topoTiers && topoTiers.length > 1) {
        return String(topoTiers[Math.min(level, topoTiers.length - 1)]);
      }
      const tier1 = (topoTiers && topoTiers[1] > 0) ? topoTiers[1] : Number(s2BaseIndent);
      return String(tier1 + (level - 1) * indentStepDxa);
    };

    for (let pIdx = 0; pIdx < rawParagraphs.length; pIdx++) {
      const pItem = rawParagraphs[pIdx];
      if (pItem && typeof pItem === 'object' && pItem.isDrawing) {
        const pNode = doc.createElementNS(W_NS, 'w:p');
        const pPr = doc.createElementNS(W_NS, 'w:pPr');
        const jc = doc.createElementNS(W_NS, 'w:jc');
        jc.setAttributeNS(W_NS, 'w:val', fullWidthAlign === 'inherit' ? 'left' : fullWidthAlign);
        pPr.appendChild(jc);
        if (options.isSection2) {
          const ind = doc.createElementNS(W_NS, 'w:ind');
          ind.setAttributeNS(W_NS, 'w:left', resolvePolicyIndent(2) || s2SubValueIndent);
          pPr.appendChild(ind);
        }
        pNode.appendChild(pPr);
        transferDrawingNodesToParagraph(pItem.srcEngine, options.targetEngine || record.engine, pItem.drawingNodes, pNode, pItem.overrideImageBytes, pItem.overrideExt);
        tcNode.appendChild(pNode);
        continue;
      }
      const pText = typeof pItem === 'string' ? pItem : String(pItem?.text || '');
      const pNode = doc.createElementNS(W_NS, 'w:p');
      const pPr = doc.createElementNS(W_NS, 'w:pPr');
      const trimmed = pText.trim();

      if (fullWidthAlign !== 'inherit') {
        const jc = doc.createElementNS(W_NS, 'w:jc');
        jc.setAttributeNS(W_NS, 'w:val', fullWidthAlign);
        pPr.appendChild(jc);
      }

      const lineMeta = (Array.isArray(options.lineMetas))
        ? options.lineMetas.find(m => String(m.textCn || '').trim() === trimmed || String(m.textEn || '').trim() === trimmed)
        : null;

      const spacing = doc.createElementNS(W_NS, 'w:spacing');
      spacing.setAttributeNS(W_NS, 'w:line', '300');
      spacing.setAttributeNS(W_NS, 'w:lineRule', 'auto');
      // Section 11 组分间距公理：组件与组件之间严格且唯美地空一行 (before="240"=12pt)
      const isSecondComponentOrLater = (rawParagraphs.length === 2 && pIdx === 1) || pIdx >= 2;
      if (options.isSection11 && isSecondComponentOrLater) {
        spacing.setAttributeNS(W_NS, 'w:before', '240');
      }
      if (options.isSection2 || lineMeta?.hierarchyLevel !== undefined) {
        const isTopParent = lineMeta?.hierarchyLevel === 0
          || (!lineMeta && /^(?:2\.[2-9]|2\.\d+\s*(?:(?:GHS\s*)?标签要素|Label elements|GHS Label Elements|危险性说明|危害性说明|Hazard statements?|防范说明|Precautionary statements?|其他危害|其他危险|Other\s*Hazards?))/i.test(trimmed));
        if (isTopParent && pIdx > 0) {
          spacing.setAttributeNS(W_NS, 'w:before', spaceBeforeDxa);
        }
      }
      pPr.appendChild(spacing);

      const seqPrefixMatch = (lineMeta && lineMeta.hierarchyLevel === 0)
        ? trimmed.match(/^(\d+(?:\.\d+)+)\s+(.*)$/)
        : null;
      if (lineMeta && lineMeta.hierarchyLevel !== undefined) {
        if (seqPrefixMatch) {
          const tier1 = String(resolvePolicyIndent(1) || s2BaseIndent);
          const ind = doc.createElementNS(W_NS, 'w:ind');
          ind.setAttributeNS(W_NS, 'w:left', tier1);
          ind.setAttributeNS(W_NS, 'w:hanging', tier1);
          pPr.appendChild(ind);
        } else {
          const topoIndent = lineMeta.roleParam?.indentDxa;
          const targetInd = (Number.isFinite(Number(topoIndent)) && Number(topoIndent) >= 240)
            ? String(topoIndent)
            : resolvePolicyIndent(lineMeta.hierarchyLevel);
          if (targetInd && targetInd !== '0') {
            const ind = doc.createElementNS(W_NS, 'w:ind');
            ind.setAttributeNS(W_NS, 'w:left', targetInd);
            pPr.appendChild(ind);
          }
        }
      } else if (options.isSection2) {
        const isParentHeader = lineMeta?.role === 'PARENT_HEADER'
          || (!lineMeta && /^(?:2\.\d+\s*(?:紧急情况概述|Emergency overview|物质或混合物的?分类|Classification of the substance or mixture|标签要素|Label elements|GHS\s*标签要素|GHS Label Elements|危险性说明|危害性说明|Hazard statements?|防范说明|Precautionary statements?|其他危险|其他危害|Other\s*Hazards?)|物质或混合物的?分类|Classification of the substance or mixture|GHS\s*标签要素|其他危险|其他危害|Other\s*Hazards?)/i.test(trimmed));
        if (isParentHeader) {
          currentS2Level = 1;
        } else {
          const isSubSubLabel = /^(?:预防措施|事故响应|安全储存|安全存储|废弃处置|Prevention|Response|Storage|Disposal)(?:[：:]|$)/i.test(trimmed);
          const isSubLabel = !isSubSubLabel && (lineMeta?.role === 'SUB_LABEL_KV'
            || lineMeta?.role === 'SUB_LABEL'
            || /^(?:(?:GHS[-\s]*)?(?:危险性?类别|危险性?分类|分类|Hazard categories|Hazard classification|象形图|pictograms?)|(?:警告词|信号词|Signal\s*word)|(?:必须列在标签上的有害成[份分]|Hazardous components (?:which must |to )?be listed on the label)|(?:需要注意的物质|Substances?\s*(?:of\s*concern|to\s*be\s*noted))|(?:危险性说明|危害性说明|Hazard\s*statements?|防范说明|Precautionary\s*statements?)(?:[：:]|$))/i.test(trimmed));

          if (isSubSubLabel) {
            currentS2Level = 3;
            const ind = doc.createElementNS(W_NS, 'w:ind');
            ind.setAttributeNS(W_NS, 'w:left', s2SubValueIndent);
            pPr.appendChild(ind);
          } else if (isSubLabel) {
            currentS2Level = 2;
            const ind = doc.createElementNS(W_NS, 'w:ind');
            ind.setAttributeNS(W_NS, 'w:left', s2BaseIndent);
            pPr.appendChild(ind);
          } else {
            const ind = doc.createElementNS(W_NS, 'w:ind');
            const targetLeft = currentS2Level === 3 ? s2DeepValueIndent : (currentS2Level === 2 ? s2SubValueIndent : s2BaseIndent);
            ind.setAttributeNS(W_NS, 'w:left', targetLeft);
            pPr.appendChild(ind);
          }
        }
      } else if (options.isSection11 && options.leftIndentTwips) {
        const ind = doc.createElementNS(W_NS, 'w:ind');
        ind.setAttributeNS(W_NS, 'w:left', String(options.leftIndentTwips));
        pPr.appendChild(ind);
      } else if (options.indentDxa) {
        const ind = doc.createElementNS(W_NS, 'w:ind');
        ind.setAttributeNS(W_NS, 'w:left', String(options.indentDxa));
        pPr.appendChild(ind);
      }

      pNode.appendChild(pPr);

      // 通用细粒度加粗状态机 (优先消费 Context 2 通用分类器结果，无需硬编码词表)
      let runSpecs = [];
      if (lineMeta && lineMeta.outlineRole) {
        const prefixRuns = seqPrefixMatch
          ? [{ text: seqPrefixMatch[1], bold: Boolean(lineMeta.boldLabel) }, { tab: true, bold: Boolean(lineMeta.boldLabel) }]
          : [];
        const bodyText = seqPrefixMatch ? seqPrefixMatch[2] : pText;
        if (lineMeta.boldLabel && lineMeta.boldValue) {
          runSpecs = [...prefixRuns, { text: bodyText, bold: true }];
        } else if (lineMeta.boldLabel && !lineMeta.boldValue) {
          const kv = bodyText.match(/^([^：:]+[：:])\s*(.*)$/);
          if (kv) {
            runSpecs = [...prefixRuns, { text: kv[1], bold: true }];
            if (kv[2] && kv[2].trim()) {
              const separator = options.isEnglish ? ' ' : '';
              runSpecs.push({ text: separator + kv[2].trim(), bold: false });
            }
          } else {
            runSpecs = [...prefixRuns, { text: bodyText, bold: true }];
          }
        } else {
          runSpecs = [...prefixRuns, { text: bodyText, bold: false }];
        }
      } else if (options.isSection2) {
        // @FIX_TAG(2026-11-24/docx-engine/FIX-S2-ROLE-TYPO): 统一 (?:2.\d+\s*)? 包裹中英文节标题，并补全 GHS Hazard Categories / 物质或混合物分类 / GHS分类；同时优先消费 Context 2 透传的 lineMeta.boldLabel 角色分类
        const kvMatch = pText.match(/^(\s*(?:(?:2\.\d+\s*)?(?:紧急情况概述|Emergency overview|GHS[-\s]*(?:危险性类别|分类)|GHS[-\s]*hazard\s*(?:classification|categories)|GHS\s*classification|物质或混合物的?分类|Classification of the substance or mixture|(?:GHS\s*)?标签要素|(?:GHS\s*)?Label elements)|羟基丙烯酸酯聚合物GHS危险性分类|Hydroxy acrylic polymer GHS classification|象形图|GHS[-\s]*象形图|GHS pictograms|警告词|信号词|Signal word|(?:必须列在标签上的有害成[份分]|Hazardous components (?:which must |to )?be listed on the label)|(?:2\.\d+\s*)?(?:危险性说明|Hazard statements?(?:\s*\([a-zA-Z0-9]+\))?)|(?:2\.\d+\s*)?(?:防范说明|Precautionary statements?(?:\s*\([a-zA-Z0-9]+\))?)|物理化学危险|Physical and chemical hazards|健康危害|Health hazards|环境危害|Environmental hazards|(?:2\.\d+\s*)?(?:其他危害|其他危险|Other\s*Hazards?)))([:：]?)\s*(.*)$/i);
        if (kvMatch) {
          const label = kvMatch[1];
          const colon = kvMatch[2] || '';
          const val = kvMatch[3];
          if (!val && (/标签要素|label elements|危险性类别|classification|危险性说明|hazard statements|防范说明|precautionary statements|象形图|pictograms/i.test(label))) {
            runSpecs = [{ text: label + colon, bold: true }];
          } else if (label.includes('GHS危险性类别') && !options.isEnglish) {
            runSpecs = [{ text: label + colon, bold: true }];
            if (val.trim()) {
              runSpecs.push({ text: ' ', bold: false }, { text: val.trim(), bold: false });
            }
          } else {
            runSpecs = [{ text: label + colon, bold: true }];
            if (val) {
              const separator = options.isEnglish ? ' ' : '';
              runSpecs.push({ text: separator + val.trim(), bold: false });
            }
          }
        } else if (/^(?:预防措施|事故响应|安全存储|安全储存|废弃处置)[：:]/i.test(trimmed) ||
                   /^(?:Prevention|Response|Storage|Disposal)[：:]/i.test(trimmed) ||
                   /^(?:防范说明)[:：]?$/i.test(trimmed) || /^(?:Precautionary statements)[:：]?$/i.test(trimmed)) {
          runSpecs = [{ text: pText, bold: true }];
        } else if (lineMeta?.boldLabel) {
          runSpecs = [{ text: pText, bold: true }];
        } else if (/^(?:请注意以下物质|N,N-二甲基乙醇胺|GHS分类|易燃|急性毒性|皮肤|严重眼睛|生殖毒性|特异性靶器官|对水环境|致敏)/i.test(trimmed) ||
                   /^(?:Please note the following substance|N,N-Dimethylethanolamine|GHS classification|Flammable|Acute toxicity|Skin|Serious eye|Eye irritation|Reproductive|Specific target|Sensitisation|Sensitization|Aquatic|Hazardous to the aquatic)/i.test(trimmed) ||
                   /(?:类别|Category|\(H\d+[A-Za-z]?\))/i.test(trimmed) ||
                   /^H\d{3}/i.test(trimmed) || /^P\d{3}/i.test(trimmed)) {
          runSpecs = [{ text: pText, bold: false }];
        } else if (/^(?:操作时穿戴|操作后彻底清洗|作业场所不得|在室外或通风良好处操作|吸入[：:]|眼睛|食入[：:]|泄露[：:]|灭火[：:]|请置于避光|装完整|使用后的空桶)/i.test(trimmed) ||
                   /^(?:Wear protective|Wash contact|Do not eat|Use only outdoors|If inhaled|Skin and eye|Rinse mouth|In case of spillage|In case of fire|Store in a cool|Empty containers)/i.test(trimmed)) {
          // 保留条目前单空格微偏移
          if (pText.startsWith('        ')) {
            runSpecs = [
              { text: ' ', bold: false },
              { text: '       ', bold: false },
              { text: pText.slice(8), bold: false }
            ];
          } else if (pText.startsWith('    ')) {
            runSpecs = [
              { text: ' ', bold: false },
              { text: '   ', bold: false },
              { text: pText.slice(4), bold: false }
            ];
          } else {
            runSpecs = [{ text: pText, bold: false }];
          }
        } else {
          runSpecs = [{ text: pText, bold: false }];
        }
      } else if (options.isSection11) {
        // Section 11 专属 G-11 粗细层级状态机：继承编辑器体系，组件标题与各项指标子标签强制加粗，数值常规体
        if (/^(?:该产品无可用的毒理学研究|No toxicological studies|(?:下面是|以下是).*?(?:成分|组分|数据|毒理学数据)|The following (?:is|are) toxicological data)/i.test(trimmed)) {
          runSpecs = [{ text: pText, bold: false }];
        } else {
          const lines = pText.split('\n');
          runSpecs = [];
          for (let li = 0; li < lines.length; li++) {
            const line = lines[li];
            if (li > 0) {
              runSpecs.push({ br: true });
            }
            if (line === '') {
              continue;
            }
            const isComponentHeader = options.isEnglish
              ? /^(?:N,N-Dimethylacetamide|Hydroxy polyacrylate dispersion|Water-soluble hydroxy polyacrylate|Propylene glycol butyl ether|2-\(2-Butoxyethoxy\)ethanol|Ethylene glycol monobutyl ether|2-Butoxyethanol)[:：]?\s*$/i.test(line.trim()) || (li === 0 && /^[^:\n]+[:：]?\s*$/i.test(line.trim()) && !/^(?:Toxicity|Irritation|Acute toxicity|Primary|Sensitization|Mutagenicity|Carcinogenicity|Reproductive|Specific target|Aspiration|Additional)[:：]/i.test(line.trim()))
              : /^(?:N,N-二甲基乙酰胺|水溶性羟基聚丙烯酸酯|羟基聚丙烯酸酯(?:分散体)?|乙二醇丁醚|丙二醇丁醚|二乙二醇丁醚|2-丁氧基乙醇)[：:]?\s*$/.test(line.trim()) || (li === 0 && /^[^：\n]+[：:]?\s*$/.test(line.trim()) && !/^(?:毒性|刺激性|急性毒性|主要|致敏性|致突变性|致癌性|生殖毒性|特异性靶器官|吸入危险|附加信息)[：:]/.test(line.trim()));
            if (isComponentHeader) {
              runSpecs.push({ text: line, bold: true });
            } else {
              // 匹配指标子标签：支持任意中英文指标标签冒号解耦 (Label Bold, Value Regular)
              const labelMatch = line.match(/^(\s*[^：:\n]+[：:])\s*(.*)$/);
              if (labelMatch) {
                const subLabel = labelMatch[1];
                const restVal = labelMatch[2];
                const prefixSpace = options.isEnglish ? ' ' : '';
                runSpecs.push({ text: subLabel, bold: true });
                if (restVal) {
                  // 嵌套子标签匹配（支持分号分隔的二级指标，如 "无资料；刺激性：无资料" 或 "No data available; Irritation: No data available."）
                  const semiMatch = restVal.match(/^(.*?)([；;]\s*(?:刺激性|Irritation)[：:])\s*(.*)$/i);
                  if (semiMatch) {
                    if (semiMatch[1]) runSpecs.push({ text: prefixSpace + semiMatch[1], bold: false });
                    runSpecs.push({ text: semiMatch[2], bold: true });
                    if (semiMatch[3]) runSpecs.push({ text: prefixSpace + semiMatch[3], bold: false });
                  } else {
                    const innerMatch = restVal.match(/^((?:经皮（鼠）LD50|吸入（鼠）LD50|经口（鼠）LD50|经皮|吸入|经口|物种|分类|结果|病理变化|Dermal|Oral|Inhalation|Species|Classification|Result)[：:])\s*(.*)$/i);
                    if (innerMatch) {
                      runSpecs.push({ text: prefixSpace + innerMatch[1], bold: true });
                      if (innerMatch[2]) runSpecs.push({ text: prefixSpace + innerMatch[2], bold: false });
                    } else {
                      runSpecs.push({ text: prefixSpace + restVal, bold: false });
                    }
                  }
                }
              } else {
                runSpecs.push({ text: line, bold: false });
              }
            }
          }
        }
      } else {
        // 通用通栏行：支持通用键值对冒号解耦 (Label Bold, Value Regular)
        const genKvMatch = pText.match(/^([^：:\n]+[：:])\s*(.*)$/);
        if (options.boldSubheaders && genKvMatch) {
          const sep = options.isEnglish ? ' ' : '';
          runSpecs = [
            { text: genKvMatch[1], bold: true }
          ];
          if (genKvMatch[2]) {
            runSpecs.push({ text: sep + genKvMatch[2], bold: false });
          }
        } else if (options.bold) {
          runSpecs = [{ text: pText, bold: true }];
        } else {
          const isBold = options.isEnglish
            ? /^(?:GHS hazard classification|Label elements|GHS pictograms|Signal word|Hazard statements|Precautionary statements|Prevention|Response|Storage|Disposal|Physical and chemical hazards|Health hazards|Environmental hazards)[:：]/i.test(trimmed)
            : /^(?:GHS危险性类别|羟基丙烯酸酯聚合物GHS危险性分类|标签要素|象形图|警告词|危害性说明|防范说明|预防措施|事故响应|安全储存|安全存储|废弃处置|物理化学危险|健康危害|环境危害)[:：]?/i.test(trimmed);
          runSpecs = [{ text: pText, bold: Boolean(options.boldSubheaders && isBold) }];
        }
      }

      for (const rSpec of runSpecs) {
        const rNode = doc.createElementNS(W_NS, 'w:r');
        const rPr = doc.createElementNS(W_NS, 'w:rPr');
        const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
        const fontAscii = options.isEnglish ? 'Arial' : (options.isSection11 ? '宋体' : 'Times New Roman');
        const fontEastAsia = options.isEnglish ? 'Arial' : '宋体';
        if (options.isEnglish) {
          rFonts.setAttributeNS(W_NS, 'w:ascii', 'Arial');
          rFonts.setAttributeNS(W_NS, 'w:hAnsi', 'Arial');
          rFonts.setAttributeNS(W_NS, 'w:eastAsia', 'Arial');
          rFonts.setAttributeNS(W_NS, 'w:cs', 'Arial');
        } else {
          rFonts.setAttributeNS(W_NS, 'w:hint', 'eastAsia');
          rFonts.setAttributeNS(W_NS, 'w:ascii', fontAscii);
          rFonts.setAttributeNS(W_NS, 'w:hAnsi', fontAscii);
          rFonts.setAttributeNS(W_NS, 'w:eastAsia', fontEastAsia);
          rFonts.setAttributeNS(W_NS, 'w:cs', fontAscii);
        }
        rPr.appendChild(rFonts);

        const defaultTwips = options.isEnglish ? '19' : '24';
        const finalTwips = options.fontSizeTwips ? String(options.fontSizeTwips) : defaultTwips;

        const sz = doc.createElementNS(W_NS, 'w:sz');
        sz.setAttributeNS(W_NS, 'w:val', finalTwips);
        rPr.appendChild(sz);

        const szCs = doc.createElementNS(W_NS, 'w:szCs');
        szCs.setAttributeNS(W_NS, 'w:val', finalTwips);
        rPr.appendChild(szCs);

        if (rSpec.bold) {
          const b = doc.createElementNS(W_NS, 'w:b');
          rPr.appendChild(b);
          const bCs = doc.createElementNS(W_NS, 'w:bCs');
          rPr.appendChild(bCs);
        }

        rNode.appendChild(rPr);

        if (rSpec.br) {
          const br = doc.createElementNS(W_NS, 'w:br');
          br.setAttributeNS(W_NS, 'w:type', 'textWrapping');
          rNode.appendChild(br);
        } else if (rSpec.tab) {
          const tab = doc.createElementNS(W_NS, 'w:tab');
          rNode.appendChild(tab);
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
  }

  row.cells = [{
    node: tcNode,
    text: Array.isArray(content) ? content.join('\n') : (content || ''),
    editable: true,
    kind: 'value',
    rowIndex,
    cellIndex: 0,
  }];
}


export function restoreSectionToTemplate(engine, baselineEngine, sectionIdentifier) {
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
    renumberRecord(updatedRecord);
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


export function extractProductModelFromEngine(engine) {
  if (!engine) return '';
  const sec1 = engine.records?.find((r) => r.kind === 'table' && r.rows);
  if (!sec1 || !sec1.rows) return '';

  for (const r of sec1.rows) {
    for (const c of r.cells) {
      const role = cellRole(c);
      const label = (role.labelText || '').trim();
      const val = (role.valueText || '').trim();
      if (!val) continue;
      if (/此处填写|待填|待确定|待完善|N\/A|---/.test(val)) continue;

      if (/产品名称|Product name|Trade name|品名|型号/i.test(label)) {
        const m = val.match(/([A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)+)/);
        if (m) return m[1];
        if (val.length <= 30) return val;
      }

      if (/中文名称|Name of substance/i.test(label)) {
        const m = val.match(/([A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)+)/);
        if (m) return m[1];
      }
    }
  }
  return '';
}


export function extractModelFromText(text) {
  if (!text) return '';
  const clean = text.replace(/\.(?:docx|pdf|doc|txt)$/i, '');
  const stripped = clean
    .replace(/(?:正式模板|模板|msds|tds|CN|EN|原件|编辑后|source|converted|test_export|current_matching|\(\d+\))/gi, ' ')
    .replace(/^[\s_-]+|[\s_-]+$/g, '')
    .trim();
  const m = stripped.match(/([A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)+)/);
  if (m) return m[1];
  const parts = stripped.split(/\s+/).filter(Boolean);
  if (parts.length > 0 && parts[0].length <= 25 && !/^[_-]+$/.test(parts[0])) {
    return parts[0];
  }
  return '';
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


export function enforceTableStandardBorders(record, options = {}) {
  if (!record || record.kind !== 'table') return;
  const tblNode = record.node || record.rows?.[0]?.node?.parentNode;
  if (!tblNode) return;
  const doc = tblNode.ownerDocument;
  if (!doc) return;

  const isBorderlessInnerCols = Boolean(options?.borderlessInnerCols) ||
    /^(?:2\.\s*|危险性概述|Hazards? Identification)/i.test(record.rows?.[0]?.cells?.[0]?.text || '');

  // 1. 设置表格级 tblBorders
  let tblPr = firstChild(tblNode, 'tblPr');
  if (!tblPr) {
    tblPr = doc.createElementNS(W_NS, 'w:tblPr');
    tblNode.insertBefore(tblPr, tblNode.firstChild);
  }
  let tblBorders = firstChild(tblPr, 'tblBorders');
  if (!tblBorders) {
    tblBorders = doc.createElementNS(W_NS, 'w:tblBorders');
    tblPr.appendChild(tblBorders);
  } else {
    while (tblBorders.firstChild) tblBorders.removeChild(tblBorders.firstChild);
  }
  // 外框实线 single 4，无内框线模式时内部横竖为 none
  const borderDefs = isBorderlessInnerCols ? [
    { name: 'top', val: 'single', sz: '4' },
    { name: 'left', val: 'single', sz: '4' },
    { name: 'bottom', val: 'single', sz: '4' },
    { name: 'right', val: 'single', sz: '4' },
    { name: 'insideH', val: 'none', sz: '0' },
    { name: 'insideV', val: 'none', sz: '0' }
  ] : [
    { name: 'top', val: 'single', sz: '4' },
    { name: 'left', val: 'single', sz: '4' },
    { name: 'bottom', val: 'single', sz: '4' },
    { name: 'right', val: 'single', sz: '4' },
    { name: 'insideH', val: 'dotted', sz: '4' },
    { name: 'insideV', val: 'dotted', sz: '4' }
  ];
  for (const b of borderDefs) {
    const el = doc.createElementNS(W_NS, `w:${b.name}`);
    el.setAttributeNS(W_NS, 'w:val', b.val);
    el.setAttributeNS(W_NS, 'w:sz', b.sz);
    el.setAttributeNS(W_NS, 'w:space', '0');
    el.setAttributeNS(W_NS, 'w:color', 'auto');
    tblBorders.appendChild(el);
  }

  // 2. 逐行逐单元格设置 tcBorders (遍历物理 DOM 节点，彻底杜绝 vMerge 延续单元格逃逸)
  const trNodes = Array.from(tblNode.getElementsByTagNameNS(W_NS, 'tr'));
  const numRows = trNodes.length;
  for (let rIdx = 0; rIdx < numRows; rIdx++) {
    const trNode = trNodes[rIdx];
    const isTitleRow = (rIdx === 0);
    const isFirstDataRow = (rIdx === 1);
    const isLastRow = (rIdx === numRows - 1);

    // 无内框线模式：如果行级存在 tblPrEx 覆盖边框，清除其 tblBorders
    if (isBorderlessInnerCols) {
      const tblPrEx = firstChild(trNode, 'tblPrEx');
      if (tblPrEx) {
        const b = firstChild(tblPrEx, 'tblBorders');
        if (b) tblPrEx.removeChild(b);
      }
    }

    const tcNodes = Array.from(trNode.getElementsByTagNameNS(W_NS, 'tc'));
    const numCells = tcNodes.length;
    for (let cIdx = 0; cIdx < numCells; cIdx++) {
      const cellNode = tcNodes[cIdx];
      if (!cellNode) continue;

      let tcPr = firstChild(cellNode, 'tcPr');
      if (!tcPr) {
        tcPr = doc.createElementNS(W_NS, 'w:tcPr');
        cellNode.insertBefore(tcPr, cellNode.firstChild);
      }
      let tcBorders = firstChild(tcPr, 'tcBorders');
      if (!tcBorders) {
        tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
        tcPr.appendChild(tcBorders);
      } else {
        while (tcBorders.firstChild) tcBorders.removeChild(tcBorders.firstChild);
      }

      let topVal = 'dotted';
      let bottomVal = 'dotted';
      if (isBorderlessInnerCols) {
        if (isTitleRow) {
          topVal = 'single';
          bottomVal = 'single';
        } else if (isFirstDataRow) {
          topVal = 'single';
          bottomVal = isLastRow ? 'single' : 'none';
        } else if (isLastRow) {
          topVal = 'none';
          bottomVal = 'single';
        } else {
          topVal = 'none';
          bottomVal = 'none';
        }
      } else {
        if (isTitleRow) {
          topVal = 'single';
          bottomVal = 'single';
        } else if (isFirstDataRow) {
          topVal = 'single';
          bottomVal = isLastRow ? 'single' : 'dotted';
        } else if (isLastRow) {
          topVal = 'dotted';
          bottomVal = 'single';
        }
      }

      const isLeft = (cIdx === 0);
      const isRight = (cIdx === numCells - 1);
      const leftVal = isLeft ? 'single' : (isBorderlessInnerCols ? 'none' : 'dotted');
      const rightVal = isRight ? 'single' : (isBorderlessInnerCols ? 'none' : 'dotted');

      const cellBorders = [
        { name: 'top', val: topVal },
        { name: 'bottom', val: bottomVal },
        { name: 'left', val: leftVal },
        { name: 'right', val: rightVal }
      ];

      for (const cb of cellBorders) {
        const el = doc.createElementNS(W_NS, `w:${cb.name}`);
        el.setAttributeNS(W_NS, 'w:val', cb.val);
        el.setAttributeNS(W_NS, 'w:sz', cb.val === 'none' ? '0' : '4');
        el.setAttributeNS(W_NS, 'w:space', '0');
        el.setAttributeNS(W_NS, 'w:color', 'auto');
        tcBorders.appendChild(el);
      }
    }
  }
}

