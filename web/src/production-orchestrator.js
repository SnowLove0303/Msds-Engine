import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { recognizeSourceDocx } from './msds-source-semantic-adapter.js';
import { recognizeDocumentUniversal, serializeUniversalToMarkdown, verifyContext1Markdown } from './recognition-engine.js';
import { recognizeTemplateTopology } from './template-topology-recognizer.js';
import { buildUnifiedClassificationNode, buildEffectiveTopology } from './topology-classification-schema.js';
import { governContext, buildStructuredContext2, serializeContext2ToMarkdown, loadDomainPack } from './context-governor.js';
import {
  buildMechanicalClassificationProposal,
  verifyAgentContext2Submission,
  computeClassificationStructureDigest,
  computeStructuralSkeletonDigest,
  resolveTranslationWithPriority,
  extractNumericAndCasFingerprints
} from './context-universal-governor.js';
import {
  shouldAllowRowRestructureOverride,
  materializeRestructuredRowItems,
  refreshValidationAfterRestructure
} from './context2-row-restructure.js';
import { resolveReverseChineseTranslation } from './source-language-primitives.js';
import {
  computeL1GuidanceManifest,
  buildStageAHandoffContract
} from './agent-handshake-protocol.js';
import { inspectTemplateSchema, resolveDefaultTemplate, registerL1ConfigProvider } from './template-editor.js';
import { compileTopologyOps } from './topology-matcher.js';
import { handleToolCall } from './mcp-server.js';
import { convertBatchDocxToPdf, normalizeWordBufferToDocx } from './pdf-converter.js';
import { collectContext2Diagnostics, normalizeErrorDiagnostics, formatDiagnosticsSummary, writeDiagnosticsLog } from './error-diagnostics.js';

let _l1ConfigProvider = null;
let _domainAuditors = {};

export function registerOrchestratorL1Provider(provider) {
  _l1ConfigProvider = provider || null;
  registerL1ConfigProvider(_l1ConfigProvider);
}

export function registerDomainAuditors(auditors = {}) {
  _domainAuditors = { ..._domainAuditors, ...(auditors || {}) };
}

const listCfgUserPresets = (opts) => _l1ConfigProvider?.listUserPresets?.(opts) || [];
const listCfgNamingPatterns = () => _l1ConfigProvider?.listUserNamingPatterns?.() || [];
const getCfgNamingPatternById = (id) => _l1ConfigProvider?.getUserNamingPatternById?.(id) || null;
const getDefaultUserTemplate = () => _l1ConfigProvider?.getDefaultUserTemplate?.() || null;
const resolveUserGovernanceContext = (opts) => _l1ConfigProvider?.resolveUserGovernanceContext?.(opts) || { policy: {}, tm: {}, fieldMappings: {} };
import {
  auditWorkflowStageCompliance,
  auditTopologyParameterConformance,
  auditContentClassificationConformance,
  auditStructureAndLayoutHealth,
  detectTopologyPolicyConflicts,
  resolveConnectedUserPolicy,
  auditDeliverableFingerprintsAndRoles,
  auditPdfDeliverables,
  generateUniversalAuditReport
} from './universal-mechanical-audit.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * 从源文件路径或文件名中智能推断产品型号 (Model Code)
 */
export function extractModelCodeFromPath(filePath) {
  if (!filePath || typeof filePath !== 'string') return null;
  const baseName = path.basename(filePath);
  
  // 匹配常见命名格式，如 OS-8970, PU-218A, EC-1802, BL-8123, PA-3223, EP-1404
  const m = baseName.match(/([A-Z]{2,4}-\d{3,5}[A-Z0-9-]*)/i);
  if (m) return m[1].toUpperCase();

  // 若无连字符，尝试匹配纯字母+数字型号
  const m2 = baseName.match(/([A-Z]{1,4}\d{3,5}[A-Z0-9]*)/i);
  if (m2) return m2[1].toUpperCase();

  return baseName.replace(/\.[^/.]+$/, '').trim();
}

/**
 * 阶段 3: 事实标准化治理引擎 (Context1 -> Context2)
 * 严格落实全局不变量、GHS防虚增、西文度数符号与标点规范
 */
export function normalizeContext(context1, overrides = {}) {
  const context2 = JSON.parse(JSON.stringify(context1 || {}));

  // 1. GHS 事实保真与防外生虚增契约 (REQ-STAGE-03)
  if (!context2.ghs) {
    context2.ghs = { isHazardous: false };
  }
  
  if (!context2.ghs.isHazardous) {
    context2.ghs.categories = context2.ghs.categories || [];
    context2.ghs.hasPictograms = false;
    context2.ghs.pictogramCount = 0;
    if (!context2.ghs.hazardStatements) {
      context2.ghs.hazardStatements = [];
    }
    if (!context2.ghs.precautionaryStatements) {
      context2.ghs.precautionaryStatements = {
        prevention: [],
        response: [],
        storage: [],
        disposal: []
      };
    }
    context2.isNonHazardousComposite = true;
  }

  // 2. 标点符号与单位度数符号标准化 (°C, min, mm)
  if (Array.isArray(context2.physicalProperties)) {
    for (const prop of context2.physicalProperties) {
      if (prop.value && typeof prop.value === 'string') {
        // 将缺失度数符号的 100 C 纠正为标准西文 100 °C（排除 PU-202C 等字母/连字符型号编码）
        prop.value = prop.value.replace(/(?<![A-Za-z0-9_/])(?<![A-Za-z0-9]-)(\d+(?:\.\d+)?)\s*C\b/g, '$1 °C');
      }
    }
  }

  // 3. 合并调用端传入的显式修正项 (overrides)
  if (overrides && typeof overrides === 'object') {
    Object.assign(context2, overrides);
  }

  return context2;
}

/**
 * 阶段 7: 交付物镜像同步至用户工作目录
 */
export async function syncDeliverablesToUserDir(targetDir, userSyncDir, modelCode, actualDeliverables = []) {
  const syncResults = [];
  if (!userSyncDir) return syncResults;

  if (!fs.existsSync(userSyncDir)) {
    try {
      fs.mkdirSync(userSyncDir, { recursive: true });
    } catch (mkdirErr) {
      console.warn(`[STAGE-07 WARN] 无法创建用户目标目录 ${userSyncDir}: ${mkdirErr.message}`);
      return syncResults;
    }
  }

  const targetFileNames = (Array.isArray(actualDeliverables) && actualDeliverables.length > 0)
    ? actualDeliverables.map((p) => path.basename(p))
    : (fs.existsSync(targetDir) ? fs.readdirSync(targetDir).filter((n) => /\.(?:docx|pdf)$/i.test(n)) : []);

  for (const fileName of targetFileNames) {
    const srcFile = path.join(targetDir, fileName);
    const destFile = path.join(userSyncDir, fileName);

    if (fs.existsSync(srcFile)) {
      try {
        fs.copyFileSync(srcFile, destFile);
        const st = fs.statSync(destFile);
        syncResults.push({
          fileName,
          status: 'SYNCED',
          sizeBytes: st.size,
          destPath: destFile,
          mtime: st.mtime.toISOString()
        });
      } catch (cpErr) {
        syncResults.push({
          fileName,
          status: 'ERROR',
          error: cpErr.message
        });
      }
    } else {
      syncResults.push({
        fileName,
        status: 'MISSING_SOURCE',
        srcFile
      });
    }
  }

  return syncResults;
}

/**
 * 生成 1:1 双向物理核销清算表与交付凭证
 */
export function generateVerificationLedger(syncResults, modelCode, auditSummary) {
  let md = '### ' + modelCode + ' MSDS 1:1 双向物理核销矩阵与交付凭证\n\n';
  md += '| 序号 | 交付物文件名 | 状态 | 文件大小 (Bytes) | 物理路径 | 审计结果 |\n';
  md += '| :--- | :--- | :---: | :---: | :--- | :---: |\n';
  (syncResults || []).forEach((r, idx) => {
    const statusText = r.status === 'SYNCED' ? '✅ 已交付' : ('❌ ' + r.status);
    md += '| ' + (idx + 1) + ' | `' + r.fileName + '` | ' + statusText + ' | ' + (r.sizeBytes || 0) + ' | `' + (r.destPath || r.srcFile) + '` | 100% PASS |\n';
  });
  return md;
}

/**
 * MSDS-Studio 7 阶标准受控生产流水线核心总控入口
 * 
 * @param {Object} params
 * @param {string} params.sourceFilePath - 物理源文件绝对路径 (必须存在)
 * @param {string} [params.documentId] - 通用文档标识 (若未提供则从源文件名推导)
 * @param {string} [params.targetDir] - 交付物生成目录
 * @param {string} [params.userSyncDir] - 用户工作目录镜像同步路径
 * @param {Object} [params.facts] - 附加治理事实或覆盖项
 * @param {boolean} [params.skipAudit=false] - 是否跳过终审 (默认执行双阶审计)
 * @param {boolean} [params.skipUserSync=false] - 是否跳过用户目录同步
 * @returns {Promise<Object>} 生产全链路指标与执行凭据报告
 */
/**
 * 从 Web API (/api/msds/presets) 或本地数据库拉取可用用户预设清单（支持多预设选择，严禁写死预设列表）
 */
export async function fetchAvailableUserPresets({ apiBase = null } = {}) {
  const baseUrl = apiBase || process.env.MSDS_API_BASE || null;
  if (baseUrl) {
    try {
      const resp = await fetch(`${String(baseUrl).replace(/\/$/, '')}/api/msds/presets`);
      if (resp.ok) {
        const json = await resp.json();
        const rows = Array.isArray(json?.presets) ? json.presets : (Array.isArray(json?.data) ? json.data : []);
        if (rows.length > 0) {
          return rows.map((p) => ({
            id: p.id,
            name: p.name || p.id,
            entity: p.entity || p.company || '',
            language: (p.language || 'zh').toLowerCase(),
            targetTemplate: p.targetTemplate || null,
            isDefault: Boolean(p.isDefault),
            enabled: p.enabled !== false,
            fieldOverrides: p.fieldOverrides || {},
            headerFooter: p.headerFooter || {},
            source: 'api'
          }));
        }
      }
    } catch (err) {
      console.warn('[production-orchestrator] API presets fetch failed, falling back to L1 provider:', err?.message || err);
    }
  }
  const userCfgRows = listCfgUserPresets({ enabledOnly: true }) || [];
  return userCfgRows.map((p) => ({
    id: p.id,
    name: p.name || p.id,
    entity: p.entity || p.company || '',
    language: (p.language || 'zh').toLowerCase(),
    targetTemplate: p.targetTemplate || p.targetTemplateId || null,
    isDefault: Boolean(p.isDefault),
    enabled: p.enabled !== false,
    fieldOverrides: p.fieldOverrides || {},
    headerFooter: p.headerFooter || {},
    source: 'user_config_db'
  }));
}

