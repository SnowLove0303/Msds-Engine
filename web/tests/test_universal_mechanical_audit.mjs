import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { computeSafeSeqTabStopDxa } from '../src/topology-classification-schema.js';
import { resolveSectionGridStrategy } from '../src/topology-matcher.js';
import {
  auditWorkflowStageCompliance,
  auditSourceContextCoverage,
  auditTopologyParameterConformance,
  auditContentClassificationConformance,
  auditStructureAndLayoutHealth,
  detectTopologyPolicyConflicts,
  auditDeliverableFingerprintsAndRoles,
  auditPdfDeliverables,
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

  // 2. Full 9-Dimension Topology Parameter Conformance (heterogeneous 3-section, 8500 dxa width, Arial font)
  const targetTopo = {
    docDefaults: { font: 'Arial', sz: '20', lineRule: 'auto', lineSpacing: 240 },
    pageFormat: {
      pageSize: { widthDxa: 11906, heightDxa: 16838, orientation: 'portrait' },
      margins: { topDxa: 1440, bottomDxa: 1440, leftDxa: 1440, rightDxa: 1440 },
      titlePg: false
    },
    headerFooterTopology: { found: true, headers: [{ slots: [] }], footers: [{ slots: [{ slotRole: 'PAGE_NUMBER_FIELD' }] }] },
    bodyFlow: { preambleBlocksCount: 1 },
    geometryProfile: { standardTableWidthDxa: 8500 },
    typographyProfile: { fontFamily: 'Arial', valueFontSize: '20', labelFontSize: '20', indentTiersDxa: [0, 320] },
    stylePrototypes: { VALUE: { font: 'Arial', sz: '20' } },
    sections: [
      { sectionNumber: 1, columnCount: 2, tableWidth: 8500, layoutType: 'KV_TWO_COL', columnWidths: [3000, 5500], rowsCount: 3 },
      { sectionNumber: 2, columnCount: 1, tableWidth: 8500, layoutType: 'FULL_WIDTH_OUTLINE', outlineLevels: [{ indentLeft: 0 }, { indentLeft: 320 }], rowsCount: 2 },
      { sectionNumber: 3, columnCount: 4, tableWidth: 8500, layoutType: 'MULTI_COL_GRID', rowsCount: 4 }
    ]
  };
  const goodOutTopo = {
    docDefaults: { font: 'Arial', sz: '20', lineRule: 'auto', lineSpacing: 240 },
    pageFormat: {
      pageSize: { widthDxa: 11906, heightDxa: 16838, orientation: 'portrait' },
      margins: { topDxa: 1440, bottomDxa: 1440, leftDxa: 1440, rightDxa: 1440 },
      titlePg: false
    },
    headerFooterTopology: { found: true, headers: [{ slots: [] }], footers: [{ slots: [{ slotRole: 'PAGE_NUMBER_FIELD' }] }] },
    bodyFlow: { preambleBlocksCount: 1 },
    geometryProfile: { standardTableWidthDxa: 8500 },
    typographyProfile: { fontFamily: 'Arial', valueFontSize: '20', labelFontSize: '20', indentTiersDxa: [0, 320] },
    stylePrototypes: { VALUE: { font: 'Arial', sz: '20' } },
    completenessCheck: { ok: true, missingItems: [] },
    sections: [
      { sectionNumber: 1, tableWidthDxa: 8500, columnCount: 2, layoutType: 'KV_TWO_COL', columnWidths: [3000, 5500], rowsCount: 3 },
      { sectionNumber: 2, tableWidthDxa: 8500, columnCount: 1, layoutType: 'FULL_WIDTH_OUTLINE', outlineLevels: [{ indentLeft: 0 }, { indentLeft: 320 }], rowsCount: 2 },
      { sectionNumber: 3, tableWidthDxa: 8500, columnCount: 4, layoutType: 'MULTI_COL_GRID', rowsCount: 4 }
    ]
  };
  const goodRes = auditTopologyParameterConformance(goodOutTopo, targetTopo);
  assert.equal(goodRes.ok, true);
  assert.equal(goodRes.findings.length, 0);

  const badOutTopo = {
    pageFormat: { pageSize: { widthDxa: 10000, heightDxa: 16838, orientation: 'landscape' } },
    headerFooterTopology: { found: false, headers: [], footers: [] },
    typographyProfile: { fontFamilies: ['Times New Roman'], indentTiersDxa: [0, 320] },
    completenessCheck: { ok: false, missingItems: [{ id: 'D2_PAGE' }] },
    sections: [
      { sectionNumber: 1, tableWidthDxa: 9781, columnCount: 2, rowsCount: 1 },
      { sectionNumber: 2, tableWidthDxa: 8500, columnCount: 2, rowsCount: 1 },
      { sectionNumber: 3, tableWidthDxa: 8500, columnCount: 4, rowsCount: 0 }
    ]
  };
  const badRes = auditTopologyParameterConformance(badOutTopo, targetTopo);
  assert.equal(badRes.ok, false);
  assert.ok(badRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_PAGE_SIZE_MISMATCH'));
  assert.ok(badRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_HF_MISSING'));
  assert.ok(badRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_TABLE_WIDTH_DRIFT'));
  assert.ok(badRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_COL_COUNT_MISMATCH'));
  assert.ok(badRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_FONT_MISMATCH'));
  assert.ok(badRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_EMPTY_SECTION_ROWS'));
  assert.ok(badRes.findings.some((f) => f.ruleId === 'TOPO_COMPLETENESS_INCOMPLETE'));

  // 2b. Source coverage & PDF physical audit
  const srcCov = auditSourceContextCoverage({ sourcePath: null, context1: { sections: { 1: {} } } });
  assert.equal(srcCov.ok, true);
  const tmpPdf = path.join(os.tmpdir(), 'msds-pdf-audit-test.pdf');
  fs.writeFileSync(tmpPdf, '%PDF-1.4\n1 0 obj<<>>endobj\n%%EOF\n', 'ascii');
  try {
    const pdfRes = auditPdfDeliverables([tmpPdf], { pdfConverterUsed: true });
    assert.equal(pdfRes[0].ok, true);
    assert.equal(pdfRes[0].hasEofMarker, true);
  } finally {
    fs.rmSync(tmpPdf, { force: true });
  }

  // 2c. Topology vs User Execution Policy Conflict Detection (Axiom 87)
  const conflictRes = detectTopologyPolicyConflicts(
    { typographyProfile: { fontFamily: 'Arial', valueFontSize: '20', outlineAlignmentPolicy: { alignMode: 'hang_with_parent_prefix' } } },
    { fontFamily: 'SimSun', outlineAlignment: { alignMode: 'stepped_indent' } }
  );
  assert.equal(conflictRes.ok, false);
  assert.equal(conflictRes.conflicts.length, 2);
  assert.ok(conflictRes.findings.every((f) => f.ruleId === 'POLICY_TOPOLOGY_CONFLICT_REQUIRES_RULING'));

  const resolvedConflictRes = detectTopologyPolicyConflicts(
    { typographyProfile: { fontFamily: 'Arial', valueFontSize: '20', outlineAlignmentPolicy: { alignMode: 'hang_with_parent_prefix' } } },
    { fontFamily: 'SimSun', outlineAlignment: { alignMode: 'stepped_indent' } },
    { conflictResolutions: { fontFamily: 'user_policy', alignMode: 'user_policy' } }
  );
  assert.equal(resolvedConflictRes.ok, true);

  // 2d. Content Classification vs Unified Role Parameters (VALUE with wrong indent/fontSize/bold)
  const effectiveTopo = {
    typographyProfile: {
      fontFamily: 'Arial',
      valueFontSize: '20',
      labelFontSize: '20',
      outlineAlignmentPolicy: {
        indentTiersDxa: [0, 320, 640],
        roleMappings: {
          VALUE: { indentTierIndex: 0, boldLabel: false, boldValue: false, align: 'left' }
        }
      },
      roles: {
        VALUE: { font: 'Arial', sz: '20', indentDxa: 0, bold: false, align: 'left' }
      }
    }
  };
  const badClassifiedOutput = {
    sections: [
      {
        sectionNumber: 1,
        rows: [
          {
            rowIndex: 1,
            cells: [
              { cellIndex: 0, role: 'SUB_LABEL', text: '1.1 Name', styleProto: { font: 'Arial', sz: '20', indentLeft: 320, bold: true, align: 'left' } },
              { cellIndex: 1, role: 'VALUE', text: 'Sample A', styleProto: { font: 'SimSun', sz: '24', indentLeft: 480, bold: true, align: 'left' } }
            ]
          }
        ]
      }
    ]
  };
  const classBadRes = auditContentClassificationConformance({
    outputTopology: badClassifiedOutput,
    effectiveTopology: effectiveTopo
  });
  assert.equal(classBadRes.ok, false);
  assert.ok(classBadRes.findings.some((f) => f.ruleId === 'CLASSIFICATION_INDENT_MISMATCH'));
  assert.ok(classBadRes.findings.some((f) => f.ruleId === 'CLASSIFICATION_FONT_SIZE_MISMATCH'));
  assert.ok(classBadRes.findings.some((f) => f.ruleId === 'CLASSIFICATION_FONT_FAMILY_MISMATCH'));
  assert.ok(classBadRes.findings.some((f) => f.ruleId === 'CLASSIFICATION_BOLD_MISMATCH'));

  // 2b. Regression guard (Axiom 88): unsequenced SUB_LABEL in FULL_WIDTH_OUTLINE must NEVER have hanging > 0
  const badOutlineHangingOutput = {
    sections: [
      {
        sectionNumber: 2,
        layoutType: 'FULL_WIDTH_OUTLINE',
        capabilities: { isFullWidthOutline: true },
        rows: [
          {
            rowIndex: 1,
            cells: [
              {
                cellIndex: 0,
                role: 'EXPLANATION',
                text: '2.1 物质\n警告词：警告',
                styleProto: {
                  paragraphs: [
                    { text: '2.1\t物质', font: 'Arial', sz: '20', indentLeft: 320, indentHanging: 320, bold: true, align: 'left' },
                    { text: '警告词：警告', font: 'Arial', sz: '20', indentLeft: 320, indentHanging: 320, bold: true, align: 'left' }
                  ]
                }
              }
            ]
          }
        ]
      }
    ]
  };
  const outlineHangingRes = auditContentClassificationConformance({
    outputTopology: badOutlineHangingOutput,
    effectiveTopology: {
      typographyProfile: {
        fontFamily: 'Arial',
        labelFontSize: '20',
        valueFontSize: '20',
        tabStops: { tierA: 320, tierB: 480 },
        outlineAlignmentPolicy: {
          indentTiersDxa: [0, 320, 640],
          indentStepDxa: 320,
          roleMappings: {
            SEQUENCED_LABEL: { indentTierIndex: 0, boldLabel: true, seqSeparator: '\t', align: 'left' },
            SUB_LABEL: { indentTierIndex: 1, boldLabel: true, boldValue: false, align: 'left' }
          }
        },
        roles: {}
      }
    },
    ctx2Structured: {
      unifiedNodes: {
        2: [
          { sectionNumber: 2, rowIndex: 1, lineIndex: 0, gridType: 'full_width', roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, boldLabel: true, textCn: '2.1\t物质' },
          { sectionNumber: 2, rowIndex: 1, lineIndex: 1, gridType: 'full_width', roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, boldLabel: true, boldValue: false, textCn: '警告词：警告' }
        ]
      }
    }
  });
  assert.equal(outlineHangingRes.ok, false);
  assert.ok(outlineHangingRes.findings.some((f) => f.ruleId === 'CLASSIFICATION_HANGING_MISMATCH' && f.severity === 'ERROR'));

  // 2c. Dynamic digit-count sequence tab-stop + compact majority envelope protection
  assert.equal(computeSafeSeqTabStopDxa({ seqText: '2.1', tabStops: { tier2: 420, tier3: 420, tier4: 565 }, seqFontSize: '21' }), 420);
  assert.equal(computeSafeSeqTabStopDxa({ seqText: '10.1', tabStops: { tier2: 420, tier3: 420, tier4: 565 }, seqFontSize: '21' }), 420);
  assert.equal(computeSafeSeqTabStopDxa({ seqText: '11.10', tabStops: { tier2: 420, tier3: 420 }, seqFontSize: '21' }), 494);
  assert.equal(computeSafeSeqTabStopDxa({ seqText: '10.1', tabStops: { tier2: 360 }, seqFontSize: '18' }), 360);

  // 2d. Section-agnostic full-width vs 2-col KV layout strategy routing
  assert.equal(
    resolveSectionGridStrategy({
      tplSec: { layoutType: 'FULL_WIDTH_OUTLINE', capabilities: { isFullWidthOutline: true } },
      c2Items: [{ role: 'FULL_WIDTH_STRUCTURED', lines: [{ textCn: '2.1 A' }] }]
    }),
    'FULL_WIDTH_OUTLINE'
  );
  assert.equal(
    resolveSectionGridStrategy({
      tplSec: { layoutType: 'KV_TWO_COL', capabilities: { hasTwoColKv: true } },
      c2Items: [{ role: 'EXPLANATION', textCn: 'Intro.' }, { role: 'FULL_WIDTH_STRUCTURED', lines: [{ textCn: 'Item A' }] }]
    }),
    'HYBRID'
  );
  assert.equal(
    resolveSectionGridStrategy({
      tplSec: { layoutType: 'KV_TWO_COL', capabilities: { hasTwoColKv: true } },
      c2Items: [{ role: 'SEQ_LABEL', labelCn: '11.1 Oral:', valueCn: 'LD50 > 2000' }]
    }),
    'KV_TWO_COL'
  );
  assert.equal(
    resolveSectionGridStrategy({
      tplSec: { layoutType: 'KV_TWO_COL', capabilities: { hasTwoColKv: true } },
      c2Items: [{ role: 'EXPLANATION', textCn: 'No data available.' }]
    }),
    'FULL_WIDTH_EXPLANATION'
  );

  // 3. Content classification & fact fingerprint conservation
  const fpOk = auditDeliverableFingerprintsAndRoles({
    outputPlainText: 'CAS 50-00-0 Pressure 12.5 kPa',
    context2: { cas: '50-00-0', value: '12.5 kPa' },
    context1: { ghs: { isHazardous: false } },
    governed: { ghs: { hasPictograms: false } }
  });
  assert.equal(fpOk.ok, true);

  // 3b. Structure-First Sanity & Layout Health Checks (catches + multi-para / atLeast exemptions)
  const badStructLayoutOut = {
    typographyProfile: { indentTiersDxa: [0, 420] },
    sections: [
      {
        sectionNumber: 15,
        rows: [
          { rowIndex: 0, cantSplit: false, cells: [{ cellIndex: 0, text: '15. Regulatory' }] },
          {
            rowIndex: 1,
            cells: [{ cellIndex: 0, role: 'EXPLANATION', text: 'Other provisions:', styleProto: { paragraphsCount: 1, indentLeft: 0, bold: false, align: 'left' } }]
          },
          {
            rowIndex: 2,
            cells: [
              { cellIndex: 0, text: 'Disposal:', styleProto: { paragraphsCount: 1, indentLeft: 420, bold: true, align: 'center', rowHeightDxa: 1169 } },
              { cellIndex: 1, text: 'None', styleProto: { rowHeightDxa: 1169 } }
            ]
          },
          {
            rowIndex: 3,
            cells: [
              { cellIndex: 0, text: 'ColA', styleProto: { align: 'left' } },
              { cellIndex: 1, text: 'ColB', styleProto: { align: 'center' } },
              { cellIndex: 2, text: 'https://very-long-unbroken-domain-example.com/path/to/resource', widthTwips: 2000, styleProto: { align: 'center', widthTwips: 2000 } }
            ]
          }
        ]
      }
    ]
  };
  const structBad = auditStructureAndLayoutHealth(
    badStructLayoutOut,
    effectiveTopo,
    {
      unifiedNodes: {
        15: [
          { textCn: 'Other provisions:', roleParamsKey: 'SUB_LABEL' },
          { textCn: 'Disposal:', roleParamsKey: 'SUB_LABEL' }
        ]
      }
    }
  );
  assert.equal(structBad.ok, false);
  assert.ok(structBad.findings.some((f) => f.ruleId === 'STRUCT_ORPHAN_SUBLABEL_UNSTYLED' && f.message.includes('Other provisions:')));
  assert.ok(structBad.findings.some((f) => f.ruleId === 'STRUCT_ORPHAN_SUBLABEL_UNSTYLED' && f.message.includes('Disposal:')));
  assert.ok(structBad.findings.some((f) => f.ruleId === 'STRUCT_GRID_ALIGN_DRIFT'));
  assert.ok(structBad.findings.some((f) => f.ruleId === 'LAYOUT_EXCESSIVE_ROW_HEIGHT'));
  assert.ok(structBad.findings.some((f) => f.ruleId === 'LAYOUT_WRAP_RISK'));
  assert.ok(structBad.findings.some((f) => f.ruleId === 'LAYOUT_HEADER_SPLIT_RISK'));

  const exemptStructLayoutOut = {
    typographyProfile: { indentTiersDxa: [0, 420] },
    sections: [
      {
        sectionNumber: 2,
        rows: [
          { rowIndex: 0, cantSplit: true, cells: [{ cellIndex: 0, text: '2. Hazards' }] },
          {
            rowIndex: 1,
            cells: [{ cellIndex: 0, text: 'Irritancy: no data', styleProto: { paragraphsCount: 3, indentLeft: 0, bold: false, align: 'left' } }]
          },
          {
            rowIndex: 2,
            cells: [
              { cellIndex: 0, text: 'Method:', styleProto: { paragraphsCount: 1, indentLeft: 420, bold: true, align: 'left', rowHeightDxa: 600, hRule: 'atLeast' } },
              { cellIndex: 1, text: 'Standard', styleProto: { rowHeightDxa: 600, hRule: 'atLeast' } }
            ]
          }
        ]
      }
    ]
  };
  const structExempt = auditStructureAndLayoutHealth(exemptStructLayoutOut, effectiveTopo);
  assert.equal(structExempt.ok, true);
  assert.equal(structExempt.findings.length, 0);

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
    assert.ok(mdContent.includes('拓扑全量参数一致'));
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('✓ test_universal_mechanical_audit.mjs all assertions passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
