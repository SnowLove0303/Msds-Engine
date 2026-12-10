import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import {
  resolveRowLabelMapping,
  applyLabelMappingsAndParentRestore,
  detectCompoundRegisteredLabels
} from '../src/governance/outline-normalizer.js';
import { buildStructuredContext2 } from '../src/context-governor.js';
import { computeL1GuidanceManifest } from '../src/agent-handshake-protocol.js';
import {
  listUserClassificationExamples,
  listUserLabelMappings,
  listUserTranslationMemory,
  resolveUserGovernanceContext,
  closeUserConfigDb
} from '../src/user-config-db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WEB_DIR, '..');

console.log('=== [TEST] Accepted 62-Model Corpus & Context 2 Governance Enrichment ===');

// 1. Unit & End-to-End Tests for Pure L2 resolveRowLabelMapping
{
  const s9Map = [{
    id: 'ulm_s9_app',
    sectionHint: '9',
    sourceLabel: '外观',
    aliases: ['外观', '外 观'],
    targetLabel: '外观：',
    enabled: true
  }];
  const s12Map = [{
    id: 'ulm_s12_other',
    sectionHint: '12',
    sourceLabel: '其他',
    aliases: ['其他'],
    targetLabel: '其他不利的影响：',
    enabled: true
  }];

  // 1a. Positive normalization with inline spaced Hanzi AND sequence preservation (no kvColon guessed)
  const pos = resolveRowLabelMapping('9.1 外 观：', s9Map, '9', { sourceLanguage: 'zh' });
  assert.equal(pos.matched, true);
  assert.equal(pos.label, '9.1 外观：');

  // 1b. Cross-section FP guard (Section 12 mapping MUST NOT fire in Section 11 or 9)
  const crossSec = resolveRowLabelMapping('其他：', s12Map, '11', { sourceLanguage: 'zh' });
  assert.equal(crossSec.matched, false);
  assert.equal(crossSec.label, '其他：');

  // 1c. Global sectionHint='' / 'any' / 'ANY' work uniformly in both resolveRowLabelMapping & applyLabelMappingsAndParentRestore,
  //     while disabled entries (enabled: false OR SQLite 0) are strictly ignored across row + S2 outline paths
  const globalMap = [
    { id: 'glob_1', sectionHint: '', sourceLabel: '通用字段', aliases: ['通用别名'], targetLabel: '标准字段：', enabled: true },
    { id: 'glob_any_lower', sectionHint: 'any', sourceLabel: '任意节小写', targetLabel: '全节匹配小写：', enabled: true },
    { id: 'glob_any_upper', sectionHint: 'ANY', sourceLabel: '任意节大写', targetLabel: '全节匹配大写：', enabled: true },
    { id: 'disabled_false', sectionHint: '2', sourceLabel: '禁用布尔', targetLabel: '误覆盖布尔：', enabled: false },
    { id: 'disabled_zero', sectionHint: '2', sourceLabel: '禁用零值', targetLabel: '误覆盖零值：', enabled: 0 }
  ];
  assert.equal(resolveRowLabelMapping('9.2 通用别名：', globalMap, '9').label, '9.2 标准字段：');
  assert.deepEqual(
    applyLabelMappingsAndParentRestore(['通用别名：甲', '任意节小写：乙', '任意节大写：丙', '禁用布尔：丁', '禁用零值：戊'], globalMap, '2'),
    ['标准字段：甲', '全节匹配小写：乙', '全节匹配大写：丙', '禁用布尔：丁', '禁用零值：戊']
  );

  // 1c-2. T1a-T1d: Leading numeric quantities/chemical prefixes MUST NOT collide or lose leading numbers;
  //       delimited single-level sequence prefixes (1. ) MUST remain preserved when target omits seq.
  const t1Mappings = [
    { id: 't1_sol', sectionHint: '1', sourceLabel: 'Solution', targetLabel: 'Solution Concentration:', enabled: true },
    { id: 't1_mg', sectionHint: '1', sourceLabel: 'mg/kg', targetLabel: 'Dosage:', enabled: true },
    { id: 't1_phase1', sectionHint: '1', sourceLabel: '1-Phase Input', targetLabel: 'Single Phase Input:', enabled: true },
    { id: 't1_prod', sectionHint: '1', sourceLabel: '产品名称', targetLabel: '产品名称：', enabled: true }
  ];
  assert.equal(resolveRowLabelMapping('10% Solution:', t1Mappings, '1').matched, false, 'T1a: 10% Solution must not lose leading 10%');
  assert.equal(resolveRowLabelMapping('50 mg/kg:', t1Mappings, '1').matched, false, 'T1b: 50 mg/kg must not lose leading 50');
  assert.equal(resolveRowLabelMapping('2-Phase Input:', t1Mappings, '1').matched, false, 'T1c: 2-Phase Input must not collide with 1-Phase Input');
  assert.equal(resolveRowLabelMapping('1. 产品名称：', t1Mappings, '1').label, '1. 产品名称：', 'T1d: delimited single-level prefix 1. must be preserved');

  // 1d. Channel-agnostic & schema-contract behavior: no hardcoded 'en' skip, 'default' colon works for non-zh/ja,
  //     and real full L1 userGovernance + domainPack preserves Japanese colon without forcing ASCII ':'
  const deDefaultColonRes = resolveRowLabelMapping('Druck：', [
    { id: 'de_1', sectionHint: '1', sourceLabel: 'Druck', targetLabel: 'Druck:', enabled: true }
  ], '1', { sourceLanguage: 'de', kvColonByLang: { zh: '：', ja: '：', default: ':' } });
  assert.equal(deDefaultColonRes.label, 'Druck:', 'T3a: kvColonByLang.default must resolve cleanly for de');

  const jaRes = resolveRowLabelMapping('販売名', [
    { id: 'ja_1', sectionHint: '1', sourceLabel: '販売名', targetLabel: '販売名：', enabled: true }
  ], '1', { sourceLanguage: 'ja' });
  assert.equal(jaRes.label, '販売名：', 'Japanese target colon must not be overwritten to ASCII :');

  const realUserGovForJa = resolveUserGovernanceContext({ customDbPath: path.join(WEB_DIR, 'data', 'user_config.db') });
  const jaFullCtx2 = buildStructuredContext2({
    modelCode: 'JA-FULL-PACK-01',
    sections: {
      1: {
        sectionNumber: 1,
        title: '1. 製品及び会社情報',
        rows: [
          { rowIndex: 0, cells: [{ text: '1. 製品及び会社情報' }] },
          { rowIndex: 1, cells: [{ text: '1.1 販売名：' }, { text: 'サンプル樹脂' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'ja',
    userGovernance: {
      ...realUserGovForJa,
      labelMappings: [
        ...realUserGovForJa.labelMappings,
        { id: 'ja_name', sectionHint: '1', sourceLabel: '販売名', targetLabel: '販売名：', enabled: true }
      ]
    }
  });
  const jaItem = jaFullCtx2.sections['1'].items.find((i) => i.seq === '1.1');
  assert.equal(jaItem?.labelCn, '販売名：', 'T3b: Real full userGovernance + domainPack must preserve Japanese colon on sourceLanguage="ja"');

  const emptyLangRes = resolveRowLabelMapping('2.1 Temp / Hum :', [
    { id: 'en_blind', sectionHint: '2', sourceLabel: 'Temp/Hum', aliases: ['Temp / Hum'], targetLabel: 'Ambient Conditions:', enabled: true }
  ], '2', { sourceLanguage: '' });
  assert.equal(emptyLangRes.label, '2.1 Ambient Conditions:', 'Empty sourceLanguage must preserve target ASCII colon and keep 2.1 seq');

  // 1e. Blind non-MSDS heterogeneous fixture (German calibration report via direct call & EN end-to-end buildStructuredContext2)
  const calMap = [
    { id: 'cal_2_env', sectionHint: '2', sourceLabel: 'Temp/Hum', aliases: ['Temp / Hum', 'Temp/Hum'], targetLabel: 'Ambient Conditions:', enabled: true }
  ];
  const calRes = resolveRowLabelMapping('2.1 Temp / Hum :', calMap, '2', {
    sourceLanguage: 'de',
    skipSourceLanguages: ['zh'],
    kvColon: ':'
  });
  assert.equal(calRes.matched, true);
  assert.equal(calRes.label, '2.1 Ambient Conditions:');

  const enBlindCtx1 = {
    modelCode: 'BLIND-CAL-EN',
    sections: {
      1: {
        sectionNumber: 1,
        title: '1. Calibration Device',
        rows: [
          { rowIndex: 0, cells: [{ text: '1. Calibration Device' }] },
          { rowIndex: 1, cells: [{ text: '1.1 Temp / Hum:' }, { text: '50% RH' }] }
        ]
      }
    }
  };
  const enBlindCtx2 = buildStructuredContext2(enBlindCtx1, {
    sourceLanguage: 'en',
    userPolicy: {},
    userGovernance: {
      tmMap: {},
      fieldMappings: [],
      labelMappings: [{ id: 'c1', sectionHint: '1', sourceLabel: 'Temp / Hum', targetLabel: 'Ambient Conditions:', enabled: true }],
      policy: {}
    }
  });
  const enBlindRow = enBlindCtx2.sections['1'].items.find((i) => i.seq === '1.1');
  assert.equal(enBlindRow?.labelCn, 'Ambient Conditions:', 'EN blind domain with empty userPolicy MUST apply custom L1 labelMappings');

  // 1f. T6: Top-level AND nested allowedSourceLanguages=['zh'] consistently block FR across BOTH S1 rows AND S2 outline
  const frProtected = buildStructuredContext2({
    modelCode: 'FR-PROTECT-01',
    sections: {
      1: {
        sectionNumber: 1,
        title: '1. Identification',
        rows: [
          { rowIndex: 0, cells: [{ text: '1. Identification' }] },
          { rowIndex: 1, cells: [{ text: 'Disposal:' }, { text: 'Incineration' }] }
        ]
      },
      2: {
        sectionNumber: 2,
        title: '2. Identification des dangers',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. Identification des dangers' }] },
          { rowIndex: 1, cells: [{ text: '2.1 Classification\nGHS: None' }] }
        ]
      },
      13: {
        sectionNumber: 13,
        title: '13. Elimination',
        rows: [
          { rowIndex: 0, cells: [{ text: '13. Elimination' }] },
          { rowIndex: 1, cells: [{ text: 'Disposal:' }, { text: 'Incineration' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'fr',
    userPolicy: { labelMappingAllowedSourceLanguages: ['zh'] },
    userGovernance: {
      tmMap: {},
      fieldMappings: [],
      labelMappings: [
        { id: 'cn_1', sectionHint: '1', sourceLabel: '废弃处置', aliases: ['Disposal'], targetLabel: '废弃处置：', enabled: true },
        { id: 'cn_2_p', sectionHint: '2', sourceLabel: 'Classification', targetLabel: '2.1 物质或混合物的分类', targetRole: 'SEQUENCED_LABEL', enabled: true },
        { id: 'cn_2_g', sectionHint: '2', sourceLabel: 'GHS', targetLabel: 'GHS危险性类别：', parentGroup: '2.1 物质或混合物的分类', enabled: true },
        { id: 'cn_13', sectionHint: '13', sourceLabel: '处置', aliases: ['Disposal'], targetLabel: '废弃处置：', enabled: true }
      ],
      policy: {
        outlinePolicyDefaults: { labelMappingAllowedSourceLanguages: ['zh'], kvColonByLang: { zh: '：', ja: '：', default: ':' } },
        section2OutlinePolicy: { useLabelMappingsGrouping: true, parentOrder: ['2.1 物质或混合物的分类'] }
      }
    }
  });
  assert.equal(frProtected.sections['1'].items[1]?.labelCn, 'Disposal:', 'T6 S1 French label must remain untouched under top-level allowedSourceLanguages=["zh"]');
  assert.equal(frProtected.sections['13'].items[1]?.labelCn, 'Disposal:', 'T6 S13 French label must remain untouched');
  const frS2Texts = frProtected.sections['2'].items.flatMap((i) => [
    i.textCn,
    i.labelCn,
    ...(Array.isArray(i.lines) ? i.lines.flatMap((l) => [l.textCn, l.labelCn]) : [])
  ]).filter(Boolean);
  assert.ok(frS2Texts.some((t) => /2\.1\s+Classification/.test(t)), 'T6 S2 French heading must remain intact');
  assert.ok(!frS2Texts.some((t) => /物质或混合物|危险性类别/.test(t)), `T6 S2 French outline must not be rewritten to Chinese: ${JSON.stringify(frS2Texts)}`);

  // 1g. T4: End-to-end buildStructuredContext2 preserves 3-level seq 9.1.2, prevents double-seq & broken cleanKey when targetLabel contains seq
  const syntheticCtx1 = {
    modelCode: 'BLIND-CAL-01',
    sections: {
      1: {
        sectionNumber: 1,
        title: '1. 产品名称',
        rows: [
          { rowIndex: 0, cells: [{ text: '1. 产品名称' }] },
          { rowIndex: 1, cells: [{ text: '1.1 产品名：' }, { text: '测试样品' }] }
        ]
      },
      9: {
        sectionNumber: 9,
        title: '9. Physical properties',
        rows: [
          { rowIndex: 0, cells: [{ text: '9. 物理和化学特性' }] },
          { rowIndex: 1, cells: [{ text: '9.1 外 观：' }, { text: '透明液体' }] },
          { rowIndex: 2, cells: [{ text: '9.1.2 外 观：' }, { text: '浅黄色' }] }
        ]
      }
    }
  };
  const ctx2 = buildStructuredContext2(syntheticCtx1, {
    sourceLanguage: 'zh',
    userPolicy: {},
    userGovernance: {
      tmMap: {},
      fieldMappings: [],
      labelMappings: [
        ...s9Map,
        { id: 'ulm_s1_prod_with_seq', sectionHint: '1', sourceLabel: '产品名', targetLabel: '1.1 产品名称：', enabled: true }
      ],
      policy: {}
    }
  });
  const s1Item = ctx2.sections['1'].items.find((i) => i.seq === '1.1');
  assert.equal(s1Item?.labelCn, '产品名称：', 'T4: targetLabel containing 1.1 must not double-prefix labelCn');
  assert.equal(s1Item?.cleanKey, '产品名称', 'T4: cleanKey must remain clean without embedded seq');
  assert.equal(s1Item?.labelEn, '1.1 Product name:', 'T4: labelEn must not contain 1.1 1.1 or lose STANDARD_LABEL_EN match');
  const s9Item = ctx2.sections['9'].items.find((i) => i.seq === '9.1');
  const s9SubItem = ctx2.sections['9'].items.find((i) => i.seq === '9.1.2');
  assert.ok(s9Item && s9SubItem, 'Expected both S9.1 and 3-level S9.1.2 row items');
  assert.equal(s9SubItem.seq, '9.1.2');
  assert.equal(s9SubItem.labelCn, '外观：', 'T4: 3-level seq must not leak trailing .2 into labelCn');
  assert.equal(s9Item.labelCn, '外观：');
  assert.equal(s9Item.labelEn, 'Appearance:');
}

// 2. Verify L1 user_config.db Enrichments & Cross-Section Sibling Label Compound Detection
{
  const cfgPath = path.join(WEB_DIR, 'data', 'user_config.db');
  const examples = listUserClassificationExamples({ enabledOnly: true }, cfgPath);
  const exampleIds = new Set(examples.map((e) => e.id));
  for (const expectedId of [
    'ex_merge_broken_line',
    'ex_split_sticky_kv',
    'ex_unswallow_label',
    'ex_rebucket_group',
    'ex_s2_sibling_labels_and_empty_pictogram',
    'ex_s11_multi_substance_unified_kv',
    'ex_s3_multiline_packed_table',
    'ex_s8_dirty_prefix_and_empty_ctrl_prune',
    'ex_s11_inline_component_kv_decompose',
    'ex_pdf_extraction_noise_and_split_row_merge',
    'ex_s2_embedded_notice_and_parent_dedupe'
  ]) {
    assert.ok(exampleIds.has(expectedId), `Missing expected L1 example ${expectedId}`);
  }

  const labelMappings = listUserLabelMappings({ enabledOnly: true }, cfgPath);
  const coveredSections = new Set(labelMappings.map((m) => String(m.sectionHint || '')));
  for (const s of ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12', '13', '14', '15']) {
    assert.ok(coveredSections.has(s), `Missing L1 label mappings for section ${s}`);
  }

  // Compound sibling label detection outside Section 2 (e.g., S8 & S9 & S15)
  const s8Glued = detectCompoundRegisteredLabels('呼吸系统防护： 建议佩戴防护口罩。手部防护： 建议戴上防护手套。', labelMappings, '8');
  assert.equal(s8Glued.length, 1, 'Expected S8 sibling labels to trigger COMPOUND_SIBLING_LABELS_UNSPLIT');
  const s9Glued = detectCompoundRegisteredLabels('9.1 外 观： 半透明液体 9.2 嗅觉阈值： 无数据', labelMappings, '9');
  assert.equal(s9Glued.length, 1, 'Expected S9 sibling labels to trigger COMPOUND_SIBLING_LABELS_UNSPLIT');
  const s15Glued = detectCompoundRegisteredLabels('其它规定： 符合下列法规要求：', labelMappings, '15');
  assert.equal(s15Glued.length, 1, 'Expected S15 sibling labels to trigger COMPOUND_SIBLING_LABELS_UNSPLIT');

  const tm = listUserTranslationMemory({ enabledOnly: true }, cfgPath);
  assert.ok(tm.length >= 85, `Expected enriched TM >= 85 entries, got ${tm.length}`);
  const tmBySrc = new Map(tm.map((r) => [r.sourceText, r]));
  assert.equal(tmBySrc.get('信号词：')?.priority, 95, 'Existing user TM priority must remain untouched');
  assert.ok(tmBySrc.has('喷涂过程中要求有呼吸防护设备。'), 'Expected corpus-mined S8 TM entry');

  const manifest = computeL1GuidanceManifest({ classificationExamples: examples, labelMappings });
  assert.ok(manifest.digest && manifest.examplesCount >= 11 && manifest.labelMappingsCount >= 90);
  closeUserConfigDb();
}

// 3. Verify Manifest, msds_repo.db (BENCHMARK_APPROVED Preserved + 248 USER_ACCEPTED), and 62-Model Benchmark Corpus DB
{
  const manifestPath = path.join(WEB_DIR, 'data', 'accepted_corpus_manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  assert.equal(manifest.totalModels, 62);
  const byModel = new Map(manifest.models.map((m) => [m.model, m]));
  assert.equal(byModel.get('PU-1004')?.deliverableDir, 'test-outputs/pu-1004-blind');
  assert.equal(byModel.get('PU-1008')?.deliverableDir, 'output/PU-1008');
  assert.equal(byModel.get('PU-218A')?.deliverableDir, '体系交接文档/MSDS_Studio_Agent_Test_Kit/output/PU-218A');
  assert.equal(byModel.get('OS-8503')?.deliverableDir, '算法训练材料/TDS MSDS 重写版/Word/06-3 水性聚碳化二亚胺交联剂 OS/OS-8503');
  assert.equal(byModel.get('PU-6088')?.deliverableDir, '算法训练材料/TDS MSDS 重写版/Word/01-1 单组份水性聚氨酯树脂 PU/PU-6088');

  const repoDb = new DatabaseSync(path.join(WEB_DIR, 'data', 'msds_repo.db'), { readOnly: true });
  const benchRows = repoDb.prepare("SELECT id, model FROM msds_records WHERE status = 'BENCHMARK_APPROVED'").all();
  const acceptedRows = repoDb.prepare("SELECT id, model FROM msds_records WHERE status = 'USER_ACCEPTED'").all();
  assert.equal(benchRows.length, 4, 'PA-4821A benchmark records must remain 4');
  assert.equal(acceptedRows.length, 248, 'All 62 accepted models x 4 variants must equal 248 USER_ACCEPTED rows');
  for (const r of [...benchRows.slice(0, 2), ...acceptedRows.slice(0, 6)]) {
    const cachedDoc = path.join(WEB_DIR, 'data', 'docs', `${r.id}.docx`);
    assert.ok(fs.existsSync(cachedDoc), `Missing cached preview DOCX ${cachedDoc}`);
  }
  repoDb.close();

  const bcDb = new DatabaseSync(path.join(WEB_DIR, 'data', 'benchmark_corpus.db'), { readOnly: true });
  const modelCnt = bcDb.prepare('SELECT COUNT(*) as c FROM corpus_models').get().c;
  const docCnt = bcDb.prepare('SELECT COUNT(*) as c FROM corpus_documents').get().c;
  bcDb.close();
  assert.equal(modelCnt, 62, 'Expected all 62 models in benchmark_corpus.db');
  assert.equal(docCnt, 310, 'Expected 62 x 5 roles = 310 docs in benchmark_corpus.db');
  assert.ok(fs.existsSync(path.join(WEB_DIR, 'data', 'benchmark_corpus_analysis.md')), 'Report markdown must exist');
}

console.log('TEST_ACCEPTED_CORPUS_CONTEXT2_GOVERNANCE_PASS');
