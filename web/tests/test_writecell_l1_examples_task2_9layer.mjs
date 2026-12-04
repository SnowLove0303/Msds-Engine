import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  listUserClassificationExamples,
  upsertUserClassificationExample,
  resolveUserGovernanceContext
} from '../src/user-config-db.js';
import { adjudicateTopologyParam, buildNineLayerTopologyAudit } from '../src/audit/nine-layer-topology-audit.js';
import { verifyAuditReportCoverage } from '../src/audit/four-layer-content-audit.js';

// 1. [REQ-02] L1 user_classification_examples in SQLite DB
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-req02-'));
try {
  const testDbPath = path.join(tmpDir, 'test_user_config.db');
  const seeded = listUserClassificationExamples({ enabledOnly: true }, testDbPath);
  assert.ok(seeded.length >= 4, 'Expected at least 4 seeded generic L1 examples');
  assert.ok(seeded.some((e) => e.category === 'merge_broken_line'));
  assert.ok(seeded.some((e) => e.category === 'split_sticky_kv'));

  const added = upsertUserClassificationExample({
    id: 'ex_custom_test',
    category: 'unswallow_label',
    sectionHint: '2',
    title: 'Custom Test Example',
    badInput: [{ roleParamsKey: 'SUB_LABEL', textCn: 'A: B:' }],
    goodOutput: [{ roleParamsKey: 'SUB_LABEL', textCn: 'A:' }, { roleParamsKey: 'SUB_LABEL', textCn: 'B:' }],
    ruleExplanation: 'Test rule'
  }, testDbPath);
  assert.equal(added.id, 'ex_custom_test');

  const govCtx = resolveUserGovernanceContext({}, testDbPath);
  assert.ok(Array.isArray(govCtx.classificationExamples) && govCtx.classificationExamples.length >= 5);
  console.log('[PASS] [REQ-02] L1 user_classification_examples seeded, upserted & exposed');
} finally {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore open sqlite handle on win32 */ }
}

// 2. [REQ-03a] 4-tier adjudicateTopologyParam rules
assert.equal(adjudicateTopologyParam({ actual: 830, expected: 830, provenance: 'overridden_by_policy' }).status, 'PASS');
assert.equal(adjudicateTopologyParam({ actual: 840, expected: 830, tolerance: 20 }).status, 'PASS');
assert.equal(adjudicateTopologyParam({ actual: 260, expected: 300, tolerance: 20, isHardInvariant: false }).status, 'PASS_WITH_NOTE');
assert.equal(adjudicateTopologyParam({ actual: 8000, expected: 9000, tolerance: 40, isHardInvariant: true }).status, 'FAIL');
console.log('[PASS] [REQ-03a] 4-tier topology compliance adjudication verified');

// 3. [REQ-03b] 9-layer audit on real output/PU-202C deliverables (4 DOCX + 4 PDF)
const pu202cDir = path.resolve('体系交接文档/MSDS_Studio_Agent_Test_Kit/output/PU-202C');
if (fs.existsSync(pu202cDir)) {
  const nineRes = await buildNineLayerTopologyAudit({
    targetDir: pu202cDir,
    modelCode: 'PU-202C'
  });
  assert.equal(nineRes.docxAudits.length, 4, 'Expected 4 DOCX deliverables in PU-202C');
  assert.equal(nineRes.pdfAudits.length, 4, 'Expected 4 PDF deliverables in PU-202C');
  assert.ok(nineRes.matrixMarkdown.includes('9 层动态拓扑与 L1 策略对照矩阵'));
  assert.ok(nineRes.matrixMarkdown.includes('PARENT_LABEL'));
  assert.ok(nineRes.matrixMarkdown.includes('SUB_LABEL'));
  console.log('[PASS] [REQ-03b] buildNineLayerTopologyAudit covered 4 DOCX + 4 PDF for PU-202C');

  // Verify coverage check function checks Task 1, Task 2 & Task 3
  const cov = verifyAuditReportCoverage({ dir: pu202cDir, model: 'PU-202C' });
  assert.ok(Array.isArray(cov.missingInTopologyReport), 'Expected missingInTopologyReport field');
  console.log('[PASS] [REQ-03c] verifyAuditReportCoverage includes Task 2 topology report check');
}
