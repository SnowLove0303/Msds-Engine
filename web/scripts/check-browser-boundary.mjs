import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const SRC_DIR = path.resolve(__dirname, '../src');

const FORBIDDEN_MODULES = new Set([
  'msds-db.js',
  'pdf-converter.js',
  'pipeline-engine.js',
  'production-orchestrator.js',
  'staged-mechanical-audit.js',
  'context-governor.js',
  'editor-writer.js',
  'mcp-server.js',
  'msds-api-controller.js',
  'api-server.mjs',
]);

const visited = new Set();
const queue = ['main.js'];
const violations = [];

while (queue.length > 0) {
  const relFile = queue.shift();
  if (visited.has(relFile)) continue;
  visited.add(relFile);

  const absFile = path.join(SRC_DIR, relFile);
  if (!fs.existsSync(absFile)) {
    violations.push(`${relFile}: missing imported local module`);
    continue;
  }

  const content = fs.readFileSync(absFile, 'utf8');
  const importMatches = [...content.matchAll(/(?:import|export)\s+(?:[^'"]*?\s+from\s+)?['"]([^'"]+)['"]/g)];
  for (const m of importMatches) {
    const spec = m[1];
    const lineNum = content.slice(0, m.index).split(/\r?\n/).length;
    if (spec.startsWith('node:')) {
      violations.push(`${relFile}:${lineNum}: forbidden Node built-in import "${spec}"`);
      continue;
    }
    if (spec.startsWith('./') || spec.startsWith('../')) {
      const targetRel = path.normalize(path.join(path.dirname(relFile), spec)).replace(/\\/g, '/');
      if (FORBIDDEN_MODULES.has(targetRel)) {
        violations.push(`${relFile}:${lineNum}: forbidden server-only module import "${targetRel}"`);
      } else {
        queue.push(targetRel);
      }
    }
  }
}

if (violations.length > 0) {
  console.error('[Browser Boundary Guard] FAILED:');
  for (const v of violations) console.error(`  - ${v}`);
  process.exit(1);
}

console.log(`[Browser Boundary Guard] PASS (${visited.size} browser-reachable modules verified clean)`);
