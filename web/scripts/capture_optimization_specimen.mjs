/**
 * capture_optimization_specimen.mjs
 *
 * 采集三层全链路快照写入 web/data/msds_optimization_corpus.db:
 *   1. raw_source_snapshots: 直接解析源 .docx XML (绕过 recognition-engine.js)
 *   2. recognition_snapshots: Context 1 识别 + Context 2 分类明细 (重点沉淀 S2/S8/S11 role/gridType/indentDxa)
 *   3. output_topology_snapshots: 产出 CN/EN DOCX 拓扑参数 (行高/列宽/缩进/加粗)
 *
 * 用法:
 *   node web/scripts/capture_optimization_specimen.mjs --seed-defaults
 *   node web/scripts/capture_optimization_specimen.mjs --model=PA-4840 --category="02-4 水溶性丙烯酸树脂 PA" --source="..." --cn="..." --en="..."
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
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import JSZip from 'jszip';
import { recognizeSourceDocx } from '../src/recognition-engine.js';
import { buildStructuredContext2 } from '../src/context-governor.js';
import {
  getCorpusDb,
  upsertSpecimen,
  saveRawSourceSnapshot,
  saveRecognitionSnapshot,
  saveOutputTopologySnapshot,
  upsertFrozenContract,
  upsertDefectIncident,
  upsertCanonicalVariantRule
} from '../src/optimization-corpus-db.js';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const TRAIN_ROOT = 'F:\\App Location\\Guanzhi Tong\\Skill\\MSDS-Engine\\算法训练材料';

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function ensureDocxPath(inputPath) {
  if (!inputPath.toLowerCase().endsWith('.doc')) return { docxPath: inputPath, cleanup: null };
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-corpus-doc-'));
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

/**
 * 直接解析原始 DOCX XML (绝对不经过 recognition-engine.js)
 */
async function extractRawDocxXmlSnapshot(docxPath) {
  const buf = fs.readFileSync(docxPath);
  const zip = await JSZip.loadAsync(buf);
  const xmlText = await zip.file('word/document.xml').async('string');
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const tables = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));

  const sectionsRaw = tables.map((tbl, tIdx) => {
    const trs = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
    const rows = trs.map((tr, rIdx) => {
      const trPr = tr.getElementsByTagNameNS(W_NS, 'trPr')[0];
      const trH = trPr?.getElementsByTagNameNS(W_NS, 'trHeight')[0];
      const trHeightVal = trH ? (trH.getAttributeNS(W_NS, 'val') || trH.getAttribute('w:val') || null) : null;
      const trHeightRule = trH ? (trH.getAttributeNS(W_NS, 'hRule') || trH.getAttribute('w:hRule') || null) : null;

      const tcs = Array.from(tr.getElementsByTagNameNS(W_NS, 'tc'));
      const cells = tcs.map((tc, cIdx) => {
        const tcPr = tc.getElementsByTagNameNS(W_NS, 'tcPr')[0];
        const tcW = tcPr?.getElementsByTagNameNS(W_NS, 'tcW')[0];
        const widthDxa = tcW ? Number(tcW.getAttributeNS(W_NS, 'w') || tcW.getAttribute('w:w') || 0) : null;
        const gs = tcPr?.getElementsByTagNameNS(W_NS, 'gridSpan')[0];
        const gridSpan = gs ? Number(gs.getAttributeNS(W_NS, 'val') || gs.getAttribute('w:val') || 1) : 1;
        const vm = tcPr?.getElementsByTagNameNS(W_NS, 'vMerge')[0];
        const vMerge = vm ? (vm.getAttributeNS(W_NS, 'val') || vm.getAttribute('w:val') || 'continue') : null;

        const ps = Array.from(tc.getElementsByTagNameNS(W_NS, 'p'));
        const paragraphs = ps.map((p) => {
          const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
          const ind = pPr?.getElementsByTagNameNS(W_NS, 'ind')[0];
          const leftDxa = ind ? (ind.getAttributeNS(W_NS, 'left') || ind.getAttribute('w:left') || null) : null;
          const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
          const hasBold = runs.some(r => Boolean(r.getElementsByTagNameNS(W_NS, 'b')[0]));
          const drawingCount = p.getElementsByTagNameNS(W_NS, 'drawing').length;
          const text = Array.from(p.getElementsByTagNameNS(W_NS, 't')).map(t => t.textContent || '').join('');
          return { text, leftDxa, hasBold, drawingCount };
        });

        return {
          colIndex: cIdx,
          widthDxa,
          gridSpan,
          vMerge,
          rawText: paragraphs.map(p => p.text).join('\n'),
          paragraphs
        };
      });

      return {
        rowIndex: rIdx,
        cellCount: cells.length,
        trHeightVal,
        trHeightRule,
        cells
      };
    });
    return { tableIndex: tIdx, rowCount: rows.length, rows };
  });

  return { tables_count: tables.length, sections_raw: sectionsRaw };
}

