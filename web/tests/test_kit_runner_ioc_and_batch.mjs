import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RUNNER = path.resolve(__dirname, '../../体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs');

function runRunner(args) {
  return spawnSync('node', [RUNNER, ...args], { encoding: 'utf8' });
}

// 1. IoC wired: --listPresets succeeds offline without API server
const presetsRes = runRunner(['--listPresets']);
assert.equal(presetsRes.status, 0, `--listPresets must exit 0 via IoC: ${presetsRes.stderr}`);
const presetsJson = JSON.parse(presetsRes.stdout);
assert.ok(typeof presetsJson.count === 'number' && Array.isArray(presetsJson.presets), 'Valid presets JSON returned');

// 2. Anti-bypass: --approveContext2 + --skipAudit must be rejected
const bypassRes = runRunner(['--approveContext2', '--skipAudit']);
assert.notEqual(bypassRes.status, 0, '--approveContext2 + --skipAudit must fail');
assert.ok(bypassRes.stderr.includes('AUDIT_BYPASS_FORBIDDEN_IN_APPROVAL_MODE'), 'Must emit explicit bypass error code');

// 3. --verifyAuditReports: fails when incomplete, passes when all 4 reports exist & clean
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-kit-verify-'));
const modelDir = path.join(tmpDir, 'DEMO-100');
fs.mkdirSync(modelDir, { recursive: true });
const incompleteRes = runRunner(['--verifyAuditReports', '--model=DEMO-100', `--targetDir=${modelDir}`]);
assert.notEqual(incompleteRes.status, 0, '--verifyAuditReports must fail when reports are missing');
assert.ok(incompleteRes.stderr.includes('AUDIT_REPORTS_INCOMPLETE'));

fs.writeFileSync(path.join(modelDir, 'DEMO-100_universal_audit_report.json'), JSON.stringify({
  ok: true,
  summary: { errorCount: 0, warningCount: 0 }
}), 'utf8');
fs.writeFileSync(path.join(modelDir, 'DEMO-100_context3.md'), '# DEMO-100_context3.md\nAll verified cleanly.\n', 'utf8');
fs.writeFileSync(path.join(modelDir, 'DEMO-100_content_audit_report.md'), '# DEMO-100_content_audit_report.md\n结论：PASS\n', 'utf8');
fs.writeFileSync(path.join(modelDir, 'DEMO-100_topology_audit_report.md'), '# DEMO-100_topology_audit_report.md\n结论：PASS\n', 'utf8');
fs.writeFileSync(path.join(modelDir, 'DEMO-100_final_audit_report.md'), '# DEMO-100_final_audit_report.md\nAPPROVED_FOR_DELIVERY\n', 'utf8');
const completeRes = runRunner(['--verifyAuditReports', '--model=DEMO-100', `--targetDir=${modelDir}`]);
assert.equal(completeRes.status, 0, `--verifyAuditReports must pass when all 4 reports exist: ${completeRes.stderr}`);

// 4. --sourceDir on empty dir fails cleanly with BATCH_SOURCE_DIR_EMPTY
const emptyBatchDir = path.join(tmpDir, 'empty_sources');
fs.mkdirSync(emptyBatchDir, { recursive: true });
const emptyBatchRes = runRunner([`--sourceDir=${emptyBatchDir}`]);
assert.notEqual(emptyBatchRes.status, 0, 'Empty --sourceDir must fail');
assert.ok(emptyBatchRes.stderr.includes('BATCH_SOURCE_DIR_EMPTY'));

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log('✅ [TEST PASSED] Test Kit V2.0 IoC, Anti-Bypass & Batch Runner Verification 100% passed!');
