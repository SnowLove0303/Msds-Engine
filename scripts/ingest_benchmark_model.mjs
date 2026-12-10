#!/usr/bin/env node
/**
 * L4 通用交付物与标杆模型入库 CLI (scripts/ingest_benchmark_model.mjs)
 *
 * 将用户审定达标 / 已验收的 MSDS 交付物（DOCX）参数化入库至 web/data/msds_repo.db：
 *   1. batches（批次记录）
 *   2. msds_records（逐变体记录，含 SHA-256、16 节结构事实摘要与物理路径）
 *   3. benchmark_category_specs（单模型模式按类别编码沉淀类别基准，不替换 user_config.db 底模）
 *   4. 可选 --cacheDocs：同步写入 web/data/docs/<id>.docx 以支撑容器与 API 预览
 *
 * 严禁修改 user_config.db 中的 user_templates。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { recognizeSourceDocx } from '../web/src/msds-source-semantic-adapter.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith('--')) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        args[key] = true;
      } else {
        args[key] = next;
        i++;
      }
    }
  }
  return args;
}

function sha256File(filePath) {
  const h = crypto.createHash('sha256');
  h.update(fs.readFileSync(filePath));
  return h.digest('hex');
}

function inferVariantMeta(fileName) {
  const lower = String(fileName || '').toLowerCase();
  const language = /(?:^|[\s_(-])en(?:[\s_.)-]|$)|guanzhi|guocai/.test(lower) ? 'EN' : 'CN';
  let entity = 'DEFAULT';
  if (/国彩|guocai/i.test(fileName)) entity = language === 'EN' ? 'Guocai' : '国彩';
  else if (/冠志|guanzhi/i.test(fileName)) entity = language === 'EN' ? 'Guanzhi' : '冠志';
  const entityCode = /国彩|guocai/i.test(fileName) ? 'GUOCAI' : (/冠志|guanzhi/i.test(fileName) ? 'GUANZHI' : 'DEFAULT');
  return {
    language,
    entity,
    templateVariant: `${language}_${entityCode}`
  };
}

function buildSectionSummary(facts) {
  const sections = facts?.sections || {};
  const keys = Object.keys(sections).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  const rowCounts = {};
  for (const k of keys) {
    rowCounts[k] = Array.isArray(sections[k]?.rows) ? sections[k].rows.length : 0;
  }
  return {
    sectionCount: keys.length,
    sectionsCovered: keys,
    rowCounts,
    isHazardous: Boolean(facts?.ghs?.isHazardous),
    componentCount: Array.isArray(facts?.components) ? facts.components.length : 0,
    physicalPropertyCount: Array.isArray(facts?.physicalProperties) ? facts.physicalProperties.length : 0
  };
}

function cacheDocxCopy(docsDir, recordId, absPath) {
  if (!fs.existsSync(docsDir)) fs.mkdirSync(docsDir, { recursive: true });
  const dstPath = path.join(docsDir, `${recordId}.docx`);
  fs.copyFileSync(absPath, dstPath);
  return dstPath;
}

function backfillMissingDocxCaches(db, docsDir) {
  const rows = db.prepare('SELECT id, docx_path FROM msds_records').all();
  let backfilled = 0;
  for (const row of rows) {
    if (!row?.id || !row?.docx_path) continue;
    const dstPath = path.join(docsDir, `${row.id}.docx`);
    if (fs.existsSync(dstPath)) continue;
    const absSrc = path.isAbsolute(row.docx_path) ? row.docx_path : path.resolve(REPO_ROOT, row.docx_path);
    if (fs.existsSync(absSrc)) {
      cacheDocxCopy(docsDir, row.id, absSrc);
      backfilled++;
    }
  }
  return backfilled;
}

async function ingestSingleDocxRecord({
  db,
  insertStmt,
  batchId,
  model,
  absPath,
  variantOverride = null,
  idPrefix = 'BENCH',
  status = 'BENCHMARK_APPROVED',
  categoryCode = '',
  categoryName = '',
  sourceDocPath = '',
  latestMtimeIso = '',
  notionUrl = '',
  now,
  docsDir = null
}) {
  const fileName = path.basename(absPath);
  const relPath = path.relative(REPO_ROOT, absPath).replace(/\\/g, '/');
  const sha256 = sha256File(absPath);
  const variant = inferVariantMeta(fileName);
  if (variantOverride) {
    const parts = String(variantOverride).split('_');
    variant.templateVariant = variantOverride;
    variant.language = parts[0] || variant.language;
    variant.entity = variant.templateVariant === 'EN_GUOCAI'
      ? 'Guocai'
      : variant.templateVariant === 'EN_GUANZHI'
        ? 'Guanzhi'
        : variant.templateVariant === 'CN_GUOCAI'
          ? '国彩'
          : variant.templateVariant === 'CN_GUANZHI'
            ? '冠志'
            : variant.entity;
  }
  const facts = await recognizeSourceDocx(absPath);
  const summary = buildSectionSummary(facts);
  const safeModelId = model.replace(/[^A-Za-z0-9._-]+/g, '_');
  const recordId = `${idPrefix}-${safeModelId}-${variant.templateVariant}`;

  const rawFactsPayload = {
    modelCode: model,
    sha256,
    sourcePath: relPath,
    originalSourcePath: sourceDocPath || null,
    latestMtimeIso: latestMtimeIso || null,
    summary,
    ingestedAt: new Date(now).toISOString()
  };
  const matchResultPayload = {
    benchmarkApproved: status === 'BENCHMARK_APPROVED',
    userAccepted: status === 'USER_ACCEPTED',
    historicalTopologyWaived: status === 'USER_ACCEPTED',
    categoryCode: categoryCode || null,
    categoryName: categoryName || null,
    notionUrl: notionUrl || null,
    sectionCount: summary.sectionCount,
    rowCounts: summary.rowCounts
  };

  insertStmt.run(
    recordId,
    batchId,
    fileName,
    model,
    variant.language,
    variant.entity,
    variant.templateVariant,
    status,
    summary.sectionCount,
    0,
    0,
    0,
    0,
    '5.0.0',
    JSON.stringify(rawFactsPayload),
    JSON.stringify(matchResultPayload),
    '[]',
    relPath,
    now
  );

  if (docsDir) {
    cacheDocxCopy(docsDir, recordId, absPath);
  }

  return {
    id: recordId,
    model,
    fileName,
    variant: variant.templateVariant,
    sections: summary.sectionCount,
    sha256: sha256.slice(0, 16)
  };
}

async function runManifestIngest(args, db, docsDir) {
  const manifestPath = path.resolve(String(args.manifest));
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`[INGEST_MANIFEST_MISSING] Manifest not found: ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const entries = Array.isArray(manifest.models) ? manifest.models : [];
  const status = String(args.status || 'USER_ACCEPTED').trim();
  const idPrefix = String(args.idPrefix || (status === 'BENCHMARK_APPROVED' ? 'BENCH' : 'ACCEPTED')).trim();
  const batchId = String(args.batchId || 'notion-accepted-2026-12-10').trim();
  const batchName = String(args.batchName || `Notion Accepted Deliverables (${entries.length} models)`).trim();
  const skipModels = new Set(
    String(args.skipExistingModels || '')
      .split(',')
      .map((s) => s.trim().toUpperCase())
      .filter(Boolean)
  );
  const now = Date.now();
  db.prepare(`
    INSERT INTO batches (batch_id, batch_name, total_count, created_at, created_by)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(batch_id) DO UPDATE SET
      batch_name = excluded.batch_name,
      created_at = excluded.created_at,
      created_by = excluded.created_by
  `).run(batchId, batchName, 0, now, 'accepted-manifest-ingest-cli');

  const insertStmt = db.prepare(`
    INSERT OR REPLACE INTO msds_records (
      id, batch_id, file_name, model, language, entity, template_variant,
      status, matched_fields, pruned_fields, conflict_fields, unmatched_fields,
      annotations_count, engine_version, raw_facts_json, match_result_json,
      annotations_json, docx_path, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let totalInserted = 0;
  let skippedModels = 0;
  const ingestedSummary = [];
  for (const item of entries) {
    const model = String(item?.model || '').trim();
    if (!model) continue;
    if (skipModels.has(model.toUpperCase())) {
      skippedModels++;
      continue;
    }
    const existingProtected = db.prepare("SELECT COUNT(*) as cnt FROM msds_records WHERE UPPER(model) = ? AND status = 'BENCHMARK_APPROVED'").get(model.toUpperCase());
    if (status !== 'BENCHMARK_APPROVED' && Number(existingProtected?.cnt || 0) > 0) {
      skippedModels++;
      continue;
    }
    const variants = item?.files || {};
    for (const [vKey, relFile] of Object.entries(variants)) {
      if (!relFile) continue;
      const absPath = path.resolve(REPO_ROOT, relFile);
      if (!fs.existsSync(absPath)) {
        throw new Error(`[INGEST_FILE_MISSING] ${model} (${vKey}): ${absPath}`);
      }
      const res = await ingestSingleDocxRecord({
        db,
        insertStmt,
        batchId,
        model,
        absPath,
        variantOverride: vKey,
        idPrefix,
        status,
        categoryCode: item.categoryCode || '',
        categoryName: item.categoryName || '',
        sourceDocPath: item.sourcePath || '',
        latestMtimeIso: item.latestMtimeIso || '',
        notionUrl: item.notionUrl || '',
        now,
        docsDir
      });
      totalInserted++;
      ingestedSummary.push({ id: res.id, variant: res.variant, sections: res.sections });
    }
  }

  db.prepare(`
    UPDATE batches SET total_count = ?, created_at = ?, created_by = ?
    WHERE batch_id = ?
  `).run(totalInserted, now, 'accepted-manifest-ingest-cli', batchId);

  const backfilled = docsDir ? backfillMissingDocxCaches(db, docsDir) : 0;
  console.log(JSON.stringify({
    ok: true,
    mode: 'manifest',
    batchId,
    status,
    modelsInManifest: entries.length,
    skippedModels,
    ingestedCount: totalInserted,
    backfilledExistingCaches: backfilled,
    sampleIds: ingestedSummary.slice(0, 8)
  }, null, 2));
}

async function main() {
  const args = parseArgs(process.argv);
  const dbPath = args.db ? path.resolve(String(args.db)) : path.resolve(REPO_ROOT, 'web/data/msds_repo.db');
  const docsDir = args.cacheDocs ? path.resolve(path.dirname(dbPath), 'docs') : null;

  if (args.manifest) {
    const db = new DatabaseSync(dbPath);
    try {
      db.exec('PRAGMA busy_timeout = 5000;');
      db.exec('PRAGMA journal_mode = DELETE;');
      await runManifestIngest(args, db, docsDir);
    } finally {
      db.close();
    }
    return;
  }

  const model = String(args.model || '').trim();
  const dir = args.dir ? path.resolve(String(args.dir)) : '';
  const categoryCode = String(args.categoryCode || '').trim();
  const categoryName = String(args.categoryName || '').trim();
  const status = String(args.status || 'BENCHMARK_APPROVED').trim();
  const idPrefix = String(args.idPrefix || (status === 'BENCHMARK_APPROVED' ? 'BENCH' : 'ACCEPTED')).trim();
  const batchId = String(args.batchId || `benchmark-${model.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`).trim();

  if (!model || !dir || !fs.existsSync(dir)) {
    console.error('Usage: node scripts/ingest_benchmark_model.mjs --model <MODEL> --dir <DOCX_DIR> [--status ...] [--cacheDocs] OR --manifest <MANIFEST_JSON> [--cacheDocs]');
    process.exit(1);
  }

  const docxFiles = fs.readdirSync(dir)
    .filter((f) => {
      if (!f.toLowerCase().endsWith('.docx')) return false;
      if (f.startsWith('~$') || f.startsWith('[')) return false;
      return f.toLowerCase().includes(model.toLowerCase()) && /msds/i.test(f);
    })
    .sort();

  if (docxFiles.length === 0) {
    console.error(`[INGEST_BENCHMARK_ERROR] No MSDS .docx files matching model "${model}" found in ${dir}`);
    process.exit(1);
  }

  const forceOverwriteBenchmark = Boolean(args.forceOverwriteBenchmark);
  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec('PRAGMA journal_mode = DELETE;');

    const existingProtected = db.prepare("SELECT COUNT(*) as cnt FROM msds_records WHERE UPPER(model) = ? AND status = 'BENCHMARK_APPROVED'").get(model.toUpperCase());
    if (status !== 'BENCHMARK_APPROVED' && !forceOverwriteBenchmark && Number(existingProtected?.cnt || 0) > 0) {
      console.log(JSON.stringify({ ok: true, skippedModel: model, reason: 'BENCHMARK_APPROVED_PROTECTED' }, null, 2));
      return;
    }

    const now = Date.now();
    db.prepare(`
      INSERT OR REPLACE INTO batches (batch_id, batch_name, total_count, created_at, created_by)
      VALUES (?, ?, ?, ?, ?)
    `).run(batchId, `Golden Benchmark - ${model}`, docxFiles.length, now, 'benchmark-ingest-cli');

    const insertStmt = db.prepare(`
      INSERT OR REPLACE INTO msds_records (
        id, batch_id, file_name, model, language, entity, template_variant,
        status, matched_fields, pruned_fields, conflict_fields, unmatched_fields,
        annotations_count, engine_version, raw_facts_json, match_result_json,
        annotations_json, docx_path, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const ingested = [];
    for (const fileName of docxFiles) {
      const absPath = path.join(dir, fileName);
      ingested.push(await ingestSingleDocxRecord({
        db,
        insertStmt,
        batchId,
        model,
        absPath,
        idPrefix,
        status,
        categoryCode,
        categoryName,
        now,
        docsDir
      }));
    }

    let categoryUpserted = null;
    if (categoryCode && categoryName) {
      const defaultSpec = db.prepare("SELECT * FROM benchmark_category_specs WHERE category_code = 'default'").get();
      let patterns = [categoryCode, model, categoryName];
      if (args.patterns) {
        const rawPat = String(args.patterns).trim();
        if (rawPat.startsWith('[')) {
          patterns = JSON.parse(rawPat);
        } else {
          patterns = rawPat.split(',').map((s) => s.trim()).filter(Boolean);
        }
      }
      const ppeJson = defaultSpec?.ppe_hand_specs_json || '{}';
      const wasteJson = defaultSpec?.waste_disposal_specs_json || '{}';
      const regJson = defaultSpec?.regulatory_specs_json || '{}';

      db.prepare(`
        INSERT OR REPLACE INTO benchmark_category_specs (
          category_code, category_name, applicable_patterns,
          ppe_hand_specs_json, waste_disposal_specs_json, regulatory_specs_json, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run(
        categoryCode,
        categoryName,
        JSON.stringify(patterns),
        ppeJson,
        wasteJson,
        regJson,
        now
      );
      categoryUpserted = { categoryCode, categoryName, patterns };
    }

    console.log(JSON.stringify({
      ok: true,
      dbPath,
      batchId,
      model,
      ingestedCount: ingested.length,
      ingested,
      categoryUpserted
    }, null, 2));
  } finally {
    db.close();
  }
}

main().catch((err) => {
  console.error('[INGEST_BENCHMARK_FATAL]', err?.stack || err?.message || err);
  process.exit(1);
});
