import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { planAuditTargets, verifyAuditContract } from '../src/audit-planner.js';

async function runTest() {
  console.log('=== Testing Audit Planner (L1-Driven + Fail-Closed PDF Probe) ===');

  const model = 'SAMPLE-L1-218';
  const expectedFiles = [`SPEC_${model}_CN.docx`, `SPEC_${model}_EN.docx`, `SPEC_${model}_CN.pdf`, `SPEC_${model}_EN.pdf`];
  const mockFacts = {
    modelCode: model,
    isHazardous: true
  };

  // 1. 生成前置审计目标契约（通过 L1 策略与 EffectiveTopology 注入）
  const contract = planAuditTargets(model, mockFacts, {
    expectedFiles,
    effectiveTopology: {
      pageFormat: { pageSize: { heightDxa: 16838 }, margins: { topDxa: 1440, bottomDxa: 1440 } }
    },
    l1Policy: {
      auditExpectations: {
        sections: {
          '2': { isFullWidth: true },
          '9': { expectedRowsCount: 12 },
          '11': { expectedRowsCount: 6 }
        }
      }
    }
  });
  assert.equal(contract.modelCode, model);
  assert.equal(contract.targets.global.expectedFiles.length, 4);
  assert.equal(contract.targets.sections['2'].isFullWidth, true);
  assert.equal(contract.targets.sections['9'].expectedRowsCount, 12);
  assert.ok(contract.targets.global.pageFillPolicy.topMarginRatio > 0.05 && contract.targets.global.pageFillPolicy.topMarginRatio < 0.12);
  assert.ok(contract.targets.global.pageFillPolicy.bottomLimitRatio > 0.90);

  // 2. 校验临时交付目录（注入 IoC pdfBlankPageInspector）
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-audit-planner-'));
  try {
    for (const f of expectedFiles) fs.writeFileSync(path.join(tmpDir, f), 'stub');

    const observedBands = [];
    const verifyRes = await verifyAuditContract(tmpDir, contract, {
      deliverablePattern: `^SPEC_${model}_.+\\.(docx|pdf)$`,
      pdfBlankPageInspector: async (_pdfPath, bands) => {
        observedBands.push(bands);
        return { available: true, pageFills: [{ page: 1, fillRatio: 0.72, blockCount: 4 }] };
      }
    });
    assert.equal(verifyRes.success, true, `Unexpected failures: ${JSON.stringify(verifyRes.failures)}`);
    assert.equal(observedBands.length, 2);
    assert.equal(observedBands[0].topMarginRatio, contract.targets.global.pageFillPolicy.topMarginRatio);

    // 3. Fail-Closed: PDF inspector unavailable must FAIL audit instead of skipping silently
    const failClosedRes = await verifyAuditContract(tmpDir, contract, {
      deliverablePattern: `^SPEC_${model}_.+\\.(docx|pdf)$`,
      pdfBlankPageInspector: async () => ({ available: false, errors: ['mock renderer offline'] })
    });
    assert.equal(failClosedRes.success, false, 'Fail-Closed must reject unavailable PDF probe');
    assert.ok(failClosedRes.failures.some((f) => f.msg.includes('Fail-Closed')));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('🎉 Audit Planner Test PASSED (Exit Code 0)');
}

runTest().catch(err => {
  console.error('❌ Test FAILED:', err);
  process.exit(1);
});
