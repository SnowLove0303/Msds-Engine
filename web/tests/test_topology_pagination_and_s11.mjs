import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import {
  splitOutlineLinesIntoTopLevelBlocks,
  estimateRowVisualLines,
  shouldApplyRowCantSplit,
  isEmptyHeadingParagraph
} from '../src/topology-pagination-primitives.js';
import {
  countStructuredKvColonBoundaries,
  verifyFactFingerprints
} from '../src/context-universal-governor.js';
import { enableCrossPageBreaksForAllSections } from '../src/ooxml-io.js';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const dom = new JSDOM('<!doctype html><html><body></body></html>');
const doc = dom.window.document;

// 1. Seamless top-level block decomposition for FULL_WIDTH_OUTLINE
const outlineLines = [
  '2.1 分类标题',
  '子属性：内容 A',
  '2.2 要素标题',
  '图形项：无',
  '2.3 说明标题',
  'H412 条文'
];
const blocks = splitOutlineLinesIntoTopLevelBlocks(outlineLines, []);
assert.equal(blocks.length, 3);
assert.equal(blocks[0].position, 'first');
assert.equal(blocks[1].position, 'middle');
assert.equal(blocks[2].position, 'last');
assert.equal(blocks[0].lines.length, 2);

// 2. isEmptyHeadingParagraph FP/FN probes
assert.equal(isEmptyHeadingParagraph('2.1 分类标题', 'SEQUENCED_LABEL'), true);
assert.equal(isEmptyHeadingParagraph('分组子标题：', 'SUB_LABEL'), true);
assert.equal(isEmptyHeadingParagraph('图形项：无', 'SUB_LABEL'), false);
assert.equal(isEmptyHeadingParagraph('类别：第 3 类 (H412)', 'SUB_LABEL'), false);
assert.equal(isEmptyHeadingParagraph('纯值条目', 'VALUE_LINE'), false);

// 3. L1 visual-line cantSplit policy (zero pCount >= 10 heuristic)
function makeRow(paraTexts, tcWidth = 5500) {
  const tr = doc.createElementNS(W_NS, 'w:tr');
  const tc = doc.createElementNS(W_NS, 'w:tc');
  const tcPr = doc.createElementNS(W_NS, 'w:tcPr');
  const tcW = doc.createElementNS(W_NS, 'w:tcW');
  tcW.setAttributeNS(W_NS, 'w:w', String(tcWidth));
  tcPr.appendChild(tcW);
  tc.appendChild(tcPr);
  for (const txt of paraTexts) {
    const p = doc.createElementNS(W_NS, 'w:p');
    const r = doc.createElementNS(W_NS, 'w:r');
    const t = doc.createElementNS(W_NS, 'w:t');
    t.textContent = txt;
    r.appendChild(t);
    p.appendChild(r);
    tc.appendChild(p);
  }
  tr.appendChild(tc);
  return tr;
}

const shortRow = makeRow(['单行短值']);
assert.equal(estimateRowVisualLines(shortRow), 1);
assert.equal(shouldApplyRowCantSplit(shortRow, { rowIndex: 1, paginationPolicy: { maxCantSplitVisualLines: 4 } }), true);

const tallRow = makeRow(['条目甲', '属性1：值1', '属性2：值2', '属性3：值3', '', '条目乙', '属性1：值4']);
assert.ok(estimateRowVisualLines(tallRow) >= 7);
assert.equal(shouldApplyRowCantSplit(tallRow, { rowIndex: 1, paginationPolicy: { maxCantSplitVisualLines: 4 } }), false);
assert.equal(shouldApplyRowCantSplit(tallRow, { rowIndex: 0, paginationPolicy: { maxCantSplitVisualLines: 4 } }), true);

// 4. enableCrossPageBreaksForAllSections delegates to L1 visual-line policy
const tbl = doc.createElementNS(W_NS, 'w:tbl');
const hdr = makeRow(['章节标题']);
const rowShort = makeRow(['无数据']);
const rowFiveLines = makeRow(['对象A', '项1：v1', '项2：v2', '项3：v3', '备注']);
tbl.appendChild(hdr);
tbl.appendChild(rowShort);
tbl.appendChild(rowFiveLines);
doc.body.appendChild(tbl);
enableCrossPageBreaksForAllSections({ documentXml: doc }, { maxCantSplitVisualLines: 4 });
assert.equal(rowShort.getElementsByTagNameNS(W_NS, 'cantSplit').length, 1);
assert.equal(rowFiveLines.getElementsByTagNameNS(W_NS, 'cantSplit').length, 0);

// 5. VALUE_CELL_MULTI_KV_UNBROKEN FP/FN probes
const checkJammed = (s) => {
  const c = countStructuredKvColonBoundaries(s);
  return c >= 3 || (c >= 2 && /[；;]\s*[^：:；;\r\n]{1,30}[：:]\s*\S/.test(s));
};
assert.equal(checkJammed('属性1：值1；属性2：值2；属性3：值3'), true);
assert.equal(checkJammed('指标 > 3000；属性1：值1；方法：标准 401'), true);
assert.equal(checkJammed('属性1：值1'), false);
assert.equal(checkJammed('途径: 指标/对象: 3,000-6,000 mg/kg'), false);
assert.equal(checkJammed('指标A：>100 mg/L。 指标B：'), false);

// 6. verifyFactFingerprints labelCn + valueCn symmetry on 2_COL_KV items
const fpRes = verifyFactFingerprints(
  '11.1 测试项（1%溶液）： 3,592 mg/kg',
  { sections: { 11: { items: [{ role: 'SEQ_LABEL', labelCn: '11.1 测试项（1%溶液）：', valueCn: '3,592 mg/kg' }] } } }
);
assert.equal(fpRes.ok, true, `labelCn numbers must be conserved symmetrically: ${JSON.stringify(fpRes)}`);

console.log('TEST_TOPOLOGY_PAGINATION_AND_S11_PASS');
