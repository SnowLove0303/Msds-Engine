#!/usr/bin/env node
/**
 * 双向源语种治理、多列 SSOT 拆行、S15 法规指纹守恒与 S9 理化抽取回归测试
 * (web/tests/test_bidirectional_source_governance.mjs)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  detectDocumentSourceLanguage,
  buildReverseTranslationMap,
  resolveReverseChineseTranslation,
  isTranslatableProseForReverseZh,
  splitParallelMultilineCells
} from '../src/source-language-primitives.js';
import { recognizeSourceDocx } from '../src/msds-source-semantic-adapter.js';
import { buildStructuredContext2 } from '../src/context-governor.js';
import {
  isRowSectionRestructuredByAgent,
  materializeRestructuredRowItems,
  refreshValidationAfterRestructure
} from '../src/context2-row-restructure.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WEB_ROOT, '..');

async function run() {
  // 1. Unicode script source-language detection (FP + FN probes)
  assert.equal(
    detectDocumentSourceLanguage({
      sections: {
        1: { title: '1. Identification', rows: [{ cells: [{ text: 'Product name:' }, { text: 'Aqueous Acrylic Secondary Dispersion PA-4300F' }] }] },
        2: { title: '2. Hazards Identification', rows: [{ cells: [{ text: 'Chronic hazard to water environment, Category 1. Warning. May cause an allergic skin reaction.' }] }] }
      }
    }),
    'en',
    'Pure English document must be detected as en'
  );
  assert.equal(
    detectDocumentSourceLanguage({
      sections: {
        1: { title: '1. 化学品及企业标识', rows: [{ cells: [{ text: '产品名称：' }, { text: '水性羟基丙烯酸分散体 PA-4821A' }] }] },
        11: { title: '11. 毒理学资料', rows: [{ cells: [{ text: '急性毒性（经口）：' }, { text: 'LD50 大鼠 > 5000 mg/kg，方法：OECD 429' }] }] }
      }
    }),
    'zh',
    'Chinese document with English technical terms (LD50/OECD) must still be detected as zh'
  );

  // 2. isTranslatableProseForReverseZh FP/FN guards
  assert.equal(isTranslatableProseForReverseZh('PA-4300F'), false, 'Model code must not be flagged untranslated');
  assert.equal(isTranslatableProseForReverseZh('7732-18-5'), false, 'CAS number must not be flagged untranslated');
  assert.equal(isTranslatableProseForReverseZh('EN 374-3'), false, 'Standard code must not be flagged untranslated');
  assert.equal(isTranslatableProseForReverseZh('50-4000 mPa.s'), false, 'Numeric physical unit must not be flagged untranslated');
  assert.equal(isTranslatableProseForReverseZh('＞40'), false, 'Concentration symbol must not be flagged untranslated');
  assert.equal(isTranslatableProseForReverseZh('乳白色液体'), false, 'Chinese text must not be flagged untranslated');
  assert.equal(isTranslatableProseForReverseZh('Milky white liquid'), true, 'English prose must be flagged translatable');
  assert.equal(isTranslatableProseForReverseZh('Acrylic polymer'), true, 'English chemical name must be flagged translatable');
  assert.equal(isTranslatableProseForReverseZh('WARNING'), true, 'Uppercase English prose word must NOT be swallowed as code');
  assert.equal(isTranslatableProseForReverseZh('30 days'), true, 'Numeric phrase with regular noun must NOT be swallowed as unit');
  assert.equal(detectDocumentSourceLanguage({ sections: { 1: { title: '1. Overview', rows: [{ cells: [{ text: 'Bolt' }] }] } } }), 'en', 'Short zero-CJK English document must detect en');
  assert.equal(detectDocumentSourceLanguage({ sections: { 1: { title: '1. 製品情報', rows: [{ cells: [{ text: '製品名：テスト' }] }] } } }), 'ja', 'Japanese kana document must detect ja');

  // 3. splitParallelMultilineCells SSOT + misaligned boundary guard
  const aligned = splitParallelMultilineCells([
    'Acrylic polymer\nWater\nPropylene glycol butyl ether',
    'Trade secret\n7732-18-5\n29387-86-8',
    '＞40\n＞40\n1-5'
  ]);
  assert.equal(aligned.length, 3, 'Aligned 3-line stacked row must expand into 3 atomic rows');
  assert.deepEqual(aligned[1], ['Water', '7732-18-5', '＞40']);

  const misaligned = splitParallelMultilineCells([
    'Line 1\nLine 2\nLine 3',
    'CAS 1\nCAS 2',
    '10%\n20%'
  ]);
  assert.equal(misaligned.length, 1, 'Misaligned multi-line counts (3 vs 2) must NOT be blindly split');

  // 4. Reverse translation lookup priority (runtime > reverse TM)
  const revMap = buildReverseTranslationMap({
    userTmMap: { '乳白色液体': 'Milky white liquid' },
    labelMappings: [{ sourceLabel: '标签要素', aliases: ['Label elements'], targetLabel: '2.2 标签要素', enabled: true }]
  });
  assert.equal(
    resolveReverseChineseTranslation({ sourceText: 'Milky white liquid', reverseMap: revMap }).text,
    '乳白色液体'
  );
  assert.equal(
    resolveReverseChineseTranslation({
      sourceText: 'Milky white liquid',
      reverseMap: revMap,
      runtimeTranslations: { 'Milky white liquid': '乳白色均匀液体' }
    }).text,
    '乳白色均匀液体'
  );

  // 5. MULTI_COL_TABLE restructure round-trip validation
  assert.equal(
    isRowSectionRestructuredByAgent({
      sectionKey: '3',
      existingItems: [{ rowIndex: 1, role: 'MULTI_COL_DATA', cellsCn: ['A', '1', '10%'] }],
      unifiedNodes: [{ rowIndex: 1, roleParamsKey: 'COMPONENT_ROW', cellsCn: ['丙烯酸聚合物', '商业机密', '>40'], cellsEn: ['Acrylic polymer', 'Trade secret', '>40'] }]
    }),
    true,
    'isRowSectionRestructuredByAgent must detect cellsCn/cellsEn restructure'
  );
  const rebuilt = materializeRestructuredRowItems({
    existingItems: [{ rowIndex: 0, role: 'SECTION_HEADER', textCn: '3. 成分', textEn: '3. Composition' }],
    submittedNodes: [
      { roleParamsKey: 'COMPONENT_ROW', cellsCn: ['水', '7732-18-5', '>40'], cellsEn: ['Water', '7732-18-5', '>40'] }
    ]
  });
  assert.equal(rebuilt.length, 2);
  assert.deepEqual(rebuilt[1].cellsCn, ['水', '7732-18-5', '>40']);
  assert.deepEqual(rebuilt[1].cellsEn, ['Water', '7732-18-5', '>40']);

  // 6. Real PA-4300F English source E2E check (if file exists in workspace)
  const pa4300fSrc = path.join(
    REPO_ROOT,
    '算法训练材料/源文件材料/02-3 水性羟基丙烯酸二级分散体 PA/PA-4300F/PA-4300F msds_EN Guanzhi.docx'
  );
  if (fs.existsSync(pa4300fSrc)) {
    const ctx1 = await recognizeSourceDocx(pa4300fSrc);
    assert.ok(ctx1.physicalProperties.length >= 15, `parseSection9 must extract S9 physicalProperties for PA-4300F, got ${ctx1.physicalProperties.length}`);

    // 6a. English-only target mode (--lang en)
    const ctx2EnOnly = buildStructuredContext2(ctx1, {
      targetLang: 'en',
      targetLanguages: ['en']
    });
    assert.equal(ctx2EnOnly.sourceLanguage, 'en');
    assert.equal(ctx2EnOnly.validation.requiresTranslation, false);
    assert.equal(ctx2EnOnly.validation.untranslatedCount, 0, 'EN-only mode must have 0 untranslated items');
    assert.equal(ctx2EnOnly.validation.numericMismatchCount, 0, 'S15 must preserve GB 13690-2009 / GB 20576 with 0 numeric mismatches');
    assert.equal(ctx2EnOnly.validation.factFingerprintOk, true, 'PA-4300F EN-only must pass factFingerprintOk');
    assert.equal(ctx2EnOnly.validation.isValid, true, 'PA-4300F EN-only Context 2 must be valid');

    // Verify S2 EN has zero injected Chinese characters
    const s2Fw = (ctx2EnOnly.sections[2]?.items || []).find((i) => i.role === 'FULL_WIDTH_STRUCTURED');
    assert.ok(s2Fw && s2Fw.lines.length > 0, 'S2 FULL_WIDTH_STRUCTURED must exist');
    for (const ln of s2Fw.lines) {
      assert.equal(/[\u4e00-\u9fff]/.test(ln.textEn || ''), false, `S2 EN line must have zero Chinese residue: ${ln.textEn}`);
    }

    // Verify S3 expanded 5 component rows cleanly
    const s3CompRows = (ctx2EnOnly.sections[3]?.items || []).filter((i) => i.role === 'COMPONENT_ROW');
    assert.equal(s3CompRows.length, 5, `S3 must auto-split 5 stacked components into 5 COMPONENT_ROW items, got ${s3CompRows.length}`);
    assert.equal(s3CompRows[1].cellsEn[0], 'Water');
    assert.equal(s3CompRows[1].cellsEn[1], '7732-18-5');

    // Verify S8 reordered with clean EN labels and CN labels separated
    const s8Items = ctx2EnOnly.sections[8]?.items || [];
    const s81 = s8Items.find((i) => i.seq === '8.1');
    const s82 = s8Items.find((i) => i.seq === '8.2');
    assert.ok(s81 && s81.labelEn.includes('8.1 Exposure controls'), `Expected 8.1 Exposure controls in labelEn, got ${s81?.labelEn}`);
    assert.ok(s82 && s82.labelEn.includes('8.2 Control parameters'), `Expected 8.2 Control parameters in labelEn, got ${s82?.labelEn}`);
    assert.equal(/[\u4e00-\u9fff]/.test(s81.labelEn), false, 'S8 8.1 labelEn must not contain Chinese');

    // Verify S15 preserved exact source numbers
    const s15AllEn = (ctx2EnOnly.sections[15]?.items || []).map((i) => i.textEn || i.valueEn || '').join('\n');
    assert.ok(s15AllEn.includes('GB 13690-2009'), 'S15 must preserve GB 13690-2009');
    assert.ok(s15AllEn.includes('GB 20576'), 'S15 must preserve GB 20576');

    // 6b. Bilingual CN+EN target mode (--lang zh,en)
    const ctx2Bilingual = buildStructuredContext2(ctx1, {
      targetLang: 'en',
      targetLanguages: ['zh', 'en'],
      translations: {
        'Acrylic polymer': '丙烯酸聚合物',
        'Water': '水',
        'Milky white liquid': '乳白色液体'
      }
    });
    assert.equal(ctx2Bilingual.sourceLanguage, 'en');
    assert.equal(ctx2Bilingual.validation.requiresTranslation, true);
    assert.ok(ctx2Bilingual.validation.untranslatedCount > 0, 'Bilingual mode must surface remaining untranslated EN->CN prose items');
    assert.equal(ctx2Bilingual.validation.numericMismatchCount, 0);
    const s3BilingualComps = (ctx2Bilingual.sections[3]?.items || []).filter((i) => i.role === 'COMPONENT_ROW');
    assert.equal(s3BilingualComps[0].cellsCn[0], '丙烯酸聚合物', 'Runtime EN->CN translation must populate S3 cellsCn');
    assert.equal(s3BilingualComps[1].cellsCn[0], '水', 'Runtime EN->CN translation must populate S3 Water -> 水');
    const s9Appearance = (ctx2Bilingual.sections[9]?.items || []).find((i) => /Appearance/i.test(i.labelEn || ''));
    assert.equal(s9Appearance?.valueCn, '乳白色液体', 'Runtime EN->CN translation must populate S9 valueCn');

    // Verify refreshValidationAfterRestructure works for MULTI_COL_TABLE in en-source mode
    refreshValidationAfterRestructure(ctx2Bilingual, ctx1, ['3']);
    assert.equal(ctx2Bilingual.validation.casMismatchCount, 0, 'All CAS numbers must remain conserved after S3 restructure validation');
  }

  console.log('TEST_BIDIRECTIONAL_SOURCE_GOVERNANCE_PASS');
}

run().catch((err) => {
  console.error('TEST_BIDIRECTIONAL_SOURCE_GOVERNANCE_FAIL:', err);
  process.exit(1);
});