/**
 * 提取产出 DOCX 的拓扑参数与再识别结果
 */
async function extractOutputTopology(docxPath) {
  const raw = await extractRawDocxXmlSnapshot(docxPath);
  const recog = await recognizeSourceDocx(docxPath);
  const sectionMetrics = {};
  const topologyParams = {};

  for (const tbl of raw.sections_raw) {
    const firstText = (tbl.rows[0]?.cells?.[0]?.rawText || '').trim();
    const m = firstText.match(/^(\d{1,2})\b/);
    const secNum = m ? Number(m[1]) : (tbl.tableIndex + 1);
    const colWidths = tbl.rows.map(r => r.cells.map(c => c.widthDxa));
    const rowHeights = tbl.rows.map(r => ({ row: r.rowIndex, val: r.trHeightVal, rule: r.trHeightRule, cols: r.cellCount }));
    const indents = tbl.rows.slice(1).flatMap(r => r.cells.flatMap(c => c.paragraphs.filter(p => p.text.trim()).map(p => ({ row: r.rowIndex, col: c.colIndex, left: p.leftDxa || '0', bold: p.hasBold, text: p.text.trim().slice(0, 24) }))));
    sectionMetrics[secNum] = {
      rowCount: tbl.rowCount,
      recogRows: recog.sections?.[secNum]?.rowsCount || 0
    };
    topologyParams[secNum] = { colWidths, rowHeights, indents };
  }

  return {
    output_sha256: sha256File(docxPath),
    tables_count: raw.tables_count,
    section_metrics: sectionMetrics,
    topology_params: topologyParams
  };
}

export async function captureSpecimen(db, { model_code, category_code, source_path, cn_output_path, en_output_path, feature_tags = [], notes = '' }) {
  if (!fs.existsSync(source_path)) {
    throw new Error(`源文件不存在: ${source_path}`);
  }
  const { docxPath, cleanup } = ensureDocxPath(source_path);
  try {
    const source_sha256 = sha256File(source_path);
    const rawSnap = await extractRawDocxXmlSnapshot(docxPath);
    const context1 = await recognizeSourceDocx(docxPath);
    const context2 = buildStructuredContext2(context1, { modelCode: model_code });

    upsertSpecimen(db, {
      model_code,
      category_code,
      source_path,
      cn_output_path,
      en_output_path,
      feature_tags,
      notes
    });

    saveRawSourceSnapshot(db, {
      model_code,
      source_sha256,
      tables_count: rawSnap.tables_count,
      sections_raw: rawSnap.sections_raw
    });

    const c2ItemsBySec = {};
    for (let s = 1; s <= 16; s++) {
      c2ItemsBySec[s] = (context2.sections?.[s]?.items || []).map(it => ({
        rowIndex: it.rowIndex,
        role: it.role,
        seq: it.seq || null,
        gridType: it.placement?.gridType || null,
        colSpan: it.placement?.colSpan || null,
        indentDxa: it.indentDxa ?? null,
        labelCn: it.labelCn || null,
        valueCn: (it.valueCn || it.textCn || '').slice(0, 120)
      }));
    }

    saveRecognitionSnapshot(db, {
      model_code,
      is_hazardous: Boolean(context1.ghs?.isHazardous),
      context1_summary: {
        modelCode: context1.modelCode,
        isHazardous: Boolean(context1.ghs?.isHazardous),
        sectionsCount: Object.keys(context1.sections || {}).length,
        s11Paradigm: context1.toxicology?.paradigm || null
      },
      context2_items: c2ItemsBySec,
      s2_classification: c2ItemsBySec[2] || [],
      s8_classification: c2ItemsBySec[8] || [],
      s11_classification: c2ItemsBySec[11] || []
    });

    if (cn_output_path && fs.existsSync(cn_output_path)) {
      const cnTopo = await extractOutputTopology(cn_output_path);
      saveOutputTopologySnapshot(db, { model_code, variant: 'CN_GUANZHI', ...cnTopo });
    }
    if (en_output_path && fs.existsSync(en_output_path)) {
      const enTopo = await extractOutputTopology(en_output_path);
      saveOutputTopologySnapshot(db, { model_code, variant: 'EN_GUANZHI', ...enTopo });
    }
  } finally {
    if (cleanup) cleanup();
  }
}

