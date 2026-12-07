#!/usr/bin/env node
/**
 * 确定性重打包 MSDS_Studio_Agent_Standard_Kit_v3.0.zip (SSOT Sync & SHA-256 Parity)
 *
 * 1. 自动同步最新 skill 文件（msds-studio、msds-production-sop、context2-content-classification）进 Kit 目录；
 * 2. 排除瞬态 output/ 与 temp_sessions/，将完整 Kit 目录打包至 output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip；
 * 3. 反向解包逐文件校验 ZIP 内 SHA-256 与源文件 100% 一致，确保零漂移。
 */

import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import JSZip from '../web/node_modules/jszip/lib/index.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '..');
const KIT_DIR = path.join(REPO_ROOT, '体系交接文档', 'MSDS_Studio_Agent_Test_Kit');
const OUT_ZIP = path.join(REPO_ROOT, 'output', 'MSDS_Studio_Agent_Standard_Kit_v3.0.zip');

const EXCLUDED_TOP_DIRS = new Set(['output', 'temp_sessions', '.git', 'node_modules']);

function sha256(buf) {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function syncSkillsIntoKit() {
  // 1. Sync context2-content-classification/SKILL.md into Kit/skill/
  const c2Src = path.join(REPO_ROOT, '.agents', 'skills', 'context2-content-classification', 'SKILL.md');
  const c2Dst = path.join(KIT_DIR, 'skill', 'context2-content-classification', 'SKILL.md');
  if (fs.existsSync(c2Src)) {
    fs.mkdirSync(path.dirname(c2Dst), { recursive: true });
    fs.copyFileSync(c2Src, c2Dst);
  }
  // 2. Sync Kit/skill/SKILL.md -> .agents/skills/msds-studio/SKILL.md
  const studioKit = path.join(KIT_DIR, 'skill', 'SKILL.md');
  const studioRepo = path.join(REPO_ROOT, '.agents', 'skills', 'msds-studio', 'SKILL.md');
  if (fs.existsSync(studioKit)) {
    fs.mkdirSync(path.dirname(studioRepo), { recursive: true });
    fs.copyFileSync(studioKit, studioRepo);
  }
  // 3. Sync Kit/skill/msds-production-sop/SKILL.md -> .agents/skills/msds-production-sop/SKILL.md
  const sopKit = path.join(KIT_DIR, 'skill', 'msds-production-sop', 'SKILL.md');
  const sopRepo = path.join(REPO_ROOT, '.agents', 'skills', 'msds-production-sop', 'SKILL.md');
  if (fs.existsSync(sopKit)) {
    fs.mkdirSync(path.dirname(sopRepo), { recursive: true });
    fs.copyFileSync(sopKit, sopRepo);
  }
}

function collectFiles(rootDir, relPrefix = '') {
  const results = [];
  for (const entry of fs.readdirSync(rootDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    if (!relPrefix && EXCLUDED_TOP_DIRS.has(entry.name)) continue;
    if (entry.name.startsWith('~$')) continue;
    const abs = path.join(rootDir, entry.name);
    const rel = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      results.push(...collectFiles(abs, rel));
    } else if (entry.isFile()) {
      results.push({ abs, rel });
    }
  }
  return results;
}

async function main() {
  syncSkillsIntoKit();
  const files = collectFiles(KIT_DIR);
  const zip = new JSZip();
  const expectedHashes = new Map();

  for (const { abs, rel } of files) {
    const buf = fs.readFileSync(abs);
    zip.file(rel, buf);
    expectedHashes.set(rel, sha256(buf));
  }

  fs.mkdirSync(path.dirname(OUT_ZIP), { recursive: true });
  const zipBuf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', compressionOptions: { level: 9 } });
  fs.writeFileSync(OUT_ZIP, zipBuf);

  // Reverse SHA-256 verification
  const reopened = await JSZip.loadAsync(fs.readFileSync(OUT_ZIP));
  for (const [rel, expHash] of expectedHashes.entries()) {
    const entry = reopened.file(rel);
    if (!entry) throw new Error(`[KIT_PACK_MISSING] ZIP 缺失文件: ${rel}`);
    const actualHash = sha256(await entry.async('nodebuffer'));
    if (actualHash !== expHash) throw new Error(`[KIT_PACK_HASH_MISMATCH] ${rel}`);
  }

  console.log(`✅ [KIT_PACK_OK] ${OUT_ZIP}`);
  console.log(`   • Files: ${files.length} | Size: ${zipBuf.length} bytes | SHA-256: ${sha256(zipBuf).slice(0, 16)}`);
  for (const { rel } of files) {
    console.log(`   - ${rel}`);
  }
}

main().catch((err) => {
  console.error('❌ [KIT_PACK_FAILED]', err?.message || err);
  process.exit(1);
});
