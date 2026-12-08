import fs from 'fs';
import path from 'path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'url';
import { JSDOM } from 'jsdom';
import { verifyFactFingerprints } from './context-universal-governor.js';
import { computeSafeSeqTabStopDxa, resolveDocumentMultiColTabStopDxa, resolvePhysicalRowRoleKey } from './topology-classification-schema.js';

let _l1ConfigProvider = null;

export function registerL1ConfigProvider(provider) {
  _l1ConfigProvider = provider || null;
}

async function ensureL1Provider(explicitProvider = null) {
  if (explicitProvider) {
    _l1ConfigProvider = explicitProvider;
    return explicitProvider;
  }
  if (_l1ConfigProvider) return _l1ConfigProvider;
  const mod = await import('./user-config-db.js');
  _l1ConfigProvider = mod;
  return mod;
}

const __teFilename = fileURLToPath(import.meta.url);
const __teDirname = path.dirname(__teFilename);
const REPO_ROOT = path.resolve(__teDirname, '../..');
const TEMPLATES_DIR = path.join(REPO_ROOT, 'web/public/templates');

if (!globalThis.DOMParser || !globalThis.XMLSerializer) {
  const dom = new JSDOM('<!doctype html><html><body></body></html>');
  globalThis.DOMParser = dom.window.DOMParser;
  globalThis.XMLSerializer = dom.window.XMLSerializer;
}

import {
  loadDocx,
  writeCellValue,
  writeCellLabel,
  clearSectionValues,
  restoreSectionToTemplate,
  deleteRow as deleteDocxRow,
  renderFullWidthRow,
  suppressOversizedRowHeights,
  suppressTrailingDocumentParagraph,
  enableCrossPageBreaksForAllSections,
  healAllTableTopologies,
  enforceTableStandardBorders,
  stampDocumentIdentity,
  updateHeaderFooterData,
  W_NS
} from './ooxml-io.js';
import {
  applyGlobalTypographyProjection,
  bindEntityPresetToDocument,
  renderUniversalFullWidthRow,
  deleteTableColumn,
  mergeRowCells,
  cloneAndInsertRow,
  writeRichTextToCell,
  parseChemicalFormulaRuns
} from './universal-editor-primitives.js';
import { buildEffectiveTopology, resolveUnifiedRoleParam } from './topology-classification-schema.js';
import { shouldApplyRowCantSplit, bindLeadingIntroKeepNext } from './topology-pagination-primitives.js';
import { recognizeTemplateTopology, buildTemplateProfile, TOPOLOGY_SCHEMA_VERSION } from './template-topology-recognizer.js';
import { BORDER_RESOLUTION_TAG, resolveRuntimeTableBorderPolicy, resolveFullWidthRowBorderOptions } from './topology-border-primitives.js';
import { defaultTopologySlot } from './topology-plugin-slot.js';

export function resolveDefaultTemplate(language = 'zh', customTemplatesDir = null) {
  const isEn = /^(?:en|english)$/i.test(String(language || 'zh').trim());
  const defaultUserTpl = _l1ConfigProvider?.getDefaultUserTemplate?.(isEn ? 'en' : 'zh');
  if (defaultUserTpl?.id) return defaultUserTpl.id;
  const tplDir = customTemplatesDir || TEMPLATES_DIR;
  if (!fs.existsSync(tplDir)) return null;
  const files = fs.readdirSync(tplDir).filter((f) => /\.docx$/i.test(f) && !f.startsWith('~$'));
  const langMatched = files.find((f) => (isEn ? /_EN_|_en\.|\.en\./i.test(f) : /_CN_|_ZH_|_zh\.|\.zh\./i.test(f)));
  return path.join(tplDir, langMatched || files[0] || '') || null;
}

function resolveTemplateFile(fileName) {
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
          language: /_EN\b|\bEN\b/i.test(key) ? 'en' : 'zh',
          company: '',
          templatePath: resolveTemplateFile(entry.name)
        };
      }
    }
  }
  return lib;
}

export const TEMPLATE_LIBRARY = buildDynamicTemplateLibrary();

function loadDynamicCompanyPresets() {
  try {
    const dbPresets = _l1ConfigProvider?.listUserPresets?.() || [];
    const out = {};
    for (const p of dbPresets) {
      if (p?.id) out[p.id] = p;
    }
    return out;
  } catch {
    return {};
  }
}

const COMPANY_PRESETS = loadDynamicCompanyPresets();

/**
 * 动态注册用户上传的新模板 (Register Custom Template)
 */
