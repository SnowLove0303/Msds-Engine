import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import {
  saveUserTranslationMemory,
  listUserTranslationMemory,
  deleteUserTranslationMemory,
  saveUserFieldMapping,
  listUserFieldMappings,
  deleteUserFieldMapping,
  saveUserGovernancePolicy,
  listUserGovernancePolicies,
  deleteUserGovernancePolicy,
  resolveUserGovernanceContext,
  closeUserConfigDb
} from '../src/user-config-db.js';
import {
  cloneFactImmutable,
  resolveTranslationWithPriority,
  applyUserFieldMappings,
  createPendingGapCollector,
  auditExogenousInjection,
  verifyBilingualSentenceFidelity,
  UNIVERSAL_CONTENT_ROLES,
  getRoleDisplayZh,
  classifyContentRoleUniversal,
  governByContentRole,
  verifyFactFingerprints,
  buildGovernanceActionLedger
} from '../src/context-universal-governor.js';
import { governContext, buildStructuredContext2, serializeContext2ToMarkdown, translateChemicalTerm, loadDomainPack } from '../src/context-governor.js';

async function main() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-ctx2-gov-'));
  const dbPath = path.join(tmpDir, 'user_config_ctx2.db');

  try {
    // 1. L1 SQLite User Governance CRUD & Scope Precedence (global < template < preset)
    const tmGlobal = saveUserTranslationMemory({
      scopeType: 'global',
      targetLang: 'en',
      sourceText: '无色透明液体',
      targetText: 'Colorless transparent liquid (global)'
    }, dbPath);
    const tmPreset = saveUserTranslationMemory({
      scopeType: 'preset',
      scopeId: 'preset_a',
      targetLang: 'en',
      sourceText: '无色透明液体',
      targetText: 'Clear colorless liquid (preset_a)'
    }, dbPath);
    assert.equal(listUserTranslationMemory({ scopeType: 'preset', scopeId: 'preset_a' }, dbPath).length, 1);

    const mapRule = saveUserFieldMapping({
      scopeType: 'preset',
      scopeId: 'preset_a',
      sectionHint: '9',
      slotKey: '密度',
      transformRule: { replaceFrom: '克/立方厘米', replaceTo: 'g/cm³' }
    }, dbPath);
    assert.equal(listUserFieldMappings({ scopeType: 'preset', scopeId: 'preset_a' }, dbPath).length, 1);

    const pol = saveUserGovernancePolicy({
      scopeType: 'preset',
      scopeId: 'preset_a',
      policy: { pruningLabelEn: 'Not available', strictZeroExogenous: true }
    }, dbPath);
    assert.equal(listUserGovernancePolicies({ scopeType: 'preset', scopeId: 'preset_a' }, dbPath).length, 1);

    const resolvedCtx = resolveUserGovernanceContext({ presetId: 'preset_a', targetLang: 'en' }, dbPath);
    assert.equal(resolvedCtx.tmMap['无色透明液体'], 'Clear colorless liquid (preset_a)');
    assert.equal(resolvedCtx.policy.pruningLabelEn, 'Not available');

    // 2. L2 Pure 4-tier priority & pending gap collection
    const gaps = createPendingGapCollector();
    const resRuntime = resolveTranslationWithPriority({
      sourceText: '无色透明液体',
      runtimeTranslations: { '无色透明液体': 'Runtime Override Liquid' },
      userTmMap: resolvedCtx.tmMap,
      domainPackMap: { '无色透明液体': 'Domain Pack Liquid' },
      pendingCollector: gaps
    });
    assert.equal(resRuntime.text, 'Runtime Override Liquid');
    assert.equal(resRuntime.source, 'runtime');

    const resUserDb = resolveTranslationWithPriority({
      sourceText: '无色透明液体',
      userTmMap: resolvedCtx.tmMap,
      domainPackMap: { '无色透明液体': 'Domain Pack Liquid' },
      pendingCollector: gaps
    });
    assert.equal(resUserDb.text, 'Clear colorless liquid (preset_a)');
    assert.equal(resUserDb.source, 'user_db');

    const resMissing = resolveTranslationWithPriority({
      sourceText: '未录入的全新专业短语',
      userTmMap: resolvedCtx.tmMap,
      pendingCollector: gaps
    });
    assert.equal(resMissing.status, 'PENDING_TRANSLATION');
    assert.equal(gaps.list().length, 1);

    const mappedField = applyUserFieldMappings({
      slotKey: '密度',
      sectionHint: '9',
      value: '1.05 克/立方厘米',
      userFieldMappings: resolvedCtx.fieldMappings
    });
    assert.equal(mappedField.value, '1.05 g/cm³');

    // 3. L2 Exogenous & Sentence Fidelity checks
    const exoOk = auditExogenousInjection({ ghs: { isHazardous: false } }, { ghs: { hasPictograms: false } });
    assert.equal(exoOk.ok, true);
    const exoFail = auditExogenousInjection({ ghs: { isHazardous: false } }, { ghs: { hasPictograms: true } });
    assert.equal(exoFail.ok, false);

    const sentFail = verifyBilingualSentenceFidelity('第一句指令。第二句指令。', 'Only one sentence.', 'S5');
    assert.equal(sentFail.pass, false);

    // 4. L2 Pure Governor consuming IoC-injected userGovernance (resolved from L1 customDbPath)
    const sampleCtx1 = cloneFactImmutable({
      modelCode: 'GEN-100',
      productName: '测试样本',
      ghs: { isHazardous: false },
      components: [{ name: '测试组分A', cas: '100-00-1', conc: '50%' }],
      physicalProperties: [{ label: '外观', value: '无色透明液体' }, { label: '密度', value: '1.05 克/立方厘米' }],
      sections: {}
    });
    const governed = governContext(sampleCtx1, { presetId: 'preset_a', targetLang: 'en', userGovernance: resolvedCtx });
    assert.equal(governed.physicalPropertiesEn[0].value, 'Clear colorless liquid (preset_a)');
    assert.equal(governed.userGovernance.presetId, 'preset_a');
    assert.equal(governed.userGovernance.exogenousAudit.ok, true);

    const structured = buildStructuredContext2(sampleCtx1, { presetId: 'preset_a', targetLang: 'en', userGovernance: resolvedCtx });
    assert.equal(structured.userGovernance.presetId, 'preset_a');
    assert.ok(Array.isArray(structured.pendingTranslations));

    // 5. External domain pack loading & custom domain pack override
    const defaultPack = loadDomainPack();
    assert.ok(Object.keys(defaultPack.chemicalDict || {}).length > 50);
    assert.equal(
      translateChemicalTerm('自定义测试原料', { chemicalDict: { '自定义测试原料': 'Custom Test Material' } }),
      'Custom Test Material'
    );

    // 6. Universal Content-Role Policy & Zero-User-Data Cold Start Action Ledger
    const roleKvNeutral = governByContentRole({
      role: UNIVERSAL_CONTENT_ROLES.KV_PAIR,
      label: '嗅觉阀值：',
      value: '—'
    });
    assert.equal(roleKvNeutral.label, '嗅觉阀值');
    assert.equal(roleKvNeutral.isPrunableEmpty, true);

    const roleKv = governByContentRole({
      role: UNIVERSAL_CONTENT_ROLES.KV_PAIR,
      label: '嗅觉阀值：',
      value: '无数据',
      emptyMarkers: ['无数据']
    });
    assert.equal(roleKv.label, '嗅觉阀值');
    assert.equal(roleKv.isPrunableEmpty, true);

    const domainPackForRoleTest = loadDomainPack();
    const roleProse = governByContentRole({
      role: UNIVERSAL_CONTENT_ROLES.PROSE_SENTENCE_BLOCK,
      value: '操作后彻底清洗身体接触部位\n保持在5-35℃储存',
      unitFmtOpts: { channel: 'zh', unitFormattingRules: domainPackForRoleTest.unitFormattingRules },
      prosePeriodClosingByLocale: domainPackForRoleTest.prosePeriodClosingByLocale,
      noTerminalPunctuationPatterns: domainPackForRoleTest.noTerminalPunctuationPatterns,
      languageChannelAliases: domainPackForRoleTest.ooxmlDomainRules?.languageChannelAliases
    });
    assert.ok(roleProse.value.includes('5-35 °C'));
    assert.ok(roleProse.value.includes('操作后彻底清洗身体接触部位。'));

    const fpOk = verifyFactFingerprints('CAS 111-76-2 LD50 > 2000 mg/kg', 'CAS 111-76-2 Dermal LD50 > 2000 mg/kg');
    assert.equal(fpOk.ok, true);
    const fpFail = verifyFactFingerprints('CAS 111-76-2 LD50 > 2000 mg/kg', 'Dermal LD50 > 1500 mg/kg');
    assert.equal(fpFail.ok, false);
    assert.ok(fpFail.missingCas.includes('111-76-2'));
    assert.ok(fpFail.missingNumbers.includes('2000'));

    const coldCtx1 = cloneFactImmutable({
      modelCode: 'COLD-01',
      ghs: { isHazardous: false },
      components: [{ name: '未知新物质X', cas: '111-76-2', conc: '20%' }],
      sections: {
        '3': {
          sectionNumber: 3,
          title: '3. 成分/组成信息',
          rows: [
            { rowIndex: 0, cells: [{ text: '3. 成分/组成信息' }] },
            { rowIndex: 1, cells: [{ text: '未知新物质X' }, { text: '111-76-2' }, { text: '20%' }] }
          ]
        },
        '9': {
          sectionNumber: 9,
          title: '9. 理化特性',
          rows: [
            { rowIndex: 0, cells: [{ text: '9. 理化特性' }] },
            { rowIndex: 1, cells: [{ text: '嗅觉阀值：' }, { text: '—' }] }
          ]
        }
      }
    });
    const coldStructured = buildStructuredContext2(coldCtx1, {
      domainPack: { chemicalDict: {}, standardSectionTitlesEn: {}, standardLabelsEn: {} }
    });
    assert.equal(coldStructured.actionLedger.mode, 'COLD_START');
    assert.ok(coldStructured.actionLedger.summary.decisionsCount >= 1);
    assert.ok(coldStructured.actionLedger.fingerprints.cas.includes('111-76-2'));

    // 7. Structure-driven universal role classification & Chinese Markdown rendering
    assert.equal(
      classifyContentRoleUniversal({ cells: ['9. 物理特性'], colSpan: 2, tableCols: 2, isFirstRow: true }),
      UNIVERSAL_CONTENT_ROLES.SECTION_HEADER
    );
    assert.equal(
      classifyContentRoleUniversal({ cells: ['供应商信息：', ''], tableCols: 2 }),
      UNIVERSAL_CONTENT_ROLES.PARENT_HEADER
    );
    assert.equal(
      classifyContentRoleUniversal({ cells: ['9.17 动力粘度：', '5000'], tableCols: 2 }),
      UNIVERSAL_CONTENT_ROLES.SEQ_LABEL
    );
    assert.equal(
      classifyContentRoleUniversal({ cells: ['物质A', '111-76-2', '20%'], tableCols: 3 }),
      UNIVERSAL_CONTENT_ROLES.MULTI_COL_TABLE_ROW
    );
    assert.equal(
      classifyContentRoleUniversal({
        cells: ['物质A', '111-76-2', '20%'],
        tableCols: 3,
        identifierRoleRules: defaultPack.identifierRoleRules
      }),
      'COMPONENT_ROW'
    );
    assert.equal(getRoleDisplayZh(UNIVERSAL_CONTENT_ROLES.SEQ_LABEL), '序号键值对');
    const mdText = serializeContext2ToMarkdown(coldStructured);
    assert.ok(mdText.includes('章节主标题') || mdText.includes('无序号键值对'));

    // 8. Heterogeneous 3-section Zero-Source-Diff Probe (non-16-section document + custom kPa unit)
    const heteroCtx1 = cloneFactImmutable({
      modelCode: 'HET-3SEC',
      ghs: { isHazardous: false },
      sections: {
        '1': { sectionNumber: 1, title: '1. 产品标识', rows: [{ rowIndex: 0, cells: [{ text: '1. 产品标识' }] }, { rowIndex: 1, cells: [{ text: '压力：' }, { text: '12.5kPa' }] }] },
        '2': { sectionNumber: 2, title: '2. 安全概要', rows: [{ rowIndex: 0, cells: [{ text: '2. 安全概要' }] }, { rowIndex: 1, cells: [{ text: 'GHS危险性类别：无' }] }] },
        '3': { sectionNumber: 3, title: '3. 成分', rows: [{ rowIndex: 0, cells: [{ text: '3. 成分' }] }, { rowIndex: 1, cells: [{ text: '物质Z' }, { text: '50-00-0' }, { text: '10%' }] }] }
      }
    });
    const heteroStructured = buildStructuredContext2(heteroCtx1, {
      domainPack: { chemicalDict: {}, standardSectionTitlesEn: {}, standardLabelsEn: {} }
    });
    assert.equal(Object.keys(heteroStructured.sections).length, 3);
    assert.equal(heteroStructured.validation.coveredSections, 3);
    assert.ok(heteroStructured.actionLedger.fingerprints.cas.includes('50-00-0'));

    // Cleanup
    deleteUserTranslationMemory(tmGlobal.id, dbPath);
    deleteUserTranslationMemory(tmPreset.id, dbPath);
    deleteUserFieldMapping(mapRule.id, dbPath);
    deleteUserGovernancePolicy(pol.id, dbPath);
  } finally {
    closeUserConfigDb(dbPath);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log('✓ test_context2_governance_layer.mjs all assertions passed');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
