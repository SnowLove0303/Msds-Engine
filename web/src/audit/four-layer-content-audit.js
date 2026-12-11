import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import JSZip from 'jszip';
import { recognizeDocumentUniversal } from '../recognition-engine.js';
import { inspectPdfRenderingMetrics } from './pdf-metrics.js';

async function countDocxMediaFiles(docxPath) {
  if (!docxPath || !fs.existsSync(docxPath) || !/\.docx$/i.test(docxPath)) return 0;
  try {
    const zip = await JSZip.loadAsync(fs.readFileSync(docxPath));
    return Object.keys(zip.files).filter((k) => /^word\/media\//i.test(k) && !zip.files[k].dir).length;
  } catch (mediaErr) {
    throw new Error(`[CORRUPT_DOCX_ARCHIVE] 无法统计媒体文件 ${docxPath}: ${mediaErr?.message || mediaErr}`);
  }
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_ORACLE_PATH = path.resolve(__dirname, 'legal-invariants-oracle.json');

/**
 * 从任意文本中提取通用结构化事实实体（零业务/品名/CAS硬编码）
 */
export function extractContentEntities(text = '') {
  const str = String(text || '');
  const uniq = (matches) => Array.from(new Set((matches || []).map((s) => s.trim()).filter(Boolean))).sort();
  const casNumbers = uniq(str.match(/\b\d{2,7}-\d{2}-\d\b/g));
  const hCodes = uniq(str.match(/\bH\d{3}[A-Za-z]?\b/g));
  const pCodes = uniq(str.match(/\bP\d{3}(?:\s*\+\s*P\d{3})*\b/g));
  const cjkStr = str.replace(/\[(?:象形图|图片)\]/g, '');
  const cjkMatches = cjkStr.match(/[\u4e00-\u9fff]/g);
  const cjkCharCount = cjkMatches ? cjkMatches.length : 0;
  const totalCharCount = str.replace(/\s+/g, '').length;
  return { casNumbers, hCodes, pCodes, cjkCharCount, totalCharCount };
}

/**
 * 从无损识别结果提取纯文本（第一层/第四层 DOCX 通用视图）
 */
export function extractUniversalDocxPlainText(uni) {
  if (!uni || typeof uni !== 'object') return '';
  const chunks = [];
  for (const h of (uni.headers || [])) {
    if (h?.text) chunks.push(h.text);
  }
  for (const p of (uni.paragraphs || [])) {
    if (p?.text) chunks.push(p.text);
  }
  for (const t of (uni.tables || [])) {
    for (const r of (t.rows || [])) {
      const rowTexts = (r.cells || []).map((c) => String(c?.text || '').trim()).filter(Boolean);
      if (rowTexts.length > 0) chunks.push(rowTexts.join(' | '));
    }
  }
  for (const f of (uni.footers || [])) {
    if (f?.text) chunks.push(f.text);
  }
  return chunks.join('\n');
}

/**
 * 提取 PDF 文本与页数（依赖 poppler-utils 时可用，不可用时安全降级）
 */
export function extractPdfTextAndPages(pdfPath) {
  const metrics = inspectPdfRenderingMetrics(pdfPath);
  if (!metrics.available) {
    return { available: false, pageCount: metrics.pageCount, text: '', entities: extractContentEntities(''), errors: metrics.errors };
  }
  const text = String(metrics.text || '');
  return { available: true, pageCount: metrics.pageCount, text, entities: extractContentEntities(text), errors: metrics.errors };
}

/**
 * 读取 L1 法定白名单 Oracle
 */
export function loadLegalInvariantsOracle(oraclePath = DEFAULT_ORACLE_PATH, { allowMissing = false } = {}) {
  if (!oraclePath || !fs.existsSync(oraclePath)) {
    if (allowMissing === true) return [];
    throw new Error(`[ORACLE_FILE_MISSING] 找不到法定白名单文件: ${oraclePath || '(empty)'}`);
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(oraclePath, 'utf8'));
  } catch (err) {
    throw new Error(`[CORRUPT_ORACLE] 无法解析法定白名单 ${oraclePath}: ${err?.message || err}`);
  }
  if (!parsed || !Array.isArray(parsed.invariants)) {
    throw new Error(`[CORRUPT_ORACLE] 法定白名单 ${oraclePath} 缺少有效的 invariants 数组`);
  }
  return parsed.invariants;
}

/**
 * 检查第三层 Context 2 治理产物概况
 */
export function inspectContext2Artifacts(targetDir, docId = '') {
  if (!targetDir || !fs.existsSync(targetDir)) {
    return { present: false, translationsCount: 0, classificationNodesCount: 0, confirmedCount: 0, redWarningsCount: 0 };
  }
  const files = fs.readdirSync(targetDir);
  const findArtifact = (suffix) => {
    if (docId && files.includes(`${docId}${suffix}`)) return path.join(targetDir, `${docId}${suffix}`);
    const hit = files.find((f) => f.endsWith(suffix));
    return hit ? path.join(targetDir, hit) : null;
  };
  const transPath = findArtifact('_context2_translations.json');
  const classPath = findArtifact('_context2_classification.json');
  const reviewPath = findArtifact('_context2_review.md');

  let translationsCount = 0;
  if (transPath) {
    try {
      const tObj = JSON.parse(fs.readFileSync(transPath, 'utf8'));
      translationsCount = Object.keys(tObj).filter((k) => !k.startsWith('__')).length;
    } catch (transErr) {
      throw new Error(`[CORRUPT_CONTEXT2_ARTIFACT] 无法解析 ${transPath}: ${transErr?.message || transErr}`);
    }
  }
  let classificationNodesCount = 0;
  let confirmedCount = 0;
  let redWarningsCount = 0;
  if (classPath) {
    try {
      const cObj = JSON.parse(fs.readFileSync(classPath, 'utf8'));
      const nodeMap = cObj.unifiedNodes || cObj.sections || {};
      const nodes = Object.values(nodeMap).flat().filter(Boolean);
      classificationNodesCount = nodes.length;
      confirmedCount = nodes.filter((n) => n?.agentReview?.confirmedByAgent === true).length;
      redWarningsCount = Array.isArray(cObj.contentPolicyReviews)
        ? cObj.contentPolicyReviews.filter((r) => r?.severity === 'RED_WARNING').length
        : 0;
    } catch (classErr) {
      throw new Error(`[CORRUPT_CONTEXT2_ARTIFACT] 无法解析 ${classPath}: ${classErr?.message || classErr}`);
    }
  }
  return {
    present: Boolean(transPath || classPath || reviewPath),
    translationsPath: transPath,
    classificationPath: classPath,
    reviewPath,
    translationsCount,
    classificationNodesCount,
    confirmedCount,
    redWarningsCount
  };
}

/**
 * 扫描目标目录下的全部正式交付物（DOCX 与 PDF）
 */
export function discoverDeliverablesInDir(targetDir, modelCode = '') {
  if (!targetDir || !fs.existsSync(targetDir)) return [];
  const entries = fs.readdirSync(targetDir, { withFileTypes: true });
  const allFiles = entries
    .filter((e) => e.isFile() && /\.(?:docx|pdf)$/i.test(e.name) && !e.name.startsWith('~$'))
    .map((e) => path.join(targetDir, e.name))
    .sort();
  if (modelCode) {
    const prefixLower = modelCode.toLowerCase();
    return allFiles.filter((fp) => path.basename(fp).toLowerCase().includes(prefixLower));
  }
  return allFiles;
}

/**
 * 构建四层对照（原生源文件 <-> Context 1 <-> Context 2 <-> 全量最终产出物）量化矩阵
 */
export async function buildFourLayerAuditMatrix({
  sourcePath = '',
  targetDir = '',
  docId = '',
  modelCode = '',
  deliverables = null,
  oraclePath = DEFAULT_ORACLE_PATH,
  domainTerms = null
} = {}) {
  const idShort = domainTerms?.identifierShort || '强标识符';
  const code1Lbl = domainTerms?.primaryCodeLabel || '主编码';
  const code2Lbl = domainTerms?.secondaryCodeLabel || '副编码';
  const effectiveDocId = docId || modelCode || (targetDir ? path.basename(targetDir) : '');
  const resolvedDeliverables = Array.isArray(deliverables) && deliverables.length > 0
    ? deliverables
    : discoverDeliverablesInDir(targetDir, modelCode || effectiveDocId);

  // Layer 1: 不走系统语义识别器的原生源文件直读
  let layer1 = { available: false, text: '', entities: extractContentEntities(''), format: 'unknown', mediaCount: 0 };
  if (sourcePath && fs.existsSync(sourcePath)) {
    if (/\.docx$/i.test(sourcePath)) {
      const uni = await recognizeDocumentUniversal(sourcePath, { io: fs, sourceName: path.basename(sourcePath) });
      const text = extractUniversalDocxPlainText(uni);
      const mediaCount = await countDocxMediaFiles(sourcePath);
      layer1 = { available: true, text, entities: extractContentEntities(text), format: 'docx', tables: uni.tables.length, mediaCount };
    } else if (/\.pdf$/i.test(sourcePath)) {
      const pdfRes = extractPdfTextAndPages(sourcePath);
      layer1 = { available: pdfRes.available, text: pdfRes.text, entities: pdfRes.entities, format: 'pdf', pageCount: pdfRes.pageCount, mediaCount: 0 };
    }
  }

  // Layer 2: Context 1 识别产物概况
  const ctx1MdPath = targetDir && effectiveDocId
    ? path.join(targetDir, `${effectiveDocId}_context1_recognition.md`)
    : null;
  const layer2 = {
    present: Boolean(ctx1MdPath && fs.existsSync(ctx1MdPath)),
    path: ctx1MdPath
  };

  // Layer 3: Context 2 治理产物概况
  const layer3 = inspectContext2Artifacts(targetDir, effectiveDocId);

  // Layer 4: 全量最终交付物（DOCX + PDF）
  const modelNeedle = (modelCode || '').trim();
  const deliverableRows = [];
  for (const fp of resolvedDeliverables) {
    if (!fp || !fs.existsSync(fp)) continue;
    const base = path.basename(fp);
    const sizeBytes = fs.statSync(fp).size;
    const isPdf = /\.pdf$/i.test(base);
    const isNonZh = /_EN_|_JP_|_KR_|_DE_|_FR_|(?:^|[\s_])EN(?:[\s_.]|$)/i.test(base);
    let text = '';
    let entities = extractContentEntities('');
    let extractorStatus = 'OK';
    let pageCount = null;
    let mediaCount = null;
    if (isPdf) {
      const pdfRes = extractPdfTextAndPages(fp);
      text = pdfRes.text;
      entities = pdfRes.entities;
      pageCount = pdfRes.pageCount;
      if (!pdfRes.available) extractorStatus = 'PDF_EXTRACTOR_UNAVAILABLE';
    } else {
      const uni = await recognizeDocumentUniversal(fp, { io: fs, sourceName: base });
      text = extractUniversalDocxPlainText(uni);
      entities = extractContentEntities(text);
      mediaCount = await countDocxMediaFiles(fp);
    }

    const casMissing = layer1.entities.casNumbers.filter((cas) => !entities.casNumbers.includes(cas));
    const modelHit = modelNeedle ? text.includes(modelNeedle) : null;
    const charRatioVsSource = (layer1.entities.totalCharCount > 0 && entities.totalCharCount > 0)
      ? Math.round((entities.totalCharCount / layer1.entities.totalCharCount) * 100)
      : null;
    const mediaMissingRisk = !isPdf && layer1.mediaCount > 0 && mediaCount === 0;

    deliverableRows.push({
      file: base,
      path: fp,
      format: isPdf ? 'PDF' : 'DOCX',
      sizeBytes,
      pageCount,
      mediaCount,
      mediaMissingRisk,
      extractorStatus,
      charCount: entities.totalCharCount,
      charRatioVsSource,
      casFound: entities.casNumbers,
      casMissing,
      hCodesCount: entities.hCodes.length,
      pCodesCount: entities.pCodes.length,
      modelHit,
      cjkCharCount: entities.cjkCharCount,
      cjkLeakageRisk: isNonZh && entities.cjkCharCount > 0
    });
  }

  const invariants = loadLegalInvariantsOracle(oraclePath);
  const md = [];
  md.push(`## 四层对照全景基线与全量交付矩阵 1:1 实体守恒（Task 1 前置量化账本）\n`);
  md.push(`- **第一层（原生源文件直读，绕过 Context 1）**：${layer1.available ? `\`${path.basename(sourcePath)}\` (${layer1.format.toUpperCase()} | 字符=${layer1.entities.totalCharCount} | ${idShort}=${layer1.entities.casNumbers.join(', ') || '无'} | ${code1Lbl}=${layer1.entities.hCodes.length} | ${code2Lbl}=${layer1.entities.pCodes.length})` : '*(未提供或暂不可读)*'}`);
  md.push(`- **第二层（Context 1 识别抽取）**：${layer2.present ? `\`${path.basename(layer2.path)}\` (已生成)` : '*(见下表 Context 1 列或运行时识别结果)*'}`);
  md.push(`- **第三层（Context 2 治理包）**：${layer3.present ? `译文条目=${layer3.translationsCount} | 分类节点=${layer3.classificationNodesCount} (已确认=${layer3.confirmedCount}) | 标红告警=${layer3.redWarningsCount}` : '*(未在目录中发现 Context 2 独立文件)*'}`);
  md.push(`- **第四层（全量最终交付物覆盖）**：共扫描 ${deliverableRows.length} 份交付物（DOCX=${deliverableRows.filter((r) => r.format === 'DOCX').length}，PDF=${deliverableRows.filter((r) => r.format === 'PDF').length}）\n`);

  if (deliverableRows.length > 0) {
    md.push(`| 交付物文件名 | 格式 | 字节数 | 页数 | 媒体数 | 提取字符(比源文) | ${idShort} 守恒差集 | 型号命中 | 非中文 CJK 残留 | 状态 |`);
    md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :--- | :---: | :---: | :---: |`);
    for (const r of deliverableRows) {
      const ratioStr = r.charRatioVsSource !== null ? `${r.charCount} (${r.charRatioVsSource}%)` : `${r.charCount}`;
      const mediaStr = r.mediaCount === null ? '—' : (r.mediaMissingRisk ? `❌ 0 (源=${layer1.mediaCount})` : `${r.mediaCount}`);
      const casStr = r.extractorStatus !== 'OK'
        ? `*(${r.extractorStatus})*`
        : (r.casMissing.length === 0 ? '✅ 0 缺失' : `❌ 缺: ${r.casMissing.join(', ')}`);
      const modelStr = r.modelHit === null ? '—' : (r.extractorStatus !== 'OK' ? '—' : (r.modelHit ? '✅' : '❌ 未命中'));
      const cjkStr = r.extractorStatus !== 'OK' ? '—' : (r.cjkLeakageRisk ? `⚠️ ${r.cjkCharCount}` : `${r.cjkCharCount}`);
      const okFlag = r.extractorStatus !== 'OK'
        ? 'INFO (宿主机缺 pdftotext)'
        : (r.casMissing.length === 0 && r.modelHit !== false && !r.cjkLeakageRisk && !r.mediaMissingRisk ? 'PASS' : '❌ REVIEW');
      md.push(`| \`${r.file}\` | ${r.format} | ${r.sizeBytes} | ${r.pageCount ?? '—'} | ${mediaStr} | ${ratioStr} | ${casStr} | ${modelStr} | ${cjkStr} | ${okFlag} |`);
    }
    md.push('');
  }

  if (invariants.length > 0) {
    md.push(`> **L1 策略层与 L2 通用层允许编排白名单（\`legal-invariants-oracle.json\` 动态加载，共 ${invariants.length} 条）**：`);
    for (const inv of invariants.slice(0, 8)) {
      md.push(`> - \`${inv.id}\` (${inv.section}): ${inv.title}`);
    }
    md.push('');
  }

  return {
    layer1,
    layer2,
    layer3,
    deliverables: deliverableRows,
    invariantsCount: invariants.length,
    matrixMarkdown: md.join('\n')
  };
}