function seedContractsRulesAndIncidents(db) {
  const rules = [
    {
      rule_id: 'RULE-S2-CHS-TO-GHS',
      section_number: 2,
      rule_group: 'NORMALIZATION',
      canonical_value: 'GHS',
      variants: ['CHS危险性类别', 'CHS分类', 'CHS标签', 'CHS象形图'],
      description: '源文 2.2 标签要素下常见笔误 CHS 必须归一化为 GHS'
    },
    {
      rule_id: 'RULE-S2-L2-LABELS',
      section_number: 2,
      rule_group: 'S2_CLASSIFICATION',
      canonical_value: 'L2_LABEL',
      variants: ['GHS危险性类别', 'GHS分类', 'GHS象形图', '警告词', '信号词', '物理化学危险', '健康危害', '环境危害', '请注意以下物质', '危害性说明', '防范说明'],
      description: 'Section 2 二级子标签权威集合（引擎与审计共用）'
    },
    {
      rule_id: 'RULE-S8-OEL-HEADERS',
      section_number: 8,
      rule_group: 'OEL_TABLE',
      canonical_value: 'Substance|Basis|Type|Value',
      variants: ['物质|依据|类型|数值', '物质|标准来源|类型|数值', 'Substance|Source|Type|Value'],
      description: 'Section 8.2 嵌套 4 列 OEL 表格表头变体集合'
    },
    {
      rule_id: 'RULE-S11-SUB-ATTRS',
      section_number: 11,
      rule_group: 'S11_ENDPOINT_SPLIT',
      canonical_value: 'S11_SUB_ATTR',
      variants: ['NOAEL', 'LOAEL', '染毒途径', '染毒频次', '剂量水平', '试验周期', '对产品的研究', '对类似产品', '有经皮吸收'],
      description: 'Section 11 端点内子属性行，严禁误判为独立化学物质名称'
    }
  ];
  for (const r of rules) upsertCanonicalVariantRule(db, r);

  const incidents = [
    {
      incident_id: 'INC-20261127-PU202C-S2',
      model_code: 'PU-202C',
      error_code: 'ERR-CLS-001',
      section_number: 2,
      symptom: '2.3 其他危险：无适用资料 被归类为 EXPLANATION 而非 PARENT_HEADER',
      root_cause: 'Context 2 S2 分行正则未将带内联值的 2.3 其他危险 识别为父级标签',
      fix_ref: 'web/src/context-governor.js#L1127',
      regression_contract_id: 'CTR-PU202C-S2-PARENT'
    },
    {
      incident_id: 'INC-20261127-PA4840-S11',
      model_code: 'PA-4840',
      error_code: 'ERR-CLS-002',
      section_number: 11,
      symptom: 'Section 11 被压成 70 行单一通栏单元格，未按 2 列分列',
      root_cause: 'S11_SUB_LINE_RE 遗漏 NOAEL/染毒/剂量等属性行，误计为多物质触发 hasMultiSubstanceBlock',
      fix_ref: 'web/src/context-governor.js#L1261-L1297',
      regression_contract_id: 'CTR-PA4840-S11-2COL'
    },
    {
      incident_id: 'INC-20261127-PA4840-CHS',
      model_code: 'PA-4840',
      error_code: 'ERR-SYM-001',
      section_number: 2,
      symptom: '2.2 标签要素下残留源文笔误 CHS危险性类别:',
      root_cause: 'Context 2 归一化管道与机械审计缺少 CHS -> GHS 规则与阻断门禁',
      fix_ref: 'web/src/context-governor.js#L459',
      regression_contract_id: 'CTR-PA4840-S2-NO-CHS'
    },
    {
      incident_id: 'INC-20261127-PA4910-S8',
      model_code: 'PA-4910',
      error_code: 'ERR-CLS-003',
      section_number: 8,
      symptom: '8.2 控制参数下嵌套 4 列 OEL 表未拆解，且拆解后 丙二醇甲醚 行折行撑高',
      root_cause: 'context-governor.js 仅匹配 依据 表头，且 S8.2 4 列宽未向 数值 列倾斜',
      fix_ref: 'web/src/context-governor.js#L1637 & template-editor.js#L1878',
      regression_contract_id: 'CTR-PA4910-S8-OEL4'
    },
    {
      incident_id: 'INC-20261127-PA4902-S2',
      model_code: 'PA-4902',
      error_code: 'ERR-CLS-004',
      section_number: 2,
      symptom: '物理化学危险/健康危害/请注意以下物质 及 Label elements: None 缩进判定冲突',
      root_cause: '审计脚本 isL2Label/isParentHeader 与引擎分类口径未对齐',
      fix_ref: 'web/scripts/run_master_msds_audit.mjs#L684-L685',
      regression_contract_id: 'CTR-PA4902-S2-SALT'
    }
  ];
  for (const inc of incidents) upsertDefectIncident(db, inc);

  const contracts = [
    {
      contract_id: 'CTR-PU202C-S2-PARENT',
      model_code: 'PU-202C',
      section_number: 2,
      rule_key: 'S2_HAS_2_3_PARENT',
      assertion_type: 'S2_ROLE_EXISTS',
      expected: { role: 'PARENT_HEADER', pattern: '2\\.3' },
      reason: 'PU-202C 2.3 其他危险 必须保持 PARENT_HEADER 归类'
    },
    {
      contract_id: 'CTR-PU202C-MODEL-NO-DEGREE',
      model_code: 'PU-202C',
      section_number: 1,
      rule_key: 'NO_DEGREE_IN_MODEL',
      assertion_type: 'NO_PATTERN_IN_C2',
      expected: { pattern: '202\\s*°C' },
      reason: '型号 PU-202C 绝不能被摄氏度正则误转为 PU-202 °C'
    },
    {
      contract_id: 'CTR-PA4840-S11-2COL',
      model_code: 'PA-4840',
      section_number: 11,
      rule_key: 'S11_MIN_2COL_COUNT',
      assertion_type: 'MIN_ROLE_GRID_COUNT',
      expected: { role: 'SEQ_LABEL', gridType: '2_COL_KV', minCount: 15 },
      reason: 'PA-4840 Section 11 必须按标准 2 列 KV 分列（11.1~11.17），严禁退化为单一通栏'
    },
    {
      contract_id: 'CTR-PA4840-S2-NO-CHS',
      model_code: 'PA-4840',
      section_number: 2,
      rule_key: 'S2_NO_CHS_TYPO',
      assertion_type: 'NO_PATTERN_IN_C2',
      expected: { pattern: '\\bCHS\\s*(?:危险性|分类)' },
      reason: 'PA-4840 Section 2.2 必须已纠正 CHS 为 GHS'
    },
    {
      contract_id: 'CTR-PA4910-S8-OEL4',
      model_code: 'PA-4910',
      section_number: 8,
      rule_key: 'S8_OEL_4COL_ROWS',
      assertion_type: 'MIN_ROLE_COUNT',
      expected: { role: 'OEL_ROW', minCount: 4 },
      reason: 'PA-4910 Section 8.2 必须结构化拆解为 4 条 OEL_ROW'
    },
    {
      contract_id: 'CTR-PA4902-S2-SALT',
      model_code: 'PA-4902',
      section_number: 2,
      rule_key: 'S2_SALT_EXEMPTION',
      assertion_type: 'C2_TEXT_CONTAINS',
      expected: { pattern: '请注意以下物质' },
      reason: 'PA-4902 成盐豁免附注必须完整保留在 Section 2'
    },
    {
      contract_id: 'CTR-PA4862-S2-NONHAZ',
      model_code: 'PA-4862',
      section_number: 2,
      rule_key: 'S2_NONHAZ_CLASS',
      assertion_type: 'C2_TEXT_CONTAINS',
      expected: { pattern: '不属于危险物' },
      reason: 'PA-4862 非危品分类必须保留'
    }
  ];
  for (const c of contracts) {
    const exists = db.prepare(`SELECT 1 FROM specimens WHERE model_code = ?`).get(c.model_code);
    if (exists) upsertFrozenContract(db, c);
  }
}

