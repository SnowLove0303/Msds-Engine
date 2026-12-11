import domainPack from './packs/msds-chemical-domain-pack.json' with { type: 'json' };
import { normalizeSlotLabel } from './annotation-engine.js';

function getHandoffRules(overrideRules = null) {
  if (overrideRules && typeof overrideRules === 'object') return overrideRules;
  return domainPack?.handoffRules || {};
}

const _labelToSlotCache = new WeakMap();
function getLabelToSlotMap(rules) {
  const groupsObj = rules?.sectionAliasGroups;
  if (!groupsObj || typeof groupsObj !== 'object') return new Map();
  if (_labelToSlotCache.has(groupsObj)) return _labelToSlotCache.get(groupsObj);
  const map = new Map();
  for (const [sectionText, groups] of Object.entries(groupsObj)) {
    for (const [slot, ...aliases] of groups || []) {
      for (const alias of aliases) map.set(`${sectionText}:${normalizeSlotLabel(alias)}`, slot);
    }
  }
  _labelToSlotCache.set(groupsObj, map);
  return map;
}

function compileHandoffRegex(pattern, flags = 'i', label = 'handoffRule') {
  if (!pattern) return null;
  if (pattern instanceof RegExp) return pattern;
  try {
    return new RegExp(String(pattern), flags);
  } catch (err) {
    throw new Error(`[L1_RULE_CONFIG_ERROR] Invalid regex for ${label}: ${err?.message || err}`);
  }
}

export { normalizeSlotLabel };

