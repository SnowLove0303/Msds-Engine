import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  computeL1GuidanceManifest,
  buildStageAHandoffContract,
  formatStageAHandoffBanner,
  verifyL1GuidanceReceipt
} from '../src/agent-handshake-protocol.js';
import { verifyAgentContext2Submission } from '../src/context-universal-governor.js';
import {
  computeDeliverableSha256Manifest,
  verifyAuditEvidenceChain,
  verifyAuditDefectClosure
} from '../src/audit/four-layer-content-audit.js';
import { normalizeErrorDiagnostics } from '../src/error-diagnostics.js';
import { listUserErrorLogs, closeUserConfigDb } from '../src/user-config-db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RUNNER_PATH = path.resolve(__dirname, '../../体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs');

// 1. Dynamic L1 guidance manifest changes automatically when L1 DB examples change (zero L2 hardcoding)
const baseExamples = [
  { id: 'ex_alpha', category: 'split', sectionHint: 'any', title: 'Example Alpha', ruleExplanation: 'Rule A', enabled: 1 },
  { id: 'ex_beta', category: 'merge', sectionHint: 'outline', title: 'Example Beta', ruleExplanation: 'Rule B', enabled: 1 }
];
const m1 = computeL1GuidanceManifest({ classificationExamples: baseExamples, labelMappings: [{ id: 1 }] });
const m2 = computeL1GuidanceManifest({
  classificationExamples: [...baseExamples, { id: 'ex_gamma', category: 'custom', sectionHint: 'any', title: 'Example Gamma', ruleExplanation: 'Rule C', enabled: 1 }],
  labelMappings: [{ id: 1 }]
});
assert.equal(m1.examplesCount, 2);
assert.equal(m2.examplesCount, 3);
assert.notEqual(m1.digest, m2.digest, 'Adding a new L1 example must dynamically rotate digest');

// 2. Stage A handoff contract emits Axiom 98 AWAITING_CALLER_COGNITIVE_ACTION with classification + examples index
const contract = buildStageAHandoffContract({
  modelCode: 'TEST-01',
  paths: {
    context1JsonPath: '/tmp/c1.json',
    context1MdPath: '/tmp/c1.md',
    reviewMdPath: '/tmp/review.md',
    classificationJsonPath: '/tmp/cls.json',
    translationsJsonPath: '/tmp/tr.json'
  },
  counts: { untranslatedCount: 5, redWarningCount: 2, totalPolicyReviewCount: 3, factFingerprintOk: true },
  l1Manifest: m1,
  recentErrorLogs: [{ docId: 'TEST-01', stage: 'AUDIT_VERIFICATION', primaryCode: 'AUDIT_DEFECTS_OPEN', errorCount: 1, summary: 'Prior open defect sample' }]
});
const banner = formatStageAHandoffBanner(contract);
assert.ok(banner.includes('AWAITING_CALLER_COGNITIVE_ACTION'));
assert.ok(banner.includes('/tmp/cls.json'));
assert.ok(banner.includes(m1.digest));
assert.ok(banner.includes('ex_alpha'));
assert.ok(banner.includes('AUDIT_DEFECTS_OPEN'), 'Stage A banner must surface recent user_error_logs hints');

// 2b. normalizeErrorDiagnostics extracts concrete Stage 06 / bracketed rule codes
const s06Diag = normalizeErrorDiagnostics(new Error('[STAGE-06 FATAL] 通用交付物内容/拓扑审计未通过: PDF_HALF_PAGE_BLANK_RISK:sample.pdf 第 1 页填充率偏低'));
assert.equal(s06Diag[0].code, 'PDF_HALF_PAGE_BLANK_RISK');
const audDiag = normalizeErrorDiagnostics(new Error('[AUDIT_DEFECTS_OPEN] MOCK-99 终审阻断'));
assert.equal(audDiag[0].code, 'AUDIT_DEFECTS_OPEN');

// 3. verifyL1GuidanceReceipt + verifyAgentContext2Submission handshake tests
const legacySubmission = {
  __review_meta__: { reviewedByAgent: true, isMechanicalPreprocessingOnly: false },
  sections: { '1': [{ roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, textCn: 'A：B', agentReview: { status: 'CONFIRMED', confirmedByAgent: true, note: 'ok' } }] },
  unifiedNodes: {},
  contentPolicyReviews: []
};
assert.equal(verifyAgentContext2Submission({ classificationSubmission: legacySubmission }).passed, true, 'Legacy fixtures without l1GuidanceManifest remain backward compatible');

