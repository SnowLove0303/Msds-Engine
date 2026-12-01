import fs from 'node:fs';
import { JSDOM } from 'jsdom';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.DOMParser = dom.window.DOMParser;
globalThis.XMLSerializer = dom.window.XMLSerializer;

import { buildBaseChineseEngine } from '../src/legacy/pipeline-engine.js';
import { getBenchmarkSpecsByCategory } from '../src/legacy/msds-db.js';

const p = 'F:/App Location/Guanzhi Tong/Skill/MSDS-Engine/算法训练材料/源文件材料/2-1 单组份水性丙烯酸乳液 PA/PA-3654/PA-3654 MSDS（冠志）_源文件留存.docx';
const buf = fs.readFileSync(p);

console.log('Benchmark for PA-3654:', getBenchmarkSpecsByCategory('PA-3654'));

const baseCnEngine = await buildBaseChineseEngine({
  modelCode: 'PA-3654',
  sourceDocxBuffer: buf
});

const s8 = baseCnEngine.records.find(r => r.sectionNumber === 8);
console.log('Section 8 rows:');
s8.rows.forEach((r, idx) => {
  console.log(`Row ${idx}: [${r.cells.map(c => `"${c.text || ''}"`).join(', ')}]`);
});
