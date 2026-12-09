import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  extractContentEntities,
  buildFourLayerAuditMatrix,
  verifyAuditReportCoverage
} from '../src/audit/four-layer-content-audit.js';

// 1. Generic entity extraction
const ents = extractContentEntities('水性聚氨酯分散体PU-202C CAS 127-19-5, 9009-54-5 H360D P201+P202');
assert.deepEqual(ents.casNumbers, ['127-19-5', '9009-54-5']);
assert.deepEqual(ents.hCodes, ['H360D']);
assert.deepEqual(ents.pCodes, ['P201+P202']);
assert.ok(ents.cjkCharCount > 0);
console.log('[PASS] extractContentEntities extracts CAS, H/P codes, and CJK count');

// 2. Four-layer matrix on real PU-202C source DOCX + temp deliverable copy
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-4layer-'));
try {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
  const srcDocx = path.join(repoRoot, '算法训练材料/源文件材料/01-1 单组份水性聚氨酯树脂 PU/PU-202C/PU-202C msds_CN 冠志.docx');
  const zhOut = path.join(tmpDir, 'PU-202C_ZH_冠志.docx');
  fs.copyFileSync(srcDocx, zhOut);

  const matrix = await buildFourLayerAuditMatrix({
    sourcePath: srcDocx,
    targetDir: tmpDir,
    docId: 'PU-202C',
    modelCode: 'PU-202C'
  });

  assert.equal(matrix.layer1.available, true);
  assert.ok(matrix.layer1.entities.casNumbers.includes('127-19-5'), 'Layer 1 must detect 127-19-5');
  assert.equal(matrix.deliverables.length, 1);
  assert.deepEqual(matrix.deliverables[0].casMissing, []);
  assert.equal(matrix.deliverables[0].modelHit, true);
  assert.ok(matrix.invariantsCount > 0, 'Must dynamically load L1 Oracle invariants');
  assert.ok(matrix.matrixMarkdown.includes('四层对照全景基线'));
  console.log('[PASS] buildFourLayerAuditMatrix verifies 4-layer baseline & 0 CAS missing');

  // 3. Report coverage gate
  fs.writeFileSync(path.join(tmpDir, 'PU-202C_content_audit_report.md'), 'Covered: PU-202C_ZH_冠志.docx');
  fs.writeFileSync(path.join(tmpDir, 'PU-202C_topology_audit_report.md'), 'Covered: PU-202C_ZH_冠志.docx');
  fs.writeFileSync(path.join(tmpDir, 'PU-202C_final_audit_report.md'), 'Missing filename here');
  const failCov = verifyAuditReportCoverage({ dir: tmpDir, model: 'PU-202C' });
  assert.equal(failCov.ok, false);
  assert.deepEqual(failCov.missingInContentReport, []);
  assert.deepEqual(failCov.missingInFinalReport, ['PU-202C_ZH_冠志.docx']);

  fs.writeFileSync(path.join(tmpDir, 'PU-202C_final_audit_report.md'), 'Covered: PU-202C_ZH_冠志.docx');
  const passCov = verifyAuditReportCoverage({ dir: tmpDir, model: 'PU-202C' });
  assert.equal(passCov.ok, true);
  console.log('[PASS] verifyAuditReportCoverage enforces full deliverable coverage');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
