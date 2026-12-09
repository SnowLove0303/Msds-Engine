import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { auditBilingualSegmentFidelity } from '../src/context-universal-governor.js';
import * as userConfigDb from '../src/user-config-db.js';
import { createWorkSession, executeFiveStepEditorPipeline, registerL1ConfigProvider } from '../src/template-editor.js';
import { buildFourLayerAuditMatrix } from '../src/audit/four-layer-content-audit.js';

const { resolveUserGovernanceContext } = userConfigDb;
registerL1ConfigProvider(userConfigDb);

// 1. [ISSUE-01] IUPAC chemical-name locants exempted, genuine exogenous numbers still blocked
const nmpRes = auditBilingualSegmentFidelity(
  '可能存在透皮吸收N－甲基吡咯烷酮的危险。',
  'Risk of percutaneous absorption of N-Methyl-2-pyrrolidone (NMP).'
);
assert.equal(nmpRes.ok, true, `Expected NMP IUPAC name to pass, got ${JSON.stringify(nmpRes.issues)}`);

const nepRes = auditBilingualSegmentFidelity(
  'N-乙基吡咯烷酮（NEP）',
  '1-Ethylpyrrolidin-2-one (NEP)'
);
assert.equal(nepRes.ok, true, `Expected NEP IUPAC name to pass, got ${JSON.stringify(nepRes.issues)}`);

const exoRes = auditBilingualSegmentFidelity(
  '冲洗眼睛。',
  'Rinse eyes for at least 20 minutes.'
);
assert.equal(exoRes.ok, false);
assert.ok(exoRes.issues.some((i) => i.ruleId === 'OVER_TRANSLATION_EXOGENOUS'));
console.log('[PASS] [ISSUE-01] IUPAC locants exempted while genuine exogenous numbers remain blocked');

// 2. [ISSUE-02] L1 default mediaSlotRules + morphToFullWidth + renderUniversalFullWidthRow transfers PNG pictograms
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-picto-'));
try {
  const dbPath = path.join(tmpDir, 'test_l1.db');
  const gov = resolveUserGovernanceContext({}, dbPath);
  assert.ok(Array.isArray(gov.policy?.mediaSlotRules) && gov.policy.mediaSlotRules.length > 0, 'Expected default mediaSlotRules');

  const srcWithPicto = path.resolve('算法训练材料/源文件材料/01-1 单组份水性聚氨酯树脂 PU/PU-202A/PU-202A msds_CN 冠志.docx');
  const outDocx = path.join(tmpDir, 'out_picto.docx');
  const session = await createWorkSession({ language: 'zh' }, tmpDir);
  await executeFiveStepEditorPipeline(session, {
    operations: [
      {
        op: 'morphToFullWidth',
        sectionNumber: 2,
        rowIndex: 1,
        content: '2.2 标签要素\nGHS象形图：[象形图]\n信号词：危险',
        options: {
          isFullWidthOutline: true,
          isStructuredFullWidth: true,
          l1Policy: gov.policy,
          sourceDocxPath: srcWithPicto,
          lineMetas: [
            { roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, boldLabel: true, textCn: '2.2 标签要素' },
            { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, boldLabel: true, textCn: 'GHS象形图：' },
            { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, boldLabel: true, textCn: '信号词：危险' }
          ]
        }
      }
    ],
    outputPath: outDocx,
    sourceDocxPath: srcWithPicto,
    autoClear: false,
    autoProject: false
  });

  const outZip = await JSZip.loadAsync(fs.readFileSync(outDocx));
  const mediaFiles = Object.keys(outZip.files).filter((k) => /^word\/media\//i.test(k) && !outZip.files[k].dir);
  const docXml = await outZip.file('word/document.xml').async('string');
  const drawingCount = (docXml.match(/<w:drawing\b/g) || []).length;
  assert.ok(mediaFiles.length >= 2, `Expected >=2 media files in output DOCX, got ${mediaFiles.length}`);
  assert.ok(drawingCount >= 2, `Expected >=2 <w:drawing> nodes in output DOCX, got ${drawingCount}`);
  console.log(`[PASS] [ISSUE-02] Transferred ${mediaFiles.length} media files & ${drawingCount} <w:drawing> nodes via morphToFullWidth`);

  // 3. [PROP-01] Four-layer matrix detects media conservation
  const matrix = await buildFourLayerAuditMatrix({
    sourcePath: srcWithPicto,
    targetDir: tmpDir,
    docId: 'out_picto',
    modelCode: 'out_picto',
    deliverables: [outDocx]
  });
  assert.ok(matrix.layer1.mediaCount >= 2);
  assert.equal(matrix.deliverables[0].mediaMissingRisk, false);
  console.log('[PASS] [PROP-01] Four-layer audit matrix tracks DOCX media conservation');
} finally {
  try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore win32 sqlite handle */ }
}
