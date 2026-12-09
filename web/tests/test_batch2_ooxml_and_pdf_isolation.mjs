import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { JSDOM } from 'jsdom';
import { DOMParser as XmlDomParser } from '@xmldom/xmldom';

if (!globalThis.DOMParser || !globalThis.XMLSerializer) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.DOMParser = dom.window.DOMParser;
  globalThis.XMLSerializer = dom.window.XMLSerializer;
}

import {
  W_NS,
  loadDocx,
  extractHeaderFooterData,
  normalizeDateString,
  updateHeaderFooterData,
  renumberRecord,
  enforceTableStandardBorders,
  transferDrawingToCell
} from '../src/ooxml-io.js';
import { renderUniversalFullWidthRow } from '../src/universal-editor-primitives.js';
import { normalizeWordBufferToDocx } from '../src/source-doc-normalizer.js';
import { normalizeDocxForLibreOfficePdf } from '../src/pdf-converter.js';

async function buildMinimalDocx({ documentBodyXml, headerXml = null, footerXml = null }) {
  const zip = new JSZip();
  const rels = [
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
  ];
  const docRels = [];
  const overrides = [
    '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
  ];
  const sectRefs = [];
  if (headerXml) {
    zip.file('word/header1.xml', headerXml);
    docRels.push('<Relationship Id="rIdHdr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>');
    overrides.push('<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>');
    sectRefs.push('<w:headerReference w:type="default" r:id="rIdHdr1"/>');
  }
  if (footerXml) {
    zip.file('word/footer1.xml', footerXml);
    docRels.push('<Relationship Id="rIdFtr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>');
    overrides.push('<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>');
    sectRefs.push('<w:footerReference w:type="default" r:id="rIdFtr1"/>');
  }
  const sectPr = `<w:sectPr>${sectRefs.join('')}<w:docGrid w:linePitch="312"/></w:sectPr>`;
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${documentBodyXml}${sectPr}</w:body></w:document>`;
  zip.file('[Content_Types].xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${overrides.join('')}</Types>`);
  zip.file('_rels/.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${rels.join('')}</Relationships>`);
  if (docRels.length > 0) {
    zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${docRels.join('')}</Relationships>`);
  }
  zip.file('word/document.xml', docXml);
  return { buffer: await zip.generateAsync({ type: 'nodebuffer' }), rawDocumentXml: docXml };
}

async function runTests() {
  console.log('=== [TEST] Batch 2 OOXML Read/Write Isolation & Non-MSDS PDF Normalization ===');

  // 1. [ISSUE-12] Strictly read-only loadDocx & exportArrayBuffer preservation
  {
    const bodyXml = `
      <w:tbl>
        <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
        <w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/><w:gridCol w:w="3000"/></w:tblGrid>
        <w:tr><w:trPr><w:cantSplit/></w:trPr>
          <w:tc><w:p><w:r><w:rPr><w:sz w:val="36"/></w:rPr><w:t>1. Instrument Overview</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Model</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>Range</w:t></w:r></w:p></w:tc>
        </w:tr>
        <w:tr>
          <w:tc><w:p><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>1.2  Accuracy:</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t>CAL-900</w:t></w:r></w:p></w:tc>
          <w:tc><w:p><w:r><w:t/></w:r></w:p></w:tc>
        </w:tr>
      </w:tbl>
      <w:p/>`;
    const headerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>CALIBRATION CERTIFICATE</w:t></w:r></w:p><w:p><w:r><w:t>Version: 2.1</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>CAL-900</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:hdr>`;
    const footerXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:tbl><w:tr><w:tc><w:p><w:r><w:t>MetroLab Inc.</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>2026-01-15</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t/></w:r></w:p></w:tc><w:tc><w:p><w:fldSimple w:instr="PAGE"/><w:r><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t>1</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:ftr>`;

    const { buffer } = await buildMinimalDocx({ documentBodyXml: bodyXml, headerXml, footerXml });
    const engine = await loadDocx(buffer, 'iso17025_calibration.docx');

    const serializedAfterLoad = new XmlDomParser().parseFromString(
      new globalThis.XMLSerializer().serializeToString(engine.documentXml),
      'application/xml'
    );
    assert.equal(serializedAfterLoad.getElementsByTagNameNS(W_NS, 'numPr').length, 1, 'loadDocx MUST NOT delete <w:numPr>');
    assert.equal(serializedAfterLoad.getElementsByTagNameNS(W_NS, 'b').length, 1, 'loadDocx MUST NOT mutate DOM to insert extra <w:b> on header row');
    const firstHeaderRow = serializedAfterLoad.getElementsByTagNameNS(W_NS, 'tr')[0];
    assert.equal(firstHeaderRow.getElementsByTagNameNS(W_NS, 'b').length, 0, 'Header row runs MUST keep 0 <w:b> in underlying XML DOM');

    const tblRec = engine.records.find((r) => r.kind === 'table' && r.part === 'word/document.xml');
    assert.equal(tblRec.section, 'Section 1', 'Pure L2 loadDocx must use neutral Section label');
    assert.equal(tblRec.rows[1].cells[0].sequence, true);

    const exportedBuf = Buffer.from(await engine.exportArrayBuffer());
    const exportedZip = await JSZip.loadAsync(exportedBuf);
    const exportedDocXml = await exportedZip.file('word/document.xml').async('string');
    assert.ok(exportedDocXml.includes('w:val="36"'), 'exportArrayBuffer MUST NOT invoke suppressOversizedRowHeights to shrink sz=36');
    assert.ok(exportedDocXml.includes('<w:numPr>'), 'exportArrayBuffer without explicit mutation MUST preserve <w:numPr>');

    // 2. [ISSUE-17] Neutral & externalized header/footer updates + borders + renumberRecord
    const hfBefore = extractHeaderFooterData(engine);
    assert.equal(hfBefore.title, 'CALIBRATION CERTIFICATE');
    assert.equal(hfBefore.version, 'V2.1');
    assert.equal(hfBefore.revisionDate, '2026-01-15');
    assert.equal(hfBefore.docCode, '', 'Pure L2 extractHeaderFooterData must NOT fabricate -MSDS docCode');

    updateHeaderFooterData(engine, { company: 'MetroLab Testing Ltd.', model: 'CAL-950', revisionDate: '2026-02-20' });
    const updatedHdr = engine.supportingXml['word/header1.xml'];
    const updatedFtr = engine.supportingXml['word/footer1.xml'];
    assert.ok(!updatedHdr.includes('物料安全数据表') && !updatedHdr.includes('MATERIAL SAFETY'), 'Must NOT inject MSDS title');
    assert.ok(!updatedFtr.includes('-MSDS'), 'Must NOT inject -MSDS suffix');
    assert.ok(!updatedFtr.includes('修订日期：'), 'Must NOT inject MSDS Chinese date prefix');
    assert.ok(updatedFtr.includes('MetroLab Inc.'), 'Without declared slot or companyPatterns, pure L2 MUST NOT blind-overwrite footer cell (0,0)');
    assert.ok(updatedFtr.includes('2026-02-20'), 'Matched ISO date cell in footer must still update cleanly');
    assert.ok(updatedFtr.includes('w:val="20"'), 'Must preserve native footer page sz=20 instead of forcing 18');

    // With explicit L1 slot declaration, footer entity slot updates cleanly
    updateHeaderFooterData(engine, { company: 'MetroLab Testing Ltd.', model: 'CAL-950', revisionDate: '2026-02-20' }, {
      headerFooterSchema: { slots: { footerEntityRowIndex: 0, footerEntityColIndex: 0, footerDateRowIndex: 0, footerDateColIndex: 1 } }
    });
    assert.ok(engine.supportingXml['word/footer1.xml'].includes('MetroLab Testing Ltd. CAL-950'), 'Must update footer entity+model when slot declared');
    const hdrDom = new XmlDomParser().parseFromString(engine.supportingXml['word/header1.xml'], 'application/xml');
    const hdrPPrs = Array.from(hdrDom.getElementsByTagNameNS(W_NS, 'pPr'));
    assert.ok(hdrPPrs.length >= 2 && hdrPPrs.every((pPr) => pPr.getElementsByTagNameNS(W_NS, 'jc').length <= 1), 'Must NOT append duplicate <w:jc> elements inside any <w:pPr>');

    // Adversarial: 3-column unconfigured footer & filename model heuristic opt-in guard
    const threeColFooterXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Approved By: QA</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Doc ID: ISO-17025</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>2026-01-15</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:ftr>`;
    const plainHdrXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:r><w:t>CALIBRATION REPORT</w:t></w:r></w:p></w:hdr>`;
    const bodyWithToken = `
      <w:tbl>
        <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
        <w:tblGrid><w:gridCol w:w="4500"/><w:gridCol w:w="4500"/></w:tblGrid>
        <w:tr><w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>1. Calibration Items</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Standard</w:t></w:r></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>1.2  10mm Bolt Gauge</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>ISO-17025 Clause</w:t></w:r></w:p></w:tc></w:tr>
      </w:tbl><w:p/>`;
    const { buffer: threeColBuf } = await buildMinimalDocx({ documentBodyXml: bodyWithToken, headerXml: plainHdrXml, footerXml: threeColFooterXml });
    const threeColEng = await loadDocx(threeColBuf, 'ISO-17025_2026-02.docx');
    const hfNeutral = extractHeaderFooterData(threeColEng);
    assert.equal(hfNeutral.model, '', 'Pure L2 extractHeaderFooterData MUST NOT guess model from filename when opt-in fallback is off');
    const hfOptIn = extractHeaderFooterData(threeColEng, { headerFooterSchema: { enableHeuristicModelFallback: true } });
    assert.equal(hfOptIn.model, 'ISO-17025', 'Explicit enableHeuristicModelFallback: true should opt-in cleanly');

    updateHeaderFooterData(threeColEng, { model: 'NEW-CAL', revisionDate: '2026-04-01' });
    const updatedThreeColFtr = threeColEng.supportingXml['word/footer1.xml'];
    assert.ok(updatedThreeColFtr.includes('Approved By: QA'), 'Must NOT overwrite (0,0) of 3-col footer without declared slot');
    assert.ok(updatedThreeColFtr.includes('Doc ID: ISO-17025'), 'Must NOT overwrite Doc ID cell');
    assert.ok(updatedThreeColFtr.includes('2026-04-01'), 'Must update matched ISO date cell cleanly');
    const docXmlAfterHf = new globalThis.XMLSerializer().serializeToString(threeColEng.documentXml);
    assert.ok(docXmlAfterHf.includes('ISO-17025 Clause'), 'Must NOT rewrite documentXml body occurrences via guessed placeholderTokens');

    const boltTbl = threeColEng.records.find((r) => r.kind === 'table' && r.part === 'word/document.xml');
    const digitChanges = renumberRecord(boltTbl);
    assert.deepEqual(digitChanges, [{ row: 1, from: '1.2', to: '1.1' }], 'renumberRecord MUST NOT skip labels starting with digits like 10mm Bolt');
    assert.equal(boltTbl.rows[1].cells[0].text.includes('10mm Bolt Gauge'), true);

    assert.equal(normalizeDateString('2026/05/09'), '2026-05-09', 'normalizeDateString must use consistent ISO separator');

    // Adversarial: boldSubheaders regression guard + renderUniversalFullWidthRow
    const fwRes = renderUniversalFullWidthRow(boltTbl, 1, ['Wear protective safety glasses during handling.', 'Pressure: 100 bar'], { boldSubheaders: true });
    assert.equal(fwRes, true);
    const updatedRowPs = Array.from(boltTbl.rows[1].node.getElementsByTagNameNS(W_NS, 'p'));
    const isRunBold = (r) => Array.from(r.getElementsByTagNameNS(W_NS, 'b')).some((b) => {
      const v = b.getAttributeNS(W_NS, 'val') ?? b.getAttribute('w:val');
      return v == null || !['0', 'false'].includes(v.toLowerCase());
    });
    const narrativeRuns = Array.from(updatedRowPs[0].getElementsByTagNameNS(W_NS, 'r'));
    assert.equal(narrativeRuns.some(isRunBold), false, 'Plain narrative paragraph under boldSubheaders=true MUST NOT be bolded');
    const kvRuns = Array.from(updatedRowPs[1].getElementsByTagNameNS(W_NS, 'r'));
    assert.equal(isRunBold(kvRuns[0]), true, 'KV label must stay bold');
    assert.equal(isRunBold(kvRuns[1]), false, 'KV value must stay unbolded');

    // Adversarial: transferDrawingToCell uses neutral image_ prefix and preserves XML extent
    const mockDrawingDoc = new globalThis.DOMParser().parseFromString('<w:drawing xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><wp:inline><wp:extent cx="900000" cy="700000"/><a:graphic><a:graphicData><a:blip r:embed="rId9"/></a:graphicData></a:graphic></wp:inline></w:drawing>', 'application/xml');
    const mockSrcEng = { mediaFiles: new Map([['word/media/sample.png', new Uint8Array([1, 2, 3])]]), relationshipMap: new Map([['rId9', 'media/sample.png']]) };
    const targetCell = { node: threeColEng.documentXml.getElementsByTagNameNS(W_NS, 'tc')[1], images: [], relationships: [] };
    assert.equal(transferDrawingToCell(mockSrcEng, threeColEng, mockDrawingDoc.documentElement, targetCell), true);
    assert.ok(!targetCell.relationships[0].target.includes('image_ghs_'), 'Media filename MUST use neutral prefix');
    assert.deepEqual(targetCell.images[0].extent, { cx: 900000, cy: 700000 }, 'Drawing extent must come from XML wp:extent');

    const nonMsdsSchema = {
      defaultTitles: { zh: '校准证书', en: 'CALIBRATION CERTIFICATE' },
      docCodeSuffix: '-ISO17025',
      dateSlot: { formattedPrefixEn: 'Calibrated On: ', formattedPrefixZh: '校准日期：' },
      slots: { footerEntityRowIndex: 0, footerEntityColIndex: 0, footerDateRowIndex: 0, footerDateColIndex: 1 }
    };
    updateHeaderFooterData(engine, { company: 'Apex Lab', model: 'STD-01', revisionDate: '2026-03-01', language: 'EN' }, { headerFooterSchema: nonMsdsSchema });
    assert.ok(engine.supportingXml['word/footer1.xml'].includes('Apex Lab STD-01-ISO17025'));
    assert.ok(engine.supportingXml['word/footer1.xml'].includes('Calibrated On: 2026-03-01'));

    enforceTableStandardBorders(tblRec, { outerBorder: { val: 'double', sz: '6' } });
    const tblXml = new globalThis.XMLSerializer().serializeToString(tblRec.rows[0].node.parentNode);
    assert.ok(tblXml.includes('w:val="double"') && tblXml.includes('w:sz="6"'), 'enforceTableStandardBorders must honor outerBorder');

    const seqChanges = renumberRecord(tblRec);
    assert.deepEqual(seqChanges, [{ row: 1, from: '1.2', to: '1.1' }]);
    assert.deepEqual(renumberRecord(tblRec, { protectedSections: [1] }), []);
    console.log('✅ PASS [1]: Read-only loadDocx, export preservation & externalized OOXML metadata verified');
  }

  // 3. [ISSUE-19] Non-MSDS ISO 17025 calibration report + Procurement BOM PDF normalization
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-batch2-iso-'));
  try {
    const isoPdfPath = path.join(tmpDir, 'iso17025_report.pdf');
    const bomPdfPath = path.join(tmpDir, 'procurement_bom.pdf');
    const pyGen = `
import pymupdf as fitz, sys
doc1 = fitz.open()
p1 = doc1.new_page(width=595, height=842)
p1.insert_text((45, 55), "ISO/IEC 17025 Calibration Certificate No. CAL-2026-088", fontsize=12)
# 4-col bordered table ending mid-page (y=90..210, y1r=0.25)
rows = [
    ["Parameter", "Nominal", "Measured", "Uncertainty"],
    ["DC Voltage", "10.000 V", "10.001 V", "0.002 V"],
    ["AC Current", "1.000 A", "0.999 A", "0.003 A"],
    ["Resistance", "100.0 Ohm", "100.02 Ohm", "0.05 Ohm"],
]
x0, y0, cw, rh = 45, 90, 125, 28
for r_idx, row in enumerate(rows):
    for c_idx, val in enumerate(row):
        rect = fitz.Rect(x0 + c_idx*cw, y0 + r_idx*rh, x0 + (c_idx+1)*cw, y0 + (r_idx+1)*rh)
        p1.draw_rect(rect)
        p1.insert_text((rect.x0 + 5, rect.y0 + 18), val, fontsize=10)
# Trailing standalone paragraphs well below the table
p1.insert_text((45, 260), "Accredited under ISO/IEC 17025:2017. Results relate only to items calibrated.", fontsize=10)
p1.insert_text((45, 290), "Approved Signatory: Dr. Jane Doe", fontsize=10)
doc1.save(sys.argv[1])

doc2 = fitz.open()
bp1 = doc2.new_page(width=595, height=842)
bp1.insert_text((45, 55), "Bill of Materials - Order PO-9921", fontsize=12)
bom_rows = [
    ["Part No", "Description", "Qty", "Unit Price"],
    ["RES-10K", "Resistor 10k 0603", "500", "USD 0.02"],
    ["CAP-100N", "Capacitor 100nF 50V", "200", "USD 0.05"],
]
for r_idx, row in enumerate(bom_rows):
    for c_idx, val in enumerate(row):
        rect = fitz.Rect(45 + c_idx*125, 90 + r_idx*28, 45 + (c_idx+1)*125, 90 + (r_idx+1)*28)
        bp1.draw_rect(rect)
        bp1.insert_text((rect.x0 + 5, rect.y0 + 18), val, fontsize=10)
bp2 = doc2.new_page(width=595, height=842)
bp2.insert_text((45, 85), "Payment Terms: Net 30 days upon delivery inspection.", fontsize=10)
doc2.save(sys.argv[2])

# Doc 3: Adversarial 24-row tall bordered table (y1 >= 750 inside near_page_bottom margin) followed by Page 2 standalone conclusion
doc3 = fitz.open()
tp1 = doc3.new_page(width=595, height=842)
tp1.insert_text((45, 55), "Tall Calibration Summary", fontsize=12)
for r_idx in range(24):
    row_y0 = 90 + r_idx * 27.5
    for c_idx in range(2):
        rect = fitz.Rect(45 + c_idx*240, row_y0, 45 + (c_idx+1)*240, row_y0 + 27.5)
        tp1.draw_rect(rect)
        tp1.insert_text((rect.x0 + 5, rect.y0 + 18), f"Item {r_idx+1}" if c_idx == 0 else f"{r_idx*2.5:.1f} V", fontsize=10)
tp2 = doc3.new_page(width=595, height=842)
tp2.insert_text((45, 85), "Approved Signatory: Dr. Jane Doe (End of Report)", fontsize=10)
doc3.save(sys.argv[3])

# Doc 4: Adversarial two-column page (left table + right independent prose at same Y)
doc4 = fitz.open()
cp1 = doc4.new_page(width=595, height=842)
for r_idx in range(4):
    for c_idx in range(2):
        rect = fitz.Rect(45 + c_idx*110, 100 + r_idx*30, 45 + (c_idx+1)*110, 100 + (r_idx+1)*30)
        cp1.draw_rect(rect)
        cp1.insert_text((rect.x0 + 5, rect.y0 + 18), f"K{r_idx}" if c_idx == 0 else f"V{r_idx}", fontsize=10)
cp1.insert_text((295, 130), "Right-column narrative notes that must stay outside the left table.", fontsize=10)
doc4.save(sys.argv[4])

# Doc 5: Adversarial mid-page 2-col table on Page 1 + right-aligned Page 2 top block (x0 >= innerColX0)
doc5 = fitz.open()
mp1 = doc5.new_page(width=595, height=842)
for r_idx in range(5):
    for c_idx in range(2):
        rect = fitz.Rect(45 + c_idx*240, 90 + r_idx*30, 45 + (c_idx+1)*240, 90 + (r_idx+1)*30)
        mp1.draw_rect(rect)
        mp1.insert_text((rect.x0 + 5, rect.y0 + 18), f"Param {r_idx}" if c_idx == 0 else f"Spec {r_idx}", fontsize=10)
mp2 = doc5.new_page(width=595, height=842)
mp2.insert_text((300, 75), "Authorized By: QA Manager (Page 2 Right Block)", fontsize=10)
doc5.save(sys.argv[5])

# Doc 6: Adversarial same-page closed 2-col table + right-aligned caption 8pt below bottom border
doc6 = fitz.open()
sp1 = doc6.new_page(width=595, height=842)
for r_idx in range(4):
    for c_idx in range(2):
        rect = fitz.Rect(45 + c_idx*240, 90 + r_idx*30, 45 + (c_idx+1)*240, 90 + (r_idx+1)*30)
        sp1.draw_rect(rect)
        sp1.insert_text((rect.x0 + 5, rect.y0 + 18), f"Field {r_idx}" if c_idx == 0 else f"Val {r_idx}", fontsize=10)
sp1.insert_text((300, 228), "Approved By: Director Smith (Same-Page Caption)", fontsize=10)
doc6.save(sys.argv[6])
`;
    const tallPdfPath = path.join(tmpDir, 'tall_closed.pdf');
    const twoColPdfPath = path.join(tmpDir, 'two_column.pdf');
    const midRightPdfPath = path.join(tmpDir, 'midpage_right_page2.pdf');
    const sameRightPdfPath = path.join(tmpDir, 'samepage_right_caption.pdf');
    execFileSync('python', ['-c', pyGen, isoPdfPath, bomPdfPath, tallPdfPath, twoColPdfPath, midRightPdfPath, sameRightPdfPath]);

    // Fail-Closed regex check in L3 normalizer (no silent catches)
    await assert.rejects(
      () => normalizeWordBufferToDocx(fs.readFileSync(isoPdfPath), 'bad_rule.pdf', {
        preferPyMuPdf: true,
        sourcePdfNormalizationRules: { codedLinePatterns: ['[unclosed_regex'] }
      }),
      /INVALID_NORMALIZATION_REGEX/
    );

    const isoRes = await normalizeWordBufferToDocx(fs.readFileSync(isoPdfPath), 'iso17025_report.pdf', { preferPyMuPdf: true });
    assert.equal(isoRes.convertedFrom, 'pdf');
    const isoZip = await JSZip.loadAsync(isoRes.buffer);
    const isoDocXml = await isoZip.file('word/document.xml').async('string');
    const isoDom = new XmlDomParser().parseFromString(isoDocXml, 'application/xml');
    const isoTbls = Array.from(isoDom.getElementsByTagNameNS(W_NS, 'tbl'));
    assert.equal(isoTbls.length, 1, 'ISO 17025 PDF must preserve 1 calibration table');
    const gridCols = Array.from(isoTbls[0].getElementsByTagNameNS(W_NS, 'gridCol')).map((n) => Number(n.getAttributeNS(W_NS, 'w') || n.getAttribute('w:w')));
    assert.deepEqual(gridCols, [2250, 2250, 2250, 2250], '4-col table grid MUST distribute 9000 dxa evenly instead of tcW=4500');
    const bodyChildren = Array.from(isoDom.getElementsByTagNameNS(W_NS, 'body')[0].childNodes).filter((n) => n.nodeType === 1);
    const bodyOutsideTableText = bodyChildren
      .filter((n) => (n.localName || n.nodeName.split(':').pop()) === 'p')
      .map((p) => p.textContent || '')
      .join('\n');
    assert.ok(bodyOutsideTableText.includes('Approved Signatory: Dr. Jane Doe'), 'Trailing body paragraph MUST remain outside <w:tbl>');

    const bomRes = await normalizeWordBufferToDocx(fs.readFileSync(bomPdfPath), 'procurement_bom.pdf', { preferPyMuPdf: true });
    const bomZip = await JSZip.loadAsync(bomRes.buffer);
    const bomDocXml = await bomZip.file('word/document.xml').async('string');
    const bomDom = new XmlDomParser().parseFromString(bomDocXml, 'application/xml');
    const bomBodyPs = Array.from(bomDom.getElementsByTagNameNS(W_NS, 'body')[0].childNodes)
      .filter((n) => n.nodeType === 1 && (n.localName || n.nodeName.split(':').pop()) === 'p')
      .map((p) => p.textContent || '')
      .join('\n');
    assert.ok(bomBodyPs.includes('Payment Terms: Net 30 days'), 'Next-page trailing BOM paragraph after mid-page table MUST stay outside <w:tbl>');

    const tallRes = await normalizeWordBufferToDocx(fs.readFileSync(tallPdfPath), 'tall_closed.pdf', { preferPyMuPdf: true });
    const tallDom = new XmlDomParser().parseFromString(await (await JSZip.loadAsync(tallRes.buffer)).file('word/document.xml').async('string'), 'application/xml');
    const tallBodyPs = Array.from(tallDom.getElementsByTagNameNS(W_NS, 'body')[0].childNodes)
      .filter((n) => n.nodeType === 1 && (n.localName || n.nodeName.split(':').pop()) === 'p')
      .map((p) => p.textContent || '')
      .join('\n');
    assert.ok(tallBodyPs.includes('Approved Signatory: Dr. Jane Doe'), '24-row bordered table ending near page bottom (y1>=750) MUST NOT swallow Page 2 conclusion');

    const twoColRes = await normalizeWordBufferToDocx(fs.readFileSync(twoColPdfPath), 'two_column.pdf', { preferPyMuPdf: true });
    const twoColDom = new XmlDomParser().parseFromString(await (await JSZip.loadAsync(twoColRes.buffer)).file('word/document.xml').async('string'), 'application/xml');
    const twoColBodyPs = Array.from(twoColDom.getElementsByTagNameNS(W_NS, 'body')[0].childNodes)
      .filter((n) => n.nodeType === 1 && (n.localName || n.nodeName.split(':').pop()) === 'p')
      .map((p) => p.textContent || '')
      .join('\n');
    assert.ok(twoColBodyPs.includes('Right-column narrative notes'), 'Two-column adjacent right-hand prose MUST NOT be swallowed into left table');

    const midRightRes = await normalizeWordBufferToDocx(fs.readFileSync(midRightPdfPath), 'midpage_right_page2.pdf', { preferPyMuPdf: true });
    const midRightDom = new XmlDomParser().parseFromString(await (await JSZip.loadAsync(midRightRes.buffer)).file('word/document.xml').async('string'), 'application/xml');
    const midRightBodyPs = Array.from(midRightDom.getElementsByTagNameNS(W_NS, 'body')[0].childNodes)
      .filter((n) => n.nodeType === 1 && (n.localName || n.nodeName.split(':').pop()) === 'p')
      .map((p) => p.textContent || '')
      .join('\n');
    assert.ok(midRightBodyPs.includes('Authorized By: QA Manager'), 'Page 2 right-aligned block (x0 >= innerColX0) after mid-page Page 1 table MUST NOT attach via in_inner_col');

    const sameRightRes = await normalizeWordBufferToDocx(fs.readFileSync(sameRightPdfPath), 'samepage_right_caption.pdf', { preferPyMuPdf: true });
    const sameRightDom = new XmlDomParser().parseFromString(await (await JSZip.loadAsync(sameRightRes.buffer)).file('word/document.xml').async('string'), 'application/xml');
    const sameRightBodyPs = Array.from(sameRightDom.getElementsByTagNameNS(W_NS, 'body')[0].childNodes)
      .filter((n) => n.nodeType === 1 && (n.localName || n.nodeName.split(':').pop()) === 'p')
      .map((p) => p.textContent || '')
      .join('\n');
    assert.ok(sameRightBodyPs.includes('Approved By: Director Smith'), 'Same-page closed 2-col table MUST NOT swallow tight right-aligned caption below tb[3]');
    console.log('✅ PASS [2]: ISO 17025, BOM, 24-row bordered table, two-col, mid-page Page 2 right block & same-page caption isolation verified');

    // 4. [ISSUE-14] normalizeDocxForLibreOfficePdf pure XML DOM safety
    const longParas = Array.from({ length: 12 }, (_, idx) => `<w:p><w:pPr><w:spacing w:line="300"/></w:pPr><w:r><w:t>Line ${idx + 1}</w:t></w:r></w:p>`).join('');
    const loTestBody = `
      <w:tbl>
        <w:tblPr><w:tblCellMar><w:top w:w="0" w:type="dxa"/><w:bottom w:w="0" w:type="dxa"/></w:tblCellMar></w:tblPr>
        <w:tr><w:trPr><w:cantSplit/></w:trPr><w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>Header</w:t></w:r></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/></w:tcPr>${longParas}</w:tc></w:tr>
      </w:tbl>`;
    const { buffer: loDocxBuf } = await buildMinimalDocx({ documentBodyXml: loTestBody });
    const loPath = path.join(tmpDir, 'lo_dom_test.docx');
    fs.writeFileSync(loPath, loDocxBuf);
    await normalizeDocxForLibreOfficePdf(loPath, { paginationPolicy: { maxCantSplitVisualLines: 15 } });
    const loZip = await JSZip.loadAsync(fs.readFileSync(loPath));
    const loXml = await loZip.file('word/document.xml').async('string');
    assert.ok(loXml.includes('w:linePitch="0"'), 'docGrid linePitch must be set to 0');
    assert.ok(!loXml.includes('w:w="45"'), 'MUST NOT rewrite zero cell margins to 45 dxa');
    assert.ok(!loXml.includes('<w:vAlign'), 'MUST NOT force <w:vAlign w:val="center"/> onto cells');
    const loDom = new XmlDomParser().parseFromString(loXml, 'application/xml');
    assert.equal(loDom.getElementsByTagNameNS(W_NS, 'cantSplit').length, 2, 'Should defer to SSOT paginationPolicy instead of hardcoded pCount >= 10');

    // Counter-probe: low maxCantSplitVisualLines leaves 12-line row cross-page splittable while keeping header row cantSplit
    const loPathLow = path.join(tmpDir, 'lo_dom_low.docx');
    fs.writeFileSync(loPathLow, loDocxBuf);
    await normalizeDocxForLibreOfficePdf(loPathLow, { paginationPolicy: { maxCantSplitVisualLines: 4 } });
    const loLowDom = new XmlDomParser().parseFromString(await (await JSZip.loadAsync(fs.readFileSync(loPathLow))).file('word/document.xml').async('string'), 'application/xml');
    assert.equal(loLowDom.getElementsByTagNameNS(W_NS, 'cantSplit').length, 1, 'Low maxCantSplitVisualLines must NOT force cantSplit on 12-line row');
    console.log('✅ PASS [3]: normalizeDocxForLibreOfficePdf XML DOM safety (no 45dxa, no forced vAlign, no pCount>=10)');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('✅ [TEST PASSED] Batch 2 OOXML Read/Write Isolation & PDF Normalizer tests 100% passed!');
}

runTests().catch((err) => {
  console.error('❌ [TEST FAILED]', err);
  process.exit(1);
});
