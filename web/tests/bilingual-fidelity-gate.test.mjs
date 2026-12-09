import assert from 'node:assert/strict';
import { test } from 'node:test';
import { auditBilingualSegmentFidelity } from '../src/context-universal-governor.js';
import { loadDomainPack } from '../src/context-governor.js';
import { generateUniversalAuditReport } from '../src/universal-mechanical-audit.js';

const L1_NEGATION = loadDomainPack().sentenceTranslationRules?.negationRules;

test('auditBilingualSegmentFidelity catches omission, exogenous over-translation, and polarity mistranslation', () => {
  const omission = auditBilingualSegmentFidelity('撑开眼睑，冲洗至少10分钟。', 'Hold eyelids open and rinse with water.');
  assert.equal(omission.ok, false);
  assert.ok(omission.issues.some((i) => i.ruleId === 'OMISSION_FACT_LOSS'));

  const residue = auditBilingualSegmentFidelity('禁止催吐', 'Do not induce vomiting 禁止');
  assert.equal(residue.ok, false);
  assert.ok(residue.issues.some((i) => i.ruleId === 'OMISSION_CHINESE_RESIDUE'));

  const over = auditBilingualSegmentFidelity('无', 'H226 Flammable liquid and vapour.');
  assert.equal(over.ok, false);
  assert.ok(over.issues.some((i) => i.ruleId === 'OVER_TRANSLATION_EXOGENOUS'));

  const polarityBare = auditBilingualSegmentFidelity('禁止催吐，须就医。', 'Induce vomiting and seek medical attention.');
  assert.equal(polarityBare.ok, true, 'Bare L2 without injected L1 negationRules must not hardcode Chinese negation checks');

  const polarity = auditBilingualSegmentFidelity('禁止催吐，须就医。', 'Induce vomiting and seek medical attention.', { negationRules: L1_NEGATION });
  assert.equal(polarity.ok, false);
  assert.ok(polarity.issues.some((i) => i.ruleId === 'MISTRANSLATION_POLARITY_LOSS'));

  const clean = auditBilingualSegmentFidelity('禁止催吐，冲洗至少10分钟。', 'Do not induce vomiting; rinse for at least 10 minutes.', { negationRules: L1_NEGATION });
  assert.equal(clean.ok, true);
});

test('generateUniversalAuditReport renders Task 1 sentence-by-sentence bilingual alignment section', () => {
  const report = generateUniversalAuditReport({
    modelCode: 'TEST-DOC',
    stageAudit: { ok: true, stageChecks: [], findings: [] },
    docxAudits: [{ file: 'TEST-DOC_EN.docx', topologySections: 16, cells: 100, topologyParamOk: true, fingerprintOk: true, ok: true, findings: [] }],
    bilingualReviewLedger: [
      { sectionNumber: 4, slotId: 'R1.val', role: 'KV_PAIR', sourceTag: 'AGENT_REVIEWED', cnSource: '禁止催吐', enTarget: 'Do not induce vomiting', fidelityIssues: [] }
    ],
    deliverables: ['TEST-DOC_EN.docx']
  });
  assert.equal(report.ok, true);
  assert.ok(report.markdown.includes('中英双语逐句逐段翻译对账审计（Agent 审计任务 1）'));
  assert.ok(report.markdown.includes('Do not induce vomiting'));
});
