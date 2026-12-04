import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifyThreeTaskVerdictConsistency } from '../src/audit/four-layer-content-audit.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-task3-'));
try {
  // 1. Contradiction: Task 1 FAIL + Task 3 APPROVED_FOR_DELIVERY -> ok: false
  fs.writeFileSync(path.join(tmpDir, 'M1_content_audit_report.md'), '## 结论\n- **结论**：`FAIL`\n');
  fs.writeFileSync(path.join(tmpDir, 'M1_topology_audit_report.md'), '## 结论\n- **结论**：`PASS`\n');
  fs.writeFileSync(path.join(tmpDir, 'M1_final_audit_report.md'), '## 终审\n- **最终状态**：`APPROVED_FOR_DELIVERY`\n');
  const c1 = verifyThreeTaskVerdictConsistency({ dir: tmpDir, model: 'M1' });
  assert.equal(c1.ok, false);
  assert.equal(c1.task1Fail, true);
  assert.equal(c1.finalVerdict, 'APPROVED_FOR_DELIVERY');

  // 2. Consistent BLOCKED -> ok: true, finalVerdict: BLOCKED
  fs.writeFileSync(path.join(tmpDir, 'M1_final_audit_report.md'), '## 终审\n- **最终状态**：`BLOCKED`\n');
  const c2 = verifyThreeTaskVerdictConsistency({ dir: tmpDir, model: 'M1' });
  assert.equal(c2.ok, true);
  assert.equal(c2.finalVerdict, 'BLOCKED');

  // 3. Consistent PASS + APPROVED_FOR_DELIVERY -> ok: true
  fs.writeFileSync(path.join(tmpDir, 'M1_content_audit_report.md'), '## 结论\n- **结论**：`PASS`\n');
  fs.writeFileSync(path.join(tmpDir, 'M1_final_audit_report.md'), '## 终审\n- **最终状态**：`APPROVED_FOR_DELIVERY`\n');
  const c3 = verifyThreeTaskVerdictConsistency({ dir: tmpDir, model: 'M1' });
  assert.equal(c3.ok, true);
  assert.equal(c3.finalVerdict, 'APPROVED_FOR_DELIVERY');

  console.log('[PASS] Task 3 verdict consistency checks passed (contradiction, BLOCKED, APPROVED)');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