const manifestSubmissionMissingReceipt = {
  __review_meta__: {
    reviewedByAgent: true,
    isMechanicalPreprocessingOnly: false,
    l1GuidanceManifest: m1,
    l1GuidanceReceipt: { acknowledgedDigest: null, reviewedExampleIds: [] }
  },
  sections: legacySubmission.sections,
  unifiedNodes: {},
  contentPolicyReviews: [
    { sectionNumber: 2, severity: 'RED_WARNING', issue: 'COMPOUND_MULTI_KV_LINE', resolvedByAgent: true }
  ]
};
const failRes = verifyAgentContext2Submission({ classificationSubmission: manifestSubmissionMissingReceipt });
assert.equal(failRes.passed, false);
assert.ok(failRes.errors.some((e) => e.code === 'L1_GUIDANCE_RECEIPT_MISSING_OR_STALE'));
assert.ok(failRes.errors.some((e) => e.code === 'RED_WARNING_MISSING_L1_EXAMPLE_ATTESTATION'));

const validManifestSubmission = {
  __review_meta__: {
    reviewedByAgent: true,
    isMechanicalPreprocessingOnly: false,
    l1GuidanceManifest: m1,
    l1GuidanceReceipt: { acknowledgedDigest: m1.digest, reviewedExampleIds: ['ex_alpha'] }
  },
  sections: legacySubmission.sections,
  unifiedNodes: {},
  contentPolicyReviews: [
    { sectionNumber: 2, severity: 'RED_WARNING', issue: 'COMPOUND_MULTI_KV_LINE', resolvedByAgent: true, appliedExampleId: 'ex_alpha', resolutionRationale: 'Split compound line per ex_alpha' }
  ]
};
const passRes = verifyAgentContext2Submission({ classificationSubmission: validManifestSubmission });
assert.equal(passRes.passed, true, `Valid L1 receipt must pass: ${JSON.stringify(passRes.errors)}`);

// Also verify NONE_APPLICABLE requires rationale >= 6 chars
const noneNoRationale = verifyL1GuidanceReceipt({
  submission: {
    __review_meta__: { l1GuidanceManifest: m1, l1GuidanceReceipt: { acknowledgedDigest: m1.digest, reviewedExampleIds: ['ex_alpha'] } },
    contentPolicyReviews: [{ sectionNumber: 2, severity: 'RED_WARNING', issue: 'TEST', resolvedByAgent: true, appliedExampleId: 'NONE_APPLICABLE', resolutionRationale: 'ok' }]
  }
});
assert.equal(noneNoRationale.ok, false);

