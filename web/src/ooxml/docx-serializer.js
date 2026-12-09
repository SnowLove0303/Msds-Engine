import JSZip from 'jszip';
import { shouldApplyRowCantSplit, normalizeSingleLineBloatedRowHeight } from '../topology-pagination-primitives.js';
import {
  W_NS,
  DocxEngineError,
  localName,
  directChildren,
  descendants,
  firstChild,
  parseXml,
  parseNumberingDefinitions,
  parseRun,
  parseParagraph,
  serializer
} from './xml-dom-utils.js';
import {
  cellRole,
  buildRelationshipMap,
  deriveRoleStyles,
  parsePartRecords,
  countUnsupported,
  allXmlEntries,
  portableModel,
  allTablesInDocument
} from './docx-parser.js';
import { extractHeaderFooterData, stampDocumentIdentity } from './docx-header-footer.js';

export async function loadDocx(source, sourceName = 'document.docx', options = {}) {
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
  const domainRules = options?.ooxmlDomainRules || null;
  const parseOpts = {
    sectionLabelFormatter: options?.sectionLabelFormatter || null,
    imagePlaceholderText: options?.imagePlaceholderText ?? domainRules?.imagePlaceholderText ?? ''
  };
  const headerFooterPartLabel = options?.headerFooterPartLabel ?? 'Header / Footer';

  const engine = {
    sourceName,
    originalBytes: new Uint8Array(bytes),
    zip,
    documentXml,
    supportingXml,
    numberingDefinitions,
    relationshipMap,
    ooxmlDomainRules: domainRules,
    records: [],
    warnings: [],
    coverage: {},
    roleStyles: { label: { bold: true }, value: { bold: false } },
    headerFooterData: null,
    relsText: relsText || '',
    mediaFiles,
    refresh() {
      const prevTableSections = new Map(
        (this.records || [])
          .filter((r) => r.part === 'word/document.xml' && r.kind === 'table' && Number.isFinite(Number(r.sectionNumber)))
          .map((r) => [r.tableIndex, Number(r.sectionNumber)])
      );
      this.records = [];
      this.warnings = [];
      const numbering = { definitions: this.numberingDefinitions, state: {} };
      this.records.push(...parsePartRecords(this.documentXml, 'word/document.xml', this.relationshipMap, '', numbering, prevTableSections, parseOpts));
      for (const rec of this.records) {
        if (rec.part === 'word/document.xml' && rec.kind === 'table' && !rec.sectionNumber && prevTableSections.has(rec.tableIndex)) {
          const secNum = prevTableSections.get(rec.tableIndex);
          rec.sectionNumber = secNum;
          rec.section = typeof parseOpts.sectionLabelFormatter === 'function'
            ? parseOpts.sectionLabelFormatter(secNum)
            : `Section ${secNum}`;
        }
      }
      for (const [partName, xmlText] of Object.entries(this.supportingXml)) {
        if (!/^word\/(?:header|footer)\d+\.xml$/.test(partName)) continue;
        const partXml = parseXml(xmlText, partName);
        const partRelsName = `word/_rels/${partName.split('/').pop()}.rels`;
        const relText = this.supportingXml[partRelsName];
        this.records.unshift(...parsePartRecords(partXml, partName, buildRelationshipMap(relText), headerFooterPartLabel, { definitions: this.numberingDefinitions, state: {} }, null, parseOpts));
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
      this.headerFooterData = extractHeaderFooterData(this, options);
      return this;
    },
    async exportArrayBuffer() {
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
    stampIdentity(info, stampOptions = {}) {
      stampDocumentIdentity(this, info, stampOptions);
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


export function combinedNodeText(nodes) {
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


export function distributeText(nodes, value) {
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


export function applyRoleTypography(nodes, roleStyle, defaultBold) {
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

  const normalizedVal = valStr.replace(/\r\n?/g, '\n');
  const emitTrueParagraphs = roleStyle?.multilineMode === 'paragraphs';
  const hasBoldLabelInDestP = Boolean(
    destinationParagraph &&
    cell.paragraphs.some((p) => p.node === destinationParagraph && p.runs.some((r) => r.bold && (r.text || '').trim()))
  );

  if (emitTrueParagraphs && normalizedVal.includes('\n') && !hasBoldLabelInDestP && cell.node && destinationParagraph) {
    const doc = cell.node.ownerDocument;
    const lines = normalizedVal.split('\n');
    const templatePPr = firstChild(destinationParagraph, 'pPr');
    const templateRPr = firstChild(destinationRun, 'rPr');

    writeRunTextContent(destinationRun, lines[0] || '');
    applyRoleTypography(Array.from(destinationRun.getElementsByTagNameNS(W_NS, 't')), roleStyle, false);

    // 移除除 destinationParagraph 外已清空的非加粗旧段落
    for (const paragraph of cell.paragraphs) {
      if (paragraph.node !== destinationParagraph && !paragraphHasContent(paragraph.node)) {
        paragraph.node.parentNode?.removeChild(paragraph.node);
      }
    }

    let anchorNode = destinationParagraph;
    for (let li = 1; li < lines.length; li++) {
      const lineText = lines[li];
      const newP = doc.createElementNS(W_NS, 'w:p');
      if (templatePPr) newP.appendChild(templatePPr.cloneNode(true));
      if (lineText.length > 0) {
        const newRun = doc.createElementNS(W_NS, 'w:r');
        if (templateRPr) newRun.appendChild(templateRPr.cloneNode(true));
        writeRunTextContent(newRun, lineText);
        applyRoleTypography(Array.from(newRun.getElementsByTagNameNS(W_NS, 't')), roleStyle, false);
        newP.appendChild(newRun);
      }
      if (anchorNode.nextSibling) {
        cell.node.insertBefore(newP, anchorNode.nextSibling);
      } else {
        cell.node.appendChild(newP);
      }
      anchorNode = newP;
    }

    cell.paragraphs = directChildren(cell.node, 'p').map((pNode) => parseParagraph(pNode));
    return;
  }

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


export function enableCrossPageBreaksForAllSections(engine, paginationPolicy = null) {
  // 统一复用 L2 几何视觉行数策略 (shouldApplyRowCantSplit + L1 paginationPolicy)，杜绝硬编码段数启发式
  if (!engine?.documentXml) return;
  const doc = engine.documentXml;
  const tables = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
  for (const tbl of tables) {
    const trs = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
    for (let rIdx = 1; rIdx < trs.length; rIdx++) {
      const tr = trs[rIdx];
      let trPr = tr.getElementsByTagNameNS(W_NS, 'trPr')[0];
      const keepAtomic = shouldApplyRowCantSplit(tr, {
        rowIndex: rIdx,
        paginationPolicy
      });
      if (!keepAtomic) {
        if (trPr) {
          const cantSplits = Array.from(trPr.getElementsByTagNameNS(W_NS, 'cantSplit'));
          cantSplits.forEach(cs => trPr.removeChild(cs));
        }
      } else {
        if (!trPr) {
          trPr = doc.createElementNS(W_NS, 'w:trPr');
          tr.insertBefore(trPr, tr.firstChild);
        }
        if (!trPr.getElementsByTagNameNS(W_NS, 'cantSplit')?.[0]) {
          trPr.appendChild(doc.createElementNS(W_NS, 'w:cantSplit'));
        }
      }
    }
  }
}



