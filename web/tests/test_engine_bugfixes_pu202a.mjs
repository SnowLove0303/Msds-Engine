import assert from 'node:assert/strict';
import {
  auditBilingualSegmentFidelity,
  classifyOutlineHierarchy
} from '../src/context-universal-governor.js';
import { compileTopologyOps } from '../src/topology-matcher.js';
import { auditContentClassificationConformance } from '../src/universal-mechanical-audit.js';

// 1. Polarity conservation accepts standard English prohibition verbs (e.g., Prevent)
const pol = auditBilingualSegmentFidelity(
  '禁止污染的灭火用水流入土壤，地下水或地表水中。',
  'Prevent contaminated firefighting water from entering soil, groundwater or surface water.'
);
assert.equal(pol.ok, true, `Expected polarity check to pass for Prevent, got: ${JSON.stringify(pol.issues)}`);

// 2. Outline hierarchy keeps sibling KV_INLINE after hanging group + value line at currentGroupLevel=1
const outline = classifyOutlineHierarchy([
  '2.4 防范说明',
  '预防措施：',
  'P264 作业后彻底清洗。',
  '事故响应：',
  'P302+P352 如皮肤沾染：用水充分清洗。',
  '安全储存：P405 储存处须加锁。',
  '废弃处置：P501 处置内装物/容器。'
]);
const storageNode = outline.find((n) => n.text.includes('安全储存'));
const disposalNode = outline.find((n) => n.text.includes('废弃处置'));
assert.equal(storageNode?.hierarchyLevel, 1, `Expected 安全储存 hierarchyLevel=1, got ${storageNode?.hierarchyLevel}`);
assert.equal(disposalNode?.hierarchyLevel, 1, `Expected 废弃处置 hierarchyLevel=1, got ${disposalNode?.hierarchyLevel}`);

// 3. preGridHeaderItem in English mode must use cellsEn[0] and never leak cellsCn[0]
const ctx2PreGrid = {
  modelCode: 'TEST-PREGRID',
  validation: { isValid: true },
  sections: {
    3: {
      sectionNumber: 3,
      items: [
        { role: 'SECTION_HEADER', textCn: '3. 成分', textEn: '3. Composition' },
        { role: 'SUB_LABEL', rowIndex: 1, seq: '3.2', cellsCn: ['3.2成分', '', ''], cellsEn: ['3.2 Ingredients', '', ''] },
        { role: 'TABLE_HEADER', rowIndex: 2, cellsCn: ['名称', 'CAS', '浓度'], cellsEn: ['Name', 'CAS', 'Conc'] },
        { role: 'MULTI_COL_DATA', rowIndex: 3, cellsCn: ['水', '7732-18-5', '100%'], cellsEn: ['Water', '7732-18-5', '100%'] }
      ]
    }
  }
};
const tplSchema = {
  language: 'en',
  sections: {
    3: {
      sectionNumber: 3,
      rows: [
        { rowIndex: 0, cellsCount: 1, cells: [{ text: '3. Composition' }] },
        { rowIndex: 1, cellsCount: 3, isMultiCol: true, cells: [{ text: '3.2 Ingredients' }, { text: '' }, { text: '' }] },
        { rowIndex: 2, cellsCount: 3, isMultiCol: true, isHeader: true, cells: [{ text: 'Name' }, { text: 'CAS' }, { text: 'Conc' }] },
        { rowIndex: 3, cellsCount: 3, isMultiCol: true, cells: [{ text: 'A' }, { text: '1' }, { text: '1%' }] }
      ]
    }
  }
};
const compiled = compileTopologyOps(ctx2PreGrid, tplSchema, { language: 'en' });
const preHdrOp = compiled.operations.find((op) => op.op === 'writeCell' && op.sectionNumber === 3 && op.rowIndex === 1 && op.cellIndex === 0);
assert.equal(preHdrOp?.text, '3.2 Ingredients', `Expected English preGridHeaderItem, got: ${preHdrOp?.text}`);

// 4. Split-node VALUE_LINE paragraph audit must resolve to VALUE_LINE (hierarchyLevel=2) instead of EXPLANATION (0 dxa)
const mockEffectiveTopology = {
  typographyProfile: {
    fontFamily: 'SimSun',
    valueFontSize: '21',
    labelFontSize: '21',
    seqFontSize: '21',
    tabStops: { tierA: 610, tierB: 610, tier2: 610 },
    outlineAlignmentPolicy: {
      indentStepDxa: 610,
      indentTiersDxa: [0, 610, 1220, 1830, 2440],
      roleMappings: {
        SEQUENCED_LABEL: { indentTierIndex: 0, boldLabel: true, align: 'left' },
        SUB_LABEL: { indentTierIndex: 1, boldLabel: true, align: 'left' },
        VALUE_LINE: { indentTierIndex: 2, boldLabel: false, align: 'left' },
        EXPLANATION: { indentTierIndex: 0, boldLabel: false, align: 'left' }
      }
    }
  }
};
const mockOutputTopology = {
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
              text: '2.4 防范说明\n安全储存：\nP405 储存处须加锁。',
              styleProto: {
                paragraphs: [
                  { text: '2.4\t防范说明', indentLeft: 610, indentHanging: 610, bold: true, sz: '21', align: 'left' },
                  { text: '安全储存：', indentLeft: 1220, indentHanging: 0, bold: true, sz: '21', align: 'left' },
                  { text: 'P405 储存处须加锁。', indentLeft: 1830, indentHanging: 0, bold: false, sz: '21', align: 'left' }
                ]
              }
            }
          ]
        }
      ]
    }
  ]
};
const mockCtx2Structured = {
  unifiedNodes: {
    2: [
      { gridType: 'full_width', lineIndex: 1, textCn: '2.4 防范说明', hierarchyLevel: 0, roleParam: { roleKey: 'SEQUENCED_LABEL' } },
      {
        gridType: 'full_width',
        lineIndex: 2,
        textCn: '安全储存：P405 储存处须加锁。',
        labelText: '安全储存：',
        valueText: 'P405 储存处须加锁。',
        valueRole: 'VALUE_LINE',
        hasSplitParts: true,
        hierarchyLevel: 1,
        roleParam: { roleKey: 'SUB_LABEL' }
      }
    ]
  }
};
const auditRes = auditContentClassificationConformance({
  outputTopology: mockOutputTopology,
  effectiveTopology: mockEffectiveTopology,
  ctx2Structured: mockCtx2Structured
});
const indentErrors = auditRes.findings.filter((f) => f.ruleId === 'CLASSIFICATION_INDENT_MISMATCH');
assert.equal(indentErrors.length, 0, `Expected 0 CLASSIFICATION_INDENT_MISMATCH, got: ${JSON.stringify(indentErrors)}`);

console.log('✅ [TEST PASSED] All 4 L2 bugfixes verified 100%!');
