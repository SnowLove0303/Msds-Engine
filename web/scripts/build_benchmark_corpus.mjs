import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import { normalizeWordBufferToDocx } from '../src/source-doc-normalizer.js';
import { recognizeSourceDocx } from '../src/msds-source-semantic-adapter.js';
import { recognizeTemplateTopology } from '../src/template-topology-recognizer.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WEB_DIR, '..');
const TRAIN_DIR = path.join(REPO_ROOT, '算法训练材料');
const SRC_ROOT = path.join(TRAIN_DIR, '源文件材料');
const RW_ROOT = path.join(TRAIN_DIR, 'TDS MSDS 重写版', 'Word');
const DB_PATH = path.join(WEB_DIR, 'data', 'benchmark_corpus.db');
const REPORT_PATH = path.join(WEB_DIR, 'data', 'benchmark_corpus_analysis.md');

const TARGET_CATEGORIES = [
  { code: '01-2', folder: '01-2 水性羟基聚氨酯树脂 HPU', name: '水性羟基聚氨酯树脂 HPU' },
  { code: '02-2', folder: '02-2 水性羟基丙烯酸乳液 PA', name: '水性羟基丙烯酸乳液 PA' },
  { code: '06-3', folder: '06-3 水性聚碳化二亚胺交联剂 OS', name: '水性聚碳化二亚胺交联剂 OS' }
];

function selectSourceMsdsFile(dirPath) {
  if (!fs.existsSync(dirPath)) return null;
  const files = fs.readdirSync(dirPath).filter((f) => /\.(docx?|DOCX?)$/.test(f));
  const msdsOnly = files.filter((f) => /msds/i.test(f) && !/tds|traq/i.test(f));
  const backupDocx = msdsOnly.find((f) => /源文件留存.*\.docx$/i.test(f));
  if (backupDocx) return { filePath: path.join(dirPath, backupDocx), kind: 'raw_backup_docx' };
  const plainDocx = msdsOnly.find((f) => /\.docx$/i.test(f));
  if (plainDocx) return { filePath: path.join(dirPath, plainDocx), kind: 'source_docx' };
  const plainDoc = msdsOnly.find((f) => /\.doc$/i.test(f));
  if (plainDoc) return { filePath: path.join(dirPath, plainDoc), kind: 'source_doc_converted' };
  return null;
}

function selectRewrittenFile(dirPath, pattern) {
  if (!fs.existsSync(dirPath)) return null;
  const files = fs.readdirSync(dirPath).filter((f) => /\.docx$/i.test(f) && !/^\[源文件\]/.test(f));
  const hit = files.find((f) => pattern.test(f));
  return hit ? path.join(dirPath, hit) : null;
}

async function parseDocumentSnapshot(filePath, label) {
  const rawBuf = fs.readFileSync(filePath);
  const { buffer: docxBuf, fileName } = await normalizeWordBufferToDocx(rawBuf, path.basename(filePath));
  const [semantic, topo] = await Promise.all([
    recognizeSourceDocx(docxBuf, fileName),
    recognizeTemplateTopology(docxBuf, label)
  ]);
  return { semantic, topo };
}

function extractRowText(row) {
  return (row?.cells || []).map((c) => String(c?.text || '').trim()).join(' | ');
}

function extractRowParams(topoRow) {
  if (!topoRow) return null;
  const cells = (topoRow.cells || []).map((c, ci) => {
    const sp = c?.styleProto || {};
    const paras = Array.isArray(sp.paragraphs) ? sp.paragraphs : [];
    const p0 = paras[0] || sp;
    return {
      cellIndex: ci,
      bold: Boolean(p0.bold ?? c?.bold),
      indentDxa: Number(p0.indentDxa ?? sp.indentDxa ?? 0),
      hangingDxa: Number(p0.hangingDxa ?? sp.hangingDxa ?? 0),
      tabStops: (p0.tabStops || sp.tabStops || []).map((t) => Number(t.pos)).filter(Number.isFinite),
      sz: p0.sz ?? sp.sz ?? null,
      font: p0.font ?? sp.font ?? null,
      lineSpacing: p0.lineSpacing ?? sp.lineSpacing ?? null,
      lineRule: p0.lineRule ?? sp.lineRule ?? null,
      vAlign: sp.vAlign ?? null,
      paraCount: paras.length || 1,
      paras: paras.length > 1
        ? paras.map((p) => ({
            text: String(p.text || '').trim(),
            bold: Boolean(p.bold),
            indentDxa: Number(p.indentDxa ?? 0),
            hangingDxa: Number(p.hangingDxa ?? 0),
            tabStops: (p.tabStops || []).map((t) => Number(t.pos)).filter(Number.isFinite),
            sz: p.sz ?? null
          }))
        : undefined
    };
  });
  return {
    cellsCount: topoRow.cellsCount ?? cells.length,
    isHeader: Boolean(topoRow.isHeader),
    cells
  };
}

