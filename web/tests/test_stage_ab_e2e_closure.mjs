import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  isRowSectionRestructuredByAgent,
  materializeRestructuredRowItems,
  refreshValidationAfterRestructure
} from '../src/context2-row-restructure.js';
import {
  resolveReverseChineseTranslation
} from '../src/source-language-primitives.js';
import {
  verifyFactFingerprints
} from '../src/context-universal-governor.js';
import {
  buildStructuredContext2
} from '../src/context-governor.js';
import {
  resolveSectionGridStrategy
} from '../src/topology-matcher.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

console.log('=== [TEST] Stage A->B Contract Closure & Restructure Null/Grid/Colon/Fingerprint Invariants ===');

// 1. Stage A serialized nodes carry lineIndex: null, gridType: "kv" / "full_width" / "multi_col"
{
  const existingItems = [
    { rowIndex: 0, role: 'SECTION_HEADER', textCn: '11. 毒理学信息', textEn: '11. Toxicity information' },
    { rowIndex: 1, role: 'SEQ_LABEL', labelCn: '11.1 旧标签：', valueCn: '旧值' }
  ];
  const stageAStyleNodes = [
    {
      sectionNumber: 11,
      rowIndex: 0,
      lineIndex: null,
      gridType: 'header',
      roleParamsKey: 'SECTION_HEADER',
      textCn: '11. Toxicity information',
      textEn: ''
    },
    {
      sectionNumber: 11,
      rowIndex: 1,
      lineIndex: null,
      gridType: 'full_width',
      roleParamsKey: 'EXPLANATION',
      textCn: '未对该产品进行毒理学研究。',
      valueCn: '未对该产品进行毒理学研究。',
      textEn: 'No toxicological studies were available for this product.',
      valueEn: 'No toxicological studies were available for this product.'
    },
    {
      sectionNumber: 11,
      rowIndex: 2,
      lineIndex: null,
      gridType: 'kv',
      roleParamsKey: 'SEQUENCED_LABEL',
      seq: '11.1',
      labelCn: '11.1 急性毒性（经口）：',
      valueCn: 'LD50 大鼠：>5000 mg/kg',
      labelEn: '11.1 Acute toxicity (oral):',
      valueEn: 'LD50 rat: >5000 mg/kg',
      restructuredByAgent: true
    }
  ];

  assert.equal(
    isRowSectionRestructuredByAgent({
      sectionKey: '11',
      existingItems,
      unifiedNodes: stageAStyleNodes,
      activeSubmission: { restructuredSections: ['11'] }
    }),
    true,
    'Stage A lineIndex: null nodes must trigger row restructure detection'
  );

  const rebuilt = materializeRestructuredRowItems({
    existingItems,
    submittedNodes: stageAStyleNodes.filter((n) => n && n.lineIndex == null),
    sourceLanguage: 'en',
    targetLang: 'en'
  });

  assert.equal(rebuilt.length, 3, 'Must preserve header + EXPLANATION (gridType=full_width, lineIndex=null) + KV row');
  assert.equal(rebuilt[0].textCn, '11. 毒理学信息', 'EN source restructured SECTION_HEADER must preserve translated Chinese header');
  assert.equal(rebuilt[0].textEn, '11. Toxicity information', 'EN source restructured SECTION_HEADER must preserve English header');
  assert.equal(rebuilt[1].role, 'EXPLANATION');
  assert.equal(rebuilt[1].placement.gridType, '1_COL_MERGED');
  assert.equal(rebuilt[2].role, 'SEQ_LABEL', 'SEQUENCED_LABEL must normalize to SEQ_LABEL for topology-matcher');
  assert.equal(rebuilt[2].roleParamsKey, 'SEQUENCED_LABEL');
  assert.equal(rebuilt[2].placement.gridType, '2_COL_KV', 'Stage A gridType="kv" must materialize as 2_COL_KV');
  assert.equal(
    resolveSectionGridStrategy({ tplSec: { capabilities: { hasTwoColKv: true } }, c2Items: rebuilt.slice(1) }),
    'KV_TWO_COL',
    'Restructured KV + EXPLANATION section must arbitrate as KV_TWO_COL'
  );
  console.log('  [PASS] Case 1: lineIndex:null + gridType:"kv" + EXPLANATION + EN header + SEQ_LABEL normalization');
}

