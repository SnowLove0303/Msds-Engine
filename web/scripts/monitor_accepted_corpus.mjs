#!/usr/bin/env node
/**
 * Read-Only Accepted Corpus & Rule-Library Telemetry Monitor (`corpus:monitor`)
 *
 * Strictly read-only against SQLite databases (`user_config.db`, `msds_repo.db`,
 * `benchmark_corpus.db`) and source/deliverable files; validates manifest file
 * completeness, DB invariants, and replays `Context 1 -> Context 2` across accepted
 * models to measure warning noise, structural RED_WARNINGs, and uncovered L1 gaps.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

import { normalizeWordBufferToDocx } from '../src/source-doc-normalizer.js';
import { recognizeSourceDocx } from '../src/msds-source-semantic-adapter.js';
import { buildStructuredContext2 } from '../src/context-governor.js';
import { resolveUserGovernanceContext, closeUserConfigDb } from '../src/user-config-db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const WEB_DIR = path.resolve(__dirname, '..');
const REPO_ROOT = path.resolve(WEB_DIR, '..');

function parseCliArgs(argv = process.argv) {
  const args = {};
  for (let i = 2; i < argv.length; i++) {
    const tok = String(argv[i] || '');
    if (!tok.startsWith('--')) continue;
    const eqIdx = tok.indexOf('=');
    if (eqIdx > 2) {
      args[tok.slice(2, eqIdx)] = tok.slice(eqIdx + 1);
      continue;
    }
    const key = tok.slice(2);
    const nxt = argv[i + 1];
    if (!nxt || nxt.startsWith('--')) {
      args[key] = true;
    } else {
      args[key] = nxt;
      i++;
    }
  }
  return args;
}

function resolveProjectPath(rawPath, defaultRel) {
  const target = rawPath ? String(rawPath).trim() : defaultRel;
  return path.isAbsolute(target) ? target : path.resolve(REPO_ROOT, target);
}

function sanitizeMdCell(text) {
  return String(text || '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

export function renderCorpusMonitorMarkdown(summary) {
  const lines = [];
  lines.push('# 已验收历史成品规则库监控与 Context 2 实测体检报告');
  lines.push('');
  lines.push(`- **生成时间**：\`${summary.generatedAt}\``);
  lines.push(`- **清单路径**：\`${summary.paths.manifest}\``);
  lines.push(`- **回放模式**：\`${summary.options.onlyDocx ? 'only-docx' : 'all-formats (docx/doc/pdf)'}\`${summary.options.limit ? ` · \`limit=${summary.options.limit}\`` : ''}`);
  lines.push('');
  lines.push('## 1. 清单完整度与三库资产不变量');
  lines.push(`- 清单申报型号：**${summary.manifestCheck.totalModels}** 个 | 物理文件缺失：**${summary.manifestCheck.missingFiles.length}** 处`);
  lines.push(`- 交付物仓库（\`msds_repo.db\`）：基准 \`BENCHMARK_APPROVED\` = **${summary.repoDbCheck.benchmarkCount}**，已验收 \`USER_ACCEPTED\` = **${summary.repoDbCheck.acceptedCount}**，缓存预览 DOCX = **${summary.repoDbCheck.cachedDocsCount}**`);
  lines.push(`- 源-产物对照库（\`benchmark_corpus.db\`）：型号 = **${summary.corpusDbCheck.modelsCount}**，文档 = **${summary.corpusDbCheck.documentsCount}**，节对 = **${summary.corpusDbCheck.sectionPairsCount}**，行差分 = **${summary.corpusDbCheck.rowDiffsCount}**`);
  lines.push(`- 用户策略规则库（\`user_config.db\`）：示例 = **${summary.configDbCheck.examplesCount}** 条，标签映射 = **${summary.configDbCheck.labelMappingsCount}** 条，翻译记忆 = **${summary.configDbCheck.tmCount}** 条`);
  lines.push('');
  lines.push('## 2. Context 1 -> Context 2 全量实测回放遥测');
  lines.push(`- 回放型号数：**${summary.replay.replayedModels}** | 成功：**${summary.replay.ok}** | 异常：**${summary.replay.err}**`);
  lines.push(`- 结构红灯（\`RED_WARNING\`）：**${summary.replay.redWarnings}** | 常规提示（\`WARNING\`）：**${summary.replay.warnings}**`);
  lines.push(`- Section 2 混合冒号告警（\`S2:PUNCTUATION_MIXED_COLON\`）：**${summary.replay.s2MixedColonCount}**`);
  lines.push(`- 未译条目累计（\`untranslatedItems\`）：**${summary.replay.totalUntranslated}**`);
  lines.push('');
  lines.push('### 告警与审校类型分布 Top 20');
  lines.push('| 章节与类型 | 命中次数 |');
  lines.push('| :--- | ---: |');
  for (const [k, cnt] of summary.replay.reviewBreakdown.slice(0, 20)) {
    lines.push(`| \`${sanitizeMdCell(k)}\` | ${cnt} |`);
  }
  lines.push('');
  lines.push('### 待沉淀高频未译候选词条 Top 25（仅供人工/L1 审校参考，不自动写库）');
  lines.push('| 章节 | 原文片段 | 覆盖型号数 | 出现总次数 |');
  lines.push('| :---: | :--- | ---: | ---: |');
  for (const cand of summary.replay.topUntranslatedPhrases.slice(0, 25)) {
    lines.push(`| S${cand.sectionNumber} | ${sanitizeMdCell(cand.sourceText)} | ${cand.modelCount} | ${cand.occurrences} |`);
  }
  if (summary.replay.failModels.length > 0) {
    lines.push('');
    lines.push('### 回放失败明细');
    for (const f of summary.replay.failModels) {
      lines.push(`- \`${sanitizeMdCell(f)}\``);
    }
  }
  lines.push('');
  return lines.join('\n');
}

export async function runCorpusMonitor(options = {}) {
  const manifestPath = resolveProjectPath(options.manifest, 'web/data/accepted_corpus_manifest.json');
  const repoDbPath = resolveProjectPath(options.repoDb, 'web/data/msds_repo.db');
  const corpusDbPath = resolveProjectPath(options.corpusDb, 'web/data/benchmark_corpus.db');
  const configDbPath = resolveProjectPath(options.configDb, 'web/data/user_config.db');
  const reportPath = options.reportPath === false
    ? null
    : resolveProjectPath(options.reportPath, 'web/data/accepted_corpus_monitor_report.md');
  const domainPackPath = resolveProjectPath(options.domainPack, 'web/src/packs/msds-chemical-domain-pack.json');

  if (!fs.existsSync(manifestPath)) {
    throw new Error(`[CORPUS_MONITOR_MISSING_MANIFEST] ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const domainPack = fs.existsSync(domainPackPath) ? JSON.parse(fs.readFileSync(domainPackPath, 'utf8')) : {};
  const docsDir = path.join(path.dirname(repoDbPath), 'docs');

  // 1. Validate manifest file completeness
  const allModels = Array.isArray(manifest.models) ? manifest.models : [];
  const missingFiles = [];
  for (const m of allModels) {
    const reqPaths = [m?.sourcePath, ...Object.values(m?.files || {})].filter(Boolean);
    for (const relP of reqPaths) {
      const abs = path.isAbsolute(relP) ? relP : path.resolve(REPO_ROOT, relP);
      if (!fs.existsSync(abs)) {
        missingFiles.push({ model: m?.model || 'UNKNOWN', path: relP });
      }
    }
  }

  // 2. Read-only DB invariant verification
  const repoDbCheck = { benchmarkCount: 0, acceptedCount: 0, cachedDocsCount: 0 };
  if (fs.existsSync(repoDbPath)) {
    const rdb = new DatabaseSync(repoDbPath, { readOnly: true });
    try {
      repoDbCheck.benchmarkCount = rdb.prepare("SELECT COUNT(*) as c FROM msds_records WHERE status = 'BENCHMARK_APPROVED'").get().c;
      repoDbCheck.acceptedCount = rdb.prepare("SELECT COUNT(*) as c FROM msds_records WHERE status = 'USER_ACCEPTED'").get().c;
    } finally {
      rdb.close();
    }
  }
  if (fs.existsSync(docsDir)) {
    repoDbCheck.cachedDocsCount = fs.readdirSync(docsDir).filter((f) => f.toLowerCase().endsWith('.docx')).length;
  }

  const corpusDbCheck = { modelsCount: 0, documentsCount: 0, sectionPairsCount: 0, rowDiffsCount: 0 };
  if (fs.existsSync(corpusDbPath)) {
    const bdb = new DatabaseSync(corpusDbPath, { readOnly: true });
    try {
      corpusDbCheck.modelsCount = bdb.prepare('SELECT COUNT(*) as c FROM corpus_models').get().c;
      corpusDbCheck.documentsCount = bdb.prepare('SELECT COUNT(*) as c FROM corpus_documents').get().c;
      corpusDbCheck.sectionPairsCount = bdb.prepare('SELECT COUNT(*) as c FROM corpus_section_pairs').get().c;
      corpusDbCheck.rowDiffsCount = bdb.prepare('SELECT COUNT(*) as c FROM corpus_row_diffs').get().c;
    } finally {
      bdb.close();
    }
  }

  const configDbCheck = { examplesCount: 0, labelMappingsCount: 0, tmCount: 0 };
  let userGov = null;
  if (fs.existsSync(configDbPath)) {
    const cdb = new DatabaseSync(configDbPath, { readOnly: true });
    try {
      configDbCheck.examplesCount = cdb.prepare('SELECT COUNT(*) as c FROM user_classification_examples WHERE enabled = 1').get().c;
      configDbCheck.labelMappingsCount = cdb.prepare('SELECT COUNT(*) as c FROM user_label_mappings WHERE enabled = 1').get().c;
      configDbCheck.tmCount = cdb.prepare('SELECT COUNT(*) as c FROM user_translation_memory WHERE enabled = 1').get().c;
    } finally {
      cdb.close();
    }
    userGov = resolveUserGovernanceContext({
      targetLang: options.targetLang || 'en',
      readOnly: true
    }, configDbPath);
  }

  // 3. Replay Context 1 -> Context 2 cleanly read-only
  const onlyDocx = Boolean(options.onlyDocx);
  const hasLimit = options.limit !== undefined && options.limit !== null;
  const limitNum = hasLimit ? Number(options.limit) : null;
  if (hasLimit && (!Number.isFinite(limitNum) || limitNum < 0)) {
    throw new Error(`[CORPUS_MONITOR_ERROR] Invalid --limit value: ${options.limit}`);
  }
  const selectedModels = [];
  for (const m of allModels) {
    if (limitNum !== null && selectedModels.length >= limitNum) break;
    if (onlyDocx && !String(m?.sourcePath || '').toLowerCase().endsWith('.docx')) continue;
    selectedModels.push(m);
  }

  let ok = 0;
  let err = 0;
  let redWarnings = 0;
  let warnings = 0;
  let totalUntranslated = 0;
  const reviewMap = new Map();
  const untransMap = new Map();
  const failModels = [];

  try {
    for (const m of selectedModels) {
      const modelCode = m?.model || 'UNKNOWN';
      try {
        const srcAbs = path.isAbsolute(m.sourcePath) ? m.sourcePath : path.resolve(REPO_ROOT, m.sourcePath);
        const rawBuf = fs.readFileSync(srcAbs);
        const norm = await normalizeWordBufferToDocx(rawBuf, srcAbs, {
          sourcePdfNormalizationRules: domainPack.sourcePdfNormalizationRules
        });
        const ctx1 = await recognizeSourceDocx(norm.buffer, srcAbs);
        ctx1.modelCode = modelCode;
        const ctx2 = buildStructuredContext2(ctx1, {
          userGovernance: userGov || undefined,
          domainPack: options.domainPack ? domainPack : undefined,
          modelCode,
          targetLang: options.targetLang || 'en',
          targetLanguages: Array.isArray(options.targetLanguages) ? options.targetLanguages : ['zh', 'en']
        });
        ok++;

        for (const rev of (ctx2.contentPolicyReviews || [])) {
          const revType = rev.type || rev.issue || 'UNKNOWN';
          const key = `S${rev.sectionNumber ?? '?'}:${revType}`;
          reviewMap.set(key, (reviewMap.get(key) || 0) + 1);
          if (rev.severity === 'RED_WARNING') redWarnings++;
          else warnings++;
        }

        const untransItems = ctx2.validation?.untranslatedItems || [];
        totalUntranslated += untransItems.length;
        for (const it of untransItems) {
          const srcTxt = String(it.cnSource || it.enSource || '').trim();
          if (!srcTxt || srcTxt.length > 120) continue;
          const secNum = Number(it.sectionNumber || 0);
          const uKey = `${secNum}::${srcTxt}`;
          if (!untransMap.has(uKey)) {
            untransMap.set(uKey, { sectionNumber: secNum, sourceText: srcTxt, models: new Set(), occurrences: 0 });
          }
          const rec = untransMap.get(uKey);
          rec.models.add(modelCode);
          rec.occurrences++;
        }
      } catch (e) {
        err++;
        failModels.push(`${modelCode}: ${e?.message || String(e)}`);
      }
    }
  } finally {
    closeUserConfigDb(configDbPath);
  }

  const reviewBreakdown = [...reviewMap.entries()].sort((a, b) => b[1] - a[1]);
  const s2MixedColonCount = reviewMap.get('S2:PUNCTUATION_MIXED_COLON') || 0;
  const topUntranslatedPhrases = [...untransMap.values()]
    .map((x) => ({
      sectionNumber: x.sectionNumber,
      sourceText: x.sourceText,
      modelCount: x.models.size,
      occurrences: x.occurrences
    }))
    .sort((a, b) => (b.modelCount - a.modelCount) || (b.occurrences - a.occurrences));

  const summary = {
    ok: true,
    generatedAt: new Date().toISOString(),
    options: {
      onlyDocx,
      limit: Number.isFinite(limitNum) ? limitNum : null
    },
    paths: {
      manifest: path.relative(REPO_ROOT, manifestPath).replace(/\\/g, '/'),
      repoDb: path.relative(REPO_ROOT, repoDbPath).replace(/\\/g, '/'),
      corpusDb: path.relative(REPO_ROOT, corpusDbPath).replace(/\\/g, '/'),
      configDb: path.relative(REPO_ROOT, configDbPath).replace(/\\/g, '/'),
      reportPath: reportPath ? path.relative(REPO_ROOT, reportPath).replace(/\\/g, '/') : null
    },
    manifestCheck: {
      totalModels: allModels.length,
      missingFiles
    },
    repoDbCheck,
    corpusDbCheck,
    configDbCheck,
    replay: {
      replayedModels: selectedModels.length,
      ok,
      err,
      redWarnings,
      warnings,
      s2MixedColonCount,
      totalUntranslated,
      reviewBreakdown,
      topUntranslatedPhrases: topUntranslatedPhrases.slice(0, 40),
      failModels
    }
  };

  if (reportPath) {
    fs.mkdirSync(path.dirname(reportPath), { recursive: true });
    fs.writeFileSync(reportPath, renderCorpusMonitorMarkdown(summary), 'utf8');
  }

  return summary;
}

const parseOptionalThreshold = (rawVal, flagName) => {
  if (rawVal === undefined) return null;
  if (rawVal === true || String(rawVal).trim() === '') {
    throw new Error(`[CORPUS_MONITOR_ERROR] ${flagName} requires a non-negative integer`);
  }
  const num = Number(rawVal);
  if (!Number.isFinite(num) || num < 0) {
    throw new Error(`[CORPUS_MONITOR_ERROR] Invalid ${flagName} value: ${rawVal}`);
  }
  return num;
};

const isDirectEntry = Boolean(process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url);
if (isDirectEntry) {
  const args = parseCliArgs(process.argv);
  const maxErr = parseOptionalThreshold(args.maxErrorModels, '--maxErrorModels');
  const maxRed = parseOptionalThreshold(args.maxRedWarnings, '--maxRedWarnings');
  const maxMixed = parseOptionalThreshold(args.maxMixedColons, '--maxMixedColons');
  runCorpusMonitor({
    manifest: typeof args.manifest === 'string' ? args.manifest : undefined,
    repoDb: typeof args.repoDb === 'string' ? args.repoDb : undefined,
    corpusDb: typeof args.corpusDb === 'string' ? args.corpusDb : undefined,
    configDb: typeof args.configDb === 'string' ? args.configDb : undefined,
    reportPath: args.noReport ? false : (typeof args.reportPath === 'string' ? args.reportPath : undefined),
    onlyDocx: Boolean(args.onlyDocx),
    limit: parseOptionalThreshold(args.limit, '--limit') ?? undefined,
    targetLang: typeof args.targetLang === 'string' ? args.targetLang : undefined,
    domainPack: typeof args.domainPack === 'string' ? args.domainPack : undefined
  }).then((summary) => {
    const outPayload = {
      ok: true,
      manifestModels: summary.manifestCheck.totalModels,
      missingFiles: summary.manifestCheck.missingFiles.length,
      repoDbCheck: summary.repoDbCheck,
      corpusDbCheck: summary.corpusDbCheck,
      configDbCheck: summary.configDbCheck,
      replay: {
        replayedModels: summary.replay.replayedModels,
        ok: summary.replay.ok,
        err: summary.replay.err,
        redWarnings: summary.replay.redWarnings,
        warnings: summary.replay.warnings,
        s2MixedColonCount: summary.replay.s2MixedColonCount,
        totalUntranslated: summary.replay.totalUntranslated,
        topReviewTypes: summary.replay.reviewBreakdown.slice(0, 12),
        topUntranslatedPhrases: summary.replay.topUntranslatedPhrases.slice(0, 10),
        failModels: summary.replay.failModels
      },
      reportPath: summary.paths.reportPath
    };
    console.log(JSON.stringify(outPayload, null, 2));

    if (summary.manifestCheck.missingFiles.length > 0) {
      console.error(`[CORPUS_MONITOR_FAIL] Missing manifest files: ${summary.manifestCheck.missingFiles.length}`);
      process.exit(1);
    }
    if (maxErr !== null && summary.replay.err > maxErr) {
      console.error(`[CORPUS_MONITOR_FAIL] err=${summary.replay.err} exceeds --maxErrorModels=${maxErr}`);
      process.exit(1);
    }
    if (maxRed !== null && summary.replay.redWarnings > maxRed) {
      console.error(`[CORPUS_MONITOR_FAIL] redWarnings=${summary.replay.redWarnings} exceeds --maxRedWarnings=${maxRed}`);
      process.exit(1);
    }
    if (maxMixed !== null && summary.replay.s2MixedColonCount > maxMixed) {
      console.error(`[CORPUS_MONITOR_FAIL] s2MixedColonCount=${summary.replay.s2MixedColonCount} exceeds --maxMixedColons=${maxMixed}`);
      process.exit(1);
    }
  }).catch((e) => {
    console.error('[CORPUS_MONITOR_ERROR]', e?.stack || e?.message || e);
    process.exit(1);
  });
}