function findDefaultSpecimens() {
  const candidates = [
    { cat: '01-1 单组份水性聚氨酯树脂 PU', srcCat: '01-1 单组份水性聚氨酯树脂 PU', model: 'PU-202C', tags: ['NON_HAZ', 'S2_2_3', 'S11_2COL', 'S11_VMERGE'] },
    { cat: '02-1 单组份水性丙烯酸乳液 PA', srcCat: '02-1 单组份水性丙烯酸乳液 PA', model: 'PA-4862', tags: ['NON_HAZ', 'S2_GHS_CLASS', 'S11_2COL'] },
    { cat: '02-1 单组份水性丙烯酸乳液 PA', srcCat: '02-1 单组份水性丙烯酸乳液 PA', model: 'PA-4864', tags: ['NON_HAZ', 'S2_GHS_CLASS', 'S11_2COL'] },
    { cat: '02-4 水溶性丙烯酸树脂 PA', srcCat: '02-4 水溶性丙烯酸树脂 PA', model: 'PA-4840', tags: ['HAZ_H412', 'S2_CHS_FIX', 'S11_17_ENDPOINTS'] },
    { cat: '02-4 水溶性丙烯酸树脂 PA', srcCat: '02-4 水溶性丙烯酸树脂 PA', model: 'PA-4902', tags: ['NON_HAZ', 'S2_SALT_EXEMPT', 'S11_TOX_LABEL'] },
    { cat: '02-4 水溶性丙烯酸树脂 PA', srcCat: '02-4 水溶性丙烯酸树脂 PA', model: 'PA-4910', tags: ['HAZ_FLAM', 'S8_OEL_4COL', 'S8_WIDTH_BALANCED'] },
    { cat: '02-4 水溶性丙烯酸树脂 PA', srcCat: '02-4 水溶性丙烯酸树脂 PA', model: 'PA-4913', tags: ['HAZ_FLAM', 'S3_DMC', 'S11_2COL'] },
    { cat: '02-4 水溶性丙烯酸树脂 PA', srcCat: '02-4 水溶性丙烯酸树脂 PA', model: 'PA-4914', tags: ['HAZ_FLAM', 'S8_OEL_4COL'] },
    { cat: '02-2 水性羟基丙烯酸乳液 PA', srcCat: '02-2 水性羟基丙烯酸乳液 PA', model: 'PA-4800', tags: ['BENCHMARK_02_2'] },
    { cat: '01-2 双组份水性聚氨酯树脂 PU', srcCat: '01-2 双组份水性聚氨酯树脂 PU', model: 'PU-608', tags: ['BENCHMARK_01_2'] }
  ];

  const resolved = [];
  for (const c of candidates) {
    const srcFolder = path.join(TRAIN_ROOT, '源文件材料', c.srcCat, c.model);
    const outWordDir = path.join(TRAIN_ROOT, 'TDS MSDS 重写版', 'Word', c.cat, c.model);
    if (!fs.existsSync(srcFolder)) continue;
    const files = fs.readdirSync(srcFolder);
    const srcFile = files.find(f => /msds.*cn/i.test(f) && /\.(docx|doc)$/i.test(f) && !/留存/.test(f))
      || files.find(f => /msds.*cn/i.test(f) && /\.(docx|doc)$/i.test(f));
    if (!srcFile) continue;

    const cnOut = fs.existsSync(outWordDir)
      ? (fs.readdirSync(outWordDir).find(f => /msds_CN.*冠志\.docx$/i.test(f)) || '')
      : '';
    const enOut = fs.existsSync(outWordDir)
      ? (fs.readdirSync(outWordDir).find(f => /msds_EN.*Guanzhi\.docx$/i.test(f)) || '')
      : '';

    resolved.push({
      model_code: c.model,
      category_code: c.cat,
      source_path: path.join(srcFolder, srcFile),
      cn_output_path: cnOut ? path.join(outWordDir, cnOut) : '',
      en_output_path: enOut ? path.join(outWordDir, enOut) : '',
      feature_tags: c.tags
    });
  }
  return resolved;
}