export async function registerCustomTemplate(docxPathOrBuffer, meta = {}) {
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
    language: meta.language || (/en|english/i.test(tplName) ? 'en' : 'zh'),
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
 * 模板自发现剖析器 (Template Auto-Profiler)
 * 从任意加载的 .docx 模板真实 XML 中动态提取几何与角色字阶画像，避免硬编码导致换模板崩溃。
 */
export function detectTemplateProfile(engine, isEnTpl = false) {
  const pickMode = (countsMap, fallback) => {
    let best = fallback;
    let maxC = 0;
    for (const [k, c] of countsMap.entries()) {
      if (c > maxC) {
        maxC = c;
        best = k;
      }
    }
    return best;
  };

  // 1. 探测主表宽众数 (5000..15000 dxa 合法区间过滤异常脏表)
  const tblWidthCounts = new Map();
  const twoColCounts = new Map();
  const seqSzCounts = new Map();
  const seqFontCounts = new Map();
  const labelSzCounts = new Map();
  const labelFontCounts = new Map();
  const valueSzCounts = new Map();
  const valueFontCounts = new Map();
  const tabTierACounts = new Map();
  const tabTierBCounts = new Map();

  const CJK_FONT_RE = /宋体|SimSun|微软雅黑|Microsoft YaHei|黑体|SimHei|楷体|仿宋/i;
  for (const record of engine?.records || []) {
    const secNum = record.sectionNumber;
    if (!secNum || secNum < 1) continue;
    const tblNode = record.tableNode || record.node || record.rows?.[0]?.node?.parentNode;
    if (tblNode) {
      const tblWEl = tblNode.getElementsByTagNameNS(W_NS, 'tblPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tblW')?.[0];
      const tblW = Number(tblWEl?.getAttributeNS(W_NS, 'w') || tblWEl?.getAttribute('w:w') || 0);
      if (tblW >= 5000 && tblW <= 15000) {
        tblWidthCounts.set(tblW, (tblWidthCounts.get(tblW) || 0) + 1);
      }
      const gcs = Array.from(tblNode.getElementsByTagNameNS(W_NS, 'gridCol'));
      if (gcs.length > 0) {
        const widths = gcs.map(c => Number(c.getAttributeNS(W_NS, 'w') || c.getAttribute('w:w') || 0));
        const gSum = widths.reduce((a, b) => a + b, 0);
        if (gSum >= 5000 && gSum <= 15000) {
          tblWidthCounts.set(gSum, (tblWidthCounts.get(gSum) || 0) + 1);
        }
        if (widths.length === 2 && widths[0] >= 1000 && widths[1] >= 1000 && gSum >= 5000 && gSum <= 15000) {
          const key = `${widths[0]}:${widths[1]}`;
          twoColCounts.set(key, (twoColCounts.get(key) || 0) + 1);
        }
      }
    }

    for (const row of (record.rows || []).slice(1)) {
      const cells = row.cells || [];
      const c0 = cells[0];
      if (c0?.node) {
        const ps = Array.from(c0.node.getElementsByTagNameNS(W_NS, 'p'));
    if ((row.cells?.length || 0) === 1 && ps.length > 1) continue;
        for (const p of ps) {
          const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
          for (const r of runs) {
            const rTxt = (r.textContent || '').trim();
            if (!rTxt) continue;
            const rPr = r.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
            const sz = rPr?.getElementsByTagNameNS(W_NS, 'sz')?.[0]?.getAttributeNS(W_NS, 'val')
              || rPr?.getElementsByTagNameNS(W_NS, 'sz')?.[0]?.getAttribute('w:val');
            const rFonts = rPr?.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
            const asciiFont = rFonts?.getAttributeNS(W_NS, 'ascii') || rFonts?.getAttribute('w:ascii');
            const eaFont = rFonts?.getAttributeNS(W_NS, 'eastAsia') || rFonts?.getAttribute('w:eastAsia');
            const hasTab = r.getElementsByTagNameNS(W_NS, 'tab').length > 0;
            const isDirtyEnCjkRun = isEnTpl && CJK_FONT_RE.test(asciiFont || '');
            if (isDirtyEnCjkRun) continue;
            const isValidEnSz = !isEnTpl || (sz && sz !== '24') || Boolean(asciiFont && !CJK_FONT_RE.test(asciiFont) && sz !== '24');
            if (/^\d+\.\d+$/.test(rTxt) && hasTab) {
              if (sz && isValidEnSz) seqSzCounts.set(sz, (seqSzCounts.get(sz) || 0) + 1);
              if (asciiFont && (!isEnTpl || !CJK_FONT_RE.test(asciiFont))) seqFontCounts.set(asciiFont, (seqFontCounts.get(asciiFont) || 0) + 1);
            } else if (cells.length === 2) {
              if (sz && isValidEnSz) labelSzCounts.set(sz, (labelSzCounts.get(sz) || 0) + 1);
              const f = isEnTpl ? (asciiFont && !CJK_FONT_RE.test(asciiFont) ? asciiFont : null) : (eaFont || asciiFont);
              if (f) labelFontCounts.set(f, (labelFontCounts.get(f) || 0) + 1);
            }
          }
        }
      }

      const valCell = cells[1];
      if (valCell?.node) {
        const runs = Array.from(valCell.node.getElementsByTagNameNS(W_NS, 'r'));
        for (const r of runs) {
          if (!(r.textContent || '').trim()) continue;
          const rPr = r.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
          const sz = rPr?.getElementsByTagNameNS(W_NS, 'sz')?.[0]?.getAttributeNS(W_NS, 'val')
            || rPr?.getElementsByTagNameNS(W_NS, 'sz')?.[0]?.getAttribute('w:val');
          const rFonts = rPr?.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
          const asciiFont = rFonts?.getAttributeNS(W_NS, 'ascii') || rFonts?.getAttribute('w:ascii');
          const eaFont = rFonts?.getAttributeNS(W_NS, 'eastAsia') || rFonts?.getAttribute('w:eastAsia');
          const isDirtyEnCjkRun = isEnTpl && CJK_FONT_RE.test(asciiFont || '');
          if (isDirtyEnCjkRun) continue;
          if (sz && (!isEnTpl || sz !== '24')) valueSzCounts.set(sz, (valueSzCounts.get(sz) || 0) + 1);
          const f = isEnTpl ? (asciiFont && !CJK_FONT_RE.test(asciiFont) ? asciiFont : null) : (eaFont || asciiFont);
          if (f) valueFontCounts.set(f, (valueFontCounts.get(f) || 0) + 1);
        }
      }
    }
  }

  const standardTableWidthDxa = Number(pickMode(tblWidthCounts, 0)) || null;
  const twoColStr = twoColCounts.size > 0
    ? pickMode(twoColCounts, '')
    : (standardTableWidthDxa ? `${Math.round(standardTableWidthDxa * 0.36)}:${standardTableWidthDxa - Math.round(standardTableWidthDxa * 0.36)}` : '');
  const [rawC0, rawC1] = twoColStr ? twoColStr.split(':').map(Number) : [null, null];
  let col0 = rawC0 || (standardTableWidthDxa ? Math.round(standardTableWidthDxa * 0.36) : null);
  let col1 = rawC1 || (standardTableWidthDxa && col0 ? (standardTableWidthDxa - col0) : null);
  if (standardTableWidthDxa && col0 && col1 && (col0 + col1 !== standardTableWidthDxa)) {
    if (col0 >= standardTableWidthDxa - 1000) col0 = Math.round(standardTableWidthDxa * 0.36);
    col1 = standardTableWidthDxa - col0;
  }

  const geometryProfile = {
    standardTableWidthDxa,
    standardTwoColGridDxa: [col0, col1]
  };

  const detectedValSz = isEnTpl ? '19' : pickMode(valueSzCounts, '24');
  const detectedLabelSz = isEnTpl ? detectedValSz : pickMode(labelSzCounts, detectedValSz);
  const detectedSeqSz = isEnTpl ? detectedValSz : pickMode(seqSzCounts, '21');
  const detectedFont = isEnTpl
    ? (valueFontCounts.size > 0 && !valueFontCounts.has('Times New Roman') ? pickMode(valueFontCounts, 'Arial') : 'Arial')
    : pickMode(valueFontCounts, pickMode(labelFontCounts, '宋体'));
  const detectedSeqFont = isEnTpl ? detectedFont : pickMode(seqFontCounts, 'Times New Roman');
  const detectedIndents = [];
  for (const rec of engine.records || []) {
    for (const row of rec.rows || []) {
      const p = row.cells?.[0]?.node?.getElementsByTagNameNS(W_NS, 'p')?.[0];
      const ind = p?.getElementsByTagNameNS(W_NS, 'ind')?.[0];
      const leftVal = Number(ind?.getAttributeNS(W_NS, 'left') || ind?.getAttribute('w:left'));
      if (Number.isFinite(leftVal) && leftVal > 0) detectedIndents.push(leftVal);
    }
  }
  const uniqueIndents = Array.from(new Set(detectedIndents)).filter(v => v >= 240).sort((a, b) => a - b);
  const tierA = uniqueIndents[0] || 0;
  const tierB = uniqueIndents.find(v => v > tierA) || tierA;

  const typographyProfile = {
    isEnglish: isEnTpl,
    fontFamily: detectedFont,
    seqFontFamily: detectedSeqFont,
    labelFontSize: detectedLabelSz,
    seqFontSize: detectedSeqSz,
    valueFontSize: detectedValSz,
    tabStops: { tierA, tierB }
  };

  return { geometryProfile, typographyProfile };
}

/**
 * 检索模板拓扑结构元数据 (Inspect Template Schema)
 */
function resolveUserTemplateRecord(templateKey) {
  if (!templateKey || typeof templateKey !== 'string') return null;
  if (TEMPLATE_LIBRARY[templateKey] || fs.existsSync(templateKey)) return null;
  try {
    const rec = _l1ConfigProvider?.getUserTemplateById?.(templateKey, { includeBlob: true });
    return rec && rec.docxBuffer ? rec : null;
  } catch {
    return null;
  }
}

function resolveDefaultTemplateKeyOrFirst() {
  try {
    const def = _l1ConfigProvider?.getDefaultUserTemplate?.();
    if (def?.id) return def.id;
  } catch (err) {
    console.warn('[template-editor] getDefaultUserTemplate failed, falling back to TEMPLATE_LIBRARY:', err?.message || err);
  }
  const keys = Object.keys(TEMPLATE_LIBRARY);
  return keys[0] || null;
}

function resolveTemplateSource(templateKey, options = {}) {
  const effectiveKey = templateKey || resolveDefaultTemplateKeyOrFirst();
  const userRec = resolveUserTemplateRecord(effectiveKey);
  if (userRec) {
    const fileName = userRec.fileName || `${userRec.name || userRec.id}.docx`;
    const isEn = userRec.language ? userRec.language === 'en' : /_EN|English/i.test(fileName);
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
    const isEn = /_EN|English/i.test(absPath);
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
    const tokens = String(effectiveKey).trim().split(/[\s_-]+/).filter(Boolean);
    libInfo = Object.values(TEMPLATE_LIBRARY).find((entry) => {
      const targetStr = `${entry.key} ${entry.name} ${entry.language} ${entry.company}`.toLowerCase();
      return tokens.every((tk) => {
        const lower = tk.toLowerCase();
        if (lower === 'cn' || lower === 'zh') return entry.language === 'zh' || targetStr.includes('cn');
        if (lower === 'en') return entry.language === 'en' || targetStr.includes('en');
        return targetStr.includes(lower);
      });
    });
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

export async function inspectTemplateSchema(templateKey = null) {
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

  const isEnTpl = tplInfo.language === 'en';
  const { geometryProfile, typographyProfile } = detectTemplateProfile(engine, isEnTpl);
  const topologyBlueprint = await recognizeTemplateTopology(buf, { templateKey: tplInfo.key });
  const topologyProfile = topologyBlueprint ? buildTemplateProfile(topologyBlueprint) : null;

  return {
    templateKey: tplInfo.key,
    name: tplInfo.name,
    language: tplInfo.language,
    company: tplInfo.company,
    geometryProfile,
    typographyProfile: topologyProfile?.typographyProfile || typographyProfile,
    templateProfile: topologyProfile || { geometryProfile, typographyProfile },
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
export async function createWorkSession(templateKeyOrOptions = null, workingDir = null) {
  await ensureL1Provider(typeof templateKeyOrOptions === 'object' ? templateKeyOrOptions?.l1Provider : null);
  let templateKey = templateKeyOrOptions || resolveDefaultTemplateKeyOrFirst();
  let modelCode = null;
  let topologyBundle = null;
  let docxBuffer = null;
  let legacyCompat = null;

  if (typeof templateKeyOrOptions === 'object' && templateKeyOrOptions !== null) {
    templateKey = templateKeyOrOptions.templateKey || resolveDefaultTemplateKeyOrFirst();
    workingDir = templateKeyOrOptions.workingDir || workingDir;
    modelCode = templateKeyOrOptions.modelCode || null;
    docxBuffer = templateKeyOrOptions.docxBuffer || null;
    legacyCompat = templateKeyOrOptions.legacyCompat ?? null;
    if (templateKeyOrOptions.topologyBundle) {
      topologyBundle = templateKeyOrOptions.topologyBundle;
    } else if (templateKeyOrOptions.topologySlot?.isMounted?.()) {
      topologyBundle = templateKeyOrOptions.topologySlot.exportTopologyBundle();
    } else if (templateKeyOrOptions.useMountedSlot && defaultTopologySlot.isMounted()) {
      topologyBundle = defaultTopologySlot.exportTopologyBundle();
    }
  }

  let tplInfo;
  let resolvedBuf = null;
  if (docxBuffer) {
    const rawName = (typeof templateKeyOrOptions === 'object' && templateKeyOrOptions?.templateName)
      || 'uploaded_template.docx';
    const isEn = /_EN|English/i.test(rawName);
    tplInfo = {
      key: topologyBundle?.templateKey || 'CUSTOM_TEMPLATE',
      name: path.basename(rawName, '.docx'),
      language: isEn ? 'en' : 'zh',
      company: (typeof templateKeyOrOptions === 'object' ? templateKeyOrOptions?.company : null) || null,
      templatePath: null
    };
    resolvedBuf = Buffer.isBuffer(docxBuffer) ? docxBuffer : Buffer.from(docxBuffer);
  } else {
    const resolved = resolveTemplateSource(templateKey, {
      company: typeof templateKeyOrOptions === 'object' ? templateKeyOrOptions?.company : null
    });
    tplInfo = resolved.tplInfo;
    resolvedBuf = resolved.buf;
    if (!topologyBundle && resolvedBuf) {
      const tplSha256 = crypto.createHash('sha256').update(resolvedBuf).digest('hex');
      const userTopo = resolved.userRec?.topology;
      if (
        userTopo
        && userTopo.schemaVersion === TOPOLOGY_SCHEMA_VERSION
        && userTopo.geometryProfile?.borderResolution === BORDER_RESOLUTION_TAG
        && resolved.userRec?.sha256 === tplSha256
      ) {
        topologyBundle = userTopo;
      } else {
        const cached = _l1ConfigProvider?.getValidTempTopologyCache?.({ templateSha256: tplSha256, schemaVersion: TOPOLOGY_SCHEMA_VERSION });
        if (cached?.topology && cached.topology.geometryProfile?.borderResolution === BORDER_RESOLUTION_TAG) {
          topologyBundle = cached.topology;
        } else {
          const bp = await recognizeTemplateTopology(resolvedBuf, { templateKey: tplInfo.key });
          const prof = bp ? buildTemplateProfile(bp) : null;
          if (prof) {
            topologyBundle = prof;
            _l1ConfigProvider?.saveTempTopologyCache?.({
              templateSha256: tplSha256,
              schemaVersion: TOPOLOGY_SCHEMA_VERSION,
              templateName: tplInfo.name || tplInfo.key,
              topology: prof
            });
          }
        }
      }
    }
  }

  const dir = workingDir || path.join(process.cwd(), 'temp_sessions');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const sessionId = `session_${Date.now()}_${Math.random().toString(36).substring(2, 8)}`;
  const workingFile = path.join(dir, `${sessionId}_${tplInfo.name}.docx`);

  fs.writeFileSync(workingFile, resolvedBuf);
  const buf = resolvedBuf;

  const engine = await loadDocx(buf, path.basename(workingFile));
  const isDynamicTopology = Boolean(topologyBundle);
  const effectiveLegacyCompat = legacyCompat !== null ? Boolean(legacyCompat) : !isDynamicTopology;

  const session = {
    sessionId,
    templateKey: tplInfo.key,
    templatePath: tplInfo.templatePath || null,
    isEnglish: topologyBundle?.typographyProfile?.isEnglish ?? (tplInfo.language === 'en'),
    company: tplInfo.company,
    workingPath: workingFile,
    workingDir: dir,
    engine,
    topology: topologyBundle,
    isDynamicTopology,
    legacyCompat: effectiveLegacyCompat,
    templateProfile: isDynamicTopology
      ? buildEditorProfileFromTopology(topologyBundle)
      : detectTemplateProfile(engine, tplInfo.language === 'en'),
    modelCode,
    modifiedSections: new Set(),
    checkpoints: new Map()
  };

  return session;
}

/**
 * 事务快照创建 (Checkpoint)
 */
export async function createCheckpoint(session, checkpointId = 'default') {
  const arrayBuf = await session.engine.exportArrayBuffer();
  session.checkpoints.set(checkpointId, Buffer.from(arrayBuf));
  return { success: true, checkpointId };
}

/**
 * 事务回滚撤销 (Rollback)
 */
export async function rollbackSession(session, checkpointId = 'default') {
  const buf = session.checkpoints.get(checkpointId);
  if (!buf) throw new Error(`Checkpoint ${checkpointId} not found`);

  session.engine = await loadDocx(buf, path.basename(session.workingPath));
  return { success: true, rolledBackTo: checkpointId };
}

/**
 * 触觉查询：获取指定单元格快照 (Peek Cell)
 */
export function peekCellInSession(session, { sectionNumber, rowIndex, cellIndex }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);
  const row = record.rows?.[rowIndex];
  if (!row) throw new Error(`Row ${rowIndex} not found in Section ${sectionNumber}`);
  const cell = row.cells?.[cellIndex];
  if (!cell) throw new Error(`Cell ${cellIndex} not found`);

  const spanNode = cell.node?.getElementsByTagNameNS?.(W_NS, 'gridSpan')?.[0]
    || cell.node?.getElementsByTagName?.('w:gridSpan')?.[0];
  const gridSpan = Number(spanNode?.getAttributeNS?.(W_NS, 'val') || spanNode?.getAttribute?.('w:val') || '1');

  const tcWNode = cell.node?.getElementsByTagNameNS?.(W_NS, 'tcW')?.[0]
    || cell.node?.getElementsByTagName?.('w:tcW')?.[0];
  const widthTwips = tcWNode?.getAttributeNS?.(W_NS, 'w') || tcWNode?.getAttribute?.('w:w') || null;

  const runs = (cell.paragraphs || []).flatMap(p => p.runs || []);
  const isBold = cell.bold !== undefined ? Boolean(cell.bold) : runs.some(r => r.bold);

  return {
    sectionNumber,
    rowIndex,
    cellIndex,
    text: cell.text || '',
    bold: isBold,
    gridSpan,
    widthTwips
  };
}

/**
 * 触觉查询：获取指定行快照 (Peek Row)
 */
export function peekRowInSession(session, { sectionNumber, rowIndex }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);
  const row = record.rows?.[rowIndex];
  if (!row) throw new Error(`Row ${rowIndex} not found`);

  return {
    sectionNumber,
    rowIndex,
    cellsCount: row.cells.length,
    cellsText: row.cells.map(c => c.text || '')
  };
}

/**
 * 全表格列物理剔除通道 (Delete Table Column Channel)
 * 核心解决三列结构无法剔除第2列标签的痛点！
 */
export function deleteColumnFromSession(session, { sectionNumber, colIndex }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found in session document`);

  deleteTableColumn(session.engine, record, colIndex);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, deletedColIndex: colIndex };
}

/**
 * 单元格横向合并通道 (Merge Row Cells Channel)
 */
export function mergeCellsInSession(session, { sectionNumber, rowIndex, colStart, colSpan }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);

  mergeRowCells(session.engine, record, rowIndex, colStart, colSpan);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, rowIndex, colStart, colSpan };
}

/**
 * 样式继承克隆插入新行通道 (Insert Row Channel)
 */
export function insertRowIntoSession(session, { sectionNumber, targetRowIndex, cloneFromRowIndex = null }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);

  cloneAndInsertRow(session.engine, record, targetRowIndex, cloneFromRowIndex);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, insertedAt: targetRowIndex };
}

/**
 * Run 级微观高保真富文本与化学式写入通道 (Write Rich Text Channel)
 */
export function writeRichTextToSession(session, { sectionNumber, rowIndex, cellIndex, runs, chemicalFormula = null, options = {} }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);

  const row = record.rows?.[rowIndex];
  if (!row) throw new Error(`Row ${rowIndex} not found in Section ${sectionNumber}`);

  const cell = row.cells?.[cellIndex];
  if (!cell) throw new Error(`Cell ${cellIndex} not found in Section ${sectionNumber} Row ${rowIndex}`);

  let runDescriptors = runs || [];
  if (chemicalFormula) {
    runDescriptors = parseChemicalFormulaRuns(chemicalFormula, options);
  }

  writeRichTextToCell(cell, runDescriptors, options);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, rowIndex, cellIndex };
}

/**
 * 物理行安全剔除通道 (Delete Row Channel)
 */
export function deleteRowFromSession(session, { sectionNumber, rowIndex }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found`);

  deleteDocxRow(session.engine, record, rowIndex);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, deletedRowIndex: rowIndex };
}

/**
 * 清空模板占位值 (Clear Template Values)
 */
export function clearTemplateValues(session, options = {}) {
  const keepSections = options.keepSections || [];
  for (const record of session.engine.records || []) {
    if (keepSections.includes(record.sectionNumber)) continue;
    clearSectionValues(record);
    session.modifiedSections.add(record.sectionNumber);
  }
  return { success: true, clearedSections: Array.from(session.modifiedSections) };
}

/**
 * 清空指定章节的填写值 (Clear Section Values)
 * 保留所有标签列与几何拓扑，仅将该章节所有值单元格彻底清零
 */
export function clearSectionValuesInSession(session, { sectionNumber }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found in session document`);
  clearSectionValues(record);
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber };
}

/**
 * 恢复指定章节至模板原始状态 (Restore Section To Template)
 * 从基准模板中单节还原，绝不破坏或污染其他已编辑章节
 */
export async function restoreSectionInSession(session, { sectionNumber }) {
  const { buf, fileName } = resolveTemplateSource(session.templatePath || session.templateKey);
  const baselineEngine = await loadDocx(buf, fileName);
  restoreSectionToTemplate(session.engine, baselineEngine, sectionNumber);
  const restoredRecord = (session.engine.records || []).find((r) => r.sectionNumber === sectionNumber);
  if (restoredRecord) delete restoredRecord._runtimeOutlineRendered;
  session.modifiedSections.delete(sectionNumber);
  return { success: true, sectionNumber };
}

/**
 * 原子写入单元格值 (Write Cell Value)
 */
export function writeCellValueToSession(session, { sectionNumber, rowIndex, cellIndex, text, bold, roleParamsKey = null, gridType = '2_col_kv', isOutline = false }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found in session document`);

  const row = record.rows?.[rowIndex];
  if (!row) throw new Error(`Row ${rowIndex} not found in Section ${sectionNumber}`);

  const cell = row.cells?.[cellIndex];
  if (!cell) throw new Error(`Cell ${cellIndex} not found in Section ${sectionNumber} Row ${rowIndex}`);

  if (!cell.editable) {
    cell.editable = true;
    cell.protectedReason = null;
  }
  if (cell.node) {
    Array.from(cell.node.getElementsByTagNameNS(W_NS, 'vMerge')).forEach((vm) => vm.parentNode?.removeChild(vm));
  }
  if (row.node) {
    Array.from(row.node.getElementsByTagNameNS(W_NS, 'gridBefore')).forEach((gb) => gb.parentNode?.removeChild(gb));
    Array.from(row.node.getElementsByTagNameNS(W_NS, 'gridAfter')).forEach((ga) => ga.parentNode?.removeChild(ga));
  }

  // @FIX_TAG(2026-11-23/template-editor/FIX-CELL0-REPLACE): 改写 cellIndex=0 标签格时按换行逐段重建 <w:p>，彻底清零原 labelNodes 防新旧标签叠加及多行合并为空格
  if (cellIndex === 0 && cell.node) {
    const doc = cell.node.ownerDocument;
    const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
    const firstP = ps[0] || cell.node.appendChild(doc.createElementNS(W_NS, 'w:p'));
    const templatePPr = firstP.getElementsByTagNameNS(W_NS, 'pPr')?.[0] || null;
    for (let pi = ps.length - 1; pi >= 1; pi--) cell.node.removeChild(ps[pi]);
    Array.from(firstP.getElementsByTagNameNS(W_NS, 'r')).forEach(r => firstP.removeChild(r));
    const isHdrRow = rowIndex === 0;
    const lblProto = isHdrRow
      ? (session.templateProfile?.stylePrototypes?.SECTION_HEADER || {})
      : (session.templateProfile?.stylePrototypes?.CHILD_LABEL || session.templateProfile?.stylePrototypes?.SUB_LABEL || {});
    const typo = session.templateProfile?.typographyProfile || {};
    const eaFont = lblProto.font || (isHdrRow ? typo.headerFontFamily : null) || typo.fontFamily || (session.isEnglish ? 'Arial' : '宋体');
    const ascFont = lblProto.asciiFont || eaFont;
    const lblSz = String(lblProto.sz || (isHdrRow ? (typo.headerFontSize || '24') : (typo.labelFontSize || (session.isEnglish ? '19' : '24'))));
    const lines = String(text ?? '').split(/\r?\n/);
    const createdRuns = [];
    for (let li = 0; li < lines.length; li++) {
      let targetP = firstP;
      if (li > 0) {
        targetP = doc.createElementNS(W_NS, 'w:p');
        if (templatePPr) targetP.appendChild(templatePPr.cloneNode(true));
        cell.node.appendChild(targetP);
      }
      const run = doc.createElementNS(W_NS, 'w:r');
      const rPr = doc.createElementNS(W_NS, 'w:rPr');
      const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
      setWAttr(rFonts, 'eastAsia', eaFont);
      setWAttr(rFonts, 'ascii', ascFont);
      setWAttr(rFonts, 'hAnsi', lblProto.hAnsiFont || ascFont);
      setWAttr(rFonts, 'cs', lblProto.csFont || ascFont);
      rPr.appendChild(rFonts);
      if (bold) {
        rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
        rPr.appendChild(doc.createElementNS(W_NS, 'w:bCs'));
      }
      const szNode = doc.createElementNS(W_NS, 'w:sz');
      setWAttr(szNode, 'val', lblSz);
      rPr.appendChild(szNode);
      const szCsNode = doc.createElementNS(W_NS, 'w:szCs');
      setWAttr(szCsNode, 'val', lblSz);
      rPr.appendChild(szCsNode);
      run.appendChild(rPr);
      const t = doc.createElementNS(W_NS, 'w:t');
      t.setAttribute('xml:space', 'preserve');
      t.textContent = lines[li];
      run.appendChild(t);
      targetP.appendChild(run);
      createdRuns.push(run);
    }
    cell.labelNodes = [];
    cell.valueNodes = createdRuns;
    cell.text = String(text ?? '');
    session.modifiedSections.add(sectionNumber);
    return { success: true, sectionNumber, rowIndex, cellIndex };
  }

  const typo = session.templateProfile?.typographyProfile || {};
  const roleSource = session.templateProfile?.topology || session.templateProfile || null;
  const unifiedRole = (roleParamsKey && roleSource)
    ? resolveUnifiedRoleParam(roleSource, roleParamsKey, {
        gridType: gridType || '2_col_kv',
        isOutline: Boolean(isOutline)
      })
    : null;
  const effectiveBold = bold !== undefined ? Boolean(bold) : Boolean(unifiedRole?.expectedBold);
  writeCellValue(cell, text, {
    bold: effectiveBold,
    fontSize: unifiedRole?.fontSize || typo.valueFontSize || null,
    fontFamily: unifiedRole?.fontFamily || typo.fontFamily || null,
    multilineMode: 'paragraphs'
  });

  // 分列 2_col_kv 角色对齐：显式清除残留缩进（值格顶格 0 dxa，区别于通栏大纲缩进）
  if (unifiedRole && !isOutline && cell.node) {
    const pNodes = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
    for (const pNode of pNodes) {
      let pPr = pNode.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
      if (!pPr) continue;
      if (cellIndex === 1) {
        const ind = pPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
        if (ind) {
          ind.setAttributeNS(W_NS, 'w:left', '0');
          ind.setAttributeNS(W_NS, 'w:hanging', '0');
          ind.setAttributeNS(W_NS, 'w:firstLine', '0');
        }
      }
      if (unifiedRole.align && unifiedRole.align !== 'inherit') {
        let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')?.[0];
        if (!jc) {
          jc = cell.node.ownerDocument.createElementNS(W_NS, 'w:jc');
          pPr.appendChild(jc);
        }
        jc.setAttributeNS(W_NS, 'w:val', unifiedRole.align);
      }
    }
  }

  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, rowIndex, cellIndex };
}

function resolveFullWidthContentWithDrawings(session, sectionNumber, content, options = {}) {
  let effectiveContent = content;
  const rawMediaRules = Array.isArray(options.mediaSlotRules)
    ? options.mediaSlotRules
    : (Array.isArray(options.l1Policy?.mediaSlotRules)
        ? options.l1Policy.mediaSlotRules
        : (Array.isArray(session.l1Policy?.mediaSlotRules) ? session.l1Policy.mediaSlotRules : []));
  const mediaRegexes = rawMediaRules
    .map((r) => {
      const pat = typeof r === 'string' || r instanceof RegExp ? r : r?.pattern;
      if (!pat) return null;
      return pat instanceof RegExp ? pat : new RegExp(pat, 'i');
    })
    .filter(Boolean);

  if (session.sourceEngine && typeof content === 'string' && mediaRegexes.some((re) => re.test(content))) {
    const srcSec = (session.sourceEngine.records || []).find(r => r.sectionNumber === (options.sourceSectionNumber ?? sectionNumber))
      || (session.sourceEngine.records || []).find(r => (r.rows || []).some(row => (row.cells || []).some(c => (c.paragraphs || []).some(p => p.node?.getElementsByTagNameNS?.('*', 'drawing')?.length > 0))));
    const drawingNodes = [];
    if (srcSec) {
      for (const row of (srcSec.rows || [])) {
        for (const cell of (row.cells || [])) {
          for (const p of (cell.paragraphs || [])) {
            const pNode = p.node;
            if (pNode && typeof pNode.getElementsByTagNameNS === 'function') {
              const found = Array.from(pNode.getElementsByTagNameNS('*', 'drawing') || []);
              drawingNodes.push(...found);
            }
          }
        }
      }
    }
    if (drawingNodes.length > 0) {
      let replaced = false;
      const expanded = [];
      for (const line of content.split(/\r?\n/)) {
        const trimmed = line.trim();
        const hitRe = !replaced ? mediaRegexes.find((re) => re.test(trimmed)) : null;
        if (hitRe) {
          replaced = true;
          const prefix = trimmed.replace(hitRe, '').trim();
          if (prefix) expanded.push(prefix);
          expanded.push({ isDrawing: true, srcEngine: session.sourceEngine, drawingNodes });
        } else {
          expanded.push(line);
        }
      }
      effectiveContent = expanded;
    }
  }
  return effectiveContent;
}

/**
 * 通栏单单元格全量组装 (Write Full Width Section)
 */
