import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_SRC = path.join(__dirname, '../src');
const MANIFEST_PATH = path.join(__dirname, '../public/templates/templates.manifest.json');

async function run() {
  // 1. templates.manifest.json exists and is valid
  assert.ok(fs.existsSync(MANIFEST_PATH), 'templates.manifest.json must exist');
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf8'));
  assert.ok(Array.isArray(manifest.templates) && manifest.templates.length >= 2, 'manifest must declare templates');

  // 2. mcp-server.js has zero hardcoded s <= 16 / s === 11 / criticalKeywords
  const mcpSrc = fs.readFileSync(path.join(WEB_SRC, 'mcp-server.js'), 'utf8');
  assert.equal(/for\s*\(\s*let\s+s\s*=\s*1\s*;\s*s\s*<=\s*16/.test(mcpSrc), false, 'mcp-server.js must not hardcode s <= 16');
  assert.equal(/if\s*\(\s*s\s*===\s*11\s*\)/.test(mcpSrc), false, 'mcp-server.js must not hardcode s === 11');
  assert.equal(/造成皮肤刺激/.test(mcpSrc), false, 'mcp-server.js must not embed Chinese toxicology keywords');

  // 3. msds-api-controller.js reads templates.manifest.json and has no sec.sectionNumber === 3 report branch
  const ctrlSrc = fs.readFileSync(path.join(WEB_SRC, 'msds-api-controller.js'), 'utf8');
  assert.ok(ctrlSrc.includes('templates.manifest.json'), 'msds-api-controller.js must load templates.manifest.json');
  assert.equal(/sec\.sectionNumber\s*===\s*3/.test(ctrlSrc), false, 'msds-api-controller.js must not hardcode sec.sectionNumber === 3');

  // 4. main.js has no PEA-4139 literal and syncs templates via /api/msds/templates
  const mainSrc = fs.readFileSync(path.join(WEB_SRC, 'main.js'), 'utf8');
  assert.equal(/PEA-4139/.test(mainSrc), false, 'main.js must not hardcode PEA-4139');
  assert.ok(mainSrc.includes('/api/msds/templates'), 'main.js must fetch /api/msds/templates');

  // 5. universal-editor-primitives.js has no misleading "16 章节" constant claims
  const primSrc = fs.readFileSync(path.join(WEB_SRC, 'universal-editor-primitives.js'), 'utf8');
  assert.equal(/全局 16 章节值格恒为/.test(primSrc), false, 'universal-editor-primitives.js must not claim 16-section constant');

  console.log('✅ [TEST PASSED] Batch 3 L4 Config & Typography Fallback Verification 100% passed!');
}

run().catch((err) => {
  console.error('❌ [TEST FAILED]', err?.stack || err);
  process.exit(1);
});
