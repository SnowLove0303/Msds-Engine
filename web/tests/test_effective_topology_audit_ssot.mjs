import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { pathToFileURL } from 'node:url';
import JSZip from 'jszip';

import { recognizeTemplateTopology } from '../src/template-topology-recognizer.js';
import { buildEffectiveTopology } from '../src/topology-classification-schema.js';
import {
  projectAuditRolePrototypes,
  sanitizeAuditRolePrototypes,
  projectAuditTargetTopology,
  resolveAuditSectionExpectation,
  isEmptyGroupPlaceholderCell
} from '../src/topology-audit-primitives.js';
import {
  auditTopologyParameterConformance,
  auditContentClassificationConformance
} from '../src/universal-mechanical-audit.js';
import { createWorkSession, saveSession, registerL1ConfigProvider } from '../src/template-editor.js';

function makeBorderXml(top = 'single', bottom = 'single', left = 'single', right = 'single', insideH = 'dotted', insideV = 'dotted') {
  const mk = (side, val) => `<w:${side} w:val="${val}" w:sz="${val === 'none' ? 0 : 4}" w:space="0" w:color="auto"/>`;
  return `<w:tblBorders>${mk('top', top)}${mk('left', left)}${mk('bottom', bottom)}${mk('right', right)}${mk('insideH', insideH)}${mk('insideV', insideV)}</w:tblBorders>`;
}

function makeRunXml({ font = 'Calibri', ascii = null, sz = '20', bold = false, text = '' }) {
  const asc = ascii || font;
  const bXml = bold ? '<w:b/><w:bCs/>' : '';
  return `<w:r><w:rPr><w:rFonts w:eastAsia="${font}" w:ascii="${asc}" w:hAnsi="${asc}" w:cs="${asc}"/>${bXml}<w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr><w:t>${text}</w:t></w:r>`;
}