export function writeFullWidthSection(session, { sectionNumber, content, options = {} }) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record) throw new Error(`Section ${sectionNumber} not found in session document`);

  const effectiveContent = resolveFullWidthContentWithDrawings(session, sectionNumber, content, options);

  if (Array.isArray(options.lineMetas) && options.lineMetas.length > 0) {
    renderUniversalFullWidthRow(record, 1, effectiveContent, {
      isEnglish: session.isEnglish,
      effectiveTopology: options.effectiveTopology || (options.l1Policy ? buildEffectiveTopology(session.topology || session.templateProfile, options.l1Policy) : (session.topology || buildEffectiveTopology(session.templateProfile, null))),
      outlinePolicy: {
        ...(options.l1Policy?.section2OutlinePolicy || {}),
        ...(options.outlinePolicy || {})
      },
      ...options
    });
  } else {
    const tplSec = (session.topology?.sections || []).find((s) => Number(s.sectionNumber) === Number(sectionNumber));
    const borderOpts = resolveFullWidthRowBorderOptions({
      tplSec,
      bodyRows: (record.rows || []).slice(1),
      rowIndex: 1,
      totalRows: record.rows?.length || 1,
      hasRuntimeOutline: Boolean(record._runtimeOutlineRendered),
      isExplicitOutlineOp: Boolean(options?.isFullWidthOutline || options?.seamlessOutlinePosition),
      standardInsideBorders: session.topology?.geometryProfile?.standardInsideBorders || null
    });
    renderFullWidthRow(record, 1, effectiveContent, {
      isEnglish: session.isEnglish,
      targetEngine: session.engine,
      outlinePolicy: {
        indentTiersDxa: session.topology?.typographyProfile?.indentTiersDxa || null,
        ...(options.outlinePolicy || {})
      },
      ...borderOpts,
      ...options
    });
  }

  if (options?.isFullWidthOutline || options?.seamlessOutlinePosition) {
    record._runtimeOutlineRendered = true;
  }
  session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber };
}

/**
 * 注入 Section 9 激光垂线制表符 (G-38 Laser Alignment)
 * 严格按照实际行索引顺序生成单调递增编号 (9.1, 9.2 ... 9.23)，杜绝底模跳号与回填断裂
 */
export function formatSection9LaserTabs(session, targetSectionNumber = 9) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === targetSectionNumber);
  if (!record) return { success: false, reason: `Section ${targetSectionNumber} not found` };

  let currentSubIndex = 1;
  const isEn = session.isEnglish;

  for (let rIdx = 0; rIdx < (record.rows || []).length; rIdx++) {
    if (rIdx === 0) continue;
    const row = record.rows[rIdx];
    const firstCell = row?.cells?.[0];
    if (!firstCell) continue;

    const rawText = (firstCell.text || '').trim();
    if (!rawText || /理化特性|Physical\s*and\s*chemical/i.test(rawText)) continue;

    const cleanLabel = rawText.replace(/^(?:9\.)?\.?\d+[\s\u3000.:：]*/, '').replace(/[:：]$/, '').trim();
    if (!cleanLabel) continue;

    writeCellLabel(firstCell, `9.${currentSubIndex} ${cleanLabel}`, true);
    currentSubIndex++;
  }

  session.modifiedSections.add(9);
  return { success: true, formattedRowsCount: currentSubIndex - 1 };
}

/**
 * 注入企业预设覆盖 (Apply Company Preset)
 */
export function applyCompanyPreset(session, presetKey, options = {}) {
  if (options.modelCode) session.modelCode = options.modelCode;
  let preset = null;
  if (typeof presetKey === 'object' && presetKey !== null) {
    preset = presetKey;
  } else if (typeof presetKey === 'string') {
    // 从专用用户配置库 user_config.db (user_presets) 检索
    preset = _l1ConfigProvider?.getUserPresetById?.(presetKey) || null;
    if (!preset) {
      const userPresets = _l1ConfigProvider?.listUserPresets?.() || [];
      preset = userPresets.find(p => p.id === presetKey || p.name === presetKey || p.entity === presetKey) || null;
    }
    if (!preset && COMPANY_PRESETS[presetKey]) {
      preset = COMPANY_PRESETS[presetKey];
    }
  }

  if (!preset) return { success: false, reason: `Unknown preset: ${presetKey}` };

  const isEn = session.isEnglish || session.templateKey?.includes('EN') || session.templateKey?.includes('en');
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const todayStr = isEn ? `${yyyy}-${mm}-${dd}` : `${yyyy}年${mm}月${dd}日`;
  const govPolicy = session.userPolicy || _l1ConfigProvider?.resolveUserGovernanceContext?.({}, session.userConfigDbPath || null)?.policy || {};
  const result = bindEntityPresetToDocument(session.engine, preset, {
    isEnglish: isEn,
    modelCode: session.modelCode,
    revisionDate: todayStr,
    slotMatchers: govPolicy.entitySlotMatchers || preset?.slotMatchers || [],
    cnProductNamePolicy: govPolicy.cnProductNamePolicy || null
  });

  stampDocumentIdentity(session.engine, { companyName: result.companyName, shortName: result.shortName });
  session.modifiedSections.add(1);

  // 扩展支持 Preset 全拓扑占位 (REQ-PRE-01: 动态收集已绑定槽位与 preset.lockedAnchors / sectionSlots，零硬编码)
  const lockedSlots = new Set([
    ...(Array.isArray(result.lockedAnchors) ? result.lockedAnchors : []),
    ...(Array.isArray(preset.lockedAnchors) ? preset.lockedAnchors : [])
  ]);
  const slots = Array.isArray(preset.sectionSlots) ? preset.sectionSlots : [];
  for (const slot of slots) {
    const secNum = Number(slot.sectionNumber);
    const rec = (session.engine.records || []).find(r => r.sectionNumber === secNum);
    if (!rec || !Array.isArray(rec.rows)) continue;
    const anchorNorm = String(slot.matchAnchor || slot.label || '').replace(/[\s\t:：.．、()（）]/g, '').toLowerCase();
    if (!anchorNorm) continue;
    lockedSlots.add(anchorNorm);

    for (const row of rec.rows) {
      const c0Norm = String(row.cells?.[0]?.text || '').replace(/[\s\t:：.．、()（）]/g, '').toLowerCase();
      if (c0Norm === anchorNorm || c0Norm.includes(anchorNorm)) {
        const targetCell = row.cells?.[slot.cellIndex ?? (row.cells.length > 1 ? 1 : 0)];
        if (targetCell) {
          if (!targetCell.editable) targetCell.editable = true;
          const slotTypo = session.templateProfile?.typographyProfile || {};
          writeCellValue(targetCell, isEn ? (slot.valueEn ?? slot.value ?? '') : (slot.valueCn ?? slot.value ?? ''), {
            bold: false,
            fontSize: slotTypo.valueFontSize || null,
            fontFamily: slotTypo.fontFamily || null
          });
          session.modifiedSections.add(secNum);
        }
        break;
      }
    }
  }
  session.presetLockedSlots = lockedSlots;

  return { success: true, presetKey, companyName: result.companyName, shortName: result.shortName };
}

/**
 * 保存工作会话到文件 (Save Session)
 */
export async function saveSession(session, outputPath) {
  suppressOversizedRowHeights(session.engine);
  suppressTrailingDocumentParagraph(session.engine);
  enableCrossPageBreaksForAllSections(
    session.engine,
    session.activePaginationPolicy || session.userPolicy?.paginationPolicy || null
  );
  healAllTableTopologies(session.engine.documentXml);

  const stdInsideBorders = session.topology?.geometryProfile?.standardInsideBorders || null;
  for (const record of session.engine.records || []) {
    if (record.kind === 'table') {
      const tplSec = (session.topology?.sections || []).find((s) => Number(s.sectionNumber) === Number(record.sectionNumber));
      const bodyRows = (record.rows || []).slice(1);
      const hasSemanticOutline = Boolean(
        record._runtimeOutlineRendered
        || (session.context2?.sections?.[record.sectionNumber]?.items || []).some((it) => it?.role === 'FULL_WIDTH_STRUCTURED')
      );
      const { borderlessInnerCols, sectionInsideBorders } = resolveRuntimeTableBorderPolicy({
        tplSec,
        bodyRows,
        hasSemanticOutline,
        standardInsideBorders: stdInsideBorders
      });
      enforceTableStandardBorders(record, {
        standardInsideBorders: sectionInsideBorders,
        borderlessInnerCols
      });
    }
  }

  const arrayBuf = await session.engine.exportArrayBuffer();
  fs.writeFileSync(outputPath, Buffer.from(arrayBuf));
  return { success: true, outputPath };
}

// =========================================================================
// 拓扑级编辑器变异与内省原语 (Topological Editor Mutation & Introspection Primitives v9.0)
// =========================================================================

/**
 * 结构探测器：返回指定章节的完整网格与行拓扑指纹
 * @param {Object} session
 * @param {number} secNum
 */
export function getSectionTopology(session, secNum) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) throw new Error(`Section ${secNum} not found in session`);

  const tblNode = record.tableNode || record.node || record.rows?.[0]?.node?.parentNode;
  const gridCols = tblNode ? Array.from(tblNode.getElementsByTagNameNS(W_NS, 'gridCol')) : [];
  const gridWidths = gridCols.map(c => Number(c.getAttributeNS(W_NS, 'w') || c.getAttribute('w:w') || 0));
  const totalGridWidth = gridWidths.reduce((a, b) => a + b, 0);

  const rows = (record.rows || []).map((row, rIdx) => {
    const cells = (row.cells || []).map((cell, cIdx) => {
      const gsNode = cell.node?.getElementsByTagNameNS?.(W_NS, 'gridSpan')?.[0]
        || cell.node?.getElementsByTagName?.('w:gridSpan')?.[0];
      const gridSpan = Number(gsNode?.getAttributeNS?.(W_NS, 'val') || gsNode?.getAttribute?.('w:val') || 1);

      const tcWNode = cell.node?.getElementsByTagNameNS?.(W_NS, 'tcW')?.[0]
        || cell.node?.getElementsByTagName?.('w:tcW')?.[0];
      const width = Number(tcWNode?.getAttributeNS?.(W_NS, 'w') || tcWNode?.getAttribute?.('w:w') || 0);

      const runs = (cell.paragraphs || []).flatMap(p => p.runs || []);
      const isBold = cell.bold !== undefined ? Boolean(cell.bold) : runs.some(r => r.bold);

      return {
        cellIndex: cIdx,
        text: (cell.text || '').trim(),
        gridSpan,
        widthTwips: width,
        bold: isBold
      };
    });

    let type = 'MULTI_COLUMN';
    if (cells.length === 1 || (cells[0] && cells[0].gridSpan >= (gridCols.length || 2))) {
      type = 'FULL_WIDTH';
    } else if (cells.length === 2) {
      type = 'TWO_COLUMN';
    }

    return {
      rowIndex: rIdx,
      type,
      cellCount: cells.length,
      cells
    };
  });

  return {
    sectionNumber: secNum,
    title: record.title || '',
    rowCount: rows.length,
    columnCount: gridCols.length || (record.columns || 2),
    gridWidthsTwips: gridWidths,
    totalWidthTwips: totalGridWidth,
    rows
  };
}

/**
 * 触觉透视行 (Peek Row - 便捷重载通道)
 */
export function peekRow(session, ...args) {
  if (typeof args[0] === 'object' && args[0] !== null) {
    return peekRowInSession(session, args[0]);
  }
  const [sectionNumber, rowIndex] = args;
  return peekRowInSession(session, { sectionNumber, rowIndex });
}

/**
 * 触觉透视单元格 (Peek Cell - 便捷重载通道)
 */
export function peekCell(session, ...args) {
  if (typeof args[0] === 'object' && args[0] !== null) {
    return peekCellInSession(session, args[0]);
  }
  const [sectionNumber, rowIndex, cellIndex] = args;
  return peekCellInSession(session, { sectionNumber, rowIndex, cellIndex });
}

/**
 * 行级重塑器：智能扩充或缩减表格行数，新增行自动继承邻近数据行的边框样式与内边距，严禁破坏外实内虚规则
 * @param {Object} session
 * @param {number} secNum
 * @param {number} targetRowCount
 */
export function reshapeTableRows(session, secNum, targetRowCount) {
  if (targetRowCount <= 0) throw new Error(`targetRowCount must be > 0, received ${targetRowCount}`);
  const initialRecord = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!initialRecord) throw new Error(`Section ${secNum} not found in session`);

  const currentRowCount = initialRecord.rows?.length || 0;
  if (currentRowCount === targetRowCount) {
    return { success: true, sectionNumber: secNum, previousRowCount: currentRowCount, newRowCount: targetRowCount };
  }

  const topoSec = session.topology?.sections?.find(s => s.sectionNumber === secNum);
  const rowTpl = topoSec?.rowTemplates || session.templateProfile?.rowTemplatesBySection?.[secNum] || null;
  const lockedSet = new Set(Array.isArray(rowTpl?.lockedRowIndices) ? rowTpl.lockedRowIndices : []);

  if (targetRowCount > currentRowCount) {
    const toAdd = targetRowCount - currentRowCount;
    for (let i = 0; i < toAdd; i++) {
      const currentRecord = (session.engine.records || []).find(r => r.sectionNumber === secNum);
      const insertedIdx = currentRecord.rows.length;
      const preferredClone = rowTpl?.dataCloneRowIndex ?? rowTpl?.kvCloneRowIndex;
      const cloneFromIdx = (preferredClone !== null && preferredClone !== undefined && preferredClone < currentRecord.rows.length)
        ? preferredClone
        : Math.max(1, currentRecord.rows.length - 1);
      cloneAndInsertRow(session.engine, currentRecord, insertedIdx, cloneFromIdx);
    }
  } else {
    const toRemove = currentRowCount - targetRowCount;
    for (let i = 0; i < toRemove; i++) {
      const currentRecord = (session.engine.records || []).find(r => r.sectionNumber === secNum);
      const removeIdx = currentRecord.rows.length - 1;
      if (lockedSet.has(removeIdx)) break;
      deleteDocxRow(session.engine, currentRecord, removeIdx);
    }
  }

  session.modifiedSections.add(secNum);
  const finalRecord = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  return {
    success: true,
    sectionNumber: secNum,
    previousRowCount: currentRowCount,
    newRowCount: finalRecord?.rows?.length || targetRowCount
  };
}

/**
 * 单行通栏裂变器：将多列数据行动态折叠为单通栏大通栏（如 Section 2 分类或 Section 3 说明行）
 * @param {Object} session
 * @param {number} secNum
 * @param {number} rowIdx
 * @param {string} content
 * @param {Object} options
 */
export function morphToFullWidth(session, secNum, rowIdx, content = '', options = {}) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) throw new Error(`Section ${secNum} not found in session`);
  if (!record.rows?.[rowIdx]) throw new Error(`Row ${rowIdx} not found in Section ${secNum}`);
  if (record.rows[rowIdx].node) {
    Array.from(record.rows[rowIdx].node.getElementsByTagNameNS(W_NS, 'vMerge')).forEach((vm) => vm.parentNode?.removeChild(vm));
    Array.from(record.rows[rowIdx].node.getElementsByTagNameNS(W_NS, 'gridBefore')).forEach((gb) => gb.parentNode?.removeChild(gb));
    Array.from(record.rows[rowIdx].node.getElementsByTagNameNS(W_NS, 'gridAfter')).forEach((ga) => ga.parentNode?.removeChild(ga));
  }

  const effectiveContent = resolveFullWidthContentWithDrawings(session, secNum, content, options);

  if (Array.isArray(options.lineMetas) && options.lineMetas.length > 0) {
    renderUniversalFullWidthRow(record, rowIdx, effectiveContent, {
      isEnglish: session.isEnglish,
      effectiveTopology: buildEffectiveTopology(session.topology || session.templateProfile, options.l1Policy),
      outlinePolicy: {
        ...(options.l1Policy?.section2OutlinePolicy || {}),
        ...(options.outlinePolicy || {})
      },
      ...options
    });
  } else {
    const tplSec = (session.topology?.sections || []).find((s) => Number(s.sectionNumber) === Number(secNum));
    const borderOpts = resolveFullWidthRowBorderOptions({
      tplSec,
      bodyRows: (record.rows || []).slice(1),
      rowIndex: rowIdx,
      totalRows: record.rows?.length || 1,
      hasRuntimeOutline: Boolean(record._runtimeOutlineRendered),
      isExplicitOutlineOp: Boolean(options?.isFullWidthOutline || options?.seamlessOutlinePosition),
      standardInsideBorders: session.topology?.geometryProfile?.standardInsideBorders || null
    });
    renderFullWidthRow(record, rowIdx, effectiveContent, {
      isEnglish: session.isEnglish,
      ...borderOpts,
      ...options
    });
  }

  if (options?.isFullWidthOutline || options?.seamlessOutlinePosition) {
    record._runtimeOutlineRendered = true;
  }
  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum, rowIndex: rowIdx };
}

/**
 * 单行多列重构器：将通栏行或非标行拆分重构为标准多列网格
 * @param {Object} session
 * @param {number} secNum
 * @param {number} rowIdx
 * @param {Array<number>} colWidths
 * @param {Object} options
 */
