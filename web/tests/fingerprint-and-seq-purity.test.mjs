import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { extractNumericAndCasFingerprints, verifyFactFingerprints } from '../src/context-universal-governor.js';

test('extractNumericAndCasFingerprints ignores metadata/hashes and does not treat hyphenated dates/IDs as negative numbers', () => {
  const ctx2 = {
    translationsDigest: '00000000000000000000',
    geometryProfile: { standardTableWidthDxa: 9781 },
    sections: {
      1: {
        items: [
          { role: 'KV_PAIR', labelCn: '电话：', valueCn: '86-20-82567990' },
          { role: 'KV_PAIR', labelCn: '修订日期：', valueCn: '2025-12-25' },
          { role: 'KV_PAIR', labelCn: '温度：', valueCn: '-20℃' }
        ]
      }
    }
  };
  const fp = extractNumericAndCasFingerprints(ctx2);
  assert.ok(fp.numbers.includes('-20'), 'Standalone negative temperature -20 should be preserved');
  assert.ok(!fp.numbers.includes('-12'), 'Date segment -12 must not be parsed as negative');
  assert.ok(!fp.numbers.includes('-25'), 'Date segment -25 must not be parsed as negative');
  assert.ok(!fp.numbers.includes('9781'), 'Metadata tableWidthDxa must not pollute content fingerprints');
  assert.ok(!fp.numbers.includes('00000000000000000000'), 'Zero-padded hash must not pollute content fingerprints');

  const check = verifyFactFingerprints(ctx2, 'Tel: 86-20-82567990\nDate: 2025-12-25\nTemp: -20°C');
  assert.equal(check.ok, true);
});

test('translation-memory.json unnumbered keys do not hardcode section sequence prefixes in English values', () => {
  const tmPath = new URL('../src/translation-memory.json', import.meta.url);
  const tm = JSON.parse(fs.readFileSync(tmPath, 'utf8'));
  const bad = Object.entries(tm).filter(([k, v]) => !/^\d+\.\d+/.test(k) && typeof v === 'string' && /^\d+\.\d+\s+/.test(v));
  assert.equal(bad.length, 0, `Found hardcoded seq prefixes: ${bad.map(([k, v]) => `${k}=>${v}`).join(', ')}`);
});