/**
 * 校验任务 1 与任务 3 审计报告是否真实覆盖 targetDir 下全部 DOCX 与 PDF 交付物
 */
export function verifyAuditReportCoverage({ dir, model, deliverables = null } = {}) {
  const actualDeliverables = Array.isArray(deliverables) && deliverables.length > 0
    ? deliverables.map((d) => path.basename(d))
    : discoverDeliverablesInDir(dir, model).map((d) => path.basename(d));

  const contentPath = path.join(dir, `${model}_content_audit_report.md`);
  const topologyPath = path.join(dir, `${model}_topology_audit_report.md`);
  const finalPath = path.join(dir, `${model}_final_audit_report.md`);
  const contentText = fs.existsSync(contentPath) ? fs.readFileSync(contentPath, 'utf8') : '';
  const topologyText = fs.existsSync(topologyPath) ? fs.readFileSync(topologyPath, 'utf8') : '';
  const finalText = fs.existsSync(finalPath) ? fs.readFileSync(finalPath, 'utf8') : '';

  const missingInContentReport = actualDeliverables.filter((name) => !contentText.includes(name));
  const missingInTopologyReport = actualDeliverables.filter((name) => !topologyText.includes(name));
  const missingInFinalReport = actualDeliverables.filter((name) => !finalText.includes(name));

  return {
    ok: missingInContentReport.length === 0 && missingInTopologyReport.length === 0 && missingInFinalReport.length === 0,
    expectedDeliverables: actualDeliverables,
    missingInContentReport,
    missingInTopologyReport,
    missingInFinalReport
  };
}