function extractSeq(text) {
  const m = String(text || '').trim().match(/^(\d+(?:\.\d+)+)/);
  return m ? m[1] : null;
}

function normLabelKey(text) {
  const firstCell = String(text || '').split('|')[0] || '';
  return firstCell
    .replace(/^\d+(?:\.\d+)*\s*/, '')
    .replace(/[\s:：。.,，()（）\-_/]/g, '')
    .toLowerCase();
}

function classifyTransform(srcRow, tgtRow, srcParams, tgtParams) {
  if (!srcRow && tgtRow) return 'ADDED_IN_DELIVERABLE';
  if (srcRow && !tgtRow) return 'PRUNED_OR_MIGRATED';
  const sText = extractRowText(srcRow);
  const tText = extractRowText(tgtRow);
  const sCols = srcParams?.cellsCount || (srcRow.cells || []).length;
  const tCols = tgtParams?.cellsCount || (tgtRow.cells || []).length;
  const sParas = srcParams?.cells?.[0]?.paraCount || 1;
  const tParas = tgtParams?.cells?.[0]?.paraCount || 1;

  if (sCols === 1 && tCols === 2 && /[\r\n]/.test(String(srcRow.cells?.[0]?.text || ''))) {
    return 'SPLIT_SINGLE_COL_KV';
  }
  if (sParas !== tParas && Math.max(sParas, tParas) > 1) {
    return tParas > sParas ? 'EXPAND_PARAGRAPHS' : 'FOLD_PARAGRAPHS';
  }
  if (sCols !== tCols) {
    return 'GRID_COLS_RESTRUCTURE';
  }
  const sNorm = sText.replace(/[\s\t:：]/g, '');
  const tNorm = tText.replace(/[\s\t:：]/g, '');
  if (sText === tText) return 'EXACT_KEEP';
  if (sNorm === tNorm) return 'FORMAT_COLON_OR_SPACE';
  return 'REWRITE_OR_TRANSLATE';
}

function initDatabase(db) {
  db.exec(`
    DROP TABLE IF EXISTS corpus_row_diffs;
    DROP TABLE IF EXISTS corpus_section_pairs;
    DROP TABLE IF EXISTS corpus_documents;
    DROP TABLE IF EXISTS corpus_models;

    CREATE TABLE corpus_models (
      model_code TEXT PRIMARY KEY,
      category_code TEXT NOT NULL,
      category_name TEXT NOT NULL,
      source_path TEXT NOT NULL,
      source_kind TEXT NOT NULL,
      cn_guanzhi_path TEXT,
      en_guanzhi_path TEXT,
      cn_guocai_path TEXT,
      en_guocai_path TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE corpus_documents (
      doc_id TEXT PRIMARY KEY,
      model_code TEXT NOT NULL,
      doc_role TEXT NOT NULL,
      language TEXT NOT NULL,
      entity TEXT NOT NULL,
      file_path TEXT NOT NULL,
      sections_count INTEGER NOT NULL,
      doc_defaults_json TEXT,
      typography_profile_json TEXT,
      completeness_json TEXT
    );

    CREATE TABLE corpus_section_pairs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_code TEXT NOT NULL,
      target_role TEXT NOT NULL,
      section_number INTEGER NOT NULL,
      src_layout TEXT,
      tgt_layout TEXT,
      src_rows_count INTEGER NOT NULL,
      tgt_rows_count INTEGER NOT NULL
    );

    CREATE TABLE corpus_row_diffs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      model_code TEXT NOT NULL,
      target_role TEXT NOT NULL,
      section_number INTEGER NOT NULL,
      src_row_index INTEGER,
      tgt_row_index INTEGER,
      seq_no TEXT,
      transform_action TEXT NOT NULL,
      src_text TEXT,
      tgt_text TEXT,
      src_params_json TEXT,
      tgt_params_json TEXT
    );

    CREATE INDEX idx_diffs_model_sec ON corpus_row_diffs(model_code, target_role, section_number);
    CREATE INDEX idx_diffs_action ON corpus_row_diffs(transform_action);
  `);
}

