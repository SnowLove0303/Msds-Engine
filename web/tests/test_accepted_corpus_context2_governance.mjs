import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import {
  resolveRowLabelMapping,
  applyLabelMappingsAndParentRestore,
  detectCompoundRegisteredLabels,
  detectPunctuationMixedIssues,
  resolveTranslationWithPriority,
  applyPatternTranslationRules,
  splitLabelSequencePrefix,
  normalizeOutlineLines,
  classifyOutlineHierarchy,
  normalizeHeadingStem,
  applyGovernancePolicyToText
} from '../src/context-universal-governor.js';
import { buildStructuredContext2, loadDomainPack } from '../src/context-governor.js';
import { computeL1GuidanceManifest } from '../src/agent-handshake-protocol.js';
import { runCorpusMonitor } from '../scripts/monitor_accepted_corpus.mjs';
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

  // 1h. [ISSUE-01] Channel-scoped outline colon & URL/empty-policy safety
  assert.equal(
    applyGovernancePolicyToText('Ref: https://example.com/a:b', { punctuationPolicy: { normalizeColon: 'zh' } }, { kvColon: '：', kvValueSeparator: '' }),
    'Ref：https://example.com/a:b',
    'ISSUE-01: Must only normalize primary KV boundary colon and preserve URL inner colons'
  );
  assert.equal(
    applyGovernancePolicyToText('https://example.com/12:30', { punctuationPolicy: { normalizeColon: 'zh' } }, { kvColon: '：', kvValueSeparator: '' }),
    'https://example.com/12:30',
    'ISSUE-01: Standalone URL must never have scheme colon converted'
  );
  assert.equal(
    applyGovernancePolicyToText('12:30:00', { punctuationPolicy: { normalizeColon: 'zh' } }, { kvColon: '：', kvValueSeparator: '' }),
    '12:30:00',
    'ISSUE-01: Numeric time string must remain untouched'
  );
  assert.equal(
    applyGovernancePolicyToText('Raw Label: Value', {}, {}),
    'Raw Label: Value',
    'ISSUE-01: Empty blind policy must not mutate colons'
  );
  assert.deepEqual(
    normalizeOutlineLines(['信号词:', '危险'], { kvColon: '：', kvValueSeparator: '' }),
    ['信号词：危险'],
    'ISSUE-01: normalizeOutlineLines Pass 2 folding respects injected channel kvColon and empty separator'
  );

  // CN source + targetLang='en' hybrid policy MUST keep fullwidth Chinese colons in S2 outline (0 PUNCTUATION_MIXED_COLON)
  const cnTargetEnCtx2 = buildStructuredContext2({
    modelCode: 'CN-S2-COLON-01',
    ghs: { isHazardous: true, signalWord: '危险', categories: ['Cat 4 (H332)'] },
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. 危险性概述',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. 危险性概述' }] },
          { rowIndex: 1, cells: [{ text: '2.1 GHS危险性类别：\n急性毒性，类别4（H332）\nGHS-象形图:\n[象形图]\n信号词:\n危险' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'zh',
    targetLang: 'en',
    targetLanguages: ['zh', 'en'],
    userGovernance: realUserGovForJa
  });
  const s2ColonLines = cnTargetEnCtx2.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines?.map((l) => l.textCn) || [];
  assert.ok(s2ColonLines.includes('GHS-象形图：[象形图]'), `ISSUE-01: Expected CN fullwidth colon on GHS-象形图 without ASCII flip, got ${JSON.stringify(s2ColonLines)}`);
  assert.ok(s2ColonLines.includes('信号词：危险'), `ISSUE-01: Expected CN fullwidth colon on 信号词, got ${JSON.stringify(s2ColonLines)}`);
  assert.equal((cnTargetEnCtx2.contentPolicyReviews || []).filter((r) => r.sectionNumber === 2 && r.type === 'PUNCTUATION_MIXED_COLON').length, 0);

  // Cross-domain heterogeneous DE calibration SOP under targetLang='zh'
  const deCalPreOutlinePolicy = [
    { id: 'de_cal_pre_outline', stage: 'pre_outline', match: { allowedSections: [2], excludeMultiCol: true }, op: 'text_replace_and_split', params: {} }
  ];
  const deCalSop = buildStructuredContext2({
    modelCode: 'DE-SOP-01',
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. Kalibrierung',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. Kalibrierung' }] },
          { rowIndex: 1, cells: [{ text: '2.1 Bedingungen：50% RH' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'de',
    targetLang: 'zh',
    userGovernance: {
      tmMap: {},
      fieldMappings: [],
      labelMappings: [],
      policy: {
        l1Policies: deCalPreOutlinePolicy,
        punctuationPolicy: { normalizeColon: 'zh' },
        outlinePolicyDefaults: { kvColonByLang: { zh: '：', de: ':', default: ':' }, kvValueSeparatorByLang: { zh: '', default: ' ' } }
      }
    }
  });
  const deCalLines = deCalSop.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines?.map((l) => l.textCn) || [];
  assert.ok(deCalLines.includes('2.1 Bedingungen: 50% RH'), `ISSUE-01: German channel must resolve ":" + " ", got ${JSON.stringify(deCalLines)}`);

  // 1i. [ISSUE-02] Regional subtags ('en-US' / 'fr-FR'), non-wildcard isolation & explicit skipSourceLanguages opt-out
  const enUsGrouped = buildStructuredContext2({
    modelCode: 'EN-US-01',
    ghs: { isHazardous: true },
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. Hazards Identification',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. Hazards Identification' }] },
          { rowIndex: 1, cells: [{ text: 'Hazard statements: Irritating to skin.' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'en-US',
    userGovernance: realUserGovForJa
  });
  const enUsLines = enUsGrouped.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines?.map((l) => l.textEn) || [];
  assert.ok(enUsLines.some((t) => /^2\.3\s+Hazard statements$/i.test(t)), `ISSUE-02: en-US must match parentTitlesEn cleanly, got ${JSON.stringify(enUsLines)}`);

  const frFrGrouped = buildStructuredContext2({
    modelCode: 'FR-FR-01',
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. Dangers',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. Dangers' }] },
          { rowIndex: 1, cells: [{ text: 'Mentions de danger: Irritant' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'fr-FR',
    userGovernance: {
      tmMap: {},
      fieldMappings: [],
      labelMappings: [
        { id: 'fr_h', sectionHint: '2', sourceLabel: '危险', aliases: ['Mentions de danger'], targetLabel: '危险性说明：', parentGroup: '2.3 P_SRC', targetRole: 'SUB_LABEL', enabled: true }
      ],
      policy: {
        l1Policies: [
          { id: 'fr_s2_pre_outline', stage: 'pre_outline', match: { allowedSections: [2], excludeMultiCol: true }, op: 'text_replace_and_split', params: {} }
        ],
        labelMappingAllowedSourceLanguages: ['zh'],
        section2OutlinePolicy: {
          useLabelMappingsGrouping: true,
          parentOrder: ['2.3 P_SRC'],
          parentTitlesByLang: { FR: { '2.3 P_SRC': '2.3 Mentions de danger FR' }, '*': { '2.3 P_SRC': '2.3 WILDCARD' } }
        }
      }
    }
  });
  const frFrLines = frFrGrouped.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines?.map((l) => l.textCn) || [];
  assert.ok(frFrLines.includes('2.3 Mentions de danger FR'), `ISSUE-02: fr-FR must resolve FR parent table, got ${JSON.stringify(frFrLines)}`);

  const koWildcardGuard = buildStructuredContext2({
    modelCode: 'KO-WILDCARD-01',
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. 유해성·위험성',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. 유해성·위험성' }] },
          { rowIndex: 1, cells: [{ text: '위험·유해성 문구: 없음' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'ko',
    userGovernance: {
      tmMap: {},
      fieldMappings: [],
      labelMappings: [
        { id: 'ko_h', sectionHint: '2', sourceLabel: '危险', aliases: ['위험·유해성 문구'], targetLabel: '危险性说明：', parentGroup: '2.3 P_SRC', targetRole: 'SUB_LABEL', enabled: true }
      ],
      policy: {
        l1Policies: [
          { id: 'ko_s2_pre_outline', stage: 'pre_outline', match: { allowedSections: [2], excludeMultiCol: true }, op: 'text_replace_and_split', params: {} }
        ],
        section2OutlinePolicy: {
          useLabelMappingsGrouping: true,
          parentOrder: ['2.3 P_SRC'],
          parentTitlesByLang: { '*': { '2.3 P_SRC': '2.3 WILDCARD' }, default: { '2.3 P_SRC': '2.3 DEFAULT' } }
        }
      }
    }
  });
  const koLines = koWildcardGuard.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines?.map((l) => l.textCn) || [];
  assert.ok(!koLines.includes('2.3 WILDCARD') && !koLines.includes('2.3 DEFAULT'), `ISSUE-02: Unknown locale must NOT hijack wildcard/default parent titles, got ${JSON.stringify(koLines)}`);

  const explicitSkipEn = buildStructuredContext2({
    modelCode: 'SKIP-EN-01',
    ghs: { isHazardous: true },
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. Hazards',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. Hazards' }] },
          { rowIndex: 1, cells: [{ text: 'Hazard statements: None' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'en',
    userGovernance: {
      ...realUserGovForJa,
      policy: {
        ...realUserGovForJa.policy,
        labelMappingSkipSourceLanguages: ['en']
      }
    }
  });
  const skipEnLines = explicitSkipEn.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines?.map((l) => l.textEn) || [];
  assert.ok(!skipEnLines.some((t) => /^2\.3\s+Hazard statements$/i.test(t)), `ISSUE-02: Explicit skipSourceLanguages=['en'] must suppress S2 grouping even with parentTitlesEn, got ${JSON.stringify(skipEnLines)}`);

  // Partial parentTitlesByLang SEQUENCED_LABEL fallback probes (fr-FR & en-US): zero body duplication & zero CJK/ZH colon leak
  const frPartialTable = buildStructuredContext2({
    modelCode: 'FR-PARTIAL-01',
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. Dangers',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. Dangers' }] },
          { rowIndex: 1, cells: [{ text: 'Autres dangers: Aucun' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'fr-FR',
    userGovernance: {
      tmMap: {},
      fieldMappings: [],
      labelMappings: [
        { id: 'fr_seq_missing', sectionHint: '2', sourceLabel: '2.5 其他危险', aliases: ['Autres dangers'], targetLabel: '2.5 其他危险', targetRole: 'SEQUENCED_LABEL', enabled: true }
      ],
      policy: {
        l1Policies: [
          { id: 'fr_partial_pre', stage: 'pre_outline', match: { allowedSections: [2], excludeMultiCol: true }, op: 'text_replace_and_split', params: {} }
        ],
        labelMappingAllowedSourceLanguages: ['zh'],
        section2OutlinePolicy: {
          useLabelMappingsGrouping: true,
          parentOrder: ['2.5 其他危险'],
          parentTitlesByLang: { fr: { '2.3 其他': '2.3 Autres' } }
        }
      }
    }
  });
  const frPartialLines = frPartialTable.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines?.map((l) => l.textCn) || [];
  assert.ok(
    frPartialLines.includes('Autres dangers: Aucun') && !frPartialLines.some((l) => l.includes('Aucun：') || l.includes('其他危险')),
    `OrthoAudit CRITICAL: fr-FR partial parentTitlesByLang must not duplicate body or leak ZH colon/label, got ${JSON.stringify(frPartialLines)}`
  );

  const enUsPartialTable = buildStructuredContext2({
    modelCode: 'EN-US-PARTIAL-01',
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. Hazards Identification',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. Hazards Identification' }] },
          { rowIndex: 1, cells: [{ text: '2.6 Extra notes: None' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'en-US',
    userGovernance: {
      tmMap: {},
      fieldMappings: [],
      labelMappings: [
        { id: 'en_seq_missing', sectionHint: '2', sourceLabel: '2.6 附加说明', aliases: ['2.6 Extra notes'], targetLabel: '2.6 附加说明', targetRole: 'SEQUENCED_LABEL', enabled: true }
      ],
      policy: {
        l1Policies: [
          { id: 'en_us_partial_pre', stage: 'pre_outline', match: { allowedSections: [2], excludeMultiCol: true }, op: 'text_replace_and_split', params: {} }
        ],
        labelMappingAllowedSourceLanguages: ['zh'],
        section2OutlinePolicy: {
          useLabelMappingsGrouping: true,
          parentOrder: ['2.6 附加说明'],
          parentTitlesByLang: { EN: { '2.3 其他': '2.3 Other EN' } }
        }
      }
    }
  });
  const enUsPartialCn = enUsPartialTable.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines?.map((l) => l.textCn) || [];
  const enUsPartialEn = enUsPartialTable.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines?.map((l) => l.textEn) || [];
  assert.ok(
    enUsPartialEn.includes('2.6 Extra notes: None') && !enUsPartialCn.some((l) => l.includes('None: None') || l.includes('附加说明')),
    `OrthoAudit CRITICAL: en-US partial parentTitlesByLang must not duplicate body or leak CJK, got cn=${JSON.stringify(enUsPartialCn)} en=${JSON.stringify(enUsPartialEn)}`
  );

  // 1j. [ISSUE-03] Unicode accented sticky heading sequence splitting + outline SSOT & unit prefix immunity
  assert.deepEqual(splitLabelSequencePrefix('1.2État physique:'), { seqPrefix: '1.2', separator: '', stem: 'État physique:' });
  assert.deepEqual(splitLabelSequencePrefix('1.2Überblick:'), { seqPrefix: '1.2', separator: '', stem: 'Überblick:' });
  assert.equal(resolveRowLabelMapping('1.2État physique:', [{ id: 'fr_12', sectionHint: '9', sourceLabel: 'État physique', targetLabel: 'État physique :', enabled: true }], '9').label, '1.2 État physique :');
  assert.equal(normalizeHeadingStem('1.2État physique:'), 'état physique');
  assert.equal(normalizeHeadingStem('3.5mm Thickness:'), '3.5mm thickness');
  assert.deepEqual(splitLabelSequencePrefix('3.5mm Thickness'), { seqPrefix: '', separator: '', stem: '3.5mm Thickness' });
  assert.deepEqual(splitLabelSequencePrefix('3.5MPa Pressure'), { seqPrefix: '', separator: '', stem: '3.5MPa Pressure' });
  assert.deepEqual(splitLabelSequencePrefix('2.5D Display'), { seqPrefix: '', separator: '', stem: '2.5D Display' });

  assert.deepEqual(
    normalizeOutlineLines(['1.2État physique', 'État physique: Liquide']),
    ['1.2\tÉtat physique: Liquide'],
    'OrthoAudit SSOT: normalizeOutlineLines Pass 1 must fold Unicode accented sticky heading'
  );
  assert.deepEqual(
    normalizeOutlineLines(['3.5mm Thickness:', '2 mm']),
    ['3.5mm Thickness: 2 mm'],
    'OrthoAudit SSOT: normalizeOutlineLines must treat 3.5mm as non-sequence KV heading and fold short value'
  );
  const hierSticky = classifyOutlineHierarchy(['1.2État physique:', '1.2Überblick:', '3.5mm Thickness: 2 mm', '2.5D Display: IPS']);
  assert.equal(hierSticky[0].outlineRole, 'PARENT_HEADER');
  assert.equal(hierSticky[1].outlineRole, 'PARENT_HEADER');
  assert.equal(hierSticky[2].outlineRole, 'KV_INLINE');
  assert.equal(hierSticky[2].hierarchyLevel, 1);
  assert.equal(hierSticky[3].outlineRole, 'KV_INLINE');
  assert.equal(hierSticky[3].hierarchyLevel, 1);

  assert.deepEqual(
    applyLabelMappingsAndParentRestore(
      ['Temp / Hum: 50% RH'],
      [{ id: 'c_blind_ws', sectionHint: '1', sourceLabel: 'Temp / Hum', targetLabel: 'Ambient Conditions:', enabled: true }],
      '1',
      {}
    ),
    ['Ambient Conditions: 50% RH'],
    'OrthoAudit MAJOR: Blind {} applyLabelMappingsAndParentRestore must preserve value separator whitespace'
  );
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
  assert.ok(tm.length >= 170, `Expected enriched TM >= 170 entries, got ${tm.length}`);
  const tmBySrc = new Map(tm.map((r) => [r.sourceText, r]));
  assert.equal(tmBySrc.get('信号词：')?.priority, 95, 'Existing user TM priority must remain untouched');
  assert.ok(tmBySrc.has('喷涂过程中要求有呼吸防护设备。'), 'Expected corpus-mined S8 TM entry');
  assert.ok(tmBySrc.has('根据GHS不属于危险物'), 'Expected 22-model consensus S2 entry');

  const manifest = computeL1GuidanceManifest({ classificationExamples: examples, labelMappings });
  assert.ok(manifest.digest && manifest.examplesCount >= 11 && manifest.labelMappingsCount >= 90);
  closeUserConfigDb();
}

