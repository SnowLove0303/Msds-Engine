import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  splitLabelSequence,
  renderEditorCell
} from '../src/render-utils.js';
import {
  registerAnnotationExtractors,
  initReviewSession,
  createAnchor,
  resolveAnchor,
  normalizeAnchorLabel,
  normalizeSlotLabel
} from '../src/annotation-engine.js';
import { planAuditTargets, verifyAuditContract } from '../src/audit-planner.js';
import {
  UNIVERSAL_CONTENT_ROLES,
  classifyContentRoleUniversal,
  governByContentRole,
  verifyFactFingerprints,
  auditBilingualSegmentFidelity,
  detectPunctuationMixedIssues,
  UNIVERSAL_OPERATORS
} from '../src/context-universal-governor.js';
import {
  buildStructuredContext2,
  serializeContext2ToMarkdown
} from '../src/context-governor.js';

async function runPartATests() {
  console.log('=== Batch 4 Purification Tests: Part A (render-utils / annotation-engine / audit-planner) ===');

  // 1. [ISSUE-21] render-utils: splitLabelSequence reuses normalizedSequence
  const seqA = splitLabelSequence('9.15 分解温度：');
  assert.equal(seqA.sequence.trim(), '9.15');
  assert.equal(seqA.labelText, '分解温度：');
  const seqB = splitLabelSequence('1.2.3 Protocol Item:');
  assert.equal(seqB.sequence.trim(), '1.2.3');
  assert.equal(seqB.labelText, 'Protocol Item:', '[ISSUE-21] splitLabelSequence must reuse SSOT normalizedSequence');

  // 2. render-utils: renderEditorCell immutability + explicit imagePlaceholderTokens IoC
  const inputCellWithToken = {
    col: 0,
    editable: false,
    protectedReason: 'preserve-reason',
    kind: 'value',
    text: '[象形图]',
    valueText: '[象形图]',
    hasImages: true,
    images: [{ id: 'img1', dataUrl: 'data:image/png;base64,AA==' }],
    paragraphs: []
  };
  const snapshotBefore = JSON.stringify(inputCellWithToken);
  const mockRow = { index: 1, cells: [inputCellWithToken] };
  const mockRecord = { id: 'rec_s2', part: 'word/document.xml', section: 'Section 2', rows: [{ index: 0, cells: [] }, mockRow] };

  // Without injected imagePlaceholderTokens, L2 does NOT strip "[象形图]"
  const htmlWithoutToken = renderEditorCell(mockRecord, mockRow, inputCellWithToken, 9000, false, null, true, {
    manageCellEditability: true,
    allowLabelEdit: false,
    cellEditableOverrides: { 'rec_s2:1:0': true }
  });
  assert.equal(JSON.stringify(inputCellWithToken), snapshotBefore, '[ISSUE-20] renderEditorCell must NOT mutate input cell object');
  assert.ok(htmlWithoutToken.includes('[象形图]'), 'Without imagePlaceholderTokens, literal placeholder text must not be stripped by L2');

  // With injected imagePlaceholderTokens, L2 strips only injected token
  const htmlWithToken = renderEditorCell(mockRecord, mockRow, inputCellWithToken, 9000, false, null, true, {
    imagePlaceholderTokens: ['[象形图]'],
    cellEditableOverrides: { 'rec_s2:1:0': true }
  });
  assert.ok(!htmlWithToken.includes('[象形图]'), 'With injected imagePlaceholderTokens, matching placeholder text is omitted for image cell');

  // Custom non-Chinese headerFooterSectionLabels keeps label-based detection injected via options
  const hfCell = { col: 0, editable: true, text: 'DOC-01', valueText: 'DOC-01', paragraphs: [{ runs: [{ text: 'DOC-01' }] }] };
  const hfRow = { index: 0, cells: [hfCell] };
  const hfRecord = { id: 'rec_hf', part: 'word/header1.xml', section: 'Document Header', rows: [hfRow] };
  const htmlHf = renderEditorCell(hfRecord, hfRow, hfCell, 9000, false, null, true, {
    headerFooterSectionLabels: ['Document Header']
  });
  assert.ok(htmlHf.includes('DOC-01'));

  // 3. [ISSUE-16] annotation-engine: Fail-Closed when extractors unregistered
  assert.throws(
    () => initReviewSession({ sourceEngine: { records: [] }, matchResult: { matchedSections: [] }, templateEngine: { records: [] } }),
    /ANNOTATION_EXTRACTORS_UNREGISTERED/,
    '[ISSUE-16] L2 annotation-engine must fail closed without unregistered L4/domain extractor coupling'
  );

  // Register extractors and verify SSOT normalizeSlotLabel/normalizeAnchorLabel + recordId + position anchor
  registerAnnotationExtractors({
    extractSourceFacts: () => ({}),
    collectTemplateSlots: () => ([]),
    normalizeLabel: normalizeSlotLabel
  });
  assert.equal(normalizeAnchorLabel('1.1 产品名称：'), '产品名称', '[ISSUE-21] normalizeAnchorLabel must delegate to SSOT normalizeSlotLabel');

  const duplicateSectionRecords = [
    {
      id: 'rec_first',
      sectionNumber: 2,
      rows: [
        { index: 0, cells: [{ col: 0, text: 'Header 1' }] },
        { index: 1, cells: [{ col: 0, labelText: 'A', text: 'A' }, { col: 1, text: 'First Value' }] }
      ]
    },
    {
      id: 'rec_second',
      sectionNumber: 2,
      rows: [
        { index: 0, cells: [{ col: 0, text: 'Header 2' }] },
        { index: 1, cells: [{ col: 0, labelText: 'B', text: 'B' }, { col: 1, text: 'Target Position Value' }] }
      ]
    }
  ];
  const posAnchor = createAnchor('position', {
    sectionNumber: 2,
    recordId: 'rec_second',
    rowIndex: 1,
    cellIndex: 1,
    pageIndex: 2,
    x: 120,
    y: 240,
    width: 300,
    height: 40
  });
  const resolvedPos = resolveAnchor(posAnchor, duplicateSectionRecords);
  assert.equal(resolvedPos.resolved, true);
  assert.equal(resolvedPos.record.id, 'rec_second', 'resolveAnchor must prioritize anchor.recordId over sectionNumber collision');
  assert.equal(resolvedPos.cell.text, 'Target Position Value');
  assert.equal(resolvedPos.visual.pageIndex, 2);
  assert.equal(resolvedPos.visual.x, 120);

  // 4. audit-planner: Topology pageFormat Y-band computation & Fail-Closed probe
  const contract = planAuditTargets('BLIND-900', { isHazardous: false }, {
    expectedFiles: ['BLIND-900.docx', 'BLIND-900.pdf'],
    effectiveTopology: {
      pageFormat: { pageSize: { heightDxa: 16000 }, margins: { topDxa: 1600, bottomDxa: 1200 } }
    }
  });
  assert.ok(Math.abs(contract.targets.global.pageFillPolicy.topMarginRatio - 0.1) < 1e-6);
  assert.ok(Math.abs(contract.targets.global.pageFillPolicy.bottomLimitRatio - 0.925) < 1e-6);

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-b4-parta-'));
  try {
    fs.writeFileSync(path.join(tmpDir, 'BLIND-900.docx'), 'ok');
    fs.writeFileSync(path.join(tmpDir, 'BLIND-900.pdf'), 'ok');
    const passRes = await verifyAuditContract(tmpDir, contract, {
      deliverablePredicate: (name) => name.startsWith('BLIND-900.'),
      pdfBlankPageInspector: async () => ({ available: true, pageFills: [{ page: 1, fillRatio: 0.68, blockCount: 3 }] })
    });
    assert.equal(passRes.success, true);

    const failRes = await verifyAuditContract(tmpDir, contract, {
      deliverablePredicate: (name) => name.startsWith('BLIND-900.'),
      pdfBlankPageInspector: async () => ({ available: false, errors: ['probe error'] })
    });
    assert.equal(failRes.success, false);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('✅ PASS: Batch 4 Part A verification probes succeeded!');
}

async function runPartBTests() {
  console.log('=== Batch 4 Purification Tests: Part B (governance/* submodules & purity) ===');

  // 1. [ISSUE-18] classifyContentRoleUniversal: zero hardcoded CAS/COMPONENT_ROW in L2; works via L1 identifierRoleRules
  assert.equal(
    classifyContentRoleUniversal({ cells: ['Item A', '111-76-2', '20%'], tableCols: 3 }),
    UNIVERSAL_CONTENT_ROLES.MULTI_COL_TABLE_ROW,
    '[ISSUE-18] Without L1 identifierRoleRules, L2 must return generic MULTI_COL_TABLE_ROW'
  );
  assert.equal(
    classifyContentRoleUniversal({
      cells: ['Lot 99', 'LOT-2026-08', '50 units'],
      tableCols: 3,
      identifierRoleRules: [{ pattern: '\\bLOT-\\d{4}-\\d{2}\\b', role: 'BATCH_RECORD_ROW' }]
    }),
    'BATCH_RECORD_ROW'
  );

  // 2. governByContentRole: no >=6 Hanzi period heuristic; respects L1 prosePeriodClosingByLocale & parenStyle
  const shortDeProse = governByContentRole({
    role: UNIVERSAL_CONTENT_ROLES.PROSE_SENTENCE_BLOCK,
    value: 'Kühl lagern',
    locale: 'de',
    prosePeriodClosingByLocale: { de: { terminal: '.' } }
  });
  assert.equal(shortDeProse.value, 'Kühl lagern.');
  const bareDeNoL1Map = governByContentRole({
    role: UNIVERSAL_CONTENT_ROLES.PROSE_SENTENCE_BLOCK,
    value: 'Kühl lagern',
    locale: 'de'
  });
  assert.equal(bareDeNoL1Map.value, 'Kühl lagern', '[ISSUE-18] Bare L2 without L1 prosePeriodClosingByLocale must not hardcode locale punct');
  const bareProseNoLocale = governByContentRole({
    role: UNIVERSAL_CONTENT_ROLES.PROSE_SENTENCE_BLOCK,
    value: '这是一句超过六个汉字但未传通道的文本'
  });
  assert.equal(bareProseNoLocale.value.endsWith('。'), false, 'Bare L2 without locale/channel must not force Chinese period');
  const enParenConcept = governByContentRole({
    role: UNIVERSAL_CONTENT_ROLES.CONCEPT_HIERARCHY,
    label: 'Flash point （closed cup）',
    parenStyle: 'ascii'
  });
  assert.equal(enParenConcept.label, 'Flash point (closed cup)');

  // 3. auditBilingualSegmentFidelity: targetLanguage='ja' skips CN residue, unitStems & codedIdentifierPattern work, German negation rules work
  const jaRes = auditBilingualSegmentFidelity('密度：1.05', '密度：1.05 g/cm³', { targetLanguage: 'ja' });
  assert.equal(jaRes.ok, true, `Japanese Kanji must not trigger CN residue error: ${JSON.stringify(jaRes.issues)}`);
  const deNegFail = auditBilingualSegmentFidelity('Das Material ist nicht brennbar.', 'The material is flammable.', {
    negationRules: { sourcePattern: '\\b(?:nicht|kein|niemals)\\b', targetPattern: '\\b(?:not|no|never|do\\s+not)\\b' }
  });
  assert.equal(deNegFail.ok, false);
  assert.ok(deNegFail.issues.some((i) => i.ruleId === 'MISTRANSLATION_POLARITY_LOSS'));
  const blindIsoExo = auditBilingualSegmentFidelity('None', 'ISO9001 quality manual', { codedIdentifierPattern: '\\bISO\\d{4,5}\\b' });
  assert.equal(blindIsoExo.ok, false);
  assert.ok(blindIsoExo.issues.some((i) => i.ruleId === 'OVER_TRANSLATION_EXOGENOUS'));

  // 4. collectSemanticTextForFingerprints via verifyFactFingerprints: excludes MIGRATED + supports roleAliases + non-Cn channels
  const migCheck = verifyFactFingerprints(
    { sections: { '2': { items: [{ role: 'KV_PAIR', labelDe: 'Druck:', valueDe: '120 kPa' }] } } },
    {
      sections: {
        '2': {
          items: [
            { role: 'KV_PAIR', labelDe: 'Druck:', valueDe: '120 kPa' },
            { role: 'LEGACY_MIG', labelDe: 'Alt:', valueDe: '999 kPa' }
          ]
        }
      }
    },
    { sourceLanguage: 'de', roleAliases: { LEGACY_MIG: 'MIGRATED' } }
  );
  assert.equal(migCheck.ok, true);

  // 5. detectPunctuationMixedIssues: explicit expectedColon for French / non-CJK
  const frColonOk = detectPunctuationMixedIssues('Point éclair : 65 °C', { expectedColon: ':' });
  assert.equal(frColonOk.length, 0);

  // 6. UNIVERSAL_OPERATORS.reorder_and_merge_groups: must NOT mutate caller input unit.items
  const origItems = [
    { role: 'SECTION_HEADER', textCn: '1. Overview' },
    { role: 'SUB_LABEL', labelCn: 'Note:', valueCn: '', cleanKey: 'Note' },
    { role: 'EXPLANATION', textCn: 'Details here', valueCn: 'Details here' }
  ];
  const origSnap = JSON.stringify(origItems);
  const opRes = UNIVERSAL_OPERATORS.reorder_and_merge_groups(
    { items: origItems },
    {
      groups: [{ id: 'g1', matchPattern: '^Note', assignSeq: '1.1', assignRole: 'SEQ_LABEL' }],
      adjacentMerge: { targetGroupId: 'g1', nextTextPattern: 'Details' }
    },
    null,
    { sourceLanguage: 'zh' }
  );
  assert.equal(JSON.stringify(origItems), origSnap, '[ISSUE-20] reorder_and_merge_groups must NOT mutate caller items in-place');
  assert.equal(opRes.items[1].seq, '1.1');
  assert.equal(opRes.items[1].valueCn, 'Details here');

  console.log('✅ PASS: Batch 4 Part B verification probes succeeded!');
}

async function runPartCTests() {
  console.log('=== Batch 4 Purification Tests: Part C (context-governor 6-module split & immutability) ===');

  // 1. Input rows stay immutable (no _consumedByPrev mutated onto caller rows)
  const emptyMergeRows = [
    { rowIndex: 0, cells: [{ text: '14. 运输信息' }] },
    { rowIndex: 1, cells: [{ text: '14.7 附加信息：' }] },
    { rowIndex: 2, cells: [{ text: '无特殊说明' }] }
  ];
  const ctx1 = {
    modelCode: 'CG-SPLIT-01',
    ghs: { isHazardous: false },
    sections: {
      '14': { sectionNumber: 14, title: '14. 运输信息', rows: emptyMergeRows }
    }
  };
  const snapBefore = JSON.stringify(emptyMergeRows);
  const built = buildStructuredContext2(ctx1, {
    targetLang: 'en',
    userPolicy: {
      sourceAdapterRules: {
        emptyHeaderMergeValuePatterns: ['^无特殊说明$']
      }
    }
  });
  assert.equal(JSON.stringify(emptyMergeRows), snapBefore, '[ISSUE-20] buildStructuredContext2 must NOT mutate caller rows with _consumedByPrev');
  assert.ok(!('_consumedByPrev' in emptyMergeRows[2]), 'Input row must never receive _consumedByPrev property');
  assert.equal(built.sections[14].items.some((i) => i.seq === '14.7' && i.valueCn === '无特殊说明'), true);

  // 2. serializeContext2ToMarkdown renders generic MIGRATED & MULTI_COL_DATA_ROW cleanly
  const md = serializeContext2ToMarkdown({
    modelCode: 'CG-SPLIT-01',
    generatedAt: '2026-12-09T00:00:00Z',
    stage: 'CONTEXT_2_STRUCTURED_GOVERNED',
    isHazardous: false,
    editorOps: [],
    validation: { untranslatedCount: 0 },
    sections: {
      '3': {
        title: '3. Ingredients',
        items: [
          { rowIndex: 1, role: 'MIGRATED', textCn: 'Salt note moved to S2' },
          { rowIndex: 2, role: 'MULTI_COL_DATA_ROW', cellsCn: ['Water', '7732-18-5', '50%'], cellsEn: ['Water', '7732-18-5', '50%'], placement: { gridType: 'MULTI_COL_TABLE' } }
        ]
      }
    }
  });
  assert.ok(md.includes('Salt note moved to S2'));
  assert.ok(md.includes('7732-18-5'));

  console.log('✅ PASS: Batch 4 Part C verification probes succeeded!');
}

async function runPartDTests() {
  console.log('=== Batch 4 Purification Tests: Part D (Task 4.3 50 KB limits, facades & orchestrator DAG) ===');
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const srcRoot = path.resolve(__dirname, '../src');
  const exempt = new Set(['user-config-db.js', 'msds-api-controller.js', 'main.js']);
  const oversized = [];
  function walkSrc(dir) {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      const rel = path.relative(srcRoot, full).replace(/\\/g, '/');
      if (ent.isDirectory()) {
        if (ent.name === 'legacy' || ent.name === 'packs') continue;
        walkSrc(full);
      } else if (ent.isFile() && ent.name.endsWith('.js')) {
        const bytes = fs.statSync(full).size;
        if (!exempt.has(rel) && bytes > 51200) {
          oversized.push(`${rel} (${(bytes / 1024).toFixed(2)} KB)`);
        }
      }
    }
  }
  walkSrc(srcRoot);
  assert.equal(oversized.length, 0, `[ISSUE-22] Non-legacy L2/pipeline modules must be <= 50 KB, found: ${oversized.join(', ')}`);

  const facadeExpectations = [
    ['ooxml-io.js', ['loadDocx', 'DocxEngineError', 'refreshCellText', 'transferDrawingNodesToParagraph', 'enforceTableStandardBorders']],
    ['universal-editor-primitives.js', ['applyUnifiedTypographyProjection', 'renderUniversalFullWidthRow', 'bindEntityPresetToDocument', 'setRunStyleNodes']],
    ['template-editor.js', ['inspectTemplateSchema', 'createWorkSession', 'executeFiveStepEditorPipeline', 'registerL1ConfigProvider']],
    ['template-topology-recognizer.js', ['recognizeTemplateTopology', 'inferCellSemanticRole', 'extractDocumentStyleDefaults', 'buildTemplateProfile']],
    ['context-universal-governor.js', ['classifyContentRoleUniversal', 'normalizeOutlineLines', 'verifyAgentContext2Submission', 'resolveTranslationWithPriority']],
    ['context-governor.js', ['governContext', 'buildStructuredContext2', 'serializeContext2ToMarkdown', 'loadDomainPack']],
    ['universal-mechanical-audit.js', ['auditTopologyParameterConformance', 'auditContentClassificationConformance', 'auditStructureAndLayoutHealth', 'generateUniversalAuditReport']],
    ['msds-source-semantic-adapter.js', ['recognizeSourceDocx', 'serializeFactsToMarkdown', 'classifyRowSemanticType', 'decomposeCellPairToFacts']],
    ['production-orchestrator.js', ['produceStandardDeliverables', 'registerOrchestratorL1Provider', 'runUniversalDeliverableAudit', 'extractModelCodeFromPath']],
    ['topology-matcher.js', ['compileTopologyOps', 'resolveSectionGridStrategy', 'normalizeTemplateSections', 'formatTopologyPlanMarkdown']]
  ];
  for (const [modName, expectedExports] of facadeExpectations) {
    const facadeSize = fs.statSync(path.join(srcRoot, modName)).size;
    const maxExpectedSize = modName === 'topology-matcher.js' ? 51200 : 2048;
    assert.ok(facadeSize <= maxExpectedSize, `Facade ${modName} exceeded expected bound (${facadeSize} bytes)`);
    const mod = await import(`../src/${modName}`);
    for (const sym of expectedExports) {
      assert.equal(typeof mod[sym], 'function', `Facade ${modName} must re-export function ${sym}`);
    }
  }

  // Verify bindEntityPresetToDocument fail-closed imports DocxEngineError properly after split
  const { bindEntityPresetToDocument } = await import('../src/universal-editor-primitives.js');
  const { DocxEngineError } = await import('../src/ooxml-io.js');
  assert.throws(
    () => bindEntityPresetToDocument({}, {}),
    (err) => err instanceof DocxEngineError && err.code === 'INVALID_ENGINE',
    'bindEntityPresetToDocument must throw DocxEngineError on invalid engine'
  );

  // Verify context2-assembler contains zero hardcoded MIGRATED_TO_S2 or GHS [PH]|EUH regex literals
  const assemblerSrc = fs.readFileSync(path.join(srcRoot, 'orchestrator/context2-assembler.js'), 'utf8');
  assert.equal(/MIGRATED_TO_S2/.test(assemblerSrc), false, 'orchestrator/context2-assembler.js must not hardcode MIGRATED_TO_S2');
  assert.equal(/\(\?:\\?\[PH\\?\]\|EUH\)/.test(assemblerSrc), false, 'orchestrator/context2-assembler.js must not hardcode [PH]|EUH coded statement regex');

  // Verify stage-b-runner does not statically import L4 mcp-server (no global console.log hijack)
  const stageBRunnerSrc = fs.readFileSync(path.join(srcRoot, 'orchestrator/stage-b-runner.js'), 'utf8');
  assert.equal(/mcp-server\.js/.test(stageBRunnerSrc), false, '[ISSUE-16] orchestrator/stage-b-runner.js must use editor/ops-executor via template-editor instead of L4 mcp-server');

  // Verify renumberRecord forwards options.seqSeparator (regression fix for ooxml/docx-writer-ops.js)
  const { renumberRecord } = await import('../src/ooxml-io.js');
  const mockTextNode = { textContent: '4.5 Label:', parentNode: {} };
  const mockRenumberRec = {
    kind: 'table',
    sectionNumber: 4,
    rows: [
      { index: 0, cells: [{ text: '4. Header' }] },
      { index: 1, cells: [{ text: '4.5 Label:', editable: false, kind: 'label', sequence: { section: 4, item: 5 }, paragraphs: [{ text: '4.5 Label:', runs: [{ textNodes: [mockTextNode], bold: true }], textNodes: [mockTextNode] }] }, { text: 'v' }] }
    ]
  };
  const rnChanges = renumberRecord(mockRenumberRec, { seqSeparator: '  ' });
  assert.equal(rnChanges.length, 1);
  assert.ok(mockTextNode.textContent.startsWith('4.1  '), `renumberRecord must forward options.seqSeparator, got: ${mockTextNode.textContent}`);

  // Verify layout-health-audit & typography-projector accept implicit-left / non-atLeast exact templates without hardcoded coercion
  const { auditStructureAndLayoutHealth } = await import('../src/universal-mechanical-audit.js');
  const exactTopo = {
    geometryProfile: { standardTableWidthDxa: 9000, standardRowHeightDxa: 240, rowHeightRule: 'exact' },
    typographyProfile: { roles: { VALUE: { font: 'Calibri', asciiFont: 'Calibri', sz: '20', bold: false, align: 'left' } } },
    sections: [
      {
        sectionNumber: 1,
        columnWidths: [3000, 6000],
        rows: [
          { rowIndex: 0, cantSplit: true, cells: [{ text: '1. Overview', role: 'SECTION_HEADER', styleProto: { rowHeightDxa: 240, hRule: 'exact' } }] },
          { rowIndex: 1, cantSplit: true, cells: [{ text: '1.1 Item', role: 'SEQUENCED_LABEL', styleProto: { rowHeightDxa: 240, hRule: 'exact' } }, { text: 'Val', role: 'VALUE', styleProto: { rowHeightDxa: 240, hRule: 'exact' } }] }
        ]
      }
    ]
  };
  const exactAuditRes = auditStructureAndLayoutHealth(exactTopo, exactTopo, null, null);
  assert.equal(exactAuditRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_ROW_HEIGHT_DRIFT'), false, 'exact hRule must match geometryProfile.rowHeightRule=exact without fabricating atLeast drift');

  // Verify applyTopologyTypographyLock does NOT coerce implicit left-aligned 3-col data rows to center
  // AND renderUniversalFullWidthRow does NOT fabricate unsolicited 'single' borders on borderless seamless blocks
  const { DOMParser: XmlDomParser } = await import('@xmldom/xmldom');
  const { applyTopologyTypographyLock } = await import('../src/template-editor.js');
  const { renderUniversalFullWidthRow } = await import('../src/universal-editor-primitives.js');
  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const mockDoc = new XmlDomParser().parseFromString(
    `<w:document xmlns:w="${W_NS}"><w:body><w:tbl><w:tblPr/><w:tr><w:tc><w:p><w:r><w:t>1. Header</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Part A</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>100</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>5%</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`,
    'application/xml'
  );
  const trEls = mockDoc.getElementsByTagNameNS(W_NS, 'tr');
  const mockRecord = { sectionNumber: 1, rows: [{ node: trEls[0], cells: [{ node: trEls[0].getElementsByTagNameNS(W_NS, 'tc')[0] }] }, { node: trEls[1], cells: Array.from(trEls[1].getElementsByTagNameNS(W_NS, 'tc')).map((c) => ({ node: c })) }] };
  const mockSession = {
    engine: { documentXml: mockDoc, records: [mockRecord] },
    isEnglish: false,
    topology: { docDefaults: { font: 'Calibri', asciiFont: 'Calibri', sz: '20' }, sections: [{ sectionNumber: 1, columnWidths: [3000, 3000, 3000] }] },
    templateProfile: { typographyProfile: { fontFamily: 'Calibri', asciiFontFamily: 'Calibri', valueFontSize: '20', roles: { DATA_ROW: { align: null } } }, geometryProfile: { standardTableWidthDxa: 9000 } },
    userPolicy: {}
  };
  applyTopologyTypographyLock(mockSession, mockSession.templateProfile.typographyProfile);
  const dataJcs = Array.from(trEls[1].getElementsByTagNameNS(W_NS, 'jc')).map((j) => j.getAttributeNS(W_NS, 'val'));
  assert.equal(dataJcs.includes('center'), false, '[ISSUE-18] Implicit left-aligned DATA_ROW must never be coerced to center by applyTopologyTypographyLock');

  renderUniversalFullWidthRow(mockRecord, 1, 'Seamless note line', { seamlessOutlinePosition: 'first', topology: { geometryProfile: {} } });
  const borderlessTcBdr = trEls[1].getElementsByTagNameNS(W_NS, 'tcBorders');
  assert.equal(borderlessTcBdr.length, 0, 'Borderless seamless outline block without requireOuterBorder must emit 0 unsolicited single borders');

  console.log('✅ PASS: Batch 4 Part D verification probes succeeded!');
}

async function main() {
  await runPartATests();
  await runPartBTests();
  await runPartCTests();
  await runPartDTests();
}

main().catch((err) => {
  console.error('❌ Batch 4 test FAILED:', err);
  process.exit(1);
});
