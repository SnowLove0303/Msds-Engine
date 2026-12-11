import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { discoverMatchingPolicies, UNIVERSAL_OPERATORS } from '../src/context-universal-governor.js';
import { extractSourceFacts, collectTemplateSlots, canonicalSlotId, buildMappingPlan } from '../src/msds-handoff.js';
import { detectSectionHeaderInText, classifyRowSemanticType } from '../src/governance/source-semantic-classifier.js';
import { recognizeSourceDocx } from '../src/governance/source-semantic-recognizer.js';
import { serializeFactsToMarkdown, SECTION_PARSERS } from '../src/governance/source-semantic-parsers.js';
import { serializeContext2ToMarkdown } from '../src/governance/context2-markdown.js';
import { governContext } from '../src/governance/section-pipeline-builders.js';
import { buildFourLayerAuditMatrix } from '../src/audit/four-layer-content-audit.js';
import { collectContext2Diagnostics } from '../src/error-diagnostics.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const domainPack = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../src/packs/msds-chemical-domain-pack.json'), 'utf8')
);

async function run() {
  const l1Policies = domainPack.l1Policies || [];
  assert.ok(l1Policies.length >= 6, 'L1 domain pack must contain self-describing l1Policies[]');

  // 1. Parity: auto-discover & execute S2 typo/parent normalization via L1 policies
  const s2Input = {
    text: '2. 危险性概述\n物质或混合物分类\n宇防护服\nP403+.P233\n必须列在标签上的有害成分：',
    lines: ['物质或混合物分类', '宇防护服', 'P403+.P233', '必须列在标签上的有害成分：'],
    sectionNumber: 2,
    cellCount: 1,
    hasMultiCol: false
  };
  const preOutlineMatches = discoverMatchingPolicies('pre_outline', s2Input, l1Policies);
  assert.equal(preOutlineMatches.length, 1, 'Should auto-discover S2 pre_outline policy');
  const s2Out = UNIVERSAL_OPERATORS[preOutlineMatches[0].op]({ lines: s2Input.lines }, preOutlineMatches[0].params);
  assert.ok(s2Out.lines.includes('2.1 物质或混合物的分类'), 'Parity: bare parent upgraded to 2.1');
  assert.ok(s2Out.lines.includes('穿防护服'), 'Parity: typo fixed via L1 policy');
  assert.ok(s2Out.lines.includes('P403+P233'), 'Parity: P-code fixed via L1 policy');
  assert.ok(s2Out.lines.includes('必须列在标签上的有害成分：无'), 'Parity: empty label completed via L1 policy');

  // 2. Parity + Topology Parameter: S8 8.1/8.2 reorder consumes effectiveTopology (480 dxa, NOT hardcoded 420)
  const s8Items = [
    { role: 'SECTION_HEADER', textCn: '8. 接触控制和个体防护' },
    { role: 'SEQ_LABEL', cleanKey: '控制参数', labelCn: '8.1 控制参数：', valueCn: '' },
    { role: 'EXPLANATION', textCn: '根据EC指令2006/121/EG,无可用的接触限值信息' },
    { role: 'SEQ_LABEL', cleanKey: '暴露控制', labelCn: '8.2 暴露控制：', valueCn: '' }
  ];
  const postMatches = discoverMatchingPolicies('post_section_items', { items: s8Items }, l1Policies);
  assert.equal(postMatches.length, 1, 'Should auto-discover S8 reorder policy');
  const topo480 = { typographyProfile: { docMultiColTabDxa: 480 } };
  const s8Out = UNIVERSAL_OPERATORS[postMatches[0].op]({ items: s8Items }, postMatches[0].params, topo480);
  assert.equal(s8Out.items[1].seq, '8.1', 'Parity: exposure controls reordered first as 8.1');
  assert.equal(s8Out.items[1].indentDxa, 480, 'Topology: indentDxa comes from effectiveTopology (480), not hardcoded 420');
  assert.equal(s8Out.items[2].seq, '8.2', 'Parity: control parameters reordered second as 8.2');
  assert.equal(s8Out.items[2].valueCn, '根据EC指令2006/121/EG,无可用的接触限值信息', 'Parity: EC note merged into 8.2 value');

  // 3. Zero-Pointer Extensibility: add a brand-new L1 policy for a non-16-section document without touching JS
  const customPolicies = [
    ...l1Policies,
    {
      id: 'custom_tds_typo_fix',
      stage: 'pre_outline',
      priority: 5,
      match: { textPattern: 'TDS_LEGACY_TOKEN' },
      op: 'text_replace_and_split',
      params: {
        replacements: [{ pattern: 'TDS_LEGACY_TOKEN', flags: 'g', replacement: 'TDS_STANDARD_TOKEN' }]
      }
    }
  ];
  const tdsMatches = discoverMatchingPolicies('pre_outline', { text: 'TDS_LEGACY_TOKEN' }, customPolicies);
  assert.equal(tdsMatches.length, 1, 'New L1 policy auto-discovered with zero JS code change');
  const tdsOut = UNIVERSAL_OPERATORS[tdsMatches[0].op]({ lines: ['TDS_LEGACY_TOKEN'] }, tdsMatches[0].params);
  assert.deepEqual(tdsOut.lines, ['TDS_STANDARD_TOKEN']);

  // 4. Heterogeneous msds-handoff: sectionNumber 18 (>16) and header at row.index === 4 (would fail old row.index >= 3)
  const hetHandoffEngine = {
    records: [
      {
        id: 'rec_18',
        kind: 'table',
        sectionNumber: 18,
        rows: [
          { index: 0, cells: [{ text: '18. 组分扩展表' }] },
          { index: 1, cells: [{ text: '产品类型：' }, { text: '混合物', valueText: '混合物', valueNodes: [{}] }] },
          { index: 2, cells: [{ text: '说明行 1' }] },
          { index: 3, cells: [{ text: '说明行 2' }] },
          { index: 4, cells: [{ text: '化学品名称' }, { text: 'CAS编号' }, { text: '含量%（w/w）' }] },
          { index: 5, cells: [{ text: '乙醇', valueNodes: [{}] }, { text: '64-17-5', valueNodes: [{}] }, { text: '10%', valueNodes: [{}] }] }
        ]
      }
    ]
  };
  const handoffFacts = extractSourceFacts(hetHandoffEngine, { templateTopology: { sectionsCount: 18 } });
  const compFact = handoffFacts.facts.find((f) => f.kind === 'component');
  assert.ok(compFact, 'Handoff must extract component from section 18 (>16) when header is at row.index === 4');
  assert.equal(compFact.value.name, '乙醇');
  assert.equal(compFact.value.cas, '64-17-5');

  const slots = collectTemplateSlots(hetHandoffEngine);
  assert.ok(slots.some((s) => s.componentRow && s.rowIndex === 5), 'collectTemplateSlots must detect componentRow dynamically');

  // 5. Blind Non-MSDS Domain Externalization Parity (Battery BOM / Device IFU with zero JS edits)
  const blindHandoff = {
    sectionAliasGroups: {
      1: [['cell_model', '电芯型号', 'cell model']],
      2: [['safety_rating', '安全等级', 'safety rating']]
    },
    missingValuePattern: '^(?:N\\/A|未提供)$',
    noteClassificationRules: [
      { section: 2, pattern: 'IEC\\s*62133', flags: 'i', noteKey: 'iec_compliance_note' }
    ]
  };
  assert.equal(canonicalSlotId(1, '电芯型号', blindHandoff), 'cell_model');
  assert.equal(canonicalSlotId(9, 'Warranty (24 months)', blindHandoff), 's9:warranty24months', 'Blind domain S9 must NOT strip parenthetical suffix unless configured');
  assert.equal(canonicalSlotId(2, 'GHS分类', blindHandoff), 's2:ghs分类', 'Empty/blind handoff rules must NOT fall back to MSDS GHS aliases');
  assert.equal(canonicalSlotId(2, 'GHS分类'), 'ghs_classes', 'Default MSDS IoC loader preserves backward compatibility');
  assert.equal(canonicalSlotId(1, '电芯型号', { ...blindHandoff, sectionAliasGroups: {} }), 's1:电芯型号');
  assert.throws(() => detectSectionHeaderInText('1. Spec', { sectionKeywords: { 1: '[unclosed' } }), /L1_RULE_CONFIG_ERROR/);

  // Blind extractSourceFacts: excludeFieldFacts, alias dedupe, noteClassificationRules, and Section 18 buildMappingPlan
  const blindEngine = {
    records: [{
      id: 'rec_1',
      kind: 'table',
      sectionNumber: 1,
      rows: [
        { index: 0, cells: [{ text: '1. Spec' }] },
        { index: 1, cells: [{ text: '电芯型号：' }, { text: 'TEMP-001' }] },
        { index: 2, cells: [{ text: 'Nominal Voltage：' }, { text: '3.2V' }], },
        { index: 3, cells: [{ text: 'Compliant with IEC 62133' }] }
      ],
      fieldCandidates: [{ label: 'Rated Voltage', value: '3.2V', method: 'prior', source: { label_cell: { row: 2, column: 0 } } }]
    }]
  };
  const blindHandoffWithExcl = {
    ...blindHandoff,
    sectionAliasGroups: { 1: [['cell_model', '电芯型号'], ['voltage', 'Nominal Voltage', 'Rated Voltage']] },
    excludeFieldFacts: [{ slotId: 'cell_model', valuePrefixPattern: '^TEMP' }],
    noteClassificationRules: [{ section: 1, pattern: 'IEC\\s*62133', flags: 'i', noteKey: 'iec_compliance_note' }]
  };
  const blindExtracted = extractSourceFacts(blindEngine, { handoffRules: blindHandoffWithExcl });
  assert.equal(blindExtracted.facts.filter((f) => f.label === '电芯型号').length, 0, 'Blind excludeFieldFacts must filter matching slot');
  assert.equal(blindExtracted.facts.filter((f) => f.kind === 'field').length, 1, 'Blind alias dedupe must collapse Nominal/Rated Voltage');
  assert.ok(blindExtracted.facts.some((f) => f.kind === 'note' && f.noteKey === 'iec_compliance_note'), 'Blind noteClassificationRules must classify matching note');

  const s18Plan = buildMappingPlan(hetHandoffEngine, hetHandoffEngine, { templateTopology: { sectionsCount: 18 } });
  const s18CompMap = s18Plan.mappings.find((m) => m.fact?.kind === 'component');
  assert.equal(s18CompMap?.status, 'proposed', 'buildMappingPlan must map component rows in Section > 16');

  // Blind recognizeSourceDocx (Section 18 + parserRules: {} + extractionRules: {}) & parseSection2 RegExp/alternation
  const s18Zip = new JSZip();
  s18Zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl><w:tr><w:tc><w:p><w:r><w:t>2. 危险性概述</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>GHS分类：易燃液体</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:tbl><w:tr><w:tc><w:p><w:r><w:t>18. Battery BOM</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Cell Model:</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>LFP-280K</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`);
  const s18Buf = await s18Zip.generateAsync({ type: 'nodebuffer' });
  const blindDocFacts = await recognizeSourceDocx(s18Buf, { sourceName: 'battery.docx', sectionKeywords: { 18: 'Battery' }, expectedSectionsCount: 18, parserRules: {}, extractionRules: {} });
  assert.equal(blindDocFacts.ghs.isHazardous, false, 'Empty parserRules must NOT trigger MSDS GHS classification');
  assert.ok(blindDocFacts.sections[18]?.rows?.length > 0, 'Section 18 must be captured cleanly when expectedSectionsCount=18');

  const p2EmptyFacts = { ghs: { categories: [], hazardStatements: [], precautionaryStatements: { prevention: [], response: [], storage: [], disposal: [] }, hasPictograms: false, pictogramCount: 0, signalWord: null } };
  SECTION_PARSERS[2]({ rows: [{ cells: [{ paragraphs: [{ text: 'P210 Keep away from heat' }] }] }] }, p2EmptyFacts, null, { parserRules: {} });
  assert.equal(p2EmptyFacts.ghs.precautionaryStatements.prevention.length, 0, 'Empty parserRules must NOT parse P210');

  const p2AltFacts = { ghs: { categories: [], hazardStatements: [], precautionaryStatements: { prevention: [], response: [], storage: [], disposal: [] }, hasPictograms: false, pictogramCount: 0, signalWord: null } };
  SECTION_PARSERS[2]({ rows: [{ cells: [{ paragraphs: [{ text: 'Pic: Flame' }] }] }] }, p2AltFacts, null, { parserRules: { section2: { pictogramPattern: /Pic:\s*(.+)|Icon:\s*(.+)/i } } });
  assert.equal(p2AltFacts.ghs.hasPictograms, true, 'RegExp instance and ungrouped alternation must resolve pictogram capture cleanly');

  // Fail-Closed [L1_RULE_CONFIG_ERROR] checks across L3/L2 rule compilers
  assert.throws(() => extractSourceFacts(blindEngine, { handoffRules: { noteClassificationRules: [{ section: 1, pattern: '[unclosed', noteKey: 'bad' }] } }), /L1_RULE_CONFIG_ERROR/);
  assert.throws(() => SECTION_PARSERS[2]({ rows: [] }, p2AltFacts, null, { parserRules: { section2: { negationCategoryPattern: '[unclosed' } } }), /L1_RULE_CONFIG_ERROR/);
  await assert.rejects(() => recognizeSourceDocx(s18Buf, { extractionRules: { multiLineOutlineTriggerPattern: '[unclosed' } }), /L1_RULE_CONFIG_ERROR/);
  assert.throws(() => classifyRowSemanticType({ cells: [{ text: 'a' }, { text: 'b' }, { text: 'c' }] }, 1, 1, null, { extractionRules: { multiColTableHeaderPattern: '[unclosed' } }), /L1_RULE_CONFIG_ERROR/);
  assert.throws(() => governContext({ ghs: {}, sections: {} }, { domainPack: { hazardClassificationRules: { nonHazardousPattern: '[unclosed' } } }), /L1_RULE_CONFIG_ERROR/);

  // Neutral buildFourLayerAuditMatrix vs domainTerms
  const neutralMatrix = await buildFourLayerAuditMatrix({ sourcePath: '', targetDir: '', deliverables: [] });
  assert.ok(!neutralMatrix.matrixMarkdown.includes('CAS='), 'Neutral four-layer matrix must not emit CAS=');
  const msdsMatrix = await buildFourLayerAuditMatrix({ sourcePath: '', targetDir: '', deliverables: [], domainTerms: domainPack.auditDomainTerms });
  assert.equal(typeof msdsMatrix.matrixMarkdown, 'string');
  const blindKeywords = { 1: '(?:Battery|电芯)', 2: '(?:Rating|安全等级)' };
  assert.equal(detectSectionHeaderInText('1. 电芯规格', { sectionKeywords: blindKeywords })?.sectionNumber, 1);
  assert.equal(detectSectionHeaderInText('2. 危险性概述', { sectionKeywords: blindKeywords }), null, 'Blind sectionKeywords must NOT match MSDS Section 2');
  assert.equal(detectSectionHeaderInText('2. 危险性概述')?.sectionNumber, 2, 'Default MSDS IoC loader preserves backward compatibility');

  // Neutral Markdown & Diagnostics without L1 chemical overrides
  const neutralC1Md = serializeFactsToMarkdown({ modelCode: 'LFP-280K', sourceName: 'bom.docx', productName: 'LFP Cell', ghs: { isHazardous: false }, components: [], physicalProperties: [], sections: {} }, { markdownLabels: {} });
  assert.ok(!neutralC1Md.includes('GHS') && !neutralC1Md.includes('CAS'), 'Neutral C1 Markdown must contain zero chemical literals');
  const neutralC2Md = serializeContext2ToMarkdown({ modelCode: 'LFP-280K', stage: 'STAGE_2', generatedAt: '2026-12-11', isHazardous: false, validation: { isValid: true }, editorOps: [], sections: {} });
  assert.ok(!neutralC2Md.includes('GHS') && !neutralC2Md.includes('象形图'), 'Neutral C2 Markdown must contain zero chemical literals');
  const neutralDiags = collectContext2Diagnostics({ modelCode: 'LFP-280K', validation: { isValid: false, totalItems: 1, casMismatches: [{ sectionNumber: 1, missingCas: 'SN-01' }] } });
  const neutralCasDiag = neutralDiags.find((d) => d.code === 'CAS_MISMATCH');
  assert.ok(neutralCasDiag && !neutralCasDiag.reason.includes('CAS'), 'Neutral diagnostics must use generic identifier wording');
  const msdsDiags = collectContext2Diagnostics({ modelCode: 'PA-1', validation: { isValid: false, totalItems: 1, casMismatches: [{ sectionNumber: 3, missingCas: '64-17-5' }] } }, { domainTerms: domainPack.auditDomainTerms });
  const msdsCasDiag = msdsDiags.find((d) => d.code === 'CAS_MISMATCH');
  assert.ok(msdsCasDiag && msdsCasDiag.reason.includes('CAS 编码'), 'L1 domainTerms override restores CAS label for MSDS');

  console.log('✅ [TEST PASSED] Batch 2 L3/L1 Externalization Parity & Heterogeneous Verification 100% passed!');
}

run().catch((err) => {
  console.error('❌ [TEST FAILED]', err?.stack || err);
  process.exit(1);
});