export function morphToMultiColumn(session, secNum, rowIdx, colWidths = null, options = {}) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) throw new Error(`Section ${secNum} not found in session`);
  const row = record.rows?.[rowIdx];
  if (!row?.node) throw new Error(`Row ${rowIdx} not found in Section ${secNum}`);

  const doc = row.node.ownerDocument;
  const tblNode = record.tableNode || record.node || row.node.parentNode;
  let targetWidths = colWidths;
  if (!targetWidths || targetWidths.length === 0) {
    const gridCols = tblNode ? Array.from(tblNode.getElementsByTagNameNS(W_NS, 'gridCol')) : [];
    if (gridCols.length > 0) {
      targetWidths = gridCols.map(c => Number(c.getAttributeNS(W_NS, 'w') || c.getAttribute('w:w') || 0));
    } else {
      targetWidths = [2400, 7381];
    }
  }

  const existingTcs = Array.from(row.node.getElementsByTagNameNS(W_NS, 'tc'));
  existingTcs.forEach(tc => row.node.removeChild(tc));

  row.cells = [];

  targetWidths.forEach((width, cIdx) => {
    const tcNode = doc.createElementNS(W_NS, 'w:tc');
    row.node.appendChild(tcNode);

    const tcPr = doc.createElementNS(W_NS, 'w:tcPr');
    tcNode.appendChild(tcPr);

    const tcW = doc.createElementNS(W_NS, 'w:tcW');
    tcW.setAttributeNS(W_NS, 'w:w', String(width));
    tcW.setAttributeNS(W_NS, 'w:type', 'dxa');
    tcPr.appendChild(tcW);

    const vAlign = doc.createElementNS(W_NS, 'w:vAlign');
    vAlign.setAttributeNS(W_NS, 'w:val', 'center');
    tcPr.appendChild(vAlign);

    const tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
    tcPr.appendChild(tcBorders);

    const isFirstCol = cIdx === 0;
    const isLastCol = cIdx === targetWidths.length - 1;
    const isFirstRow = rowIdx === 0;
    const isLastRow = rowIdx === (record.rows?.length || 1) - 1;

    const bTop = doc.createElementNS(W_NS, 'w:top');
    bTop.setAttributeNS(W_NS, 'w:val', isFirstRow ? 'single' : 'dotted');
    bTop.setAttributeNS(W_NS, 'w:sz', '4');
    bTop.setAttributeNS(W_NS, 'w:space', '0');
    bTop.setAttributeNS(W_NS, 'w:color', 'auto');
    tcBorders.appendChild(bTop);

    const bBottom = doc.createElementNS(W_NS, 'w:bottom');
    bBottom.setAttributeNS(W_NS, 'w:val', isLastRow ? 'single' : 'dotted');
    bBottom.setAttributeNS(W_NS, 'w:sz', '4');
    bBottom.setAttributeNS(W_NS, 'w:space', '0');
    bBottom.setAttributeNS(W_NS, 'w:color', 'auto');
    tcBorders.appendChild(bBottom);

    const bLeft = doc.createElementNS(W_NS, 'w:left');
    bLeft.setAttributeNS(W_NS, 'w:val', isFirstCol ? 'single' : 'dotted');
    bLeft.setAttributeNS(W_NS, 'w:sz', '4');
    bLeft.setAttributeNS(W_NS, 'w:space', '0');
    bLeft.setAttributeNS(W_NS, 'w:color', 'auto');
    tcBorders.appendChild(bLeft);

    const bRight = doc.createElementNS(W_NS, 'w:right');
    bRight.setAttributeNS(W_NS, 'w:val', isLastCol ? 'single' : 'dotted');
    bRight.setAttributeNS(W_NS, 'w:sz', '4');
    bRight.setAttributeNS(W_NS, 'w:space', '0');
    bRight.setAttributeNS(W_NS, 'w:color', 'auto');
    tcBorders.appendChild(bRight);

    const pNode = doc.createElementNS(W_NS, 'w:p');
    tcNode.appendChild(pNode);

    const newCell = {
      node: tcNode,
      text: '',
      bold: isFirstCol && rowIdx > 0
    };
    row.cells.push(newCell);
  });

  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum, rowIndex: rowIdx, columnCount: targetWidths.length };
}

/**
 * 行插入通道 (Insert Row After - 便捷通道)
 */
export function insertRowAfter(session, secNum, rowIdx, cloneFromRowIdx = null) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) throw new Error(`Section ${secNum} not found in session`);

  const targetIdx = rowIdx + 1;
  const cloneSource = cloneFromRowIdx !== null ? cloneFromRowIdx : rowIdx;
  cloneAndInsertRow(session.engine, record, targetIdx, cloneSource);

  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum, insertedRowIndex: targetIdx };
}

/**
 * 物理行删除通道 (Delete Row - 便捷通道)
 */
export function deleteRow(session, secNum, rowIdx) {
  return deleteRowFromSession(session, { sectionNumber: secNum, rowIndex: rowIdx });
}

/**
 * 单元格合并通道 (Merge Cells - 便捷通道)
 */
export function mergeCells(session, secNum, rowIdx, fromCol, toCol) {
  const colSpan = (toCol - fromCol) + 1;
  return mergeCellsInSession(session, { sectionNumber: secNum, rowIndex: rowIdx, colStart: fromCol, colSpan });
}

/**
 * 将拓扑识别层提取的语义角色样式原型 (stylePrototype) 精准复用至目标单元格
 * 优先读取该节自身 stylePrototypes，其次读取文档级众数 stylePrototypes
 */
export function applyRoleStylePrototype(session, { sectionNumber, rowIndex, cellIndex, role }) {
  const secProfile = (session?.templateProfile?.sections || []).find(s => s.sectionNumber === sectionNumber);
  const proto = secProfile?.stylePrototypes?.[role] || session?.templateProfile?.stylePrototypes?.[role];
  if (!proto) return { applied: false, reason: `No stylePrototype for role ${role}` };
  const record = (session.engine?.records || []).find(r => r.sectionNumber === sectionNumber);
  const cell = record?.rows?.[rowIndex]?.cells?.[cellIndex];
  if (!cell?.node) return { applied: false, reason: 'Target cell not found' };

  const doc = session.engine.documentXml;
  if (proto.shadingFill || proto.vAlign) {
    let tcPr = cell.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
    if (!tcPr) {
      tcPr = doc.createElementNS(W_NS, 'w:tcPr');
      cell.node.insertBefore(tcPr, cell.node.firstChild);
    }
    if (proto.shadingFill) {
      let shd = tcPr.getElementsByTagNameNS(W_NS, 'shd')?.[0];
      if (!shd) {
        shd = doc.createElementNS(W_NS, 'w:shd');
        tcPr.appendChild(shd);
      }
      shd.setAttributeNS(W_NS, 'w:val', 'clear');
      shd.setAttributeNS(W_NS, 'w:fill', proto.shadingFill);
    }
    if (proto.vAlign) {
      let va = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')?.[0];
      if (!va) {
        va = doc.createElementNS(W_NS, 'w:vAlign');
        tcPr.appendChild(va);
      }
      va.setAttributeNS(W_NS, 'w:val', proto.vAlign);
    }
  }

  const p = cell.node.getElementsByTagNameNS(W_NS, 'p')?.[0];
  if (p) {
    let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
    if (!pPr) {
      pPr = doc.createElementNS(W_NS, 'w:pPr');
      p.insertBefore(pPr, p.firstChild);
    }
    if (proto.align) {
      let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')?.[0];
      if (!jc) {
        jc = doc.createElementNS(W_NS, 'w:jc');
        pPr.appendChild(jc);
      }
      jc.setAttributeNS(W_NS, 'w:val', proto.align);
    }
    if (proto.lineSpacing) {
      let sp = pPr.getElementsByTagNameNS(W_NS, 'spacing')?.[0];
      if (!sp) {
        sp = doc.createElementNS(W_NS, 'w:spacing');
        pPr.appendChild(sp);
      }
      sp.setAttributeNS(W_NS, 'w:line', String(proto.lineSpacing));
    }
    if (proto.indentLeft > 0 || proto.indentHanging > 0 || proto.indentFirstLine > 0) {
      let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
      if (!ind) {
        ind = doc.createElementNS(W_NS, 'w:ind');
        pPr.appendChild(ind);
      }
      ind.setAttributeNS(W_NS, 'w:left', String(proto.indentLeft || 0));
      if (proto.indentHanging > 0) ind.setAttributeNS(W_NS, 'w:hanging', String(proto.indentHanging));
      if (proto.indentFirstLine > 0) ind.setAttributeNS(W_NS, 'w:firstLine', String(proto.indentFirstLine));
    }
    const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
    for (const r of runs) {
      let rPr = r.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
      if (!rPr) {
        rPr = doc.createElementNS(W_NS, 'w:rPr');
        r.insertBefore(rPr, r.firstChild);
      }
      if (proto.font || proto.asciiFont) {
        let rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
        if (!rFonts) {
          rFonts = doc.createElementNS(W_NS, 'w:rFonts');
          rPr.appendChild(rFonts);
        }
        if (proto.font) rFonts.setAttributeNS(W_NS, 'w:eastAsia', proto.font);
        if (proto.asciiFont) rFonts.setAttributeNS(W_NS, 'w:ascii', proto.asciiFont);
      }
      if (proto.sz) {
        let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')?.[0];
        if (!sz) {
          sz = doc.createElementNS(W_NS, 'w:sz');
          rPr.appendChild(sz);
        }
        sz.setAttributeNS(W_NS, 'w:val', String(proto.sz));
      }
      if (proto.color) {
        let clr = rPr.getElementsByTagNameNS(W_NS, 'color')?.[0];
        if (!clr) {
          clr = doc.createElementNS(W_NS, 'w:color');
          rPr.appendChild(clr);
        }
        clr.setAttributeNS(W_NS, 'w:val', proto.color);
      }
      const existingB = rPr.getElementsByTagNameNS(W_NS, 'b')?.[0];
      if (proto.bold && !existingB) {
        rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
      } else if (!proto.bold && existingB) {
        rPr.removeChild(existingB);
      }
      const existingI = rPr.getElementsByTagNameNS(W_NS, 'i')?.[0];
      if (proto.italic && !existingI) {
        rPr.appendChild(doc.createElementNS(W_NS, 'w:i'));
      } else if (!proto.italic && existingI) {
        rPr.removeChild(existingI);
      }
    }
  }
  return { applied: true, role };
}

/**
 * 自适应排版标尺自检与注入 (Adaptive Ruler)
 * 探测章节最大序号位数，按模板拓扑提取的 tiers 动态注入（未提取到缩进档位时保持 0）
 */
export function applyAdaptiveRuler(session, secNum) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) return { success: false, reason: `Section ${secNum} not found` };

  let maxSeqChars = 0;
  let maxSeqText = '';
  for (const row of record.rows || []) {
    const c0Text = (row.cells?.[0]?.text || '').trim();
    const m = c0Text.match(/^(\d+(?:\.\d+)+)/);
    if (m) {
      const seqCharLen = m[1].length;
      if (seqCharLen > maxSeqChars) {
        maxSeqChars = seqCharLen;
        maxSeqText = m[1];
      }
    }
  }

  const activeTypoRuler = session.topology?.typographyProfile || session.templateProfile?.typographyProfile || null;
  const ruler = activeTypoRuler?.tabStops || null;
  const alignPolicy = activeTypoRuler?.outlineAlignmentPolicy || null;
  const seqSz = activeTypoRuler?.seqFontSize || activeTypoRuler?.labelFontSize || null;
  const computedIndent = computeSafeSeqTabStopDxa({
    seqText: maxSeqText,
    tabStops: ruler,
    seqFontSize: seqSz,
    fallbackIndentDxa: alignPolicy?.indentTiersDxa?.[1] || null
  });
  const targetIndent = String(computedIndent || 0);
  const alignSubWithParent = alignPolicy?.subLabelAlignWithParentTextStart !== false;

  let seenSequencedParent = false;
  for (let rIdx = 1; rIdx < (record.rows || []).length; rIdx++) {
    const row = record.rows[rIdx];
    const c0 = row.cells?.[0];
    if (!c0?.node) continue;
    const c0Txt = (c0.text || '').trim();
    const hasSeqPrefix = /^\d+(?:\.\d+)+/.test(c0Txt);
    if (hasSeqPrefix) seenSequencedParent = true;

    const ps = Array.from(c0.node.getElementsByTagNameNS(W_NS, 'p'));
    if ((row.cells?.length || 0) === 1 && ps.length > 1) continue;
    for (const p of ps) {
      let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
      if (!pPr) continue;

      let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
      if (hasSeqPrefix && ind) {
        ind.setAttributeNS(W_NS, 'w:left', targetIndent);
        ind.setAttributeNS(W_NS, 'w:hanging', targetIndent);
        ind.removeAttributeNS(W_NS, 'leftChars');
        ind.removeAttribute('w:leftChars');
        ind.removeAttributeNS(W_NS, 'hangingChars');
        ind.removeAttribute('w:hangingChars');
        ind.removeAttributeNS(W_NS, 'firstLineChars');
        ind.removeAttribute('w:firstLineChars');
      } else if (!hasSeqPrefix && seenSequencedParent && alignSubWithParent && c0Txt && (row.cells?.length || 0) === 2) {
        // 无序号子标签（如 中文名称：）与上级序号标签（1.1\t产品名称：）正文首字垂直对齐
        const doc = c0.node.ownerDocument || session.engine.documentXml;
        if (!ind) {
          ind = doc.createElementNS(W_NS, 'w:ind');
          pPr.appendChild(ind);
        }
        const curLeft = Number(ind.getAttributeNS(W_NS, 'w:left') || ind.getAttribute('w:left') || 0);
        if (curLeft < 240) {
          ind.setAttributeNS(W_NS, 'w:left', targetIndent);
          ind.setAttributeNS(W_NS, 'w:hanging', '0');
        }
      }

      const tabsNodes = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
      tabsNodes.forEach(n => pPr.removeChild(n));
    }
  }

  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum, maxDigits: maxSeqChars, targetIndentDxa: targetIndent };
}

/**
 * 多列值格顶格左对齐强制规范 (Enforce Flush Left Values)
 */
export function enforceFlushLeftValues(session, secNum) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === secNum);
  if (!record) return { success: false, reason: `Section ${secNum} not found` };

  for (let rIdx = 1; rIdx < (record.rows || []).length; rIdx++) {
    const row = record.rows[rIdx];
    const rCells = row.cells || [];
    if (rCells.length === 1 && (rCells[0]?.node?.getElementsByTagNameNS(W_NS, 'p')?.length || 0) > 1) continue;
    const startCol = (rCells.length === 1) ? 0 : 1;
    for (let cIdx = startCol; cIdx < rCells.length; cIdx++) {
      const cell = row.cells[cIdx];
      if (!cell?.node) continue;

      const doc = cell.node.ownerDocument || session.engine.documentXml;
      const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
      for (const p of ps) {
        let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
        if (!pPr) {
          pPr = doc.createElementNS(W_NS, 'w:pPr');
          p.insertBefore(pPr, p.firstChild);
        }
        let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
        if (!ind) {
          ind = doc.createElementNS(W_NS, 'w:ind');
          pPr.appendChild(ind);
        }
        setWAttr(ind, 'left', '0');
        setWAttr(ind, 'firstLine', '0');
        setWAttr(ind, 'hanging', '0');
        setWAttr(ind, 'leftChars', '0');
        setWAttr(ind, 'firstLineChars', '0');
        setWAttr(ind, 'hangingChars', '0');
        const tabsNodes = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
        tabsNodes.forEach(n => pPr.removeChild(n));

        // 核心排版硬指标：清除 both/center 等异常对齐，强制设置为 left 靠左对齐 (INV-VALUE-INDENT-DICHOTOMY)
        let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')?.[0];
        if (!jc) {
          jc = doc.createElementNS(W_NS, 'w:jc');
          pPr.appendChild(jc);
        }
        jc.setAttributeNS(W_NS, 'w:val', 'left');

        const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
        for (const r of runs) {
          const tabs = Array.from(r.getElementsByTagNameNS(W_NS, 'tab'));
          tabs.forEach(t => r.removeChild(t));
        }
      }
    }
  }

  session.modifiedSections.add(secNum);
  return { success: true, sectionNumber: secNum };
}

/**
 * 拓扑不变量自检器 (Validate Topological Invariants)
 * 严格审查: 零 <w:numPr> 污染、零显式 <w:tabs> 标签污染、值格零非法悬挂缩进
 */
export function validateTopologicalInvariants(session, secNum = null) {
  const records = secNum !== null
    ? (session.engine.records || []).filter(r => r.sectionNumber === secNum)
    : (session.engine.records || []);

  const violations = [];

  for (const record of records) {
    const sNum = record.sectionNumber;
    const tblNode = record.tableNode || record.node || record.rows?.[0]?.node?.parentNode;
    if (!tblNode) continue;

    // 1. 零 <w:numPr> 污染
    const numPrs = tblNode.getElementsByTagNameNS(W_NS, 'numPr');
    if (numPrs.length > 0) {
      violations.push({
        sectionNumber: sNum,
        code: 'NUMPR_POLLUTION',
        message: `Section ${sNum} contains ${numPrs.length} prohibited <w:numPr> nodes`
      });
    }

    // 2. 零显式 <w:tabs> 标签污染 (G-09 铁律)
    const tabsNodes = tblNode.getElementsByTagNameNS(W_NS, 'tabs');
    if (tabsNodes.length > 0) {
      violations.push({
        sectionNumber: sNum,
        code: 'EXPLICIT_TABS_TAG_DETECTED',
        message: `Section ${sNum} contains ${tabsNodes.length} prohibited <w:tabs> nodes`
      });
    }

    // 3. 值单元格零非法悬挂缩进
    for (let rIdx = 1; rIdx < (record.rows || []).length; rIdx++) {
      const row = record.rows[rIdx];
      if (row.cells.length <= 1) continue;

      for (let cIdx = 1; cIdx < row.cells.length; cIdx++) {
        const cell = row.cells[cIdx];
        const ps = Array.from(cell.node?.getElementsByTagNameNS(W_NS, 'p') || []);
        for (const p of ps) {
          const ind = p.getElementsByTagNameNS(W_NS, 'ind')?.[0];
          const hanging = ind?.getAttributeNS(W_NS, 'hanging') || ind?.getAttribute('w:hanging');
          if (hanging && Number(hanging) > 0) {
            violations.push({
              sectionNumber: sNum,
              rowIndex: rIdx,
              cellIndex: cIdx,
              code: 'VALUE_CELL_HANGING_INDENT',
              message: `Section ${sNum} Row ${rIdx} Cell ${cIdx} has illegal hanging indent: ${hanging}`
            });
          }
        }
      }
    }
  }

  return {
    valid: violations.length === 0,
    violationCount: violations.length,
    violations
  };
}

/**
 * 事务快照通道 (Checkpoint - 便捷别名)
 */
export function checkpoint(session, name = 'default') {
  return createCheckpoint(session, name);
}

/**
 * 事务回滚通道 (Rollback - 便捷别名)
 */
export function rollback(session, name = 'default') {
  return rollbackSession(session, name);
}

/**
 * 安全写入 WordprocessingML 属性，防止 xmldom 下混用 setAttribute 与 setAttributeNS 导致重复属性
 */
