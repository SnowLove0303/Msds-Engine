import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import { applyGlobalTypographyProjection, bindEntityPresetToDocument } from '../src/universal-editor-primitives.js';
import { recognizeTemplateTopology } from '../src/template-topology-recognizer.js';
import { loadDocx, transferDrawingToCell } from '../src/ooxml-io.js';
import {
  runUniversalDeliverableAudit,
  produceStandardDeliverables,
  registerOrchestratorL1Provider
} from '../src/production-orchestrator.js';
import * as userConfigDb from '../src/user-config-db.js';
import { getPdfCapability } from '../src/pdf-converter.js';
import {
  loadLegalInvariantsOracle,
  inspectContext2Artifacts,
  discoverDeliverablesInDir,
  verifyThreeTaskVerdictConsistency,
  verifyAuditEvidenceChain
} from '../src/audit/four-layer-content-audit.js';
import {
  auditTopologyParameterConformance,
  auditContentClassificationConformance,
  auditStructureAndLayoutHealth,
  auditDeliverableFingerprintsAndRoles,
  auditPdfDeliverables,
  auditDocxFilesWithTopology
} from '../src/universal-mechanical-audit.js';
import { estimateTopologyRowVisualLines } from '../src/topology-pagination-primitives.js';
import { verifyBilingualSentenceFidelity, auditBilingualSegmentFidelity, closeProseTerminalPunctuation, resolveTranslationWithPriority } from '../src/context-universal-governor.js';
import { buildNineLayerTopologyAudit } from '../src/audit/nine-layer-topology-audit.js';
import { checkExportGate, buildReviewBundle, ReviewSession, Annotation } from '../src/annotation-engine.js';
import { splitEnglishSentences, verifySentenceCountFidelity } from '../src/sentence-translator.js';
import { classifyAuditMarkdownLine, findMatchingOracleInvariant } from '../src/audit/oracle-matcher.js';
import { resolveDocumentMultiColTabStopDxa } from '../src/topology-classification-schema.js';
import { refreshValidationAfterRestructure, materializeRestructuredRowItems } from '../src/context2-row-restructure.js';
import { buildStructuredSectionRows } from '../src/governance/structured-context-rows.js';
import { synthesizeMissingLocalSlot } from '../src/local-slot-synthesizer.js';

const DOMAIN_PACK = JSON.parse(fs.readFileSync(path.resolve('src/packs/msds-chemical-domain-pack.json'), 'utf8'));

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const R_NS = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';

async function buildSyntheticDocxBuffer(bodyXml) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  <Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>
</Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
</Relationships>`);
  zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>`);
  zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="${W_NS}">
  <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:eastAsia="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults>
</w:styles>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="${W_NS}" xmlns:r="${R_NS}">
  <w:body>
    ${bodyXml}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>
  </w:body>
