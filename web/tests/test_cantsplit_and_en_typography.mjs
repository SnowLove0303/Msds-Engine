import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { resolveUserGovernanceContext } from '../src/user-config-db.js';
import { buildEffectiveTopology } from '../src/topology-classification-schema.js';
import { createWorkSession, executeFiveStepEditorPipeline, inspectTemplateSchema, registerL1ConfigProvider } from '../src/template-editor.js';
import * as userConfigDb from '../src/user-config-db.js';
import { extractContentEntities } from '../src/audit/four-layer-content-audit.js';

// 1. Audit prep: [象形图] placeholder must not count as CJK residue
const ent = extractContentEntities('GHS pictograms: [象形图] [图片]');
assert.equal(ent.cjkCharCount, 0);
console.log('[PASS] [AuditPrep] [象形图] placeholder excluded from CJK residue count');

// 2. L1 DB seeds EN language typography policy (Arial, 19) & GHS section title TM
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-cantsplit-'));
try {
  const dbPath = path.join(tmpDir, 'test_l1.db');
  const enGov = resolveUserGovernanceContext({ targetLang: 'en' }, dbPath);
  assert.equal(enGov.policy?.outlineAlignment?.fontFamily, 'Arial');
  assert.equal(enGov.policy?.outlineAlignment?.fontSize, 19);
  assert.equal(enGov.tmMap['6. 泄漏应急处理'], '6. Accidental release measures');
  assert.equal(enGov.tmMap['7. 操作处置与储存'], '7. Handling and storage');
  assert.equal(enGov.tmMap['11. 毒理学资料'], '11. Toxicological information');
  assert.equal(enGov.tmMap['13. 废弃处置'], '13. Disposal considerations');
  console.log('[PASS] [L1] EN typography policy (Arial 19) & 4 GHS TM entries seeded');

  // 3. End-to-end: tpl_guocai_en_formal (raw 宋体 24) + EffectiveTopology + context2 -> Arial 19 + S15 bold + cantSplit
  registerL1ConfigProvider(userConfigDb);
  const schema = await inspectTemplateSchema('tpl_guocai_en_formal');
  const effTopo = buildEffectiveTopology(schema?.topology, enGov.policy);
  assert.equal(effTopo.typographyProfile.fontFamily, 'Arial');
  assert.equal(effTopo.typographyProfile.valueFontSize, '19');
  assert.equal(effTopo.typographyProfile.labelFontSize, '19');

  const outDocx = path.join(tmpDir, 'test_en_guocai.docx');
  const session = await createWorkSession({ templateKey: 'tpl_guocai_en_formal', language: 'en' }, tmpDir);
  const fakeCtx2 = {
    unifiedNodes: {
      '15': [
        { roleParamsKey: 'SUB_LABEL', textCn: '符合下列法规要求：', textEn: 'Complies with the following regulatory requirements:', boldLabel: true }
      ]
    }
  };
  await executeFiveStepEditorPipeline(session, {
    operations: [
      { op: 'writeCell', sectionNumber: 15, rowIndex: 1, cellIndex: 0, text: 'Complies with the following regulatory requirements:', bold: true, roleParamsKey: 'SUB_LABEL' }
    ],
    context2: fakeCtx2,
    typographyProfile: effTopo.typographyProfile,
    outputPath: outDocx,
    autoClear: false,
    autoProject: true
  });

  const outZip = await JSZip.loadAsync(fs.readFileSync(outDocx));
  const docXml = await outZip.file('word/document.xml').async('string');
  assert.ok(docXml.includes('<w:cantSplit/>'), 'Output DOCX must contain <w:cantSplit/> on normal body rows');
  const { DOMParser } = await import('@xmldom/xmldom');
  const xmlDoc = new DOMParser().parseFromString(docXml, 'text/xml');
  const tbls = Array.from(xmlDoc.getElementsByTagName('w:tbl'));
  let bodySz24Count = 0;
  let bodySz19Count = 0;
  let bodyArialCount = 0;
  for (const tbl of tbls) {
    const trs = Array.from(tbl.getElementsByTagName('w:tr'));
    for (let rIdx = 1; rIdx < trs.length; rIdx++) {
      for (const szEl of Array.from(trs[rIdx].getElementsByTagName('w:sz'))) {
        const v = szEl.getAttribute('w:val');
        if (v === '24') bodySz24Count++;
        if (v === '19') bodySz19Count++;
      }
      for (const rfEl of Array.from(trs[rIdx].getElementsByTagName('w:rFonts'))) {
        if (rfEl.getAttribute('w:ascii') === 'Arial') bodyArialCount++;
      }
    }
  }
  assert.equal(bodySz24Count, 0, `Expected 0 sz="24" runs in body rows (rIdx>=1), got ${bodySz24Count}`);
  assert.ok(bodySz19Count > 0, 'Expected sz="19" runs in body rows');
  assert.ok(bodyArialCount > 0, 'Expected Arial runs in body rows');
  console.log(`[PASS] [L2] EN_Guocai body rows rendered in Arial sz="19" (${bodySz19Count} runs, 0 sz="24") with <w:cantSplit/>`);
} finally {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore win32 sqlite handle */ }
}