function setWAttr(el, localName, val) {
  if (!el) return;
  if (el.hasAttribute(`w:${localName}`)) el.removeAttribute(`w:${localName}`);
  if (el.hasAttributeNS(W_NS, localName)) el.removeAttributeNS(W_NS, localName);
  el.setAttributeNS(W_NS, `w:${localName}`, String(val));
}

/**
 * 清除段落 w:ind 缩进节点（用于居中单元格消除母版遗留偏心缩进）
 */
function clearParagraphIndent(pPr) {
  if (!pPr) return;
  const oldInds = Array.from(pPr.getElementsByTagNameNS(W_NS, 'ind'));
  for (const indEl of oldInds) {
    pPr.removeChild(indEl);
  }
}

/**
 * 锁定单元格垂直居中 (vAlign=center)
 */
function setCellVerticalCenter(cellNode, doc) {
  if (!cellNode) return;
  let tcPr = cellNode.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
  if (!tcPr) {
    tcPr = doc.createElementNS(W_NS, 'w:tcPr');
    cellNode.insertBefore(tcPr, cellNode.firstChild);
  }
  let vAlignEl = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')?.[0];
  if (!vAlignEl) {
    vAlignEl = doc.createElementNS(W_NS, 'w:vAlign');
    tcPr.appendChild(vAlignEl);
  }
  vAlignEl.setAttributeNS(W_NS, 'w:val', 'center');
}

/**
 * Section 3 成分网格居中对齐强化 (Format Section 3 Grid Center)
 * 审计规范要求：S3 表头行及组分数据行（r >= 3）所有单元格必须居中对齐 (jc=center, vAlign=center) 且零 w:ind 干扰
 */
export function formatSection3GridCenter(session, targetSectionNumber = 3) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === targetSectionNumber);
  if (!record || !Array.isArray(record.rows)) return { success: false };

  for (let rIdx = 3; rIdx < record.rows.length; rIdx++) {
    const row = record.rows[rIdx];
    const rowTxt = (row.cells || []).map(c => c.text || '').join(' ').trim();
    if (/^(?:3\.2[\s\t]*)?(?:成分|Ingredients)(?:\b|$)/i.test(rowTxt)) continue;
    for (const cell of (row.cells || [])) {
      if (!cell?.node) continue;
      const doc = cell.node.ownerDocument || session.engine.documentXml;
      setCellVerticalCenter(cell.node, doc);
      const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
      for (const p of ps) {
        let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
        if (!pPr) {
          pPr = doc.createElementNS(W_NS, 'w:pPr');
          p.insertBefore(pPr, p.firstChild);
        }
        clearParagraphIndent(pPr);
        let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')?.[0];
        if (!jc) {
          jc = doc.createElementNS(W_NS, 'w:jc');
          pPr.appendChild(jc);
        }
        jc.setAttributeNS(W_NS, 'w:val', 'center');
      }
    }
  }
  session.modifiedSections.add(3);
  return { success: true, sectionNumber: 3 };
}

/**
 * 编辑器智能安全剪枝原语 (Safe Topological Row Pruning - REQ-EDT-PRUNE-01~02)
 * 在执行删行前校验父子层级关系：若候选行属于父级分类题头（如 Hand protection / 8.1 控制参数 / 1.3 供应商信息）
 * 且下方仍存在至少一个存活的有效子行，则拒绝误删，保护文档树结构完整性。
 */
export function pruneRowsSafely(session, sectionNumber, rowIndices = []) {
  const record = (session.engine.records || []).find(r => r.sectionNumber === sectionNumber);
  if (!record || !Array.isArray(record.rows)) return { success: false, deleted: [], protected: [] };

  const deleteSet = new Set(rowIndices.map(Number));
  const sortedDesc = Array.from(deleteSet).sort((a, b) => b - a);
  const ctx2Nodes = session.context2?.unifiedNodes?.[sectionNumber]
    || session.context2?.classificationSections?.[sectionNumber]
    || session.context2?.sections?.[sectionNumber]?.items
    || session.context2?.sections?.[sectionNumber]
    || [];
  const l1Pol = session.userPolicy || _l1ConfigProvider?.resolveUserGovernanceContext?.()?.policy || {};
  const parentPats = l1Pol?.sourceAdapterRules?.parentHeaderPatterns || [];

  const deleted = [];
  const protectedRows = [];

  for (const rIdx of sortedDesc) {
    const row = record.rows[rIdx];
    if (!row) continue;
    const c0Text = String(row.cells?.[0]?.text || '').trim();
    const ctxNode = Array.isArray(ctx2Nodes)
      ? ctx2Nodes.find((n) => String(n.textCn || n.labelCn || '').trim() === c0Text)
      : null;
    const ctxRole = ctxNode ? (ctxNode.roleParam?.roleKey || ctxNode.roleParamsKey || ctxNode.roleKey || ctxNode.role || '') : '';
    const isParentByCtx2 = ctxRole === 'PARENT_LABEL';
    const isParentByL1 = parentPats.some((pat) => { try { return new RegExp(pat, 'i').test(c0Text); } catch { return false; } });
    const isParentHeader = Boolean(isParentByCtx2 || isParentByL1);

    if (isParentHeader) {
      const normHdr = (s) => String(s || '').replace(/[\s：:]+/g, '').toLowerCase();
      const targetHdrNorm = normHdr(c0Text);
      const valColText = (row.cells || []).slice(1).map((c) => (c.text || '').trim()).join('');
      const hasDuplicateSurvivingSibling = !valColText && Boolean(targetHdrNorm) && record.rows.some((otherRow, idx) =>
        idx > 0
        && idx !== rIdx
        && !deleteSet.has(idx)
        && normHdr(otherRow?.cells?.[0]?.text) === targetHdrNorm
      );
      if (hasDuplicateSurvivingSibling) {
        deleteDocxRow(session.engine, record, rIdx);
        deleted.push({ rowIndex: rIdx, text: c0Text });
        continue;
      }
      // 检查后续是否存在不被删除的非空子行
      let hasSurvivingChild = false;
      for (let k = rIdx + 1; k < record.rows.length; k++) {
        if (deleteSet.has(k)) continue;
        const childRow = record.rows[k];
        const childText = (childRow?.cells || []).map(c => (c.text || '').trim()).join('');
        if (childText) {
          hasSurvivingChild = true;
          break;
        }
      }
      if (hasSurvivingChild) {
        protectedRows.push({ rowIndex: rIdx, label: c0Text });
        deleteSet.delete(rIdx);
        continue;
      }
    }

    deleteDocxRow(session.engine, record, rIdx);
    deleted.push(rIdx);
  }

  if (deleted.length > 0) session.modifiedSections.add(sectionNumber);
  return { success: true, sectionNumber, deleted, protected: protectedRows };
}

function setRunStyleNodes(doc, runNode, { fontFamily, asciiFontFamily, fontSize, bold } = {}) {
  let rPr = runNode.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
  if (!rPr) {
    rPr = doc.createElementNS(W_NS, 'w:rPr');
    runNode.insertBefore(rPr, runNode.firstChild);
  }
  if (fontFamily || asciiFontFamily) {
    const eaFont = fontFamily || asciiFontFamily;
    const ascFont = asciiFontFamily || fontFamily;
    let rFonts = rPr.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
    if (!rFonts) {
      rFonts = doc.createElementNS(W_NS, 'w:rFonts');
      rPr.appendChild(rFonts);
    }
    ['ascii', 'hAnsi', 'eastAsia', 'cs'].forEach(a => {
      if (rFonts.hasAttribute(`w:${a}`)) rFonts.removeAttribute(`w:${a}`);
      if (rFonts.hasAttributeNS(W_NS, a)) rFonts.removeAttributeNS(W_NS, a);
    });
    rFonts.setAttributeNS(W_NS, 'w:ascii', ascFont);
    rFonts.setAttributeNS(W_NS, 'w:hAnsi', ascFont);
    rFonts.setAttributeNS(W_NS, 'w:eastAsia', eaFont);
    rFonts.setAttributeNS(W_NS, 'w:cs', ascFont);
  }
  if (fontSize) {
    let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')?.[0];
    if (!sz) {
      sz = doc.createElementNS(W_NS, 'w:sz');
      rPr.appendChild(sz);
    }
    if (sz.hasAttribute('w:val')) sz.removeAttribute('w:val');
    sz.setAttributeNS(W_NS, 'w:val', String(fontSize));

    let szCs = rPr.getElementsByTagNameNS(W_NS, 'szCs')?.[0];
    if (!szCs) {
      szCs = doc.createElementNS(W_NS, 'w:szCs');
      rPr.appendChild(szCs);
    }
    if (szCs.hasAttribute('w:val')) szCs.removeAttribute('w:val');
    szCs.setAttributeNS(W_NS, 'w:val', String(fontSize));
  }
  if (bold === true) {
    if (!rPr.getElementsByTagNameNS(W_NS, 'b')?.[0]) {
      rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
    }
  } else if (bold === false) {
    Array.from(rPr.getElementsByTagNameNS(W_NS, 'b')).forEach(n => rPr.removeChild(n));
    Array.from(rPr.getElementsByTagNameNS(W_NS, 'bCs')).forEach(n => rPr.removeChild(n));
  }
}

export const GLOBAL_ROLE_STYLE_TOKENS = {
  getProfile(isEn = false, typographyProfile = null) {
    return {
      isEnglish: isEn,
      fontFamily: typographyProfile?.fontFamily || null,
      asciiFontFamily: typographyProfile?.asciiFontFamily || typographyProfile?.fontFamily || null,
      seqFontFamily: typographyProfile?.seqFontFamily || typographyProfile?.fontFamily || null,
      seqAsciiFontFamily: typographyProfile?.seqAsciiFontFamily || typographyProfile?.asciiFontFamily || typographyProfile?.fontFamily || null,
      labelFontSize: typographyProfile?.labelFontSize || typographyProfile?.valueFontSize || null,
      seqFontSize: typographyProfile?.seqFontSize || typographyProfile?.valueFontSize || typographyProfile?.labelFontSize || null,
      valueFontSize: typographyProfile?.valueFontSize || typographyProfile?.labelFontSize || null,
      tabStops: typographyProfile?.tabStops || null
    };
  },
  getRoleSpec(role, profile) {
    switch (role) {
      case 'SEQ_NUM':
        return { fontFamily: profile.seqFontFamily, asciiFontFamily: profile.seqAsciiFontFamily, fontSize: profile.seqFontSize, bold: true, jc: 'left' };
      case 'LABEL':
        return { fontFamily: profile.fontFamily, fontSize: profile.labelFontSize, bold: true, jc: 'left' };
      case 'BOLD_EXPLANATION':
        return { fontFamily: profile.fontFamily, fontSize: profile.labelFontSize, bold: true, jc: 'left' };
      case 'EXPLANATION':
        return { fontFamily: profile.fontFamily, fontSize: profile.valueFontSize, bold: false, jc: 'left' };
      case 'VALUE':
      default:
        return { fontFamily: profile.fontFamily, fontSize: profile.valueFontSize, bold: false, jc: 'left' };
    }
  }
};

/**
 * 拓扑驱动的编辑器全局几何与字体硬锁 (Apply Topology Typography Lock - REQ-TOPO-LOCK-01~02)
 * 严格以当前模板提取的 typographyProfile 为唯一准绳，统一字号、字体、子题头加粗、单 <w:tab/> 与 420/560 dxa 标尺。
 */