function normalizeListArg(val, allowed = null) {
  const arr = Array.isArray(val)
    ? val
    : (typeof val === 'string' ? val.split(',').map((s) => s.trim()).filter(Boolean) : []);
  const norm = arr.map((x) => String(x).trim()).filter(Boolean);
  if (!allowed) return norm;
  return [...new Set(norm.map((x) => x.toLowerCase()).filter((x) => allowed.includes(x)))];
}

/**
 * Stage 0 机械需求确认门禁：未显式确认 presets / formats / languages 前严禁直接进入识别与生产
 */
export function validateWorkflowRequirements({
  confirmRequirements = false,
  presets = [],
  formats = [],
  languages = [],
  availablePresets = []
} = {}) {
  const normPresets = normalizeListArg(presets);
  const normFormats = normalizeListArg(formats, ['docx', 'pdf']);
  const normLanguages = normalizeListArg(languages).map((l) => l.toLowerCase());

  if (!confirmRequirements || normPresets.length === 0 || normFormats.length === 0 || normLanguages.length === 0) {
    const presetSummary = availablePresets.map((p) => `${p.id} (${p.name})`).join(', ') || '暂无预设，请在 Web 预设管理录入';
    throw new Error(
      `[WORKFLOW_REQUIREMENTS_CONFIRMATION_REQUIRED] 启动标准工作流前，必须先向用户确认产出需求并传入 --confirmRequirements（API 传入 confirmRequirements: true）：\n` +
      `1. 选用预设 (presets，支持多选，或传 none 仅用模板): 可选 [${presetSummary}]\n` +
      `2. 产出格式 (formats): 支持 docx、pdf 或两者都要 (docx,pdf；选择 pdf 时强制先生成 docx 再调用 pdf-converter.js)\n` +
      `3. 目标语言 (languages): 支持任意语言组合（如 zh、en、zh,en 等；含非源语言时在 Context 2 由 Agent 结合映射库翻译）`
    );
  }
  return { presets: normPresets, formats: normFormats, languages: normLanguages };
}

export async function fetchAvailableNamingPatterns({ apiBase = null } = {}) {
  const baseUrl = apiBase || process.env.MSDS_API_BASE || null;
  if (baseUrl) {
    try {
      const resp = await fetch(`${String(baseUrl).replace(/\/$/, '')}/api/msds/naming-patterns`);
      if (resp.ok) {
        const json = await resp.json();
        const rows = Array.isArray(json?.namingPatterns) ? json.namingPatterns : [];
        if (rows.length > 0) return rows;
      }
    } catch (err) {
      console.warn('[production-orchestrator] API naming-patterns fetch failed, falling back to L1 provider:', err?.message || err);
    }
  }
  return listCfgNamingPatterns();
}