// 2b. [ISSUE-01/02/05/06/07] Generic L0 Punctuation/Comparator Guards & Parametric Pattern/Compositional TM
{
  // L0 mathematical ratio & URI protection vs genuine mixed colons
  assert.deepEqual(detectPunctuationMixedIssues('7-9 （按1:10的比例用水稀释）'), []);
  assert.deepEqual(detectPunctuationMixedIssues('Mix ratio 3:5 at 12:30'), []);
  assert.deepEqual(detectPunctuationMixedIssues('Ref https://example.com:8443/v1:ok'), []);
  assert.deepEqual(detectPunctuationMixedIssues('12:30:00:24 帧'), []);
  assert.deepEqual(detectPunctuationMixedIssues('https://a.b : 备注'), []);
  assert.deepEqual(detectPunctuationMixedIssues('https://example.com：备注'), []);
  assert.equal(detectPunctuationMixedIssues('参考：https://example.com；来源：内部').find((r) => r.type === 'COMPOUND_MULTI_KV_LINE')?.type, 'COMPOUND_MULTI_KV_LINE');
  assert.equal(detectPunctuationMixedIssues('爆炸上限（丙二醇甲醚醋酸酯）[％(V/V)]:7.0%')[0]?.type, 'PUNCTUATION_MIXED_COLON');
  assert.equal(detectPunctuationMixedIssues('Voltage: 12伏')[0]?.type, 'PUNCTUATION_MIXED_COLON');
  assert.equal(detectPunctuationMixedIssues('Boiling point：100 °C')[0]?.type, 'PUNCTUATION_MIXED_COLON');

  // L0 comparative predicate guard on CANDIDATE_KV_WITH_SEMICOLON + L1 nonKvSemicolonHeadPattern
  assert.deepEqual(detectPunctuationMixedIssues('厚度≥0.4 mm；穿透时间≥480 min'), []);
  assert.deepEqual(detectPunctuationMixedIssues('厚度＞0.4 mm；穿透时间＞480 min'), []);
  assert.deepEqual(detectPunctuationMixedIssues('Voltage>=5V; Current<=2A'), []);
  assert.deepEqual(detectPunctuationMixedIssues('Note Clause; detailed guidance text here', { nonKvSemicolonHeadPattern: '^Note Clause$' }), []);
  assert.equal(detectPunctuationMixedIssues('闪点；闭杯大于60摄氏度')[0]?.type, 'CANDIDATE_KV_WITH_SEMICOLON');
  assert.equal(detectPunctuationMixedIssues('毒性：无资料；刺激性：无资料')[0]?.type, 'COMPOUND_MULTI_KV_LINE');

  // Blind parametric pattern TM + targetLang isolation + Fail-Closed invalid regex + empty no-op + ReDoS & interpolation safety
  const blindRules = [
    { id: 'en_mass', targetLang: 'en', pattern: '^Mass\\s+([0-9.]+)\\s*kg$', template: 'Mass: $1 kg' },
    { id: 'de_mass', targetLang: 'de', pattern: '^Mass\\s+([0-9.]+)\\s*kg$', template: 'Gewicht: $1 kg' }
  ];
  assert.equal(applyPatternTranslationRules('Mass 4.2 kg', []), null);
  assert.equal(applyPatternTranslationRules('Mass 4.2 kg', blindRules, { targetLang: 'en' })?.text, 'Mass: 4.2 kg');
  assert.equal(applyPatternTranslationRules('Mass 4.2 kg', blindRules, { targetLang: 'de' })?.text, 'Gewicht: 4.2 kg');
  assert.throws(() => applyPatternTranslationRules('x', [{ pattern: '[unclosed', template: 'y' }]), /PATTERN_TM_CONFIG_ERROR/);
  const singlePassRes = applyPatternTranslationRules('Tag foo $2 | bar', [
    { id: 'single_pass', targetLang: 'en', pattern: '^Tag\\s+(.+?)\\s*\\|\\s*(.+)$', template: '${1:+Head $1} -> $2' }
  ], { targetLang: 'en' });
  assert.equal(singlePassRes?.text, 'Head foo $2 -> bar');
  const globalSliceRes = applyPatternTranslationRules('Prefix val10', [
    { id: 'global_oob', targetLang: 'en', pattern: '(val\\d+)', flags: 'ig', template: '$1[$2]' }
  ], { targetLang: 'en' });
  assert.equal(globalSliceRes?.text, 'Prefix val10[]');

  // Compositional KV, multiline, sentence split & strict atomic cleanliness rejection
  const realGov = resolveUserGovernanceContext({ targetLang: 'en', readOnly: true });
  const domainPack = loadDomainPack();
  assert.ok(Array.isArray(realGov.policy.patternTranslationRules) && realGov.policy.patternTranslationRules.length >= 13);

  const unseenCtx2 = buildStructuredContext2({
    modelCode: 'UNSEEN-VAR-01',
    ghs: { isHazardous: false },
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. 危险性概述',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. 危险性概述' }] },
          {
            rowIndex: 1,
            cells: [{ text: '2.1 物质或混合物的分类\nGHS分类：根据GHS不属于危险物\n易燃液体，类别3\n2.2 标签要素\nGHS-象形图：[象形图]\n废弃处置：P501 将本品或其容器送至有资质的废物处理厂处置。\nGHS-象形图 丙二醇甲醚' }]
          }
        ]
      },
      9: {
        sectionNumber: 9,
        title: '9. 理化特性',
        rows: [
          { rowIndex: 0, cells: [{ text: '9. 理化特性' }] },
          { rowIndex: 1, cells: [{ text: '9.3pH值（5%水溶液）：' }, { text: '7-9 （按1:10的比例用水稀释）' }] },
          { rowIndex: 2, cells: [{ text: '9.10 饱和蒸气压：' }, { text: '约95 hPa在40℃' }] },
          { rowIndex: 3, cells: [{ text: '9.11 相对密度：' }, { text: '约1.08 g/cm³' }] }
        ]
      },
      14: {
        sectionNumber: 14,
        title: '14. 运输信息',
        rows: [
          { rowIndex: 0, cells: [{ text: '14. 运输信息' }] },
          { rowIndex: 1, cells: [{ text: '14.4 用户特殊注意事项：' }, { text: '非危险货物。\n避免温度高于+35℃，温度不可低于+5℃。\n远离食物、酸和碱。' }] }
        ]
      }
    }
  }, {
    sourceLanguage: 'zh',
    targetLang: 'en',
    targetLanguages: ['zh', 'en'],
    userGovernance: realGov,
    domainPack
  });

  const s2OutLines = unseenCtx2.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines?.map((l) => l.textEn) || [];
  assert.ok(s2OutLines.some((l) => l.includes('GHS Classification: Not classified as a hazardous chemical according to GHS.')), `Expected compositional S2 GHS line, got ${JSON.stringify(s2OutLines)}`);
  assert.ok(s2OutLines.some((l) => l.includes('Flammable liquids, Category 3')), `Expected dynamic GHS category rule, got ${JSON.stringify(s2OutLines)}`);
  assert.ok(s2OutLines.some((l) => l.includes('GHS pictograms: [Pictogram]')), `Expected compositional pictogram line, got ${JSON.stringify(s2OutLines)}`);
  assert.ok(s2OutLines.some((l) => l.includes('Disposal: P501 Dispose of contents/container')), `Expected compositional P501 line, got ${JSON.stringify(s2OutLines)}`);
  assert.ok(s2OutLines.some((l) => l.includes('GHS Pictograms: 1-Methoxy-2-propanol')), `Expected resolveGroups pictogram+chemical line, got ${JSON.stringify(s2OutLines)}`);

  const s9Items = unseenCtx2.sections['9'].items;
  assert.equal(s9Items[1].labelEn, '9.3 pH (5% aqueous solution):');
  assert.equal(s9Items[2].valueEn, 'Approx. 95 hPa at 40 °C');
  assert.equal(s9Items[3].valueEn, 'Approx. 1.08 g/cm³');
  assert.equal((unseenCtx2.contentPolicyReviews || []).filter((r) => r.sectionNumber === 9 && r.type === 'PUNCTUATION_MIXED_COLON').length, 0);

  const s14NoteValEn = unseenCtx2.sections['14'].items[1].valueEn;
  assert.ok(s14NoteValEn.includes('Not classified as dangerous goods.') && s14NoteValEn.includes('Temperature must not exceed +35 °C and must not fall below +5 °C.') && s14NoteValEn.includes('Keep away from food, acids and bases.'), `Expected multiline S14 composition, got ${s14NoteValEn}`);

  // Atomic counter-examples: partial unknown halves/sentences must NOT emit half-translated output
  const partialKv = resolveTranslationWithPriority({
    sourceText: 'GHS分类：未入库未知测试词条',
    userTmMap: realGov.tmMap,
    scriptConstraints: realGov.policy.scriptConstraints
  });
  assert.equal(partialKv.status, 'PENDING_TRANSLATION');
  const partialSent = resolveTranslationWithPriority({
    sourceText: '若意外吞食，不要催吐，立即就医。未入库测试尾句。',
    userTmMap: realGov.tmMap,
    scriptConstraints: realGov.policy.scriptConstraints
  });
  assert.equal(partialSent.status, 'PENDING_TRANSLATION');
  const partialGroup = resolveTranslationWithPriority({
    sourceText: 'GHS-象形图 未入库未知化学品',
    userTmMap: realGov.tmMap,
    patternRules: realGov.policy.patternTranslationRules,
    scriptConstraints: realGov.policy.scriptConstraints
  });
  assert.equal(partialGroup.status, 'PENDING_TRANSLATION');

  // Unequal explicit sequence prefix guard: tm['2.3 其他危险'] must NOT resolve '2.5 其他危险：无'
  const mismatchedSeqRes = resolveTranslationWithPriority({
    sourceText: '2.5 其他危险：无',
    userTmMap: { '2.3 其他危险': '2.3 Other hazards', '无': 'None' },
    scriptConstraints: realGov.policy.scriptConstraints
  });
  assert.equal(mismatchedSeqRes.status, 'PENDING_TRANSLATION');

  // ReDoS linear-time bound on pat_approx_* with 20,000-digit input (< 50 ms)
  const redosStart = Date.now();
  assert.equal(applyPatternTranslationRules(`约${'1'.repeat(20000)} 在 40K!`, realGov.policy.patternTranslationRules, { targetLang: 'en' }), null);
  assert.equal(applyPatternTranslationRules(`约${'1.1'.repeat(4000)}!`, realGov.policy.patternTranslationRules, { targetLang: 'en' }), null);
  assert.ok(Date.now() - redosStart < 50, 'Pattern translation rules must evaluate 20k-char mismatch in <50ms');
  assert.equal(applyPatternTranslationRules('约 3,300 mg/kg', realGov.policy.patternTranslationRules, { targetLang: 'en' })?.text, 'Approx. 3,300 mg/kg');
  assert.equal(applyPatternTranslationRules('约130hPa在50℃', realGov.policy.patternTranslationRules, { targetLang: 'en' })?.text, 'Approx. 130hPa at 50℃');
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