export function applyTopologyTypographyLock(session, typographyProfile = null, paginationPolicy = null) {
  const activeTypo = typographyProfile || session.templateProfile?.typographyProfile || null;
  const geom = session.templateProfile?.geometryProfile || {};
  const measureWidthFromSession = () => {
    for (const r of session.engine.records || []) {
      const tbl = r.tableNode || r.node || r.rows?.[0]?.node?.parentNode;
      const w = Number(tbl?.getElementsByTagNameNS(W_NS, 'tblW')?.[0]?.getAttributeNS(W_NS, 'w') || tbl?.getElementsByTagNameNS(W_NS, 'tblW')?.[0]?.getAttribute('w:w'));
      if (Number.isFinite(w) && w > 0) return w;
    }
    return null;
  };
  const measureTwoColFromSession = () => {
    for (const r of session.engine.records || []) {
      const tbl = r.tableNode || r.node || r.rows?.[0]?.node?.parentNode;
      const gcs = Array.from(tbl?.getElementsByTagNameNS(W_NS, 'gridCol') || []);
      if (gcs.length === 2) {
        const ws = gcs.map(g => Number(g.getAttributeNS(W_NS, 'w') || g.getAttribute('w:w'))).filter(n => Number.isFinite(n) && n > 0);
        if (ws.length === 2) return ws;
      }
    }
    return null;
  };
  const measureRowHeightFromSession = () => {
    const valSz = Number(activeTypo?.valueFontSize || 24);
    const minSane = Math.round((valSz / 2) * 20 * 0.75);
    const counts = new Map();
    for (const r of session.engine.records || []) {
      for (let i = 1; i < (r.rows || []).length; i++) {
        const trPr = r.rows[i]?.node?.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
        const trH = trPr?.getElementsByTagNameNS(W_NS, 'trHeight')?.[0];
        const val = Number(trH?.getAttributeNS(W_NS, 'val') || trH?.getAttribute('w:val') || 0);
        if (val >= minSane && val <= 600) counts.set(val, (counts.get(val) || 0) + 1);
      }
    }
    return counts.size > 0
      ? Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
      : 0;
  };
  const measureCellMarginsFromSession = () => {
    const counts = new Map();
    for (const r of session.engine.records || []) {
      const tbl = r.tableNode || r.node || r.rows?.[0]?.node?.parentNode;
      const tcm = tbl?.getElementsByTagNameNS(W_NS, 'tblPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tblCellMar')?.[0];
      if (!tcm) continue;
      const readSide = (side) => {
        const el = tcm.getElementsByTagNameNS(W_NS, side)?.[0];
        const v = Number(el?.getAttributeNS(W_NS, 'w') || el?.getAttribute('w:w'));
        return Number.isFinite(v) ? v : 0;
      };
      const cm = { top: readSide('top'), bottom: readSide('bottom'), left: readSide('left'), right: readSide('right') };
      const key = `${cm.top}:${cm.bottom}:${cm.left}:${cm.right}`;
      counts.set(key, { count: (counts.get(key)?.count || 0) + 1, cm });
    }
    return counts.size > 0 ? Array.from(counts.values()).sort((a, b) => b.count - a.count)[0].cm : null;
  };
  const stdWidthDxa = geom.standardTableWidthDxa || measureWidthFromSession() || null;
  const stdTwoColDxa = geom.standardTwoColGridDxa || measureTwoColFromSession() || null;
  const stdRowHeightDxa = Number(geom.standardRowHeightDxa || session.topology?.geometryProfile?.standardRowHeightDxa || measureRowHeightFromSession() || 0);
  const stdCellMargins = geom.standardCellMargins || session.topology?.geometryProfile?.standardCellMargins || measureCellMarginsFromSession() || null;

  const isEn = Boolean(activeTypo?.isEnglish ?? session.isEnglish);
  const profile = GLOBAL_ROLE_STYLE_TOKENS.getProfile(isEn, activeTypo);

  const doc = session.engine.documentXml;
  if (!doc) return { success: false };

  // 1. 英文版全篇标点纯度兜底：清除残留全角冒号
  if (isEn) {
    const allTs = Array.from(doc.getElementsByTagNameNS(W_NS, 't'));
    for (const tNode of allTs) {
      if (tNode.textContent && /：/.test(tNode.textContent)) {
        tNode.textContent = tNode.textContent.replace(/：/g, ':');
      }
    }
  }

  // 同步刷新内存中单元格实时文本，确保全篇最长序号扫描与真实 DOM 一致
  for (const rec of session.engine.records || []) {
    for (const r of rec.rows || []) {
      for (const c of r.cells || []) {
        if (c?.node) c.text = (c.node.textContent || '').trim();
      }
    }
  }

  // 全局分栏表格统一制表位：扫描全篇多列表格中的最长序号（含 4 位数），保证全篇分栏表格标签正文首字落在同一条垂直线上
  const globalMultiColTabDxa = resolveDocumentMultiColTabStopDxa({
    sections: session.engine.records || [],
    tabStops: profile.tabStops,
    seqFontSize: profile.seqFontSize || profile.labelFontSize,
    fallbackIndentDxa: profile.tabStops?.tierA || 0
  });

  for (const record of session.engine.records || []) {
    const secNum = record.sectionNumber;
    if (!Array.isArray(record.rows)) continue;

    const tblNode = record.tableNode || record.node || record.rows?.[0]?.node?.parentNode;

    // 通用结构清理：若两列 KV 表存在空首格的冗余 3 列行（非多列数据表），移除空占位列
    const isMostlyTwoColKv = record.rows.filter(r => (r.cells || []).length <= 2).length > record.rows.length / 2;
    if (session.legacyCompat !== false && isMostlyTwoColKv && tblNode) {
      const trNodes = Array.from(tblNode.getElementsByTagNameNS(W_NS, 'tr'));
      for (let rIdx = 1; rIdx < trNodes.length; rIdx++) {
        const tr = trNodes[rIdx];
        const tcs = Array.from(tr.childNodes).filter(n => n.nodeType === 1 && n.localName === 'tc');
        if (tcs.length === 3 && !(tcs[0].textContent || '').trim()) {
          tr.removeChild(tcs[0]);
          const row = record.rows[rIdx];
          if (row?.cells?.length === 3 && !(row.cells[0]?.text || '').trim()) {
            row.cells.splice(0, 1);
          }
        }
      }
    }

    // @ANTIGRAVITY_INVARIANT_LOCK_START: 统一所有章节 tblGrid 总宽为 stdWidthDxa，并将所有 2 列 KV 表统一至 stdTwoColDxa；若多列模板在本轮输出 <=2 列，重建为标准 2 列网格
    if (tblNode && stdWidthDxa) {
      let tblPr = tblNode.getElementsByTagNameNS(W_NS, 'tblPr')?.[0];
      if (!tblPr) {
        tblPr = doc.createElementNS(W_NS, 'w:tblPr');
        tblNode.insertBefore(tblPr, tblNode.firstChild);
      }
      let tblW = tblPr.getElementsByTagNameNS(W_NS, 'tblW')?.[0];
      if (!tblW) {
        tblW = doc.createElementNS(W_NS, 'w:tblW');
        tblPr.appendChild(tblW);
      }
      setWAttr(tblW, 'w', stdWidthDxa);
      setWAttr(tblW, 'type', 'dxa');

      const tblGridAll = tblNode.getElementsByTagNameNS(W_NS, 'tblGrid')?.[0];
      const gcs = tblGridAll ? Array.from(tblGridAll.getElementsByTagNameNS(W_NS, 'gridCol')) : [];
      const isMultiColTplToTwoCol = gcs.length >= 3 && record.rows.slice(1).every(r => (r.cells || []).length <= 2);
      if (!isMultiColTplToTwoCol && tblGridAll) {
        const gcWidths = gcs.map(gc => Number(gc.getAttributeNS(W_NS, 'w') || gc.getAttribute('w:w') || 0));
        const gcSum = gcWidths.reduce((a, b) => a + b, 0);
        if (gcs.length === 2 && Array.isArray(stdTwoColDxa) && stdTwoColDxa.length === 2) {
            setWAttr(gcs[0], 'w', stdTwoColDxa[0]);
            setWAttr(gcs[1], 'w', stdTwoColDxa[1]);
            for (const r of record.rows) {
              const rCells = r.cells || [];
              if (rCells.length === 2) {
                for (let ci = 0; ci < 2; ci++) {
                  const tcPr = rCells[ci]?.node?.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
                  const tcW = tcPr?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
                  if (tcW) setWAttr(tcW, 'w', stdTwoColDxa[ci]);
                }
              } else if (rCells.length === 1) {
                const tcPr = rCells[0]?.node?.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
                const tcW = tcPr?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
                if (tcW) setWAttr(tcW, 'w', stdWidthDxa);
              }
            }
          } else if (gcs.length > 0 && gcSum > 0 && gcSum !== stdWidthDxa) {
            const diff = stdWidthDxa - gcSum;
            const lastIdx = gcs.length - 1;
            const newLastW = Math.max(400, gcWidths[lastIdx] + diff);
            setWAttr(gcs[lastIdx], 'w', newLastW);
            for (const r of record.rows) {
              const rCells = r.cells || [];
              if (rCells.length === 1 && rCells[0]?.node) {
                const tcW = rCells[0].node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
                if (tcW) setWAttr(tcW, 'w', stdWidthDxa);
              } else if (rCells.length >= 2) {
                const tcWs = rCells.map(c => Number(c?.node?.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tcW')?.[0]?.getAttributeNS(W_NS, 'w') || c?.node?.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tcW')?.[0]?.getAttribute('w:w') || 0));
                const rSum = tcWs.reduce((a, b) => a + b, 0);
                if (rSum > 0 && rSum !== stdWidthDxa) {
                  const lastCellTcW = rCells[rCells.length - 1]?.node?.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
                  if (lastCellTcW) {
                    setWAttr(lastCellTcW, 'w', Math.max(400, tcWs[tcWs.length - 1] + (stdWidthDxa - rSum)));
                  }
                }
              }
            }
          }
      }

      if (isMultiColTplToTwoCol && Array.isArray(stdTwoColDxa) && stdTwoColDxa.length === 2) {
        const tblGrid = tblNode.getElementsByTagNameNS(W_NS, 'tblGrid')?.[0];
        if (tblGrid) {
          Array.from(tblGrid.getElementsByTagNameNS(W_NS, 'gridCol')).forEach(gc => tblGrid.removeChild(gc));
          for (const colW of stdTwoColDxa) {
            const gc = doc.createElementNS(W_NS, 'w:gridCol');
            setWAttr(gc, 'w', colW);
            tblGrid.appendChild(gc);
          }
        }
        for (const r of record.rows) {
          const rCells = r.cells || [];
          if (rCells.length === 1 && rCells[0]?.node) {
            let tcPr = rCells[0].node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
            if (!tcPr) {
              tcPr = doc.createElementNS(W_NS, 'w:tcPr');
              rCells[0].node.insertBefore(tcPr, rCells[0].node.firstChild);
            }
            let gs = tcPr.getElementsByTagNameNS(W_NS, 'gridSpan')?.[0];
            if (!gs) {
              gs = doc.createElementNS(W_NS, 'w:gridSpan');
              tcPr.appendChild(gs);
            }
            setWAttr(gs, 'val', 2);
            let tcW = tcPr.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
            if (!tcW) {
              tcW = doc.createElementNS(W_NS, 'w:tcW');
              tcPr.appendChild(tcW);
            }
            setWAttr(tcW, 'w', stdWidthDxa);
            setWAttr(tcW, 'type', 'dxa');
          } else if (rCells.length === 2) {
            rCells.forEach((c, idx) => {
              if (!c?.node) return;
              let tcPr = c.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
              if (!tcPr) {
                tcPr = doc.createElementNS(W_NS, 'w:tcPr');
                c.node.insertBefore(tcPr, c.node.firstChild);
              }
              Array.from(tcPr.getElementsByTagNameNS(W_NS, 'gridSpan')).forEach(g => tcPr.removeChild(g));
              let tcW = tcPr.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
              if (!tcW) {
                tcW = doc.createElementNS(W_NS, 'w:tcW');
                tcPr.appendChild(tcW);
              }
              setWAttr(tcW, 'w', stdTwoColDxa[idx]);
              setWAttr(tcW, 'type', 'dxa');
            });
          }
        }
      }
    }
    // @ANTIGRAVITY_INVARIANT_LOCK_END

    // 0. 排查并补全任意 N 个 Section 标题序号 + 页眉/短说明防跨页撕裂 (keepNext / cantSplit)
    if (secNum >= 1 && record.rows[0]?.cells?.length > 0) {
      for (const hCell of record.rows[0].cells) {
        const hTxt = (hCell.text || '').trim();
        const garbledPrefixRe = new RegExp(`^[a-zA-Z]{1,3}${secNum}\\s*[.．、]\\s*`);
        if (hTxt && !new RegExp(`^${secNum}\\s*[.．、]`).test(hTxt)) {
          const cleanHTxt = hTxt.replace(garbledPrefixRe, '').trim();
          const tNodes = Array.from(hCell.node?.getElementsByTagNameNS(W_NS, 't') || []);
          const firstNonEmpty = tNodes.find(tn => (tn.textContent || '').trim().length > 0);
          if (firstNonEmpty) {
            firstNonEmpty.textContent = `${secNum}. ${firstNonEmpty.textContent.trimStart().replace(garbledPrefixRe, '').trimStart()}`;
          }
          hCell.text = `${secNum}. ${cleanHTxt}`;
        }
        for (const hp of Array.from(hCell.node?.getElementsByTagNameNS(W_NS, 'p') || [])) {
          let hpPr = hp.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
          if (!hpPr) {
            hpPr = doc.createElementNS(W_NS, 'w:pPr');
            hp.insertBefore(hpPr, hp.firstChild);
          }
          if (!hpPr.getElementsByTagNameNS(W_NS, 'keepNext')?.[0]) {
            hpPr.appendChild(doc.createElementNS(W_NS, 'w:keepNext'));
          }
        }
      }
      if (record.rows[0]?.node) {
        let hTrPr = record.rows[0].node.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
        if (!hTrPr) {
          hTrPr = doc.createElementNS(W_NS, 'w:trPr');
          record.rows[0].node.insertBefore(hTrPr, record.rows[0].node.firstChild);
        }
        if (!hTrPr.getElementsByTagNameNS(W_NS, 'cantSplit')?.[0]) {
          hTrPr.appendChild(doc.createElementNS(W_NS, 'w:cantSplit'));
        }
      }
      const activePaginationPolicy = paginationPolicy || session?.userPolicy?.paginationPolicy || null;
      session.activePaginationPolicy = activePaginationPolicy;
      const defaultValSz = Number(profile?.valueFontSize || (session.isEnglish ? 19 : 24));
      for (let bIdx = 1; bIdx < (record.rows || []).length; bIdx++) {
        const bTr = record.rows[bIdx]?.node;
        if (!bTr) continue;
        let bTrPr = bTr.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
        const keepRowAtomic = shouldApplyRowCantSplit(bTr, {
          rowIndex: bIdx,
          paginationPolicy: activePaginationPolicy,
          defaultFontSizeHalfPt: defaultValSz
        });
        if (!keepRowAtomic) {
          if (bTrPr) {
            Array.from(bTrPr.getElementsByTagNameNS(W_NS, 'cantSplit')).forEach((cs) => bTrPr.removeChild(cs));
          }
        } else {
          if (!bTrPr) {
            bTrPr = doc.createElementNS(W_NS, 'w:trPr');
            bTr.insertBefore(bTrPr, bTr.firstChild);
          }
          if (!bTrPr.getElementsByTagNameNS(W_NS, 'cantSplit')?.[0]) {
            bTrPr.appendChild(doc.createElementNS(W_NS, 'w:cantSplit'));
          }
        }
      }
      // 统一表级 tblCellMar 投影（源于模板拓扑识别参数）
      const tblPrNode = tblNode?.getElementsByTagNameNS(W_NS, 'tblPr')?.[0];
      if (stdCellMargins && tblPrNode) {
        let tblCellMar = tblPrNode.getElementsByTagNameNS(W_NS, 'tblCellMar')?.[0];
        if (!tblCellMar) {
          tblCellMar = doc.createElementNS(W_NS, 'w:tblCellMar');
          tblPrNode.appendChild(tblCellMar);
        }
        for (const side of ['top', 'left', 'bottom', 'right']) {
          let sideEl = tblCellMar.getElementsByTagNameNS(W_NS, side)?.[0];
          if (!sideEl) {
            sideEl = doc.createElementNS(W_NS, `w:${side}`);
            tblCellMar.appendChild(sideEl);
          }
          setWAttr(sideEl, 'w', String(stdCellMargins[side] ?? 0));
          setWAttr(sideEl, 'type', 'dxa');
        }
      }
    }

    // 终态安全清理：在所有写入与追加结束后，剔除无任何文本内容的纯空幽灵行
    for (let rIdx = record.rows.length - 1; rIdx >= 1; rIdx--) {
      const rowText = (record.rows[rIdx]?.cells || []).map(c => (c.text || '').trim()).join('');
      if (!rowText && record.rows.length > 2) {
        deleteDocxRow(session.engine, record, rIdx);
      }
    }

    const legacyCompat = session.legacyCompat !== false;
    // 纯单列通栏大纲章节（如多层级通栏）禁止执行序号重排
    const isPureFullWidthRecord = record.rows.length > 1 && record.rows.slice(1).every(r => (r.cells || []).length === 1);
    const isFullWidthOutlineRecord = isPureFullWidthRecord && (
      (session.context2?.sections?.[secNum]?.items || []).some((it) => it?.role === 'FULL_WIDTH_STRUCTURED')
      || (session.topology?.sections || []).some((s) => Number(s.sectionNumber) === Number(secNum) && (s.layoutType === 'FULL_WIDTH_OUTLINE' || s.capabilities?.isFullWidthOutline))
    );

    // 若章节内序号因语义锚点匹配+末尾追加而出现乱序/跳号，则自动重排为连续序号
    const seqRows = [];
    for (let rIdx = 1; rIdx < record.rows.length; rIdx++) {
      const c0 = record.rows[rIdx]?.cells?.[0];
      const t = (c0?.text || '').trim();
      const sm = t.match(/^(\d+)\.(\d+)/);
      if (sm && Number(sm[1]) === secNum) seqRows.push({ rIdx, c0, sub: Number(sm[2]), rawSeq: `${sm[1]}.${sm[2]}` });
    }
    const isSeqOrdered = seqRows.every((sr, idx) => sr.sub === idx + 1);
    if (!isPureFullWidthRecord && seqRows.length > 0 && !isSeqOrdered) {
      seqRows.forEach((sr, idx) => {
        const expectedSeq = `${secNum}.${idx + 1}`;
        if (sr.rawSeq !== expectedSeq && sr.c0?.node) {
          const tNodes = Array.from(sr.c0.node.getElementsByTagNameNS(W_NS, 't'));
          for (const tn of tNodes) {
            if (tn.textContent && tn.textContent.includes(sr.rawSeq)) {
              tn.textContent = tn.textContent.replace(sr.rawSeq, expectedSeq);
              sr.c0.text = sr.c0.text.replace(sr.rawSeq, expectedSeq);
              break;
            }
          }
        }
      });
    }

    // 多列表格统一消费全篇 globalMultiColTabDxa；纯单列无序号容器（无序号/分栏基准可对齐）子标签顶格 0 dxa；单列有序号通栏消费自身最长序号动态包络
    const isMultiColRecord = record.rows.some((r, idx) => idx > 0 && (r.cells || []).length >= 2);
    const hasSeqLabelsInRecord = record.rows.slice(1).some(r => /^\d+\.\d+/.test((r.cells?.[0]?.text || '').trim()));
    const isPureFullWidthUnsequenced = isPureFullWidthRecord && !hasSeqLabelsInRecord;
    let maxSeqStr = '';
    for (let rIdx = 1; rIdx < record.rows.length; rIdx++) {
      const t = (record.rows[rIdx]?.cells?.[0]?.text || '').trim();
      const sm = t.match(/^(\d+(?:\.\d+)+)/);
      if (sm && sm[1].length > maxSeqStr.length) {
        maxSeqStr = sm[1];
      }
    }
    const targetTabDxa = isPureFullWidthUnsequenced
      ? 0
      : (isMultiColRecord
        ? globalMultiColTabDxa
        : (computeSafeSeqTabStopDxa({
            seqText: maxSeqStr,
            tabStops: profile.tabStops,
            seqFontSize: profile.seqFontSize || profile.labelFontSize
          }) || profile.tabStops?.tierA || 0));

    const firstMultiColRowIdx = record.rows.findIndex((r, idx) =>
      idx > 0 && (r.cells || []).length >= 3 && (r.cells || []).filter(c => (c.text || '').trim()).length >= 2
    );
    const hdrRow = record.rows[0];
    if (hdrRow?.node) {
      let hdrTrPr = hdrRow.node.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
      if (!hdrTrPr) {
        hdrTrPr = doc.createElementNS(W_NS, 'w:trPr');
        hdrRow.node.insertBefore(hdrTrPr, hdrRow.node.firstChild);
      }
      if (!hdrTrPr.getElementsByTagNameNS(W_NS, 'tblHeader')?.[0]) {
        hdrTrPr.appendChild(doc.createElementNS(W_NS, 'w:tblHeader'));
      }
      if (!hdrTrPr.getElementsByTagNameNS(W_NS, 'cantSplit')?.[0]) {
        hdrTrPr.appendChild(doc.createElementNS(W_NS, 'w:cantSplit'));
      }
      const hdrHeightDxa = Number(session.topology?.stylePrototypes?.SECTION_HEADER?.rowHeightDxa || 0) || Math.max(320, stdRowHeightDxa || 244);
      let hdrTrHeight = hdrTrPr.getElementsByTagNameNS(W_NS, 'trHeight')?.[0];
      if (!hdrTrHeight) {
        hdrTrHeight = doc.createElementNS(W_NS, 'w:trHeight');
        hdrTrPr.appendChild(hdrTrHeight);
      }
      setWAttr(hdrTrHeight, 'val', String(hdrHeightDxa));
      setWAttr(hdrTrHeight, 'hRule', 'atLeast');
      for (const hCell of hdrRow.cells || []) {
        if (!hCell?.node) continue;
        let hTcPr = hCell.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
        if (!hTcPr) {
          hTcPr = doc.createElementNS(W_NS, 'w:tcPr');
          hCell.node.insertBefore(hTcPr, hCell.node.firstChild);
        }
        let hVAlign = hTcPr.getElementsByTagNameNS(W_NS, 'vAlign')?.[0];
        if (!hVAlign) {
          hVAlign = doc.createElementNS(W_NS, 'w:vAlign');
          hTcPr.appendChild(hVAlign);
        }
        hVAlign.setAttributeNS(W_NS, 'w:val', 'center');
        const hdrSpec = GLOBAL_ROLE_STYLE_TOKENS.getRoleSpec('SECTION_HEADER', profile);
        const hdrSz = String(session.topology?.stylePrototypes?.SECTION_HEADER?.sz || hdrSpec?.fontSize || profile.headerFontSize || 24);
        if (profile.fontFamily || profile.asciiFontFamily || hdrSz) {
          const hRuns = Array.from(hCell.node.getElementsByTagNameNS(W_NS, 'r'));
          for (const hr of hRuns) {
            setRunStyleNodes(doc, hr, {
              fontFamily: profile.fontFamily || hdrSpec?.fontFamily,
              asciiFontFamily: profile.asciiFontFamily || hdrSpec?.asciiFontFamily,
              fontSize: hdrSz
            });
          }
        }
      }
    }

    const resolveCtx2CellRole = (cellTextVal, colCount = 1) => {
      const norm = (s) => String(s || '').replace(/\u00A0/g, ' ').replace(/：/g, ':').replace(/\s+/g, ' ').trim();
      const txt = norm(cellTextVal);
      if (!txt) return '';
      const rawCtxSec = session.context2?.unifiedNodes?.[secNum]
        || session.context2?.classificationSections?.[secNum]
        || session.context2?.sections?.[secNum]?.items
        || session.context2?.sections?.[secNum]
        || [];
      const expectedGrid = colCount === 1 ? 'full_width' : (colCount === 2 ? 'kv' : 'multi_col');
      const ctxNodes = (Array.isArray(rawCtxSec) ? rawCtxSec : []).filter((n) => {
        const gt = String(n?.gridType || n?.roleParam?.gridType || '').toLowerCase();
        return !gt || gt === expectedGrid;
      });
      const extractRole = (n) => String(n.roleParam?.roleKey || n.roleParamsKey || n.roleKey || n.role || '').toUpperCase();
      const exactHit = ctxNodes.find((n) => {
        const ntCn = norm(n.textCn || n.labelCn || n.cellsCn?.[0]);
        const ntEn = norm(n.textEn || n.labelEn || n.cellsEn?.[0]);
        return (ntCn && ntCn === txt) || (ntEn && ntEn === txt);
      });
      if (exactHit) return extractRole(exactHit);
      if (colCount >= 2) {
        const prefixHit = ctxNodes.find((n) => {
          const ntCn = norm(n.textCn || n.labelCn || n.cellsCn?.[0]);
          const ntEn = norm(n.textEn || n.labelEn || n.cellsEn?.[0]);
          return (ntCn && ntCn.startsWith(txt)) || (ntEn && ntEn.startsWith(txt));
        });
        if (prefixHit) return extractRole(prefixHit);
      }
      return '';
    };

    for (let rIdx = 1; rIdx < record.rows.length; rIdx++) {
      const row = record.rows[rIdx];
      const cells = row.cells || [];
      const rowC0Trim = (cells[0]?.text || '').trim();
      const rowCtxRole = (cells.length <= 2) ? resolveCtx2CellRole(rowC0Trim, cells.length) : '';
      const rowIsExplicitExplanation = rowCtxRole === 'EXPLANATION';
      const isRowMultiColHeader = (firstMultiColRowIdx > 0 && rIdx === firstMultiColRowIdx && cells.length >= 3);
      const isRowMultiColData = (cells.length >= 3 && !isRowMultiColHeader && !/^\d+\.\d+/.test(rowC0Trim));
      const rowRoleKey = resolvePhysicalRowRoleKey({
        cells,
        isMultiColHeader: isRowMultiColHeader,
        isMultiColData: isRowMultiColData,
        firstCellText: rowC0Trim
      });
      const roleRowHeightDxa = Number(
        session.topology?.stylePrototypes?.[rowRoleKey]?.rowHeightDxa
        || profile?.stylePrototypes?.[rowRoleKey]?.rowHeightDxa
        || stdRowHeightDxa
        || 0
      );

      // 按拓扑角色原型投影最小行高 (hRule='atLeast'：单行对齐原型高度，内容过多换行时自动撑开不截断)
      if (roleRowHeightDxa > 0 && row.node) {
        let trPr = row.node.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
        if (!trPr) {
          trPr = doc.createElementNS(W_NS, 'w:trPr');
          row.node.insertBefore(trPr, row.node.firstChild);
        }
        let trHeight = trPr.getElementsByTagNameNS(W_NS, 'trHeight')?.[0];
        if (!trHeight) {
          trHeight = doc.createElementNS(W_NS, 'w:trHeight');
          trPr.appendChild(trHeight);
        }
        setWAttr(trHeight, 'val', String(roleRowHeightDxa));
        setWAttr(trHeight, 'hRule', 'atLeast');
      } else if (cells.length === 2 && row.node) {
        const valTxt = (cells[1]?.text || '').trim();
        if (!valTxt.includes('\n') && valTxt.length < 60) {
          const trPr = row.node.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
          const trHeight = trPr?.getElementsByTagNameNS(W_NS, 'trHeight')?.[0];
          if (trHeight && Number(trHeight.getAttributeNS(W_NS, 'val') || trHeight.getAttribute('w:val') || 0) > 450) {
            trPr.removeChild(trHeight);
          }
        }
      }

      for (let cIdx = 0; cIdx < cells.length; cIdx++) {
        const cell = cells[cIdx];
        if (!cell?.node) continue;

        // 2-col KV 行双列垂直对齐锁定至角色拓扑基准（默认 center，避免被个别 top 单元格误覆写）
        if (cells.length === 2) {
          const roleProtoVAlign = session.topology?.stylePrototypes?.[rowRoleKey]?.vAlign;
          const targetKvVAlign = (roleProtoVAlign && roleProtoVAlign !== 'top' ? roleProtoVAlign : null)
            || profile?.stylePrototypes?.VALUE?.vAlign
            || 'center';
          let tcPr = cell.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
          if (!tcPr) {
            tcPr = doc.createElementNS(W_NS, 'w:tcPr');
            cell.node.insertBefore(tcPr, cell.node.firstChild);
          }
          let vAlignEl = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')?.[0];
          if (!vAlignEl) {
            vAlignEl = doc.createElementNS(W_NS, 'w:vAlign');
            tcPr.appendChild(vAlignEl);
          }
          vAlignEl.setAttributeNS(W_NS, 'w:val', targetKvVAlign);
        }

        // 兜底补齐段落行距至目标拓扑基准 (300 = 1.25x)，防止部分模板单元格退化为 240 单倍行距或无 spacing
        const roleLineSp = Number(session.topology?.stylePrototypes?.[rowRoleKey]?.lineSpacing || 0);
        const baseLineSpacing = String(profile?.lineSpacing || (roleLineSp >= 260 ? roleLineSp : 300));
        for (const pEl of Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'))) {
          let pPrEl = pEl.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
          if (!pPrEl) {
            pPrEl = doc.createElementNS(W_NS, 'w:pPr');
            pEl.insertBefore(pPrEl, pEl.firstChild);
          }
          let spEl = pPrEl.getElementsByTagNameNS(W_NS, 'spacing')?.[0];
          if (!spEl) {
            spEl = doc.createElementNS(W_NS, 'w:spacing');
            pPrEl.appendChild(spEl);
            setWAttr(spEl, 'line', baseLineSpacing);
            setWAttr(spEl, 'lineRule', 'auto');
          } else {
            const curLine = Number(spEl.getAttributeNS(W_NS, 'line') || spEl.getAttribute('w:line') || 0);
            if (!curLine || curLine < 260) {
              setWAttr(spEl, 'line', baseLineSpacing);
              setWAttr(spEl, 'lineRule', 'auto');
            }
          }
        }

        const c0TextTrim = (cells[0]?.text || '').trim();
        const isMultiColGroupRow = cells.length >= 3 && cells.slice(1).every(c => !(c.text || '').trim());
        const isPreGridExplanationRow = (firstMultiColRowIdx > 0 && rIdx === firstMultiColRowIdx - 1 && cells.length === 1 && !/^\d+\.\d+/.test(c0TextTrim) && !/[：:]$/.test(c0TextTrim));
        const isMultiColHeaderRow = (firstMultiColRowIdx > 0 && rIdx === firstMultiColRowIdx && cells.length >= 3);
        const isMultiColDataRow = (cells.length >= 3 && !isMultiColGroupRow && !isMultiColHeaderRow && !/^\d+\.\d+/.test(c0TextTrim));
        const isLabelCol = (cIdx === 0 && cells.length >= 2 && !isMultiColDataRow && !isPreGridExplanationRow);
        if (isPreGridExplanationRow || (isMultiColDataRow && cIdx === 0)) {
          Array.from(cell.node.getElementsByTagNameNS(W_NS, 'b')).forEach(b => b.parentNode?.removeChild(b));
          Array.from(cell.node.getElementsByTagNameNS(W_NS, 'bCs')).forEach(b => b.parentNode?.removeChild(b));
        }
        // 多列网格表头与数据行全格垂直+水平居中；网格上方前置说明行左对齐+垂直居中
        if (isMultiColHeaderRow || isMultiColDataRow || isPreGridExplanationRow) {
          let tcPr = cell.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
          if (!tcPr) {
            tcPr = doc.createElementNS(W_NS, 'w:tcPr');
            cell.node.insertBefore(tcPr, cell.node.firstChild);
          }
          let vAlignEl = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')?.[0];
          if (!vAlignEl) {
            vAlignEl = doc.createElementNS(W_NS, 'w:vAlign');
            tcPr.appendChild(vAlignEl);
          }
          vAlignEl.setAttributeNS(W_NS, 'w:val', 'center');
          const targetJc = isPreGridExplanationRow ? 'left' : 'center';
          for (const pNode of Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'))) {
            let pPr = pNode.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
            if (!pPr) {
              pPr = doc.createElementNS(W_NS, 'w:pPr');
              pNode.insertBefore(pPr, pNode.firstChild);
            }
            let jcEl = pPr.getElementsByTagNameNS(W_NS, 'jc')?.[0];
            if (!jcEl) {
              jcEl = doc.createElementNS(W_NS, 'w:jc');
              pPr.appendChild(jcEl);
            }
            jcEl.setAttributeNS(W_NS, 'w:val', targetJc);
            if (targetJc === 'center') {
              clearParagraphIndent(pPr);
            }
          }
        }
        const rawCellText = (cell.text || '').trim();

        const cellPCount = cell.node.getElementsByTagNameNS(W_NS, 'p').length;
        const isOutlineCell = cells.length === 1 && (cellPCount > 1 || isFullWidthOutlineRecord);

        // A. 三源确定性子题头判定（零标点/字数猜测：仅认 Context2 审批角色 + 母版固有加粗样式 + L1 用户策略）
        const mustBoldCell = isLabelCol && (/[：:]$/.test(rawCellText) || /^\d+\.\d+\b/.test(rawCellText));
        const mustBoldSingleCol = (() => {
          if (cells.length !== 1 || isPreGridExplanationRow || isOutlineCell) return false;
          if (!rawCellText) return false;
          const rk = resolveCtx2CellRole(rawCellText, cells.length);
          if (rk === 'SUB_LABEL' || rk === 'PARENT_LABEL') return true;
          if (rk === 'EXPLANATION' || rk === 'VALUE') return false;
          const tplSec = (session.topology?.sections || []).find((s) => Number(s.sectionNumber) === Number(secNum));
          const tplRow = (tplSec?.rows || []).find((r) => Number(r.rowIndex) === Number(rIdx) || String(r.cells?.[0]?.text || '').trim() === rawCellText);
          if (tplRow && (tplRow.cells || []).length === 1 && tplRow.cells?.[0]?.styleProto?.bold === true) {
            return true;
          }
          const l1Policy = session.userPolicy || _l1ConfigProvider?.resolveUserGovernanceContext?.()?.policy || {};
          const userPats = l1Policy?.subLabelPatterns || [];
          return Array.isArray(userPats) && userPats.some((pat) => { try { return new RegExp(pat, 'i').test(rawCellText); } catch { return false; } });
        })();

        // B. 编号标签单 <w:tab/> 间隔与模板动态 tabStop 悬挂缩进规范化（跳过通栏大纲格，保留其层级缩进与无缝边距）
        let formattedFirstP = null;
        // 统一单元格内边距引用（除通栏大纲格外，清除单元格级残留 tcMar 覆写，回归表级统一 stdCellMargins）
        if (stdCellMargins && !isOutlineCell) {
          const tcPrEl = cell.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
          const oldTcMar = tcPrEl?.getElementsByTagNameNS(W_NS, 'tcMar')?.[0];
          if (oldTcMar) tcPrEl.removeChild(oldTcMar);
        }
        if (cIdx === 0 && !isMultiColDataRow && !isMultiColHeaderRow && !isPreGridExplanationRow && !isOutlineCell) {
          const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
          const firstP = ps[0];
          const pText = (firstP?.textContent || '').replace(/\u00A0/g, ' ').trim();
          const seqMatch = pText.match(/^(\d+\.\d+)[\s\t]*(.+)$/);
          if (firstP && seqMatch) {
            const seqStr = seqMatch[1];
            const labelBody = seqMatch[2].trim();
            const rowTabDxa = isPureFullWidthUnsequenced
              ? 0
              : (isMultiColRecord
                ? targetTabDxa
                : (computeSafeSeqTabStopDxa({
                    seqText: seqStr,
                    tabStops: profile.tabStops,
                    seqFontSize: profile.seqFontSize || profile.labelFontSize
                  }) || targetTabDxa));
            let pPr = firstP.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
            if (!pPr) {
              pPr = doc.createElementNS(W_NS, 'w:pPr');
              firstP.insertBefore(pPr, firstP.firstChild);
            }
            const oldTabs = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
            oldTabs.forEach(n => pPr.removeChild(n));
            const tabsNode = doc.createElementNS(W_NS, 'w:tabs');
            const tabNode = doc.createElementNS(W_NS, 'w:tab');
            setWAttr(tabNode, 'val', 'left');
            setWAttr(tabNode, 'pos', rowTabDxa);
            tabsNode.appendChild(tabNode);
            pPr.appendChild(tabsNode);

            let indEl = pPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
            if (!indEl) {
              indEl = doc.createElementNS(W_NS, 'w:ind');
              pPr.appendChild(indEl);
            }
            setWAttr(indEl, 'left', rowTabDxa);
            setWAttr(indEl, 'hanging', rowTabDxa);
            ['firstLine', 'leftChars', 'hangingChars', 'firstLineChars'].forEach(attr => {
              if (indEl.hasAttributeNS(W_NS, attr)) indEl.removeAttributeNS(W_NS, attr);
              if (indEl.hasAttribute(`w:${attr}`)) indEl.removeAttribute(`w:${attr}`);
            });

            const seqStyle = GLOBAL_ROLE_STYLE_TOKENS.getRoleSpec('SEQ_NUM', profile);
            const lblStyle = GLOBAL_ROLE_STYLE_TOKENS.getRoleSpec('LABEL', profile);

            const oldRuns = Array.from(firstP.getElementsByTagNameNS(W_NS, 'r'));
            oldRuns.forEach(r => firstP.removeChild(r));

            const seqRun = doc.createElementNS(W_NS, 'w:r');
            const seqT = doc.createElementNS(W_NS, 'w:t');
            seqT.textContent = seqStr;
            seqRun.appendChild(seqT);
            seqRun.appendChild(doc.createElementNS(W_NS, 'w:tab'));
            setRunStyleNodes(doc, seqRun, seqStyle);

            const bodyRun = doc.createElementNS(W_NS, 'w:r');
            const bodyT = doc.createElementNS(W_NS, 'w:t');
            bodyT.setAttribute('xml:space', 'preserve');
            bodyT.textContent = labelBody;
            bodyRun.appendChild(bodyT);
            setRunStyleNodes(doc, bodyRun, lblStyle);

            firstP.appendChild(seqRun);
            firstP.appendChild(bodyRun);
            formattedFirstP = firstP;

            // @FIX_TAG(2026-11-23/template-editor/FIX-EN-MULTIP-INDENT): 模板标签格若拆成多段 <w:p> (如 EN 5.1/5.2/5.3/6.1/12.2)，续行段落强制左缩进对齐正文首字 (420/560 dxa)，绝不挂在序号下
            for (let pi = 1; pi < ps.length; pi++) {
              const contP = ps[pi];
              let cpPr = contP.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
              if (!cpPr) {
                cpPr = doc.createElementNS(W_NS, 'w:pPr');
                contP.insertBefore(cpPr, contP.firstChild);
              }
              let cInd = cpPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
              if (!cInd) {
                cInd = doc.createElementNS(W_NS, 'w:ind');
                cpPr.appendChild(cInd);
              }
              setWAttr(cInd, 'left', targetTabDxa);
              ['hanging', 'firstLine', 'leftChars', 'hangingChars', 'firstLineChars'].forEach(attr => {
                if (cInd.hasAttributeNS(W_NS, attr)) cInd.removeAttributeNS(W_NS, attr);
                if (cInd.hasAttribute(`w:${attr}`)) cInd.removeAttribute(`w:${attr}`);
              });
            }
          } else if (firstP && rowIsExplicitExplanation && cIdx === 0 && !isMultiColDataRow && !isMultiColHeaderRow) {
            let pPr = firstP.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
            if (pPr) clearParagraphIndent(pPr);
          } else if (firstP && (
            (isLabelCol && !isMultiColDataRow && !isMultiColHeaderRow)
            || (cells.length === 1 && mustBoldSingleCol && !/^\d+\.\d+/.test(rawCellText))
          )) {
            // 通用未编号标签（覆盖 S1 中文名称/化学品分类/供应商信息、S8 防护子标签/手套明细、S13 处理方法等）：
            // 统一注入同基线 w:left (420/560 dxa)，物理清除 hanging/firstLine/*Chars 锯齿，实现首字与带序号标签 100% 垂直齐平
            let pPr = firstP.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
            if (!pPr) {
              pPr = doc.createElementNS(W_NS, 'w:pPr');
              firstP.insertBefore(pPr, firstP.firstChild);
            }
            if (targetTabDxa === 0) {
              clearParagraphIndent(pPr);
            } else {
              let indEl = pPr.getElementsByTagNameNS(W_NS, 'ind')?.[0];
              if (!indEl) {
                indEl = doc.createElementNS(W_NS, 'w:ind');
                pPr.appendChild(indEl);
              }
              setWAttr(indEl, 'left', targetTabDxa);
              ['hanging', 'firstLine', 'leftChars', 'hangingChars', 'firstLineChars'].forEach(attr => {
                if (indEl.hasAttributeNS(W_NS, attr)) indEl.removeAttributeNS(W_NS, attr);
                if (indEl.hasAttribute(`w:${attr}`)) indEl.removeAttribute(`w:${attr}`);
              });
            }
          }
        }

        // C. 全局字体与字阶锁 (依据角色分类原型严格投影；跳过已重构的 formattedFirstP 的 Run)
        const psAll = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
        const isMultiColOrFullWidthBody = cells.length >= 3 || (cells.length === 1 && !mustBoldSingleCol);
        const targetSz = (cIdx === 0 && !isMultiColOrFullWidthBody) ? profile.labelFontSize : profile.valueFontSize;
        const targetLineSpacing = session.topology?.docDefaults?.lineSpacing || profile?.roles?.VALUE?.lineSpacing || null;
        const targetLineRule = session.topology?.docDefaults?.lineRule || profile?.roles?.VALUE?.lineRule || 'auto';
        for (const p of psAll) {
          let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
          if (!pPr) {
            pPr = doc.createElementNS(W_NS, 'w:pPr');
            p.insertBefore(pPr, p.firstChild);
          }
          if (targetLineSpacing && !isOutlineCell) {
            let spEl = pPr.getElementsByTagNameNS(W_NS, 'spacing')?.[0];
            if (!spEl) {
              spEl = doc.createElementNS(W_NS, 'w:spacing');
              pPr.appendChild(spEl);
            }
            setWAttr(spEl, 'line', String(targetLineSpacing));
            setWAttr(spEl, 'lineRule', String(targetLineRule));
          }
          // @FIX_TAG(2026-11-23/template-editor/FIX-NO-JUSTIFY-BOTH): 全篇表体段落禁用 both/distribute 两端对齐，未显式居中者统一注入 jc=left（保留 S3 3列成分表与 S8 OEL 表居中对齐，并清除居中格残留 w:ind）
          let jcEl = pPr.getElementsByTagNameNS(W_NS, 'jc')?.[0];
          const curJc = jcEl ? (jcEl.getAttributeNS(W_NS, 'val') || jcEl.getAttribute('w:val')) : null;
          if ((isMultiColHeaderRow || isMultiColDataRow) && !isMultiColGroupRow) {
            setCellVerticalCenter(cell.node, doc);
            if (!jcEl) {
              jcEl = doc.createElementNS(W_NS, 'w:jc');
              pPr.appendChild(jcEl);
            }
            setWAttr(jcEl, 'val', 'center');
            clearParagraphIndent(pPr);
          } else {
            if (isMultiColGroupRow || (isLabelCol && !isMultiColDataRow && !isMultiColHeaderRow) || mustBoldSingleCol || !curJc || curJc === 'both' || curJc === 'distribute') {
              if (!jcEl) {
                jcEl = doc.createElementNS(W_NS, 'w:jc');
                pPr.appendChild(jcEl);
              }
              setWAttr(jcEl, 'val', 'left');
            } else if (curJc === 'center') {
              clearParagraphIndent(pPr);
            }
          }
          const pRPr = pPr.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
          if (pRPr) {
            const pSzs = Array.from(pRPr.getElementsByTagNameNS(W_NS, 'sz'));
            for (const psNode of pSzs) psNode.setAttributeNS(W_NS, 'w:val', String(targetSz));
            const pSzCss = Array.from(pRPr.getElementsByTagNameNS(W_NS, 'szCs'));
            for (const pscNode of pSzCss) pscNode.setAttributeNS(W_NS, 'w:val', String(targetSz));
            if (profile.fontFamily || profile.asciiFontFamily) {
              const eaF = profile.fontFamily || profile.asciiFontFamily;
              const ascF = profile.asciiFontFamily || profile.fontFamily;
              let pRf = pRPr.getElementsByTagNameNS(W_NS, 'rFonts')?.[0];
              if (!pRf) {
                pRf = doc.createElementNS(W_NS, 'w:rFonts');
                pRPr.appendChild(pRf);
              }
              ['ascii', 'hAnsi', 'eastAsia', 'cs'].forEach(a => {
                if (pRf.hasAttribute(`w:${a}`)) pRf.removeAttribute(`w:${a}`);
                if (pRf.hasAttributeNS(W_NS, a)) pRf.removeAttributeNS(W_NS, a);
              });
              pRf.setAttributeNS(W_NS, 'w:ascii', ascF);
              pRf.setAttributeNS(W_NS, 'w:hAnsi', ascF);
              pRf.setAttributeNS(W_NS, 'w:eastAsia', eaF);
              pRf.setAttributeNS(W_NS, 'w:cs', ascF);
            }
          }
          if (p === formattedFirstP) continue;
          const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
          const isValueCol = (cIdx >= 1 && cells.length === 2);
          const isMultiParaOutlineCell = isOutlineCell;
          const isSingleColExplanation = (!isMultiParaOutlineCell && cells.length === 1 && !mustBoldSingleCol && !/^\d+(?:\.\d+)+/.test(rawCellText));
          if (isSingleColExplanation) {
            clearParagraphIndent(pPr);
          }
          const roleBold = isMultiParaOutlineCell
            ? undefined
            : (rowIsExplicitExplanation
              ? false
              : ((isLabelCol && !isMultiColDataRow && !isMultiColHeaderRow) || mustBoldCell || mustBoldSingleCol
                ? true
                : ((isValueCol || isSingleColExplanation) ? false : undefined)));
          for (const r of runs) {
            const rTxt = (r.textContent || '').trim();
            const isOutlineSeqRun = isMultiParaOutlineCell
              && (r.getElementsByTagNameNS(W_NS, 'tab').length > 0 || /^\d+(?:\.\d+)+$/.test(rTxt));
            if (isOutlineSeqRun) {
              const seqSpec = GLOBAL_ROLE_STYLE_TOKENS.getRoleSpec('SEQ_NUM', profile);
              setRunStyleNodes(doc, r, {
                fontFamily: seqSpec.fontFamily,
                asciiFontFamily: seqSpec.asciiFontFamily,
                fontSize: seqSpec.fontSize,
                bold: seqSpec.bold !== undefined ? seqSpec.bold : roleBold
              });
            } else {
              setRunStyleNodes(doc, r, {
                fontFamily: profile.fontFamily,
                fontSize: targetSz,
                bold: roleBold
              });
            }
          }
          // 通用化学分子式上下标富文本渲染 (CO2, H2O, NO2, SO2, cm3 等，确保中英文双语一致)
          const pRunsNow = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
          for (const rNode of pRunsNow) {
            const rPrNode = rNode.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
            if (rPrNode?.getElementsByTagNameNS(W_NS, 'vertAlign')?.[0]) continue;
            const tNodes = Array.from(rNode.getElementsByTagNameNS(W_NS, 't'));
            if (tNodes.length !== 1) continue;
            const rawT = tNodes[0].textContent || '';
            const chemRe = /\b(CO|H|NO|SO)(2)\b|\b(H)(2)(O)\b|\b(LD|LC)(50)\b|(cm|m)(³)|\b(cm|m)(3)\b/g;
            if (!chemRe.test(rawT)) continue;
            chemRe.lastIndex = 0;
            const parts = [];
            let cursor = 0;
            let m;
            while ((m = chemRe.exec(rawT)) !== null) {
              if (m.index > cursor) parts.push({ txt: rawT.slice(cursor, m.index), va: null });
              if (m[1]) {
                parts.push({ txt: m[1], va: null }, { txt: m[2], va: 'subscript' });
              } else if (m[3]) {
                parts.push({ txt: m[3], va: null }, { txt: m[4], va: 'subscript' }, { txt: m[5], va: null });
              } else if (m[6]) {
                parts.push({ txt: m[6], va: null }, { txt: m[7], va: 'subscript' });
              } else if (m[8]) {
                parts.push({ txt: m[8], va: null }, { txt: '3', va: 'superscript' });
              } else if (m[10]) {
                parts.push({ txt: m[10], va: null }, { txt: m[11], va: 'superscript' });
              }
              cursor = m.index + m[0].length;
            }
            if (cursor < rawT.length) parts.push({ txt: rawT.slice(cursor), va: null });
            if (parts.length > 1) {
              const bEl = rPrNode?.getElementsByTagNameNS(W_NS, 'b')?.[0];
              const bVal = bEl ? (bEl.getAttributeNS(W_NS, 'val') || bEl.getAttribute('w:val')) : null;
              const originalBold = bEl ? (bVal !== '0' && bVal !== 'false') : false;
              const effectiveSubBold = roleBold !== undefined ? roleBold : originalBold;
              for (const part of parts) {
                const cloneR = doc.createElementNS(W_NS, 'w:r');
                const cloneT = doc.createElementNS(W_NS, 'w:t');
                cloneT.setAttribute('xml:space', 'preserve');
                cloneT.textContent = part.txt;
                cloneR.appendChild(cloneT);
                setRunStyleNodes(doc, cloneR, {
                  fontFamily: profile.fontFamily,
                  fontSize: targetSz,
                  bold: effectiveSubBold
                });
                if (part.va) {
                  let crPr = cloneR.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
                  if (!crPr) {
                    crPr = doc.createElementNS(W_NS, 'w:rPr');
                    cloneR.insertBefore(crPr, cloneR.firstChild);
                  }
                  const vaEl = doc.createElementNS(W_NS, 'w:vertAlign');
                  vaEl.setAttributeNS(W_NS, 'w:val', part.va);
                  crPr.appendChild(vaEl);
                }
                p.insertBefore(cloneR, rNode);
              }
              p.removeChild(rNode);
            }
          }
        }
      }
    }
    if (!isFullWidthOutlineRecord) {
      const secTpl = (session.topology?.sections || []).find((s) => Number(s.sectionNumber) === Number(secNum));
      const firstColWidthDxa = Number(
        stdWidthDxa
        || secTpl?.columnWidths?.[0]
        || secTpl?.geometry?.columnWidths?.[0]
        || profile?.colWidthDxa
        || 0
      );
      bindLeadingIntroKeepNext(record, session.engine.documentXml, {
        isFullWidthOutline: false,
        paginationPolicy: session.activePaginationPolicy || session?.userPolicy?.paginationPolicy || null,
        defaultColWidthDxa: firstColWidthDxa > 0 ? firstColWidthDxa : undefined,
        defaultFontSizeHalfPt: Number(profile?.valueFontSize || (isEn ? 19 : 24)),
        rowRolesByIndex: Object.fromEntries(
          (record.rows || []).map((r, idx) => [
            idx,
            idx === 0 ? 'SECTION_HEADER' : (resolveCtx2CellRole((r.cells?.[0]?.text || '').trim(), (r.cells || []).length) || null)
          ])
        )
      });
    }
    session.modifiedSections.add(secNum);
  }

  // 同步更新 word/styles.xml 与页眉部件默认字体，防止模板历史 docDefaults 字体或缺失 ascii 属性泄漏
  if ((activeTypo?.fontFamily || profile?.fontFamily) && session.engine?.supportingXml) {
    const targetEa = profile.fontFamily || activeTypo?.fontFamily;
    const targetAsc = profile.asciiFontFamily || activeTypo?.asciiFontFamily || targetEa;
    for (const partName of Object.keys(session.engine.supportingXml)) {
      if (partName !== 'word/styles.xml' && !/^word\/header\d*\.xml$/i.test(partName)) continue;
      const xmlStr = session.engine.supportingXml[partName];
      if (!xmlStr) continue;
      session.engine.supportingXml[partName] = xmlStr.replace(
        /<w:rFonts\b([^>]*?)\/>/g,
        (full, attrs) => {
          if (!/ascii|hAnsi|eastAsia|cs/.test(attrs)) return full;
          return `<w:rFonts w:ascii="${targetAsc}" w:hAnsi="${targetAsc}" w:eastAsia="${targetEa}" w:cs="${targetAsc}"/>`;
        }
      );
    }
  }

  // 英文版页脚防超宽折行：将 4984/4984 均分网格调整为 7100/2868 dxa，左格字号统一为 sz=18 (9pt)，确保公司全称+型号单行不折行
  if (isEn && session.engine?.supportingXml) {
    for (const [partName, xmlText] of Object.entries(session.engine.supportingXml)) {
      if (!/^word\/footer\d+\.xml$/.test(partName) || !xmlText || !xmlText.includes('4984')) continue;
      let ftrXml = xmlText
        .replace(/<w:gridCol\s+w:w="4984"\s*\/>\s*<w:gridCol\s+w:w="4984"\s*\/>/g, '<w:gridCol w:w="7100"/><w:gridCol w:w="2868"/>')
        .replace(/(<w:tr\b[\s\S]*?<w:tc\b[\s\S]*?<w:tcW\s+w:w=")4984("[\s\S]*?<\/w:tc>\s*<w:tc\b[\s\S]*?<w:tcW\s+w:w=")4984(")/g, '$17100$22868$3')
        .replace(/(<w:sz(?:Cs)?\s+w:val=")21(")/g, '$118$2');
      session.engine.supportingXml[partName] = ftrXml;
    }
  }

  return { success: true, profile };
}

