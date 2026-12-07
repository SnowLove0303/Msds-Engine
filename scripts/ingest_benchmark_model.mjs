#!/usr/bin/env node
/**
 * L4 通用标杆模型入库 CLI (scripts/ingest_benchmark_model.mjs)
 *
 * 将用户审定达标的 MSDS 交付物（DOCX）参数化入库至 web/data/msds_repo.db：
 *   1. batches（标杆批次记录）
 *   2. msds_records（逐变体标杆记录，含 SHA-256、16 节结构事实摘要与物理路径）
 *   3. benchmark_category_specs（按类别编码沉淀类别基准，不替换 user_config.db 底模）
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
  const language = /(?:^|[\s_-])en(?:[\s_.-]|$)/.test(lower) ? 'EN' : 'CN';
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

async function main() {
  const args = parseArgs(process.argv);
  const model = String(args.model || '').trim();
  const dir = args.dir ? path.resolve(String(args.dir)) : '';
  const categoryCode = String(args.categoryCode || '').trim();
  const categoryName = String(args.categoryName || '').trim();
  const dbPath = args.db ? path.resolve(String(args.db)) : path.resolve(REPO_ROOT, 'web/data/msds_repo.db');
  const batchId = String(args.batchId || `benchmark-${model.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`).trim();

  if (!model || !dir || !fs.existsSync(dir)) {
    console.error('Usage: node scripts/ingest_benchmark_model.mjs --model <MODEL> --dir <DOCX_DIR> [--categoryCode <CODE>] [--categoryName <NAME>] [--patterns <JSON>] [--db <DB_PATH>]');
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

  const db = new DatabaseSync(dbPath);
  try {
    db.exec('PRAGMA busy_timeout = 5000;');
    db.exec('PRAGMA journal_mode = DELETE;');

    const now = Date.now();
    db.prepare(`
      INSERT OR REPLACE INTO batches (batch_id, batch_name, total_count, created_at, created_by)
      VALUES (?, ?, ?, ?, ?)
    `).run(batchId, `Golden Benchmark - ${model}`, docxFiles.length, now, 'benchmark-ingest-cli');

    const ingested = [];
    for (const fileName of docxFiles) {
      const absPath = path.join(dir, fileName);
      const relPath = path.relative(REPO_ROOT, absPath).replace(/\\/g, '/');
      const sha256 = sha256File(absPath);
      const variant = inferVariantMeta(fileName);
      const facts = await recognizeSourceDocx(absPath);
      const summary = buildSectionSummary(facts);
      const recordId = `BENCH-${model}-${variant.templateVariant}`;

      const rawFactsPayload = {
        modelCode: model,
        sha256,
        sourcePath: relPath,
        summary,
        ingestedAt: new Date(now).toISOString()
      };
      const matchResultPayload = {
        benchmarkApproved: true,
        categoryCode: categoryCode || null,
        categoryName: categoryName || null,
        sectionCount: summary.sectionCount,
        rowCounts: summary.rowCounts
      };

      db.prepare(`
        INSERT OR REPLACE INTO msds_records (
          id, batch_id, file_name, model, language, entity, template_variant,
          status, matched_fields, pruned_fields, conflict_fields, unmatched_fields,
          annotations_count, engine_version, raw_facts_json, match_result_json,
          annotations_json, docx_path, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        recordId,
        batchId,
        fileName,
        model,
        variant.language,
        variant.entity,
        variant.templateVariant,
        'BENCHMARK_APPROVED',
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

      ingested.push({
        id: recordId,
        fileName,
        variant: variant.templateVariant,
        sections: summary.sectionCount,
        sha256: sha256.slice(0, 16)
      });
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