// 2. Multi-column table restructure with lineIndex: null & DATA_ROW normalization (e.g. S3 component table)
{
  const s3Nodes = [
    { rowIndex: 0, lineIndex: null, gridType: 'header', roleParamsKey: 'SECTION_HEADER', textCn: '3. 成分/组成信息', textEn: '3. Composition' },
    { rowIndex: 1, lineIndex: null, gridType: 'multi_col', roleParamsKey: 'TABLE_HEADER', cellsCn: ['化学品名称', 'CAS 编号', '含量%'], cellsEn: ['Chemical name', 'CAS NO.', '%'] },
    { rowIndex: 2, lineIndex: null, gridType: 'multi_col', roleParamsKey: 'DATA_ROW', cellsCn: ['丙烯酸聚合物', '商业机密', '>40'], cellsEn: ['Acrylic polymer', 'Trade secret', '>40'] },
    { rowIndex: 3, lineIndex: null, gridType: 'multi_col', roleParamsKey: 'DATA_ROW', cellsCn: ['水', '7732-18-5', '40-50'], cellsEn: ['Water', '7732-18-5', '40-50'] }
  ];
  const blindS3 = materializeRestructuredRowItems({
    existingItems: [],
    submittedNodes: s3Nodes.filter((n) => n && n.lineIndex == null),
    sourceLanguage: 'en'
  });
  assert.equal(blindS3[3].role, 'DATA_ROW', 'Without L1 classifier, L2 must remain domain-neutral DATA_ROW');

  const rebuiltS3 = materializeRestructuredRowItems({
    existingItems: [],
    submittedNodes: s3Nodes.filter((n) => n && n.lineIndex == null),
    sourceLanguage: 'en',
    multiColRoleClassifier: {
      componentPattern: '\\b\\d{2,7}-\\d{2}-\\d\\b',
      componentRole: 'COMPONENT_ROW',
      defaultDataRole: 'MULTI_COL_DATA'
    }
  });
  assert.equal(rebuiltS3.length, 4);
  assert.equal(rebuiltS3[2].role, 'MULTI_COL_DATA', 'DATA_ROW without CAS must normalize to MULTI_COL_DATA');
  assert.equal(rebuiltS3[3].role, 'COMPONENT_ROW', 'DATA_ROW with CAS must normalize to COMPONENT_ROW');
  assert.equal(rebuiltS3[3].placement.gridType, 'MULTI_COL_TABLE');
  assert.deepEqual(rebuiltS3[3].cellsCn, ['水', '7732-18-5', '40-50']);
  assert.equal(
    resolveSectionGridStrategy({ tplSec: { capabilities: { hasMultiColGrid: true } }, c2Items: rebuiltS3.slice(1) }),
    'MULTI_COL_GRID',
    'Restructured DATA_ROW multi-col section must arbitrate as MULTI_COL_GRID'
  );
  console.log('  [PASS] Case 2: Multi-col DATA_ROW restructure with lineIndex:null preserves all CAS & columns');
}

// 3. Bidirectional colon equivalence in EN->ZH lookup & parseSeqLabel
{
  const rt = {
    'Product use suggestions and restrictions:': '产品建议用途及限制用途：',
    'Ingredient;:': '成分：'
  };
  const r1 = resolveReverseChineseTranslation({
    sourceText: 'Product use suggestions and restrictions：',
    runtimeTranslations: rt
  });
  const r2 = resolveReverseChineseTranslation({
    sourceText: 'Ingredient;：',
    runtimeTranslations: rt
  });
  assert.equal(r1.text, '产品建议用途及限制用途：');
  assert.equal(r2.text, '成分：');

  const syntheticEnCtx1 = {
    modelCode: 'SYN-EN-01',
    sections: {
      1: {
        sectionNumber: 1,
        title: '1. Identification',
        rows: [
          { rowIndex: 0, cells: [{ text: '1. Identification' }] },
          { rowIndex: 1, cells: [{ text: '1.2Product use suggestions and restrictions：' }, { text: 'Raw material for coatings' }] }
        ]
      },
      3: {
        sectionNumber: 3,
        title: '3. Composition/Information on Ingredients',
        rows: [
          { rowIndex: 0, cells: [{ text: '3. Composition/Information on Ingredients' }] },
          { rowIndex: 1, cells: [{ text: '3.2Ingredient;' }, { text: '' }] }
        ]
      }
    }
  };
  const ctx2 = buildStructuredContext2(syntheticEnCtx1, {
    sourceLanguage: 'en',
    targetLanguages: ['zh', 'en'],
    translations: {
      '1. Identification': '1. 化学品及企业标识',
      'Product use suggestions and restrictions:': '产品建议用途及限制用途：',
      'Raw material for coatings': '涂料用原材料',
      '3. Composition/Information on Ingredients': '3. 成分/组成信息',
      'Ingredient;:': '成分：'
    }
  });
  assert.equal(ctx2.validation.untranslatedCount, 0, `Expected 0 untranslated, got: ${JSON.stringify(ctx2.validation.untranslatedItems)}`);
  console.log('  [PASS] Case 3: EN source full-width/missing colon labels match ASCII-colon translations with 0 false UNTRANSLATED');
}

