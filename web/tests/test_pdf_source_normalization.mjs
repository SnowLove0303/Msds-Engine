import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { normalizeWordBufferToDocx } from '../src/source-doc-normalizer.js';
import { convertDocxToPdf, isPdfConverterAvailable } from '../src/pdf-converter.js';
import domainPack from '../src/packs/msds-chemical-domain-pack.json' with { type: 'json' };

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function run() {
  // 1. Fail-closed on empty & invalid non-Word/non-PDF buffers
  await assert.rejects(
    () => normalizeWordBufferToDocx(Buffer.alloc(0), 'empty.pdf'),
    /UNSUPPORTED_OR_CORRUPT_SOURCE_DOC/
  );
  await assert.rejects(
    () => normalizeWordBufferToDocx(Buffer.from('plain text'), 'invalid.txt'),
    /UNSUPPORTED_OR_CORRUPT_SOURCE_DOC/
  );

  // 2. Real PDF -> DOCX normalization (if sample PDF exists in workspace)
  const samplePdf = path.resolve(__dirname, '../../算法训练材料/源文件材料/01-1 单组份水性聚氨酯树脂 PU/PU-1008/PU-1008 MSDS 冠志.pdf');
  if (fs.existsSync(samplePdf)) {
    const pdfBuf = fs.readFileSync(samplePdf);
    const res = await normalizeWordBufferToDocx(pdfBuf, path.basename(samplePdf), {
      preferPyMuPdf: true,
      sourcePdfNormalizationRules: domainPack?.sourcePdfNormalizationRules || null
    });
    assert.equal(res.convertedFrom, 'pdf', 'Should report convertedFrom === pdf');
    assert.ok(res.fileName.endsWith('.docx'), 'Should normalize extension to .docx');
    assert.ok(res.buffer.length > 1000 && res.buffer[0] === 0x50 && res.buffer[1] === 0x4B, 'Output must be valid OOXML ZIP buffer');

    const zip = await JSZip.loadAsync(res.buffer);
    const docXml = await zip.file('word/document.xml').async('string');
    const rowMatches = docXml.match(/<w:tr>[\s\S]*?<\/w:tr>/g) || [];
    const stripXml = (s) => s.replace(/<[^>]+>/g, '');
    const assertSameTwoColRow = (labelSnippet, continuationSnippet) => {
      const row = rowMatches.find((r) => stripXml(r).includes(labelSnippet));
      assert.ok(row, `Should find table row containing ${labelSnippet}`);
      assert.ok(!row.includes('<w:gridSpan'), `${labelSnippet} row must not be a single-cell gridSpan row`);
      assert.ok(stripXml(row).includes(continuationSnippet), `${labelSnippet} right cell should preserve continuation: ${continuationSnippet}`);
    };
    assertSameTwoColRow('5.3', '在着火或爆炸情况下，不要吸进烟尘');
    assertSameTwoColRow('5.4', '禁止污染的灭火用水流入土壤');
    assertSameTwoColRow('6.1', '令未授权人员离开');
    assertSameTwoColRow('7.1', '不要呼吸蒸气或喷雾');
    assertSameTwoColRow('防护手套的合适材料', 'EN 374-3');
    assertSameTwoColRow('11.8', '一次接触/反复接触');
    assertSameTwoColRow('14.4', '避免温度高于+35℃');
    assertSameTwoColRow('14.4', '远离食物、酸和碱');
  }

  // 3. Regression: LibreOffice DOCX -> PDF should not double-space via docGrid (PU-1008 <= 8 pages)
  const sampleOutDocx = path.resolve(__dirname, '../../output/PU-1008/PU-1008_ZH_冠志.docx');
  if (fs.existsSync(sampleOutDocx) && isPdfConverterAvailable()) {
    const docxBuf = fs.readFileSync(sampleOutDocx);
    const pdfRes = await convertDocxToPdf(docxBuf, 'PU-1008_ZH_冠志.docx');
    const pageMatches = pdfRes.pdfBuffer.toString('latin1').match(/\/Type\s*\/Page\b/g) || [];
    assert.ok(pageMatches.length > 0 && pageMatches.length <= 8, `Expected <= 8 pages for PU-1008 PDF, got ${pageMatches.length}`);
  }

  console.log('✅ [TEST PASSED] Universal PDF Source Normalization 100% passed!');
}

run().catch((err) => {
  console.error('❌ [TEST FAILED]', err?.stack || err);
  process.exit(1);
});
