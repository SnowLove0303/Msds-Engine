import {
  W_NS,
  PKG_REL_NS,
  localName,
  directChildren,
  descendants,
  descendantsAny,
  firstChild,
  attr,
  parseXml,
  parseRunFormat,
  parseParagraphFormat,
  parseTableProperties,
  parseRowProperties,
  parseCellProperties,
  parseParagraph,
  serializer
} from './xml-dom-utils.js';

export function cellText(cell) {
  return cell.paragraphs.map((paragraph) => paragraph.text).join('\r\n').trim();
}


export function isPunctuationOnly(str) {
  return !str || /^[。.,:：;；、\-—\s/／()（）\[\]【】"'“”‘’!！?？]+$/.test(str.trim());
}


export function isSectionTitle(str) {
  const s = String(str || '').trim();
  if (!s || /^\d+\.\d+/.test(s)) return false;
  return /^(?:v)?\d{1,2}\s*[.、．\s]\s*\S+/i.test(s) && s.length <= 120;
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

      // 3. Structural col > 0 context: In data/value columns, demote non-colon bold text to value unless colon-suffixed or explicitly allowed
      if (cell.col > 0 && cell.row > 0) {
        const hasColonSuffix = /[：:]$/.test(boldText);
        if (!hasColonSuffix) {
          valueParts.push(boldText);
          valueNodes.push(...boldRuns.flatMap((r) => r.textNodes));
          continue;
        }
      }

      // 4. Structural label discrimination (zero CN/EN character-length thresholds):
      // Demote bold prose containing terminal/multi-clause sentence punctuation without colon/section/number cues.
      const endsWithColon = /[：:]$/.test(boldText) || /[：:]$/.test(paragraph.text?.trim() || '');
      const isSecTitle = isSectionTitle(boldText) || (num && isSectionTitle(`${num} ${boldText}`));
      const hasPropertyNumberPrefix = /^\s*(?:v)?\d+(?:[\.．、]\d+)*[\.．、\s]/i.test(boldText);
      const hasSentencePunct = /[。！？!?;；]|,\s+\S+\s+\S+/.test(boldText);
      const isNonSentenceLabel = !hasSentencePunct;

      if (!isNonSentenceLabel && !endsWithColon && !isSecTitle && !hasPropertyNumberPrefix && !num) {
        // Demote to value: multi-clause bold sentence/paragraph, not a slot label
        valueParts.push(boldText);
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


function parseCell(tc, rowIndex, column, span, rowNode, numbering = null, relationshipMap = null, options = {}) {
  const paragraphs = directChildren(tc, 'p').map((paragraph) => parseParagraph(paragraph, numbering, options));
  const nestedTableNodes = directChildren(tc, 'tbl');
  const nestedTables = nestedTableNodes.map((nTbl, nIdx) => buildTableRecord(nTbl, nIdx, 'nested', relationshipMap, '', numbering, options));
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
    hasImages: images.length > 0 || paragraphs.some((p) => Boolean(p.hasImages)),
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


function sectionInfo(title, tableIndex, options = {}) {
  const rawTitle = String(title || '');
  const match = rawTitle.match(/^\s*v?(\d{1,2})\s*[\.、\s]/i);
  const sectionNumber = match ? Number(match[1]) : null;
  const formattedSection = typeof options?.sectionLabelFormatter === 'function'
    ? options.sectionLabelFormatter(sectionNumber)
    : (sectionNumber ? `Section ${sectionNumber}` : 'General');
  return {
    sectionNumber,
    section: formattedSection,
    title: sectionNumber ? rawTitle.replace(/^\s*v(\d+)\s*[\.、]/i, '$1.') : (title || `Table ${tableIndex + 1}`),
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


export function buildTableRecord(table, tableIndex, partName, relationshipMap, prefix = '', numbering = null, options = {}) {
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
        const cell = parseCell(tc, rowIndex, column, span, rowNode, numbering, relationshipMap, options);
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
  const title = rows.flatMap((row) => row.cells).map((cell) => cell.text).find(Boolean) || `Table ${tableIndex + 1}`;
  const info = sectionInfo(title, tableIndex, options);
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
  for (const rule of (Array.isArray(options?.searchAliasRules) ? options.searchAliasRules : [])) {
    if (rule?.pattern && Array.isArray(rule.aliases) && new RegExp(rule.pattern, rule.flags || 'i').test(record.searchText)) {
      record.aliases.push(...rule.aliases);
    }
  }
  record.searchText = record.aliases.length > 0 ? `${record.searchText} ${record.aliases.join(' ')}` : record.searchText;
  const isEmphasizedHeaderCell = (c) => (c.text || '').trim().length > 0 && (
    Boolean(c.format?.shadingFill)
    || c.paragraphs.some((p) => p.runs.some((run) => run.bold || (run.format?.underline && run.format.underline !== 'none')))
  );
  const isPureMultiColHeaderRow = (r) => r.index > 0 &&
    r.cells.length >= 3 && (
      Boolean(r.properties?.header) ||
      Boolean(typeof options?.headerRowMatchFn === 'function' && options.headerRowMatchFn(r)) || (
        !r.cells[0]?.sequence &&
        !r.cells.some((c) => Boolean(c.format?.vMerge)) &&
        r.cells.every(isEmphasizedHeaderCell)
      )
    );
  for (const row of rows) {
    const isHeaderRow = row.index === 0 || isPureMultiColHeaderRow(row);

    for (const cell of row.cells) {
      cell.record = record;
      cell.relationships = cell.images.map((image) => ({ ...image, target: relationshipMap.get(image.rid) || null }));

      if (isHeaderRow) {
        cell.editable = false;
        cell.protectedReason = 'header-row';
        cell.role = 'table-header';
        cell.fontRole = 'label-header';
        cell.kind = 'label-only';
        if (!cell.labelText && cell.text) {
          cell.labelText = cell.text;
          cell.valueText = '';
          cell.labelNodes = cell.paragraphs.flatMap((p) => p.runs.flatMap((r) => r.textNodes));
          cell.valueNodes = [];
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

        const allValueNodesAreBoldLabels = cell.valueNodes.length > 0 && cell.valueNodes.every((n) => cell.labelNodes.includes(n));
        if (row.cells.length > 1 && cell !== row.cells[row.cells.length - 1] && allValueNodesAreBoldLabels) {
          cell.kind = 'label-only';
          cell.valueNodes = [];
          cell.valueText = '';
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


export function buildRelationshipMap(text) {
  if (!text) return new Map();
  const xml = parseXml(text, '关系文件');
  return new Map(Array.from(xml.getElementsByTagNameNS?.(PKG_REL_NS, 'Relationship') || []).map((item) => [
    item.getAttribute('Id'), item.getAttribute('Target'),
  ]));
}


export function sourceOoxml(engine) {
  const result = {
    'word/document.xml': serializer().serializeToString(engine.documentXml),
  };
  for (const [name, xml] of Object.entries(engine.supportingXml || {})) result[name] = xml;
  return result;
}


export function deriveRoleStyles(records) {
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


export function parsePartRecords(xml, partName, relationshipMap, prefix = '', numbering = null, prevTableSections = null, options = {}) {
  const root = xml.documentElement;
  const records = [];
  let tableIndex = 0;
  let currentSectionNumber = null;
  let currentSectionTitle = null;
  for (const child of directChildren(root, 'body').flatMap((body) => directChildren(body))) {
    if (localName(child) === 'tbl') {
      const rec = buildTableRecord(child, tableIndex, partName, relationshipMap, prefix, numbering, options);
      const preservedSec = prevTableSections?.get(tableIndex);
      if (rec.sectionNumber) {
        currentSectionNumber = rec.sectionNumber;
        currentSectionTitle = rec.title;
      } else if (preservedSec) {
        rec.sectionNumber = preservedSec;
        rec.section = prefix || (typeof options?.sectionLabelFormatter === 'function' ? options.sectionLabelFormatter(preservedSec) : `Section ${preservedSec}`);
        currentSectionNumber = preservedSec;
      } else if (currentSectionNumber) {
        rec.sectionNumber = currentSectionNumber;
        rec.section = prefix || (typeof options?.sectionLabelFormatter === 'function' ? options.sectionLabelFormatter(currentSectionNumber) : `Section ${currentSectionNumber}`);
      }
      records.push(rec);
      tableIndex += 1;
    } else if (localName(child) === 'p') {
      const paragraph = parseParagraph(child, numbering, options);
      if (paragraph.text || paragraph.segments.length) {
        const info = sectionInfo(paragraph.text, tableIndex, options);
        if (info.sectionNumber) {
          currentSectionNumber = info.sectionNumber;
          currentSectionTitle = info.title;
        }
        records.push({
          id: `${partName}-paragraph-${records.length}`,
          kind: 'text',
          part: partName,
          title: paragraph.text.slice(0, 80) || 'Document Body',
          text: paragraph.text,
          content: paragraph.segments,
          paragraph,
          section: info.sectionNumber
            ? (typeof options?.sectionLabelFormatter === 'function' ? options.sectionLabelFormatter(info.sectionNumber) : `Section ${info.sectionNumber}`)
            : (currentSectionNumber
                ? (typeof options?.sectionLabelFormatter === 'function' ? options.sectionLabelFormatter(currentSectionNumber) : `Section ${currentSectionNumber}`)
                : (prefix || 'Document Body')),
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
        const rec = buildTableRecord(child, tableIndex++, partName, relationshipMap, prefix, numbering, options);
        if (rec.sectionNumber) {
          currentSectionNumber = rec.sectionNumber;
        } else if (currentSectionNumber) {
          rec.sectionNumber = currentSectionNumber;
          rec.section = prefix || (typeof options?.sectionLabelFormatter === 'function' ? options.sectionLabelFormatter(currentSectionNumber) : `Section ${currentSectionNumber}`);
        }
        records.push(rec);
      }
      if (localName(child) === 'p') {
        const paragraph = parseParagraph(child, numbering, options);
        if (paragraph.text) {
          const info = sectionInfo(paragraph.text, tableIndex, options);
          if (info.sectionNumber) currentSectionNumber = info.sectionNumber;
          records.push({ id: `${partName}-paragraph-${records.length}`, kind: 'text', part: partName, title: paragraph.text.slice(0, 80), text: paragraph.text, content: paragraph.segments, paragraph, section: prefix || (currentSectionNumber ? (typeof options?.sectionLabelFormatter === 'function' ? options.sectionLabelFormatter(currentSectionNumber) : `Section ${currentSectionNumber}`) : 'Body'), sectionNumber: currentSectionNumber, searchText: paragraph.text });
        }
      }
    }
  }
  return records;
}


export function countUnsupported(xmlText) {
  const unsupported = ['instrText', 'delText', 'sym', 'object', 'pict'];
  const xml = parseXml(xmlText, '文档 XML');
  return unsupported.flatMap((name) => {
    const count = descendants(xml, name).length || descendantsAny(xml, name).length;
    return count ? [{ code: 'source_ooxml_not_normalized', element: `w:${name}`, count, message: '元素原样保存在 DOCX 包中，当前结构化视图未展开该元素。' }] : [];
  });
}


export function allXmlEntries(zip) {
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


export function allTablesInDocument(documentXml) {
  return descendants(documentXml, 'tbl');
}


/**
 * 从引擎中解析结构化页眉页脚数据
 */


export function extractProductModelFromEngine(engine, options = {}) {
  if (!engine) return '';
  const sec1 = engine.records?.find((r) => r.kind === 'table' && r.rows);
  if (!sec1 || !sec1.rows) return '';

  const denyRe = options.placeholderDenyPattern instanceof RegExp
    ? options.placeholderDenyPattern
    : (typeof options.placeholderDenyPattern === 'string' ? new RegExp(options.placeholderDenyPattern) : null);
  const slotMatchers = Array.isArray(options.slotMatchers) ? options.slotMatchers : [];

  for (const r of sec1.rows) {
    for (const c of r.cells) {
      const role = cellRole(c);
      const label = (role.labelText || '').trim();
      const val = (role.valueText || '').trim();
      if (!val) continue;
      if (denyRe && denyRe.test(val)) continue;
      if (/^[-—\s]+$/.test(val) || /^N\/A$/i.test(val)) continue;

      if (slotMatchers.length > 0) {
        for (const matcher of slotMatchers) {
          const lblRe = matcher.labelPattern instanceof RegExp ? matcher.labelPattern : new RegExp(matcher.labelPattern, 'i');
          if (lblRe.test(label)) {
            const valRe = matcher.valuePattern instanceof RegExp
              ? matcher.valuePattern
              : (matcher.valuePattern ? new RegExp(matcher.valuePattern) : /([A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)+)/);
            const m = val.match(valRe);
            if (m) return m[1] || m[0];
            if (matcher.maxLength && val.length <= matcher.maxLength) return val;
          }
        }
      } else {
        const m = val.match(/([A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)+)/);
        if (m) return m[1];
      }
    }
  }
  return '';
}


export function extractModelFromText(text, options = {}) {
  if (!text) return '';
  const clean = text.replace(/\.(?:docx|pdf|doc|txt)$/i, '');
  const noiseRe = options.stripNoisePattern instanceof RegExp
    ? options.stripNoisePattern
    : /\(\d+\)/g;
  const stripped = clean
    .replace(noiseRe, ' ')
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