export function canonicalSlotId(sectionNumber, label, overrideRules = null) {
  const rules = getHandoffRules(overrideRules);
  const stripSecs = Array.isArray(rules?.stripParentheticalSuffixSections) ? rules.stripParentheticalSuffixSections : [];
  const source = stripSecs.includes(Number(sectionNumber)) ? String(label || '').replace(/[（(].*$/, '') : label;
  const key = normalizeSlotLabel(source);
  const map = getLabelToSlotMap(rules);
  return map.get(`${Number(sectionNumber)}:${key}`) || `s${Number(sectionNumber)}:${key}`;
}

function plainParagraphText(paragraph) {
  return (paragraph?.runs || []).map((run) => run.text || '').join('').trim();
}

function paragraphRoleText(paragraph) {
  const bold = (paragraph?.runs || []).filter((run) => run.bold).map((run) => run.text || '').join('').trim();
  const regular = (paragraph?.runs || []).filter((run) => !run.bold).map((run) => run.text || '').join('').trim();
  return { bold, regular, full: plainParagraphText(paragraph) };
}

function splitInlineLabel(text) {
  const match = String(text || '').match(/^\s*([^：:\n\t]{1,100}?)[：:]\s*([\s\S]+?)\s*$/);
  if (!match) return null;
  return { label: match[1].trim(), value: match[2].trim() };
}

function classifyNote(section, text, overrideRules = null) {
  const value = String(text || '').trim();
  if (!value) return null;
  const rules = getHandoffRules(overrideRules);
  const noteRules = Array.isArray(rules?.noteClassificationRules) ? rules.noteClassificationRules : [];
  for (const rule of noteRules) {
    if (Number(rule.section) !== Number(section)) continue;
    const re = compileHandoffRegex(rule.pattern, rule.flags ?? 'i', `noteClassificationRules[${rule.noteKey}]`);
    if (re && re.test(value)) return rule.noteKey;
  }
  return null;
}

function splitParagraphFacts(section, row, cell, cellIndex, recordId, rules = null) {
  const facts = [];
  let pendingLabel = '';
  for (let paragraphIndex = 0; paragraphIndex < (cell.paragraphs || []).length; paragraphIndex += 1) {
    const { bold, regular, full } = paragraphRoleText(cell.paragraphs[paragraphIndex]);
    if (regular && !/[0-9A-Za-z\u4e00-\u9fff<>≤≥≦≧]/.test(regular)) continue;
    const label = normalizeSlotLabel(bold) ? bold : '';
    if (label && regular) {
      const cleanLabel = label.replace(/^\s*(?:v\s*)?\d+(?:[.．、]\d+)*(?:[.．、])?\s*/i, '').trim();
      if (cleanLabel) facts.push({ section, rowIndex: row.index, cellIndex, paragraphIndex, label: cleanLabel, value: regular, sourceText: full, recordId, kind: 'field', extraction: 'bold_and_regular_runs' });
      pendingLabel = '';
      continue;
    }
    if (label) {
      const cleanLabel = label.replace(/^\s*(?:v\s*)?\d+(?:[.．、]\d+)*(?:[.．、])?\s*/i, '').trim();
      if (cleanLabel) pendingLabel = cleanLabel;
      continue;
    }
    if (!full) continue;
    if (pendingLabel && regular) {
      facts.push({ section, rowIndex: row.index, cellIndex, paragraphIndex, label: pendingLabel, value: regular, sourceText: full, recordId, kind: 'field', extraction: 'adjacent_paragraphs' });
      pendingLabel = '';
      continue;
    }
    const inline = splitInlineLabel(full);
    if (inline) {
      facts.push({ section, rowIndex: row.index, cellIndex, paragraphIndex, label: inline.label, value: inline.value, sourceText: full, recordId, kind: 'field', extraction: 'inline_label' });
    } else if (regular) {
      facts.push({ section, rowIndex: row.index, cellIndex, paragraphIndex, label: '', value: regular, sourceText: full, recordId, kind: 'note', noteKey: classifyNote(section, regular, rules), extraction: 'unlabelled_paragraph' });
    }
  }
  return facts;
}

function dedupeFacts(facts, rules = null) {
  const seen = new Set();
  return facts.filter((fact) => {
    const semanticLabel = fact.kind === 'note' ? (fact.noteKey || 'note') : canonicalSlotId(fact.section, fact.label, rules);
    const valueSignature = fact.kind === 'component'
      ? `${fact.value?.name || ''}|${fact.value?.cas || ''}|${fact.value?.concentration || ''}|${fact.itemIndex}`
      : String(fact.value || '');
    const key = [fact.section, fact.rowIndex, semanticLabel, valueSignature].join('|');
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function findComponentHeaderIndex(record, rules = {}) {
  const reqPatterns = Array.isArray(rules.componentHeaderRequiredPatterns) ? rules.componentHeaderRequiredPatterns : [];
  if (reqPatterns.length === 0 || !Array.isArray(record?.rows)) return -1;
  const res = reqPatterns.map((p, idx) => compileHandoffRegex(p, 'i', `componentHeaderRequiredPatterns[${idx}]`));
  return record.rows.findIndex((row) => res.every((re) => re && row.cells.some((cell) => re.test(cell.text))));
}

function extractComponentFacts(record, headerIndex, rules = {}) {
  if (headerIndex < 0) return { facts: [], issues: [] };
  const header = record.rows[headerIndex];
  const colRules = Array.isArray(rules.columnKeyRules) ? rules.columnKeyRules : [];
  const columnKeys = header.cells.map((cell) => {
    const key = normalizeSlotLabel(cell.text);
    for (const cr of colRules) {
      const crRe = compileHandoffRegex(cr?.pattern, 'i', `columnKeyRules[${cr?.key}]`);
      if (crRe && crRe.test(key)) return cr.key;
    }
    return null;
  });
  const indexes = Object.fromEntries(['name', 'cas', 'concentration'].map((key) => [key, columnKeys.indexOf(key)]));
  const compFallbackRe = compileHandoffRegex(rules.componentFallbackNamePattern, 'i', 'componentFallbackNamePattern');
  const facts = [];
  const issues = [];
  for (const row of record.rows.slice(headerIndex + 1)) {
    const nonEmpty = row.cells.some((cell) => cell.text?.trim());
    if (!nonEmpty || (compFallbackRe && row.index === headerIndex + 1 && row.cells.every((cell) => compFallbackRe.test(normalizeSlotLabel(cell.text))))) continue;
    const lines = row.cells.map((cell) => String(cell.text || '').split(/\r?\n/).map((item) => item.trim()).filter(Boolean));
    const lengths = ['name', 'cas', 'concentration'].map((key) => lines[indexes[key]]?.length || 0);
    const count = Math.max(...lengths);
    if (new Set(lengths.filter(Boolean)).size > 1) {
      issues.push({ section: record.sectionNumber, rowIndex: row.index, issue: 'component_cell_line_count_mismatch', sourceText: row.cells.map((cell) => cell.text).join(' | ') });
      continue;
    }
    for (let itemIndex = 0; itemIndex < count; itemIndex += 1) {
      facts.push({
        section: record.sectionNumber,
        rowIndex: row.index,
        itemIndex,
        label: 'composition_component',
        slotId: 'composition_component',
        value: {
          name: lines[indexes.name]?.[itemIndex] || '',
          cas: lines[indexes.cas]?.[itemIndex] || '',
          concentration: lines[indexes.concentration]?.[itemIndex] || '',
        },
        sourceText: row.cells.map((cell) => cell.text).join(' | '),
        recordId: record.id,
        kind: 'component',
        extraction: 'registered_three_column_component_grid',
      });
    }
  }
  return { facts, issues };
}

function sourceFactsForRecord(record, rules = {}) {
  const facts = [];
  const issues = [];
  const headerIndex = findComponentHeaderIndex(record, rules);
  if (headerIndex >= 0) {
    const components = extractComponentFacts(record, headerIndex, rules);
    facts.push(...components.facts);
    issues.push(...components.issues);
  }
  const headerRowIndex = headerIndex >= 0 ? record.rows[headerIndex]?.index : null;
  const excludeRules = Array.isArray(rules.excludeFieldFacts) ? rules.excludeFieldFacts : [];
  for (const row of record.rows.slice(1)) {
    if (headerRowIndex !== null && row.index >= headerRowIndex) continue;
    let rowFacts = [];
    for (let cellIndex = 0; cellIndex < row.cells.length; cellIndex += 1) {
      rowFacts.push(...splitParagraphFacts(record.sectionNumber, row, row.cells[cellIndex], cellIndex, record.id, rules));
    }
    const priorFieldFacts = record.fieldCandidates?.filter((candidate) => candidate.source?.label_cell?.row === row.index)
      .map((candidate) => ({
        section: record.sectionNumber,
        rowIndex: row.index,
        cellIndex: candidate.source.label_cell.column,
        label: candidate.label,
        value: candidate.value,
        sourceText: `${candidate.label}：${candidate.value}`,
        recordId: record.id,
        kind: 'field',
        extraction: candidate.method,
      })) || [];
    rowFacts = dedupeFacts([...rowFacts, ...priorFieldFacts], rules);
    const fieldFacts = rowFacts.filter((fact) => fact.kind === 'field' && fact.value);
    if (fieldFacts.length) {
      const filtered = fieldFacts.filter((fact) => !excludeRules.some((ex) => {
        if (ex.slotId && canonicalSlotId(record.sectionNumber, fact.label, rules) !== ex.slotId) return false;
        const exRe = compileHandoffRegex(ex.valuePrefixPattern, 'i', `excludeFieldFacts[${ex.slotId}]`);
        return exRe ? exRe.test(String(fact.value || '').trim()) : true;
      }));
      facts.push(...filtered);
      continue;
    }
    const nonEmptyCells = row.cells.filter((cell) => cell.text?.trim());
    const structuralOnly = nonEmptyCells.length > 0 && nonEmptyCells.every((cell) => {
      const labels = extractCellLabel(cell);
      return labels.length > 0 && !(cell.valueText || '').trim();
    });
    if (structuralOnly) continue;
    const rowText = row.cells.map((cell) => cell.text || '').filter(Boolean).join('\n').trim();
    if (!rowText) continue;
    const firstCellEmpty = !row.cells[0]?.text?.trim();
    const noteText = rowFacts.filter((fact) => fact.kind === 'note').map((fact) => fact.value).filter(Boolean).join('\n') || rowText;
    if (firstCellEmpty && facts.length) {
      const previous = [...facts].reverse().find((fact) => fact.section === record.sectionNumber && fact.rowIndex === row.index - 1 && fact.kind === 'field');
      if (previous) {
        previous.value = `${previous.value}\n${noteText}`;
        previous.mergedContinuationRows = [...(previous.mergedContinuationRows || []), row.index];
        continue;
      }
    }
    facts.push({ section: record.sectionNumber, rowIndex: row.index, cellIndex: 0, label: '', value: noteText, sourceText: rowText, recordId: record.id, kind: 'note', noteKey: classifyNote(record.sectionNumber, noteText, rules), extraction: 'unlabelled_row' });
  }
  return { facts: dedupeFacts(facts, rules), issues };
}

export function extractSourceFacts(engine, options = {}) {
  const rules = getHandoffRules(options.handoffRules);
  const tableRecords = (engine?.records || []).filter((r) => r.kind === 'table' && Number(r.sectionNumber) > 0);
  const maxSectionNumber = Number(options.maxSections || options.templateTopology?.sectionsCount || 0)
    || Math.max(0, ...tableRecords.map((r) => Number(r.sectionNumber) || 0));
  const facts = [];
  const issues = [];
  for (const record of tableRecords) {
    if (record.sectionNumber < 1 || (maxSectionNumber > 0 && record.sectionNumber > maxSectionNumber)) continue;
    const extracted = sourceFactsForRecord(record, rules);
    facts.push(...extracted.facts);
    issues.push(...extracted.issues);
  }
  facts.forEach((fact, index) => {
    fact.factId = `FACT-${String(index + 1).padStart(4, '0')}`;
    fact.sourceLocator = `${fact.recordId}.row[${fact.rowIndex}]${fact.cellIndex == null ? '' : `.cell[${fact.cellIndex}]`}`;
  });
  return { facts, issues, coverage: engine?.coverage || {}, warnings: engine?.warnings || [] };
}

function extractCellLabel(cell, rowCellCount = 2) {
  if (cell?.labelText?.trim()) return cell.labelText.split('\n').map((item) => item.trim()).filter(Boolean);
  const inline = splitInlineLabel(cell?.text || '');
  if (inline) return [inline.label];
  const text = String(cell?.text || '').trim();
  if (rowCellCount === 1 || cell?.kind === 'note') return [];
  if (/^[^\n：:]{1,100}[：:]$/.test(text)) return [text];
  return [];
}

function targetNoteKey(section, rowText, rules = null) {
  return classifyNote(section, rowText, rules);
}

export function collectTemplateSlots(engine, options = {}) {
  const rules = getHandoffRules(options.handoffRules);
  const fixedNoteKeys = Array.isArray(rules?.fixedNoteKeys) ? rules.fixedNoteKeys : [];
  const slots = [];
  for (const record of engine?.records || []) {
    if (record.kind !== 'table' || !record.sectionNumber) continue;
    const componentHeaderIndex = findComponentHeaderIndex(record, rules);
    for (const row of record.rows.slice(1)) {
      const rowText = row.cells.map((cell) => cell.text || '').filter(Boolean).join('\n');
      const detectedNoteKey = targetNoteKey(record.sectionNumber, rowText, rules);
      const fixedNoteSlot = fixedNoteKeys.includes(detectedNoteKey);
      const labels = fixedNoteSlot ? [] : row.cells.flatMap((cell) => extractCellLabel(cell, row.cells.length));
      const noteKey = labels.length ? null : detectedNoteKey;
      const labelKeys = [...new Set(labels.map((label) => canonicalSlotId(record.sectionNumber, label, rules)))];
      const valueIndexes = row.cells.map((cell, index) => (cell.valueNodes?.length || cell.editable || cell.kind === 'note') ? index : -1).filter((index) => index >= 0);
      const valueCellIndex = valueIndexes.length ? valueIndexes[valueIndexes.length - 1] : (row.cells.length > 1 ? row.cells.length - 1 : 0);
      slots.push({
        slotId: `${record.id}:row[${row.index}]:cell[${valueCellIndex}]`,
        section: record.sectionNumber,
        recordId: record.id,
        rowIndex: row.index,
        valueCellIndex,
        labels,
        labelKeys,
        noteKey,
        rowText,
        cell: row.cells[valueCellIndex] || null,
        row,
        componentRow: row.cells.length >= 3 && componentHeaderIndex >= 0 && row.index > componentHeaderIndex
          && row.cells.some((cell) => cell.valueNodes?.length || cell.editable),
      });
    }
  }
  return slots;
}

function sourceSlotId(fact, rules = null) {
  if (fact.kind === 'component') return 'composition_component';
  const r = getHandoffRules(rules);
  const idSec = Number(r?.identitySection || 0);
  const idSlot = r?.identitySlotId || null;
  if (idSec > 0 && idSlot && fact.section === idSec && canonicalSlotId(idSec, fact.label, r) === idSlot) return idSlot;
  if (fact.kind === 'note') return fact.noteKey || null;
  return canonicalSlotId(fact.section, fact.label, r);
}

function isSourceCompanyField(section, slotId, rules = null) {
  const r = getHandoffRules(rules);
  const idSec = Number(r?.identitySection || 0);
  const companySlots = Array.isArray(r?.companyOverlaySlots) ? r.companyOverlaySlots : [];
  return idSec > 0 && section === idSec && companySlots.includes(slotId);
}

function isPureMissingValue(value, rules = null) {
  const r = getHandoffRules(rules);
  const re = compileHandoffRegex(r?.missingValuePattern, 'i', 'missingValuePattern');
  return Boolean(re && re.test(String(value || '').trim()));
}

function mayMergeIntoNoteSlot(noteKey, rules = null) {
  const r = getHandoffRules(rules);
  const mergeKeys = Array.isArray(r?.mergeableNoteKeys) ? r.mergeableNoteKeys : [];
  return mergeKeys.includes(noteKey);
}

export function buildMappingPlan(sourceEngine, targetEngine, options = {}) {
  const rules = getHandoffRules(options?.handoffRules);
  const extracted = extractSourceFacts(sourceEngine, options);
  const slots = collectTemplateSlots(targetEngine, options);
  const mappings = [];
  const claimed = new Map();

  for (const fact of extracted.facts) {
    const targetKey = sourceSlotId(fact, rules);
    if (!targetKey) {
      mappings.push({ factId: fact.factId, status: 'unresolved', disposition: null, reason: 'No registered semantic slot for this source note.', fact, targets: [] });
      continue;
    }
    if (rules?.identitySlotId && targetKey === rules.identitySlotId) {
      mappings.push({ factId: fact.factId, status: 'proposed', disposition: 'product_identity', targetSlotId: 'metadata.productModel', fact, targets: [] });
      continue;
    }
    if (isSourceCompanyField(fact.section, targetKey, rules)) {
      mappings.push({ factId: fact.factId, status: 'proposed', disposition: 'company_overlay', targetSlotId: `company.${targetKey}`, fact, targets: [] });
      continue;
    }
    if (fact.kind === 'component') {
      const componentTargets = slots.filter((slot) => slot.section === fact.section && slot.componentRow);
      const target = componentTargets[fact.value?.itemIndex ?? fact.itemIndex ?? 0];
      if (!target) {
        mappings.push({ factId: fact.factId, status: 'unresolved', disposition: null, reason: 'Component row capacity is insufficient; a source-backed styled row must be added.', fact, targets: [] });
      } else {
        mappings.push({ factId: fact.factId, status: 'proposed', disposition: 'mapped', targetSlotId: target.slotId, target, fact, targets: [target] });
      }
      continue;
    }
    let candidates = slots.filter((slot) => slot.section === fact.section && slot.labelKeys.includes(targetKey));
    if (fact.kind === 'note') {
      const noteRule = (Array.isArray(rules?.noteClassificationRules) ? rules.noteClassificationRules : [])
        .find((r) => r.noteKey === fact.noteKey && Number(r.section) === Number(fact.section));
      if (noteRule?.targetSlot?.slotId) {
        const targetSec = Number(noteRule.targetSlot.section ?? fact.section);
        candidates = slots.filter((slot) => slot.section === targetSec && slot.labelKeys.includes(noteRule.targetSlot.slotId));
      } else {
        candidates = slots.filter((slot) => slot.section === fact.section && slot.noteKey === fact.noteKey);
        if (noteRule?.matchRowSignature) {
          const signature = normalizeSlotLabel(fact.value);
          candidates = candidates.filter((slot) => normalizeSlotLabel(slot.rowText) === signature);
        }
      }
    }
    if (candidates.length === 1) {
      const target = candidates[0];
      const prior = claimed.get(target.slotId);
      const mergeNotes = Boolean(prior && fact.kind === 'note' && mayMergeIntoNoteSlot(fact.noteKey, rules));
      const priorMapping = prior ? mappings.find((item) => item.factId === prior) : null;
      const duplicateNote = Boolean(priorMapping && fact.kind === 'note'
        && String(fact.value || '').trim() === String(priorMapping.fact?.value || '').trim());
      const status = prior && !mergeNotes && !duplicateNote ? 'conflict' : 'proposed';
      if (!prior) claimed.set(target.slotId, fact.factId);
      mappings.push({
        factId: fact.factId,
        status,
        disposition: duplicateNote ? 'duplicate' : mergeNotes ? 'merged' : isPureMissingValue(fact.value, rules) ? 'explicit_missing' : 'mapped',
        targetSlotId: target.slotId,
        target,
        fact,
        targets: candidates,
        mergeWith: mergeNotes ? prior : null,
        reason: prior && !mergeNotes && !duplicateNote ? `Target already claimed by ${prior}.` : null,
      });
    } else {
      mappings.push({
        factId: fact.factId,
        status: candidates.length > 1 ? 'ambiguous' : 'unresolved',
        disposition: null,
        reason: candidates.length ? 'More than one template slot has this semantic label.' : 'No unique template slot has this semantic label.',
        fact,
        targets: candidates,
      });
    }
  }
  return {
    version: '1.0',
    sourceName: sourceEngine?.sourceName || '',
    targetTemplate: targetEngine?.sourceName || '',
    sourceCoverage: extracted.coverage,
    sourceWarnings: extracted.warnings,
    facts: extracted.facts,
    mappingIssues: extracted.issues,
    mappings,
    targetSlots: slots,
    status: 'needs-review',
  };
}

export function reviewMappingPlan(plan, decisions = {}) {
  const reviewed = {
    ...plan,
    mappings: (plan?.mappings || []).map((mapping) => {
      const decision = decisions[mapping.factId];
      if (!decision) return mapping;
      if (!['mapped', 'merged', 'omitted', 'source_only', 'not_applicable', 'duplicate'].includes(decision.disposition)) return mapping;
      return { ...mapping, ...decision, status: 'reviewed' };
    }),
  };
  const blocking = reviewed.mappings.filter((mapping) => ['unresolved', 'ambiguous', 'conflict'].includes(mapping.status)
    || (mapping.status !== 'reviewed' && mapping.disposition !== 'company_overlay' && mapping.disposition !== 'product_identity'));
  reviewed.status = blocking.length ? 'needs-review' : 'reviewed';
  return reviewed;
}
