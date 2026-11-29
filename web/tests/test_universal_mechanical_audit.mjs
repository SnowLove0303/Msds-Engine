import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import {
  auditWorkflowStageCompliance,
  auditTopologyParameterConformance,
  auditDeliverableFingerprintsAndRoles,
  generateUniversalAuditReport
} from '../src/universal-mechanical-audit.js';

async function main() {
  // 1. Standard workflow stage compliance
  const stageOk = auditWorkflowStageCompliance({
    stages: {
      stage0: { status: 'COMPLETED' },
      stage1: { status: 'COMPLETED' },
      stage2: { status: 'COMPLETED' },
      stage3: { status: 'COMPLETED' },
      stage4_5: { status: 'COMPLETED' }
    },
    approveContext2: true
  });
  assert.equal(stageOk.ok, true);

  const stageFail = auditWorkflowStageCompliance({
    stages: { stage0: { status: 'COMPLETED' } },
    approveContext2: false
  });
  assert.equal(stageFail.ok, false);
  assert.ok(stageFail.findings.some((f) => f.ruleId === 'FLOW_CONTEXT2_NOT_APPROVED'));

  // 2. Topology Parameter X Conformance (heterogeneous 3-section, 8500 dxa width, Arial font)
  const targetTopo = {
    geometryProfile: { standardTableWidthDxa: 8500 },
    typographyProfile: { fontFamilies: ['Arial'], indentTiersDxa: [0, 320] },
    sections: [
      { sectionNumber: 1, columnCount: 2 },
      { sectionNumber: 2, columnCount: 1 },
      { sectionNumber: 3, columnCount: 4 }
    ]
  };
  const goodOutTopo = {
    geometryProfile: { standardTableWidthDxa: 8500 },
    typographyProfile: { fontFamilies: ['Arial'], indentTiersDxa: [0, 320] },
    sections: [
      { sectionNumber: 1, tableWidthDxa: 8500, columnCount: 2 },
      { sectionNumber: 2, tableWidthDxa: 8500, columnCount: 1 },
      { sectionNumber: 3, tableWidthDxa: 8500, columnCount: 4 }
    ]
  };
  assert.equal(auditTopologyParameterConformance(goodOutTopo, targetTopo).ok, true);

  const badOutTopo = {
    typographyProfile: { fontFamilies: ['Times New Roman'], indentTiersDxa: [0, 320] },
    sections: [
      { sectionNumber: 1, tableWidthDxa: 9781, columnCount: 2 },
      { sectionNumber: 2, tableWidthDxa: 8500, columnCount: 2 },
      { sectionNumber: 3, tableWidthDxa: 8500, columnCount: 4 }
    ]
  };
  const badRes = auditTopologyParameterConformance(badOutTopo, targetTopo);
  assert.equal(badRes.ok, false);
  assert.ok(badRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_TABLE_WIDTH_DRIFT'));
  assert.ok(badRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_COL_COUNT_MISMATCH'));
  assert.ok(badRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_FONT_MISMATCH'));

  // 3. Content classification & fact fingerprint conservation
  const fpOk = auditDeliverableFingerprintsAndRoles({
    outputPlainText: 'CAS 50-00-0 Pressure 12.5 kPa',
    context2: { cas: '50-00-0', value: '12.5 kPa' },
    context1: { ghs: { isHazardous: false } },
    governed: { ghs: { hasPictograms: false } }
  });
  assert.equal(fpOk.ok, true);

  // 4. Structured delivery report output (JSON + Markdown)
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-univ-audit-'));
  try {
    const report = generateUniversalAuditReport({
      modelCode: 'HET-AUDIT-01',
      stageAudit: stageOk,
      docxAudits: [{ file: 'HET-AUDIT-01_zh_custom.docx', topologySections: 3, cells: 18, topologyParamOk: true, fingerprintOk: true, ok: true }],
      pdfAudits: [{ file: 'HET-AUDIT-01_zh_custom.pdf', validPdfHeader: true }],
      deliverables: ['HET-AUDIT-01_zh_custom.docx', 'HET-AUDIT-01_zh_custom.pdf'],
      outputDir: tmpDir
    });
    assert.equal(report.ok, true);
    assert.ok(fs.existsSync(report.jsonPath));
    assert.ok(fs.existsSync(report.mdPath));
    const mdContent = fs.readFileSync(report.mdPath, 'utf8');
    assert.ok(mdContent.includes('HET-AUDIT-01'));
    assert.ok(mdContent.includes('拓扑参数 X 一致'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('✓ test_universal_mechanical_audit.mjs all assertions passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