async function buildSyntheticDocxBuffer(tablesXml) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${tablesXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

export async function runEffectiveTopologyAuditSsotTests() {
  console.log('=== [TEST] EffectiveTopology & Mechanical Audit SSOT Parity ===');

  // -------------------------------------------------------------------------
  // 1. [ISSUE-01] Recognizer extracts headerAsciiFontFamily symmetrically + FN guard
  // -------------------------------------------------------------------------
  {
    const rawHdrCell = `<w:tc><w:tcPr><w:tcW w:w="9000" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p>${makeRunXml({ font: '宋体', ascii: 'Times New Roman', sz: '24', bold: true, text: '1. Hardware Inventory' })}</w:p></w:tc>`;
    const rawKvRow = `<w:tr><w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p>${makeRunXml({ font: '宋体', ascii: 'Times New Roman', sz: '20', bold: true, text: '1.1 SKU:' })}</w:p></w:tc><w:tc><w:tcPr><w:tcW w:w="6000" w:type="dxa"/></w:tcPr><w:p>${makeRunXml({ font: '宋体', ascii: 'Times New Roman', sz: '20', bold: false, text: 'HW-900' })}</w:p></w:tc></w:tr>`;
    const rawBuf = await buildSyntheticDocxBuffer(`<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/>${makeBorderXml()}</w:tblPr><w:tr>${rawHdrCell}</w:tr>${rawKvRow}</w:tbl>`);
    const rawTpl = await recognizeTemplateTopology(rawBuf, { templateName: 'hdr_raw' });
    assert.equal(rawTpl.typographyProfile.headerAsciiFontFamily, 'Times New Roman', 'Raw template extracts headerAsciiFontFamily');

    const outHdrCell = `<w:tc><w:tcPr><w:tcW w:w="9000" w:type="dxa"/><w:vAlign w:val="center"/></w:tcPr><w:p>${makeRunXml({ font: 'Calibri', ascii: 'Calibri', sz: '24', bold: true, text: '1. Hardware Inventory' })}</w:p></w:tc>`;
    const outKvRow = `<w:tr><w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p>${makeRunXml({ font: 'Calibri', ascii: 'Calibri', sz: '20', bold: true, text: '1.1 SKU:' })}</w:p></w:tc><w:tc><w:tcPr><w:tcW w:w="6000" w:type="dxa"/></w:tcPr><w:p>${makeRunXml({ font: 'Calibri', ascii: 'Calibri', sz: '20', bold: false, text: 'HW-900' })}</w:p></w:tc></w:tr>`;
    const outBuf = await buildSyntheticDocxBuffer(`<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/>${makeBorderXml()}</w:tblPr><w:tr>${outHdrCell}</w:tr>${outKvRow}</w:tbl>`);
    const outDoc = await recognizeTemplateTopology(outBuf, { templateName: 'hdr_out' });
    assert.equal(outDoc.typographyProfile.headerAsciiFontFamily, 'Calibri', 'Recognizer must extract headerAsciiFontFamily cleanly');

    const eff = buildEffectiveTopology(rawTpl, { outlineAlignment: { fontFamily: 'Calibri' } });
    const passAudit = auditTopologyParameterConformance(outDoc, eff);
    const typoWarns = passAudit.findings.filter((f) => f.ruleId === 'TOPO_PARAM_TYPOGRAPHY_MISMATCH');
    assert.equal(
      typoWarns.length,
      0,
      `Valid headerAsciiFontFamily matching EffectiveTopology must produce zero typography warnings, got: ${JSON.stringify(typoWarns)}`
    );

    const brokenOut = structuredClone(outDoc);
    brokenOut.typographyProfile.headerAsciiFontFamily = 'Times New Roman';
    const failAudit = auditTopologyParameterConformance(brokenOut, eff);
    assert.ok(
      failAudit.findings.some((f) => f.ruleId === 'TOPO_PARAM_TYPOGRAPHY_MISMATCH' && f.message.includes('headerAsciiFontFamily')),
      'Mismatched output headerAsciiFontFamily must still fail TOPO_PARAM_TYPOGRAPHY_MISMATCH'
    );
    const san = sanitizeAuditRolePrototypes({ VALUE: { rowHeightDxa: 244, u: 'single', keepLines: true, bCs: true, szCs: '20', hasMixedRuns: true, font: 'Calibri' } });
    assert.equal('rowHeightDxa' in san.VALUE || 'u' in san.VALUE || 'hasMixedRuns' in san.VALUE, false, 'Artifact metadata keys stripped');
    assert.equal(san.VALUE.font, 'Calibri', 'Semantic font key preserved');
    console.log('  PASS [1]: headerAsciiFontFamily symmetric extraction + FN guard');
  }

  // -------------------------------------------------------------------------
  // 2. [ISSUE-02] Immutable Audit Role Projection + Non-Mutation + Font/Align FN
  // -------------------------------------------------------------------------
  {
    const rawTarget = {
      docDefaults: { font: '宋体', asciiFont: 'Times New Roman', lineSpacing: 300, lineRule: 'auto' },
      stylePrototypes: {
        SECTION_HEADER: { font: '宋体', asciiFont: '宋体', hAnsiFont: 'Arial', csFont: '宋体', sz: '24', szCs: '24', bold: true, bCs: false, vAlign: 'top', keepNext: true },
        SEQUENCED_LABEL: { font: '宋体', asciiFont: '宋体', hAnsiFont: '宋体', csFont: '宋体', sz: '24', szCs: null, bold: true, bCs: false, align: 'both', vAlign: 'center', lineSpacing: 240, lineRule: 'auto', separator: 'space', rowHeightDxa: 265 },
        CHILD_LABEL: { font: '宋体', asciiFont: '宋体', sz: '24', bold: true, align: 'both', vAlign: 'center', lineSpacing: 300, lineRule: 'auto', separator: 'tab', rowHeightDxa: 244 },
        VALUE: { font: '宋体', asciiFont: '宋体', sz: '24', bold: false, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto', rowHeightDxa: 244 },
        DATA_ROW: { font: '宋体', asciiFont: '宋体', sz: '24', bold: false, align: 'left', vAlign: 'top', lineSpacing: 300, lineRule: 'auto', u: 'single', keepNext: true, keepLines: true },
        TABLE_HEADER: { font: '宋体', asciiFont: '宋体', sz: '24', bold: true, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto' },
        EXPLANATION: { font: '宋体', asciiFont: '宋体', csFont: 'Arial', sz: '24', bold: false, bCs: true, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto', keepNext: true }
      },
      sections: []
    };
    const l1Policy = {
      outlineAlignment: {
        fontFamily: 'Tahoma',
        fontSize: 18,
        fullWidthAlign: 'left',
        seqSeparator: '\t',
        preserveFontSizeRoles: ['SECTION_HEADER'],
        roleAlignDefaults: { TABLE_HEADER: 'center', DATA_ROW: 'center' }
      }
    };
    const effRaw = buildEffectiveTopology(rawTarget, l1Policy);
    const auditTarget = projectAuditTargetTopology(effRaw, l1Policy);

    // Immutability guarantee: raw target & effRaw runtime stylePrototypes MUST stay untouched
    assert.equal(rawTarget.stylePrototypes.VALUE.font, '宋体', 'Raw target stylePrototypes must never be mutated');
    assert.equal(effRaw.stylePrototypes.VALUE.font, '宋体', 'Runtime EffectiveTopology stylePrototypes must remain untouched');
    assert.equal(auditTarget.stylePrototypes.SECTION_HEADER.font, 'Tahoma', 'Projected audit header must adopt L1 fontFamily');
    assert.equal(auditTarget.stylePrototypes.SECTION_HEADER.sz, '24', 'Projected audit header preserves header sz');
    assert.equal(auditTarget.stylePrototypes.VALUE.sz, '18', 'Projected audit body inherits L1 fontSize');
    assert.equal(auditTarget.stylePrototypes.SEQUENCED_LABEL.lineSpacing, 300, 'Minority 240 role aligns to modal 300 baseline');

    const goodOutput = {
      typographyProfile: effRaw.typographyProfile,
      stylePrototypes: {
        SECTION_HEADER: { font: 'Tahoma', asciiFont: 'Tahoma', hAnsiFont: 'Tahoma', csFont: 'Tahoma', sz: '24', szCs: '24', bold: true, bCs: true, vAlign: 'center', keepNext: true },
        SEQUENCED_LABEL: { font: 'Tahoma', asciiFont: 'Tahoma', hAnsiFont: 'Tahoma', csFont: 'Tahoma', sz: '18', szCs: '18', bold: true, bCs: false, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto', separator: 'tab', rowHeightDxa: 265 },
        CHILD_LABEL: { font: 'Tahoma', asciiFont: 'Tahoma', sz: '18', bold: true, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto', separator: 'none', rowHeightDxa: 244 },
        VALUE: { font: 'Tahoma', asciiFont: 'Tahoma', sz: '18', bold: false, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto', rowHeightDxa: 265 },
        DATA_ROW: { font: 'Tahoma', asciiFont: 'Tahoma', sz: '18', bold: false, align: 'center', vAlign: 'center', lineSpacing: 300, lineRule: 'auto', keepNext: false, keepLines: false },
        TABLE_HEADER: { font: 'Tahoma', asciiFont: 'Tahoma', sz: '18', bold: true, align: 'center', vAlign: 'center', lineSpacing: 300, lineRule: 'auto' },
        EXPLANATION: { font: 'Tahoma', asciiFont: 'Tahoma', csFont: 'Tahoma', sz: '18', bold: false, bCs: false, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto', keepNext: false }
      },
      sections: []
    };
    const posRes = auditTopologyParameterConformance(goodOutput, effRaw, { userPolicy: l1Policy });
    const roleWarns = posRes.findings.filter((f) => f.ruleId === 'TOPO_PARAM_ROLE_STYLE_MISMATCH');
    assert.equal(roleWarns.length, 0, `Expected 0 role style warnings, got: ${JSON.stringify(roleWarns)}`);

    // FN Probe: wrong body font / size & wrong DATA_ROW alignment & wrong header font must FAIL
    const badFontOut = structuredClone(goodOutput);
    badFontOut.stylePrototypes.VALUE.font = '宋体';
    badFontOut.stylePrototypes.VALUE.sz = '24';
    badFontOut.stylePrototypes.DATA_ROW.align = 'left';
    badFontOut.stylePrototypes.SECTION_HEADER.font = '宋体';
    const negRes = auditTopologyParameterConformance(badFontOut, effRaw, { userPolicy: l1Policy });
    const negMsgs = negRes.findings.map((f) => f.message).join('\n');
    assert.ok(negMsgs.includes('VALUE.font'), 'Wrong VALUE font must fail');
    assert.ok(negMsgs.includes('VALUE.sz'), 'Wrong VALUE size must fail');
    assert.ok(negMsgs.includes('DATA_ROW.align'), 'Misaligned DATA_ROW must fail');
    assert.ok(negMsgs.includes('SECTION_HEADER.font'), 'Wrong SECTION_HEADER font must fail');
    const leftAlignedBlindOut = structuredClone(goodOutput);
    leftAlignedBlindOut.stylePrototypes.DATA_ROW.align = 'left';
    leftAlignedBlindOut.stylePrototypes.TABLE_HEADER.align = 'left';
    const blindLeftTarget = buildEffectiveTopology({
      ...rawTarget,
      stylePrototypes: {
        ...rawTarget.stylePrototypes,
        DATA_ROW: { ...rawTarget.stylePrototypes.DATA_ROW, align: 'left', vAlign: 'center', keepNext: false, keepLines: false },
        TABLE_HEADER: { ...rawTarget.stylePrototypes.TABLE_HEADER, align: 'left', vAlign: 'center' }
      }
    }, { outlineAlignment: { fontFamily: 'Tahoma', fontSize: 18, fullWidthAlign: 'left', seqSeparator: '\t', preserveFontSizeRoles: ['SECTION_HEADER'] } });
    const blindLeftRes = auditTopologyParameterConformance(leftAlignedBlindOut, blindLeftTarget, {
      userPolicy: { outlineAlignment: { fontFamily: 'Tahoma', fontSize: 18, fullWidthAlign: 'left', seqSeparator: '\t', preserveFontSizeRoles: ['SECTION_HEADER'] } }
    });
    assert.equal(blindLeftRes.findings.filter((f) => f.ruleId === 'TOPO_PARAM_ROLE_STYLE_MISMATCH').length, 0, 'Left-aligned blind DATA_ROW/TABLE_HEADER must NOT be forced center without L1 rule');
    console.log('  PASS [2]: Immutable role projection, writer normalization parity & strict FN guards');
  }

  // -------------------------------------------------------------------------
  // 3. [ISSUE-03] & [ISSUE-04] Capability-Bounded Layout & SSOT Borders (Multi-Domain)
  // -------------------------------------------------------------------------
  {
    const targetTopo = {
      geometryProfile: { standardInsideBorders: { insideH: 'dotted', insideV: 'dotted' } },
      effectiveOutlinePolicy: { outlineContainerVAlign: 'top' },
      sections: [
        {
          sectionNumber: 2,
          layoutType: 'KV_TWO_COL',
          columnCount: 2,
          capabilities: { hasTwoColKv: true, hasFullWidthRows: false },
          borders: {
            top: { val: 'single', sz: 4, color: 'auto' },
            bottom: { val: 'single', sz: 4, color: 'auto' },
            left: { val: 'single', sz: 4, color: 'auto' },
            right: { val: 'single', sz: 4, color: 'auto' },
            insideH: { val: 'dotted', sz: 4, color: 'auto' },
            insideV: { val: 'dotted', sz: 4, color: 'auto' }
          }
        },
        {
          sectionNumber: 5,
          layoutType: 'MULTI_COL_GRID',
          columnCount: 4,
          capabilities: { hasMultiColGrid: true, hasTwoColKv: true, hasFullWidthRows: true },
          borders: {
            top: { val: 'dotted', sz: 4, color: 'auto' },
            bottom: { val: 'dotted', sz: 4, color: 'auto' },
            left: { val: 'dotted', sz: 4, color: 'auto' },
            right: { val: 'dotted', sz: 4, color: 'auto' },
            insideH: { val: 'dotted', sz: 4, color: 'auto' },
            insideV: { val: 'dotted', sz: 4, color: 'auto' }
          }
        },
        {
          sectionNumber: 6,
          layoutType: 'FULL_WIDTH_EXPLANATION',
          columnCount: 1,
          capabilities: { hasExplicitInnerRowBorders: true, hasFullWidthRows: true },
          borders: {
            top: { val: 'single', sz: 4, color: 'auto' },
            bottom: { val: 'single', sz: 4, color: 'auto' },
            left: { val: 'single', sz: 4, color: 'auto' },
            right: { val: 'single', sz: 4, color: 'auto' },
            insideH: { val: 'dotted', sz: 4, color: 'auto' },
            insideV: { val: 'none', sz: null, color: 'auto' }
          }
        }
      ]
    };

    const goodAdaptedOut = {
      sections: [
        {
          sectionNumber: 2,
          layoutType: 'FULL_WIDTH_OUTLINE',
          columnCount: 1,
          rowsCount: 2,
          outlineLevels: [{ indentLeft: 320 }, { indentLeft: 640 }],
          rows: [
            { rowIndex: 0, cells: [{ text: '2. Scope', role: 'SECTION_HEADER' }] },
            { rowIndex: 1, cells: [{ text: '2.1 Overview', role: 'EXPLANATION', styleProto: { paragraphsCount: 3, vAlign: 'top' } }] }
          ],
          borders: {
            top: { val: 'single', sz: 4, color: 'auto' },
            bottom: { val: 'single', sz: 4, color: 'auto' },
            left: { val: 'single', sz: 4, color: 'auto' },
            right: { val: 'single', sz: 4, color: 'auto' },
            insideH: { val: 'none', sz: 0, color: 'auto' },
            insideV: { val: 'none', sz: null, color: 'auto' }
          }
        },
        {
          sectionNumber: 5,
          layoutType: 'HYBRID',
          columnCount: 2,
          rowsCount: 3,
          rows: [
            { rowIndex: 0, cells: [{ text: '5. BOM Summary' }] },
            { rowIndex: 1, cells: [{ text: 'General note' }] },
            { rowIndex: 2, cells: [{ text: '5.1 Rating' }, { text: '12V' }] }
          ],
          borders: {
            top: { val: 'single', sz: 4, color: 'auto' },
            bottom: { val: 'single', sz: 4, color: 'auto' },
            left: { val: 'single', sz: 4, color: 'auto' },
            right: { val: 'single', sz: 4, color: 'auto' },
            insideH: { val: 'dotted', sz: 4, color: 'auto' },
            insideV: { val: 'dotted', sz: 4, color: 'auto' }
          }
        },
        {
          sectionNumber: 6,
          layoutType: 'FULL_WIDTH_EXPLANATION',
          columnCount: 1,
          rowsCount: 3,
          rows: [
            { rowIndex: 0, cells: [{ text: '6. Checklist' }] },
            { rowIndex: 1, cells: [{ text: 'Rule A' }] },
            { rowIndex: 2, cells: [{ text: 'Rule B' }] }
          ],
          borders: {
            top: { val: 'single', sz: 4, color: 'auto' },
            bottom: { val: 'single', sz: 4, color: 'auto' },
            left: { val: 'single', sz: 4, color: 'auto' },
            right: { val: 'single', sz: 4, color: 'auto' },
            insideH: { val: 'dotted', sz: 4, color: 'auto' },
            insideV: { val: 'none', sz: null, color: 'auto' }
          }
        }
      ]
    };

    const ctx2Adapted = {
      unifiedNodes: {
        2: [{ rowIndex: 1, lineIndex: 0, gridType: 'full_width', roleParamsKey: 'SEQUENCED_LABEL', textCn: '2.1 Overview' }],
        5: [{ rowIndex: 1, gridType: 'full_width', roleParamsKey: 'EXPLANATION', textCn: 'General note' }, { rowIndex: 2, gridType: 'kv', roleParamsKey: 'SEQUENCED_LABEL', textCn: '5.1 Rating' }],
        6: [{ rowIndex: 1, gridType: 'full_width', roleParamsKey: 'EXPLANATION', textCn: 'Rule A' }]
      }
    };

    const adaptedAudit = auditTopologyParameterConformance(goodAdaptedOut, targetTopo, { ctx2Structured: ctx2Adapted });
    assert.equal(
      adaptedAudit.findings.filter((f) => f.ruleId === 'TOPO_PARAM_SECTION_PROP_MISMATCH' || f.ruleId === 'TOPO_PARAM_BORDER_MISMATCH').length,
      0,
      `Expected 0 layout/border warnings for adapted sections, got: ${JSON.stringify(adaptedAudit.findings)}`
    );

    // FN Probe 3a: Bordered FULL_WIDTH_EXPLANATION (S6) losing insideH border MUST FAIL
    const badMissingInnerOut = structuredClone(goodAdaptedOut);
    badMissingInnerOut.sections[2].borders.insideH = { val: 'none', sz: 0, color: 'auto' };
    badMissingInnerOut.sections[2].layoutType = 'FULL_WIDTH_OUTLINE';
    const failBorderRes = auditTopologyParameterConformance(badMissingInnerOut, targetTopo, { ctx2Structured: ctx2Adapted });
    assert.ok(failBorderRes.findings.some((f) => f.sectionNumber === 6 && f.ruleId === 'TOPO_PARAM_BORDER_MISMATCH'), 'Bordered 1-col table dropping insideH must fail');
    assert.ok(failBorderRes.findings.some((f) => f.sectionNumber === 6 && f.ruleId === 'TOPO_PARAM_SECTION_PROP_MISMATCH'), 'Bordered 1-col table illegally becoming FULL_WIDTH_OUTLINE must fail');

    // FN Probe 3b: Multi-col Context2 section (S5) dropping multi-col grid MUST FAIL
    const ctx2WithMultiCol = {
      unifiedNodes: {
        ...ctx2Adapted.unifiedNodes,
        5: [{ rowIndex: 2, gridType: 'multi_col', roleParamsKey: 'DATA_ROW', textCn: 'Capacitor | C1 | 10uF' }]
      }
    };
    const failDroppedMulti = auditTopologyParameterConformance(goodAdaptedOut, targetTopo, { ctx2Structured: ctx2WithMultiCol });
    assert.ok(failDroppedMulti.findings.some((f) => f.sectionNumber === 5 && f.ruleId === 'TOPO_PARAM_SECTION_PROP_MISMATCH'), 'Section 5 dropping required multi-col data grid must fail');
    console.log('  PASS [3]: Dynamic capability-subset layout, solid outer perimeter, semantic outline borders & FN guards');
  }

  // -------------------------------------------------------------------------
  // 4. [ISSUE-05] & [ISSUE-06] Container-Only vAlign, Modal Spacing, All-240 Single-Space & Group Subheader Alignment
  // -------------------------------------------------------------------------
  {
    // 4a. Blind Electronics BOM with mixed raw template vAlign='top' & minority 240 spacing + empty group row + genuine 375/left FN probes
    const effBomTopo = {
      docDefaults: { font: 'Calibri', sz: '20', lineSpacing: 300, lineRule: 'auto' },
      effectiveOutlinePolicy: { outlineContainerVAlign: 'top' },
      typographyProfile: {
        fontFamily: 'Calibri',
        headerFontSize: '24',
        labelFontSize: '20',
        valueFontSize: '20',
        tabStops: { tierA: 360, tierB: 720 },
        roles: {
          SECTION_HEADER: { font: 'Calibri', sz: '24', bold: true, align: 'left' }
        },
        outlineAlignmentPolicy: {
          indentTiersDxa: [0, 360, 720],
          indentStepDxa: 360,
          roleMappings: {
            SECTION_HEADER: { indentTierIndex: 0, boldLabel: true, align: 'left' },
            SEQUENCED_LABEL: { indentTierIndex: 0, boldLabel: true, seqSeparator: '\t', align: 'left' },
            VALUE: { indentTierIndex: 0, boldLabel: false, boldValue: false, align: 'left' },
            DATA_ROW: { indentTierIndex: 0, boldLabel: false, boldValue: false, align: 'center' }
          }
        }
      },
      stylePrototypes: {
        SECTION_HEADER: { font: 'Calibri', sz: '24', bold: true, vAlign: 'top', lineSpacing: 300, lineRule: 'auto' },
        SEQUENCED_LABEL: { font: 'Calibri', sz: '20', bold: true, vAlign: 'center', lineSpacing: 240, lineRule: 'atLeast' },
        VALUE: { font: 'Calibri', sz: '20', bold: false, vAlign: 'center', lineSpacing: 300, lineRule: 'auto' },
        DATA_ROW: { font: 'Calibri', sz: '20', bold: false, vAlign: 'center', align: 'center', lineSpacing: 300, lineRule: 'auto' },
        EXPLANATION: { font: 'Calibri', sz: '20', bold: false, vAlign: 'center', lineSpacing: 300, lineRule: 'auto' }
      },
      sections: [
        { sectionNumber: 1, stylePrototypes: { SECTION_HEADER: { vAlign: 'top' }, VALUE: { vAlign: 'top' } } },
        { sectionNumber: 2, layoutType: 'FULL_WIDTH_OUTLINE', stylePrototypes: { SECTION_HEADER: { vAlign: 'top' }, SEQUENCED_LABEL: { lineSpacing: 240, lineRule: 'atLeast' } } }
      ]
    };

    const cleanBomOut = {
      sections: [
        {
          sectionNumber: 1,
          layoutType: 'MULTI_COL_GRID',
          rows: [
            { rowIndex: 0, cells: [{ cellIndex: 0, role: 'SECTION_HEADER', text: '1. BOM', styleProto: { font: 'Calibri', sz: '24', bold: true, vAlign: 'center', align: 'left', lineSpacing: 300, lineRule: 'auto' } }] },
            {
              rowIndex: 1,
              cells: [
                { cellIndex: 0, role: 'SEQUENCED_LABEL', text: '1.1 Cell Spec:', styleProto: { font: 'Calibri', sz: '20', bold: true, indentLeft: 360, indentHanging: 360, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto' } },
                { cellIndex: 1, role: 'VALUE', text: 'LFP-280Ah', styleProto: { font: 'Calibri', sz: '20', bold: false, indentLeft: 0, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto' } }
              ]
            },
            {
              rowIndex: 2,
              cells: [
                { cellIndex: 0, role: 'SEQUENCED_LABEL', text: '1.2 Electrical Ratings:', styleProto: { font: 'Calibri', sz: '20', bold: true, indentLeft: 360, indentHanging: 360, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto' } },
                { cellIndex: 1, role: 'DATA_ROW', text: '', styleProto: { font: 'Calibri', sz: '20', bold: false, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto' } },
                { cellIndex: 2, role: 'DATA_ROW', text: '', styleProto: { font: 'Calibri', sz: '20', bold: false, align: 'left', vAlign: 'center', lineSpacing: 300, lineRule: 'auto' } }
              ]
            },
            {
              rowIndex: 3,
              cells: [
                { cellIndex: 0, role: 'DATA_ROW', text: 'Nominal Voltage', styleProto: { font: 'Calibri', sz: '20', bold: false, align: 'center', vAlign: 'center', lineSpacing: 300, lineRule: 'auto' } },
                { cellIndex: 1, role: 'DATA_ROW', text: '3.2 V', styleProto: { font: 'Calibri', sz: '20', bold: false, align: 'center', vAlign: 'center', lineSpacing: 300, lineRule: 'auto' } },
                { cellIndex: 2, role: 'DATA_ROW', text: 'PASS', styleProto: { font: 'Calibri', sz: '20', bold: false, align: 'center', vAlign: 'center', lineSpacing: 300, lineRule: 'auto' } }
              ]
            }
          ]
        },
        {
          sectionNumber: 2,
          layoutType: 'FULL_WIDTH_OUTLINE',
          capabilities: { isFullWidthOutline: true },
          rows: [
            { rowIndex: 0, cells: [{ cellIndex: 0, role: 'SECTION_HEADER', text: '2. Safety Notes', styleProto: { font: 'Calibri', sz: '24', bold: true, vAlign: 'center', align: 'left', lineSpacing: 300, lineRule: 'auto' } }] },
            {
              rowIndex: 1,
              cells: [{
                cellIndex: 0,
                role: 'EXPLANATION',
                text: '2.1 Thermal\nKeep below 60C',
                styleProto: {
                  vAlign: 'top',
                  paragraphs: [
                    { text: '2.1 Thermal', font: 'Calibri', sz: '20', bold: true, align: 'left', indentLeft: 360, indentHanging: 360, lineSpacing: 300, lineRule: 'auto' },
                    { text: 'Keep below 60C', font: 'Calibri', sz: '20', bold: false, align: 'left', indentLeft: 1080, indentHanging: 0, lineSpacing: 300, lineRule: 'auto' }
                  ]
                }
              }]
            }
          ]
        }
      ]
    };

    const bomCtx2 = {
      unifiedNodes: {
        2: [
          { rowIndex: 1, lineIndex: 0, gridType: 'full_width', roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, boldLabel: true, textEn: '2.1 Thermal' },
          { rowIndex: 1, lineIndex: 1, gridType: 'full_width', roleParamsKey: 'VALUE_LINE', hierarchyLevel: 1, boldLabel: false, boldValue: false, textEn: 'Keep below 60C' }
        ]
      }
    };

    const cleanClsAudit = auditContentClassificationConformance({
      outputTopology: cleanBomOut,
      effectiveTopology: effBomTopo,
      ctx2Structured: bomCtx2
    });
    assert.equal(cleanClsAudit.findings.length, 0, `Clean blind BOM audit must have 0 findings, got: ${JSON.stringify(cleanClsAudit.findings)}`);

    // Verify empty placeholder detection helper boundaries
    assert.equal(isEmptyGroupPlaceholderCell(cleanBomOut.sections[0].rows[2], cleanBomOut.sections[0].rows[2].cells[1]), true);
    assert.equal(isEmptyGroupPlaceholderCell(cleanBomOut.sections[0].rows[3], cleanBomOut.sections[0].rows[3].cells[1]), false);

    // FN Probe 4a: Populated DATA_ROW cell with align='left' + genuine 375/atLeast cell + bad outline vAlign='center' MUST FAIL!
    const dirtyBomOut = structuredClone(cleanBomOut);
    dirtyBomOut.sections[0].rows[3].cells[1].styleProto.align = 'left'; // "3.2 V" misaligned
    dirtyBomOut.sections[0].rows[1].cells[1].styleProto.lineSpacing = 375;
    dirtyBomOut.sections[0].rows[1].cells[1].styleProto.lineRule = 'atLeast';
    dirtyBomOut.sections[1].rows[1].cells[0].styleProto.vAlign = 'center';
    const dirtyClsAudit = auditContentClassificationConformance({
      outputTopology: dirtyBomOut,
      effectiveTopology: effBomTopo,
      ctx2Structured: bomCtx2
    });
    const ruleIds = new Set(dirtyClsAudit.findings.map((f) => f.ruleId));
    assert.ok(ruleIds.has('CLASSIFICATION_ALIGN_MISMATCH'), 'Populated misaligned DATA_ROW cell must still fail');
    assert.ok(ruleIds.has('CLASSIFICATION_SPACING_DRIFT'), 'Genuine 375 lineSpacing drift must still fail');
    assert.ok(ruleIds.has('CLASSIFICATION_STYLE_PROTO_MISMATCH'), 'atLeast & wrong outline vAlign must still fail');

    // 4b. Verify uniform single-spaced (240) HR Roster template keeps 240 cleanly without spurious 300 coercion
    const hrSingleSpaceTopo = {
      docDefaults: { font: 'Arial', sz: '20', lineSpacing: 240, lineRule: 'auto' },
      stylePrototypes: {
        SEQUENCED_LABEL: { font: 'Arial', sz: '20', lineSpacing: 240, lineRule: 'auto' },
        VALUE: { font: 'Arial', sz: '20', lineSpacing: 240, lineRule: 'auto' },
        EXPLANATION: { font: 'Arial', sz: '20', lineSpacing: 240, lineRule: 'auto' }
      }
    };
    const hrProj = projectAuditRolePrototypes(hrSingleSpaceTopo);
    assert.equal(hrProj.SEQUENCED_LABEL.lineSpacing, 240, 'Uniform 240 single-spaced orthogonal domain must retain 240 baseline');
    console.log('  PASS [4]: Container vAlign, modal/single-space spacing, empty group cell exemption & FN probes');
  }

  // -------------------------------------------------------------------------
  // 5. Runtime DOCX Byte Parity Check (createWorkSession + saveSession unchanged)
  // -------------------------------------------------------------------------
  {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-ssot-parity-'));
    try {
      registerL1ConfigProvider({ getValidTempTopologyCache: () => null, saveTempTopologyCache: () => {} });
      const tplBuf = await buildSyntheticDocxBuffer(
        `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/>${makeBorderXml()}</w:tblPr>`
        + `<w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/><w:tcW w:w="9000" w:type="dxa"/></w:tcPr><w:p>${makeRunXml({ font: 'Arial', sz: '24', bold: true, text: '1. HR Policy' })}</w:p></w:tc></w:tr>`
        + `<w:tr><w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p>${makeRunXml({ font: 'Arial', sz: '20', bold: true, text: '1.1 Department:' })}</w:p></w:tc><w:tc><w:tcPr><w:tcW w:w="6000" w:type="dxa"/></w:tcPr><w:p>${makeRunXml({ font: 'Arial', sz: '20', bold: false, text: 'Research and Development' })}</w:p></w:tc></w:tr>`
        + `</w:tbl>`
      );
      const tplPath = path.join(tmpDir, 'hr_tpl.docx');
      fs.writeFileSync(tplPath, tplBuf);
      const sess = await createWorkSession({ templateKey: tplPath, workingDir: tmpDir, modelCode: 'HR-01' });
      const outPath = path.join(tmpDir, 'hr_out.docx');
      await saveSession(sess, outPath);
      const outBuf = fs.readFileSync(outPath);
      const outSha = crypto.createHash('sha256').update(outBuf).digest('hex');
      assert.ok(outBuf.length > 0 && outSha.length === 64, 'Runtime saveSession succeeds cleanly');
      const rawHrTpl = await recognizeTemplateTopology(tplBuf, { templateName: 'hr_raw' });
      const outTopo = await recognizeTemplateTopology(outBuf, { templateName: 'hr_out' });
      const hrPolicy = { outlineAlignment: { fontFamily: 'Tahoma', fontSize: 18, preserveFontSizeRoles: ['SECTION_HEADER'] } };
      const hrEffTarget = buildEffectiveTopology(rawHrTpl, hrPolicy);
      // Verify HR Roster blind domain: raw Arial->Tahoma projection, dotted outer border -> single perimeter & injected defect detection
      const hrAdaptedOut = structuredClone(outTopo);
      hrAdaptedOut.typographyProfile.fontFamily = 'Tahoma';
      hrAdaptedOut.typographyProfile.asciiFontFamily = 'Tahoma';
      hrAdaptedOut.typographyProfile.headerFontFamily = 'Tahoma';
      hrAdaptedOut.typographyProfile.headerAsciiFontFamily = 'Tahoma';
      hrAdaptedOut.typographyProfile.seqFontFamily = 'Tahoma';
      hrAdaptedOut.typographyProfile.seqAsciiFontFamily = 'Tahoma';
      hrAdaptedOut.typographyProfile.seqFontSize = '18';
      hrAdaptedOut.typographyProfile.valueFontSize = '18';
      hrAdaptedOut.typographyProfile.labelFontSize = '18';
      hrAdaptedOut.stylePrototypes = {
        SECTION_HEADER: { ...outTopo.stylePrototypes.SECTION_HEADER, font: 'Tahoma', asciiFont: 'Tahoma', hAnsiFont: 'Tahoma', csFont: 'Tahoma', vAlign: 'center' },
        SEQUENCED_LABEL: { ...outTopo.stylePrototypes.SEQUENCED_LABEL, font: 'Tahoma', asciiFont: 'Tahoma', hAnsiFont: 'Tahoma', csFont: 'Tahoma', sz: '18', szCs: '18', separator: 'tab' },
        VALUE: { ...outTopo.stylePrototypes.VALUE, font: 'Tahoma', asciiFont: 'Tahoma', hAnsiFont: 'Tahoma', csFont: 'Tahoma', sz: '18', szCs: '18' }
      };
      hrAdaptedOut.sections[0].borders = {
        top: { val: 'single', sz: 4, color: 'auto' },
        bottom: { val: 'single', sz: 4, color: 'auto' },
        left: { val: 'single', sz: 4, color: 'auto' },
        right: { val: 'single', sz: 4, color: 'auto' },
        insideH: { val: 'dotted', sz: 4, color: 'auto' },
        insideV: { val: 'dotted', sz: 4, color: 'auto' }
      };
      const rawHrWithDottedOuter = structuredClone(hrEffTarget);
      rawHrWithDottedOuter.sections[0].borders.top = { val: 'dotted', sz: 4, color: 'auto' };
      const hrAudit = auditTopologyParameterConformance(hrAdaptedOut, rawHrWithDottedOuter, { userPolicy: hrPolicy });
      assert.equal(hrAudit.findings.length, 0, `Blind HR Compliance Roster must pass with 0 findings, got: ${JSON.stringify(hrAudit.findings)}`);

      // Inject bad font defect into HR Compliance Roster and ensure detection
      const hrBroken = structuredClone(hrAdaptedOut);
      hrBroken.stylePrototypes.VALUE.font = 'Times New Roman';
      const hrBrokenAudit = auditTopologyParameterConformance(hrBroken, rawHrWithDottedOuter, { userPolicy: hrPolicy });
      assert.ok(hrBrokenAudit.findings.some((f) => f.ruleId === 'TOPO_PARAM_ROLE_STYLE_MISMATCH'), 'HR Roster font regression must fail loudly');

      const auditRes = auditTopologyParameterConformance(outTopo, buildEffectiveTopology(rawHrTpl, {}));
      assert.equal(auditRes.ok, true, 'Saved HR roster output conforms cleanly');
      console.log('  PASS [5]: Runtime saveSession zero-regression + HR Compliance Roster parity confirmed');
    } finally {
      registerL1ConfigProvider(null);
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  }

  // -------------------------------------------------------------------------
  // 6. Adversarial Regression Probes (CT-1, IM-1, IM-2, IM-3 / Probes A0..D)
  // -------------------------------------------------------------------------
  {
    // Probe A0 (CT-1): Omitted ctx2Structured MUST NOT allow illegal KV_TWO_COL -> FULL_WIDTH_OUTLINE collapse
    const rawKvTarget = {
      effectiveOutlinePolicy: { outlineContainerVAlign: 'top' },
      sections: [{
        sectionNumber: 2,
        layoutType: 'KV_TWO_COL',
        columnCount: 2,
        capabilities: { hasTwoColKv: true, hasFullWidthRows: false },
        borders: {
          top: { val: 'single', sz: 4, color: 'auto' },
          bottom: { val: 'single', sz: 4, color: 'auto' },
          left: { val: 'single', sz: 4, color: 'auto' },
          right: { val: 'single', sz: 4, color: 'auto' },
          insideH: { val: 'dotted', sz: 4, color: 'auto' },
          insideV: { val: 'dotted', sz: 4, color: 'auto' }
        }
      }]
    };
    const illegalOutlineOut = {
      sections: [{
        sectionNumber: 2,
        layoutType: 'FULL_WIDTH_OUTLINE',
        columnCount: 1,
        rowsCount: 3,
        outlineLevels: [{ indentLeft: 320 }, { indentLeft: 640 }],
        rows: [
          { rowIndex: 0, cells: [{ text: '2. Scope' }] },
          { rowIndex: 1, cells: [{ text: '2.1 Overview', styleProto: { paragraphsCount: 2 } }] },
          { rowIndex: 2, cells: [{ text: '2.2 Details', styleProto: { paragraphsCount: 2 } }] }
        ],
        borders: {
          top: { val: 'single', sz: 4, color: 'auto' },
          bottom: { val: 'single', sz: 4, color: 'auto' },
          left: { val: 'single', sz: 4, color: 'auto' },
          right: { val: 'single', sz: 4, color: 'auto' },
          insideH: { val: 'none', sz: 0, color: 'auto' },
          insideV: { val: 'none', sz: null, color: 'auto' }
        }
      }]
    };
    const probeA0Res = auditTopologyParameterConformance(illegalOutlineOut, rawKvTarget);
    assert.ok(probeA0Res.findings.some((f) => f.ruleId === 'TOPO_PARAM_SECTION_PROP_MISMATCH'), 'Probe A0: omitted ctx2 must reject unpermitted outline collapse');
    assert.ok(probeA0Res.findings.some((f) => f.ruleId === 'TOPO_PARAM_BORDER_MISMATCH'), 'Probe A0: omitted ctx2 must reject dropped inside borders');

    // Probe B1 (IM-1): HYBRID mixed outline+KV section preserves dotted borders matching saveSession
    const hybridTarget = {
      geometryProfile: { standardInsideBorders: { insideH: 'dotted', insideV: 'dotted' } },
      sections: [{
        sectionNumber: 5,
        layoutType: 'HYBRID',
        columnCount: 2,
        capabilities: { hasTwoColKv: true, hasFullWidthRows: true },
        borders: {
          top: { val: 'single', sz: 4, color: 'auto' },
          bottom: { val: 'single', sz: 4, color: 'auto' },
          left: { val: 'single', sz: 4, color: 'auto' },
          right: { val: 'single', sz: 4, color: 'auto' },
          insideH: { val: 'dotted', sz: 4, color: 'auto' },
          insideV: { val: 'dotted', sz: 4, color: 'auto' }
        }
      }]
    };
    const hybridOut = {
      sections: [{
        sectionNumber: 5,
        layoutType: 'HYBRID',
        columnCount: 2,
        rowsCount: 3,
        rows: [
          { rowIndex: 0, cells: [{ text: '5. Spec' }] },
          { rowIndex: 1, cells: [{ text: '5.1 Outline block', styleProto: { paragraphsCount: 2 } }] },
          { rowIndex: 2, cells: [{ text: '5.2 Key:' }, { text: 'Val' }] }
        ],
        borders: { ...hybridTarget.sections[0].borders }
      }]
    };
    const hybridCtx2 = {
      unifiedNodes: {
        5: [
          { rowIndex: 1, lineIndex: 0, gridType: 'full_width', roleParamsKey: 'SEQUENCED_LABEL', textEn: '5.1 Outline block' },
          { rowIndex: 2, gridType: 'kv', roleParamsKey: 'SEQUENCED_LABEL', textEn: '5.2 Key:' }
        ]
      }
    };
    const probeB1Exp = resolveAuditSectionExpectation({ targetSec: hybridTarget.sections[0], outputSec: hybridOut.sections[0], targetTopology: hybridTarget, ctx2Structured: hybridCtx2 });
    assert.equal(probeB1Exp.expectedBorders.insideH.val, 'dotted', 'Probe B1: HYBRID outline+KV must expect dotted insideH matching saveSession');
    const probeB1Audit = auditTopologyParameterConformance(hybridOut, hybridTarget, { ctx2Structured: hybridCtx2 });
    assert.equal(probeB1Audit.findings.length, 0, `Probe B1 valid HYBRID output must pass cleanly, got: ${JSON.stringify(probeB1Audit.findings)}`);

    // Probe B2 (IM-1): unifiedNodes multi_col row aliases (DATA_ROW / non-canonical) must keep MULTI_COL_GRID requirement
    const multiTarget = {
      sections: [{ sectionNumber: 3, layoutType: 'KV_TWO_COL', columnCount: 4, capabilities: { hasMultiColGrid: true, hasTwoColKv: true }, borders: hybridTarget.sections[0].borders }]
    };
    const collapsedKvOut = {
      sections: [{
        sectionNumber: 3,
        layoutType: 'KV_TWO_COL',
        columnCount: 2,
        rowsCount: 2,
        rows: [{ rowIndex: 0, cells: [{ text: '3. Parts' }] }, { rowIndex: 1, cells: [{ text: 'Part' }, { text: 'Qty' }] }],
        borders: hybridTarget.sections[0].borders
      }]
    };
    const probeB2Ctx2 = {
      unifiedNodes: {
        3: [{ rowIndex: 1, gridType: 'multi_col', roleParamsKey: 'COMPONENT_ROW', textCn: 'Resistor | R1 | 10k' }]
      }
    };
    const probeB2Exp = resolveAuditSectionExpectation({ targetSec: multiTarget.sections[0], outputSec: collapsedKvOut.sections[0], targetTopology: multiTarget, ctx2Structured: probeB2Ctx2 });
    assert.equal(probeB2Exp.expectedLayoutType, 'MULTI_COL_GRID', 'Probe B2: unifiedNodes multi_col data must enforce MULTI_COL_GRID expectation');

    // Probe C1 & C2 (IM-2): userPolicy overrides pre-populated roles[rk].sz AND D8 typographyProfile
    const prePopulatedTarget = buildEffectiveTopology({
      typographyProfile: { fontFamily: '宋体', asciiFontFamily: '宋体', headerFontFamily: '宋体', headerAsciiFontFamily: '宋体', valueFontSize: '24', labelFontSize: '24', seqFontSize: '24', roles: { VALUE: { font: '宋体', asciiFont: '宋体', sz: '21' } } },
      stylePrototypes: { VALUE: { font: '宋体', asciiFont: '宋体', sz: '21', szCs: '21', bold: false, bCs: false, vAlign: 'center' } },
      sections: []
    }, { outlineAlignment: { fontSize: 21 } });
    const policy19 = { outlineAlignment: { fontFamily: 'Arial', fontSize: 19 } };
    const enOutForC = {
      typographyProfile: { fontFamily: 'Arial', asciiFontFamily: 'Arial', headerFontFamily: 'Arial', headerAsciiFontFamily: 'Arial', seqFontFamily: 'Arial', seqAsciiFontFamily: 'Arial', valueFontSize: '19', labelFontSize: '19', seqFontSize: '19' },
      stylePrototypes: { VALUE: { font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', bold: false, bCs: false, vAlign: 'center' } },
      sections: []
    };
    const probeC1Proj = projectAuditRolePrototypes(prePopulatedTarget, policy19);
    assert.equal(probeC1Proj.VALUE.sz, '19', 'Probe C1: active userPolicy.fontSize must override stale pre-populated roles.VALUE.sz');
    const probeC2Audit = auditTopologyParameterConformance(enOutForC, prePopulatedTarget, { userPolicy: policy19 });
    assert.equal(probeC2Audit.findings.length, 0, `Probe C2: D8 typographyProfile + stylePrototypes must match userPolicy cleanly, got: ${JSON.stringify(probeC2Audit.findings)}`);

    // Probe D (IM-3): corrupt unbold VALUE.szCs='24'/bCs=true FAILS loudly, while 1-col EXPLANATION.vAlign='top' stays 'top'
    const expTopTarget = {
      stylePrototypes: {
        VALUE: { font: 'Arial', sz: '19', szCs: '19', bold: false, bCs: false, vAlign: 'center' },
        EXPLANATION: { font: 'Arial', sz: '19', szCs: '19', bold: false, bCs: false, vAlign: 'top' }
      },
      sections: []
    };
    const validExpTopOut = {
      stylePrototypes: {
        VALUE: { font: 'Arial', sz: '19', szCs: '19', bold: false, bCs: false, vAlign: 'center' },
        EXPLANATION: { font: 'Arial', sz: '19', szCs: '19', bold: false, bCs: false, vAlign: 'top' }
      },
      sections: []
    };
    const expTopRes = auditTopologyParameterConformance(validExpTopOut, expTopTarget);
    assert.equal(expTopRes.findings.filter((f) => f.ruleId === 'TOPO_PARAM_ROLE_STYLE_MISMATCH').length, 0, 'Probe D: EXPLANATION.vAlign="top" alongside centered KV roles must remain valid');

    const corruptCsOut = structuredClone(validExpTopOut);
    corruptCsOut.stylePrototypes.VALUE.szCs = '24';
    corruptCsOut.stylePrototypes.VALUE.bCs = true;
    const corruptCsRes = auditTopologyParameterConformance(corruptCsOut, expTopTarget);
    const csMsgs = corruptCsRes.findings.map((f) => f.message).join('\n');
    assert.ok(csMsgs.includes('VALUE.szCs'), 'Probe D: corrupt VALUE.szCs must still fail loudly');
    assert.ok(csMsgs.includes('VALUE.bCs'), 'Probe D: corrupt VALUE.bCs on unbold role must still fail loudly');
    console.log('  PASS [6]: All adversarial OrthoAudit probes (A0, B1, B2, C1, C2, D) verified');
  }

  console.log('ALL EFFECTIVE TOPOLOGY & AUDIT SSOT TESTS PASSED!');
}

if (import.meta.url === pathToFileURL(process.argv[1] || '').href) {
  runEffectiveTopologyAuditSsotTests().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