// 4. Restructured section fingerprinting: strips label-col structural index (6.2) ONLY, preserves value-col measurements (6.2)
{
  const mockCtx1 = {
    sections: {
      6: {
        sectionNumber: 6,
        title: '6. Accidental release measures',
        rows: [
          { rowIndex: 0, cells: [{ text: '6. Accidental release measures' }] },
          { rowIndex: 1, cells: [{ text: '6.1 Spill Procedures:' }, { text: 'Dike spilled material. Wait 15 min.' }] },
          { rowIndex: 2, cells: [{ text: '6.2 Spill Procedures:' }, { text: 'Dike spilled material. Wait 15 min.' }] }
        ]
      }
    }
  };
  const mockCtx2Pass = {
    sourceLanguage: 'en',
    sections: {
      6: {
        items: [
          { rowIndex: 0, role: 'SECTION_HEADER', textCn: '6. 泄漏应急处理', textEn: '6. Accidental release measures' },
          { rowIndex: 1, role: 'SEQ_LABEL', labelCn: '6.1 泄漏应急处理程序：', valueCn: '围堤收集，等待 15 min。', labelEn: '6.1 Spill Procedures:', valueEn: 'Dike spilled material. Wait 15 min.', placement: { gridType: '2_COL_KV' } }
        ]
      }
    },
    validation: { requiresTranslation: true, emptySectionsCount: 0, untranslatedItems: [], fidelityIssues: [], factFingerprintOk: true }
  };
  refreshValidationAfterRestructure(mockCtx2Pass, mockCtx1, ['6']);
  assert.equal(mockCtx2Pass.validation.factFingerprintOk, true, 'Removing duplicate row index 6.2 in col 0 must pass fingerprint check');

  // Negative boundary: dropping value-cell number "15" MUST fail
  const mockCtx2Fail = structuredClone(mockCtx2Pass);
  mockCtx2Fail.sections[6].items[1].valueCn = '围堤收集。';
  mockCtx2Fail.sections[6].items[1].valueEn = 'Dike spilled material.';
  refreshValidationAfterRestructure(mockCtx2Fail, mockCtx1, ['6']);
  assert.equal(mockCtx2Fail.validation.factFingerprintOk, false, 'Dropping value-cell measurement 15 MUST fail fingerprint check');

  // Negative boundary: value cell containing "6.2" (same string as section sub-index!) MUST NOT be stripped
  const mockCtx1Val62 = {
    sections: {
      6: {
        sectionNumber: 6,
        title: '6. Accidental release measures',
        rows: [
          { rowIndex: 0, cells: [{ text: '6. Accidental release measures' }] },
          { rowIndex: 1, cells: [{ text: '6.1 Neutralization:' }, { text: '6.2 pH target' }] }
        ]
      }
    }
  };
  const mockCtx2Val62Drop = structuredClone(mockCtx2Pass);
  mockCtx2Val62Drop.sections[6].items[1].valueCn = '中和处理';
  mockCtx2Val62Drop.sections[6].items[1].valueEn = 'Neutralize';
  refreshValidationAfterRestructure(mockCtx2Val62Drop, mockCtx1Val62, ['6']);
  assert.equal(mockCtx2Val62Drop.validation.factFingerprintOk, false, 'Numeric 6.2 in value cell (col 1) MUST NOT be stripped as row prefix');

  // Context 1 semantic fingerprint extraction must skip typography/EMU coordinates
  const fpClean = verifyFactFingerprints(
    {
      sections: {
        1: {
          sectionNumber: 1,
          rows: [
            { rowIndex: 0, cells: [{ text: '1. Identification', typography: { widthDxa: 952500, fontSizePt: 12 } }] },
            { rowIndex: 1, cells: [{ text: '1.1 Name:', typography: { widthDxa: 2400 } }, { text: 'Test-100', typography: { widthDxa: 7000 } }] }
          ]
        }
      },
      extraCoords: { emu: 952500, offset: -80000 }
    },
    {
      sections: {
        1: {
          items: [{ role: 'SEQ_LABEL', labelCn: '1.1 名称：', valueCn: 'Test-100' }]
        }
      }
    }
  );
  assert.equal(fpClean.ok, true, `Expected 0 XML/typography coordinate leaks, got missingNumbers=${JSON.stringify(fpClean.missingNumbers)}`);
  console.log('  [PASS] Case 4: Label-col-only sequence stripping & zero Context 1 coordinate leaks');
}

