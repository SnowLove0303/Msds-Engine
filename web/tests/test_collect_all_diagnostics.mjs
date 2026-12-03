import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  collectContext2Diagnostics,
  normalizeErrorDiagnostics,
  formatDiagnosticsSummary,
  writeDiagnosticsLog
} from '../src/error-diagnostics.js';
import { compileTopologyOps } from '../src/topology-matcher.js';

const mockInvalidCtx2 = {
  modelCode: 'TEST-DOC-01',
  validation: {
    isValid: false,
    emptySectionsCount: 1,
    totalItems: 10,
    factFingerprintOk: false,
    untranslatedCount: 1,
    numericMismatchCount: 1,
    casMismatchCount: 1,
    untranslatedItems: [
      { sectionNumber: 4, rowIndex: 2, role: 'KV_PAIR', field: 'valueEn', cnSource: '立即就医', currentEn: '立即就医' }
    ],
    numericMismatches: [
      { sectionNumber: 9, rowIndex: 5, field: 'valueEn', missingNumber: '1.05', cnSource: '密度 1.05 g/cm3', currentEn: 'Density 1.00 g/cm3' }
    ],
    casMismatches: [
      { sectionNumber: 3, rowIndex: 1, role: 'MULTI_COL_DATA', missingCas: '7732-18-5', cnSource: '7732-18-5', currentEn: '7732-18-0' }
    ],
    fidelityIssues: [
      {
        ruleId: 'NEGATION_LOSS',
        sectionNumber: 4,
        slotId: 'R3.val',
        role: 'KV_PAIR',
        message: '译文丢失否定词',
        cnSource: '不要催吐',
        currentEn: 'Induce vomiting.'
      }
    ]
  }
};

// 1. Collect-All Context 2 diagnostics (6 distinct issues at once)
const diags = collectContext2Diagnostics(mockInvalidCtx2);
assert.equal(diags.length, 6, `Expected 6 collected diagnostics, got ${diags.length}`);
const codes = diags.map((d) => d.code);
assert.ok(codes.includes('EMPTY_SECTIONS'));
assert.ok(codes.includes('FACT_FINGERPRINT_MISMATCH'));
assert.ok(codes.includes('UNTRANSLATED'));
assert.ok(codes.includes('NUMERIC_MISMATCH'));
assert.ok(codes.includes('CAS_MISMATCH'));
assert.ok(codes.includes('NEGATION_LOSS'));

// 2. compileTopologyOps throws enriched error with itemized details & err.diagnostics
let caught = null;
try {
  compileTopologyOps(mockInvalidCtx2, { sections: {} });
} catch (err) {
  caught = err;
}
assert.ok(caught, 'compileTopologyOps should throw when validation.isValid=false');
assert.match(caught.message, /TOPOLOGY_COMPILE_BLOCKED/);
assert.match(caught.message, /NEGATION_LOSS/);
assert.match(caught.message, /NUMERIC_MISMATCH/);
assert.match(caught.message, /Section 4/);
assert.match(caught.message, /Section 9/);
assert.ok(Array.isArray(caught.diagnostics) && caught.diagnostics.length === 6);

// 3. writeDiagnosticsLog persists full .log file
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-diag-'));
try {
  const runtimeErr = normalizeErrorDiagnostics(new Error('[TOPOLOGY_MISMATCH] Missing schema for target'), {
    target: 'preset_a:en',
    stage: 'TOPOLOGY_INSPECT'
  });
  const merged = [...diags, ...runtimeErr];
  const logPath = writeDiagnosticsLog(tmpDir, 'TEST-DOC-01', merged, { stage: 'TEST' });
  assert.ok(logPath && fs.existsSync(logPath), 'Diagnostic log file must be written');
  const logContent = fs.readFileSync(logPath, 'utf8');
  assert.match(logContent, /错误总数: 7/);
  assert.match(logContent, /NEGATION_LOSS/);
  assert.match(logContent, /TOPOLOGY_MISMATCH/);
  assert.match(logContent, /TEST-DOC-01_context2_translations\.json/);

  const summary = formatDiagnosticsSummary(merged, { logPath });
  assert.match(summary, /诊断日志:/);
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

// 4. Valid Context 2 produces 0 diagnostics
assert.deepEqual(collectContext2Diagnostics({ validation: { isValid: true } }), []);

console.log('✅ [TEST PASSED] Collect-All Diagnostics & Detailed Log 100% passed!');
