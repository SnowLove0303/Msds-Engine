import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';
import {
  recognizeTemplateTopology,
  buildTemplateProfile
} from '../template-topology-recognizer.js';
import {
  loadDocx,
  writeCellValue,
  clearSectionValues,
  W_NS
} from '../ooxml-io.js';


let _l1ConfigProvider = null;

export function registerL1ConfigProvider(provider) {
  _l1ConfigProvider = provider || null;
  if (_l1ConfigProvider && typeof TEMPLATE_LIBRARY === 'object') {
    const refreshedTpls = buildDynamicTemplateLibrary();
    for (const k of Object.keys(TEMPLATE_LIBRARY)) delete TEMPLATE_LIBRARY[k];
    Object.assign(TEMPLATE_LIBRARY, refreshedTpls);
  }
  if (_l1ConfigProvider && typeof COMPANY_PRESETS === 'object') {
    const refreshedPresets = loadDynamicCompanyPresets();
    for (const k of Object.keys(COMPANY_PRESETS)) delete COMPANY_PRESETS[k];
    Object.assign(COMPANY_PRESETS, refreshedPresets);
  }
}

export function getRegisteredL1ConfigProvider() {
  return _l1ConfigProvider;
}

export function ensureL1Provider(explicitProvider = null) {
  if (explicitProvider) {
    _l1ConfigProvider = explicitProvider;
    return explicitProvider;
  }
  if (_l1ConfigProvider) return _l1ConfigProvider;
  throw new Error('[L1_CONFIG_PROVIDER_UNREGISTERED] template-editor.js requires an explicit L1ConfigProvider via registerL1ConfigProvider(provider) or options.l1Provider.');
}

const __teFilename = fileURLToPath(import.meta.url);
const __teDirname = path.dirname(__teFilename);
export const REPO_ROOT = path.resolve(__teDirname, '../../..');
export const TEMPLATES_DIR = path.join(REPO_ROOT, 'web/public/templates');

if (!globalThis.DOMParser || !globalThis.XMLSerializer) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.DOMParser = dom.window.DOMParser;
  globalThis.XMLSerializer = dom.window.XMLSerializer;
}


export function resolveExplicitTemplateLanguageIsEn({
  isEnglish = undefined,
  language = undefined,
  topology = null,
  tplInfo = null,
  templateName = ''
} = {}) {
  if (typeof isEnglish === 'boolean') return isEnglish;
  if (typeof language === 'string' && language.trim()) {
    const norm = language.trim().toLowerCase();
    if (/^(?:en|en[-_][a-z]{2}|eng|english)$/.test(norm)) return true;
    if (/^(?:zh|zh[-_][a-z]{2,4}|cn|chi|chinese)$/.test(norm)) return false;
  }
  if (typeof topology?.typographyProfile?.isEnglish === 'boolean') {
    return topology.typographyProfile.isEnglish;
  }
  if (typeof tplInfo?.language === 'string' && tplInfo.language.trim()) {
    return /^(?:en|en[-_][a-z]{2}|eng|english)$/i.test(tplInfo.language.trim());
  }
  if (typeof templateName === 'string' && templateName.trim()) {
    const base = path.basename(templateName, path.extname(templateName));
    if (/(?:^|[^a-zA-Z])(?:en|eng|english)(?:[^a-zA-Z]|$)/i.test(base)) return true;
  }
  return false;
}

export function resolveDefaultTemplate(language = 'zh', customTemplatesDir = null, options = {}) {
  ensureL1Provider(options?.l1Provider || null);
  const rawLang = String(language || 'zh').trim().toLowerCase();
  const shortLang = /^english$/i.test(rawLang)
    ? 'en'
    : (/^chinese$/i.test(rawLang) ? 'zh' : (rawLang.split(/[-_]/)[0] || 'zh'));
  const defaultUserTpl = _l1ConfigProvider?.getDefaultUserTemplate?.(shortLang);
  if (defaultUserTpl?.id) return defaultUserTpl.id;
  const tplDir = customTemplatesDir || TEMPLATES_DIR;
  if (!fs.existsSync(tplDir)) return null;
  const files = fs.readdirSync(tplDir).filter((f) => /\.docx$/i.test(f) && !f.startsWith('~$'));
  const langEscaped = shortLang.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const langPat = shortLang === 'zh'
    ? /(?:^|[_\-.])(?:cn|zh|zh[-_]cn)(?:[_\-.]|$)/i
    : new RegExp(`(?:^|[_\\-.])${langEscaped}(?:[_\\-.]|$)`, 'i');
  const langMatched = files.find((f) => langPat.test(path.basename(f, path.extname(f))));
  if (langMatched) return path.join(tplDir, langMatched);
  return options?.fallbackToFirst && files[0] ? path.join(tplDir, files[0]) : null;
}

