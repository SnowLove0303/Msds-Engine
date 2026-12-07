#!/usr/bin/env node
/**
 * Golden Corpus 标杆回归校验测试 (test_golden_corpus_benchmark.mjs)
 *
 * 验证：
 * 1. web/data/msds_repo.db 中已入库的 BENCHMARK_APPROVED 记录完整、对应物理 DOCX 存在且 SHA-256 一致；
 * 2. 所有标杆 DOCX 满足通用 16 节结构完整性、S11 连续序号 + 多段 <w:p> 换行（非分号粘连）；
 * 3. user_config.db 的 4 套正式 user_templates 保持未被擅自覆盖。
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import JSZip from 'jszip';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_ROOT = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WEB_ROOT, '..');

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function extractTablesXml(docXml) {
  const tables = [];
  const tblRe = /<w:tbl\b[\s\S]*?<\/w:tbl>/g;
  let m;
  while ((m = tblRe.exec(docXml)) !== null) {
    tables.push(m[0]);
  }
  return tables;
}

function extractRowsCellsParagraphs(tblXml) {
  const rows = [];
  const trRe = /<w:tr\b[\s\S]*?<\/w:tr>/g;
  let tm;
  while ((tm = trRe.exec(tblXml)) !== null) {
    const cells = [];
    const tcRe = /<w:tc\b[\s\S]*?<\/w:tc>/g;
    let cm;
    while ((cm = tcRe.exec(tm[0])) !== null) {
      const paras = [];
      const pRe = /<w:p\b[\s\S]*?<\/w:p>/g;
      let pm;
      while ((pm = pRe.exec(cm[0])) !== null) {
        const text = (pm[0].match(/<w:t\b[^>]*>([\s\S]*?)<\/w:t>/g) || [])
          .map((t) => t.replace(/<[^>]+>/g, ''))
          .join('');
        paras.push(text);
      }
      cells.push(paras);
    }
    rows.push(cells);
  }
  return rows;
}

async function run() {
  const repoDbPath = path.join(WEB_ROOT, 'data/msds_repo.db');
  const userDbPath = path.join(WEB_ROOT, 'data/user_config.db');
  assert.ok(fs.existsSync(repoDbPath), 'msds_repo.db must exist');
  assert.ok(fs.existsSync(userDbPath), 'user_config.db must exist');

  const repoDb = new DatabaseSync(repoDbPath);
  let records = [];
  let catSpecs = [];
  try {
    repoDb.exec('PRAGMA busy_timeout = 5000;');
    records = repoDb.prepare("SELECT * FROM msds_records WHERE status = 'BENCHMARK_APPROVED' ORDER BY id").all();
    catSpecs = repoDb.prepare('SELECT category_code, category_name FROM benchmark_category_specs ORDER BY category_code').all();
  } finally {
    repoDb.close();
  }

  assert.ok(records.length >= 4, `Expected >= 4 BENCHMARK_APPROVED records in msds_repo.db, got ${records.length}`);
  assert.ok(catSpecs.some((c) => c.category_code === '02-3'), 'Expected benchmark_category_specs to contain category 02-3');

  for (const rec of records) {
    const absPath = path.resolve(REPO_ROOT, rec.docx_path);
    assert.ok(fs.existsSync(absPath), `Benchmark DOCX missing on disk: ${rec.docx_path}`);

    const buf = fs.readFileSync(absPath);
    const meta = JSON.parse(rec.raw_facts_json || '{}');
    if (meta.sha256) {
      assert.equal(sha256(buf), meta.sha256, `SHA-256 mismatch for benchmark ${rec.id}`);
    }

    const zip = await JSZip.loadAsync(buf);
    const docXml = await zip.file('word/document.xml')?.async('string');
    assert.ok(docXml && docXml.length > 1000, `Empty document.xml in ${rec.id}`);

    const tables = extractTablesXml(docXml);
    assert.ok(tables.length >= 16, `Expected >= 16 tables in ${rec.id}, got ${tables.length}`);

    // Verify S11 (table index 10) continuous numbering and multi-paragraph value breaks
    const s11Rows = extractRowsCellsParagraphs(tables[10]);
    const seqNumbers = [];
    let multiParaValueRows = 0;
    for (const row of s11Rows.slice(1)) {
      const c0 = (row[0] || []).join(' ').trim();
      const seqM = c0.match(/^11\.(\d+)/);
      if (seqM) seqNumbers.push(Number(seqM[1]));
      if (row.length >= 2) {
        const nonEmptyParas = (row[1] || []).filter((p) => p.trim().length > 0);
        if (nonEmptyParas.length >= 2) multiParaValueRows++;
      }
    }
    if (seqNumbers.length >= 2) {
      for (let i = 1; i < seqNumbers.length; i++) {
        assert.equal(
          seqNumbers[i],
          seqNumbers[i - 1] + 1,
          `Non-continuous S11 numbering in ${rec.id}: ${seqNumbers.join(',')}`
        );
      }
      assert.ok(multiParaValueRows >= 1, `Expected true multi-<w:p> value breaks in S11 of ${rec.id}`);
    }
  }

  // Verify user_templates were NOT replaced
  const userDb = new DatabaseSync(userDbPath);
  let templateIds = [];
  try {
    userDb.exec('PRAGMA busy_timeout = 5000;');
    templateIds = userDb.prepare('SELECT id, file_name FROM user_templates ORDER BY id').all();
  } finally {
    userDb.close();
  }
  assert.equal(templateIds.length, 4, 'user_templates must keep exactly 4 formal templates');
  assert.ok(templateIds.every((t) => !/4821A/i.test(t.file_name)), 'user_templates must NOT be overwritten by PA-4821A');

  console.log(`TEST_GOLDEN_CORPUS_BENCHMARK_PASS (${records.length} benchmark records verified, 4 formal templates untouched)`);
}

run().catch((err) => {
  console.error('TEST_GOLDEN_CORPUS_BENCHMARK_FAIL:', err);
  process.exit(1);
});
