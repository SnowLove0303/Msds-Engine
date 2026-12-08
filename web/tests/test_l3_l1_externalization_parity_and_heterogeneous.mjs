import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { discoverMatchingPolicies, UNIVERSAL_OPERATORS } from '../src/context-universal-governor.js';
import { extractSourceFacts, collectTemplateSlots } from '../src/msds-handoff.js';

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

  console.log('✅ [TEST PASSED] Batch 2 L3/L1 Externalization Parity & Heterogeneous Verification 100% passed!');
}

run().catch((err) => {
  console.error('❌ [TEST FAILED]', err?.stack || err);
  process.exit(1);
});
