import assert from 'node:assert/strict';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import { computeSafeSeqTabStopDxa } from '../src/topology-classification-schema.js';
import { applyUnifiedTypographyProjection } from '../src/editor/typography-projector.js';
import { renderUniversalFullWidthRow } from '../src/editor/full-width-renderer.js';
import { auditDeliverableFingerprintsAndRoles } from '../src/audit/layout-health-audit.js';
import { W_NS } from '../src/ooxml-io.js';

const parser = new DOMParser();
const serializer = new XMLSerializer();

// 1. computeSafeSeqTabStopDxa: 2-digit stays compact (420), 4-char (9.12/10.3) exceeds 420 to prevent tab collision
{
  const tabStops = { tierA: 420, tierB: 560 };
  const s2 = computeSafeSeqTabStopDxa({ seqText: '1.1', tabStops, seqFontSize: 21, seqFontFamily: '宋体' });
  assert.equal(s2, 420, '2-digit seq 1.1 should remain compact at 420 dxa');
  const s4 = computeSafeSeqTabStopDxa({ seqText: '9.12', tabStops: { tierA: 420, tier3: 420 }, seqFontSize: 21, seqFontFamily: '宋体' });
  assert.ok(s4 > 420, `4-char seq 9.12 must exceed 420 dxa to avoid tab-stop jump, got ${s4}`);
  const s4b = computeSafeSeqTabStopDxa({ seqText: '10.3', tabStops: { tierA: 420, tier3: 420 }, seqFontSize: 21, seqFontFamily: 'Times New Roman' });
  assert.ok(s4b > 420, `4-char seq 10.3 must exceed 420 dxa, got ${s4b}`);
  const s3Clamp = computeSafeSeqTabStopDxa({ seqText: '9.14', tabStops: { tierA: 420, tierB: 601, tier3: 601 }, seqFontSize: 21, seqFontFamily: '宋体' });
  assert.equal(s3Clamp, 500, `Oversized template tier3=601 must clamp down to 500 dxa for 9.14, got ${s3Clamp}`);
}

// 2. typography-projector: 2-col center -> left, single-col explicit left=0/firstLine=0, empty 2-col value bold stripped
{
  const doc = parser.parseFromString(`
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:tbl>
          <w:tr><w:tc><w:p><w:r><w:t>13. Handling</w:t></w:r></w:p></w:tc></w:tr>
          <w:tr>
            <w:tc><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:t>Method:</w:t></w:r></w:p></w:tc>
            <w:tc><w:p><w:pPr><w:rPr><w:b/></w:rPr></w:pPr></w:p></w:tc>
          </w:tr>
          <w:tr>
            <w:tc><w:p><w:pPr><w:ind w:firstLine="420"/></w:pPr><w:r><w:t>Regulation 591</w:t></w:r></w:p></w:tc>
          </w:tr>
        </w:tbl>
      </w:body>
    </w:document>`, 'text/xml');
  applyUnifiedTypographyProjection({ documentXml: doc }, {
    isEnglish: true,
    preserveMultiColCenter: true,
    typographyProfile: { isEnglish: true, fontFamily: 'Times New Roman', valueFontSize: 20, tabStops: { tierA: 420 } }
  });
  const trs = doc.getElementsByTagNameNS(W_NS, 'tr');
  const r1Tcs = trs[1].getElementsByTagNameNS(W_NS, 'tc');
  const lblJc = r1Tcs[0].getElementsByTagNameNS(W_NS, 'jc')[0]?.getAttributeNS(W_NS, 'val');
  assert.equal(lblJc, 'left', '2-col label center alignment must be overridden to left');
  const emptyValB = r1Tcs[1].getElementsByTagNameNS(W_NS, 'pPr')[0]?.getElementsByTagNameNS(W_NS, 'b').length;
  assert.equal(emptyValB, 0, 'Empty 2-col VALUE cell must strip inherited <w:b/> from pPr/rPr');
  const r2Ind = trs[2].getElementsByTagNameNS(W_NS, 'ind')[0];
  assert.equal(r2Ind?.getAttributeNS(W_NS, 'firstLine'), '0', 'Single-col body must explicitly zero firstLine=0');
  assert.equal(r2Ind?.getAttributeNS(W_NS, 'left'), '0', 'Single-col body must explicitly zero left=0');
}