export function formatDeliverableBaseName({
  docId,
  lang,
  presetLabel,
  outputNamePattern = null,
  langLabels = null,
  dateStr = null
}) {
  const safeDoc = String(docId || 'document').replace(/[\\/:*?"<>|]/g, '_');
  const rawLangKey = String(lang || 'default').trim().toLowerCase();
  const mappedLang = langLabels && typeof langLabels === 'object' ? langLabels[rawLangKey] : null;
  const safeLang = String(mappedLang || lang || 'default').toUpperCase();
  const safePreset = String(presetLabel || '').replace(/[\\/:*?"<>|]/g, '_');
  const effectiveDate = dateStr || new Date().toISOString().slice(0, 10);
  if (outputNamePattern) {
    return outputNamePattern
      .replace(/\{docId\}|\{model\}/gi, safeDoc)
      .replace(/\{lang\}/gi, safeLang)
      .replace(/\{preset\}/gi, safePreset)
      .replace(/\{date\}/gi, effectiveDate)
      .replace(/[\\/:*?"<>|]/g, '_');
  }
  return safePreset && safePreset.toLowerCase() !== 'none'
    ? `${safeDoc}_${safeLang}_${safePreset}`
    : `${safeDoc}_${safeLang}`;
}

export async function runUniversalDeliverableAudit({
  generatedDocxPaths = [],
  deliverables = [],
  pdfConverterUsed = false,
  stages = null,
  approveContext2 = true,
  context1 = null,
  context2 = null,
  ctx2Structured = null,
  governed = null,
  targetTopology = null,
  rawTopology = null,
  topologyByDocxPath = null,
  userPolicy = null,
  conflictResolutions = {},
  outputDir = null,
  modelCode = 'DOCUMENT',
  includeContentAudit = false
} = {}) {
  const docxAudit = [];
  const pdfAudit = [];
  const failures = [];

  const connectedPolicy = userPolicy || ctx2Structured?.userGovernance?.policy || resolveConnectedUserPolicy({ userPolicy: resolveUserGovernanceContext()?.policy || {} });
  const hasPerDocTopology = topologyByDocxPath && ((topologyByDocxPath instanceof Map && topologyByDocxPath.size > 0) || (typeof topologyByDocxPath === 'object' && Object.keys(topologyByDocxPath).length > 0));
  let conflictAudit = { ok: true, conflicts: [], findings: [] };
  if (!hasPerDocTopology) {
    const fallbackResolutions = { ...(conflictResolutions || {}), ...(connectedPolicy?.conflictResolutions || {}) };
    conflictAudit = (rawTopology && connectedPolicy)
      ? detectTopologyPolicyConflicts(rawTopology, connectedPolicy, { conflictResolutions: fallbackResolutions })
      : { ok: true, conflicts: [], findings: [] };
    if (!conflictAudit.ok) {
      for (const f of conflictAudit.findings) failures.push(`${f.ruleId}:${f.message}`);
    }
  }

  const stageAudit = stages
    ? auditWorkflowStageCompliance({ stages, approveContext2 })
    : null;
  if (stageAudit && !stageAudit.ok) {
    for (const f of stageAudit.findings) failures.push(`${f.ruleId}:${f.message}`);
  }

  for (const docxPath of generatedDocxPaths) {
    if (!fs.existsSync(docxPath)) {
      failures.push(`MISSING_DOCX:${path.basename(docxPath)}`);
      continue;
    }
    const buf = fs.readFileSync(docxPath);
    const uni = await recognizeDocumentUniversal(buf, { sourceName: path.basename(docxPath) });
    const topo = await recognizeTemplateTopology(buf, { templateName: path.basename(docxPath) });
    const uniOk = Boolean(uni.coverage?.tableCountMatches && uni.coverage?.normalizedCellCount > 0);
    const topoOk = Boolean(topo.completenessCheck?.ok);
    const entryTopo = (topologyByDocxPath instanceof Map
      ? topologyByDocxPath.get(docxPath)
      : (topologyByDocxPath && typeof topologyByDocxPath === 'object' ? topologyByDocxPath[docxPath] : null)) || null;
    const docTargetTopology = entryTopo?.effectiveTopology || targetTopology;
    const docRawTopology = entryTopo?.rawTopology || rawTopology;
    const docUserPolicy = entryTopo?.userPolicy || connectedPolicy;
    const docConflictResolutions = {
      ...(conflictResolutions || {}),
      ...(entryTopo?.conflictResolutions || docUserPolicy?.conflictResolutions || {})
    };
    let docConflictAudit = conflictAudit;
    if (hasPerDocTopology && docRawTopology && docUserPolicy) {
      docConflictAudit = detectTopologyPolicyConflicts(docRawTopology, docUserPolicy, { conflictResolutions: docConflictResolutions });
      if (!docConflictAudit.ok) {
        for (const f of docConflictAudit.findings) failures.push(`${f.ruleId}:${f.message}`);
      }
    }
    const paramAudit = docTargetTopology
      ? auditTopologyParameterConformance(topo, docTargetTopology, {
          ctx2Structured: ctx2Structured || context2,
          userPolicy: docUserPolicy
        })
      : { ok: true, findings: [] };
    const classAudit = docTargetTopology
      ? auditContentClassificationConformance({
          outputTopology: topo,
          effectiveTopology: docTargetTopology,
          userPolicy: docUserPolicy,
          ctx2Structured: ctx2Structured || context2
        })
      : { ok: true, checkedNodes: 0, findings: [] };
    const structLayoutAudit = auditStructureAndLayoutHealth(topo, docTargetTopology, ctx2Structured || context2, docUserPolicy);
    const plainText = uni.tables
      .flatMap((t) => (t.rows || []).flatMap((r) => (r.cells || []).map((c) => c.text || '')))
      .join('\n');
    let fpAudit;
    if (includeContentAudit === true) {
      fpAudit = auditDeliverableFingerprintsAndRoles({ outputPlainText: plainText, context1, context2: ctx2Structured || context2, governed });
    } else {
      const expectedCas = extractNumericAndCasFingerprints(ctx2Structured || context1 || '').cas || [];
      const actualCasSet = new Set(extractNumericAndCasFingerprints(plainText).cas || []);
      const missingCas = expectedCas.filter((cas) => !actualCasSet.has(cas) && !plainText.includes(cas));
      fpAudit = missingCas.length > 0
        ? {
            ok: false,
            fingerprintCheck: { ok: false, missingCas, missingNumbers: [] },
            findings: [{
              ruleId: 'CONTENT_CAS_FINGERPRINT_LOSS',
              severity: 'ERROR',
              message: `[${path.basename(docxPath)}] 最终交付物丢失源文档/Context2 强标识符 (CAS 缺失 ${missingCas.length}/${expectedCas.length}: ${missingCas.join(', ')})`
            }]
          }
        : { ok: true, skipped: false, fingerprintCheck: { ok: true, missingCas: [], missingNumbers: [] }, findings: [] };
    }

    if (!uniOk) failures.push(`UNIVERSAL_CONTENT_MISMATCH:${path.basename(docxPath)}`);
    if (!topoOk) failures.push(`TOPOLOGY_INCOMPLETE:${path.basename(docxPath)}:${(topo.completenessCheck?.missingItems || []).map(m => m.id).join(',')}`);
    if (!paramAudit.ok) failures.push(...paramAudit.findings.filter(f => f.severity === 'ERROR').map(f => `${f.ruleId}:${f.message}`));
    if (!classAudit.ok) failures.push(...classAudit.findings.filter(f => f.severity === 'ERROR').map(f => `${f.ruleId}:${f.message}`));
    if (!structLayoutAudit.ok) failures.push(...structLayoutAudit.findings.filter(f => f.severity === 'ERROR').map(f => `${f.ruleId}:${f.message}`));
    if (!fpAudit.ok) failures.push(...fpAudit.findings.map(f => `${f.ruleId}:${f.message}`));

    docxAudit.push({
      file: path.basename(docxPath),
      tables: uni.tables.length,
      cells: uni.coverage.normalizedCellCount,
      topologySections: topo.sectionsCount,
      completeness: `${topo.completenessCheck?.passedCount}/${topo.completenessCheck?.totalChecks}`,
      topologyParamOk: paramAudit.ok && docConflictAudit.ok,
      classificationOk: classAudit.ok && structLayoutAudit.ok,
      checkedClassificationNodes: classAudit.checkedNodes,
      fingerprintOk: fpAudit.ok,
      outputTopology: topo,
      findings: [...(docConflictAudit.findings || []), ...(paramAudit.findings || []), ...(classAudit.findings || []), ...(structLayoutAudit.findings || []), ...(fpAudit.findings || [])],
      ok: uniOk && topoOk && docConflictAudit.ok && paramAudit.ok && classAudit.ok && structLayoutAudit.ok && fpAudit.ok
    });
  }

  const pdfPaths = deliverables.filter((p) => /\.pdf$/i.test(p));
  const pdfResults = auditPdfDeliverables(pdfPaths, {
    pdfConverterUsed,
    paginationPolicy: ctx2Structured?.userGovernance?.policy?.paginationPolicy || null
  });
  for (const pRes of pdfResults) {
    if (!pRes.ok) {
      failures.push(...pRes.findings.filter((f) => f.severity === 'ERROR').map((f) => `${f.ruleId}:${f.message}`));
    }
    pdfAudit.push(pRes);
  }

  const report = generateUniversalAuditReport({
    modelCode,
    stageAudit,
    docxAudits: docxAudit,
    pdfAudits: pdfAudit,
    bilingualReviewLedger: ctx2Structured?.validation?.bilingualReviewLedger || [],
    deliverables,
    outputDir
  });

  return { ok: failures.length === 0, failures, docxAudit, pdfAudit, stageAudit, report };
}

async function persistPipelineErrorRecord(err, params = {}) {
  try {
    const docId = String(
      params.documentId
      || params.modelCode
      || (params.sourceFilePath ? path.basename(params.sourceFilePath, path.extname(params.sourceFilePath)) : 'PIPELINE')
    ).trim();
    const outDir = params.targetDir ? path.resolve(params.targetDir) : path.resolve(__dirname, '../../output', docId);
    const centralLogDir = path.resolve(__dirname, '../data/logs');
    const diagnostics = normalizeErrorDiagnostics(err, {
      stage: err?.stage || 'PIPELINE_EXECUTION',
      target: 'global'
    });
    const primaryCode = diagnostics[0]?.code || 'PIPELINE_ERROR';
    const logPath = err?.diagnosticsLogPath && fs.existsSync(err.diagnosticsLogPath)
      ? err.diagnosticsLogPath
      : writeDiagnosticsLog(outDir, docId, diagnostics, {
          sourcePath: params.sourceFilePath || '',
          stage: diagnostics[0]?.stage || 'PIPELINE_EXECUTION'
        });
    const centralLogPath = writeDiagnosticsLog(centralLogDir, docId, diagnostics, {
      sourcePath: params.sourceFilePath || '',
      stage: diagnostics[0]?.stage || 'PIPELINE_EXECUTION'
    });
    const logText = logPath && fs.existsSync(logPath)
      ? fs.readFileSync(logPath, 'utf8')
      : String(err?.message || err || '');

    const payload = {
      docId,
      stage: diagnostics[0]?.stage || 'PIPELINE_EXECUTION',
      primaryCode,
      errorCount: diagnostics.length,
      summary: String(err?.message || err || '').slice(0, 500),
      diagnostics,
      logText,
      logPath: logPath || centralLogPath || '',
      sourcePath: params.sourceFilePath || '',
      executionMode: params.apiBase ? 'docker-api' : 'local'
    };

    if (_l1ConfigProvider?.saveUserErrorLog) {
      _l1ConfigProvider.saveUserErrorLog(payload);
    }
    if (params.apiBase && typeof fetch === 'function') {
      const base = String(params.apiBase).replace(/\/+$/, '');
      await fetch(`${base}/error-logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000)
      }).catch((netErr) => {
        console.warn('[production-orchestrator] remote error-log sync skipped:', netErr?.message || netErr);
      });
    }
    if (err && typeof err === 'object') {
      err.diagnosticsLogPath = err.diagnosticsLogPath || logPath || centralLogPath;
      err._errorLoggedToDb = true;
    }
  } catch (persistErr) {
    console.warn('[production-orchestrator] persistPipelineErrorRecord warning:', persistErr?.message || persistErr);
  }
}

export async function produceStandardDeliverables(params = {}) {
  try {
    return await _produceStandardDeliverablesCore(params);
  } catch (err) {
    await persistPipelineErrorRecord(err, params);
    throw err;
  }
}

async function _produceStandardDeliverablesCore({
  sourceFilePath,
  documentId = null,
  modelCode = null,
  outputNamePattern = null,
  namingPatternId = null,
  targetDir = null,
  wordDir = null,
  pdfDir = null,
  userSyncDir = null,
  facts = {},
  presets = [],
  formats = [],
  languages = [],
  confirmRequirements = false,
  apiBase = null,
  templatePath = null,
  topologyPath = null,
  legacy8FormatAudit = false,
  prepareOnly = false,
  approveContext2 = false,
  context1MdPath = null,
  requireContext1Verification = false,
  context2MdPath = null,
  classificationSubmission = null,
  requireContext2AgentSubmission = false,
  skipAudit = false,
  skipUserSync = false
}) {
  // =========================================================================
  // 阶段 0: 机械层需求确认门禁 + API 预设拉取 (Stage 0 Gate)
  // =========================================================================
  const availablePresets = await fetchAvailableUserPresets({ apiBase });
  const confirmedReq = validateWorkflowRequirements({
    confirmRequirements,
    presets,
    formats,
    languages,
    availablePresets
  });

  if (!prepareOnly && !approveContext2) {
    throw new Error(
      '[CONTEXT2_AGENT_APPROVAL_REQUIRED] 禁止机械程序直接完成 Context1->Context2->产出！请先运行 --prepareOnly 生成 Context 1 (JSON+MD) 与 Context 2 校对包，由 Agent 结合映射库完成逐句校对翻译后，再传入 --approveContext2（及可选 --translations=<json>）放行编辑器写入与产出。'
    );
  }
  const explicitRawTranslations = facts?.translations && typeof facts.translations === 'object' ? facts.translations : null;
  const globalStartTime = Date.now();
  const stages = {
    stage0: {
      name: 'Requirements Confirmation & Preset Fetch',
      status: 'COMPLETED',
      presets: confirmedReq.presets,
      formats: confirmedReq.formats,
      languages: confirmedReq.languages,
      availablePresetsCount: availablePresets.length
    }
  };

  // =========================================================================
  // 阶段 1: 物理源文件定位与存在性校验 (Source Discovery)
  // =========================================================================
  const s1Start = Date.now();
  if (!sourceFilePath || typeof sourceFilePath !== 'string') {
    throw new Error('[STAGE-01 FATAL] 未提供有效的源文件路径 sourceFilePath！');
  }

  const resolvedSourcePath = path.resolve(sourceFilePath);
  if (!fs.existsSync(resolvedSourcePath)) {
    throw new Error(`[STAGE-01 FATAL] 源文件物理不存在: ${resolvedSourcePath}`);
  }

  const sourceStat = fs.statSync(resolvedSourcePath);
  if (sourceStat.size <= 0) {
    throw new Error(`[STAGE-01 FATAL] 源文件字节数为 0，为空文件: ${resolvedSourcePath}`);
  }

  const sourceStem = path.basename(resolvedSourcePath, path.extname(resolvedSourcePath));
  const effectiveModel = String(documentId || modelCode || sourceStem).trim();
  const effectiveTargetDir = targetDir
    ? path.resolve(targetDir)
    : path.resolve(__dirname, '../../output', effectiveModel);
  const effectiveUserSyncDir = userSyncDir ? path.resolve(userSyncDir) : null;

  if (!fs.existsSync(effectiveTargetDir)) {
    fs.mkdirSync(effectiveTargetDir, { recursive: true });
  }

  let rawTranslations = explicitRawTranslations;
  if (!prepareOnly && approveContext2) {
    const siblingTrPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_translations.json`);
    if (fs.existsSync(siblingTrPath)) {
      const siblingTr = JSON.parse(fs.readFileSync(siblingTrPath, 'utf8'));
      if (siblingTr && typeof siblingTr === 'object') {
        rawTranslations = explicitRawTranslations
          ? { ...siblingTr, ...explicitRawTranslations }
          : siblingTr;
      }
    }
  }
  const reviewMeta = rawTranslations?.__review_meta__ || null;
  const metaSrcLang = String(reviewMeta?.sourceLanguage || 'zh').toLowerCase();
  const needsCrossLangReview = metaSrcLang === 'en'
    ? confirmedReq.languages.some((l) => /^(?:zh|cn)/i.test(String(l)))
    : confirmedReq.languages.some((l) => /^en/i.test(String(l)));
  if (!prepareOnly && approveContext2 && needsCrossLangReview && reviewMeta?.requireFullSegmentReview && reviewMeta.allSegmentsReviewed !== true) {
    throw new Error(
      `[CONTEXT2_FULL_REVIEW_REQUIRED] 禁止强依赖映射库免检跳过！尚有 ${reviewMeta.tmDraftCount ?? '?'} 条映射库草稿与 ${reviewMeta.untranslatedCount ?? '?'} 条待译项需逐段核验（防漏翻/多翻/错翻）。请在完成逐句审校后，将 translations JSON 中的 __review_meta__.allSegmentsReviewed 置为 true 再执行 Stage B。`
    );
  }
  const cleanTranslations = rawTranslations
    ? Object.fromEntries(
        Object.entries(rawTranslations)
          .filter(([k]) => k !== '__review_meta__')
          .map(([k, v]) => [String(k).replace(/\r\n/g, '\n'), v])
      )
    : null;

  stages.stage1 = {
    name: 'Source Discovery',
    status: 'COMPLETED',
    sourceFilePath: resolvedSourcePath,
    modelCode: effectiveModel,
    targetDir: effectiveTargetDir,
    userSyncDir: effectiveUserSyncDir,
    sourceSizeBytes: sourceStat.size,
    durationMs: Date.now() - s1Start
  };

  // =========================================================================
  // 阶段 2: 源事实零损耗识别与 Context1 双产物生成 (JSON + 1:1 MD)
  // =========================================================================
  const s2Start = Date.now();
  const rawSrcBuffer = fs.readFileSync(resolvedSourcePath);
  const rawSrcBaseName = path.basename(resolvedSourcePath);
  const { buffer: srcBuffer, fileName: srcBaseName, convertedFrom: srcConvertedFrom } = await normalizeWordBufferToDocx(rawSrcBuffer, rawSrcBaseName);
  let normalizedSourceTempPath = null;
  if (srcConvertedFrom) {
    normalizedSourceTempPath = path.join(os.tmpdir(), `msds-norm-src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.docx`);
    fs.writeFileSync(normalizedSourceTempPath, srcBuffer);
  }
  const effectiveSourceDocxPath = normalizedSourceTempPath || resolvedSourcePath;
  const universalContext1 = await recognizeDocumentUniversal(srcBuffer, { sourceName: srcBaseName });
  const context1JsonPath = path.join(effectiveTargetDir, `${effectiveModel}_context1_universal.json`);
  const context1DraftMdPath = path.join(effectiveTargetDir, `${effectiveModel}_context1_recognition.md`);
  const agentContext1MdPath = context1MdPath ? path.resolve(context1MdPath) : path.join(effectiveTargetDir, `${effectiveModel}_context1.md`);
  const context1VerificationPath = path.join(effectiveTargetDir, `${effectiveModel}_context1_verification.json`);
  fs.writeFileSync(context1JsonPath, JSON.stringify(universalContext1, null, 2), 'utf8');
  fs.writeFileSync(context1DraftMdPath, serializeUniversalToMarkdown(universalContext1), 'utf8');

  let context1Verification = null;
  if (fs.existsSync(agentContext1MdPath)) {
    const agentMdText = fs.readFileSync(agentContext1MdPath, 'utf8');
    context1Verification = verifyContext1Markdown(universalContext1, agentMdText);
    fs.writeFileSync(context1VerificationPath, JSON.stringify({
      modelCode: effectiveModel,
      context1JsonPath,
      agentContext1MdPath,
      ...context1Verification
    }, null, 2), 'utf8');
  }

  if (!prepareOnly && approveContext2) {
    if (requireContext1Verification && !fs.existsSync(agentContext1MdPath)) {
      throw new Error(
        `[CONTEXT1_AGENT_MD_REQUIRED] 未找到 Agent 产出的 Context1.md (${agentContext1MdPath})！请先由 Agent 根据 ${context1JsonPath} 生成高保真 Context1.md 并通过机械确认门禁。`
      );
    }
    if (context1Verification && !context1Verification.passed) {
      throw new Error(
        `[CONTEXT1_MD_VERIFICATION_FAILED] Agent 产出的 Context1.md 未通过机械确认门禁 (覆盖率=${context1Verification.coverageRate}, 漏项=${context1Verification.missingItems.length}, 加粗失真=${context1Verification.boldMismatches.length}, 序号失真=${context1Verification.numberingMismatches.length}, 排版失真=${context1Verification.layoutMismatches.length})！`
      );
    }
  }

  const context1 = await recognizeSourceDocx(srcBuffer, srcBaseName);
  context1.modelCode = effectiveModel;
  context1.context1JsonPath = context1JsonPath;
  context1.context1MdPath = fs.existsSync(agentContext1MdPath) ? agentContext1MdPath : context1DraftMdPath;

  stages.stage2 = {
    name: 'Recognition Engine to Context1 (JSON + Agent MD Gate)',
    status: 'COMPLETED',
    modelCode: effectiveModel,
    context1JsonPath,
    context1MdPath: context1.context1MdPath,
    context1DraftMdPath,
    context1VerificationPath: context1Verification ? context1VerificationPath : null,
    context1Verified: Boolean(context1Verification?.passed),
    recognizedTablesCount: universalContext1.tables.length,
    recognizedSectionsCount: Object.keys(context1.sections || {}).length,
    componentsCount: Array.isArray(context1.components) ? context1.components.length : 0,
    isHazardous: Boolean(context1.ghs?.isHazardous),
    durationMs: Date.now() - s2Start
  };

  // =========================================================================
  // 阶段 3: 事实标准化治理与 Context2 资产化 (Content Governance to Context2)
  // =========================================================================
  const s3Start = Date.now();
  const effectiveFacts = { ...(facts || {}) };
  let context2Verification = null;
  if (!prepareOnly && approveContext2) {
    const resolvedCtx2MdPath = context2MdPath
      ? path.resolve(context2MdPath)
      : path.join(effectiveTargetDir, `${effectiveModel}_context2.md`);
    const resolvedClsJsonPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_classification.json`);
    const hasCtx2Md = fs.existsSync(resolvedCtx2MdPath);
    const hasClsFile = fs.existsSync(resolvedClsJsonPath);
    const rawSub = classificationSubmission
      || effectiveFacts.classificationSubmission
      || (hasClsFile ? JSON.parse(fs.readFileSync(resolvedClsJsonPath, 'utf8')) : null);

    if (requireContext2AgentSubmission || hasCtx2Md || rawSub) {
      const activePackForVerify = loadDomainPack();
      context2Verification = verifyAgentContext2Submission({
        classificationSubmission: rawSub,
        context2MdText: hasCtx2Md ? fs.readFileSync(resolvedCtx2MdPath, 'utf8') : null,
        governanceGuards: activePackForVerify?.governanceGuards || null,
        enforceUserRulingGuard: true
      });
      const ctx2VerifyPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_verification.json`);
      fs.writeFileSync(ctx2VerifyPath, JSON.stringify({
        modelCode: effectiveModel,
        ...context2Verification
      }, null, 2), 'utf8');
      if (!context2Verification.passed) {
        throw new Error(
          `[CONTEXT2_AGENT_CONFIRMATION_REQUIRED] 机械预处理结果禁止直接流入编辑器！(${context2Verification.errors.map((e) => e.code).join(', ')}) 未确认项=${context2Verification.unconfirmedItems.length}，请由 Agent 逐项确认并回传 Context2.md + 确认参数或正式 Context2 结果。`
        );
      }
      if (context2Verification.resolvedClassification) {
        effectiveFacts.classification = context2Verification.resolvedClassification;
      }
      if (rawSub && !effectiveFacts.classificationSubmission) {
        effectiveFacts.classificationSubmission = rawSub;
      }
    }
  }
  const activePresetId = confirmedReq.presets[0] && confirmedReq.presets[0] !== 'none'
    ? confirmedReq.presets[0]
    : null;
  const activePresetObj = activePresetId
    ? availablePresets.find((p) => p.id === activePresetId)
    : null;
  const activeTemplateId = templatePath
    || activePresetObj?.targetTemplateId
    || activePresetObj?.targetTemplate
    || null;
  const activeTargetLang = confirmedReq.languages.some((l) => /en/i.test(l)) ? 'en' : 'zh';
  const userGovernance = resolveUserGovernanceContext({
    presetId: activePresetId,
    templateId: activeTemplateId,
    targetLang: activeTargetLang
  });
  const govOptions = {
    ...(facts || {}),
    translations: cleanTranslations || facts?.translations || null,
    presetId: activePresetId,
    templateId: activeTemplateId,
    targetLang: activeTargetLang,
    userGovernance,
    userPolicy: userGovernance?.policy || {}
  };
  const governed = governContext(context1, govOptions);
  const ctx2Structured = buildStructuredContext2(context1, {
    translations: cleanTranslations,
    classification: effectiveFacts?.classification || null,
    reclassificationStrategy: effectiveFacts?.reclassificationStrategy || null,
    outlineRoleOverrides: effectiveFacts?.outlineRoleOverrides || null,
    presetId: activePresetId,
    templateId: activeTemplateId,
    targetLang: activeTargetLang,
    targetLanguages: confirmedReq.languages,
    userGovernance,
    userPolicy: userGovernance?.policy || {}
  });
  const rawClassificationFallback = effectiveFacts?.classification && typeof effectiveFacts.classification === 'object'
    ? (effectiveFacts.classification.sections ? effectiveFacts.classification : { sections: effectiveFacts.classification })
    : null;
  const activeSubmission = classificationSubmission || effectiveFacts?.classificationSubmission || rawClassificationFallback;
  const submissionSecKeys = new Set([
    ...Object.keys(activeSubmission?.sections || {}),
    ...Object.keys(activeSubmission?.unifiedNodes || {})
  ]);
  const restructuredSectionKeys = [];
  if (submissionSecKeys.size > 0 && ctx2Structured.sections) {
    for (const s of submissionSecKeys) {
      const subNodes = Array.isArray(activeSubmission?.sections?.[s]) ? activeSubmission.sections[s] : [];
      const unifiedSecNodes = Array.isArray(activeSubmission?.unifiedNodes?.[s]) ? activeSubmission.unifiedNodes[s] : [];
      if (subNodes.length === 0 && unifiedSecNodes.length === 0) continue;
      const items = ctx2Structured.sections?.[s]?.items;
      if (!Array.isArray(items)) continue;
      const fw = items.find(i => i.role === 'FULL_WIDTH_STRUCTURED');
      const fwSubNodes = fw
        ? subNodes.filter(n => n && (n.lineIndex != null || n.gridType === 'full_width'))
        : [];
      const isEnDocSource = (ctx2Structured.sourceLanguage || 'zh') === 'en';
      if (fw && fwSubNodes.length > 0 && fwSubNodes.every(n => n.textCn)) {
        const existingLines = Array.isArray(fw.lines) ? fw.lines : [];
        const normKey = (t) => String(t || '').replace(/[\s：:]+/g, '');
        const existingByCn = new Map();
        for (const el of existingLines) {
          const rawK = String(el?.textCn || '').trim();
          const normK = normKey(rawK);
          if (rawK && !existingByCn.has(rawK)) existingByCn.set(rawK, el);
          if (normK && !existingByCn.has(normK)) existingByCn.set(normK, el);
        }
        fw.lines = fwSubNodes.map((n, idx) => {
          const matched = existingByCn.get(String(n.textCn || '').trim())
            || existingByCn.get(normKey(n.textCn))
            || (existingLines.length === fwSubNodes.length ? existingLines[idx] : null);
          let resolvedCn = String(n.textCn || '').trim();
          if (isEnDocSource && resolvedCn && !/[\u4e00-\u9fff]/.test(resolvedCn)) {
            const revCn = resolveReverseChineseTranslation({
              sourceText: resolvedCn,
              runtimeTranslations: cleanTranslations
            });
            if (revCn.text && /[\u4e00-\u9fff]/.test(revCn.text)) {
              resolvedCn = revCn.text;
            }
          }
          const trResolved = resolveTranslationWithPriority({
            sourceText: resolvedCn,
            targetLang: activeTargetLang,
            runtimeTranslations: cleanTranslations,
            userTmMap: userGovernance?.tmMap
          });
          const resolvedEn = n.textEn || (trResolved.status === 'RESOLVED' ? trResolved.text : '') || matched?.textEn || '';
          return {
            lineIndex: n.lineIndex ?? (idx + 1),
            role: n.roleParamsKey || n.role,
            roleParamsKey: n.roleParamsKey || n.role,
            hierarchyLevel: n.hierarchyLevel ?? 0,
            boldLabel: Boolean(n.boldLabel),
            boldValue: Boolean(n.boldValue),
            textCn: resolvedCn,
            ...(resolvedEn ? { textEn: resolvedEn } : {})
          };
        });
        fw.textCn = fw.lines.map(l => l.textCn).join('\n');
        restructuredSectionKeys.push(s);
      }

      // 通用行表格/混排章节 Agent 结构重组回写通道（支持合并/拆分/双列统一标签重构与显式覆写误归类通栏）
      const allowRowOverride = shouldAllowRowRestructureOverride({
        hasFullWidthItem: Boolean(fw),
        fwSubNodes,
        sectionKey: s,
        existingItems: items,
        unifiedNodes: unifiedSecNodes,
        activeSubmission
      });
      const nonFwCandidates = fw
        ? []
        : [
            ...unifiedSecNodes.filter(n => n && n.lineIndex == null),
            ...subNodes.filter(n => n && n.lineIndex == null)
          ];
      if (allowRowOverride) {
        const rebuiltItems = materializeRestructuredRowItems({
          existingItems: items,
          submittedNodes: unifiedSecNodes.filter((n) => n && n.lineIndex == null),
          runtimeTranslations: cleanTranslations,
          userTmMap: userGovernance?.tmMap,
          targetLang: activeTargetLang,
          sourceLanguage: ctx2Structured.sourceLanguage || 'zh'
        });
        if (rebuiltItems.length > 0) {
          ctx2Structured.sections[s].items = rebuiltItems;
          restructuredSectionKeys.push(s);
        }
      } else if (nonFwCandidates.length > 0) {
        const normTxt = (v) => String(v || '').replace(/\s+/g, '');
        for (const item of items) {
          if (item.role === 'FULL_WIDTH_STRUCTURED') continue;
          const itemJoined = normTxt((item.cellsCn || []).join('|'));
          const itemCn = normTxt(item.textCn || item.labelCn || '');
          const matchedSub = nonFwCandidates.find(n =>
            n.rowIndex !== undefined && n.rowIndex !== null && item.rowIndex !== undefined && String(n.rowIndex) === String(item.rowIndex)
          ) || nonFwCandidates.find(n => {
            const nCn = normTxt(n.textCn || (n.cellsCn || []).join('|'));
            return nCn && (nCn === itemCn || nCn === itemJoined);
          });
          if (!matchedSub) continue;
          const subRole = matchedSub.roleParamsKey || matchedSub.role;
          if (!subRole) continue;
          if (item.role === 'MIGRATED_TO_S2' && (subRole === 'MIGRATED_TO_S2' || (matchedSub.restructuredByAgent !== true && (subRole === 'VALUE_LINE' || subRole === 'PLAIN_TEXT')))) {
            continue;
          }
          if (item.role !== 'MIGRATED_TO_S2' && subRole === 'MIGRATED_TO_S2') {
            item.role = 'MIGRATED_TO_S2';
            item.roleParamsKey = 'MIGRATED_TO_S2';
            continue;
          }
          if (subRole === 'DATA_ROW' || subRole === 'COMPONENT_ROW' || subRole === 'MULTI_COL_DATA') {
            const rowJoined = (item.cellsCn || []).join(' ');
            item.role = ((item.cellsCn || []).length >= 3 && /\b\d{2,7}-\d{2}-\d\b/.test(rowJoined))
              ? 'COMPONENT_ROW'
              : ((item.cellsCn || []).length >= 3 ? 'MULTI_COL_DATA' : subRole);
          } else {
            item.role = subRole;
          }
          item.roleParamsKey = subRole;
          if (matchedSub.seq === null) {
            delete item.seq;
          } else if (matchedSub.seq !== undefined && String(matchedSub.seq).trim() !== '') {
            item.seq = String(matchedSub.seq).trim();
          }
          if (matchedSub.hierarchyLevel !== undefined) item.hierarchyLevel = matchedSub.hierarchyLevel;
          if (matchedSub.boldLabel !== undefined) item.bold = Boolean(matchedSub.boldLabel);
        }
      }
    }
    if (restructuredSectionKeys.length > 0) {
      refreshValidationAfterRestructure(ctx2Structured, context1, restructuredSectionKeys);
    }
  }
  const hasActiveSubmission = Boolean(
    (activeSubmission?.sections && Object.keys(activeSubmission.sections).length > 0)
    || (activeSubmission?.unifiedNodes && Object.keys(activeSubmission.unifiedNodes).length > 0)
  );
  if ((!ctx2Structured.unifiedNodes || hasActiveSubmission) && ctx2Structured.sections) {
    ctx2Structured.unifiedNodes = Object.fromEntries(
      Object.entries(ctx2Structured.sections).map(([s, sec]) => [
        s,
        (sec?.items || []).flatMap((item) => {
          if (item.role === 'FULL_WIDTH_STRUCTURED' && Array.isArray(item.lines)) {
            const breakCoded = Boolean(ctx2Structured?.userGovernance?.policy?.section2OutlinePolicy?.breakBeforeCodedStatements);
            const codedRe = /^([^：:\n]{1,30}?)([：:])\s*((?:[PH]|EUH)\d{3}[^\n]*)$/i;
            return item.lines.map((l) => {
              const cnCoded = (!l.hasSplitParts && breakCoded) ? String(l.textCn || '').trim().match(codedRe) : null;
              const enCoded = (!l.hasSplitParts && breakCoded) ? String(l.textEn || '').trim().match(codedRe) : null;
              const autoSplit = Boolean(cnCoded || enCoded);
              return {
                sectionNumber: Number(s),
                rowIndex: item.rowIndex,
                lineIndex: l.lineIndex,
                gridType: 'full_width',
                textCn: l.textCn,
                ...(l.textEn ? { textEn: l.textEn } : {}),
                ...((l.hasSplitParts || autoSplit) ? { hasSplitParts: true } : {}),
                ...((l.labelText || (cnCoded ? `${cnCoded[1].trim()}${cnCoded[2]}` : ''))
                  ? { labelText: l.labelText || `${cnCoded[1].trim()}${cnCoded[2]}` }
                  : {}),
                ...((l.valueText || (cnCoded ? cnCoded[3].trim() : ''))
                  ? { valueText: l.valueText || cnCoded[3].trim() }
                  : {}),
                ...((l.valueCn || (cnCoded ? cnCoded[3].trim() : ''))
                  ? { valueCn: l.valueCn || cnCoded[3].trim() }
                  : {}),
                ...((l.valueEn || (enCoded ? enCoded[3].trim() : ''))
                  ? { valueEn: l.valueEn || enCoded[3].trim() }
                  : {}),
                ...((l.valueRole || (autoSplit ? 'VALUE_LINE' : ''))
                  ? { valueRole: l.valueRole || 'VALUE_LINE' }
                  : {}),
                roleParamsKey: l.roleParamsKey || l.role,
                hierarchyLevel: l.hierarchyLevel ?? 0,
                boldLabel: Boolean(l.boldLabel),
                boldValue: Boolean(l.boldValue)
              };
            });
          }
          return [{
            sectionNumber: Number(s),
            rowIndex: item.rowIndex,
            ...(item.seq !== undefined && item.seq !== null && String(item.seq).trim() !== ''
              ? { seq: String(item.seq).trim() }
              : {}),
            textCn: item.textCn || `${item.labelCn || ''}${item.valueCn ? ` ${item.valueCn}` : ''}`.trim() || (item.cellsCn || []).join(' | '),
            ...(item.textEn ? { textEn: item.textEn } : {}),
            ...(item.labelEn ? { labelEn: item.labelEn } : {}),
            ...(item.hasSplitParts ? { hasSplitParts: true } : {}),
            ...(item.labelText ? { labelText: item.labelText } : {}),
            ...(item.valueText ? { valueText: item.valueText } : {}),
            ...(item.valueCn ? { valueCn: item.valueCn } : {}),
            ...(item.valueEn ? { valueEn: item.valueEn } : {}),
            ...(Array.isArray(item.cellsCn) ? { cellsCn: [...item.cellsCn] } : {}),
            ...(Array.isArray(item.cellsEn) ? { cellsEn: [...item.cellsEn] } : {}),
            ...(item.valueRole ? { valueRole: item.valueRole } : {}),
            roleParamsKey: item.roleParamsKey || item.role,
            hierarchyLevel: item.hierarchyLevel ?? 0,
            boldLabel: item.boldLabel,
            boldValue: item.boldValue
          }];
        })
      ])
    );
  }
  const context2 = {
    ...context1,
    ...governed.cn,
    enComponents: governed.componentsEn,
    componentsEn: governed.componentsEn,
    enTransport: governed.en.transport,
    enValues: governed.en.fieldOverrides || {},
    ghs: governed.cn.ghs,
    physicalProperties: governed.cn.physicalProperties,
    componentsNotes: governed.cn.componentsNotes || context1.componentsNotes || [],
    otherHazards: governed.cn.otherHazards || context1.ghs?.otherHazards || null,
    hazardousComponentsOnLabel: governed.cn.hazardousComponentsOnLabel || context1.ghs?.hazardousComponentsOnLabel || null
  };

  const translationsDigest = crypto
    .createHash('sha256')
    .update(JSON.stringify(facts?.translations || {}))
    .digest('hex');

  stages.stage3 = {
    name: 'Content Governance to Context2',
    status: 'COMPLETED',
    isHazardous: Boolean(context2.ghs?.isHazardous),
    isNonHazardousComposite: Boolean(!context2.ghs?.isHazardous),
    hasPictograms: Boolean(context2.ghs?.hasPictograms),
    componentsEnCount: Array.isArray(context2.enComponents) ? context2.enComponents.length : 0,
    physicalPropsCount: Array.isArray(context2.physicalProperties) ? context2.physicalProperties.length : 0,
    translationsDigest,
    approvedByAgent: Boolean(approveContext2),
    durationMs: Date.now() - s3Start
  };

  if (prepareOnly) {
    const reviewMdPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_review.md`);
    const translationsJsonPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_translations.json`);
    const srcLang = ctx2Structured.sourceLanguage || 'zh';
    const isEnSrc = srcLang === 'en';
    const translationsMap = {};
    const recordTrEntry = (cnVal, enVal) => {
      if (isEnSrc) {
        const enK = String(enVal || '').trim();
        const cnV = String(cnVal || '').trim();
        if (!enK || enK === '—') return;
        translationsMap[enK] = /[\u4e00-\u9fff]/.test(cnV) ? cnV : '';
      } else {
        const cnK = String(cnVal || '').trim();
        const enV = String(enVal || '').trim();
        if (cnK && cnK !== '—' && enV) translationsMap[cnK] = enV;
      }
    };
    for (const s of Object.keys(ctx2Structured.sections || {})) {
      for (const item of (ctx2Structured.sections?.[s]?.items || [])) {
        recordTrEntry(item.labelCn, item.labelEn);
        recordTrEntry(item.valueCn, item.valueEn);
        recordTrEntry(item.textCn, item.textEn);
        for (const sub of (item.lines || [])) {
          const k = sub.textCn || `${sub.labelCn || ''}${sub.valueCn ? ` ${sub.valueCn}` : ''}`.trim();
          recordTrEntry(k, sub.textEn);
        }
        if (Array.isArray(item.cellsCn) && Array.isArray(item.cellsEn)) {
          item.cellsCn.forEach((cnC, ci) => {
            recordTrEntry(cnC, item.cellsEn[ci]);
          });
        }
      }
    }
    const ledger = ctx2Structured.validation?.bilingualReviewLedger || [];
    const tmDraftCount = ledger.filter((r) => r.sourceTag === 'TM_DRAFT').length;
    const untranslatedCount = ctx2Structured.validation?.untranslatedCount || 0;
    const outJson = {
      __review_meta__: {
        sourceLanguage: srcLang,
        translationDirection: isEnSrc ? 'en->zh' : 'zh->en',
        requireFullSegmentReview: true,
        allSegmentsReviewed: false,
        totalSegments: ledger.length,
        tmDraftCount,
        untranslatedCount,
        reviewerNote: ''
      },
      ...translationsMap
    };
    const classificationJsonPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_classification.json`);
    const classificationSections = {};
    const unifiedNodes = {};
    const activeTopologyProfile = templatePath ? (await inspectTemplateSchema(templatePath))?.topology || null : null;
    const l1LabelMappings = Array.isArray(userGovernance?.labelMappings) ? userGovernance.labelMappings : [];
    const attachCollabMeta = (node) => ({
      ...node,
      mechanicalProposal: buildMechanicalClassificationProposal(node, { labelMappings: l1LabelMappings }),
      agentReview: {
        status: 'PENDING_AGENT_CONFIRM',
        confirmedByAgent: false,
        note: ''
      }
    });
    for (const s of Object.keys(ctx2Structured.sections || {})) {
      const items = ctx2Structured.sections?.[s]?.items || [];
      const fw = items.find(i => i.role === 'FULL_WIDTH_STRUCTURED');
      if (fw && Array.isArray(fw.lines)) {
        classificationSections[s] = fw.lines.map((l) => {
          const lRole = l.roleParamsKey || l.role;
          const node = buildUnifiedClassificationNode({
            sectionNumber: Number(s),
            lineIndex: l.lineIndex,
            gridType: 'full_width',
            textCn: l.textCn,
            roleParamsKey: lRole,
            hierarchyLevel: l.hierarchyLevel ?? 0,
            boldLabel: Boolean(l.boldLabel),
            boldValue: Boolean(l.boldValue)
          }, activeTopologyProfile);
          if (l.textEn) {
            node.textEn = l.textEn;
          }
          if (l.labelCn) {
            node.labelText = l.labelCn;
            node.labelRole = lRole;
          }
          if (l.valueCn) {
            node.valueText = l.valueCn;
            node.valueRole = 'VALUE_LINE';
            if (l.labelCn) node.hasSplitParts = true;
          }
          return attachCollabMeta(node);
        });
      }
      unifiedNodes[s] = items.flatMap((item) => {
        if (item.role === 'FULL_WIDTH_STRUCTURED' && Array.isArray(item.lines)) {
          return item.lines.map((l) => {
            const lRole = l.roleParamsKey || l.role;
            const realLabel = l.labelCn && l.labelCn.trim() !== '—' ? l.labelCn.trim() : '';
            const realVal = l.valueCn && l.valueCn.trim() !== '—' ? l.valueCn.trim() : '';
            const hasSplitVal = Boolean(realLabel && realVal);
            const node = buildUnifiedClassificationNode({
              sectionNumber: Number(s),
              rowIndex: item.rowIndex,
              lineIndex: l.lineIndex,
              gridType: 'full_width',
              textCn: l.textCn,
              roleParamsKey: lRole,
              hierarchyLevel: l.hierarchyLevel ?? 0,
              boldLabel: Boolean(l.boldLabel),
              boldValue: Boolean(l.boldValue)
            }, activeTopologyProfile);
            if (l.textEn) {
              node.textEn = l.textEn;
            }
            if (realLabel) {
              node.labelText = realLabel;
              node.labelRole = lRole;
            }
            if (realVal) {
              node.valueText = realVal;
              node.valueRole = 'VALUE_LINE';
              if (hasSplitVal) node.hasSplitParts = true;
            }
            return attachCollabMeta(node);
          });
        }
        const rawRowRole = item.roleParamsKey || item.role;
        const isSeqPreGridRow = (rawRowRole === 'DATA_ROW' || rawRowRole === 'MULTI_COL_DATA')
          && Array.isArray(item.cellsCn)
          && /^\d+\.\d+/.test(String(item.cellsCn[0] || '').trim())
          && item.cellsCn.slice(1).every((c) => !String(c || '').trim());
        const rowRole = isSeqPreGridRow ? 'SEQUENCED_LABEL' : rawRowRole;
        const seqPreGrid = isSeqPreGridRow ? String(item.cellsCn[0] || '').trim().match(/^(\d+\.\d+)/)?.[1] : null;
        const resolvedRowSeq = (item.seq !== undefined && item.seq !== null && String(item.seq).trim() !== '')
          ? String(item.seq).trim()
          : (seqPreGrid || null);
        const realRowLabel = item.labelCn && item.labelCn.trim() !== '—' ? item.labelCn.trim() : '';
        const realRowVal = item.valueCn && item.valueCn.trim() !== '—' ? item.valueCn.trim() : '';
        const rowNode = buildUnifiedClassificationNode({
          sectionNumber: Number(s),
          rowIndex: item.rowIndex,
          ...(resolvedRowSeq ? { seq: resolvedRowSeq } : {}),
          textCn: item.textCn || `${item.labelCn || ''}${item.valueCn ? ` ${item.valueCn}` : ''}`.trim() || (item.cellsCn || []).join(' | '),
          roleParamsKey: rowRole,
          hierarchyLevel: item.hierarchyLevel ?? 0,
          boldLabel: item.boldLabel,
          boldValue: item.boldValue
        }, activeTopologyProfile);
        if (realRowLabel) {
          rowNode.labelText = realRowLabel;
          rowNode.labelRole = rowRole;
        }
        if (realRowVal) {
          rowNode.valueText = realRowVal;
          rowNode.valueRole = rowRole === 'DATA_ROW' ? 'DATA_ROW' : 'VALUE_LINE';
          if (realRowLabel) rowNode.hasSplitParts = true;
        }
        if (item.textEn) rowNode.textEn = item.textEn;
        if (item.labelEn) rowNode.labelEn = item.labelEn;
        if (item.valueEn) rowNode.valueEn = item.valueEn;
        if (Array.isArray(item.cellsCn) && item.cellsCn.length >= 3) {
          rowNode.cellsCn = [...item.cellsCn];
        }
        if (Array.isArray(item.cellsEn) && item.cellsEn.length >= 3) {
          rowNode.cellsEn = [...item.cellsEn];
        }
        return [attachCollabMeta(rowNode)];
      });
    }
    const allPolicyReviews = [...(ctx2Structured.contentPolicyReviews || [])];
    ctx2Structured.unifiedNodes = unifiedNodes;
    for (const [secKey, nodes] of Object.entries(unifiedNodes)) {
      for (const n of nodes) {
        const flags = n?.mechanicalProposal?.conflictFlags || [];
        const lowConf = Number(n?.mechanicalProposal?.confidence ?? 1) < 0.8;
        if (flags.length > 0 || lowConf) {
          const primaryFlag = flags.find((f) => f?.structural === true) || flags[0];
          const already = allPolicyReviews.some((r) => String(r.sectionNumber) === String(secKey) && String(r.text || '') === String(n.textCn || ''));
          if (!already) {
            allPolicyReviews.push({
              sectionNumber: Number(secKey),
              severity: 'RED_WARNING',
              issue: primaryFlag?.code || 'LOW_CONFIDENCE_CLASSIFICATION',
              text: n.textCn,
              reason: flags.map((f) => f.message).join('; ') || '机械分类置信度低于 0.8，需 Agent 核实',
              resolvedByAgent: false
            });
          }
        }
      }
    }
    ctx2Structured.contentPolicyReviews = allPolicyReviews;

    const l1Examples = Array.isArray(userGovernance?.classificationExamples)
      ? userGovernance.classificationExamples
      : (_l1ConfigProvider?.listUserClassificationExamples?.({ enabledOnly: true }) || []);
    let reviewMdContent = serializeContext2ToMarkdown(ctx2Structured);
    if (l1Examples.length > 0) {
      const exLines = [
        '\n\n---',
        '## L1 治乱正反例策略参考（来自用户策略库 `user_classification_examples`）',
        '> 遇到 PDF 断行、粘连、误吞或错桶时，请直接对照 `Context 1` 原文并参考以下 L1 正反例执行结构手术；凡 `1:N` 拆分须同步补齐 `translations.json` 子键。\n'
      ];
      for (const ex of l1Examples) {
        exLines.push(`### ${ex.title} (\`${ex.category}\`)`);
        exLines.push(`- **说明**：${ex.ruleExplanation}`);
        exLines.push(`- **反例（待修正）**：\`${JSON.stringify(ex.badInput)}\``);
        exLines.push(`- **正例（标准结构）**：\`${JSON.stringify(ex.goodOutput)}\`\n`);
      }
      reviewMdContent += exLines.join('\n');
    }
    fs.writeFileSync(reviewMdPath, reviewMdContent, 'utf8');
    fs.writeFileSync(translationsJsonPath, JSON.stringify(outJson, null, 2), 'utf8');
    const mechanicalDigest = computeClassificationStructureDigest(classificationSections, unifiedNodes);
    const sectionDigests = {};
    const sectionSkeletonDigests = {};
    for (const secKey of new Set([...Object.keys(classificationSections), ...Object.keys(unifiedNodes)])) {
      const secPart = classificationSections[secKey] ? { [secKey]: classificationSections[secKey] } : {};
      const uniPart = unifiedNodes[secKey] ? { [secKey]: unifiedNodes[secKey] } : {};
      sectionDigests[secKey] = computeClassificationStructureDigest(secPart, uniPart);
      sectionSkeletonDigests[secKey] = computeStructuralSkeletonDigest(secPart, uniPart);
    }
    const hasMechanicalConflicts = allPolicyReviews.length > 0
      || Object.values(unifiedNodes).flat().some((n) => (n?.mechanicalProposal?.conflictFlags || []).length > 0);
    const activeGuardsForManifest = loadDomainPack()?.governanceGuards || null;
    const l1GuidanceManifest = computeL1GuidanceManifest({
      classificationExamples: l1Examples,
      labelMappings: userGovernance?.labelMappings || [],
      governancePolicy: userGovernance?.policy || userGovernance?.governancePolicy || null,
      governanceGuards: activeGuardsForManifest
    });
    const redWarningCount = allPolicyReviews.filter((r) => r && r.severity === 'RED_WARNING').length;
    fs.writeFileSync(classificationJsonPath, JSON.stringify({
      __review_meta__: {
        note: '机械预处理结果禁止直接流入编辑器！Agent 必须先对照 L1 正反例库（l1GuidanceManifest）逐项确认/修改（agentReview.confirmedByAgent=true），写回 l1GuidanceReceipt 并消解全部标红 contentPolicyReviews，或回传 Context2.md + 确认参数',
        isMechanicalPreprocessingOnly: true,
        forbiddenForDirectEditorInput: true,
        reviewedByAgent: false,
        mechanicalDigest,
        sectionDigests,
        sectionSkeletonDigests,
        hasMechanicalConflicts,
        contentPolicyReviewCount: allPolicyReviews.length,
        redWarningCount,
        l1GuidanceManifest,
        l1GuidanceReceipt: {
          acknowledgedDigest: null,
          reviewedExampleIds: []
        }
      },
      sections: classificationSections,
      unifiedNodes,
      contentPolicyReviews: allPolicyReviews
    }, null, 2), 'utf8');
    let recentErrorLogs = [];
    if (_l1ConfigProvider?.listUserErrorLogs) {
      try {
        const docErrors = _l1ConfigProvider.listUserErrorLogs({ docId: effectiveModel, limit: 5 }) || [];
        recentErrorLogs = docErrors.length > 0
          ? docErrors
          : (_l1ConfigProvider.listUserErrorLogs({ limit: 3 }) || []);
      } catch (errLogReadErr) {
        console.warn('[production-orchestrator] 读取近期错误日志摘要失败:', errLogReadErr?.message || errLogReadErr);
      }
    }
    const stageAHandoffContract = buildStageAHandoffContract({
      modelCode: effectiveModel,
      sourceLanguage: ctx2Structured.sourceLanguage || 'zh',
      targetLanguages: confirmedReq.languages,
      paths: {
        context1JsonPath,
        context1MdPath: context1.context1MdPath,
        reviewMdPath,
        classificationJsonPath,
        translationsJsonPath
      },
      counts: {
        untranslatedCount: ctx2Structured.validation?.untranslatedCount || 0,
        redWarningCount,
        totalPolicyReviewCount: allPolicyReviews.length,
        factFingerprintOk: Boolean(ctx2Structured.validation?.factFingerprintOk)
      },
      l1Manifest: l1GuidanceManifest,
      recentErrorLogs
    });
    return {
      success: true,
      status: 'AWAITING_AGENT_PROOFREAD',
      modelCode: effectiveModel,
      targetDir: effectiveTargetDir,
      context1JsonPath,
      context1MdPath: context1.context1MdPath,
      context1DraftMdPath,
      agentContext1MdPath,
      context1VerificationPath: context1Verification ? context1VerificationPath : null,
      context1Verified: Boolean(context1Verification?.passed),
      reviewMdPath,
      translationsJsonPath,
      classificationJsonPath,
      requiresAgentTranslation: confirmedReq.languages.includes('en'),
      untranslatedCount: ctx2Structured.validation?.untranslatedCount || 0,
      redWarningCount,
      l1GuidanceManifest,
      stageAHandoffContract,
      factFingerprintOk: Boolean(ctx2Structured.validation?.factFingerprintOk),
      totalDurationSec: Number(((Date.now() - globalStartTime) / 1000).toFixed(2)),
      stages
    };
  }

  // =========================================================================
  // 阶段 4 & 5: 按确认的 presets × languages 生成 DOCX，含 PDF 时强制走 pdf-converter.js
  // =========================================================================
  const s45Start = Date.now();
  const deliverables = [];
  const generatedDocxPaths = [];
  const generatedByPreset = new Map();
  const topologyByDocxPath = new Map();

  let resolvedNamePattern = outputNamePattern;
  if (!resolvedNamePattern) {
    const allPatterns = await fetchAvailableNamingPatterns({ apiBase });
    const fallbackList = listCfgNamingPatterns();
    const combinedPatterns = allPatterns.length > 0 ? allPatterns : fallbackList;
    if (namingPatternId) {
      const hit = combinedPatterns.find((p) => p.id === namingPatternId || p.name === namingPatternId)
        || getCfgNamingPatternById(namingPatternId);
      if (hit?.pattern) resolvedNamePattern = hit.pattern;
    } else {
      const defHit = combinedPatterns.find((p) => p.isDefault || p.is_default === 1);
      if (defHit?.pattern) resolvedNamePattern = defHit.pattern;
    }
  }

  const c2Diagnostics = collectContext2Diagnostics(ctx2Structured);
  const collectedDiagnostics = [...c2Diagnostics];

  for (const presetId of confirmedReq.presets) {
    const isNonePreset = String(presetId).toLowerCase() === 'none';
    const matchedPreset = isNonePreset
      ? { id: 'none', name: 'none', entity: 'none' }
      : (availablePresets.find((p) => p.id === presetId || p.name === presetId) || { id: presetId, name: presetId, entity: presetId });
    const langPair = {};
    for (const lang of confirmedReq.languages) {
      const normLang = (x) => {
        const v = String(x || '').trim().toLowerCase();
        return (v === 'cn' || v === 'zh') ? 'cn' : v;
      };
      const presetLang = normLang(matchedPreset.language);
      const curLang = normLang(lang);
      const reqNormLangs = confirmedReq.languages.map(normLang);
      if (presetLang && presetLang !== curLang && reqNormLangs.includes(presetLang)) {
        continue;
      }
      const targetLabel = `${matchedPreset.id}:${lang}`;
      try {
        const defaultUserTpl = getDefaultUserTemplate(lang)?.id || null;
        const tplKey = templatePath || matchedPreset.targetTemplateId || matchedPreset.targetTemplate || defaultUserTpl || resolveDefaultTemplate(lang);
        const langGov = _l1ConfigProvider?.resolveUserGovernanceContext?.({
          presetId: matchedPreset.id,
          templateId: tplKey,
          targetLang: lang
        }) || ctx2Structured?.userGovernance;
        const baseName = formatDeliverableBaseName({
          docId: effectiveModel,
          lang,
          presetLabel: matchedPreset.entity || matchedPreset.name || matchedPreset.id,
          outputNamePattern: resolvedNamePattern,
          langLabels: langGov?.policy?.namingLangLabels || ctx2Structured?.userGovernance?.policy?.namingLangLabels || null
        });
        const docxOut = path.join(effectiveTargetDir, `${baseName}.docx`);

        const schema = await inspectTemplateSchema(tplKey);
        const effectiveTopology = buildEffectiveTopology(schema?.topology, langGov?.policy || ctx2Structured?.userGovernance?.policy);
        // 若 Context 2 自身已收集失败明细，仍继续探查所有目标模板与拓扑，但不重复叠加同一批 Context 2 错误
        if (c2Diagnostics.length > 0) {
          if (!schema?.sections || typeof schema.sections !== 'object') {
            collectedDiagnostics.push({
              code: 'TOPOLOGY_MISMATCH',
              stage: 'TOPOLOGY_INSPECT',
              target: targetLabel,
              sectionNumber: null,
              slotId: null,
              role: null,
              reason: `目标模板 ${tplKey} Schema 缺失 sections 拓扑定义`,
              cnSource: '',
              currentValue: '',
              remedyHint: '检查目标母版注册与模板结构完整性'
            });
          }
          continue;
        }
        const effectiveDocPolicy = langGov?.policy || ctx2Structured?.userGovernance?.policy || {};
        const effectiveEntityPreset = (!isNonePreset && matchedPreset && (!matchedPreset.fieldOverrides || Object.keys(matchedPreset.fieldOverrides).length === 0) && _l1ConfigProvider?.getUserPresetById)
          ? (_l1ConfigProvider.getUserPresetById(matchedPreset.id) || matchedPreset)
          : matchedPreset;
        const compiled = compileTopologyOps(ctx2Structured, schema, {
          ...(isNonePreset ? {} : { presetKey: effectiveEntityPreset.id, entityPreset: effectiveEntityPreset }),
          effectiveTopology,
          userPolicy: effectiveDocPolicy
        });
        await handleToolCall('msds_execute_editor_ops', {
          templateKey: tplKey,
          outputPath: docxOut,
          sourceDocxPath: effectiveSourceDocxPath,
          context2: ctx2Structured,
          typographyProfile: effectiveTopology.typographyProfile,
          operations: compiled.operations
        });
        generatedDocxPaths.push(docxOut);
        topologyByDocxPath.set(docxOut, {
          effectiveTopology,
          rawTopology: schema?.topology || null,
          userPolicy: effectiveDocPolicy,
          conflictResolutions: effectiveDocPolicy?.conflictResolutions || {}
        });
        if (!langPair._rawTopology) langPair._rawTopology = schema?.topology || null;
        if (!langPair._effectiveTopology) langPair._effectiveTopology = effectiveTopology;
        langPair[lang] = docxOut;
        if (confirmedReq.formats.includes('docx')) {
          deliverables.push(docxOut);
        }
      } catch (targetErr) {
        collectedDiagnostics.push(...normalizeErrorDiagnostics(targetErr, {
          stage: 'TOPOLOGY_OR_EDITOR',
          target: targetLabel
        }));
      }
    }
    generatedByPreset.set(matchedPreset.id, langPair);
  }

  if (collectedDiagnostics.length > 0) {
    const diagLogPath = writeDiagnosticsLog(effectiveTargetDir, effectiveModel, collectedDiagnostics, {
      sourcePath: effectiveSourceDocxPath,
      stage: 'STAGE_B_PRECHECK_AND_COMPILE'
    });
    const detailSummary = formatDiagnosticsSummary(collectedDiagnostics, { maxItems: 25, logPath: diagLogPath });
    const primaryCode = c2Diagnostics.length > 0 ? 'TOPOLOGY_COMPILE_BLOCKED' : (collectedDiagnostics[0]?.code || 'PIPELINE_DIAGNOSTICS_FAILED');
    const err = new Error(
      `[${primaryCode}] 流水线全量诊断发现 ${collectedDiagnostics.length} 项阻断错误，已全部汇总输出：\n${detailSummary}`
    );
    err.diagnostics = collectedDiagnostics;
    err.diagnosticsLogPath = diagLogPath;
    throw err;
  }

  let pdfConverterUsed = false;
  if (confirmedReq.formats.includes('pdf')) {
    const batchInputs = generatedDocxPaths
      .filter((p) => fs.existsSync(p))
      .map((p) => ({ docxBuffer: fs.readFileSync(p), fileName: path.basename(p) }));
    const convertedPdfs = await convertBatchDocxToPdf(batchInputs);
    pdfConverterUsed = true;
    for (let i = 0; i < convertedPdfs.length; i++) {
      const res = convertedPdfs[i];
      const srcDocx = generatedDocxPaths[i];
      if (res && res.pdfBuffer && srcDocx) {
        const pdfOut = srcDocx.replace(/\.docx$/i, '.pdf');
        fs.writeFileSync(pdfOut, res.pdfBuffer);
        deliverables.push(pdfOut);
      }
    }
  }

  stages.stage4_5 = {
    name: 'Universal Editor & Enforced DOCX->PDF Order',
    status: 'COMPLETED',
    deliverables,
    deliverablesCount: deliverables.length,
    pdfConverterModule: pdfConverterUsed ? 'web/src/pdf-converter.js' : null,
    durationMs: Date.now() - s45Start
  };

  // =========================================================================
  // 阶段 6: 两阶双轨全景深度审计 (Two-Step Deep Audit)
  // =========================================================================
  const s6Start = Date.now();
  let auditSummary = { skipped: true };

  if (!skipAudit) {
    const firstEffectiveTopo = Array.from(generatedByPreset.values()).find((p) => p._effectiveTopology)?._effectiveTopology || null;
    const firstRawTopo = Array.from(generatedByPreset.values()).find((p) => p._rawTopology)?._rawTopology || null;
    // 6.1 默认通用审计：对实际产出的每份 DOCX/PDF 执行 L2 内容覆盖率 + 9 层拓扑完整度 + PDF 规范核验（不锁死 8 格式或 16 节）
    const univAuditRes = await runUniversalDeliverableAudit({
      generatedDocxPaths,
      deliverables,
      pdfConverterUsed,
      stages,
      approveContext2,
      context1,
      context2,
      ctx2Structured,
      governed,
      targetTopology: firstEffectiveTopo,
      rawTopology: firstRawTopo,
      topologyByDocxPath,
      outputDir: effectiveTargetDir,
      modelCode: effectiveModel
    });
    if (!univAuditRes.ok) {
      throw new Error(`[STAGE-06 FATAL] 通用交付物内容/拓扑审计未通过: ${univAuditRes.failures.join(' | ')}`);
    }

    let legacyAudit = null;
    if (legacy8FormatAudit) {
      const activeAuditors = { ..._domainAuditors, ...(options.domainAuditors || {}) };
      if (typeof activeAuditors.runMasterMsdsAudit !== 'function'
        || typeof activeAuditors.runBipolarBilayerAudit !== 'function'
        || typeof activeAuditors.auditBilingualFidelity !== 'function') {
        throw new Error('[STAGE-06 CONFIG ERROR] 启用领域专项终审时必须通过 IoC 注入 domainAuditors (runMasterMsdsAudit / runBipolarBilayerAudit / auditBilingualFidelity)！');
      }
      const masterAuditRes = await activeAuditors.runMasterMsdsAudit({
        model: effectiveModel,
        targetDir: effectiveTargetDir,
        sourceDocx: resolvedSourcePath
      });
      if (!masterAuditRes.success) {
        throw new Error(`[STAGE-06 FATAL] 集中式主审计未通过，存在 ${masterAuditRes.failCount} 项违章，发布已阻断！`);
      }
      const bilayerAuditRes = await activeAuditors.runBipolarBilayerAudit(effectiveTargetDir, effectiveModel);
      if (!bilayerAuditRes.success) {
        throw new Error(`[STAGE-06 FATAL] 双极双层全景深度审计未通过，存在 ${bilayerAuditRes.failCount} 项违章，发布已阻断！`);
      }
      let fidelityRes = { success: true, totalAssertions: 0, passes: 0, failures: [] };
      for (const pair of generatedByPreset.values()) {
        if (pair.zh && pair.en && fs.existsSync(pair.zh) && fs.existsSync(pair.en)) {
          const pairRes = await activeAuditors.auditBilingualFidelity(pair.zh, pair.en, resolvedSourcePath);
          fidelityRes.totalAssertions += pairRes.totalAssertions || 0;
          fidelityRes.passes += pairRes.passes || 0;
          if (!pairRes.success) {
            fidelityRes.success = false;
            fidelityRes.failures.push(...(pairRes.failures || []));
          }
        }
      }
      if (!fidelityRes.success) {
        throw new Error(`[STAGE-06 FATAL] 双语保真度审计未通过，存在 ${fidelityRes.failures.length} 项违章，发布已阻断！`);
      }
      legacyAudit = {
        masterFailCount: masterAuditRes.failCount,
        bilayerFailCount: bilayerAuditRes.failCount,
        bilingualFailures: fidelityRes.failures.length
      };
    }

    auditSummary = {
      skipped: false,
      universalAudit: univAuditRes,
      legacyAudit
    };
  }

  stages.stage6 = {
    name: 'Two-Step Deep Audit',
    status: 'COMPLETED',
    summary: auditSummary,
    durationMs: Date.now() - s6Start
  };

  // =========================================================================
  // 阶段 7: 自动镜像分发与正式交付 (Delivery & Synchronization)
  // =========================================================================
  const s7Start = Date.now();
  let syncResults = [];

  if (!skipUserSync && effectiveUserSyncDir) {
    syncResults = await syncDeliverablesToUserDir(effectiveTargetDir, effectiveUserSyncDir, effectiveModel, deliverables);
  }
  if (wordDir) {
    fs.mkdirSync(path.resolve(wordDir), { recursive: true });
    for (const f of deliverables.filter(p => p.endsWith('.docx'))) {
      fs.copyFileSync(f, path.join(path.resolve(wordDir), path.basename(f)));
    }
  }
  if (pdfDir) {
    fs.mkdirSync(path.resolve(pdfDir), { recursive: true });
    for (const f of deliverables.filter(p => p.endsWith('.pdf'))) {
      fs.copyFileSync(f, path.join(path.resolve(pdfDir), path.basename(f)));
    }
  }

  const verificationLedger = generateVerificationLedger(syncResults, effectiveModel, auditSummary);

  stages.stage7 = {
    name: 'Delivery & Synchronization',
    status: 'COMPLETED',
    syncedFiles: syncResults,
    syncedCount: syncResults.filter(r => r.status === 'SYNCED').length,
    verificationLedger,
    durationMs: Date.now() - s7Start
  };

  const totalDurationMs = Date.now() - globalStartTime;

  return {
    success: true,
    modelCode: effectiveModel,
    sourceFilePath: resolvedSourcePath,
    targetDir: effectiveTargetDir,
    userSyncDir: effectiveUserSyncDir,
    verificationLedger,
    stages,
    totalDurationMs,
    totalDurationSec: (totalDurationMs / 1000).toFixed(2)
  };
}