/**
 * 编辑器五步标准执行流水线 (Standard Five-Step Editor Pipeline):
 *   1. 清零示范值 (clearTemplateValues)
 *   2. 注入事实与预设 (write / applyPreset)
 *   3. 行列重塑 (insertRow / deleteRow / reshape / merge / prune)
 *   4. 排版投影 (applyTopologyTypographyLock)
 *   5. 保存与数字/CAS指纹回读核销 (verifyFactFingerprints + saveSession)
 */
export async function executeFiveStepEditorPipeline(session, {
  operations = [],
  context2 = null,
  outputPath = null,
  typographyProfile = null,
  sourceDocxPath = null,
  autoClear = true,
  autoProject = true
} = {}) {
  if (context2) session.context2 = context2;
  if (typographyProfile) {
    session.topology = {
      ...(session.topology || {}),
      typographyProfile: {
        ...(session.topology?.typographyProfile || {}),
        ...typographyProfile
      }
    };
  }
  const ops = Array.isArray(operations) ? operations : [];
  const effectiveSourcePath = sourceDocxPath
    || context2?.sourceFile
    || ops.find((o) => o?.options?.sourceDocxPath)?.options?.sourceDocxPath
    || null;
  if (!session.sourceEngine && effectiveSourcePath && /\.docx$/i.test(effectiveSourcePath) && fs.existsSync(effectiveSourcePath)) {
    try {
      session.sourceEngine = await loadDocx(fs.readFileSync(effectiveSourcePath));
    } catch (srcErr) {
      console.warn(`[EXECUTE_EDITOR_OPS WARN] 源文档预加载失败 (${effectiveSourcePath}): ${srcErr.message}`);
    }
  }
  const hasExplicitClear = ops.some((o) => o?.op === 'clearTemplate' || o?.op === 'clearSectionValues');
  if (autoClear && !hasExplicitClear) {
    clearTemplateValues(session);
  }

  let hasExplicitProject = false;
  for (const op of ops) {
    if (op.op === 'clearTemplate') {
      clearTemplateValues(session);
    } else if (op.op === 'clearSectionValues') {
      clearSectionValuesInSession(session, { sectionNumber: op.sectionNumber });
    } else if (op.op === 'restoreSection') {
      await restoreSectionInSession(session, { sectionNumber: op.sectionNumber });
    } else if (op.op === 'applyPreset') {
      applyCompanyPreset(session, op.presetKey, { modelCode: op.modelCode });
    } else if (op.op === 'writeCell') {
      writeCellValueToSession(session, {
        sectionNumber: op.sectionNumber,
        rowIndex: op.rowIndex,
        cellIndex: op.cellIndex,
        text: op.text || '',
        bold: op.bold,
        roleParamsKey: op.roleParamsKey || null,
        gridType: op.gridType || '2_col_kv',
        isOutline: Boolean(op.isOutline)
      });
    } else if (op.op === 'writeRichText') {
      writeRichTextToSession(session, {
        sectionNumber: op.sectionNumber,
        rowIndex: op.rowIndex,
        cellIndex: op.cellIndex,
        runs: op.runs,
        chemicalFormula: op.chemicalFormula
      });
    } else if (op.op === 'writeFullWidth') {
      writeFullWidthSection(session, {
        sectionNumber: op.sectionNumber,
        content: op.content || op.text || '',
        options: op.options || {}
      });
    } else if (op.op === 'formatLaserTabs') {
      formatSection9LaserTabs(session);
    } else if (op.op === 'deleteRow') {
      deleteRowFromSession(session, { sectionNumber: op.sectionNumber, rowIndex: op.rowIndex });
    } else if (op.op === 'deleteColumn') {
      deleteColumnFromSession(session, { sectionNumber: op.sectionNumber, colIndex: op.colIndex });
    } else if (op.op === 'mergeCells') {
      mergeCellsInSession(session, {
        sectionNumber: op.sectionNumber,
        rowIndex: op.rowIndex,
        colStart: op.colStart,
        colSpan: op.colSpan
      });
    } else if (op.op === 'insertRow') {
      insertRowIntoSession(session, {
        sectionNumber: op.sectionNumber,
        targetRowIndex: op.targetRowIndex || op.rowIndex,
        cloneFromRowIndex: op.cloneFromRowIndex
      });
    } else if (op.op === 'checkpoint') {
      await createCheckpoint(session, op.checkpointId || 'default');
    } else if (op.op === 'rollback') {
      await rollbackSession(session, op.checkpointId || 'default');
    } else if (op.op === 'insertRowAfter') {
      insertRowAfter(session, op.sectionNumber, op.rowIndex !== undefined ? op.rowIndex : (op.rowIdx || 0), op.cloneFromRowIndex);
    } else if (op.op === 'reshapeRows') {
      reshapeTableRows(session, op.sectionNumber, op.targetRowCount || op.rowCount || 2);
    } else if (op.op === 'morphToFullWidth') {
      morphToFullWidth(session, op.sectionNumber, op.rowIndex !== undefined ? op.rowIndex : (op.rowIdx || 0), op.content || op.text || '', op.options || {});
    } else if (op.op === 'morphToMultiColumn') {
      morphToMultiColumn(session, op.sectionNumber, op.rowIndex !== undefined ? op.rowIndex : (op.rowIdx || 0), op.colWidths || null, op.options || {});
    } else if (op.op === 'applyAdaptiveRuler') {
      applyAdaptiveRuler(session, op.sectionNumber);
    } else if (op.op === 'enforceFlushLeftValues') {
      enforceFlushLeftValues(session, op.sectionNumber);
    } else if (op.op === 'formatMultiColGrid' || op.op === 'formatSection3Grid') {
      formatSection3GridCenter(session);
    } else if (op.op === 'pruneSafely') {
      pruneRowsSafely(session, op.sectionNumber, op.rowIndices || []);
    } else if (op.op === 'applyTopologyLock') {
      hasExplicitProject = true;
      applyTopologyTypographyLock(session, op.typographyProfile || typographyProfile || null, op.paginationPolicy || null);
    } else if (op.op === 'validateInvariants') {
      const invRes = validateTopologicalInvariants(session, op.sectionNumber);
      if (!invRes.valid) {
        const errs = (invRes.violations || []).map((v) => v.message).join('; ');
        throw new Error(`拓扑不变量校验失败: ${errs}`);
      }
    }
  }

  if (autoProject && !hasExplicitProject) {
    applyTopologyTypographyLock(session, typographyProfile || session.topology?.typographyProfile || null);
  }

  let fingerprintCheck = null;
  if (context2) {
    const sessionText = (session.engine?.records || [])
      .flatMap((r) => (r.rows || []).flatMap((row) => (row.cells || []).map((c) => c.text || '')))
      .join('\n');
    fingerprintCheck = verifyFactFingerprints(context2, sessionText);
  }

  let saveRes = { outputPath: null, sizeBytes: 0 };
  if (outputPath) {
    saveRes = await saveSession(session, outputPath);
  }

  return {
    success: true,
    stepsCompleted: 5,
    outputPath: saveRes.outputPath,
    sizeBytes: saveRes.sizeBytes,
    operationsApplied: ops.length,
    fingerprintCheck
  };
}