function alignAndInsertSectionRows(db, { modelCode, targetRole, sectionNumber, srcSemSec, tgtSemSec, srcTopoSec, tgtTopoSec }) {
  const srcRows = srcSemSec?.rows || [];
  const tgtRows = tgtSemSec?.rows || [];
  const srcTopoMap = new Map((srcTopoSec?.rows || []).map((r) => [r.rowIndex, r]));
  const tgtTopoMap = new Map((tgtTopoSec?.rows || []).map((r) => [r.rowIndex, r]));

  const insertPair = db.prepare(`
    INSERT INTO corpus_section_pairs (model_code, target_role, section_number, src_layout, tgt_layout, src_rows_count, tgt_rows_count)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  insertPair.run(
    modelCode,
    targetRole,
    sectionNumber,
    srcTopoSec?.layoutType || null,
    tgtTopoSec?.layoutType || null,
    srcRows.length,
    tgtRows.length
  );

  const usedSrc = new Set();
  const insertDiff = db.prepare(`
    INSERT INTO corpus_row_diffs (
      model_code, target_role, section_number, src_row_index, tgt_row_index,
      seq_no, transform_action, src_text, tgt_text, src_params_json, tgt_params_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const pairs = [];
  for (const tRow of tgtRows) {
    const tText = extractRowText(tRow);
    const tSeq = extractSeq(tText);
    const tNorm = normLabelKey(tText);

    let matchedSrc = null;
    if (tRow.rowIndex === 0 && srcRows[0] && !usedSrc.has(0)) {
      matchedSrc = srcRows[0];
    } else if (tSeq) {
      matchedSrc = srcRows.find((s) => !usedSrc.has(s.rowIndex) && extractSeq(extractRowText(s)) === tSeq) || null;
    }
    if (!matchedSrc && tNorm.length >= 2) {
      matchedSrc = srcRows.find((s) => !usedSrc.has(s.rowIndex) && normLabelKey(extractRowText(s)) === tNorm) || null;
    }
    if (!matchedSrc && tRow.rowIndex < srcRows.length && !usedSrc.has(tRow.rowIndex) && srcRows.length === tgtRows.length) {
      matchedSrc = srcRows[tRow.rowIndex];
    }

    if (matchedSrc) usedSrc.add(matchedSrc.rowIndex);
    pairs.push({ srcRow: matchedSrc, tgtRow: tRow, seqNo: tSeq || (matchedSrc ? extractSeq(extractRowText(matchedSrc)) : null) });
  }

  for (const sRow of srcRows) {
    if (!usedSrc.has(sRow.rowIndex)) {
      pairs.push({ srcRow: sRow, tgtRow: null, seqNo: extractSeq(extractRowText(sRow)) });
    }
  }

  for (const p of pairs) {
    const sp = p.srcRow ? extractRowParams(srcTopoMap.get(p.srcRow.rowIndex)) : null;
    const tp = p.tgtRow ? extractRowParams(tgtTopoMap.get(p.tgtRow.rowIndex)) : null;
    const action = classifyTransform(p.srcRow, p.tgtRow, sp, tp);
    insertDiff.run(
      modelCode,
      targetRole,
      sectionNumber,
      p.srcRow ? p.srcRow.rowIndex : null,
      p.tgtRow ? p.tgtRow.rowIndex : null,
      p.seqNo,
      action,
      p.srcRow ? extractRowText(p.srcRow) : null,
      p.tgtRow ? extractRowText(p.tgtRow) : null,
      sp ? JSON.stringify(sp) : null,
      tp ? JSON.stringify(tp) : null
    );
  }
}

async function main() {
  const db = new DatabaseSync(DB_PATH);
  initDatabase(db);

  const insertModel = db.prepare(`
    INSERT INTO corpus_models (
      model_code, category_code, category_name, source_path, source_kind,
      cn_guanzhi_path, en_guanzhi_path, cn_guocai_path, en_guocai_path, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertDoc = db.prepare(`
    INSERT INTO corpus_documents (
      doc_id, model_code, doc_role, language, entity, file_path,
      sections_count, doc_defaults_json, typography_profile_json, completeness_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  let totalModels = 0;
  for (const cat of TARGET_CATEGORIES) {
    const srcCatDir = path.join(SRC_ROOT, cat.folder);
    const rwCatDir = path.join(RW_ROOT, cat.folder);
    const models = fs.readdirSync(srcCatDir).filter((m) => fs.statSync(path.join(srcCatDir, m)).isDirectory());

    for (const modelCode of models) {
      const srcPick = selectSourceMsdsFile(path.join(srcCatDir, modelCode));
      const rwModelDir = path.join(rwCatDir, modelCode);
      const cnGz = selectRewrittenFile(rwModelDir, /msds_CN.*冠志/i);
      const enGz = selectRewrittenFile(rwModelDir, /msds_EN.*Guanzhi/i);
      const cnGc = selectRewrittenFile(rwModelDir, /msds_CN.*国彩/i);
      const enGc = selectRewrittenFile(rwModelDir, /msds_EN.*Guocai/i);
      if (!srcPick || !cnGz) {
        console.warn(`[SKIP] Missing source or CN deliverable for ${modelCode}`);
        continue;
      }

      totalModels++;
      insertModel.run(
        modelCode,
        cat.code,
        cat.name,
        srcPick.filePath,
        srcPick.kind,
        cnGz,
        enGz,
        cnGc,
        enGc,
        new Date().toISOString()
      );

      const srcSnap = await parseDocumentSnapshot(srcPick.filePath, `${modelCode}:source`);
      insertDoc.run(
        `${modelCode}:source`,
        modelCode,
        'source',
        'zh',
        'source',
        srcPick.filePath,
        (srcSnap.topo.sections || []).length,
        JSON.stringify(srcSnap.topo.docDefaults || null),
        JSON.stringify(srcSnap.topo.typographyProfile || null),
        JSON.stringify(srcSnap.topo.completenessCheck || null)
      );

      for (const target of [
        { role: 'cn_guanzhi', lang: 'zh', entity: '冠志', filePath: cnGz },
        ...(enGz ? [{ role: 'en_guanzhi', lang: 'en', entity: 'Guanzhi', filePath: enGz }] : [])
      ]) {
        const tgtSnap = await parseDocumentSnapshot(target.filePath, `${modelCode}:${target.role}`);
        insertDoc.run(
          `${modelCode}:${target.role}`,
          modelCode,
          target.role,
          target.lang,
          target.entity,
          target.filePath,
          (tgtSnap.topo.sections || []).length,
          JSON.stringify(tgtSnap.topo.docDefaults || null),
          JSON.stringify(tgtSnap.topo.typographyProfile || null),
          JSON.stringify(tgtSnap.topo.completenessCheck || null)
        );

        const secNums = new Set([
          ...Object.keys(srcSnap.semantic.sections || {}).map(Number),
          ...Object.keys(tgtSnap.semantic.sections || {}).map(Number)
        ]);
        for (const s of [...secNums].filter(Number.isFinite).sort((a, b) => a - b)) {
          const srcTopoSec = (srcSnap.topo.sections || []).find((x) => x.sectionNumber === s) || null;
          const tgtTopoSec = (tgtSnap.topo.sections || []).find((x) => x.sectionNumber === s) || null;
          alignAndInsertSectionRows(db, {
            modelCode,
            targetRole: target.role,
            sectionNumber: s,
            srcSemSec: srcSnap.semantic.sections?.[s] || null,
            tgtSemSec: tgtSnap.semantic.sections?.[s] || null,
            srcTopoSec,
            tgtTopoSec
          });
        }
      }
      console.log(`[OK] Indexed ${cat.code} / ${modelCode}`);
    }
  }

  generateAnalysisReport(db, totalModels);
  db.close();
  console.log(`\nDone! Models=${totalModels}, DB=${DB_PATH}, Report=${REPORT_PATH}`);
}

function generateAnalysisReport(db, totalModels) {
  const actionStats = db.prepare(`
    SELECT target_role, transform_action, COUNT(*) AS cnt
    FROM corpus_row_diffs
    GROUP BY target_role, transform_action
    ORDER BY target_role, cnt DESC
  `).all();

  const s2Rows = db.prepare(`
    SELECT model_code, tgt_row_index, tgt_text, tgt_params_json
    FROM corpus_row_diffs
    WHERE target_role = 'cn_guanzhi' AND section_number = 2 AND tgt_row_index IS NOT NULL
    ORDER BY model_code, tgt_row_index
  `).all();

  const tabBuckets = new Map();
  const allSeqRows = db.prepare(`
    SELECT model_code, section_number, seq_no, tgt_params_json
    FROM corpus_row_diffs
    WHERE target_role = 'cn_guanzhi' AND seq_no IS NOT NULL AND tgt_params_json IS NOT NULL
  `).all();

  for (const r of allSeqRows) {
    const p = JSON.parse(r.tgt_params_json);
    const c0 = p.cells?.[0];
    if (!c0) continue;
    const lenBucket = r.seq_no.length <= 3 ? '3-char(e.g.9.1)' : (r.seq_no.length === 4 ? '4-char(e.g.9.10/11.1)' : '5+char(e.g.11.10)');
    const key = `${lenBucket}|tab=${(c0.tabStops || []).join(',')}|hang=${c0.hangingDxa}|ind=${c0.indentDxa}`;
    tabBuckets.set(key, (tabBuckets.get(key) || 0) + 1);
  }

  const s2Layouts = db.prepare(`
    SELECT src_layout, tgt_layout, COUNT(*) AS cnt
    FROM corpus_section_pairs
    WHERE target_role = 'cn_guanzhi' AND section_number = 2
    GROUP BY src_layout, tgt_layout
  `).all();

  const splitKvExamples = db.prepare(`
    SELECT model_code, section_number, src_text, tgt_text
    FROM corpus_row_diffs
    WHERE target_role = 'cn_guanzhi' AND transform_action = 'SPLIT_SINGLE_COL_KV'
    LIMIT 15
  `).all();

  const lines = [];
  lines.push('# `01-2 / 02-2 / 06-3` 内容与拓扑参数对照库量化分析报告');
  lines.push('');
  lines.push(`- **入库型号数**：${totalModels} 个（\`01-2\` HPU 6 个、\`02-2\` PA 14 个、\`06-3\` OS 5 个）`);
  lines.push(`- **数据库路径**：\`web/data/benchmark_corpus.db\``);
  lines.push('');
  lines.push('## 1. 全量内容转换动作统计');
  lines.push('| 目标角色 | 转换动作 | 行数 |');
  lines.push('| :--- | :--- | ---: |');
  for (const row of actionStats) {
    lines.push(`| ${row.target_role} | ${row.transform_action} | ${row.cnt} |`);
  }

  lines.push('');
  lines.push('## 2. 序号长度与制表位/悬挂缩进 (`tabStops` / `hangingDxa`) 参数分布');
  lines.push('| 序号长度分档 \| 实际参数组合 | 命中行数 |');
  lines.push('| :--- | ---: |');
  for (const [k, cnt] of [...tabBuckets.entries()].sort((a, b) => b[1] - a[1]).slice(0, 20)) {
    lines.push(`| \`${k}\` | ${cnt} |`);
  }

  lines.push('');
  lines.push('## 3. Section 2 容器拓扑与排版规律');
  lines.push('| 源 Section 2 布局 | 产物 Section 2 布局 | 型号数 |');
  lines.push('| :--- | :--- | ---: |');
  for (const row of s2Layouts) {
    lines.push(`| ${row.src_layout} | ${row.tgt_layout} | ${row.cnt} |`);
  }

  // Sample first model S2 full params
  const sampleModel = s2Rows[0]?.model_code;
  if (sampleModel) {
    lines.push('');
    lines.push(`### 标杆样本 \`${sampleModel}\` Section 2 逐行实测参数`);
    lines.push('| rIdx | cols | paraCount | bold | indent / hang / tab | 内容摘要 |');
    lines.push('| ---: | ---: | ---: | :--- | :--- | :--- |');
    for (const r of s2Rows.filter((x) => x.model_code === sampleModel)) {
      const p = (r.tgt_params_json ? JSON.parse(r.tgt_params_json) : null) || {};
      const c0 = p.cells?.[0] || {};
      lines.push(`| ${r.tgt_row_index} | ${p.cellsCount ?? '-'} | ${c0.paraCount || 1} | ${Boolean(c0.bold)} | ${c0.indentDxa ?? 0}/${c0.hangingDxa ?? 0}/[${(c0.tabStops || []).join(',')}] | ${String(r.tgt_text || '').replace(/\n/g, ' // ').slice(0, 60)} |`);
    }
  }

  lines.push('');
  lines.push('## 4. 杂乱源文件「单列拆双列 KV」实测样本 (`SPLIT_SINGLE_COL_KV`)');
  if (splitKvExamples.length === 0) {
    lines.push('- 本批 25 型号中未命中单列硬换行伪 KV 样本（或已在源文件层面规整）。');
  } else {
    for (const ex of splitKvExamples) {
      lines.push(`- **${ex.model_code} S${ex.section_number}**: \`${JSON.stringify(ex.src_text)}\` → \`${JSON.stringify(ex.tgt_text)}\``);
    }
  }

  fs.writeFileSync(REPORT_PATH, lines.join('\n'), 'utf8');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