// 4. Audit evidence chain + SHA-256 tamper detection + anti-hallucination + non-zero BLOCKED exit
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-audit-loop-'));
try {
  const model = 'MOCK-99';
  const docxPath = path.join(tmpDir, `${model} msds_CN.docx`);
  const pdfPath = path.join(tmpDir, `${model} msds_CN.pdf`);
  fs.writeFileSync(docxPath, 'MOCK_DOCX_V1', 'utf8');
  fs.writeFileSync(pdfPath, '%PDF-1.4\n%%EOF', 'utf8');
  const manifest = computeDeliverableSha256Manifest([docxPath, pdfPath]);
  const lockPath = path.join(tmpDir, `${model}_three_task_audit_lock.json`);
  const lock = { modelCode: model, auditStatus: 'PENDING_AGENT_THREE_TASK_AUDIT', deliverables: manifest };
  fs.writeFileSync(lockPath, JSON.stringify(lock, null, 2), 'utf8');

  fs.writeFileSync(path.join(tmpDir, `${model}_universal_audit_report.json`), JSON.stringify({
    ok: true,
    summary: { errorCount: 0, warningCount: 12 }
  }), 'utf8');
  fs.writeFileSync(path.join(tmpDir, `${model}_context3.md`), `# Context 3\n${path.basename(docxPath)}\n${path.basename(pdfPath)}\n`, 'utf8');
  fs.writeFileSync(path.join(tmpDir, `${model}_content_audit_report.md`), `# Content\n${path.basename(docxPath)}\n${path.basename(pdfPath)}\n结论：PASS\n`, 'utf8');
  // Case A: Shell topology report with hallucinated "0 告警" and NO PDF evidence -> must fail
  fs.writeFileSync(path.join(tmpDir, `${model}_topology_audit_report.md`), `# Topology\n${path.basename(docxPath)}\n${path.basename(pdfPath)}\n0 告警\n结论：PASS\n`, 'utf8');
  fs.writeFileSync(path.join(tmpDir, `${model}_final_audit_report.md`), `# Final\n${path.basename(docxPath)}\n${path.basename(pdfPath)}\nAPPROVED_FOR_DELIVERY\n`, 'utf8');

  const evBad = verifyAuditEvidenceChain({ dir: tmpDir, model, lock });
  assert.equal(evBad.ok, false);
  assert.ok(evBad.errors.some((e) => e.includes('AUDIT_REPORT_HALLUCINATED_ZERO_WARNINGS')));
  assert.ok(evBad.errors.some((e) => e.includes('AUDIT_PDF_PHYSICAL_EVIDENCE_MISSING')));

  // Case B: Honest report with PDF evidence -> passes evidence chain
  fs.writeFileSync(path.join(tmpDir, `${model}_topology_audit_report.md`), `# Topology\n${path.basename(docxPath)}\n${path.basename(pdfPath)}\nwarningCount=12，共 8 页，首页填充率 95%，已完成 PNG 渲染目检。\n结论：PASS\n`, 'utf8');
  const evGood = verifyAuditEvidenceChain({ dir: tmpDir, model, lock });
  assert.equal(evGood.ok, true, `Valid evidence chain must pass: ${JSON.stringify(evGood.errors)}`);

  // Case C: Tampered deliverable after lock -> fails SHA-256 check
  fs.writeFileSync(docxPath, 'MOCK_DOCX_TAMPERED', 'utf8');
  const evTampered = verifyAuditEvidenceChain({ dir: tmpDir, model, lock });
  assert.equal(evTampered.ok, false);
  assert.ok(evTampered.errors.some((e) => e.includes('AUDIT_DELIVERABLE_HASH_MISMATCH')));
  fs.writeFileSync(docxPath, 'MOCK_DOCX_V1', 'utf8');

  // Case D: Final report declares BLOCKED -> verifyAuditDefectClosure returns AUDIT_DEFECTS_OPEN and CLI exits non-zero 1!
  fs.writeFileSync(path.join(tmpDir, `${model}_final_audit_report.md`), `# Final\n${path.basename(docxPath)}\n${path.basename(pdfPath)}\nBLOCKED\n`, 'utf8');
  const closureBlocked = verifyAuditDefectClosure({ dir: tmpDir, model });
  assert.equal(closureBlocked.hasOpenDefects, true);
  assert.equal(closureBlocked.auditStatus, 'AUDIT_DEFECTS_OPEN');

  const tempDbPath = path.join(tmpDir, 'test_user_config.db');
  const cliBlocked = spawnSync('node', [RUNNER_PATH, `--model=${model}`, `--targetDir=${tmpDir}`, '--localOnly', '--verifyAuditReports'], {
    encoding: 'utf8',
    env: { ...process.env, MSDS_USER_CONFIG_DB_PATH: tempDbPath }
  });
  assert.notEqual(cliBlocked.status, 0, 'BLOCKED audit report MUST exit with non-zero code');
  assert.ok((cliBlocked.stderr || '').includes('AUDIT_DEFECTS_OPEN'));
  const updatedLock = JSON.parse(fs.readFileSync(lockPath, 'utf8'));
  assert.equal(updatedLock.auditStatus, 'AUDIT_DEFECTS_OPEN');
  const loggedAuditErrors = listUserErrorLogs({ docId: model, limit: 5 }, tempDbPath);
  closeUserConfigDb(tempDbPath);
  assert.ok(loggedAuditErrors.length >= 1, 'AUDIT_DEFECTS_OPEN must persist into user_error_logs');
  assert.equal(loggedAuditErrors[0].primaryCode, 'AUDIT_DEFECTS_OPEN');
  assert.equal(loggedAuditErrors[0].stage, 'AUDIT_VERIFICATION');
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

console.log('TEST_AGENT_HANDSHAKE_AND_AUDIT_LOOP_PASS');
