import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { sanitizeDegreeAndPunctuation } from './unit-rule-ops.js';

const __cgFilename = fileURLToPath(import.meta.url);
const __cgDirname = path.dirname(__cgFilename);
export const TRANSLATION_MEMORY_PATH = path.resolve(__cgDirname, '../translation-memory.json');

export function loadTranslationMemory() {
  try {
    if (fs.existsSync(TRANSLATION_MEMORY_PATH)) {
      const raw = JSON.parse(fs.readFileSync(TRANSLATION_MEMORY_PATH, 'utf8'));
      return raw && typeof raw === 'object' ? raw : {};
    }
  } catch (tmErr) {
    throw new Error(`[CORRUPT_TRANSLATION_MEMORY] 无法解析 ${TRANSLATION_MEMORY_PATH}: ${tmErr?.message || tmErr}`);
  }
  return {};
}

/**
 * 将经过校验的 Agent 逐句英译沉淀至持久化映射数据库 (translation-memory.json)
 */
export function saveTranslationsToMemory(entries) {
  if (!entries || typeof entries !== 'object') return { added: 0, total: 0 };
  const current = loadTranslationMemory();
  let added = 0;
  for (const [k, v] of Object.entries(entries)) {
    if (k === 'byKey' || !v || typeof v !== 'string') continue;
    const normK = String(k).replace(/\r\n/g, '\n').trim();
    const normV = v.replace(/\r\n/g, '\n').trim();
    if (!normK || !normV || /[\u4e00-\u9fff]/.test(normV)) continue;
    if (current[normK] !== normV) {
      current[normK] = normV;
      added++;
    }
  }
  if (added > 0) {
    const sorted = Object.fromEntries(Object.keys(current).sort().map(key => [key, current[key]]));
    fs.writeFileSync(TRANSLATION_MEMORY_PATH, JSON.stringify(sorted, null, 2) + '\n', 'utf8');
  }
  return { added, total: Object.keys(current).length, path: TRANSLATION_MEMORY_PATH };
}

export const DEFAULT_DOMAIN_PACK_PATH = path.resolve(__cgDirname, '../packs/msds-chemical-domain-pack.json');

export function loadDomainPack(customPack = null) {
  if (customPack && typeof customPack === 'object') return customPack;
  const targetPath = typeof customPack === 'string' && customPack.trim()
    ? path.resolve(customPack)
    : DEFAULT_DOMAIN_PACK_PATH;
  try {
    if (fs.existsSync(targetPath)) {
      const raw = JSON.parse(fs.readFileSync(targetPath, 'utf8'));
      if (raw && typeof raw === 'object') return raw;
    }
  } catch (packErr) {
    throw new Error(`[CORRUPT_DOMAIN_PACK] 无法解析领域策略包 ${targetPath}: ${packErr?.message || packErr}`);
  }
  return {
    chemicalDict: {},
    unProperShippingNames: {},
    transportMap: {},
    standardSectionTitlesEn: {},
    defaultFallbacks: {},
    regexTermRules: [],
    phraseReplaceRules: [],
    scenarioPostRules: []
  };
}

const DEFAULT_DOMAIN_PACK = loadDomainPack();

// 兼容导出：由外部领域数据包驱动，不再内联硬编码
export const CHEMICAL_TRANSLATION_DICT = Object.freeze(DEFAULT_DOMAIN_PACK.chemicalDict || {});
export const UN_PROPER_SHIPPING_NAMES = Object.freeze(DEFAULT_DOMAIN_PACK.unProperShippingNames || {});
export const TRANSPORT_TRANSLATION_MAP = Object.freeze(DEFAULT_DOMAIN_PACK.transportMap || {});

/**
 * 翻译化学名称或短语至标准西文（纯数据驱动：字典 + 外部领域包声明式规则）
 */
