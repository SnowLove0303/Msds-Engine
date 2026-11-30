/**
 * run_corpus_regression.mjs
 *
 * 一键跨型号回归门禁：
 * 对 msds_optimization_corpus.db 中所有 ACCEPTED 标本重新运行 recognizeSourceDocx + governContext2，
 * 并与 frozen_contracts（已验收正确项冻结契约）及基线分类快照逐条比对，防止“修新坏旧 / 误改历史正确项”。
 */

import { JSDOM } from 'jsdom';
if (!globalThis.DOMParser || !globalThis.XMLSerializer) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.DOMParser = dom.window.DOMParser;
  globalThis.XMLSerializer = dom.window.XMLSerializer;
}

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { recognizeSourceDocx } from '../src/recognition-engine.js';
import { buildStructuredContext2 } from '../src/context-governor.js';
import { getCorpusDb, recordRegressionRun } from '../src/optimization-corpus-db.js';

function ensureDocxPath(inputPath) {
  if (!inputPath.toLowerCase().endsWith('.doc')) return { docxPath: inputPath, cleanup: null };
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-reg-doc-'));
  const baseName = path.basename(inputPath, path.extname(inputPath));
  const outDocx = path.join(tmpDir, `${baseName}.docx`);
  const psScript = `
    $word = New-Object -ComObject Word.Application
    $word.Visible = $false
    $word.DisplayAlerts = 0
    $doc = $word.Documents.Open('${inputPath.replace(/'/g, "''")}', $false, $true)
    $doc.SaveAs([ref]'${outDocx.replace(/'/g, "''")}', [ref]16)
    $doc.Close($false)
    $word.Quit()
  `;
  try {
    execFileSync('powershell', ['-NoProfile', '-Command', psScript], { stdio: 'pipe', timeout: 60000 });
  } catch {
    execFileSync('soffice', ['--headless', '--convert-to', 'docx', '--outdir', tmpDir, inputPath], { stdio: 'pipe', timeout: 60000 });
  }
  return {
    docxPath: outDocx,
    cleanup: () => fs.rmSync(tmpDir, { recursive: true, force: true })
  };
}

function evaluateContract(contract, c2) {
  const exp = JSON.parse(contract.expected_json || '{}');
  const secItems = c2.sections?.[contract.section_number]?.items || [];
  const flatItems = secItems.flatMap(it => (Array.isArray(it.lines) && it.lines.length > 0 ? [it, ...it.lines] : [it]));
  const secText = flatItems.map(it => `${it.labelCn || ''}\n${it.valueCn || ''}\n${it.textCn || ''}`).join('\n');

  switch (contract.assertion_type) {
    case 'S2_ROLE_EXISTS': {
      const re = new RegExp(exp.pattern, 'i');
      const ok = flatItems.some(it => it.role === exp.role && re.test(`${it.labelCn || ''} ${it.textCn || ''}`));
      return { ok, detail: ok ? '匹配' : `未找到 role=${exp.role} 且匹配 /${exp.pattern}/` };
    }
    case 'NO_PATTERN_IN_C2': {
      const re = new RegExp(exp.pattern, 'i');
      const ok = !re.test(secText);
      return { ok, detail: ok ? '无违规残留' : `检出禁止模式 /${exp.pattern}/` };
    }
    case 'MIN_ROLE_GRID_COUNT': {
      const count = secItems.filter(it => it.role === exp.role && it.placement?.gridType === exp.gridType).length;
      const ok = count >= exp.minCount;
      return { ok, detail: `实测 ${count} 条 (要求 >= ${exp.minCount})` };
    }
    case 'MIN_ROLE_COUNT': {
      const count = secItems.filter(it => it.role === exp.role).length;
      const ok = count >= exp.minCount;
      return { ok, detail: `实测 ${count} 条 (要求 >= ${exp.minCount})` };
    }
    case 'C2_TEXT_CONTAINS': {
      const re = new RegExp(exp.pattern, 'i');
      const ok = re.test(secText);
      return { ok, detail: ok ? '命中' : `缺失 /${exp.pattern}/` };
    }
    default:
      return { ok: true, detail: '跳过未知断言类型' };
  }
}

async function main() {
  const db = getCorpusDb();
  const specimens = db.prepare(`SELECT * FROM specimens WHERE status = 'ACCEPTED' ORDER BY category_code, model_code`).all();
  if (specimens.length === 0) {
    console.error('❌ 标本库为空，请先运行 capture_optimization_specimen.mjs --seed-defaults');
    process.exit(1);
  }

  console.log(`========================================================================`);
  console.log(`  MSDS-Engine 黄金标本全库回归门禁 (共 ${specimens.length} 个标杆型号)`);
  console.log(`========================================================================`);

  let passed = 0;
  let failed = 0;
  const details = [];

  for (const sp of specimens) {
    const contracts = db.prepare(`SELECT * FROM frozen_contracts WHERE model_code = ? AND is_active = 1`).all(sp.model_code);
    const { docxPath, cleanup } = ensureDocxPath(sp.source_path);
    try {
      const c1 = await recognizeSourceDocx(docxPath);
      const c2 = buildStructuredContext2(c1, { modelCode: sp.model_code });
      const failures = [];

      for (const ctr of contracts) {
        const res = evaluateContract(ctr, c2);
        if (!res.ok) {
          failures.push(`${ctr.contract_id} (${ctr.rule_key}): ${res.detail}`);
        }
      }

      if (failures.length === 0) {
        passed++;
        console.log(`  ✅ [PASS] ${sp.model_code.padEnd(10)} (${sp.category_code}) | 冻结契约 ${contracts.length}/${contracts.length}`);
        details.push({ model_code: sp.model_code, status: 'PASS', contracts: contracts.length });
      } else {
        failed++;
        console.log(`  ❌ [FAIL] ${sp.model_code.padEnd(10)} (${sp.category_code}) | ${failures.join('; ')}`);
        details.push({ model_code: sp.model_code, status: 'FAIL', failures });
      }
    } finally {
      if (cleanup) cleanup();
    }
  }

  recordRegressionRun(db, {
    run_id: `REG-${Date.now()}`,
    total_specimens: specimens.length,
    passed_count: passed,
    failed_count: failed,
    details
  });

  console.log(`\n回归结果: 通过 ${passed} / 失败 ${failed} (总计 ${specimens.length})`);
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('❌ 回归执行异常:', err);
  process.exit(1);
});
