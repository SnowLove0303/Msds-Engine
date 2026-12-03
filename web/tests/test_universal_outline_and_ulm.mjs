import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  saveUserLabelMapping,
  listUserLabelMappings,
  deleteUserLabelMapping,
  saveUserGovernancePolicy,
  resolveUserGovernanceContext,
  saveTempTopologyCache,
  getValidTempTopologyCache,
  promoteTempTopologyToUserTemplate,
  getUserTemplateById,
  closeUserConfigDb
} from '../src/user-config-db.js';
import {
  normalizeOutlineLines,
  classifyOutlineHierarchy,
  applyLabelMappingsAndParentRestore
} from '../src/context-universal-governor.js';

const tmpDb = path.join(os.tmpdir(), `test_ulm_${Date.now()}.db`);
try {
  const saved = saveUserLabelMapping({
    scopeType: 'global',
    sectionHint: '2',
    sourceLabel: '眼睛、皮肤接触',
    aliases: ['眼睛皮肤接触'],
    targetLabel: '眼睛、皮肤接触：',
    parentGroup: '事故响应：',
    targetRole: 'SUB_LABEL'
  }, tmpDb);
  assert.ok(saved.id);
  const rows = listUserLabelMappings({ sectionHint: '2' }, tmpDb);
  assert.equal(rows.length, 1);

  const policy = saveUserGovernancePolicy({
    id: 'test_pol',
    policy: {
      outlineAlignment: { unwrapMultiLineValues: true, colWidthDxa: 9579, indentStepChars: 1 },
      punctuationPolicy: { normalizeColon: 'zh' }
    },
    isDefault: true
  }, tmpDb);
  assert.equal(policy.policy.outlineAlignment.indentStepChars, 1);

  const ctx = resolveUserGovernanceContext({}, tmpDb);
  assert.ok(ctx.labelMappings.some((m) => m.id === saved.id));

  // Test normalizeOutlineLines with auto-unwrapping and parent restoration
  const rawLines = [
    '2.4 防范说明',
    '事故响应：',
    '吸入：一旦吸入，如有不适，就医。',
    '眼睛皮肤接触：使用肥皂、清水等清洗即可。',
    '如有不适感，就医。'
  ];
  const mapped = applyLabelMappingsAndParentRestore(rawLines, ctx.labelMappings, '2');
  assert.ok(mapped.some(l => l.startsWith('眼睛、皮肤接触：')));

  const norm = normalizeOutlineLines(mapped, {
    unwrapMultiLineValues: true,
    colWidthDxa: 9579,
    fontSize: 24,
    punctuationPolicy: ctx.policy.punctuationPolicy
  });
  const normLines = Array.isArray(norm) ? norm : (norm.lines || []);
  const cls = classifyOutlineHierarchy(normLines, { baseIndentDxa: 420, indentStepDxa: 240 });
  const clsItems = Array.isArray(cls) ? cls : (cls.items || []);
  const eyeItem = clsItems.find(i => (i.text || '').startsWith('眼睛、皮肤接触：'));
  assert.ok(eyeItem, 'Expected unwrapped eye contact item');
  assert.ok(eyeItem.text.includes('使用肥皂、清水等清洗即可。'), 'Expected continuation line unwrapped');
  assert.equal(eyeItem.hierarchyLevel, 2); // 420 + 2*240 = 900

  assert.equal(deleteUserLabelMapping(saved.id, tmpDb).deleted, true);

  // Test dual-state temp topology cache (sha256 + schemaVersion guard) & promotion to user_templates
  const fakeSha = 'abc123sha256';
  saveTempTopologyCache({
    templateSha256: fakeSha,
    schemaVersion: '2.1.0',
    templateName: 'temp-tpl',
    topology: { schemaVersion: '2.1.0', sectionsCount: 3, sections: [] }
  }, tmpDb);
  assert.ok(getValidTempTopologyCache({ templateSha256: fakeSha, schemaVersion: '2.1.0' }, tmpDb));
  assert.equal(getValidTempTopologyCache({ templateSha256: 'other_sha', schemaVersion: '2.1.0' }, tmpDb), null);
  assert.equal(getValidTempTopologyCache({ templateSha256: fakeSha, schemaVersion: '2.0.0' }, tmpDb), null);
  const promoted = promoteTempTopologyToUserTemplate({
    templateSha256: fakeSha,
    schemaVersion: '2.1.0',
    id: 'utpl_promoted_test',
    name: 'Promoted Test Template',
    fileName: 'promoted.docx'
  }, tmpDb);
  assert.equal(promoted.id, 'utpl_promoted_test');
  assert.equal(getUserTemplateById('utpl_promoted_test', {}, tmpDb).topology.schemaVersion, '2.1.0');

  console.log('ALL UNIVERSAL OUTLINE & ULM TESTS PASSED');
} finally {
  closeUserConfigDb(tmpDb);
  fs.rmSync(tmpDb, { force: true });
}