</w:document>`);
  return await zip.generateAsync({ type: 'nodebuffer' });
}

async function run() {
  console.log('=== [TEST] Batch 1 Fail-Closed & Runtime Resilience Verification ===');

  // 1. [ISSUE-01] applyGlobalTypographyProjection handles multi-col header row without secHeaderToken ReferenceError
  {
    const buf = await buildSyntheticDocxBuffer(`
      <w:tbl>
        <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
        <w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>
        <w:tr><w:tc><w:tcPr><w:gridSpan w:val="3"/><w:tcW w:w="9000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>1. Matrix</w:t></w:r></w:p></w:tc></w:tr>
        <w:tr>
          <w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Item</w:t></w:r></w:p></w:tc>
          <w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Spec</w:t></w:r></w:p></w:tc>
          <w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Unit</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `);
    const engine = await loadDocx(buf, 'multi-col-hdr.docx');
    applyGlobalTypographyProjection(
      engine,
      true,
      { asciiFontFamily: 'Calibri', fontFamily: 'Calibri', valueFontSize: '20', labelFontSize: '20' }
    );
    const row1Fonts = Array.from(engine.documentXml.getElementsByTagNameNS(W_NS, 'rFonts'))
      .map((n) => n.getAttribute('w:ascii'));
    assert.ok(row1Fonts.includes('Calibri'), '[ISSUE-01] Multi-col header typography projection must apply font without ReferenceError');
  }

  // 2. [ISSUE-02] bindEntityPresetToDocument tolerates bad regex pattern cleanly without undeclared err
  {
    const buf = await buildSyntheticDocxBuffer(`
      <w:tbl>
        <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
        <w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="6000"/></w:tblGrid>
        <w:tr>
          <w:tc><w:tcPr><w:gridSpan w:val="2"/><w:tcW w:w="9000" w:type="dxa"/></w:tcPr><w:p><w:r><w:b/><w:t>1. Identification</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Vendor:</w:t></w:r></w:p></w:tc>
          <w:tc><w:tcPr><w:tcW w:w="6000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Old</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `);
    const engine = await loadDocx(buf, 'bad-regex.docx');
    const bindRes = bindEntityPresetToDocument(engine, { name: 'Acme', companyName: 'Acme Corp' }, {
      isEnglish: true,
      slotMatchers: [{ slot: 'VENDOR', field: 'companyName', patterns: ['[unclosed_regex', '^Vendor:?$'] }]
    });
    assert.equal(bindRes.success, true);
    assert.equal(engine.records[0].rows[1].cells[1].text, 'Acme Corp');
  }

  // 3. [ISSUE-03] electedTableWidthDxa extracts numeric integer instead of NaN
  {
    const buf = await buildSyntheticDocxBuffer(`
      <w:tbl>
        <w:tblPr><w:tblW w:w="9781" w:type="dxa"/></w:tblPr>
        <w:tblGrid><w:gridCol w:w="3519"/><w:gridCol w:w="6262"/></w:tblGrid>
        <w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/><w:tcW w:w="9781" w:type="dxa"/></w:tcPr><w:p><w:r><w:b/><w:t>1. Overview</w:t></w:r></w:p></w:tc></w:tr>
        <w:tr>
          <w:tc><w:tcPr><w:tcW w:w="3519" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Code:</w:t></w:r></w:p></w:tc>
          <w:tc><w:tcPr><w:tcW w:w="6262" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>A-100</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `);
    const topo = await recognizeTemplateTopology(buf, { templateName: 'width-check.docx' });
    assert.equal(topo.geometryProfile.standardTableWidthDxa, 9781, '[ISSUE-03] standardTableWidthDxa must not be NaN/null');
  }

  // 4. [ISSUE-04] transferDrawingToCell accepts overrideImageBytes & overrideExt
  {
    const doc = new DOMParser().parseFromString('<w:tc xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p/></w:tc>', 'text/xml');
    const targetCell = { node: doc.documentElement, images: [], relationships: [] };
    const drawingDoc = new DOMParser().parseFromString(
      '<w:drawing xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:blip r:embed="rId9"/></w:drawing>',
      'text/xml'
    );
    const srcEng = { relationshipMap: new Map([['rId9', 'media/sign.png']]), mediaFiles: new Map() };
    const tgtEng = { relsText: '<Relationships></Relationships>', mediaFiles: new Map(), relationshipMap: new Map() };
    const ok = transferDrawingToCell(srcEng, tgtEng, [drawingDoc.documentElement], targetCell, Buffer.from([137, 80, 78, 71]), 'png');
    assert.equal(ok, true, '[ISSUE-04] transferDrawingToCell must accept overrideImageBytes & overrideExt cleanly');
    assert.equal(targetCell.images.length, 1);
  }

  // 5. [ISSUE-05..09] Orchestrator, Audit, PDF, Oracle, Annotation Fail-Closed contracts
  {
    const pdfCap = getPdfCapability();
    assert.equal(typeof pdfCap, 'object');
    if (pdfCap.available && pdfCap.backend === 'com') {
      assert.ok('fallbackExecutable' in pdfCap, '[ISSUE-07] fallbackExecutable key must exist for COM backend');
    }

    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-b1-fc-'));
    try {
      const badOracle = path.join(tmpDir, 'corrupt-oracle.json');
      fs.writeFileSync(badOracle, '{bad-json', 'utf8');
      assert.throws(() => loadLegalInvariantsOracle(badOracle), /CORRUPT_ORACLE/, '[ISSUE-08] Corrupt oracle JSON must throw CORRUPT_ORACLE instead of silent catch');
      assert.throws(() => loadLegalInvariantsOracle(path.join(tmpDir, 'does-not-exist-oracle.json')), /ORACLE_FILE_MISSING/);

      fs.writeFileSync(path.join(tmpDir, 'M1_context2_translations.json'), '{corrupt', 'utf8');
      assert.throws(() => inspectContext2Artifacts(tmpDir, 'M1'), /CORRUPT_CONTEXT2_ARTIFACT/);

      fs.writeFileSync(path.join(tmpDir, 'OTHER-999_CN.docx'), 'dummy', 'utf8');
      assert.deepEqual(discoverDeliverablesInDir(tmpDir, 'MISSING-MODEL'), [], '[ISSUE-09] Missing model must NOT fall back to all files');

      // BLOCKED must outrank APPROVED_FOR_DELIVERY
      fs.writeFileSync(path.join(tmpDir, 'M1_content_audit_report.md'), '结论：PASS\n');
      fs.writeFileSync(path.join(tmpDir, 'M1_topology_audit_report.md'), '结论：PASS\n');
      fs.writeFileSync(path.join(tmpDir, 'M1_final_audit_report.md'), 'APPROVED_FOR_DELIVERY\nBLOCKED\n');
      const vRes = verifyThreeTaskVerdictConsistency({ dir: tmpDir, model: 'M1' });
      assert.equal(vRes.finalVerdict, 'BLOCKED');
      assert.equal(vRes.ok, false);

      // Missing universal_audit_report.json must fail Fail-Closed evidence chain
      const evFail = verifyAuditEvidenceChain({ dir: tmpDir, model: 'M1', lock: { deliverables: [] } });
      assert.equal(evFail.ok, false);
      assert.ok(evFail.errors.some((e) => e.includes('AUDIT_UNIVERSAL_JSON_MISSING')));

      // Audit Fail-Closed missing targets, empty deliverables, invalid pagination ratios & unresolved RED_WARNING
      assert.equal(auditTopologyParameterConformance({}, null).ok, false);
      assert.equal(auditContentClassificationConformance({ outputTopology: {}, effectiveTopology: null }).ok, false);
      assert.equal(auditStructureAndLayoutHealth(null).ok, false);
      assert.equal(auditDeliverableFingerprintsAndRoles({ context2: { cas: [] }, outputPlainText: '' }).ok, false);
      const validHeaderPdf = path.join(tmpDir, 'header-only.pdf');
      fs.writeFileSync(validHeaderPdf, '%PDF-1.4\n%%EOF\n', 'ascii');
      const invalidRatioAudit = auditPdfDeliverables([validHeaderPdf], {
        pdfConverterUsed: true,
        paginationPolicy: { topMarginRatio: 'auto', bottomLimitRatio: 0.9 }
      });
      assert.equal(invalidRatioAudit[0].ok, false);
      assert.ok(invalidRatioAudit[0].findings.some((f) => f.ruleId === 'PDF_INVALID_PAGINATION_POLICY'));
      const negFillAudit = auditPdfDeliverables([validHeaderPdf], {
        pdfConverterUsed: true,
        paginationPolicy: { minNonFinalPageFillRatio: -0.5 }
      });
      assert.equal(negFillAudit[0].ok, false);
      assert.ok(negFillAudit[0].findings.some((f) => f.ruleId === 'PDF_INVALID_PAGINATION_POLICY'));

      const unresolvedRed = auditStructureAndLayoutHealth(
        { sections: [] },
        { typographyProfile: {} },
        { contentPolicyReviews: [{ sectionNumber: 2, severity: 'RED_WARNING', issue: 'TEST', reason: 'Unresolved', resolvedByAgent: false }] }
      );
      assert.equal(unresolvedRed.ok, false);
      assert.ok(unresolvedRed.findings.some((f) => f.ruleId === 'CONTEXT2_UNRESOLVED_RED_WARNING' && f.severity === 'ERROR'));

      // Annotation gate Fail-Closed + consistent rejected status
      assert.equal(checkExportGate(null).allowed, false);
      assert.equal(checkExportGate({}).allowed, false);
      const rs = new ReviewSession({ productModel: 'X-1' });
      rs.addAnnotation(new Annotation({ severity: 'blocker', status: 'rejected', title: 'False positive rejected' }));
      assert.equal(checkExportGate(rs).allowed, true);
      assert.equal(buildReviewBundle(rs).manifest.blockerCount, 0, 'checkExportGate & buildReviewBundle must agree on rejected disposition');

      // Orchestrator getDefaultUserTemplate(lang) forwarding via isolated temp DB + Fail-Closed guards
      const isolatedDbPath = path.join(tmpDir, 'b1_isolated_cfg.db');
      userConfigDb.getUserConfigDb(isolatedDbPath);
      userConfigDb.saveUserTemplate({
        id: 'tpl_iso_zh',
        name: 'Isolated ZH',
        language: 'zh',
        fileName: 'iso_zh.docx',
        docxBuffer: fs.readFileSync(path.resolve('public/templates/正式模板_MSDS_CN_冠志(1).docx')),
        isDefault: true
      }, isolatedDbPath);
      assert.equal(userConfigDb.getDefaultUserTemplate('cn', isolatedDbPath)?.language, 'zh', '[ISSUE-06] getDefaultUserTemplate("cn") must normalize to zh');
      assert.equal(userConfigDb.getDefaultUserTemplate('zh-CN', isolatedDbPath)?.language, 'zh');
      userConfigDb.closeUserConfigDb(isolatedDbPath);

      registerOrchestratorL1Provider(userConfigDb);
      await assert.rejects(
        () => produceStandardDeliverables({
          sourceFilePath: path.resolve('public/templates/正式模板_MSDS_CN_冠志(1).docx'),
          confirmRequirements: true,
          presets: ['preset_guanzhi_cn'],
          formats: ['docx'],
          languages: ['zh'],
          approveContext2: true,
          skipAudit: true
        }),
        /AUDIT_BYPASS_FORBIDDEN_IN_APPROVAL_MODE/
      );
      await assert.rejects(
        () => produceStandardDeliverables({
          sourceFilePath: path.resolve('public/templates/正式模板_MSDS_CN_冠志(1).docx'),
          confirmRequirements: true,
          presets: ['none'],
          formats: ['docx'],
          languages: ['ja'],
          approveContext2: true,
          facts: { translations: { '示例': '例' } }
        }),
        /CONTEXT2_FULL_REVIEW_REQUIRED/
      );
    } finally {
      try { userConfigDb.closeUserConfigDb(path.join(tmpDir, 'b1_isolated_cfg.db')); } catch {}
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 });
    }
  }

  // 6. [ISSUE-10] Sentence-translator colon, 1->0, protectedAbbreviations:[], L1 wiring & greedy etc. fix
  {
    const l1SentRules = DOMAIN_PACK.sentenceTranslationRules;
    assert.equal(splitEnglishSentences('Firefighting: Do not use water jet.', l1SentRules).length, 1, '[ISSUE-10] English colon must NOT split sentences');
    assert.equal(splitEnglishSentences('See approx. Table.', { protectedAbbreviations: [] }).length, 2, '[ISSUE-10] Explicit [] must disable all abbreviations');
    assert.equal(splitEnglishSentences('Use foam, dry powder, etc. Evacuate area.', l1SentRules).length, 2, '[ISSUE-10] etc. before capitalized new sentence must split cleanly');
    assert.equal(splitEnglishSentences('Use water, foam, etc. for fire control.', l1SentRules).length, 1, '[ISSUE-10] etc. before lowercase continuation must stay 1 sentence');
    assert.equal(verifySentenceCountFidelity('佩戴防毒面具。', '', 'S8-omission', l1SentRules).pass, false, '[ISSUE-10] 1->0 total omission must FAIL');
    assert.equal(verifySentenceCountFidelity('', 'Wear respirator.', 'S8-rev-omission', l1SentRules).pass, false, '[ISSUE-10] 0->1 mismatch must FAIL');
    assert.equal(auditBilingualSegmentFidelity('佩戴防毒面具。', '', { sentenceTranslationRules: l1SentRules }).ok, false, '[ISSUE-10] auditBilingualSegmentFidelity 1->0 with L1 rules must FAIL');
    const colCheck = verifySentenceCountFidelity('灭火时：禁止直流水。戴呼吸器。', 'Firefighting: Do not use water jet.', 'S5.4', l1SentRules);
    assert.equal(colCheck.pass, false, '[ISSUE-10] Colon cannot mask missing second sentence');
    const revCheck = verifySentenceCountFidelity('戴呼吸器。', 'Wear SCBA. Avoid water jet.', 'S5.4-rev', l1SentRules);
    assert.equal(revCheck.pass, false, '[ISSUE-10] Reverse CN<EN mismatch must fail symmetrically');
    const dropCheck = verifySentenceCountFidelity('一。二。三。四。', 'One. Two.', 'multi', l1SentRules);
    assert.equal(dropCheck.pass, false, '[ISSUE-10] 4->2 truncation must fail symmetric ratio check');
    assert.equal(verifyBilingualSentenceFidelity('请使用泡沫或干粉等。请立即撤离。', 'Use foam, etc. Evacuate.', 'S5', l1SentRules).pass, true);
    const segFail = auditBilingualSegmentFidelity('灭火时：禁止直流水。戴呼吸器。', 'Firefighting: Do not use water jet.', { sentenceTranslationRules: l1SentRules });
    assert.equal(segFail.ok, false);
    // Cross-lingual clause-equivalent splits (CN comma/EN semicolon) + negative drop counter-example
    assert.equal(
      verifySentenceCountFidelity('禁止催吐，须就医。', 'Do not induce vomiting; seek medical attention.', 'semicolon-eq', l1SentRules).pass,
      true,
      'Semicolon clause split must NOT fail as missing sentence'
    );
    assert.equal(
      verifySentenceCountFidelity(
        '上述数据非产品指标，产品指标请参见产品技术信息表。',
        'The above data are not product specifications. For specifications, please refer to the technical data sheet.',
        'comma-to-2sent',
        l1SentRules
      ).pass,
      true,
      'Compound comma clause expanded into 2 target sentences must pass'
    );
    assert.equal(
      verifySentenceCountFidelity('禁止使用。避免吸入。须就医。', 'Do not use, avoid inhalation.', '3sent-dropped-to-2clause', l1SentRules).pass,
      false,
      'Counter-example: 3 sentences truncated to 2 comma clauses MUST still FAIL'
    );
  }

  // 7. [ISSUE-11] Nine-layer topology audit widthTwips, 1-col doc without 2-col table, section-scoped isOutline & VALUE role + Minor oracle-matcher
  {
    const wideVisual = estimateTopologyRowVisualLines(
      { cells: [{ widthTwips: 9781, text: 'A'.repeat(160), styleProto: { sz: '20' } }] },
      { defaultColWidthDxa: 2500, defaultFontSizeHalfPt: 20 }
    );
    assert.ok(wideVisual <= 4, `[ISSUE-11] Must use cell.widthTwips=9781 instead of narrow fallback (got ${wideVisual} lines)`);

    // Single-column-only document with external title & missing cantSplit + VALUE drift check in separate test
    const oneColBuf = await buildSyntheticDocxBuffer(`
      <w:p><w:r><w:b/><w:t>1. Single Column Scope</w:t></w:r></w:p>
      <w:tbl>
        <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
        <w:tblGrid><w:gridCol w:w="9000"/></w:tblGrid>
        <w:tr>
          <w:tc><w:tcPr><w:tcW w:w="9000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Short single col body row missing cantSplit</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `);
    const buf = await buildSyntheticDocxBuffer(`
      <w:p><w:r><w:b/><w:t>1. General</w:t></w:r></w:p>
      <w:tbl>
        <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
        <w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="6000"/></w:tblGrid>
        <w:tr>
          <w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>1.1 Code</w:t></w:r></w:p></w:tc>
          <w:tc><w:tcPr><w:tcW w:w="6000" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:sz w:val="28"/></w:rPr><w:t>Val-A</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `);
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-9layer-'));
    try {
      const oneColPath = path.join(tmpDir, 'ONECOL_EN.docx');
      fs.writeFileSync(oneColPath, oneColBuf);
      const oneColAudit = await buildNineLayerTopologyAudit({
        targetDir: tmpDir,
        modelCode: 'ONECOL',
        deliverables: [oneColPath],
        l1Policy: { outlineAlignment: { fontSize: 20 }, paginationPolicy: { maxCantSplitVisualLines: 4 } }
      });
      assert.equal(oneColAudit.docxAudits[0].cantSplitEvaluationSkipped, false, '[ISSUE-11] 1-col doc without 2-col table must still evaluate cantSplit');
      assert.equal(oneColAudit.docxAudits[0].missingCantSplitCount, 1);

      const unconfiguredPolicyAudit = await buildNineLayerTopologyAudit({
        targetDir: tmpDir,
        modelCode: 'ONECOL',
        deliverables: [oneColPath],
        l1Policy: {}
      });
      assert.equal(unconfiguredPolicyAudit.docxAudits[0].cantSplitEvaluationSkipped, true);
      assert.equal(unconfiguredPolicyAudit.docxAudits[0].status, 'PASS_WITH_NOTE', '[ISSUE-11] Unset maxCantSplitVisualLines must not return silent PASS');

      const docPath = path.join(tmpDir, 'VAL-1_EN.docx');
      fs.writeFileSync(docPath, buf);
      const res = await buildNineLayerTopologyAudit({
        targetDir: tmpDir,
        modelCode: 'VAL-1',
        deliverables: [docPath],
        l1Policy: { outlineAlignment: { fontSize: 20 }, paginationPolicy: { maxCantSplitVisualLines: 4 } }
      });
      const valCmp = res.docxAudits[0].roleComparisons.find((r) => r.roleKey === 'VALUE');
      assert.ok(valCmp, '[ISSUE-11] Nine-layer audit must include VALUE role');
      assert.equal(valCmp.status, 'FAIL', '[ISSUE-11] VALUE sz=28 vs policy=20 must FAIL');
      assert.equal(res.docxAudits[0].missingCantSplitCount, 1, '[ISSUE-11] External-titled row 0 missing cantSplit must be detected');
      assert.ok(res.matrixMarkdown.includes('超长 `cantSplit`'), '[ISSUE-11] Markdown matrix must display oversized cantSplit telemetry');

      // Merged 1-col row inside 2-col table without <w:tcW> must use secTableW=9781 rather than secColWidths[0]=3519
      const mergedMissingTcWBuf = await buildSyntheticDocxBuffer(`
        <w:p><w:r><w:b/><w:t>1. Merged Row Test</w:t></w:r></w:p>
        <w:tbl>
          <w:tblPr><w:tblW w:w="9781" w:type="dxa"/></w:tblPr>
          <w:tblGrid><w:gridCol w:w="3519"/><w:gridCol w:w="6262"/></w:tblGrid>
          <w:tr>
            <w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>${'A'.repeat(160)}</w:t></w:r></w:p></w:tc>
          </w:tr>
        </w:tbl>
      `);
      const mergedMissingPath = path.join(tmpDir, 'MERGED_NOTCW_EN.docx');
      fs.writeFileSync(mergedMissingPath, mergedMissingTcWBuf);
      const mergedAudit = await buildNineLayerTopologyAudit({
        targetDir: tmpDir,
        modelCode: 'MERGED_NOTCW',
        deliverables: [mergedMissingPath],
        l1Policy: { outlineAlignment: { fontSize: 20 }, paginationPolicy: { maxCantSplitVisualLines: 4 } }
      });
      assert.equal(mergedAudit.docxAudits[0].missingCantSplitCount, 1, '[ISSUE-11] Merged 1-col row lacking tcW in 2-col tbl=9781 (4 visual lines) must require cantSplit');
      assert.equal(mergedAudit.docxAudits[0].oversizedCantSplitCount, 0);

      // auditDocxFilesWithTopology missing targetTopology must fail closed
      const noTargetRes = await auditDocxFilesWithTopology({ docxPaths: [docPath] });
      assert.equal(noTargetRes[0].ok, false);
      assert.ok(noTargetRes[0].findings.some((f) => f.ruleId === 'TOPO_TARGET_MISSING'));
    } finally {
      try { userConfigDb.closeUserConfigDb(path.join(tmpDir, 'b1_isolated_cfg.db')); } catch {}
      fs.rmSync(tmpDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 100 });
    }

    const oracle = JSON.parse(fs.readFileSync(path.resolve('src/audit/legal-invariants-oracle.json'), 'utf8'));
    assert.equal(
      classifyAuditMarkdownLine('| A | PASS |   |', oracle.lintPolicy).isAffirmativeTableRow,
      false,
      '[oracle-matcher] Empty trailing cell must NOT shift PASS into terminal verdict column'
    );
    assert.equal(
      findMatchingOracleInvariant('未发现 产品名称值格留空', oracle),
      null,
      '[oracle-matcher] Negated forbiddenAccusation with lintPolicy negationPrefix must be exempted'
    );
  }

  // Ensure auditDocxFilesWithTopology Fail-Closed default works when targetTopology provided cleanly
  {
    const errRes = await auditDocxFilesWithTopology({ docxPaths: [path.resolve('nonexistent-file.docx')] });
    assert.equal(errRes[0].ok, false);
  }

  // 8. Soft-wrap-safe closeProseTerminalPunctuation + loose symbol/period lookup + partial-bold multi-col header preservation
  {
    assert.equal(
      closeProseTerminalPunctuation('protect against potentially toxic\nand irritating fumes.', '.', null),
      'protect against potentially toxic\nand irritating fumes.',
      'Soft-wrapped continuation starting with lowercase must NOT get mid-sentence period'
    );
    assert.equal(
      closeProseTerminalPunctuation('6 Months at 5-35 °C', '.', null, { noTerminalPunctuationPatterns: DOMAIN_PACK.noTerminalPunctuationPatterns }),
      '6 Months at 5-35 °C',
      'Measurement unit spec ending in °C must NOT get forced trailing period when L1 pattern provided'
    );
    assert.equal(
      closeProseTerminalPunctuation('密度为1.05 g/cm³', '。', null),
      '密度为1.05 g/cm³',
      'Superscript numeric unit (g/cm³) must stay unpunctuated via Unicode numeric guard'
    );
    assert.equal(
      closeProseTerminalPunctuation('倒空容器（直至“滴干”）', '。', null),
      '倒空容器（直至“滴干”）。',
      'Parenthetical prose sentence without trailing terminal punctuation MUST close cleanly'
    );
    assert.equal(
      closeProseTerminalPunctuation('立即用肥皂冲洗，若发生不适就医', '。', null),
      '立即用肥皂冲洗，若发生不适就医。',
      'Standalone prose line without soft-wrap or closing bracket should still close'
    );

    const trHit = resolveTranslationWithPriority({
      sourceText: '约1.06 g/cm³',
      runtimeTranslations: { '约1.06 g/cm3': 'Approx. 1.06 g/cm³' },
      targetLang: 'en'
    });
    assert.equal(trHit.status, 'RESOLVED');
    assert.equal(trHit.text, 'Approx. 1.06 g/cm³');

    const looseColonDot = resolveTranslationWithPriority({
      sourceText: '无：。',
      runtimeTranslations: { '无': 'None' },
      targetLang: 'en'
    });
    assert.equal(looseColonDot.text, 'None');
    const looseSeqSup = resolveTranslationWithPriority({
      sourceText: '1.1 密度（g/cm³）。',
      runtimeTranslations: { '密度 (g/cm3)': 'Density (g/cm³)' },
      targetLang: 'en'
    });
    assert.equal(looseSeqSup.text, 'Density (g/cm³)');
    const looseOrdinalSafe = resolveTranslationWithPriority({
      sourceText: '1.',
      runtimeTranslations: { '1': 'Wrong' },
      targetLang: 'en'
    });
    assert.equal(looseOrdinalSafe.status, 'PENDING_TRANSLATION');

    const partialBoldTplBuf = await buildSyntheticDocxBuffer(`
      <w:tbl>
        <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
        <w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>
        <w:tr><w:tc><w:tcPr><w:gridSpan w:val="3"/></w:tcPr><w:p><w:r><w:b/><w:t>3. Composition</w:t></w:r></w:p></w:tc></w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Name</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>CAS NO.</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:rPr><w:u w:val="single"/></w:rPr><w:t>% (w/w)</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>Resin A</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Proprietary</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Low hazard</w:t></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
    `);
    const partialBoldEng = await loadDocx(partialBoldTplBuf, 'partial-bold-hdr.docx');
    assert.equal(partialBoldEng.records[0].rows[1].cells[1].role, 'table-header', 'Emphasized (bold/underline) multi-col header row must stay protected');
    assert.notEqual(partialBoldEng.records[0].rows[2].cells[1].role, 'table-header', 'Data row with non-bold/non-underlined text values must NOT be falsely promoted to table-header');

    // Task 5.1 fixes: fontMetrics parity in resolveDocumentMultiColTabStopDxa + refreshValidationAfterRestructure numeric clear/recheck + L1 paragraphStreamParadigms
    const packRoot = JSON.parse(fs.readFileSync(new URL('../src/packs/msds-chemical-domain-pack.json', import.meta.url), 'utf8'));
    const multiSeqSecs = [
      {
        sectionNumber: 1,
        rows: [
          { rowIndex: 0, cells: [{ text: '1. Sec' }] },
          { rowIndex: 1, cells: [{ text: 'Item:' }, { text: 'Val' }] }
        ]
      },
      {
        sectionNumber: 11,
        rows: [
          { rowIndex: 0, cells: [{ text: '11. Tox' }] },
          { rowIndex: 1, cells: [{ text: '11.10 Chronic:' }, { text: 'No data' }] }
        ]
      }
    ];
    const arialTabDxa = resolveDocumentMultiColTabStopDxa({
      sections: multiSeqSecs,
      tabStops: { tierA: 420, tier4: 599 },
      seqFontSize: 19,
      seqFontFamily: 'Arial',
      fontMetrics: packRoot.ooxmlDomainRules.fontMetrics,
      fallbackIndentDxa: 420
    });
    const serifTabDxa = resolveDocumentMultiColTabStopDxa({
      sections: multiSeqSecs,
      tabStops: { tierA: 420, tier4: 599 },
      seqFontSize: 19,
      seqFontFamily: 'Times New Roman',
      fontMetrics: packRoot.ooxmlDomainRules.fontMetrics,
      fallbackIndentDxa: 420
    });
    assert.equal(arialTabDxa, 500, 'Arial 9.5pt with sansFontPattern must clamp 599 down to 500 dxa sans envelope');
    assert.equal(serifTabDxa, 460, 'Times New Roman 9.5pt must clamp 599 down to 460 dxa serif envelope');

    const ctx2RefreshFixture = {
      sourceLanguage: 'zh',
      targetLang: 'en',
      sections: {
        11: {
          items: [
            { rowIndex: 0, role: 'SECTION_HEADER', textCn: '11.Tox', textEn: '11. Tox' },
            {
              rowIndex: 2,
              role: 'SEQ_LABEL',
              seq: '11.1',
              labelCn: '11.1 Oral:',
              valueCn: 'LD50 > 2000 mg/kg CAS 108-01-0',
              labelEn: '11.1 Oral:',
              valueEn: 'LD50 > 2000 mg/kg CAS 108-01-0',
              placement: { gridType: '2_COL_KV' }
            }
          ]
        }
      },
      validation: {
        sourceLanguage: 'zh',
        requiresTranslation: true,
        emptySectionsCount: 0,
        totalItems: 2,
        factFingerprintOk: false,
        numericMismatches: [{ sectionNumber: 11, rowIndex: 1, field: 'valueEn', missingNumber: '50' }],
        numericMismatchCount: 1,
        casMismatches: ['108-01-0'],
        casMismatchCount: 1,
        untranslatedItems: [],
        fidelityIssues: []
      }
    };
    const ctx1Fixture = {
      sections: {
        11: { rows: [{ rowIndex: 0, cells: [{ text: '11.Tox' }] }, { rowIndex: 1, cells: [{ text: 'LD50 > 2000 mg/kg CAS 108-01-0' }] }] }
      }
    };
    ctx2RefreshFixture.sections[11].items[1].valueEn = 'LD50 > 2000 mg/kg CAS 108-01-0';
    refreshValidationAfterRestructure(ctx2RefreshFixture, ctx1Fixture, ['11']);
    assert.equal(ctx2RefreshFixture.validation.factFingerprintOk, true, 'Conserved restructured section must clear stale pre-restructure numericMismatches');
    assert.equal(ctx2RefreshFixture.validation.numericMismatchCount, 0);

    ctx2RefreshFixture.sections[11].items[1].valueEn = 'LD50 > missing CAS 108-01-0';
    refreshValidationAfterRestructure(ctx2RefreshFixture, ctx1Fixture, ['11']);
    assert.equal(ctx2RefreshFixture.validation.factFingerprintOk, false, 'FN guard: restructured row dropping 2000 must still fail factFingerprintOk');
    assert.equal(ctx2RefreshFixture.validation.numericMismatchCount, 1);

    const streamOps = [];
    const streamItems = buildStructuredSectionRows({
      s: 7,
      rawSec: { title: '7. Environmental Stress Testing' },
      rows: [
        { rowIndex: 0, cells: [{ text: '7. Environmental Stress Testing' }] },
        { rowIndex: 1, cells: [{ text: 'Thermal Shock\nResult: Pass' }] }
      ],
      allRawLinesForSection: ['Thermal Shock', 'Result: Pass'],
      context1: {},
      activeL1Policies: [],
      l1Policy: {
        paragraphStreamParadigms: [
          {
            endpointPattern: '^Thermal\\s+Shock$',
            subLinePattern: '^Result:'
          }
        ]
      },
      userGov: {},
      activePackRoot: {},
      effectiveTopology: { typographyProfile: { docMultiColTabDxa: 420 } },
      isEnSource: true,
      sourceLanguage: 'en',
      STANDARD_SECTION_TITLE_EN: { 7: '7. Environmental Stress Testing' },
      resolveEn: (_cn, fb) => fb,
      resolveCn: (_en, fb) => fb,
      translateLineEn: (x) => x,
      parseSeqLabel: (x) => ({ isSeq: false, seq: null, label: x, cleanKey: x, indentDxa: 0 }),
      matchGovRule: () => false,
      govRules: {},
      unitFmtOpts: {},
      options: {},
      editorOps: streamOps,
      emptyDecisions: []
    });
    assert.equal(streamOps.length, 0);
    assert.ok(streamItems.some((it) => it.role === 'SEQ_LABEL' && it.seq === '7.1'), 'Blind L1 paragraphStreamParadigms array must generate dynamic section seq 7.1');

    // Delta OrthoAudit adversarial probes
    assert.equal(splitEnglishSentences('Keep dry.Store.', DOMAIN_PACK.sentenceTranslationRules).length, 2, 'Sentence split must work even without space after period before uppercase');
    assert.equal(
      verifySentenceCountFidelity('远离火源，禁烟。', 'Keep away from fire. No smoking.', '2char-clause', DOMAIN_PACK.sentenceTranslationRules).pass,
      true,
      '2-char substantive clause expansion must pass'
    );
    const jaRestructRes = auditBilingualSegmentFidelity('密度：1.05', '密度：1.05 g/cm³', {
      targetLanguage: 'ja',
      scriptConstraints: DOMAIN_PACK.ooxmlDomainRules.scriptConstraints
    });
    assert.equal(jaRestructRes.ok, true, 'Japanese Kanji target with scriptConstraints must not fail CN residue check');

    const casPrefixCollisionFixture = JSON.parse(JSON.stringify(ctx2RefreshFixture));
    casPrefixCollisionFixture.validation.casMismatches = ['50-00-0'];
    casPrefixCollisionFixture.validation.casMismatchCount = 1;
    const ctx1PrefixFixture = {
      sections: {
        3: { rows: [{ rowIndex: 0, cells: [{ text: '3.Comp' }] }, { rowIndex: 1, cells: [{ text: 'CAS 50-00-0' }] }] },
        11: { rows: [{ rowIndex: 0, cells: [{ text: '11.Tox' }] }, { rowIndex: 1, cells: [{ text: 'LD50 > 2000 mg/kg CAS 150-00-0 108-01-0' }] }] }
      }
    };
    casPrefixCollisionFixture.sections[3] = { items: [] };
    casPrefixCollisionFixture.sections[11].items[1].valueEn = 'LD50 > 2000 mg/kg CAS 150-00-0 108-01-0';
    refreshValidationAfterRestructure(casPrefixCollisionFixture, ctx1PrefixFixture, ['11']);
    assert.ok(casPrefixCollisionFixture.validation.casMismatches.includes('50-00-0'), 'Fail-closed CAS check must NOT clear missing 50-00-0 when 150-00-0 exists');
    assert.equal(casPrefixCollisionFixture.validation.factFingerprintOk, false);

    // Re-Audit BLOCKER-1..3 + null coercion adversarial probes
    const dbGovPolicy = userConfigDb.resolveUserGovernanceContext({}).policy;
    assert.ok(dbGovPolicy.localSlotPolicy?.localNameAnchorPattern, 'DB default localSlotPolicy must expose valid localNameAnchorPattern');
    const dbSynthItems = synthesizeMissingLocalSlot(
      [{ role: 'SEQ_LABEL', seq: '1.1', labelCn: '1.1 产品名称：' }],
      { rows: [{ cells: [{ text: '1.2 中文名称：' }] }] },
      { policy: dbGovPolicy.localSlotPolicy, entityPreset: { productNameCn: '测试聚合物' } }
    );
    assert.ok(dbSynthItems.some((it) => it.role === 'SUB_LABEL' && it.valueCn === '测试聚合物'), 'DB localSlotPolicy must synthesize local slot without crashing');

    const compHdrItems = buildStructuredSectionRows({
      s: 3,
      rawSec: { title: '3. 成分/组成信息' },
      rows: [
        { rowIndex: 0, cells: [{ text: '3. 成分/组成信息' }] },
        { rowIndex: 1, cells: [{ text: 'Chemical name' }, { text: 'CAS NO.' }, { text: 'Concentration % (w/w)' }] },
        { rowIndex: 2, cells: [{ text: 'Water' }, { text: '7732-18-5' }, { text: '> 40 %' }] }
      ],
      allRawLinesForSection: ['Chemical name CAS NO. Concentration % (w/w)', 'Water 7732-18-5 > 40 %'],
      context1: {},
      activeL1Policies: [],
      l1Policy: {},
      userGov: {},
      activePackRoot: DOMAIN_PACK,
      effectiveTopology: { typographyProfile: { docMultiColTabDxa: 420 } },
      isEnSource: false,
      sourceLanguage: 'zh',
      STANDARD_SECTION_TITLE_EN: { 3: '3. Composition' },
      resolveEn: (_cn, fb) => fb,
      resolveCn: (_en, fb) => fb,
      translateLineEn: (x) => x,
      parseSeqLabel: (x) => ({ isSeq: false, seq: null, label: x, cleanKey: x, indentDxa: 0 }),
      matchGovRule: () => false,
      govRules: {},
      unitFmtOpts: {},
      options: {},
      editorOps: [],
      emptyDecisions: []
    });
    assert.equal(compHdrItems.find((it) => it.rowIndex === 1)?.role, 'TABLE_HEADER', 'Multi-col header containing % (w/w) must stay TABLE_HEADER');
    assert.equal(compHdrItems.find((it) => it.rowIndex === 2)?.role, 'COMPONENT_ROW', 'Numeric percentage row > 40 % must stay COMPONENT_ROW');

    const nullCapCheck = verifySentenceCountFidelity('一。二。三。', 'One, two, three.', 'null-cap', {
      ...DOMAIN_PACK.sentenceTranslationRules,
      maxClauseSplitSentences: null
    });
    assert.equal(nullCapCheck.pass, true, 'maxClauseSplitSentences=null must not coerce to 2');

    // [ISSUE-15] materializeRestructuredRowItems & context2-assembler unitFormattingRules / userUnitFormattingRules IoC forwarding
    const matWithoutRules = materializeRestructuredRowItems({
      existingItems: [{ rowIndex: 0, role: 'SECTION_HEADER', textCn: '9. 理化特性', textEn: '9. Physical properties' }],
      submittedNodes: [{ role: 'EXPLANATION', textCn: '闪点 65℃', textEn: 'Flash point 65℃' }],
      targetLang: 'en',
      sourceLanguage: 'zh'
    });
    const matWithRules = materializeRestructuredRowItems({
      existingItems: [{ rowIndex: 0, role: 'SECTION_HEADER', textCn: '9. 理化特性', textEn: '9. Physical properties' }],
      submittedNodes: [{ role: 'EXPLANATION', textCn: '闪点 65℃', textEn: 'Flash point 65℃' }],
      targetLang: 'en',
      sourceLanguage: 'zh',
      unitFormattingRules: DOMAIN_PACK.unitFormattingRules,
      userUnitFormattingRules: { channels: { en: { unitSpacing: true } } }
    });
    const assemblerSrcForUfr = fs.readFileSync(path.resolve('src/orchestrator/context2-assembler.js'), 'utf8');
    assert.ok(
      assemblerSrcForUfr.includes('unitFormattingRules: orchestratorUnitRules')
      && assemblerSrcForUfr.includes('userUnitFormattingRules: orchestratorUserUnitRules'),
      '[ISSUE-15] context2-assembler must forward unitFormattingRules and userUnitFormattingRules into materializeRestructuredRowItems'
    );
    assert.equal(matWithoutRules.find((i) => i.role === 'EXPLANATION')?.textEn, 'Flash point 65℃', '[ISSUE-15] Bare L2 without L1 unitFormattingRules must leave ℃ untouched');
    assert.equal(matWithRules.find((i) => i.role === 'EXPLANATION')?.textEn, 'Flash point 65 °C', '[ISSUE-15] materializeRestructuredRowItems must apply injected L1 unitFormattingRules/userUnitFormattingRules');
  }

  console.log('✅ [TEST PASSED] Batch 1 Fail-Closed & Runtime Resilience Verification 100% passed!');
}

run().catch((err) => {
  console.error(err?.stack || err);
  process.exit(1);
});