export function translateChemicalTerm(term, customPack = null) {
  if (!term || typeof term !== 'string') return '';
  const trimmed = term.trim();
  const pack = customPack && typeof customPack === 'object' ? customPack : DEFAULT_DOMAIN_PACK;
  const chemDict = pack.chemicalDict || CHEMICAL_TRANSLATION_DICT;
  const transMap = pack.transportMap || TRANSPORT_TRANSLATION_MAP;

  if (chemDict[trimmed]) return chemDict[trimmed];
  if (transMap[trimmed]) return transMap[trimmed];

  // 消费 L1 termPatternRules（零硬编码具体化学短语格式化）
  for (const rule of (pack.termPatternRules || [])) {
    if (!rule?.matchPattern || !rule?.template) continue;
    const m = trimmed.match(new RegExp(rule.matchPattern, rule.flags || 'i'));
    if (m) {
      const numMatch = rule.numPattern ? trimmed.match(new RegExp(rule.numPattern)) : null;
      return rule.template
        .replace(/\{num\}/g, numMatch ? numMatch[0] : '')
        .replace(/\{g1\}/g, m[1] || '')
        .replace(/\{g2\}/g, m[2] || '')
        .trim();
    }
  }

  for (const rule of (pack.regexTermRules || [])) {
    if (!rule?.pattern || rule.replacement === undefined) continue;
    try {
      const re = new RegExp(rule.pattern, rule.flags || 'i');
      if (re.test(trimmed)) return rule.replacement;
    } catch (reErr) {
      console.warn('[context-governor] invalid L1 regexTermRules pattern:', rule.pattern, reErr?.message || reErr);
    }
  }

  return trimmed;
}

/**
 * 翻译 Section 3 组分附注（如中和剂成盐说明、特定浓度限值等）至标准西文
 */
export function translateSection3Notes(notesText, customPack = null) {
  if (!notesText || typeof notesText !== 'string') return '';
  const pack = loadDomainPack(customPack);
  const chemDict = pack.chemicalDict || CHEMICAL_TRANSLATION_DICT;
  const notesRules = pack.section3NotesRules || [];
  const lines = notesText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  const enLines = lines.map(line => {
    if (chemDict[line]) return chemDict[line];
    let res = line;
    for (const rule of notesRules) {
      if (!rule?.pattern || rule.replacement === undefined) continue;
      try {
        const re = new RegExp(rule.pattern, rule.flags || 'g');
        if (rule.exact) {
          if (re.test(res)) return rule.replacement;
        } else {
          res = res.replace(re, rule.replacement);
        }
      } catch (reErr) {
        console.warn('[context-governor] invalid L1 section3NotesRules pattern:', rule.pattern, reErr?.message || reErr);
      }
    }
    res = res
      .replace(/，/g, ', ')
      .replace(/；/g, '; ')
      .replace(/：/g, ': ')
      .replace(/。/g, '. ')
      .replace(/\s+/g, ' ')
      .trim();
    return translateChemicalTerm(res, pack) || res;
  });
  return enLines.join('\n');
}

/**
 * 规范化摄氏度符号与标点（复用 unit-rule-ops SSOT）
 */
export { sanitizeDegreeAndPunctuation };

export function normalizeParentChildLabel(rawEndpoint, semanticOverride = null, customPack = null) {
  if (semanticOverride?.parentConcept && semanticOverride?.childConcept) {
    return `${String(semanticOverride.parentConcept).trim()}（${String(semanticOverride.childConcept).trim()}）：`;
  }
  const stripped = String(rawEndpoint || '').replace(/^\d+\.\d+[\s\t]*/, '').replace(/[：:]+$/, '').trim();
  const pcRules = (customPack && typeof customPack === 'object' ? customPack : DEFAULT_DOMAIN_PACK)?.parentChildConceptRules || {};
  const noColonExact = Array.isArray(pcRules.noColonExactLabels) ? pcRules.noColonExactLabels : [];
  const normStripped = stripped.replace(/[，,\s]+/g, '，');
  const exactHit = noColonExact.find((lbl) => String(lbl).replace(/[，,\s]+/g, '，') === normStripped);
  if (exactHit) return exactHit;
  if (pcRules.parentPrefixesPattern) {
    const pRe = new RegExp(`${pcRules.parentPrefixesPattern}[，,\\s\\/\\-–—]+(.+)$`, 'i');
    const parentChildMatch = stripped.match(pRe);
    if (parentChildMatch) {
      const parent = parentChildMatch[1].replace(/\s+/g, '');
      const child = parentChildMatch[2].replace(/^[（(]|[)）]$/g, '').trim();
      return `${parent}（${child}）：`;
    }
    const existRe = new RegExp(`${pcRules.parentPrefixesPattern}\\s*[（(]([^)）]+)[)）]$`, 'i');
    const existingParenMatch = stripped.match(existRe);
    if (existingParenMatch) {
      const parent = existingParenMatch[1].replace(/\s+/g, '');
      const child = existingParenMatch[2].trim();
      return `${parent}（${child}）：`;
    }
  }
  return stripped ? `${stripped}：` : '';
}

