import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  fetchAvailableUserPresets,
  fetchAvailableNamingPatterns,
  validateWorkflowRequirements,
  formatDeliverableBaseName,
  runUniversalDeliverableAudit,
  produceStandardDeliverables,
  registerOrchestratorL1Provider
} from '../src/production-orchestrator.js';
import * as userConfigDb from '../src/user-config-db.js';
import JSZip from 'jszip';
import { recognizeTemplateTopology } from '../src/template-topology-recognizer.js';
import { buildEffectiveTopology } from '../src/topology-classification-schema.js';

registerOrchestratorL1Provider(userConfigDb);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');
const CN_TEMPLATE = path.join(REPO_ROOT, 'web/public/templates/正式模板_MSDS_CN_冠志(1).docx');
const KIT_RUNNER = path.join(REPO_ROOT, '体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs');

async function main() {
  // 1. Fetch presets from DB/API
  const presets = await fetchAvailableUserPresets();
  assert.ok(Array.isArray(presets) && presets.length > 0, 'Should fetch available user presets from DB/API');

  // 2. Stage 0 mechanical gate blocks unconfirmed runs
  assert.throws(
    () => validateWorkflowRequirements({ confirmRequirements: false, presets: [presets[0].id], formats: ['docx'], languages: ['zh'] }),
    /WORKFLOW_REQUIREMENTS_CONFIRMATION_REQUIRED/,
    'Should reject when confirmRequirements is false'
  );
  assert.throws(
    () => validateWorkflowRequirements({ confirmRequirements: true, presets: [], formats: ['docx'], languages: ['zh'] }),
    /WORKFLOW_REQUIREMENTS_CONFIRMATION_REQUIRED/,
    'Should reject when presets is empty'
  );

  // 3. Confirmed Stage 0 + --prepareOnly produces Context 1 dual artifacts (JSON + 1:1 MD) & Context 2 review
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-std-wf-gates-'));
  try {
    const prep = await produceStandardDeliverables({
      sourceFilePath: CN_TEMPLATE,
      modelCode: 'GATE-TEST',
      targetDir: tmpDir,
      presets: [presets[0].id],
      formats: ['docx', 'pdf'],
      languages: ['zh', 'en'],
      confirmRequirements: true,
      prepareOnly: true
    });

    assert.equal(prep.status, 'AWAITING_AGENT_PROOFREAD');
    assert.equal(prep.requiresAgentTranslation, true);
    assert.ok(fs.existsSync(prep.context1JsonPath), 'Should emit Context 1 universal JSON');
    assert.ok(fs.existsSync(prep.context1MdPath), 'Should emit Context 1 1:1 recognition MD');
    assert.ok(fs.existsSync(prep.reviewMdPath), 'Should emit Context 2 review MD');
    assert.ok(fs.readFileSync(prep.context1MdPath, 'utf8').includes('<table>'), 'Context 1 MD must preserve 1:1 table markup');

    // 4. Kit CLI --listPresets works cleanly
    const listRes = spawnSync('node', [KIT_RUNNER, '--listPresets'], { encoding: 'utf8' });
    assert.equal(listRes.status, 0, `--listPresets failed: ${listRes.stderr}`);
    const parsedList = JSON.parse(listRes.stdout);
    assert.ok(parsedList.count >= 1, 'Kit --listPresets should list at least 1 preset');

    // 5. Scenario-agnostic checks: arbitrary language ('ja'), 'none' preset, generic naming, and single-file universal audit
    const customReq = validateWorkflowRequirements({
      confirmRequirements: true,
      presets: ['none'],
      formats: ['docx'],
      languages: ['ja']
    });
    assert.deepEqual(customReq, { presets: ['none'], formats: ['docx'], languages: ['ja'] });
    assert.equal(
      formatDeliverableBaseName({ docId: 'SPEC-2026', lang: 'ja', presetLabel: 'none' }),
      'SPEC-2026_JA'
    );

    const projectedDocxPath = path.join(tmpDir, 'GATE-TEST_conformal_ja.docx');
    const cleanZip = await JSZip.loadAsync(fs.readFileSync(CN_TEMPLATE));
    const docXmlOrig = await cleanZip.file('word/document.xml').async('string');
    const sectPrMatch = docXmlOrig.match(/<w:sectPr[\s\S]*?<\/w:sectPr>/);
    const sectPrXml = sectPrMatch ? sectPrMatch[0] : '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr>';
    cleanZip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <w:body>
    <w:tbl>
      <w:tblPr>
        <w:tblW w:w="9781" w:type="dxa"/>
        <w:tblLayout w:type="fixed"/>
        <w:tblBorders>
          <w:top w:val="single" w:sz="4" w:space="0" w:color="000000"/>
          <w:left w:val="single" w:sz="4" w:space="0" w:color="000000"/>
          <w:bottom w:val="single" w:sz="4" w:space="0" w:color="000000"/>
          <w:right w:val="single" w:sz="4" w:space="0" w:color="000000"/>
          <w:insideH w:val="single" w:sz="4" w:space="0" w:color="000000"/>
          <w:insideV w:val="single" w:sz="4" w:space="0" w:color="000000"/>
        </w:tblBorders>
        <w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="108" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="108" w:type="dxa"/></w:tblCellMar>
      </w:tblPr>
      <w:tblGrid><w:gridCol w:w="3519"/><w:gridCol w:w="6262"/></w:tblGrid>
      <w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc><w:tcPr><w:gridSpan w:val="2"/><w:tcW w:w="9781" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:jc w:val="left"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:b/><w:bCs/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t>1. Device Identification</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:trPr><w:cantSplit/></w:trPr>
        <w:tc><w:tcPr><w:tcW w:w="3519" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:jc w:val="left"/><w:tabs><w:tab w:val="left" w:pos="400"/></w:tabs><w:ind w:left="400" w:hanging="400"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:b/><w:bCs/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t>1.1</w:t><w:tab/><w:t>Model:</w:t></w:r></w:p></w:tc>
        <w:tc><w:tcPr><w:tcW w:w="6262" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:jc w:val="left"/><w:ind w:left="0"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:eastAsia="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t>SPEC-2026</w:t></w:r></w:p></w:tc>
      </w:tr>
    </w:tbl>
    ${sectPrXml}
  </w:body>
</w:document>`);
    fs.writeFileSync(projectedDocxPath, await cleanZip.generateAsync({ type: 'nodebuffer' }));
    const tplTopo = await recognizeTemplateTopology(projectedDocxPath, { templateName: path.basename(projectedDocxPath) });
    const effConformalTopo = buildEffectiveTopology(tplTopo, {});

    const unapprovedAudit = await runUniversalDeliverableAudit({
      generatedDocxPaths: [projectedDocxPath],
      deliverables: [projectedDocxPath],
      pdfConverterUsed: false
    });
    assert.equal(unapprovedAudit.ok, false, 'Fail-Closed audit must reject missing approveContext2/targetTopology');

    const singleAudit = await runUniversalDeliverableAudit({
      generatedDocxPaths: [projectedDocxPath],
      deliverables: [projectedDocxPath],
      pdfConverterUsed: false,
      approveContext2: true,
      targetTopology: effConformalTopo,
      rawTopology: tplTopo,
      userPolicy: {}
    });
    assert.equal(singleAudit.ok, true, `Universal single-deliverable audit should pass: ${singleAudit.failures.join(', ')}`);
    assert.equal(singleAudit.docxAudit[0].completeness, '9/9');

    // 6. Reusable user-defined naming patterns (isolated temp L1 DB + CLI --listNamingPatterns + {date} token)
    const testDbPath = path.join(tmpDir, 'gates_user_config.db');
    const customPattern = userConfigDb.saveUserNamingPattern({
      name: 'Test Custom Date Format',
      pattern: '{date}_{docId}_{lang}_{preset}',
      description: 'Test reusable naming preset'
    }, testDbPath);
    registerOrchestratorL1Provider({
      ...userConfigDb,
      listUserNamingPatterns: () => userConfigDb.listUserNamingPatterns(testDbPath)
    });
    try {
      const patterns = await fetchAvailableNamingPatterns();
      assert.ok(patterns.some(p => p.id === customPattern.id), 'Saved naming pattern should be discoverable');
      assert.equal(
        formatDeliverableBaseName({
          docId: 'DOC-01',
          lang: 'en',
          presetLabel: 'ACME',
          outputNamePattern: customPattern.pattern,
          dateStr: '2026-11-29'
        }),
        '2026-11-29_DOC-01_EN_ACME'
      );

      const listNpRes = spawnSync('node', [KIT_RUNNER, '--listNamingPatterns'], { encoding: 'utf8' });
      assert.equal(listNpRes.status, 0, `--listNamingPatterns failed: ${listNpRes.stderr}`);
      const parsedNp = JSON.parse(listNpRes.stdout);
      assert.ok(parsedNp.count >= 1, 'Kit --listNamingPatterns should list at least 1 pattern');
    } finally {
      registerOrchestratorL1Provider(userConfigDb);
      userConfigDb.deleteUserNamingPattern(customPattern.id, testDbPath);
      userConfigDb.closeUserConfigDb(testDbPath);
    }
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('✓ test_standard_workflow_gates.mjs all assertions passed');
}

main().catch((err) => {
  process.stderr.write((err?.stack || err?.message || String(err)) + '\n');
  process.exit(1);
});
