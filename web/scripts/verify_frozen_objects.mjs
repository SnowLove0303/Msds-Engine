import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '../..');
const MANIFEST_PATH = path.join(PROJECT_ROOT, 'FROZEN_PROGRAM_OBJECTS.json');

export const PROTECTED_OBJECT_REGISTRY = [
  // 1. 核心引擎与协议层 (web/src/) — 27 项
  { category: 'core_engine', path: 'web/src/annotation-engine.js' },
  { category: 'core_engine', path: 'web/src/api-server.mjs' },
  { category: 'core_engine', path: 'web/src/audit-planner.js' },
  { category: 'core_engine', path: 'web/src/audit/legal-invariants-oracle.json' },
  { category: 'core_engine', path: 'web/src/bilingual-mapping-set.js' },
  { category: 'core_engine', path: 'web/src/cas-validator.js' },
  { category: 'core_engine', path: 'web/src/context-governor.js' },
  { category: 'core_engine', path: 'web/src/docx-engine.js' },
  { category: 'core_engine', path: 'web/src/editor-writer.js' },
  { category: 'core_engine', path: 'web/src/error-governance.js' },
  { category: 'core_engine', path: 'web/src/mcp-server.js' },
  { category: 'core_engine', path: 'web/src/msds-api-controller.js' },
  { category: 'core_engine', path: 'web/src/msds-db.js' },
  { category: 'core_engine', path: 'web/src/msds-handoff.js' },
  { category: 'core_engine', path: 'web/src/optimization-corpus-db.js' },
  { category: 'core_engine', path: 'web/src/pdf-converter.js' },
  { category: 'core_engine', path: 'web/src/pipeline-engine.js' },
  { category: 'core_engine', path: 'web/src/production-orchestrator.js' },
  { category: 'core_engine', path: 'web/src/recognition-engine.js' },
  { category: 'core_engine', path: 'web/src/sentence-translator.js' },
  { category: 'core_engine', path: 'web/src/smart-matching.js' },
  { category: 'core_engine', path: 'web/src/staged-mechanical-audit.js' },
  { category: 'core_engine', path: 'web/src/template-editor.js' },
  { category: 'core_engine', path: 'web/src/template-topology-recognizer.js' },
  { category: 'core_engine', path: 'web/src/topology-matcher.js' },
  { category: 'core_engine', path: 'web/src/translation-map.json' },
  { category: 'core_engine', path: 'web/src/translation-memory.json' },
  { category: 'core_engine', path: 'web/src/universal-editor-primitives.js' },

  // 2. 标准七流程与交接入口层 (Test_Kit) — 4 项
  { category: 'standard_workflow', path: '体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs' },
  { category: 'standard_workflow', path: '体系交接文档/MSDS_Studio_Agent_Test_Kit/run_three_task_audit_prep.mjs' },
  { category: 'standard_workflow', path: '体系交接文档/MSDS_Studio_Agent_Test_Kit/presets/company_presets.json' },
  { category: 'standard_workflow', path: '体系交接文档/MSDS_Studio_Agent_Test_Kit/skill/SKILL.md' },

  // 3. 机械审计、Lint 门禁与语料回归脚本层 (web/scripts/) — 10 项
  { category: 'audit_lint_corpus', path: 'web/scripts/lint_code_invariants.mjs' },
  { category: 'audit_lint_corpus', path: 'web/scripts/check-browser-boundary.mjs' },
  { category: 'audit_lint_corpus', path: 'web/scripts/lint_source_grounding.mjs' },
  { category: 'audit_lint_corpus', path: 'web/scripts/lint_audit_false_positives.mjs' },
  { category: 'audit_lint_corpus', path: 'web/scripts/run_master_msds_audit.mjs' },
  { category: 'audit_lint_corpus', path: 'web/scripts/audit_bipolar_bilayer.mjs' },
  { category: 'audit_lint_corpus', path: 'web/scripts/audit_16_sections_bilingual_fidelity.mjs' },
  { category: 'audit_lint_corpus', path: 'web/scripts/capture_optimization_specimen.mjs' },
  { category: 'audit_lint_corpus', path: 'web/scripts/run_corpus_regression.mjs' },
  { category: 'audit_lint_corpus', path: 'web/scripts/query_optimization_corpus.mjs' },
  { category: 'audit_lint_corpus', path: 'web/scripts/query_error_logs.mjs' },

  // 4. 锁定官方母版层 (templates/) — 4 项
  { category: 'locked_templates', path: 'web/public/templates/正式模板_MSDS_CN_冠志(1).docx' },
  { category: 'locked_templates', path: 'web/public/templates/正式模板_MSDS_EN_冠志(1).docx' },
  { category: 'locked_templates', path: '体系交接文档/MSDS_Studio_Agent_Test_Kit/templates/正式模板_MSDS_CN_冠志(1).docx' },
  { category: 'locked_templates', path: '体系交接文档/MSDS_Studio_Agent_Test_Kit/templates/正式模板_MSDS_EN_冠志(1).docx' }
];