/**
 * 校验任务 1/2 单项结论与任务 3 终审裁决的一致性（防 FAIL 与 APPROVED_FOR_DELIVERY 矛盾）
 */
export function verifyThreeTaskVerdictConsistency({ dir, model } = {}) {
  const contentPath = path.join(dir, `${model}_content_audit_report.md`);
  const topologyPath = path.join(dir, `${model}_topology_audit_report.md`);
  const finalPath = path.join(dir, `${model}_final_audit_report.md`);
  const contentText = fs.existsSync(contentPath) ? fs.readFileSync(contentPath, 'utf8') : '';
  const topologyText = fs.existsSync(topologyPath) ? fs.readFileSync(topologyPath, 'utf8') : '';
  const finalText = fs.existsSync(finalPath) ? fs.readFileSync(finalPath, 'utf8') : '';

  const hasConclusionFail = (txt) => /(?:单项)?结论[\s`*：:]*FAIL\b/i.test(String(txt || ''));
  const task1Fail = hasConclusionFail(contentText);
  const task2Fail = hasConclusionFail(topologyText);
  const hasApproved = /\bAPPROVED_FOR_DELIVERY\b/.test(finalText);
  const hasBlocked = /\bBLOCKED\b/.test(finalText);
  const finalVerdict = hasBlocked ? 'BLOCKED' : (hasApproved ? 'APPROVED_FOR_DELIVERY' : 'UNKNOWN');

  const errors = [];
  if (hasBlocked && hasApproved) {
    errors.push('任务 3 终审报告同时包含 BLOCKED 与 APPROVED_FOR_DELIVERY 冲突裁决');
  }
  if ((task1Fail || task2Fail) && finalVerdict === 'APPROVED_FOR_DELIVERY') {
    errors.push(
      `终审裁决自相矛盾：${task1Fail ? '任务1(FAIL) ' : ''}${task2Fail ? '任务2(FAIL) ' : ''}未通过，但任务 3 终审报告签发了 APPROVED_FOR_DELIVERY`
    );
  }
  if (finalVerdict === 'UNKNOWN') {
    errors.push('任务 3 终审报告未明确标明最终状态（APPROVED_FOR_DELIVERY 或 BLOCKED）');
  }

  return {
    ok: errors.length === 0,
    task1Fail,
    task2Fail,
    finalVerdict,
    errors
  };
}

/**
 * 计算单个交付物的 SHA-256 十六进制哈希（纯通用内容完整性基线）
 */
export function computeFileSha256(filePath) {
  if (!filePath || !fs.existsSync(filePath)) return null;
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

/**
 * 为一组交付物路径构建含 SHA-256 与时间戳的审计锁清单
 */
export function computeDeliverableSha256Manifest(filePaths = []) {
  const uniquePaths = Array.from(new Set((filePaths || []).filter((p) => typeof p === 'string' && fs.existsSync(p))));
  return uniquePaths.map((p) => {
    const stat = fs.statSync(p);
    return {
      path: p,
      file: path.basename(p),
      sha256: computeFileSha256(p),
      sizeBytes: stat.size,
      mtimeMs: stat.mtimeMs
    };
  });
}

/**
 * 审计真物证据链强校验（零业务硬编码）：
 * 1. 交付物 SHA-256 完整性核验（防静默替换或陈旧产物）；
 * 2. 与 universal_audit_report.json 实测指标交叉防伪（禁 errorCount>0 签发通过、禁 warningCount>0 谎报 0 告警）；
 * 3. 含 PDF 交付物时，核验任务 2 报告包含实测页数/填充率/渲染目检证据（封死仅贴文件名的空壳报告）。
 */
export function verifyAuditEvidenceChain({ dir, model, lock = null } = {}) {
  const errors = [];
  const lockDelivs = Array.isArray(lock?.deliverables) ? lock.deliverables : [];

  for (const entry of lockDelivs) {
    const fp = entry?.path || (entry?.file ? path.join(dir, entry.file) : null);
    if (!fp || !fs.existsSync(fp)) {
      errors.push(`[AUDIT_DELIVERABLE_MISSING] 审计锁记录的交付物已缺失: ${entry?.file || fp}`);
      continue;
    }
    if (entry?.sha256) {
      const actualHash = computeFileSha256(fp);
      if (actualHash !== entry.sha256) {
        errors.push(`[AUDIT_DELIVERABLE_HASH_MISMATCH] 交付物在审计锁签发后发生变更 (${path.basename(fp)})，必须重做全量三任务审计`);
      }
    }
  }

  const contentPath = path.join(dir, `${model}_content_audit_report.md`);
  const topologyPath = path.join(dir, `${model}_topology_audit_report.md`);
  const finalPath = path.join(dir, `${model}_final_audit_report.md`);
  const contentText = fs.existsSync(contentPath) ? fs.readFileSync(contentPath, 'utf8') : '';
  const topologyText = fs.existsSync(topologyPath) ? fs.readFileSync(topologyPath, 'utf8') : '';
  const finalText = fs.existsSync(finalPath) ? fs.readFileSync(finalPath, 'utf8') : '';
  const allReportText = [contentText, topologyText, finalText].join('\n');

  const uniJsonPath = path.join(dir, `${model}_universal_audit_report.json`);
  let machineSummary = null;
  if (!fs.existsSync(uniJsonPath)) {
    errors.push(`[AUDIT_UNIVERSAL_JSON_MISSING] 缺少机器审计报告 ${path.basename(uniJsonPath)}，无法交叉核验误差与告警`);
  } else {
    try {
      const uniData = JSON.parse(fs.readFileSync(uniJsonPath, 'utf8'));
      machineSummary = uniData?.summary || null;
      const errCnt = Number(machineSummary?.errorCount ?? 0);
      const warnCnt = Number(machineSummary?.warningCount ?? 0);
      if (errCnt > 0 && /\bAPPROVED_FOR_DELIVERY\b/.test(finalText)) {
        errors.push(`[AUDIT_APPROVAL_CONTRADICTS_MACHINE_ERRORS] universal_audit_report.json 存在 ${errCnt} 项 ERROR，严禁签发 APPROVED_FOR_DELIVERY`);
      }
      if (warnCnt > 0 && /(?:^|[^\d.])0\s*(?:条|项|个)?\s*(?:告警|警告|warnings?\b)|\bwarningCount\s*[=:]\s*0\b/i.test(allReportText)) {
        errors.push(`[AUDIT_REPORT_HALLUCINATED_ZERO_WARNINGS] 机器报告实测 warningCount=${warnCnt} (>0)，但审计报告谎称 0 告警，必须如实引用机器实测指标`);
      }
    } catch (e) {
      errors.push(`[AUDIT_UNIVERSAL_JSON_CORRUPT] 无法解析 ${path.basename(uniJsonPath)}: ${e?.message || e}`);
    }
  }

  const hasPdfDelivs = lockDelivs.some((d) => /\.pdf$/i.test(String(d?.file || d?.path || '')));
  if (hasPdfDelivs) {
    const hasPdfPhysicalEvidence = /(?:页数|总页数|第\s*\d+\s*页|\d+\s*页|填充率|fill|DPI|PNG|渲染|目检|pymupdf)/i.test(topologyText);
    if (!hasPdfPhysicalEvidence) {
      errors.push('[AUDIT_PDF_PHYSICAL_EVIDENCE_MISSING] 交付物包含 PDF，但任务 2 拓扑/视觉审计报告缺失任何实测 PDF 页数、填充率或渲染目检证据，禁止空壳报告过关');
    }
  }

  return {
    ok: errors.length === 0,
    machineSummary,
    errors
  };
}

/**
 * 审计缺陷闭环状态机判定（纯通用状态机，零业务硬编码）：
 * 凡任务 1/2 为 FAIL、任务 3 为 BLOCKED、或存在未关闭结构化缺陷（<model>_audit_defects.json），
 * 必须判定为 AUDIT_DEFECTS_OPEN 并给出明确归因分流（CONTEXT2_FIXABLE vs ENGINE_OR_TEMPLATE_BLOCKER）。
 */
export function verifyAuditDefectClosure({ dir, model, verdictRes = null } = {}) {
  const verdict = verdictRes || verifyThreeTaskVerdictConsistency({ dir, model });
  const openDefects = [];
  const defectsPath = path.join(dir, `${model}_audit_defects.json`);
  if (fs.existsSync(defectsPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(defectsPath, 'utf8'));
      const list = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.defects) ? parsed.defects : []);
      for (const item of list) {
        const st = String(item?.status || 'OPEN').toUpperCase();
        if (st !== 'RESOLVED' && st !== 'CLOSED' && st !== 'CLEARED') {
          openDefects.push({
            id: item?.id || `DEFECT-${openDefects.length + 1}`,
            route: String(item?.remediationRoute || 'CONTEXT2_FIXABLE').toUpperCase(),
            summary: String(item?.summary || item?.message || '未关闭审计缺陷').slice(0, 160)
          });
        }
      }
    } catch (e) {
      openDefects.push({
        id: 'DEFECT-LEDGER-CORRUPT',
        route: 'CONTEXT2_FIXABLE',
        summary: `无法解析 ${path.basename(defectsPath)}: ${e?.message || e}`
      });
    }
  }

  const hasOpenDefects = Boolean(
    verdict.task1Fail
    || verdict.task2Fail
    || verdict.finalVerdict === 'BLOCKED'
    || openDefects.length > 0
  );
  const hasEngineBlocker = openDefects.some((d) => d.route === 'ENGINE_OR_TEMPLATE_BLOCKER');
  const remediationRoute = hasEngineBlocker ? 'ENGINE_OR_TEMPLATE_BLOCKER' : 'CONTEXT2_FIXABLE';

  return {
    ok: !hasOpenDefects,
    hasOpenDefects,
    openDefects,
    remediationRoute,
    auditStatus: hasOpenDefects ? 'AUDIT_DEFECTS_OPEN' : 'VERIFIED'
  };
}