export function resolveTemplateFile(fileName) {
  return path.join(TEMPLATES_DIR, fileName);
}

function buildDynamicTemplateLibrary() {
  const lib = {};
  try {
    const dbTemplates = _l1ConfigProvider?.listUserTemplates?.() || [];
    for (const tpl of dbTemplates) {
      if (!tpl?.id) continue;
      const fp = tpl.filePath && fs.existsSync(tpl.filePath)
        ? tpl.filePath
        : (tpl.fileName ? resolveTemplateFile(tpl.fileName) : null);
      if (fp && fs.existsSync(fp)) {
        lib[tpl.id] = {
          key: tpl.id,
          name: tpl.name || path.basename(fp, '.docx'),
          language: tpl.language || 'zh',
          company: tpl.entity || '',
          templatePath: fp
        };
      }
    }
  } catch (err) {
    console.warn('[template-editor] manifest load failed, falling back to templates dir:', err?.message || err);
  }
  if (fs.existsSync(TEMPLATES_DIR)) {
    for (const entry of fs.readdirSync(TEMPLATES_DIR, { withFileTypes: true })) {
      if (!entry.isFile() || !/\.docx$/i.test(entry.name) || entry.name.startsWith('~$')) continue;
      const key = entry.name.replace(/\.docx$/i, '');
      if (!lib[key]) {
        lib[key] = {
          key,
          name: key,
          language: resolveExplicitTemplateLanguageIsEn({ templateName: key }) ? 'en' : 'zh',
          company: '',
          templatePath: resolveTemplateFile(entry.name)
        };
      }
    }
  }
  return lib;
}

export const TEMPLATE_LIBRARY = buildDynamicTemplateLibrary();

export function loadDynamicCompanyPresets() {
  try {
    const dbPresets = _l1ConfigProvider?.listUserPresets?.() || [];
    const out = {};
    for (const p of dbPresets) {
      if (p?.id) out[p.id] = p;
    }
    return out;
  } catch (err) {
    console.warn('[template-editor] loadDynamicCompanyPresets failed:', err?.message || err);
    return {};
  }
}

export const COMPANY_PRESETS = loadDynamicCompanyPresets();

/**
 * 动态注册用户上传的新模板 (Register Custom Template)
 */