function computeSha256(absPath) {
  const buf = fs.readFileSync(absPath);
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  return { sha256: hash, sizeBytes: buf.length };
}

function generateManifest() {
  const missing = [];
  const entries = [];
  for (const item of PROTECTED_OBJECT_REGISTRY) {
    const absPath = path.join(PROJECT_ROOT, item.path);
    if (!fs.existsSync(absPath)) {
      missing.push(item.path);
      continue;
    }
    const { sha256, sizeBytes } = computeSha256(absPath);
    entries.push({
      path: item.path,
      category: item.category,
      sha256,
      sizeBytes
    });
  }
  if (missing.length > 0) {
    console.error(`[FREEZE-MANIFEST-ERROR] Missing protected objects:\n  - ${missing.join('\n  - ')}`);
    process.exit(1);
  }
  const manifest = {
    version: '1.0.0',
    frozenAt: new Date().toISOString(),
    policy: 'PRODUCTION_FREEZE_LOCKDOWN: 禁止为了完成单次产出任务改动任何受保护程序对象；遇到无法解决的问题必须立即停机并向用户提交《生产阻塞详细故障报告》。',
    totalObjects: entries.length,
    objects: entries
  };
  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2) + '\n', 'utf-8');
  console.log(`[FREEZE-MANIFEST-UPDATED] Locked ${entries.length} protected program objects -> ${MANIFEST_PATH}`);
  process.exit(0);
}

function verifyManifest() {
  if (!fs.existsSync(MANIFEST_PATH)) {
    console.error(`[FREEZE-VERIFY-FAIL] Manifest not found: ${MANIFEST_PATH}`);
    process.exit(1);
  }
  const manifest = JSON.parse(fs.readFileSync(MANIFEST_PATH, 'utf-8'));
  const manifestMap = new Map((manifest.objects || []).map((o) => [o.path, o]));
  const violations = [];

  for (const item of PROTECTED_OBJECT_REGISTRY) {
    if (!manifestMap.has(item.path)) {
      violations.push({ path: item.path, reason: 'MISSING_FROM_MANIFEST' });
    }
  }

  for (const entry of manifest.objects || []) {
    const absPath = path.join(PROJECT_ROOT, entry.path);
    if (!fs.existsSync(absPath)) {
      violations.push({ path: entry.path, reason: 'FILE_MISSING' });
      continue;
    }
    const { sha256 } = computeSha256(absPath);
    if (sha256 !== entry.sha256) {
      violations.push({
        path: entry.path,
        reason: 'SHA256_MISMATCH_UNAUTHORIZED_MODIFICATION',
        expected: entry.sha256,
        actual: sha256
      });
    }
  }

  console.log('========================================================================');
  console.log('  MSDS-Engine 生产全封闭冻结清单校验 (Freeze Lockdown Integrity Check)');
  console.log('========================================================================');
  if (violations.length > 0) {
    console.error(`\n[FREEZE-VERIFY-FAIL] 检测到 ${violations.length} 项受保护程序对象异常或未经授权的修改！`);
    for (const v of violations) {
      console.error(`  - ${v.path} [${v.reason}]`);
      if (v.expected) {
        console.error(`      expected: ${v.expected}`);
        console.error(`      actual:   ${v.actual}`);
      }
    }
    console.error('\n阻断原因：生产期间严禁修改受保护底层对象。如确需修改，请先向用户汇报并获得明确授权后，再运行 --update-manifest --authorized-by-user。');
    process.exit(1);
  }

  console.log(`\n✅ [FREEZE-VERIFY-PASS] 全部 ${manifest.objects.length} 项受保护程序对象 SHA-256 完整一致，零越权篡改。`);
  process.exit(0);
}

const args = new Set(process.argv.slice(2));
if (args.has('--update-manifest')) {
  if (!args.has('--authorized-by-user')) {
    console.error('[FREEZE-DENIED] --update-manifest requires explicit --authorized-by-user flag after user approval.');
    process.exit(1);
  }
  generateManifest();
} else {
  verifyManifest();
}