// 3. full-width-renderer: SUB_LABEL prefix match + drawing L2 relative indent under SUB_LABEL
{
  const drawDoc = parser.parseFromString(`
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body><w:tbl><w:tr><w:tc><w:p><w:t>2. Hazards</w:t></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:t>x</w:t></w:p></w:tc></w:tr></w:tbl></w:body>
    </w:document>`, 'text/xml');
  const drawTbl = drawDoc.getElementsByTagNameNS(W_NS, 'tbl')[0];
  const drawRec = {
    engine: { documentXml: drawDoc },
    rows: [
      { node: drawTbl.getElementsByTagNameNS(W_NS, 'tr')[0], cells: [{ node: drawTbl.getElementsByTagNameNS(W_NS, 'tc')[0], text: '2. Hazards' }] },
      { node: drawTbl.getElementsByTagNameNS(W_NS, 'tr')[1], cells: [{ node: drawTbl.getElementsByTagNameNS(W_NS, 'tc')[1], text: 'x' }] }
    ]
  };
  const fakeDrawing = drawDoc.createElementNS(W_NS, 'drawing');
  renderUniversalFullWidthRow(drawRec, 1, [
    '2.2 Label elements',
    'GHS pictograms:',
    { isDrawing: true, srcEngine: { documentXml: drawDoc }, drawingNodes: [fakeDrawing] }
  ], {
    effectiveTopology: { typographyProfile: { tabStops: { tierA: 420 }, outlineAlignmentPolicy: { indentStepDxa: 360 } } },
    docSeqTabStopDxa: 420,
    lineMetas: [
      { roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, textCn: '2.2 标签要素', textEn: '2.2 Label elements' },
      { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, boldLabel: true, boldValue: false, textCn: 'GHS-象形图：[象形图]', textEn: 'GHS pictograms: [Pictogram]' }
    ]
  });
  const ps = drawTbl.getElementsByTagNameNS(W_NS, 'tr')[1].getElementsByTagNameNS(W_NS, 'p');
  const picLabelInd = ps[1].getElementsByTagNameNS(W_NS, 'ind')[0]?.getAttributeNS(W_NS, 'left');
  const picLabelBold = ps[1].getElementsByTagNameNS(W_NS, 'b').length > 0;
  const drawingInd = ps[2].getElementsByTagNameNS(W_NS, 'ind')[0]?.getAttributeNS(W_NS, 'left');
  assert.equal(picLabelInd, '780', 'GHS pictograms label must keep L1 indent 780 dxa');
  assert.equal(picLabelBold, true, 'GHS pictograms label must be bold');
  assert.equal(drawingInd, '1140', 'Drawing under SUB_LABEL must receive L2 relative indent 1140 dxa');
}

// 4. auditDeliverableFingerprintsAndRoles: preset S1 slot-matcher exemption (FP/FN) + footer model/noise-prefix rejection
{
  const ctx2 = {
    sections: {
      '1': [
        { labelCn: '1.1 产品名称：', textCn: '1.1 产品名称： PU-8112', valueCn: 'PU-8112' },
        { labelCn: '供应商地址：', textCn: '供应商地址： Room 1106, Tel 82567990' }
      ],
      '15': [{ textCn: 'Decree No. 591' }]
    }
  };
  const userPolicy = {
    identitySlotPolicies: {
      entitySlotMatchers: [
        { field: 'companyName', fieldAliases: ['supplier_name', 'companyName', 'entity'], labelPattern: '供应商名称|Name of supplier' },
        { field: 'address', fieldAliases: ['supplier_address', 'address'], labelPattern: '供应商地址|Supplier address' },
        { field: 'tel', fieldAliases: ['phone', 'tel'], labelPattern: 'Tel|电话' }
      ]
    }
  };
  const hfSchema = {
    docCodePattern: '([A-Za-z0-9_-]+)-MSDS',
    requireFooterDocCode: true,
    dateSlot: {
      labelPatterns: ['修订日期', 'Revision\\s*Date'],
      noisePrefixPattern: '^P(?=(?:修订日期|Revision|Date|\\d))'
    }
  };
  const presetOk = auditDeliverableFingerprintsAndRoles({
    outputPlainText: '1.1 产品名称： PU-8112\nDecree No. 591',
    context2: ctx2,
    entityPreset: {
      id: 'preset_guocai_cn',
      entity: '国彩',
      fieldOverrides: { supplier_address: 'New Addr', phone: '99999999' }
    },
    userPolicy,
    footerParagraphs: ['广州国彩新材料有限公司 P500 PU-8112-MSDS', '修订日期：2026年12月11日'],
    modelCode: 'PU-8112',
    headerFooterSchema: hfSchema
  });
  assert.equal(presetOk.ok, true, 'Cross-preset swap must map snake_case fieldOverrides to camelCase matchers and allow P500 entity text');

  const unoverriddenAddressDropped = auditDeliverableFingerprintsAndRoles({
    outputPlainText: '1.1 产品名称： PU-8112\nDecree No. 591',
    context2: ctx2,
    entityPreset: { id: 'preset_only_name', entity: '国彩' },
    userPolicy
  });
  assert.equal(unoverriddenAddressDropped.ok, false, 'Preset without address/tel override must NOT exempt dropped address/tel numbers');

  const productDropped = auditDeliverableFingerprintsAndRoles({
    outputPlainText: 'Decree No. 591',
    context2: ctx2,
    entityPreset: { id: 'preset_guocai_cn', entity: '国彩' },
    userPolicy
  });
  assert.equal(productDropped.ok, false, 'Dropped S1 product model 8112 must still fail fingerprint check');

  const s15Missing = auditDeliverableFingerprintsAndRoles({
    outputPlainText: 'PU-8112',
    context2: ctx2,
    entityPreset: { id: 'preset_guocai_cn', entity: '国彩' },
    userPolicy
  });
  assert.equal(s15Missing.ok, false, 'Missing S15 number 591 must still fail');

  const badFooter = auditDeliverableFingerprintsAndRoles({
    outputPlainText: 'PU-8112\nDecree No. 591',
    context2: ctx2,
    entityPreset: { id: 'preset_guocai_cn', entity: '国彩' },
    userPolicy,
    footerParagraphs: ['广州冠志新材料科技有限公司 PEA-4139-MSDS', 'P修订日期：2026年08月05日'],
    modelCode: 'PU-8112',
    headerFooterSchema: hfSchema
  });
  assert.equal(badFooter.ok, false);
  assert.ok(badFooter.findings.some((f) => f.ruleId === 'FOOTER_MODEL_MISMATCH'));
  assert.ok(badFooter.findings.some((f) => f.ruleId === 'FOOTER_NOISE_PREFIX'));
}

console.log('TEST_PU8112_INVARIANTS_PASS');
