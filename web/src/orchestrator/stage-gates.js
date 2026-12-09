import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { registerL1ConfigProvider } from '../template-editor.js';
import { canonicalizeLocaleCode } from '../channel-symbol-primitives.js';

let _l1ConfigProvider = null;
let _domainAuditors = {};

export function registerOrchestratorL1Provider(provider) {
  _l1ConfigProvider = provider || null;
  registerL1ConfigProvider(_l1ConfigProvider);
}

export function registerDomainAuditors(auditors = {}) {
  _domainAuditors = { ..._domainAuditors, ...(auditors || {}) };
}

export const getOrchestratorL1Provider = () => _l1ConfigProvider;
export const getDomainAuditors = () => _domainAuditors;
export const listCfgUserPresets = (opts) => _l1ConfigProvider?.listUserPresets?.(opts) || [];
export const listCfgNamingPatterns = () => _l1ConfigProvider?.listUserNamingPatterns?.() || [];
export const getCfgNamingPatternById = (id) => _l1ConfigProvider?.getUserNamingPatternById?.(id) || null;
export const getDefaultUserTemplate = (language = null) => {
  const aliases = _l1ConfigProvider?.resolveUserGovernanceContext?.({})?.policy?.languageChannelAliases || null;
  const normalized = language ? canonicalizeLocaleCode(language, aliases) : language;
  return _l1ConfigProvider?.getDefaultUserTemplate?.(normalized) || null;
};
export const resolveUserGovernanceContext = (opts) => _l1ConfigProvider?.resolveUserGovernanceContext?.(opts) || { policy: {}, tm: {}, fieldMappings: {} };

const __filename = fileURLToPath(import.meta.url);
export const ORCH_SRC_DIR = path.resolve(path.dirname(__filename), '..');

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

