import assert from 'node:assert/strict';
import { sanitizeDegreeAndPunctuation, buildStructuredContext2, loadDomainPack } from '../src/context-governor.js';
import { inferCellSemanticRole } from '../src/template-topology-recognizer.js';
import { auditStructureAndLayoutHealth } from '../src/universal-mechanical-audit.js';

const { unitFormattingRules } = loadDomainPack();
const bareCelsiusRule = {
  unitNormalizations: [
    { pattern: '(?<![A-Za-z0-9_/])(?<![A-Za-z0-9]-)(\\d+(?:\\.\\d+)?)\\s*C\\b', flags: 'g', replacement: '$1 °C' }
  ]
};

// 1. [ISSUE-04] Model codes ending in digits+C must not be converted to °C, while temps normalize cleanly
assert.equal(sanitizeDegreeAndPunctuation('水性聚氨酯分散体PU-202C', { unitFormattingRules: bareCelsiusRule }), '水性聚氨酯分散体PU-202C');
assert.equal(sanitizeDegreeAndPunctuation('Model A100C / PU202C', { unitFormattingRules: bareCelsiusRule }), 'Model A100C / PU202C');
assert.equal(sanitizeDegreeAndPunctuation('闪点100C，最低-20C', { unitFormattingRules: bareCelsiusRule }), '闪点100 °C，最低-20 °C');
assert.equal(sanitizeDegreeAndPunctuation('Flash point 100°C, min -20℃', { unitFormattingRules, channel: 'en' }), 'Flash point 100 °C, min -20 °C');
console.log('[PASS] [ISSUE-04] Model-code-safe Celsius normalization');

// 2. [ISSUE-03a] Bold/shaded 3-col data rows with CAS/concentration must be DATA_ROW, not TABLE_HEADER
const makeRow = (texts) => {
  const cells = texts.map((t) => ({ localName: 'tc', textContent: t }));
  const row = { localName: 'tr', childNodes: cells };
  cells.forEach((c) => { c.parentNode = row; });
  return cells;
};
const dmacCells = makeRow(['N,N-Dimethylacetamide (DMAC)', '127-19-5', '15.0~16.0']);
assert.equal(inferCellSemanticRole(dmacCells[0], 6, 0, 8, 3, 3, { bold: true, shadingFill: 'F2F2F2' }, false, false), 'DATA_ROW');
const hdrCells = makeRow(['Chemical Name', 'CAS No.', 'Concentration %']);
assert.equal(inferCellSemanticRole(hdrCells[0], 1, 0, 8, 3, 3, { bold: true, tblHeader: true }, false, false), 'TABLE_HEADER');
console.log('[PASS] [ISSUE-03a] Bold/shaded CAS component row stays DATA_ROW');

// 3. [ISSUE-03c] Stage 06 catches dropped multi-col data rows (MULTI_COL_DATA_ROW_LOSS)
const fakeOutputTopology = {
  sections: [
    {
      sectionNumber: 3,
      rows: [
        { rowIndex: 0, cantSplit: true, cells: [{ text: '3 成分/组成信息', role: 'SECTION_HEADER' }] },
        { rowIndex: 1, cells: [{ text: '化学品名称', role: 'TABLE_HEADER' }, { text: 'CAS No.', role: 'TABLE_HEADER' }, { text: '含量', role: 'TABLE_HEADER' }] },
        { rowIndex: 2, cells: [{ text: '聚氨酯分散体', role: 'DATA_ROW' }, { text: '9009-54-5', role: 'DATA_ROW' }, { text: '40~50', role: 'DATA_ROW' }] },
        { rowIndex: 3, cells: [{ text: '去离子水', role: 'DATA_ROW' }, { text: '7732-18-5', role: 'DATA_ROW' }, { text: '35~45', role: 'DATA_ROW' }] }
      ]
    }
  ]
};
const fakeCtx2Structured = {
  sections: {
    '3': {
      items: [
        { role: 'COMPONENT_ROW', cellsCn: ['聚氨酯分散体', '9009-54-5', '40~50'] },
        { role: 'COMPONENT_ROW', cellsCn: ['去离子水', '7732-18-5', '35~45'] },
        { role: 'COMPONENT_ROW', cellsCn: ['N,N-二甲基乙酰胺(DMAC)', '127-19-5', '15.0~16.0'] }
      ]
    }
  }
};
const auditRes = auditStructureAndLayoutHealth(fakeOutputTopology, { sections: [] }, fakeCtx2Structured, {});
assert.equal(auditRes.ok, false);
assert.ok(auditRes.findings.some((f) => f.ruleId === 'MULTI_COL_DATA_ROW_LOSS'), 'Expected MULTI_COL_DATA_ROW_LOSS finding');
console.log('[PASS] [ISSUE-03c] Stage 06 catches MULTI_COL_DATA_ROW_LOSS');

// 4. [ISSUE-03d] buildStructuredContext2 must NOT misclassify DMAC (containing 'MAC' substring) + CAS as TABLE_HEADER
const fakeContext1WithDmac = {
  modelCode: 'PU-202C',
  productName: '水性聚氨酯分散体PU-202C',
  sections: {
    '3': {
      sectionNumber: 3,
      rows: [
        { rowIndex: 0, cells: [{ text: '3. 成分/组成资料' }] },
        { rowIndex: 3, cells: [{ text: '化学品名称' }, { text: 'CAS编号' }, { text: '含量%（w/w）' }] },
        { rowIndex: 6, cells: [{ text: 'N,N－二甲基乙酰胺(DMAC)' }, { text: '127-19-5' }, { text: '15.0~16.0' }] }
      ]
    }
  }
};
const ctx2Dmac = buildStructuredContext2(fakeContext1WithDmac, {});
const dmacItem = (ctx2Dmac.sections?.['3']?.items || []).find((it) => (it.cellsCn || []).some((c) => c.includes('127-19-5')));
assert.ok(dmacItem, 'DMAC row should exist in Section 3 items');
assert.notEqual(dmacItem.role, 'TABLE_HEADER', 'DMAC row must not be classified as TABLE_HEADER');
assert.ok(['COMPONENT_ROW', 'MULTI_COL_DATA'].includes(dmacItem.role), `Expected data role, got ${dmacItem.role}`);
console.log('[PASS] [ISSUE-03d] buildStructuredContext2 keeps DMAC+CAS row as data row');