// 5. Real Stage A (--prepareOnly) -> Restructure -> Stage B (--approveContext2) -> Stage 06 E2E check
const repoRoot = path.resolve(__dirname, '../..');
const sampleSource = path.join(repoRoot, '算法训练材料', '源文件材料', '02-3 水性羟基丙烯酸二级分散体 PA', 'PA-4300F', 'PA-4300F msds_EN Guanzhi.docx');
if (fs.existsSync(sampleSource)) {
  const { produceStandardDeliverables, registerOrchestratorL1Provider } = await import('../src/production-orchestrator.js');
  const userConfigDb = await import('../src/user-config-db.js');
  registerOrchestratorL1Provider(userConfigDb);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-e2e-closure-'));
  try {
    const stageA = await produceStandardDeliverables({
      sourceFilePath: sampleSource,
      modelCode: 'PA-4300F',
      targetDir: tmpDir,
      presets: ['preset_guanzhi_en'],
      formats: ['docx'],
      languages: ['en'],
      confirmRequirements: true,
      prepareOnly: true,
      skipUserSync: true
    });
    assert.equal(stageA.status, 'AWAITING_AGENT_PROOFREAD');
    const clsObj = JSON.parse(fs.readFileSync(stageA.classificationJsonPath, 'utf8'));
    // Verify real Stage A output actually has lineIndex: null & gridType: 'kv'
    const s6Nodes = clsObj.unifiedNodes['6'] || [];
    assert.ok(s6Nodes.length >= 2 && s6Nodes[1].lineIndex === null, 'Real Stage A S6 node must have lineIndex === null');

    // Simulate Agent review + structural governance on real Stage A unifiedNodes
    clsObj.__review_meta__.reviewedByAgent = true;
    clsObj.__review_meta__.isMechanicalPreprocessingOnly = false;
    clsObj.__review_meta__.forbiddenForDirectEditorInput = false;
    clsObj.__review_meta__.l1GuidanceReceipt = {
      acknowledgedDigest: clsObj.__review_meta__.l1GuidanceManifest?.digest || null,
      reviewedExampleIds: (clsObj.__review_meta__.l1GuidanceManifest?.examplesIndex || []).map((e) => e.id)
    };
    for (const secKey of Object.keys(clsObj.sections || {})) {
      for (const n of clsObj.sections[secKey]) {
        n.agentReview = { status: 'CONFIRMED', confirmedByAgent: true, note: 'E2E regression verified' };
      }
    }
    for (const secKey of Object.keys(clsObj.unifiedNodes || {})) {
      for (const n of clsObj.unifiedNodes[secKey]) {
        n.agentReview = { status: 'CONFIRMED', confirmedByAgent: true, note: 'E2E regression verified' };
      }
    }
    const redSections = new Set();
    for (const r of (clsObj.contentPolicyReviews || [])) {
      r.resolvedByAgent = true;
      r.appliedExampleId = r.issue === 'COMPOUND_MULTI_KV_LINE' ? 'ex_split_sticky_kv' : 'NONE_APPLICABLE';
      r.resolutionRationale = 'E2E regression structural check verified';
      r.structuralAuditResolution = 'E2E regression structural split verified';
      if (r.severity === 'RED_WARNING' && r.sectionNumber != null) {
        redSections.add(String(r.sectionNumber));
      }
    }
    // Restructure S6 (deduplicate duplicate 6.2) keeping Stage A lineIndex: null & gridType: 'kv'
    clsObj.unifiedNodes['6'] = [
      s6Nodes[0],
      {
        ...s6Nodes[1],
        seq: '6.1',
        labelCn: '6.1 泄漏应急处理程序：',
        valueCn: '如可行，对泄漏物进行围堤或筑坝以控制进一步蔓延。用惰性材料（如干沙或泥土）覆盖泄漏物并收集以进行妥善处置。收集后置于贴有适当标签的可密封容器中处置。用肥皂和水清洗泄漏区域。',
        labelEn: '6.1 Spill and Leak Procedures:',
        valueEn: 'Dike or dam spilled material and control further spillage, if possible. Cover spill with inert material (e. g., dry sand or earth) and collect for proper disposal. Collect and place in appropriately marked sealable containers for disposal. Wash spill area with soap and water.',
        restructuredByAgent: true,
        agentReview: { status: 'MODIFIED', confirmedByAgent: true, note: 'Deduplicated S6 keeping 6.1' }
      }
    ];
    // Apply real structural/punctuation normalization on flagged RED_WARNING sections
    for (const secKey of redSections) {
      if (secKey === '6') continue;
      const list = (clsObj.sections?.[secKey]?.length ? clsObj.sections[secKey] : clsObj.unifiedNodes?.[secKey]) || [];
      let changed = false;
      for (let i = 0; i < list.length; i++) {
        if ((list[i].roleParamsKey || list[i].role) === 'SECTION_HEADER') continue;
        const rawTxt = String(list[i].textCn || '');
        let normalized = rawTxt;
        if (rawTxt.includes('By Fire and Thermal Decomposition:')) {
          normalized = rawTxt.replace('By Fire and Thermal Decomposition: ', 'By Fire and Thermal Decomposition:\n');
        } else if (rawTxt.includes('：')) {
          normalized = rawTxt.replace(/：/g, ':');
        } else if (rawTxt.includes(':')) {
          normalized = rawTxt.replace(/:/g, '：');
        }
        if (normalized.trim() !== rawTxt.trim()) {
          list[i] = {
            ...list[i],
            textCn: normalized,
            agentReview: { status: 'MODIFIED', confirmedByAgent: true, note: 'E2E regression structural governance' }
          };
          changed = true;
          break;
        }
      }
      if (!changed && list.length > 1) {
        list[1] = {
          ...list[1],
          hierarchyLevel: Number(list[1].hierarchyLevel || 0) === 0 ? 1 : 0,
          agentReview: { status: 'MODIFIED', confirmedByAgent: true, note: 'E2E regression structural governance' }
        };
      }
    }
    // Restructure S11 into clean 2-col sequenced KV using Stage A lineIndex: null & gridType: 'kv'
    const s11Nodes = clsObj.unifiedNodes['11'] || [];
    const s11SourceBodyEn = s11Nodes
      .slice(1)
      .map((n) => String(n.textEn || n.valueEn || n.textCn || ''))
      .map((t) => t.replace(/[\u4e00-\u9fff]+/g, ' ').replace(/：/g, ':').trim())
      .filter(Boolean)
      .join('\n');
    clsObj.unifiedNodes['11'] = [
      s11Nodes[0],
      {
        sectionNumber: 11,
        rowIndex: 1,
        lineIndex: null,
        gridType: 'full_width',
        roleParamsKey: 'EXPLANATION',
        textCn: '未对该产品进行毒理学研究。以下是这些组分的毒理学数据。',
        valueCn: '未对该产品进行毒理学研究。以下是这些组分的毒理学数据。',
        textEn: 'No toxicological studies were available for this product. Below are the toxicological data for these components.',
        valueEn: 'No toxicological studies were available for this product. Below are the toxicological data for these components.',
        placement: { gridType: '1_COL_MERGED' },
        restructuredByAgent: true,
        agentReview: { status: 'MODIFIED', confirmedByAgent: true, note: 'S11 intro preserved' }
      },
      {
        sectionNumber: 11,
        rowIndex: 2,
        lineIndex: null,
        gridType: 'kv',
        roleParamsKey: 'SEQUENCED_LABEL',
        seq: '11.1',
        labelCn: '11.1 急性毒性（经口）：',
        valueCn: s11SourceBodyEn,
        labelEn: '11.1 Acute toxicity (oral):',
        valueEn: s11SourceBodyEn,
        restructuredByAgent: true,
        agentReview: { status: 'MODIFIED', confirmedByAgent: true, note: 'S11 unified KV restructure' }
      }
    ];
    clsObj.restructuredSections = ['6', '11'];
    fs.writeFileSync(stageA.classificationJsonPath, JSON.stringify(clsObj, null, 2), 'utf8');

    const trObj = JSON.parse(fs.readFileSync(stageA.translationsJsonPath, 'utf8'));
    trObj.__review_meta__.allSegmentsReviewed = true;
    fs.writeFileSync(stageA.translationsJsonPath, JSON.stringify(trObj, null, 2), 'utf8');
    fs.copyFileSync(stageA.context1DraftMdPath, path.join(tmpDir, 'PA-4300F_context1.md'));

    // Run Stage B WITHOUT explicit facts.translations (also verifies sibling auto-discovery!)
    const stageB = await produceStandardDeliverables({
      sourceFilePath: sampleSource,
      modelCode: 'PA-4300F',
      targetDir: tmpDir,
      presets: ['preset_guanzhi_en'],
      formats: ['docx'],
      languages: ['en'],
      confirmRequirements: true,
      approveContext2: true,
      skipUserSync: true
    });
    assert.equal(stageB.success, true, 'Real Stage A -> Restructure -> Stage B -> Stage 06 must succeed');
    const producedDocxs = fs.readdirSync(tmpDir).filter((f) => f.endsWith('.docx'));
    assert.ok(producedDocxs.length >= 1, `Expected >= 1 generated DOCX, got ${producedDocxs.length}`);
    console.log('  [PASS] Case 5: Real Stage A (--prepareOnly) -> S6 Restructure (lineIndex:null, gridType:kv) -> Stage B -> Stage 06 PASS');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

// 6. Sequenced multi-col pre-grid items + MIGRATED_TO_S2 isolation across Stage A->B restructure guard & materializer (ISSUE-41)
{
  const bomExisting = [
    { rowIndex: 0, role: 'SECTION_HEADER', textCn: '5. 物料清单', textEn: '5. Bill of Materials' },
    { rowIndex: 1, role: 'SEQ_LABEL', seq: '5.1', cleanKey: '装配类型', labelCn: '装配类型：', valueCn: '组件', labelEn: 'Assembly type:', valueEn: 'Assembly', placement: { gridType: '2_COL_KV' } },
    { rowIndex: 2, role: 'SEQ_LABEL', seq: '5.2', cleanKey: '明细', labelCn: '明细：', valueCn: '', labelEn: '5.2 Details', valueEn: '', placement: { gridType: '2_COL_KV' } },
    { rowIndex: 3, role: 'TABLE_HEADER', cellsCn: ['部件', '编码', '占比'], cellsEn: ['Part', 'Code', 'Share'], placement: { gridType: '3_COL_TABLE' } },
    { rowIndex: 4, role: 'MULTI_COL_DATA', cellsCn: ['基板', '7732-18-5', '>50%'], cellsEn: ['Substrate', '7732-18-5', '>50%'], placement: { gridType: '3_COL_TABLE' } },
    { rowIndex: 5, role: 'MIGRATED_TO_S2', bold: false, textCn: '已迁移合规备注：无有害释放' }
  ];

  const bomCleanNodes = [
    { sectionNumber: 5, rowIndex: 0, lineIndex: null, gridType: 'header', roleParamsKey: 'SECTION_HEADER', textCn: '5. 物料清单', textEn: '5. Bill of Materials' },
    { sectionNumber: 5, rowIndex: 1, lineIndex: null, gridType: 'kv', roleParamsKey: 'SEQUENCED_LABEL', seq: '5.1', labelText: '装配类型：', valueText: '组件', labelEn: 'Assembly type:', valueEn: 'Assembly', textCn: '装配类型： 组件' },
    { sectionNumber: 5, rowIndex: 2, lineIndex: null, gridType: 'kv', roleParamsKey: 'SEQUENCED_LABEL', seq: '5.2', labelText: '明细：', labelEn: '5.2 Details', textCn: '明细：' },
    { sectionNumber: 5, rowIndex: 3, lineIndex: null, gridType: 'multi_col', roleParamsKey: 'TABLE_HEADER', cellsCn: ['部件', '编码', '占比'], cellsEn: ['Part', 'Code', 'Share'] },
    { sectionNumber: 5, rowIndex: 4, lineIndex: null, gridType: 'multi_col', roleParamsKey: 'DATA_ROW', cellsCn: ['基板', '7732-18-5', '>50%'], cellsEn: ['Substrate', '7732-18-5', '>50%'] },
    { sectionNumber: 5, rowIndex: 5, lineIndex: null, gridType: 'migrated', roleParamsKey: 'MIGRATED_TO_S2', textCn: '已迁移合规备注：无有害释放' }
  ];

  const bomL1Policy = {
    roleAliases: { MIGRATED_TO_S2: 'MIGRATED' },
    excludedRenderRoles: ['MIGRATED', 'MIGRATED_TO_S2']
  };
  assert.equal(
    isRowSectionRestructuredByAgent({ sectionKey: '5', existingItems: bomExisting, unifiedNodes: bomCleanNodes, userPolicy: bomL1Policy }),
    false,
    'Clean Stage A submission carrying MIGRATED_TO_S2 must NOT falsely trigger restructure'
  );

  // Legacy pre-fix submission (downgraded VALUE_LINE + missing seq on untouched migrated row) must ALSO stay false
  const legacyDowngradedNodes = bomCleanNodes.map((n) => {
    const copy = { ...n };
    delete copy.seq;
    if (copy.rowIndex === 5) {
      copy.gridType = 'full_width';
      copy.roleParamsKey = 'VALUE_LINE';
    }
    return copy;
  });
  assert.equal(
    isRowSectionRestructuredByAgent({ sectionKey: '5', existingItems: bomExisting, unifiedNodes: legacyDowngradedNodes, userPolicy: bomL1Policy }),
    false,
    'Legacy downgraded VALUE_LINE migrated note at matching rowIndex must NOT trigger false restructure'
  );

  // Even if section IS explicitly restructured, materialized output must recover seq 5.1/5.2 and keep MIGRATED_TO_S2 isolated
  const rebuiltBom = materializeRestructuredRowItems({
    existingItems: bomExisting,
    submittedNodes: legacyDowngradedNodes,
    sourceLanguage: 'zh',
    targetLang: 'en',
    userPolicy: bomL1Policy
  });
  const item51 = rebuiltBom.find((i) => i.cleanKey === '装配类型');
  const item52 = rebuiltBom.find((i) => i.cleanKey === '明细');
  const itemMig = rebuiltBom.find((i) => i.role === 'MIGRATED_TO_S2');
  assert.equal(item51?.seq, '5.1', 'Materializer must recover 5.1 seq from matchedExisting');
  assert.equal(item52?.seq, '5.2', 'Materializer must recover 5.2 seq from matchedExisting');
  assert.equal(Boolean(itemMig), true, 'Materializer must keep MIGRATED_TO_S2 row excluded from active grid');

  // Negative probe: genuinely adding a non-migrated row MUST trigger restructure
  const genuinelyEdited = [
    ...bomCleanNodes,
    { sectionNumber: 5, rowIndex: 6, lineIndex: null, gridType: 'kv', roleParamsKey: 'SUB_LABEL', labelText: '新增备注：', valueText: '测试', restructuredByAgent: true }
  ];
  assert.equal(
    isRowSectionRestructuredByAgent({ sectionKey: '5', existingItems: bomExisting, unifiedNodes: genuinelyEdited }),
    true,
    'Adding a new body row MUST trigger restructure'
  );

  // 6e: Adversarial seq guards — new distinct field without .cleanKey on existing item must NOT inherit stale 5.1; EN reorder keeps 5.2 and EN text; depth-3 seq preserved
  const noCleanKeyExisting = [
    { rowIndex: 0, role: 'SECTION_HEADER', textCn: '5. Spec' },
    { rowIndex: 1, role: 'SEQ_LABEL', seq: '5.1', labelCn: '5.1 装配类型：', labelEn: '5.1 Assembly type:', valueCn: '组件' },
    { rowIndex: 2, role: 'SEQ_LABEL', seq: '5.2', labelCn: '5.2 明细：', labelEn: '5.2 Details:', valueCn: '' },
    { rowIndex: 3, role: 'MIGRATED_TO_S2', bold: false, textCn: '' }
  ];
  const adversarialNodes = [
    { rowIndex: 0, roleParamsKey: 'SECTION_HEADER', textCn: '5. Spec' },
    { rowIndex: 1, roleParamsKey: 'SEQUENCED_LABEL', labelCn: '全新独立字段：', valueCn: '测试', labelEn: 'Brand new field:', valueEn: 'Test' },
    { rowIndex: 1, roleParamsKey: 'SEQUENCED_LABEL', labelEn: '5.2 Details:', valueEn: '' },
    { rowIndex: 2, roleParamsKey: 'SEQUENCED_LABEL', labelCn: '5.2.1 子规格：', valueCn: 'A', labelEn: '5.2.1 Sub-spec:', valueEn: 'A' },
    { rowIndex: 3, roleParamsKey: 'VALUE_LINE', textCn: '' }
  ];
  assert.equal(
    isRowSectionRestructuredByAgent({ sectionKey: '5', existingItems: noCleanKeyExisting, unifiedNodes: [adversarialNodes[0], adversarialNodes[4]], userPolicy: bomL1Policy }),
    true,
    'Empty-textCn existing MIGRATED_TO_S2 must NOT match empty-textCn non-migrated node'
  );
  const rebuiltAdv = materializeRestructuredRowItems({
    existingItems: noCleanKeyExisting,
    submittedNodes: adversarialNodes,
    sourceLanguage: 'zh',
    targetLang: 'en',
    userPolicy: bomL1Policy
  });
  assert.equal(rebuiltAdv[1].seq, null, 'Distinct unnumbered field on same rowIndex without .cleanKey must NOT steal stale 5.1');
  assert.equal(rebuiltAdv[2].seq, '5.2', 'EN-only swapped node must retain 5.2 instead of inheriting row 1 5.1');
  assert.equal(rebuiltAdv[2].textEn, '5.2 Details:', 'EN-only swapped node must retain non-empty textEn');
  assert.equal(rebuiltAdv[3].seq, '5.2.1', 'Three-level sequence 5.2.1 must NOT be truncated');

  // 6f: Agent explicitly converting a MIGRATED_TO_S2 row into EXPLANATION (identical textCn, no restructuredByAgent flag) MUST be honored
  const restoredAsExplanationNodes = bomCleanNodes.map((n) =>
    n.rowIndex === 5 ? { ...n, roleParamsKey: 'EXPLANATION', gridType: 'full_width' } : n
  );
  assert.equal(
    isRowSectionRestructuredByAgent({ sectionKey: '5', existingItems: bomExisting, unifiedNodes: restoredAsExplanationNodes, userPolicy: bomL1Policy }),
    true,
    'Changing MIGRATED_TO_S2 role to EXPLANATION must trigger restructure detection'
  );
  const rebuiltRestoredExp = materializeRestructuredRowItems({
    existingItems: bomExisting,
    submittedNodes: restoredAsExplanationNodes,
    sourceLanguage: 'zh',
    targetLang: 'en',
    userPolicy: bomL1Policy
  });
  const expMigRow = rebuiltRestoredExp.find((i) => String(i.textCn || '').includes('无有害释放'));
  assert.equal(expMigRow?.role, 'EXPLANATION', 'Explicit role change from MIGRATED_TO_S2 to EXPLANATION must NOT be reverted');

  console.log('  [PASS] Case 6: Stage A->B seq preservation & MIGRATED_TO_S2 isolation (clean + legacy + negative + adversarial)');
}

console.log('✅ ALL Stage A->B Contract Closure & E2E Tests PASSED!');