// 4. [REQ-04] Automated Read-Only Corpus Monitor Smoke & DB Invariant Verification
{
  const monSummary = await runCorpusMonitor({ onlyDocx: true, limit: 2, reportPath: false });
  assert.equal(monSummary.ok, true);
  assert.equal(monSummary.manifestCheck.totalModels, 62);
  assert.equal(monSummary.manifestCheck.missingFiles.length, 0);
  assert.equal(monSummary.repoDbCheck.benchmarkCount, 4);
  assert.equal(monSummary.repoDbCheck.acceptedCount, 248);
  assert.equal(monSummary.corpusDbCheck.modelsCount, 62);
  assert.equal(monSummary.corpusDbCheck.documentsCount, 310);
  assert.ok(monSummary.configDbCheck.tmCount >= 170);
  assert.equal(monSummary.replay.replayedModels, 2);
  assert.equal(monSummary.replay.ok, 2);
  assert.equal(monSummary.replay.err, 0);
  assert.equal(monSummary.replay.s2MixedColonCount, 0, 'Expected 0 S2:PUNCTUATION_MIXED_COLON in replayed CN DOCX models');
  const semiWarnings = (monSummary.replay.reviewBreakdown || []).find(([k]) => k === 'S8:CANDIDATE_KV_WITH_SEMICOLON')?.[1] || 0;
  assert.equal(semiWarnings, 0, 'Expected 0 S8:CANDIDATE_KV_WITH_SEMICOLON false positives');

  // Verify strict read-only --configDb opening (chmod 0444) + --limit 0 + invalid threshold fail-fast
  const tmpRoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-mon-ro-'));
  const roConfigCopy = path.join(tmpRoDir, 'user_config_ro.db');
  try {
    fs.copyFileSync(path.join(WEB_DIR, 'data', 'user_config.db'), roConfigCopy);
    const statBefore = fs.statSync(roConfigCopy);
    fs.chmodSync(roConfigCopy, 0o444);
    const roSummary = await runCorpusMonitor({ configDb: roConfigCopy, limit: 0, reportPath: false });
    assert.equal(roSummary.replay.replayedModels, 0, '--limit 0 must replay 0 models cleanly');
    assert.ok(roSummary.configDbCheck.tmCount >= 120);
    const roGov = resolveUserGovernanceContext({ targetLang: 'en', readOnly: true }, roConfigCopy);
    assert.ok(Object.keys(roGov.tmMap).length >= 100);
    const statAfter = fs.statSync(roConfigCopy);
    assert.equal(statAfter.size, statBefore.size, 'Read-only configDb must remain byte-unchanged');

    const limitZeroCli = execFileSync(
      process.execPath,
      [path.join(WEB_DIR, 'scripts', 'monitor_accepted_corpus.mjs'), '--limit', '0', '--noReport', '--maxMixedColons', '0'],
      { cwd: REPO_ROOT, encoding: 'utf8' }
    );
    assert.equal(JSON.parse(limitZeroCli).replay.replayedModels, 0);

    let failedInvalidFlag = false;
    try {
      execFileSync(
        process.execPath,
        [path.join(WEB_DIR, 'scripts', 'monitor_accepted_corpus.mjs'), '--limit', '0', '--noReport', '--maxErrorModels', 'abc'],
        { cwd: REPO_ROOT, encoding: 'utf8', stdio: 'pipe' }
      );
    } catch (e) {
      failedInvalidFlag = e.status !== 0;
    }
    assert.ok(failedInvalidFlag, 'CLI must fail fast on non-numeric threshold flag');
  } finally {
    try { fs.chmodSync(roConfigCopy, 0o644); } catch {}
    fs.rmSync(tmpRoDir, { recursive: true, force: true });
  }
}

console.log('TEST_ACCEPTED_CORPUS_CONTEXT2_GOVERNANCE_PASS');
