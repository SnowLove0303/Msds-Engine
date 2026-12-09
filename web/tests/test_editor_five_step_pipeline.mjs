import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  unpackMultiSeqKvRow,
  unpackMultiColPackedRow,
  projectColonTextToTopologyRow,
  sanitizeDegreeAndPunctuation
} from '../src/context-universal-governor.js';
import {
  createWorkSession,
  applyCompanyPreset,
  executeFiveStepEditorPipeline,
  registerL1ConfigProvider
} from '../src/template-editor.js';
import * as userConfigDb from '../src/user-config-db.js';
import { recognizeDocumentUniversal } from '../src/recognition-engine.js';

const { saveUserPreset, deleteUserPreset, closeUserConfigDb } = userConfigDb;
registerL1ConfigProvider(userConfigDb);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CN_TEMPLATE = path.resolve(__dirname, '../public/templates/正式模板_MSDS_CN_冠志(1).docx');
const DOMAIN_PACK = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../src/packs/msds-chemical-domain-pack.json'), 'utf8'));
const ZH_UNIT_POLICY = { unitFormattingRules: DOMAIN_PACK.unitFormattingRules, channel: 'zh' };
const EN_UNIT_POLICY = { unitFormattingRules: DOMAIN_PACK.unitFormattingRules, channel: 'en' };

async function main() {
  // 1. L2 Pure structure-driven unpackers & L1-driven channel spacing normalization
  const bareSeq = unpackMultiSeqKvRow('9.5水溶性： 9.6粘度/25℃：', '可混溶的\n<500 mPa.s');
  assert.equal(bareSeq[1].value, '<500 mPa.s', 'Without L1 channel policy, L2 must not inject hardcoded mPa·s replacement');

  const multiSeqZh = unpackMultiSeqKvRow('9.5水溶性： 9.6粘度/25℃：', '可混溶的\n<500 mPa.s', ZH_UNIT_POLICY);
  assert.equal(multiSeqZh.length, 2);
  assert.equal(multiSeqZh[0].label, '9.5 水溶性：');
  assert.equal(multiSeqZh[0].value, '可混溶的');
  assert.equal(multiSeqZh[1].label, '9.6 粘度/25℃：');
  assert.equal(multiSeqZh[1].value, '<500 mPa.s');

  const multiSeqEn = unpackMultiSeqKvRow('9.5 Water solubility: 9.6 Viscosity/25℃:', 'Miscible\n<500 mPa.s', EN_UNIT_POLICY);
  assert.equal(multiSeqEn[1].label, '9.6 Viscosity/25 °C:');
  assert.equal(multiSeqEn[1].value, '<500 mPa·s');

  const packedComp = unpackMultiColPackedRow([
    '物质A\n物质B',
    '100-00-1\n7732-18-5',
    '＞35\n55-65'
  ], ZH_UNIT_POLICY);
  assert.equal(packedComp.length, 2);
  assert.deepEqual(packedComp[0], ['物质A', '100-00-1', '＞35']);
  assert.deepEqual(packedComp[1], ['物质B', '7732-18-5', '55-65']);

  const kvProj = projectColonTextToTopologyRow('氟化橡胶 –FKM:厚度≧0.4mm；穿透时间≧480 min.', '2_COL_KV', ZH_UNIT_POLICY);
  assert.equal(kvProj.length, 2);
  assert.equal(kvProj[0], '氟化橡胶 –FKM:');
  assert.equal(kvProj[1], '厚度≥0.4 mm；穿透时间≥480 min');
  assert.equal(sanitizeDegreeAndPunctuation('9.1外观：', ZH_UNIT_POLICY), '9.1 外观：');

  // 2. Five-step editor pipeline + user_presets priority + CAS/numeric fingerprint verification
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-five-step-'));
  const savedPreset = saveUserPreset({
    name: 'E2E Five-Step Corp',
    entity: 'FIVE_STEP_CORP',
    language: 'zh',
    headerFooter: { company: 'Test Universal Polymer Ltd.' },
    fieldOverrides: { '1_supplier_name': 'Test Universal Polymer Ltd.' },
    isDefault: false
  });

  try {
    const session = await createWorkSession(CN_TEMPLATE, tmpDir);
    const outPath = path.join(tmpDir, 'five_step_out.docx');
    const context2Stub = {
      components: [{ name: '物质A', cas: '111-76-2', conc: '20%' }],
      physicalProperties: [{ label: '闪点', value: '100 °C' }]
    };

    const res = await executeFiveStepEditorPipeline(session, {
      context2: context2Stub,
      outputPath: outPath,
      operations: [
        { op: 'applyPreset', presetKey: savedPreset.id, modelCode: 'UNI-500' },
        { op: 'writeCell', sectionNumber: 3, rowIndex: 3, cellIndex: 0, text: '物质A' },
        { op: 'writeCell', sectionNumber: 3, rowIndex: 3, cellIndex: 1, text: '111-76-2' },
        { op: 'writeCell', sectionNumber: 3, rowIndex: 3, cellIndex: 2, text: '20%' },
        { op: 'writeCell', sectionNumber: 9, rowIndex: 1, cellIndex: 1, text: '100 °C' }
      ]
    });

    assert.equal(res.success, true);
    assert.equal(res.stepsCompleted, 5);
    assert.ok(fs.existsSync(outPath));
    assert.equal(res.fingerprintCheck.ok, true);

    const outUni = await recognizeDocumentUniversal(fs.readFileSync(outPath), { sourceName: 'five_step_out.docx' });
    assert.ok(outUni.tables.length >= 16);

    const presetCheck = applyCompanyPreset(session, savedPreset.id, { modelCode: 'UNI-500' });
    assert.notEqual(presetCheck.success, false);
  } finally {
    deleteUserPreset(savedPreset.id);
    closeUserConfigDb();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('✓ test_editor_five_step_pipeline.mjs all assertions passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