export async function registerCustomTemplate(docxPathOrBuffer, meta = {}) {
  ensureL1Provider(meta?.l1Provider || null);
  let buf = docxPathOrBuffer;
  let tplName = meta.name || 'custom_template.docx';

  if (typeof docxPathOrBuffer === 'string') {
    if (!fs.existsSync(docxPathOrBuffer)) {
      throw new Error(`Template file not found at ${docxPathOrBuffer}`);
    }
    buf = fs.readFileSync(docxPathOrBuffer);
    tplName = path.basename(docxPathOrBuffer);
  }

  const customKey = meta.key || `custom_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const targetDir = path.join(process.cwd(), 'web/public/templates/custom');
  if (!fs.existsSync(targetDir)) fs.mkdirSync(targetDir, { recursive: true });

  const targetPath = path.join(targetDir, `${customKey}_${tplName}`);
  fs.writeFileSync(targetPath, buf);

  const tplEntry = {
    key: customKey,
    name: meta.name || tplName,
    language: resolveExplicitTemplateLanguageIsEn({
      isEnglish: meta.isEnglish,
      language: meta.language,
      templateName: tplName
    }) ? 'en' : 'zh',
    company: meta.company || 'Custom',
    templatePath: targetPath,
    isCustom: true,
    registeredAt: new Date().toISOString()
  };

  TEMPLATE_LIBRARY[customKey] = tplEntry;

  // 立即反射获取其 Schema
  const schema = await inspectTemplateSchema(customKey);
  return {
    success: true,
    templateKey: customKey,
    templateInfo: tplEntry,
    schema
  };
}



/**
 * 检索模板拓扑结构元数据 (Inspect Template Schema)
 */
export function resolveUserTemplateRecord(templateKey) {
  if (!templateKey || typeof templateKey !== 'string') return null;
  if (TEMPLATE_LIBRARY[templateKey] || (templateKey && fs.existsSync(templateKey))) return null;
  try {
    const rec = _l1ConfigProvider?.getUserTemplateById?.(templateKey, { includeBlob: true });
    return rec && rec.docxBuffer ? rec : null;
  } catch (err) {
    console.warn(`[template-editor] resolveUserTemplateRecord failed for ${templateKey}:`, err?.message || err);
    return null;
  }
}

export function resolveDefaultTemplateKeyOrFirst() {
  try {
    const def = _l1ConfigProvider?.getDefaultUserTemplate?.();
    if (def?.id) return def.id;
  } catch (err) {
    console.warn('[template-editor] getDefaultUserTemplate failed, falling back to TEMPLATE_LIBRARY:', err?.message || err);
  }
  const keys = Object.keys(TEMPLATE_LIBRARY);
  return keys[0] || null;
}

export function matchesQueryTokens(query, fields = [], langValue = '') {
  const tokens = String(query || '').trim().split(/[\s_-]+/).filter(Boolean);
  if (tokens.length === 0) return false;
  const targetStr = fields.filter(Boolean).join(' ').toLowerCase();
  const normLang = String(langValue || '').trim().toLowerCase();
  return tokens.every((tk) => {
    const lower = tk.toLowerCase();
    if (/^(?:cn|zh)$/.test(lower)) return /^(?:zh|cn)/i.test(normLang) || /(?:^|[^a-z])cn(?:[^a-z]|$)/i.test(targetStr);
    if (lower === 'en') return /^(?:en)/i.test(normLang) || /(?:^|[^a-z])en(?:[^a-z]|$)/i.test(targetStr);
    return targetStr.includes(lower);
  });
}

export function resolveTemplateSource(templateKey, options = {}) {
  const effectiveKey = templateKey || resolveDefaultTemplateKeyOrFirst();
  const userRec = resolveUserTemplateRecord(effectiveKey);
  if (userRec) {
    const fileName = userRec.fileName || `${userRec.name || userRec.id}.docx`;
    const isEn = resolveExplicitTemplateLanguageIsEn({ language: userRec.language, templateName: fileName });
    return {
      userRec,
      tplInfo: {
        key: userRec.id,
        name: userRec.name || path.basename(fileName, '.docx'),
        language: isEn ? 'en' : 'zh',
        company: options.company || userRec.company || null,
        templatePath: null
      },
      buf: Buffer.isBuffer(userRec.docxBuffer) ? userRec.docxBuffer : Buffer.from(userRec.docxBuffer),
      fileName
    };
  }

  if (typeof effectiveKey === 'string' && fs.existsSync(effectiveKey)) {
    const absPath = path.resolve(effectiveKey);
    const isEn = resolveExplicitTemplateLanguageIsEn({ templateName: absPath });
    const fileName = path.basename(absPath);
    return {
      userRec: null,
      tplInfo: {
        key: 'custom_path',
        name: path.basename(absPath, '.docx'),
        language: isEn ? 'en' : 'zh',
        company: options.company || null,
        templatePath: absPath
      },
      buf: fs.readFileSync(absPath),
      fileName
    };
  }

  const normalizedKey = String(effectiveKey || '').trim().replace(/\s+/g, '_');
  let libInfo = TEMPLATE_LIBRARY[effectiveKey] || TEMPLATE_LIBRARY[normalizedKey];
  if (!libInfo && effectiveKey) {
    const dbTpls = _l1ConfigProvider?.listUserTemplates?.() || [];
    const matchedDb = dbTpls.find((tpl) => matchesQueryTokens(
      effectiveKey,
      [tpl.id, tpl.name, tpl.language, tpl.entity, tpl.fileName],
      tpl.language
    ));
    if (matchedDb?.id) {
      const matchedDbFull = _l1ConfigProvider?.getUserTemplateById?.(matchedDb.id, { includeBlob: true });
      if (matchedDbFull?.docxBuffer) {
        const fileName = matchedDbFull.fileName || `${matchedDbFull.name || matchedDbFull.id}.docx`;
        const isEn = resolveExplicitTemplateLanguageIsEn({ language: matchedDbFull.language, templateName: fileName });
        return {
          userRec: matchedDbFull,
          tplInfo: {
            key: matchedDbFull.id,
            name: matchedDbFull.name || path.basename(fileName, '.docx'),
            language: isEn ? 'en' : 'zh',
            company: options.company || matchedDbFull.entity || null,
            templatePath: null
          },
          buf: Buffer.isBuffer(matchedDbFull.docxBuffer) ? matchedDbFull.docxBuffer : Buffer.from(matchedDbFull.docxBuffer),
          fileName
        };
      }
    }
    libInfo = Object.values(TEMPLATE_LIBRARY).find((entry) => matchesQueryTokens(
      effectiveKey,
      [entry.key, entry.name, entry.language, entry.company],
      entry.language
    ));
  }
  if (!libInfo || !fs.existsSync(libInfo.templatePath)) {
    throw new Error(`Template not found for key: ${effectiveKey}`);
  }
  return {
    userRec: null,
    tplInfo: libInfo,
    buf: fs.readFileSync(libInfo.templatePath),
    fileName: path.basename(libInfo.templatePath)
  };
}

export async function inspectTemplateSchema(templateKey = null, options = {}) {
  const explicitL1 = options?.l1Provider || (typeof templateKey === 'object' && templateKey !== null && !Buffer.isBuffer(templateKey) ? templateKey.l1Provider : null);
  ensureL1Provider(explicitL1 || null);
  if (typeof templateKey === 'object' && templateKey !== null && !Buffer.isBuffer(templateKey)) {
    templateKey = templateKey.templateKey ?? null;
  }
  const { tplInfo, buf, fileName } = resolveTemplateSource(templateKey);
  const engine = await loadDocx(buf, fileName);

  const sectionsSchema = {};
  for (const record of engine.records || []) {
    const secNum = record.sectionNumber;
    const tblNode = record.tableNode || record.node;
    const gridCols = tblNode ? Array.from(tblNode.getElementsByTagNameNS(W_NS, 'gridCol')) : [];
    const gridWidths = gridCols.map(c => Number(c.getAttributeNS(W_NS, 'w') || c.getAttribute('w:w') || 0));

    const rowsInfo = (record.rows || []).map((row, rIdx) => {
      const cells = row.cells.map((cell, cIdx) => {
        const pNode = cell.node?.getElementsByTagNameNS?.(W_NS, 'p')?.[0];
        const pPr = pNode?.getElementsByTagNameNS?.(W_NS, 'pPr')?.[0];
        const jcEl = pPr?.getElementsByTagNameNS?.(W_NS, 'jc')?.[0];
        const indEl = pPr?.getElementsByTagNameNS?.(W_NS, 'ind')?.[0];
        const tcPr = cell.node?.getElementsByTagNameNS?.(W_NS, 'tcPr')?.[0];
        const vAlignEl = tcPr?.getElementsByTagNameNS?.(W_NS, 'vAlign')?.[0];
        const vMergeEl = tcPr?.getElementsByTagNameNS?.(W_NS, 'vMerge')?.[0];
        const jc = jcEl ? (jcEl.getAttributeNS(W_NS, 'val') || jcEl.getAttribute('w:val') || null) : null;
        const vAlign = vAlignEl ? (vAlignEl.getAttributeNS(W_NS, 'val') || vAlignEl.getAttribute('w:val') || null) : null;
        const vMerge = vMergeEl ? (vMergeEl.getAttributeNS(W_NS, 'val') || vMergeEl.getAttribute('w:val') || 'continue') : null;
        const hasIndent = Boolean(indEl && indEl.attributes && indEl.attributes.length > 0);
        return {
          cellIndex: cIdx,
          text: (cell.text || '').trim(),
          isLabel: cIdx === 0,
          gridSpan: Number(cell.node?.getAttributeNS?.(W_NS, 'gridSpan') || cell.node?.getAttribute?.('w:gridSpan') || '1'),
          jc,
          vAlign,
          vMerge,
          hasIndent
        };
      });
      const c0Txt = cells[0]?.text || '';
      let alignmentPolicy = 'KV_TWO_COL';
      if (rIdx === 0) {
        alignmentPolicy = 'SECTION_TITLE';
      } else if (cells.length >= 3 && cells.some(c => c.jc === 'center')) {
        alignmentPolicy = 'MULTI_COL_CENTER';
      } else if (cells.length === 1) {
        alignmentPolicy = 'FULL_WIDTH_LEFT';
      }
      const trPr = row.node?.getElementsByTagNameNS?.(W_NS, 'trPr')?.[0];
      const gridBeforeEl = trPr?.getElementsByTagNameNS?.(W_NS, 'gridBefore')?.[0];
      const gridBefore = Number(gridBeforeEl?.getAttributeNS?.(W_NS, 'val') || gridBeforeEl?.getAttribute?.('w:val') || '0') || 0;
      return {
        rowIndex: rIdx,
        cellsCount: row.cells.length,
        gridBefore,
        alignmentPolicy,
        zeroIndentRequired: alignmentPolicy === 'MULTI_COL_CENTER',
        cells
      };
    });

    sectionsSchema[secNum] = {
      sectionNumber: secNum,
      title: record.title || '',
      columnCount: gridCols.length || (record.rows?.[0]?.cells?.length || 2),
      gridWidthsTwips: gridWidths,
      rowsCount: record.rows?.length || 0,
      rows: rowsInfo
    };
  }

  const topologyBlueprint = await recognizeTemplateTopology(buf, { templateKey: tplInfo.key, templateName: tplInfo.name });
  const topologyProfile = topologyBlueprint ? buildTemplateProfile(topologyBlueprint) : null;
  for (const tSec of topologyProfile?.sections || []) {
    const sObj = sectionsSchema[tSec.sectionNumber];
    if (!sObj) continue;
    sObj.hasExternalTitle = Boolean(tSec.hasExternalTitle);
    if (tSec.externalHeadingStyle) sObj.externalHeadingStyle = tSec.externalHeadingStyle;
  }
  const geometryProfile = topologyProfile?.geometryProfile || { sectionsCount: Object.keys(sectionsSchema).length };
  const typographyProfile = topologyProfile?.typographyProfile || null;

  return {
    templateKey: tplInfo.key,
    name: tplInfo.name,
    language: tplInfo.language,
    company: tplInfo.company,
    geometryProfile,
    typographyProfile,
    templateProfile: topologyProfile,
    topology: topologyProfile,
    sections: sectionsSchema,
    availableChannels: [
      'createWorkSession',
      'clearTemplateValues',
      'clearSectionValues',
      'restoreSection',
      'writeCellValue',
      'writeRichText',
      'writeFullWidthSection',
      'formatSection9LaserTabs',
      'deleteRow',
      'deleteColumn',
      'mergeCells',
      'insertRow',
      'peekCell',
      'peekRow',
      'checkpoint',
      'rollback',
      'applyCompanyPreset',
      'saveSession',
      'getSectionTopology',
      'reshapeTableRows',
      'morphToFullWidth',
      'morphToMultiColumn',
      'insertRowAfter',
      'applyAdaptiveRuler',
      'enforceFlushLeftValues',
      'validateTopologicalInvariants'
    ]
  };
}

/**
 * 将 9 层标准拓扑包 (MsdsEngineStandardTopology) 映射为编辑器会话画像
 * @param {Object} topologyBundle
 */
export function buildEditorProfileFromTopology(topologyBundle) {
  if (!topologyBundle || typeof topologyBundle !== 'object') return null;
  const sections = Array.isArray(topologyBundle.sections) ? topologyBundle.sections : [];
  const widthCounts = new Map();
  const twoColCounts = new Map();
  const rowTemplatesBySection = {};

  for (const sec of sections) {
    const widths = Array.isArray(sec.columnWidths) ? sec.columnWidths.filter(w => Number(w) > 0) : [];
    const totalW = widths.reduce((a, b) => a + b, 0);
    if (totalW > 0) widthCounts.set(totalW, (widthCounts.get(totalW) || 0) + 1);
    if (widths.length === 2) {
      const key = `${widths[0]}:${widths[1]}`;
      twoColCounts.set(key, (twoColCounts.get(key) || 0) + 1);
    }
    if (sec.rowTemplates) {
      rowTemplatesBySection[sec.sectionNumber] = sec.rowTemplates;
    }
  }

  let standardTableWidthDxa = null;
  let maxW = 0;
  for (const [w, c] of widthCounts.entries()) {
    if (c > maxW) {
      maxW = c;
      standardTableWidthDxa = w;
    }
  }

  let standardTwoColGridDxa = null;
  let maxTwo = 0;
  for (const [k, c] of twoColCounts.entries()) {
    if (c > maxTwo) {
      maxTwo = c;
      standardTwoColGridDxa = k.split(':').map(Number);
    }
  }

  return {
    geometryProfile: {
      standardTableWidthDxa,
      standardTwoColGridDxa,
      standardRowHeightDxa: topologyBundle.geometryProfile?.standardRowHeightDxa || null,
      rowHeightRule: topologyBundle.geometryProfile?.rowHeightRule || null,
      standardCellMargins: topologyBundle.geometryProfile?.standardCellMargins || null,
      sectionsCount: sections.length
    },
    typographyProfile: topologyBundle.typographyProfile || null,
    docDefaults: topologyBundle.docDefaults || null,
    pageFormat: topologyBundle.pageFormat || null,
    headerFooterTopology: topologyBundle.headerFooterTopology || null,
    bodyFlow: topologyBundle.bodyFlow || null,
    rowTemplatesBySection
  };
}

/**
 * 创建独立工作会话 (Create Isolated Work Session)
 * 支持传入 templateKey/路径，或直接传入 topologyBundle / topologySlot / docxBuffer 驱动纯动态拓扑编辑
 */