async function main() {
  const args = process.argv.slice(2);
  const db = getCorpusDb();

  if (args.includes('--seed-defaults')) {
    const list = findDefaultSpecimens();
    console.log(`发现 ${list.length} 个标杆型号，开始采集三层快照...`);
    for (const item of list) {
      await captureSpecimen(db, item);
      console.log(`  ✅ 已入库: ${item.model_code} (${item.category_code})`);
    }
    seedContractsRulesAndIncidents(db);
    console.log('✅ 已同步写入 frozen_contracts、defect_incidents 与 canonical_variant_rules。');
    return;
  }

  const getArg = (name) => {
    const hit = args.find(a => a.startsWith(`--${name}=`));
    return hit ? hit.slice(name.length + 3) : '';
  };
  const model_code = getArg('model');
  const category_code = getArg('category') || 'CUSTOM';
  const source_path = getArg('source');
  if (!model_code || !source_path) {
    console.error('用法: --seed-defaults 或 --model=XXX --source=PATH [--category=...] [--cn=...] [--en=...]');
    process.exit(1);
  }
  await captureSpecimen(db, {
    model_code,
    category_code,
    source_path,
    cn_output_path: getArg('cn'),
    en_output_path: getArg('en')
  });
  console.log(`✅ 标本 ${model_code} 已采集入库。`);
}

import { fileURLToPath } from 'node:url';
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error('❌ 采集失败:', err);
    process.exit(1);
  });
}
