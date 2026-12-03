import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { resolveUnifiedRoleParam } from '../src/topology-classification-schema.js';
import { renderUniversalFullWidthRow } from '../src/universal-editor-primitives.js';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.DOMParser = dom.window.DOMParser;
globalThis.XMLSerializer = dom.window.XMLSerializer;

// 1. Heterogeneous Zero-Source-Diff probe: multi-level SUB_LABEL in full_width outline
const fakeProfile = {
  fontFamily: 'Arial',
  asciiFontFamily: 'Arial',
  labelFontSize: '20',
  valueFontSize: '20',
  tabStops: { tierA: 360 },
  outlineAlignmentPolicy: {
    indentStepDxa: 400,
    splitSemicolonEnumThreshold: 2,
    indentTiersDxa: [0, 360, 760, 1160]
  },
  roles: {}
};

const subL1 = resolveUnifiedRoleParam(fakeProfile, 'SUB_LABEL', { gridType: 'full_width', isOutline: true, hasSequencedParent: true, hierarchyLevel: 1 });
const subL2 = resolveUnifiedRoleParam(fakeProfile, 'SUB_LABEL', { gridType: 'full_width', isOutline: true, hasSequencedParent: true, hierarchyLevel: 2 });
const subUnseqL1 = resolveUnifiedRoleParam(fakeProfile, 'SUB_LABEL', { gridType: 'full_width', isOutline: true, hasSequencedParent: false, hierarchyLevel: 1 });

assert.equal(subL1.indentDxa, 760, 'L1 SUB_LABEL should be tierA + 1*step = 760');
assert.equal(subL2.indentDxa, 1160, 'L2 SUB_LABEL should be tierA + 2*step = 1160');
assert.equal(subUnseqL1.indentDxa, 400, 'Unsequenced L1 SUB_LABEL should be 1*step = 400');

// 2. Universal semicolon enum split in renderUniversalFullWidthRow (English synthetic input)
const doc = new DOMParser().parseFromString(
  '<w:tbl xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl>',
  'application/xml'
);
const trNode = doc.getElementsByTagName('w:tr')[0];
const record = { kind: 'table', rows: [{ node: trNode }], engine: { refresh() {} } };

renderUniversalFullWidthRow(record, 0, [
  '1.1 Overview',
  'Hazards: Category 2 H225; Acute Tox 4 H302; Eye Irrit 2 H319',
  'Toxicity: No data; Irritation: No data'
], {
  isEnglish: true,
  topology: { typographyProfile: fakeProfile },
  lineMetas: [
    { textEn: '1.1 Overview', roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, boldLabel: true, boldValue: true },
    { textEn: 'Hazards: Category 2 H225; Acute Tox 4 H302; Eye Irrit 2 H319', roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, boldLabel: true, boldValue: false },
    { textEn: 'Toxicity: No data; Irritation: No data', roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, boldLabel: true, boldValue: false }
  ]
});

const ps = Array.from(trNode.getElementsByTagName('w:p'));
const texts = ps.map((p) => Array.from(p.getElementsByTagName('w:t')).map((t) => t.textContent).join(''));
assert.deepEqual(texts, [
  '1.1Overview',
  'Hazards:',
  'Category 2 H225',
  'Acute Tox 4 H302',
  'Eye Irrit 2 H319',
  'Toxicity: No data',
  'Irritation: No data'
], 'Semicolon enum and multi-KV should split universally without domain words');

console.log('✅ PASS: test_universal_full_width_and_subscript');
