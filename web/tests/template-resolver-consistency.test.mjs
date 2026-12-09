import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { inspectTemplateSchema, createWorkSession, resolveDefaultTemplate, registerL1ConfigProvider } from '../src/template-editor.js';
import * as userConfigDb from '../src/user-config-db.js';

test('template-editor fails closed when l1ConfigProvider is unregistered', async () => {
  registerL1ConfigProvider(null);
  try {
    assert.throws(() => resolveDefaultTemplate('en'), /L1_CONFIG_PROVIDER_UNREGISTERED/);
    await assert.rejects(() => inspectTemplateSchema('EN_Guanzhi'), /L1_CONFIG_PROVIDER_UNREGISTERED/);
    await assert.rejects(() => createWorkSession('EN_Guanzhi', os.tmpdir()), /L1_CONFIG_PROVIDER_UNREGISTERED/);
  } finally {
    registerL1ConfigProvider(userConfigDb);
  }
});

registerL1ConfigProvider(userConfigDb);

test('inspectTemplateSchema and createWorkSession resolve physical EN template path identically', async () => {
  const enPath = resolveDefaultTemplate('en');
  const schema = await inspectTemplateSchema(enPath);
  const session = await createWorkSession(enPath, os.tmpdir());

  assert.equal(schema.language, 'en');
  assert.equal(session.isEnglish, true);

  const schemaS1Rows = schema.sections[1]?.rows?.length ?? 0;
  const sessionS1Rows = session.engine.records.find((r) => r.sectionNumber === 1)?.rows?.length ?? 0;
  assert.equal(schemaS1Rows, sessionS1Rows, 'Schema and work session Section 1 row counts must match');
  assert.ok(schemaS1Rows > 0);
});

test('inspectTemplateSchema and createWorkSession fail fast on missing template key/path', async () => {
  const missingKey = path.join(os.tmpdir(), `missing_template_${Date.now()}.docx`);
  await assert.rejects(() => inspectTemplateSchema(missingKey), /Template not found/);
  await assert.rejects(() => createWorkSession(missingKey, os.tmpdir()), /Template not found/);
});
