/**
 * MSDS-Studio 阶段 3: 独立事实标准化治理与双语翻译引擎 (context-governor.js)
 * 
 * 核心使命:
 * 1. 承接阶段 2 输出的原始化学事实 Context1，输出法定唯一生产数据源 Context2；
 * 2. 纯数据流治理，完全解耦 Word DOM、文件 IO 与黑盒正则；
 * 3. 严格落实 GHS 非危品防外生虚增契约 (INV-ZERO-EXOGENOUS):
 *    非危险品绝对严禁生成“象形图: 无”或“信号词: 无”；
 * 4. 严格落实内容 100% 来源于源文件事实公理，零外生捏造；
 * 5. 健全 OECD/GHS 化学与毒理学专业语义英译字典与独立组分拆解 (杜绝组分名粘连)；
 * 6. 统一治理度数符号 (°C) 与西文标点，为阶段 4 编辑器装配提供纯净完备的双语数据模型。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  cloneFactImmutable,
  healTargetSpacing,
  resolveTranslationWithPriority,
  applyUserFieldMappings,
  createPendingGapCollector,
  auditExogenousInjection,
  auditBilingualSegmentFidelity,
  applyContentReclassificationStrategy,
  normalizeOutlineLines,
  classifyOutlineHierarchy,
  detectUniversalSectionAnomalies,
  UNIVERSAL_CONTENT_ROLES,
  getRoleDisplayZh,
  governByContentRole,
  verifyFactFingerprints,
  buildGovernanceActionLedger,
  applyGovernancePolicyToText,
  detectPunctuationMixedIssues,
  discoverMatchingPolicies,
  UNIVERSAL_OPERATORS,
  applyLabelMappingsAndParentRestore,
  normalizeHeadingStem,
  consolidateOutlineNoteBlocks,
  buildOutlineGroupHierarchyHints,
  sanitizeDegreeAndPunctuation as sanitizeUniversalDegreeAndPunctuation
} from './context-universal-governor.js';
import { resolveChannelUnitPolicy } from './channel-symbol-primitives.js';
import { normalizeRoleKey, computeSafeSeqTabStopDxa } from './topology-classification-schema.js';
import {
  detectDocumentSourceLanguage,
  buildReverseTranslationMap,
  resolveReverseChineseTranslation,
  isTranslatableProseForReverseZh,
  splitParallelMultilineCells
} from './source-language-primitives.js';

const __cgFilename = fileURLToPath(import.meta.url);
const __cgDirname = path.dirname(__cgFilename);
export const TRANSLATION_MEMORY_PATH = path.resolve(__cgDirname, 'translation-memory.json');

export function loadTranslationMemory() {
  try {
    if (fs.existsSync(TRANSLATION_MEMORY_PATH)) {
      const raw = JSON.parse(fs.readFileSync(TRANSLATION_MEMORY_PATH, 'utf8'));
      return raw && typeof raw === 'object' ? raw : {};
    }
  } catch {
    // 忽略损坏的记忆库，回退为空字典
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

export const DEFAULT_DOMAIN_PACK_PATH = path.resolve(__cgDirname, 'packs/msds-chemical-domain-pack.json');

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
  } catch {
    // fallback to empty pack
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
    } catch {
      // ignore invalid user regex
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
      } catch {
        // ignore invalid user regex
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
 * 规范化摄氏度符号与标点
 */
export function sanitizeDegreeAndPunctuation(text, opts = null) {
  if (!text || typeof text !== 'string') return text;
  const resolvedPolicy = resolveChannelUnitPolicy(opts || {});
  let cleaned = sanitizeUniversalDegreeAndPunctuation(text, opts || {});
  // Preserve CJK fullwidth colons in Chinese prose while normalizing ASCII spacing/punctuation
  if (!resolvedPolicy.preserveFullwidthPunctuation && !/[\u4e00-\u9fff]/.test(cleaned)) {
    cleaned = cleaned.replace(/：+/g, ': ');
  }
  return cleaned.replace(/[ \t]{2,}/g, ' ').trim();
}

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

/**
 * 阶段 3 核心治理函数: 将 Context1 转换为高质量 Context2
 * 
 * @param {Object} context1 - 由 recognizeSourceDocx 输出的原始事实对象
 * @param {Object} [overrides={}] - 用户或调用端传入的显式覆盖项
 * @returns {Object} context2 - 包含 cn 与 en 双语独立完备、严格治理后的数据资产
 */
export function governContext(context1, overrides = {}) {
  if (!context1 || typeof context1 !== 'object') {
    throw new Error('[GOVERNOR FATAL] 输入的 Context1 为空或非法！')
  }

  // 1. 深度克隆原始事实，保障不可变性 (L2 通用内核)
  const raw = cloneFactImmutable(context1)
  const modelCode = (overrides.modelCode || raw.modelCode || 'UNKNOWN').toUpperCase()
  const userGov = overrides.userGovernance || { tmMap: {}, fieldMappings: [], policy: overrides.userPolicy || {} };
  const resolveWithUserTm = (text) => {
    const clean = String(text ?? '').trim()
    if (!clean) return ''
    if (userGov.tmMap && userGov.tmMap[clean]) return userGov.tmMap[clean]
    return translateChemicalTerm(clean)
  }

  const activePack = loadDomainPack(overrides.domainPack)
  const hazRules = activePack.hazardClassificationRules || {}
  const nonHazRe = hazRules.nonHazardousPattern ? new RegExp(hazRules.nonHazardousPattern, 'i') : null
  const nonDangTrRe = hazRules.nonDangerousTransportPattern ? new RegExp(hazRules.nonDangerousTransportPattern, 'i') : null

  // 2. 非危品判定与防外生虚增契约 (消费 L1 hazardClassificationRules，零硬编码业务词)
  const sec2Raw = raw.sections?.['2'] || raw.sections?.[2] || ''
  const sec2Text = typeof sec2Raw === 'string' ? sec2Raw : JSON.stringify(sec2Raw)
  const isNonHazardous = !raw.ghs?.isHazardous ||
    Boolean(nonHazRe && nonHazRe.test(sec2Text)) ||
    Boolean(raw.isNonHazardousComposite)

  // 运输分类独立判定
  const isTransportNonDangerous = Boolean(raw.transport?.isNonDangerousGoods) ||
    !raw.transport?.unNumber ||
    raw.transport?.unNumber === '无' ||
    Boolean(nonDangTrRe && nonDangTrRe.test(raw.transport?.shippingNameCn || '')) ||
    Boolean(nonDangTrRe && nonDangTrRe.test(raw.transport?.generalStatement || ''))

  const fallbacks = {
    ...(activePack.defaultFallbacks || {}),
    ...(userGov.policy?.fallbacks || {})
  }

  let rawRoad = raw.transport?.roadStatement || raw.transport?.road || fallbacks.road || ''
  let rawSea = raw.transport?.seaStatement || raw.transport?.sea || fallbacks.sea || ''
  let rawAir = raw.transport?.airStatement || raw.transport?.air || fallbacks.air || ''

  if (Array.isArray(raw.transport?.transportModes)) {
    for (const tm of raw.transport.transportModes) {
      if (/公路|陆运|铁路|road|rail/i.test(tm.mode || '')) {
        rawRoad = tm.description || rawRoad
      } else if (/海/i.test(tm.mode || '')) {
        rawSea = tm.description || rawSea
      } else if (/空/i.test(tm.mode || '')) {
        rawAir = tm.description || rawAir
      }
    }
  } else if (raw.transport?.transportModes && typeof raw.transport.transportModes === 'object') {
    rawRoad = raw.transport.transportModes.road || rawRoad
    rawSea = raw.transport.transportModes.sea || rawSea
    rawAir = raw.transport.transportModes.air || rawAir
  }

  const cleanUn = String(raw.transport?.unNumber || '').replace(/\D/g, '')
  const unProper = UN_PROPER_SHIPPING_NAMES[cleanUn]

  const unitFmtOpts = {
    channel: 'zh',
    unitTokens: activePack.unitFormattingRules?.unitTokens || null,
    unitNormalizations: activePack.unitFormattingRules?.unitNormalizations || null,
    unitFormattingRules: activePack.unitFormattingRules || null,
    userUnitFormattingRules: userGov?.policy?.unitFormattingRules || null
  }
  // 3. 构建中文分支 (context2.cn)
  const cn = {
    modelCode,
    productName: raw.productName || modelCode,
    chemicalClassification: raw.chemicalClassification || null,
    contactPhone: raw.contactPhone || null,
    emergencyPhone: raw.emergencyPhone || null,
    revisionDate: raw.revisionDate || new Date().toISOString().slice(0, 10).replace(/-/g, '/'),
    isHazardous: !isNonHazardous,
    ghs: {
      isHazardous: !isNonHazardous,
      // 非危险品绝对严禁生成象形图
      hasPictograms: isNonHazardous ? false : Boolean(raw.ghs?.hasPictograms),
      pictogramCount: isNonHazardous ? 0 : (raw.ghs?.pictogramCount || 0),
      signalWord: raw.ghs?.signalWord || null,
      categories: isNonHazardous ? [] : (raw.ghs?.categories || []),
      hazardStatements: (raw.ghs?.hazardStatements && raw.ghs.hazardStatements.length > 0)
        ? raw.ghs.hazardStatements
        : [],
      precautionaryStatements: raw.ghs?.precautionaryStatements || {
        prevention: [],
        response: [],
        storage: [],
        disposal: []
      },
      otherHazards: raw.ghs?.otherHazards || null,
      hazardousComponentsOnLabel: raw.ghs?.hazardousComponentsOnLabel || null
    },
    // 组分列表: 严格拆解为独立组分对象数组，杜绝字符串拼贴
    components: (raw.components || []).map(comp => ({
      name: (comp.name || '').trim(),
      cas: (comp.cas || '').trim(),
      conc: (comp.conc || '').trim()
    })),
    componentsNotes: Array.isArray(raw.componentsNotes) ? [...raw.componentsNotes] : [],
    otherHazards: raw.ghs?.otherHazards || null,
    hazardousComponentsOnLabel: raw.ghs?.hazardousComponentsOnLabel || null,
    // 理化指标治理
    physicalProperties: (raw.physicalProperties || []).map(prop => ({
      label: sanitizeDegreeAndPunctuation(prop.label || '', unitFmtOpts),
      value: sanitizeDegreeAndPunctuation(prop.value || '', unitFmtOpts),
      sectionNumber: prop.sectionNumber || 9,
      rowIndex: prop.rowIndex
    })),
    // 毒理学测试端点
    toxicology: JSON.parse(JSON.stringify(raw.toxicology || {})),
    // 生态学
    ecology: JSON.parse(JSON.stringify(raw.ecology || {})),
    // 废弃处置 (优先源事实 -> 用户策略/数据包兜底，不写死业务长句)
    disposal: {
      wasteMethod: raw.disposal?.wasteMethod || fallbacks.wasteMethod || '',
      containerMethod: raw.disposal?.containerMethod || fallbacks.containerMethod || '',
      rawText: raw.disposal?.rawText || null
    },
    // 运输信息
    transport: {
      unNumber: isTransportNonDangerous ? '无' : (raw.transport?.unNumber || '无'),
      shippingName: isTransportNonDangerous ? (fallbacks.generalStatementCnNonDangerous || '非危险货物') : (raw.transport?.shippingNameCn || unProper?.cn || ''),
      hazardClass: isTransportNonDangerous ? '无' : (raw.transport?.hazardClass || '无'),
      packingGroup: isTransportNonDangerous ? '无' : (raw.transport?.packingGroup || '无'),
      road: rawRoad,
      sea: rawSea,
      air: rawAir,
      precautions: raw.transport?.precautions || raw.transport?.specialPrecautions?.primaryCn || (isTransportNonDangerous ? (fallbacks.precautionsCnNonDangerous || '') : (fallbacks.precautionsCnDangerous || '')),
      roadStatement: rawRoad,
      seaStatement: rawSea,
      airStatement: rawAir,
      generalStatement: raw.transport?.generalStatement || (isTransportNonDangerous ? (fallbacks.generalStatementCnNonDangerous || '') : (fallbacks.generalStatementCnDangerous || ''))
    },
    sections: raw.sections || {}
  }

  // 4. 构建英文分支 (context2.en) - 优先应用 L1 用户数据层映射，再回退通用词库
  const enComponents = cn.components.map(comp => {
    let enName = resolveWithUserTm(comp.name)
    let enCas = comp.cas
    if (/商业机密|商业秘密|保密/i.test(comp.cas)) {
      enCas = 'Trade secret'
    }
    return {
      name: enName,
      cas: enCas,
      conc: comp.conc
    }
  })

  const unitFmtOptsEnCtx = { ...unitFmtOpts, channel: 'en' };
  const enPhysicalProperties = (raw.physicalProperties || []).map(prop => {
    const rawLbl = sanitizeDegreeAndPunctuation(prop.label || '', unitFmtOpts);
    const rawVal = sanitizeDegreeAndPunctuation(prop.value || '', unitFmtOpts);
    const mapped = applyUserFieldMappings({
      slotKey: rawLbl,
      sectionHint: '9',
      value: rawVal,
      userFieldMappings: userGov.fieldMappings
    })
    const trVal = resolveWithUserTm(mapped.value);
    return {
      label: sanitizeDegreeAndPunctuation(rawLbl, unitFmtOptsEnCtx),
      value: sanitizeDegreeAndPunctuation(trVal, unitFmtOptsEnCtx)
    }
  })

  let enProductName = raw.productNameEn || (raw.productName ? translateChemicalTerm(raw.productName) : null) || modelCode;
  if (!enProductName || /[\u4e00-\u9fa5]/.test(enProductName)) {
    enProductName = modelCode;
  }
  if (enProductName && modelCode && !new RegExp(`\\b${modelCode.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i').test(enProductName)) {
    enProductName = `${enProductName} ${modelCode}`;
  }

  const enShippingName = isTransportNonDangerous
    ? (hazRules.shippingFallbackNonDangerousEn || fallbacks.shippingFallbackNonDangerousEn || '')
    : (raw.transport?.shippingNameEn && raw.transport.shippingNameEn !== 'CHEMICALS'
        ? raw.transport.shippingNameEn
        : (unProper?.en || (raw.transport?.shippingNameCn ? translateChemicalTerm(raw.transport.shippingNameCn) : (hazRules.shippingFallbackDangerousEn || ''))));
  const signalWordMap = hazRules.signalWordMap || {};

  const en = {
    modelCode,
    productName: enProductName,
    productNameEn: enProductName,
    chemicalClassification: raw.chemicalClassification ? translateChemicalTerm(raw.chemicalClassification) : null,
    contactPhone: raw.contactPhone || null,
    emergencyPhone: raw.emergencyPhone || null,
    revisionDate: cn.revisionDate,
    isHazardous: !isNonHazardous,
    ghs: {
      isHazardous: !isNonHazardous,
      hasPictograms: isNonHazardous ? false : Boolean(raw.ghs?.hasPictograms),
      pictogramCount: isNonHazardous ? 0 : (raw.ghs?.pictogramCount || 0),
      signalWord: raw.ghs?.signalWord ? (signalWordMap[raw.ghs.signalWord] || translateChemicalTerm(raw.ghs.signalWord)) : null,
      categories: isNonHazardous ? [] : (raw.ghs?.categories || []).map(c => translateChemicalTerm(c)),
      hazardStatements: (raw.ghs?.hazardStatements || []).map(h => ({
        code: h.code,
        text: translateChemicalTerm(h.text || '')
      })),
      precautionaryStatements: {
        prevention: (raw.ghs?.precautionaryStatements?.prevention || []).map(p => ({
          code: p.code,
          text: translateChemicalTerm(p.text || '')
        })),
        response: (raw.ghs?.precautionaryStatements?.response || []).map(p => ({
          code: p.code,
          text: translateChemicalTerm(p.text || '')
        })),
        storage: (raw.ghs?.precautionaryStatements?.storage || []).map(p => ({
          code: p.code,
          text: translateChemicalTerm(p.text || '')
        })),
        disposal: (raw.ghs?.precautionaryStatements?.disposal || []).map(p => ({
          code: p.code,
          text: translateChemicalTerm(p.text || '')
        }))
      },
      otherHazards: Array.isArray(raw.ghs?.otherHazards) ? raw.ghs.otherHazards.map(oh => translateChemicalTerm(oh)) : null,
      hazardousComponentsOnLabel: raw.ghs?.hazardousComponentsOnLabel ? translateChemicalTerm(raw.ghs.hazardousComponentsOnLabel) : null
    },
    components: enComponents,
    componentsNotes: Array.isArray(raw.componentsNotes) ? raw.componentsNotes.map(n => translateSection3Notes(n)) : [],
    otherHazards: Array.isArray(raw.ghs?.otherHazards) ? raw.ghs.otherHazards.map(oh => translateChemicalTerm(oh)) : null,
    hazardousComponentsOnLabel: raw.ghs?.hazardousComponentsOnLabel ? translateChemicalTerm(raw.ghs.hazardousComponentsOnLabel) : null,
    physicalProperties: enPhysicalProperties,
    toxicology: JSON.parse(JSON.stringify(raw.toxicology || {})),
    ecology: JSON.parse(JSON.stringify(raw.ecology || {})),
    disposal: {
      wasteMethod: fallbacks.wasteMethodEn || '',
      containerMethod: fallbacks.containerMethodEn || '',
      rawText: raw.disposal?.rawText || null
    },
    transport: {
      unNumber: isTransportNonDangerous ? 'Not applicable' : (raw.transport?.unNumber || 'Not applicable'),
      shippingName: enShippingName,
      hazardClass: isTransportNonDangerous ? 'Not applicable' : (raw.transport?.hazardClass || 'Not applicable'),
      packingGroup: isTransportNonDangerous ? 'Not applicable' : (raw.transport?.packingGroup || 'Not applicable'),
      road: translateChemicalTerm(rawRoad, activePack),
      sea: translateChemicalTerm(rawSea, activePack),
      air: translateChemicalTerm(rawAir, activePack),
      precautions: isTransportNonDangerous ? (fallbacks.precautionsEnNonDangerous || '') : (raw.transport?.specialPrecautions?.primaryEn || fallbacks.precautionsEnDangerous || ''),
      roadStatement: translateChemicalTerm(rawRoad, activePack),
      seaStatement: translateChemicalTerm(rawSea, activePack),
      airStatement: translateChemicalTerm(rawAir, activePack),
      generalStatement: isTransportNonDangerous ? (fallbacks.generalStatementEnNonDangerous || '') : (fallbacks.generalStatementEnDangerous || '')
    },
    sections: raw.sections || {}
  }

  // 5. 应用外层显式覆盖项
  if (overrides.cn && typeof overrides.cn === 'object') {
    Object.assign(cn, overrides.cn)
  }
  if (overrides.en && typeof overrides.en === 'object') {
    Object.assign(en, overrides.en)
  }

  const exogenousAudit = auditExogenousInjection(context1, { ghs: cn.ghs })
  const actionLedger = buildGovernanceActionLedger({
    context1,
    governed: { cn, en },
    userConfigEntriesCount: Object.keys(userGov.tmMap || {}).length + (userGov.fieldMappings || []).length,
    domainPackLoaded: Object.keys(activePack.chemicalDict || {}).length > 0
  })

  return {
    modelCode,
    isNonHazardousComposite: isNonHazardous,
    rawContext: raw,
    cn,
    en,
    componentsEn: enComponents,
    physicalPropertiesEn: enPhysicalProperties,
    actionLedger,
    userGovernance: {
      presetId: overrides.presetId || null,
      templateId: overrides.templateId || null,
      tmEntriesCount: Object.keys(userGov.tmMap || {}).length,
      fieldMappingsCount: (userGov.fieldMappings || []).length,
      policy: userGov.policy || {},
      exogenousAudit
    }
  }
}

/**
 * Agent 依循全局与局部规范对匹配引擎输出的基本结构蓝图进行二次认知打磨
 * 
 * 核心职责:
 * 1. 严格落实全局不变量 (非危防虚增、无水隔离、度数西文化 °C、标点清洗)；
 * 2. 严格落实 16 章节局部细化规范 (双语英译、阶梯排版准备、组分与理化格式化)；
 * 3. 组装直接可被通用编辑器原语 (universal-editor-primitives) 受控消费的操作指令集 (editorOps)；
 * 4. 产出高精度、100% 来源受控的最终 Context 2 数据资产。
 * 
 * @param {Object} blueprint - 由 matchContext1ToTemplateTopology 产出的 Context 2 初始骨架
 * @param {Object} options - 打磨配置与大模型语义覆盖项
 * @returns {Object} 最终高精度 Context 2 数据模型
 */
export function refineContext2WithSpecifications(blueprint, options = {}) {
  if (!blueprint || !blueprint.sections) {
    throw new Error('【规范打磨拦截】传入的匹配引擎蓝图无效，缺少 sections 拓扑结构！')
  }

  const modelCode = blueprint.modelCode || 'UNKNOWN_MODEL'
  const variant = blueprint.variant || 'CN'
  const isEnglish = String(variant).toUpperCase() === 'EN'
  const isNonHazardous = Boolean(blueprint.isNonHazardous)
  const effectiveTopology = options?.effectiveTopology || options?.topology || blueprint?.effectiveTopology || null;

  const refinedSections = []
  const allEditorOps = []

  for (const sec of blueprint.sections) {
    const sNum = sec.sectionNumber
    const refinedSlots = []
    const secOps = []

    // 法定第一步: 每个章节必须先清空值格 (INV-PRE-CLEAR)
    secOps.push({
      op: 'clearSectionValues',
      sectionNumber: sNum
    })

    for (const slot of sec.slots) {
      let label = (slot.label || '').trim()
      let val = (slot.value || '').trim()

      // 全局治理 1: 通道级符号与单位规范化
      const ctxActivePack = loadDomainPack(options.domainPack);
      const refineUserPolicy = options?.userGovernance?.policy || options?.userPolicy || {};
      val = sanitizeDegreeAndPunctuation(val, {
        channel: isEnglish ? 'en' : 'zh',
        unitTokens: ctxActivePack.unitFormattingRules?.unitTokens || null,
        unitNormalizations: ctxActivePack.unitFormattingRules?.unitNormalizations || null,
        unitFormattingRules: ctxActivePack.unitFormattingRules || null,
        userUnitFormattingRules: refineUserPolicy?.unitFormattingRules || null
      })

      // 全局治理 2: 声明式情境后置规则（来自外部领域数据包或用户策略，禁止硬编码特判）
      const activePack = ctxActivePack;
      if (isEnglish) {
        for (const sRule of (activePack.scenarioPostRules || [])) {
          try {
            const mOk = !sRule.modelCodePattern || new RegExp(sRule.modelCodePattern, 'i').test(modelCode);
            const vOk = !sRule.valuePattern || new RegExp(sRule.valuePattern, 'i').test(val);
            if (mOk && vOk) {
              for (const rep of (sRule.replacements || [])) {
                val = val.replace(new RegExp(rep.pattern, rep.flags || 'gi'), rep.replacement ?? '');
              }
            }
          } catch {
            // ignore invalid pattern
          }
        }
      }

      // 全局治理 3: 英文分支标签与数值专业翻译
      if (isEnglish) {
        label = translateChemicalTerm(label, activePack);
        if (slot.semanticType === 'CHILD_LABEL' || slot.semanticType === 'VALUE') {
          val = translateChemicalTerm(val, activePack);
        }
      }

      // 全局治理 4: 协同自动发现 L1 槽位跳过策略 (如非危品防虚增 INV-ZERO-EXOGENOUS)
      const activeSlotPolicies = [
        ...(activePack.l1Policies || []),
        ...(refineUserPolicy.l1Policies || [])
      ];
      const matchedSlotPolicies = discoverMatchingPolicies(
        'slot_refine',
        { label, slotKey: slot.slotKey, sectionNumber: Number(sec.sectionNumber) },
        activeSlotPolicies,
        { isNonHazardous }
      );
      if (matchedSlotPolicies.some((p) => UNIVERSAL_OPERATORS[p.op]?.({ label, slotKey: slot.slotKey }, p.params, effectiveTopology, { isNonHazardous })?.action === 'SKIP')) {
        continue;
      }

      refinedSlots.push({
        ...slot,
        label,
        value: val
      })
    }

    // 局部规范装配: 基于拓扑结构角色生成万能编辑器原语意图（零章节号分支）
    const isMultiColRecordSec = sec.gridType === 'MULTI_COL_RECORD_TABLE'
      || refinedSlots.some((sl) => Array.isArray(sl.multiColCells) || /_component_\d+$/.test(sl.slotKey || ''));
    if (isMultiColRecordSec) {
      refinedSlots.forEach((slot) => {
        if (/_component_\d+$/.test(slot.slotKey || '')) {
          const compIdx = parseInt(slot.slotKey.split('_').pop(), 10) - 1;
          if (compIdx >= 2) {
            secOps.push({
              op: 'insertRow',
              sectionNumber: sNum,
              targetRowIndex: compIdx + 1,
              cloneFromRowIndex: 1
            });
          }
        }
      });
    }
    if (sec.hasSequencedKv || effectiveTopology?.sections?.[sNum]?.hasSequencedKv) {
      secOps.push({
        op: 'formatLaserTabs',
        sectionNumber: sNum,
        rowIndex: 0,
        cellIndex: 1,
        rulerDxa: effectiveTopology?.typographyProfile?.docMultiColTabDxa || null
      });
    }

    refinedSections.push({
      ...sec,
      slots: refinedSlots,
      editorIntents: secOps
    })

    allEditorOps.push(...secOps)
  }

  // 构造标准 Context 2 Markdown 事实表现层
  let mdOutput = `# Context 2 数据资产与编辑器写入意图清单: ${modelCode} (${variant})\n\n`
  mdOutput += `> **生成机制**: 匹配引擎拓扑映射 + Agent 全局/局部规范二次打磨 (Ps-openspec)\n`
  mdOutput += `> **产品型号**: ${modelCode} | **语言版本**: ${variant} | **GHS属性**: ${isNonHazardous ? '非危险化学品 (未分类)' : '危险化学品'}\n`
  mdOutput += `> **生成时间**: ${new Date().toISOString()}\n\n`
  mdOutput += `---\n\n`

  refinedSections.forEach(sec => {
    mdOutput += `### ${sec.sectionName} (排版网格: ${sec.layoutType})\n\n`
    mdOutput += `| 槽位编号 (SlotKey) | 字段标签 (Label) | 事实数值 (Value) | 语义角色 | 事实溯源 |\n`
    mdOutput += `| :--- | :--- | :--- | :--- | :--- |\n`
    sec.slots.forEach(slot => {
      const safeVal = String(slot.value || '').replace(/\|/g, '\\|')
      const safeLabel = String(slot.label || '').replace(/\|/g, '\\|')
      mdOutput += `| \`${slot.slotKey}\` | ${safeLabel} | ${safeVal} | \`${slot.semanticType}\` | \`${slot.sourceOrigin}\` |\n`
    })
    mdOutput += `\n`
  })

  return {
    modelCode,
    variant,
    isNonHazardous,
    generatedAt: new Date().toISOString(),
    stage: 'STAGE_2_AGENT_SPECIFICATION_REFINED',
    sections: refinedSections,
    editorOps: allEditorOps,
    markdown: mdOutput
  }
}

/**
 * 16 章节全量结构化标注与规范化治理引擎 (Context 1 -> Context 2)
 * 严格依据全局/局部规范对 Context 1 原始网格进行逐行角色重分类、序号剥离、条件解耦、
 * 跨节附注迁移（如 S3 -> S2）、双语专业英译及编辑器原语意图生成，消除 Context 1 误分类。
 */
export function buildStructuredContext2(context1, options = {}) {
  if (!context1 || typeof context1 !== 'object' || !context1.sections) {
    throw new Error('[CONTEXT2 ERROR] 无效的 Context 1 输入，缺少 sections 结构');
  }

  const modelCode = context1.modelCode || 'UNKNOWN';
  const sourceLanguage = options?.sourceLanguage || detectDocumentSourceLanguage(context1);
  const isEnSource = sourceLanguage === 'en';
  const effectiveTopology = options?.effectiveTopology || options?.topology || null;
  const governed = governContext(context1, {
    presetId: options?.presetId || null,
    templateId: options?.templateId || null,
    targetLang: options?.targetLang || 'en',
    customDbPath: options?.customDbPath || null,
    userGovernance: options?.userGovernance || null,
    userPolicy: options?.userPolicy || options?.userGovernance?.policy || null
  });
  const annotatedSections = {};
  const editorOps = [];

  // 4 级优先级翻译解析 (L1 运行时覆写 > L1 SQLite 用户 TM > 可选领域 TM > 兜底/缺口)
  const tm = loadTranslationMemory();
  const userGov = options?.userGovernance || { tmMap: {}, fieldMappings: [], policy: options?.userPolicy || {} };
  const pendingGapCollector = createPendingGapCollector();
  const rawTrans = options?.translations && typeof options.translations === 'object' ? options.translations : {};
  const activePackRoot = loadDomainPack(options?.domainPack);
  const userUnitFmtRules = options?.userPolicy?.unitFormattingRules || userGov?.policy?.unitFormattingRules || null;
  const baseUnitFmtOpts = {
    unitTokens: activePackRoot.unitFormattingRules?.unitTokens || null,
    unitNormalizations: activePackRoot.unitFormattingRules?.unitNormalizations || null,
    unitFormattingRules: activePackRoot.unitFormattingRules || null,
    userUnitFormattingRules: userUnitFmtRules
  };
  const unitFmtOptsCn = { ...baseUnitFmtOpts, channel: 'zh' };
  const unitFmtOptsEn = { ...baseUnitFmtOpts, channel: 'en' };
  const unitFmtOpts = isEnSource ? unitFmtOptsEn : unitFmtOptsCn;
  const healEnSpacing = (str) => healTargetSpacing(str, unitFmtOptsEn);
  const reverseZhMap = isEnSource
    ? buildReverseTranslationMap({
        userTmMap: userGov.tmMap,
        domainPackMap: tm,
        chemicalDict: activePackRoot.chemicalDict,
        standardLabelsEn: activePackRoot.standardLabelsEn,
        labelMappings: userGov?.labelMappings || []
      })
    : null;

  const applyEnCleanupRules = (str) => {
    let out = String(str ?? '');
    const rules = activePackRoot.ooxmlDomainRules?.enTextCleanupRules;
    if (Array.isArray(rules)) {
      for (const r of rules) {
        if (!r?.pattern || r.replacement === undefined) continue;
        try {
          out = out.replace(new RegExp(r.pattern, r.flags || 'gi'), r.replacement);
        } catch (regexErr) {
          console.warn(`[context-governor] invalid L1 enTextCleanupRules pattern "${r.pattern}":`, regexErr?.message || regexErr);
        }
      }
    }
    return healEnSpacing(out);
  };
  const resolveEn = (cnText, fallbackEn, keyHint = null) => {
    if (isEnSource) {
      const rawSrc = String(cnText || '').trim();
      const byKey = keyHint && rawTrans?.byKey && typeof rawTrans.byKey === 'object' ? rawTrans.byKey[keyHint] : null;
      if (typeof byKey === 'string' && byKey.trim() && !/[\u4e00-\u9fff]/.test(byKey)) {
        return applyEnCleanupRules(byKey.trim());
      }
      if (rawSrc && !/[\u4e00-\u9fff]/.test(rawSrc)) {
        return applyEnCleanupRules(rawSrc);
      }
    }
    const resolved = resolveTranslationWithPriority({
      sourceText: cnText,
      keyHint,
      targetLang: 'en',
      runtimeTranslations: rawTrans,
      userTmMap: userGov.tmMap,
      domainPackMap: tm,
      fallbackText: fallbackEn,
      pendingCollector: pendingGapCollector,
      unitFormattingRules: activePackRoot.unitFormattingRules || null,
      userUnitFormattingRules: userUnitFmtRules
    });
    return resolved.text;
  };

  const resolveCn = (enText, fallbackCn = '', keyHint = null) => {
    if (!isEnSource) return enText;
    const rev = resolveReverseChineseTranslation({
      sourceText: enText,
      keyHint,
      runtimeTranslations: rawTrans,
      reverseMap: reverseZhMap,
      fallbackCn
    });
    return rev.text ? sanitizeUniversalDegreeAndPunctuation(rev.text, { ...unitFmtOptsCn, structuralCleanup: false }) : rev.text;
  };

  const STANDARD_SECTION_TITLE_EN = activePackRoot.standardSectionTitlesEn || {};
  const emptyDecisions = [];
  const l1Policy = options?.userPolicy || userGov?.policy || {};
  const govRules = l1Policy?.sourceAdapterRules || {};
  const matchGovRule = (txt, pats) => Boolean(
    txt
    && Array.isArray(pats)
    && pats.some((p) => {
      try {
        return new RegExp(p, 'i').test(txt);
      } catch (reErr) {
        console.warn(`[context-governor] invalid sourceAdapterRules pattern "${p}":`, reErr?.message || reErr);
        return false;
      }
    })
  );
  const tplTabStops = options?.templateTopology?.typographyProfile?.tabStops || null;

  const getRawRows = (s) => context1.sections?.[s]?.rows || context1.sections?.[String(s)]?.rows || [];

  // 辅助：提取并清洗序号（缩进由 templateTopology.tabStops 动态计算，零 420/560 硬编码）
  const parseSeqLabel = (rawText) => {
    const t = String(rawText || '').trim();
    const m = t.match(/^(\d+\.\d+)[.\s\t]*(.*)$/);
    if (m) {
      const seq = m[1];
      const body = m[2].replace(/^[.\s\t]+/, '').trim();
      const defaultColon = isEnSource ? ':' : '：';
      const label = body.endsWith('：') || body.endsWith(':') ? body : `${body}${defaultColon}`;
      const dynIndent = tplTabStops ? computeSafeSeqTabStopDxa({ seqText: seq, tabStops: tplTabStops }) : null;
      return { isSeq: true, seq, label, cleanKey: label.replace(/[：:\s]/g, ''), indentDxa: dynIndent };
    }
    return { isSeq: false, seq: null, label: t, cleanKey: t.replace(/[：:\s]/g, ''), indentDxa: tplTabStops?.tierA || null };
  };

  const rawSectionKeys = Object.keys(context1.sections || {})
    .map((k) => Number(k))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  const sectionNumbers = rawSectionKeys.length > 0
    ? rawSectionKeys
    : Array.from({ length: 16 }, (_, idx) => idx + 1);

  const contentPolicyReviews = [];
  for (const s of sectionNumbers) {
    const rawSec = context1.sections?.[s] || context1.sections?.[String(s)] || { sectionNumber: s, title: `${s}.`, rows: [] };
    const rows = getRawRows(s);
    const items = [];

    // 前置值格清零意图
    editorOps.push({ op: 'clearSectionValues', sectionNumber: s });

    const activeL1Policies = [
      ...(activePackRoot.l1Policies || []),
      ...(l1Policy?.l1Policies || [])
    ];
    const allRawLinesForSection = [];
    for (const r of rows) {
      if (r.rowIndex === 0) continue;
      for (const c of (r.cells || [])) {
        if (c.text) {
          c.text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).forEach((l) => allRawLinesForSection.push(l));
        }
      }
    }
    const bodyRows = rows.filter((r) => r.rowIndex !== 0);
    const maxBodyCellCount = bodyRows.reduce((mx, r) => Math.max(mx, (r.cells || []).length), 0);
    const hasMultiCol = maxBodyCellCount >= 3;
    const preOutlinePolicies = discoverMatchingPolicies(
      'pre_outline',
      {
        text: `${rawSec.title || ''}\n${allRawLinesForSection.join('\n')}`,
        sectionNumber: Number(s),
        cellCount: maxBodyCellCount,
        hasMultiCol
      },
      activeL1Policies
    );

    const mergedAdvisoryPolicies = [
      ...(activePackRoot.advisoryPolicies || []),
      ...(Array.isArray(l1Policy?.advisoryPolicies) ? l1Policy.advisoryPolicies : [])
    ];
    const secAdvFindings = detectUniversalSectionAnomalies(allRawLinesForSection, s, {
      advisoryPolicies: mergedAdvisoryPolicies
    }).filter((a) => a.issue !== 'SEQUENCE_GAP_DETECTED');
    contentPolicyReviews.push(...secAdvFindings);

    if (preOutlinePolicies.length > 0) {
      // 通栏大纲章节：通过 L1 自描述策略 + 通用算子完成清洗与父级归一化
      items.push({
        rowIndex: 0,
        role: 'SECTION_HEADER',
        bold: true,
        textCn: rawSec.title || `${s}.`,
        textEn: resolveEn(rawSec.title, STANDARD_SECTION_TITLE_EN[s] || translateLineEn(rawSec.title), `S${s}:R0`),
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
      });

      const polymerNote = (context1.componentsNotes || []).find(n => /聚合物.*分类|不适用/i.test(n));
      const saltNotes = (context1.componentsNotes || []).filter(n => n !== polymerNote);

      let s2Lines = [...allRawLinesForSection];
      for (const pol of preOutlinePolicies) {
        const opRes = UNIVERSAL_OPERATORS[pol.op]?.(
          { lines: s2Lines },
          pol.params,
          effectiveTopology,
          { unwrapMultiLineValues: userGov?.policy?.outlineAlignment?.unwrapMultiLineValues !== false }
        );
        if (opRes?.lines) s2Lines = opRes.lines;
      }
      const normRules = l1Policy?.outlineNormalizationRules || activePackRoot.outlineNormalizationRules || null;
      if (normRules) {
        if (!governed.cn.isHazardous && normRules.nonHazardousChildPrune?.childLabelPattern && normRules.nonHazardousChildPrune?.anyHeaderPattern) {
          const childLblRe = new RegExp(normRules.nonHazardousChildPrune.childLabelPattern, 'i');
          const anyHdrRe = new RegExp(normRules.nonHazardousChildPrune.anyHeaderPattern, 'i');
          for (let i = s2Lines.length - 1; i >= 0; i--) {
            if (childLblRe.test(s2Lines[i])) {
              const nextLine = (i + 1 < s2Lines.length) ? s2Lines[i + 1].trim() : '';
              const hasInlineVal = /[：:]\s*\S+/.test(s2Lines[i]) && !/[：:]\s*(?:无|None)\s*$/i.test(s2Lines[i]);
              const hasNextValue = Boolean(nextLine && !anyHdrRe.test(nextLine));
              if (!hasInlineVal && !hasNextValue) {
                s2Lines.splice(i, 1);
              }
            }
          }
        }
        if (normRules.parentLabelEnsure?.parentPattern && normRules.parentLabelEnsure?.childPattern && normRules.parentLabelEnsure?.parentLabel) {
          const pRe = new RegExp(normRules.parentLabelEnsure.parentPattern, 'i');
          const cRe = new RegExp(normRules.parentLabelEnsure.childPattern, 'i');
          const hasParent = !governed.cn.isHazardous || s2Lines.some(l => pRe.test(l));
          if (!hasParent) {
            const firstChildIdx = s2Lines.findIndex(l => cRe.test(l));
            if (firstChildIdx >= 0) {
              s2Lines.splice(firstChildIdx, 0, normRules.parentLabelEnsure.parentLabel);
            }
          }
        }
        if (normRules.codeGroupSublabels?.existingPattern && Array.isArray(normRules.codeGroupSublabels?.groups)) {
          const existRe = new RegExp(normRules.codeGroupSublabels.existingPattern, 'i');
          if (!s2Lines.some(l => existRe.test(l))) {
            const groups = normRules.codeGroupSublabels.groups.map(g => ({ re: new RegExp(g.pattern, 'i'), label: g.label }));
            const inserted = new Set();
            const expanded = [];
            for (const l of s2Lines) {
              const hit = groups.find(g => g.re.test(l));
              if (hit && !inserted.has(hit.label)) {
                inserted.add(hit.label);
                expanded.push(hit.label);
              }
              expanded.push(l);
            }
            s2Lines.length = 0;
            s2Lines.push(...expanded);
          }
        }
        if (normRules.inlineLabelColonPattern) {
          const colonRe = new RegExp(normRules.inlineLabelColonPattern);
          for (let i = 0; i < s2Lines.length; i++) {
            s2Lines[i] = s2Lines[i].replace(colonRe, '$1：$2');
          }
        }
      }

      const s2Policy = userGov?.policy?.section2OutlinePolicy || l1Policy?.section2OutlinePolicy || null;
      const s2Mappings = (userGov?.labelMappings || []).filter((m) => !m.sectionHint || String(m.sectionHint) === '2');
      const parentTitlesEnMap = s2Policy?.parentTitlesEn || {};
      const parentTitleEnToCn = {};
      for (const [cnTitle, enTitle] of Object.entries(parentTitlesEnMap)) {
        const nkEn = String(enTitle || '').replace(/^\d+(?:\.\d+)*[\s\t]*/, '').replace(/[：:\s]/g, '').toLowerCase();
        if (nkEn) parentTitleEnToCn[nkEn] = cnTitle;
        if (enTitle) parentTitleEnToCn[String(enTitle).trim()] = cnTitle;
      }

      const agentClassification = Array.isArray(options?.classification?.[2]) || Array.isArray(options?.classification?.['2'])
        ? (options.classification[2] || options.classification['2'])
        : null;
      let effectiveS2Lines;
      let outlineClassified;
      const s2NoteRules = Array.isArray(l1Policy?.noteConsolidationRules) && l1Policy.noteConsolidationRules.length > 0
        ? l1Policy.noteConsolidationRules
        : (Array.isArray(activePackRoot.noteConsolidationRules) ? activePackRoot.noteConsolidationRules : []);
      const s2HierarchyHints = buildOutlineGroupHierarchyHints(s2Mappings, s2NoteRules);
      if (agentClassification && agentClassification.length > 0) {
        const expandedCls = agentClassification.flatMap((c) =>
          Array.isArray(c?.lines) && c.lines.length > 0 ? c.lines : [c]
        );
        effectiveS2Lines = expandedCls.map(c => applyGovernancePolicyToText(String(c.textCn || c.text || '').trim(), userGov?.policy)).filter(Boolean);
        if (allRawLinesForSection.length > 0 && effectiveS2Lines.length === 0) {
          throw new Error(`[CONTEXT2_S2_EMPTY_BLOCKED] Section ${s} 源文含 ${allRawLinesForSection.length} 行，但 classification 过滤后为空，严禁静默清空！`);
        }
        outlineClassified = expandedCls.map((c, idx) => {
          const txt = applyGovernancePolicyToText(String(c.textCn || c.text || '').trim(), userGov?.policy);
          const normRole = normalizeRoleKey(c.roleParamsKey || (Number(c.hierarchyLevel) === 0 ? 'SEQUENCED_LABEL' : (c.boldLabel ? 'SUB_LABEL' : 'VALUE_LINE')));
          const isCodedStatement = /^(?:P|H|EUH)\d{3}(?:\s*\+\s*(?:P|H|EUH)\d{3})*(?=\s|[\u4e00-\u9fffA-Za-z])/i.test(txt);
          const kvCheck = txt.match(/^([^：:]{1,45}?)([：:])\s*(.*)$/);
          const hasRealColon = !isCodedStatement && kvCheck && !/[。；！？!?]/.test(kvCheck[1]) && !/^(?:https?|ftp)$/i.test(kvCheck[1].trim()) && !/^\d{1,2}$/.test(kvCheck[1].trim());
          if (hasRealColon && normRole === 'VALUE_LINE' && !c.boldLabel) {
            contentPolicyReviews.push({
              sectionNumber: 2,
              severity: 'WARNING',
              issue: 'COLON_LINE_CLASSIFIED_AS_VALUE',
              text: txt,
              reason: '含有效冒号边界的条目被标为 VALUE_LINE，建议复核是否应归类为 SUB_LABEL'
            });
          }
          return {
            lineIndex: idx + 1,
            text: txt,
            hierarchyLevel: Number.isFinite(Number(c.hierarchyLevel)) ? Number(c.hierarchyLevel) : 1,
            outlineRole: c.outlineRole || (Number(c.hierarchyLevel) === 0 ? 'PARENT_HEADER' : (c.boldLabel ? 'KV_INLINE' : 'VALUE_LINE')),
            roleParamsKey: normRole,
            boldLabel: Boolean(c.boldLabel),
            boldValue: Boolean(c.boldValue)
          };
        });
      } else {
        const reclassStrategy = options?.reclassificationStrategy || userGov?.policy?.contentReclassification || null;
        const reclassifiedS2 = applyContentReclassificationStrategy(s2Lines, reclassStrategy, { isEnglish: isEnSource });
        const consolidatedReclassS2 = consolidateOutlineNoteBlocks(reclassifiedS2, s2NoteRules);
        const labelMappedS2 = applyLabelMappingsAndParentRestore(consolidatedReclassS2, userGov?.labelMappings || [], '2', {
          sourceLanguage,
          conditionalParentPatterns: (s2HierarchyHints.nestedChildParentPairs || []).map((p) => p.parentRe)
        });
        const combinedPreservePattern = [
          options?.outlinePolicy?.preserveHangingLabelPattern,
          userGov?.policy?.outlineAlignment?.preserveHangingLabelPattern,
          s2HierarchyHints.preserveHangingPattern
        ]
          .filter(Boolean)
          .map((p) => String(p).replace(/^\^|\$$/g, ''))
          .join('|');
        const outlinePolicy = {
          ...(options?.outlinePolicy || userGov?.policy?.outlineAlignment || {}),
          ...(combinedPreservePattern ? { preserveHangingLabelPattern: `^(?:${combinedPreservePattern})$` } : {}),
          emptyValueMarkers: Array.isArray(l1Policy?.emptyValueMarkers) && l1Policy.emptyValueMarkers.length > 0
            ? l1Policy.emptyValueMarkers
            : (activePackRoot.emptyValueMarkers || [])
        };
        effectiveS2Lines = normalizeOutlineLines(labelMappedS2, outlinePolicy)
          .map((l) => applyGovernancePolicyToText(l, userGov?.policy));

        // 注入从 Section 3 迁移的附注（若存在迁移附注且机械无法确定其精确父级归位，标红交由 Agent 裁决）
        const migratedRawLines = [];
        if (polymerNote && !labelMappedS2.some((l) => l.includes(polymerNote.split(/\r?\n/)[0]?.trim() || '__NONE__'))) {
          polymerNote.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).forEach((x) => {
            if (!labelMappedS2.includes(x)) migratedRawLines.push(x);
          });
        }
        for (const sn of saltNotes) {
          sn.split(/\r?\n/).map((x) => x.trim()).filter(Boolean).forEach((x) => {
            if (!labelMappedS2.includes(x) && !migratedRawLines.includes(x)) migratedRawLines.push(x);
          });
        }
        const consolidatedMigrated = consolidateOutlineNoteBlocks(migratedRawLines, s2NoteRules);
        const normalizedMigrated = normalizeOutlineLines(consolidatedMigrated, outlinePolicy)
          .map((l) => applyGovernancePolicyToText(l, userGov?.policy));
        const migratedExtraLines = [];
        for (const x of normalizedMigrated) {
          if (!effectiveS2Lines.includes(x)) {
            effectiveS2Lines.push(x);
            migratedExtraLines.push(x);
          }
        }
        if (migratedExtraLines.length > 0) {
          contentPolicyReviews.push({
            sectionNumber: 2,
            severity: 'RED_WARNING',
            issue: 'UNANCHORED_MIGRATED_NOTE',
            text: migratedExtraLines.slice(0, 6).join(' | '),
            reason: `存在 ${migratedExtraLines.length} 条跨节迁移附注被追加至末尾，机械不擅自硬编码归位，请 Agent 结合上下文归位至对应子节`,
            resolvedByAgent: false
          });
        }

        // 动态消费 L1 user_label_mappings 与 section2OutlinePolicy（双语结构同构，EN/CN 严格隔离映射）
        if (s2Policy || s2Mappings.length > 0) {
          const normKey = (s) => String(s || '').replace(/^\d+(?:\.\d+)*[\s\t]*/, '').replace(/[：:\s]/g, '').toLowerCase();
          const parentMatchesText = (pt, candidate) => {
            const nk = normKey(candidate);
            if (!nk) return false;
            if (nk === normKey(pt)) return true;
            const enTitle = parentTitlesEnMap[pt];
            return Boolean(enTitle && nk === normKey(enTitle));
          };
          const matchMapping = (lineText) => {
            const headPart = String(lineText || '').split(/[：:]/)[0];
            const k = normKey(headPart);
            return s2Mappings.find((m) => {
              const cands = [m.sourceLabel, ...(Array.isArray(m.aliases) ? m.aliases : [])].map(normKey).filter(Boolean);
              return cands.includes(k);
            }) || null;
          };
          const transformed = [];
          for (const lineRaw of effectiveS2Lines) {
            let lineStr = String(lineRaw || '').trim();
            if (!lineStr) continue;
            const hit = matchMapping(lineStr);
            if (hit) {
              if (/^\d+\.\d+/.test(lineStr) && hit.parentGroup && parentMatchesText(hit.parentGroup, lineStr)) {
                const emitParent = isEnSource ? (parentTitlesEnMap[hit.parentGroup] || lineStr) : hit.parentGroup;
                transformed.push({ text: emitParent, group: hit.parentGroup, isParent: true });
                continue;
              }
              if (hit.parentGroup) {
                // 命中带 parentGroup 的子级映射：剥离误挂父级序号并确保父级存在
                lineStr = lineStr.replace(/^\d+(?:\.\d+)+[\s\t]*/, '').trim();
                transformed.push({ text: lineStr, group: hit.parentGroup, isParent: false });
                continue;
              }
              if (hit.targetRole === 'SEQUENCED_LABEL' && hit.targetLabel) {
                const kvBody = lineStr.match(/^[^：:]+[：:]\s*(.+)$/)?.[1] || '';
                const localizedTarget = isEnSource
                  ? (parentTitlesEnMap[hit.targetLabel] || resolveEn(hit.targetLabel, lineStr))
                  : hit.targetLabel;
                const hasColonTarget = /[：:]$/.test(localizedTarget);
                const colonSep = isEnSource ? ': ' : '：';
                const joinedLine = kvBody
                  ? (hasColonTarget
                      ? `${localizedTarget} ${kvBody}`
                      : `${localizedTarget}${colonSep}${kvBody}`)
                  : localizedTarget;
                transformed.push({ text: joinedLine.trim(), group: hit.targetLabel, isParent: true });
                continue;
              }
            }
            if (s2Policy?.breakBeforeCodedStatements && !/^\d+\.\d+/.test(lineStr)) {
              const codedKv = lineStr.match(/^([^：:\n]{1,30}?)([：:])\s*((?:[PH]|EUH)\d{3}[^\n]*)$/i);
              if (codedKv) {
                transformed.push({ text: `${codedKv[1].trim()}${codedKv[2]}`, group: null, isParent: false });
                transformed.push({ text: codedKv[3].trim(), group: null, isParent: false });
                continue;
              }
            }
            transformed.push({ text: lineStr, group: null, isParent: /^\d+\.\d+/.test(lineStr) });
          }

          if (s2Policy?.useLabelMappingsGrouping && Array.isArray(s2Policy.parentOrder) && s2Policy.parentOrder.length > 0) {
            const topOrderNormSet = new Map(s2Policy.parentOrder.map((p) => [normKey(p), p]));
            const resolveTopBucketKey = (rawGroup) => {
              if (!rawGroup) return s2Policy.parentOrder[0];
              const exact = topOrderNormSet.get(normKey(rawGroup));
              if (exact) return exact;
              const visited = new Set([normKey(rawGroup)]);
              let cursor = rawGroup;
              while (cursor) {
                const parentMapRow = s2Mappings.find((m) =>
                  [m.sourceLabel, m.targetLabel, ...(Array.isArray(m.aliases) ? m.aliases : [])]
                    .map(normKey)
                    .includes(normKey(cursor))
                );
                const nextParent = parentMapRow?.parentGroup;
                if (!nextParent || visited.has(normKey(nextParent))) break;
                const hitTop = topOrderNormSet.get(normKey(nextParent));
                if (hitTop) return hitTop;
                visited.add(normKey(nextParent));
                cursor = nextParent;
              }
              return rawGroup;
            };
            const buckets = new Map();
            let sourceParentGroup = s2Policy.parentOrder[0];
            for (const entry of transformed) {
              if (entry.group) {
                sourceParentGroup = resolveTopBucketKey(entry.group);
              } else if (entry.isParent && /^\d+\.\d+/.test(entry.text)) {
                const matchedOrderParent = s2Policy.parentOrder.find((pt) => parentMatchesText(pt, entry.text));
                if (matchedOrderParent) sourceParentGroup = matchedOrderParent;
              }
              const topGroup = resolveTopBucketKey(entry.group || sourceParentGroup);
              const subGroup = (entry.group && normKey(entry.group) !== normKey(topGroup))
                ? entry.group
                : null;
              if (!buckets.has(topGroup)) buckets.set(topGroup, []);
              buckets.get(topGroup).push({ ...entry, topGroup, subGroup });
            }
            const stripInlineHeadingValue = (txt) => String(txt || '').replace(/[：:].*$/, '').trim();
            const hasInlineValueOnHeading = (txt) => {
              const kv = String(txt || '').match(/^[^：:]{1,45}?[：:]\s*(.+)$/);
              return Boolean(kv && kv[1].trim());
            };
            const headingStemMatchesBucket = (pt, candidate) => parentMatchesText(pt, stripInlineHeadingValue(candidate));
            const groupedLines = [];
            const emittedBuckets = new Set();
            const emitBucket = (bKey) => {
              if (emittedBuckets.has(bKey)) return;
              const itemsInGroup = buckets.get(bKey);
              if (!itemsInGroup || itemsInGroup.length === 0) return;
              emittedBuckets.add(bKey);
              const standaloneTopParents = itemsInGroup.filter(
                (e) => !e.subGroup && headingStemMatchesBucket(bKey, e.text) && !hasInlineValueOnHeading(e.text)
              );
              const hasInlineValuedTopParent = itemsInGroup.some(
                (e) => !e.subGroup && e.isParent && headingStemMatchesBucket(bKey, e.text) && hasInlineValueOnHeading(e.text)
              );
              if (!hasInlineValuedTopParent) {
                const topHeadingText = standaloneTopParents[0]?.text
                  || (isEnSource ? (parentTitlesEnMap[bKey] || resolveEn(bKey, bKey)) : bKey);
                groupedLines.push(topHeadingText);
              }
              const emittedSubGroups = new Set();
              let emittedInlineValuedParent = false;
              for (const e of itemsInGroup) {
                if (!e.subGroup && headingStemMatchesBucket(bKey, e.text)) {
                  if (!hasInlineValueOnHeading(e.text)) continue;
                  if (e.isParent) {
                    if (emittedInlineValuedParent) continue;
                    emittedInlineValuedParent = true;
                  }
                }
                if (e.subGroup) {
                  const subNorm = normKey(e.subGroup);
                  if (!emittedSubGroups.has(subNorm)) {
                    emittedSubGroups.add(subNorm);
                    const alreadyHasSubHdr = itemsInGroup.some((x) => !x.subGroup && normKey(x.text) === subNorm);
                    const rawSubHdr = String(e.subGroup || '').trim();
                    const normSubStem = normalizeHeadingStem(rawSubHdr);
                    const isConditionalSubHdr = (s2HierarchyHints.nestedChildParentPairs || []).some(
                      (p) => p?.parentRe instanceof RegExp && (p.parentRe.test(rawSubHdr) || p.parentRe.test(normSubStem))
                    );
                    if (!alreadyHasSubHdr && normKey(e.text) !== subNorm && !isConditionalSubHdr) {
                      groupedLines.push(isEnSource ? (parentTitlesEnMap[e.subGroup] || resolveEn(e.subGroup, e.subGroup)) : e.subGroup);
                    }
                  }
                } else {
                  emittedSubGroups.add(normKey(e.text));
                }
                groupedLines.push(e.text);
              }
            };
            for (const pTitle of s2Policy.parentOrder) emitBucket(pTitle);
            for (const extraBucketKey of buckets.keys()) emitBucket(extraBucketKey);
            const exactParentKeys = new Set();
            for (const bk of buckets.keys()) {
              const cnBare = stripInlineHeadingValue(bk);
              const enTitle = parentTitlesEnMap[bk] ? stripInlineHeadingValue(parentTitlesEnMap[bk]) : '';
              for (const cand of [cnBare, enTitle]) {
                const k = String(cand || '').replace(/[：:\s]/g, '').toLowerCase();
                if (k) exactParentKeys.add(k);
              }
            }
            const groupNormPolicy = {
              ...(outlinePolicy || {}),
              foldRedundantChildLabel: false,
              promotedParentPredicate: (line) => {
                const k = String(stripInlineHeadingValue(line)).replace(/[：:\s]/g, '').toLowerCase();
                return Boolean(k && exactParentKeys.has(k));
              },
              preserveHangingLabelPattern: Array.from(new Set([
                ...s2Mappings
                  .filter((m) => m.parentGroup && m.targetRole === 'SUB_LABEL' && Number(m.hierarchyLevel) === 1)
                  .flatMap((m) => [m.sourceLabel, ...(Array.isArray(m.aliases) ? m.aliases : [])])
                  .map((s) => String(s || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[：:]$/, ''))
                  .filter(Boolean),
                ...(s2HierarchyHints.preserveHangingPattern ? [s2HierarchyHints.preserveHangingPattern.replace(/^\^|\$$/g, '')] : []),
                ...(outlinePolicy?.preserveHangingLabelPattern ? [String(outlinePolicy.preserveHangingLabelPattern).replace(/^\^|\$$/g, '')] : [])
              ]))
                .filter(Boolean)
                .join('|')
                .replace(/(.+)/, '^(?:$1)[：:]?$') || outlinePolicy?.preserveHangingLabelPattern
            };
            effectiveS2Lines = normalizeOutlineLines(groupedLines, groupNormPolicy);
          } else {
            effectiveS2Lines = normalizeOutlineLines(transformed.map((e) => e.text), outlinePolicy);
          }
        }

        outlineClassified = classifyOutlineHierarchy(effectiveS2Lines, {
          roleOverrides: options?.outlineRoleOverrides || null,
          nestedGroupParents: s2HierarchyHints.nestedGroupParents,
          nestedChildParentPairs: s2HierarchyHints.nestedChildParentPairs
        });
        const seqAnomalies = detectUniversalSectionAnomalies(effectiveS2Lines, s, {
          classifiedNodes: outlineClassified
        });
        contentPolicyReviews.push(...seqAnomalies);
      }
      const reverseParentTitleCn = (text) => {
        const nk = String(text || '').replace(/^\d+(?:\.\d+)*[\s\t]*/, '').replace(/[：:\s]/g, '').toLowerCase();
        return parentTitleEnToCn[String(text || '').trim()] || parentTitleEnToCn[nk] || null;
      };
      const cnAnnotated = effectiveS2Lines.map((l, idx) => {
        const meta = outlineClassified[idx] || { hierarchyLevel: 1, outlineRole: 'VALUE_LINE', roleParamsKey: 'VALUE_LINE', boldLabel: false, boldValue: false };
        const legacyRole = meta.outlineRole === 'PARENT_HEADER'
          ? 'PARENT_HEADER'
          : (meta.boldLabel ? 'SUB_LABEL_KV' : 'VALUE_LINE');
        const lineTextEn = (isEnSource && !/[\u4e00-\u9fff]/.test(l))
          ? applyEnCleanupRules(l)
          : resolveEn(l, parentTitlesEnMap[l] || translateChemicalTerm(l), `S2:L${idx + 1}`);
        let lineTextCn = l;
        if (isEnSource) {
          if (/[\u4e00-\u9fff]/.test(l)) {
            lineTextCn = l;
          } else {
            const revParent = reverseParentTitleCn(l);
            if (revParent) {
              lineTextCn = revParent;
            } else {
              const kvEn = l.match(/^([^：:]{1,45}?)([：:])\s*(.*)$/);
              if (meta.boldLabel && kvEn && !/^(?:https?|ftp)$/i.test(kvEn[1].trim())) {
                const rawKey = `${kvEn[1].trim()}:`;
                const rawVal = (kvEn[3] || '').trim();
                const trKey = resolveCn(rawKey, '', `S2:L${idx + 1}:L`).replace(/:$/, '：');
                const trVal = rawVal ? resolveCn(rawVal, '', `S2:L${idx + 1}:V`) : '';
                if (!/[\u4e00-\u9fff]/.test(trKey)) {
                  pendingGapCollector.record(rawKey, { section: Number(s), slotKey: `S${s}:L${idx + 1}:L`, targetLang: 'zh' });
                }
                lineTextCn = (/[\u4e00-\u9fff]/.test(trKey) && (!isTranslatableProseForReverseZh(rawVal, unitFmtOpts) || /[\u4e00-\u9fff]/.test(trVal)))
                  ? (trVal ? `${trKey}${/[：:]$/.test(trKey) ? '' : '：'}${trVal}` : trKey)
                  : resolveCn(l, '', `S2:L${idx + 1}`);
              } else {
                lineTextCn = resolveCn(l, '', `S2:L${idx + 1}`);
              }
            }
          }
        }
        const kv = lineTextCn.match(/^([^：:]+[：:])\s*(.*)$/);
        const labelPart = meta.boldLabel && kv ? kv[1] : (meta.boldLabel ? lineTextCn : null);
        const valPart = meta.boldLabel && kv ? kv[2] : (meta.boldLabel ? '' : lineTextCn);
        return {
          lineIndex: idx + 1,
          role: legacyRole,
          outlineRole: meta.outlineRole,
          roleParamsKey: meta.roleParamsKey || legacyRole,
          hierarchyLevel: meta.hierarchyLevel,
          labelCn: labelPart,
          valueCn: valPart,
          textCn: lineTextCn,
          boldLabel: Boolean(meta.boldLabel),
          boldValue: Boolean(meta.boldValue),
          textEn: lineTextEn
        };
      });

      items.push({
        rowIndex: 1,
        role: 'FULL_WIDTH_STRUCTURED',
        layout: '通栏大纲树状层级 (无内框虚线)',
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' },
        lines: cnAnnotated
      });
      editorOps.push({ op: 'renderFullWidthRow', sectionNumber: s, isOutlineSection: true });
    } else if (rows.slice(1).some((r) => (r.cells || []).length >= 3) && !(activePackRoot.toxicologyParadigmRules?.endpointPattern && allRawLinesForSection.some((l) => new RegExp(activePackRoot.toxicologyParadigmRules.endpointPattern, 'i').test(l))) && !discoverMatchingPolicies('row_transform', { cellCount: 1, hasMultiCol: false, sectionNumber: Number(s), text: allRawLinesForSection.join('\n') }, activeL1Policies).length && !rows.slice(1).some((r) => {
      const rCells = (r.cells || []).map((c) => (c.text || '').trim());
      if (rCells.length < 3) return false;
      const rJoined = rCells.join(' ');
      const looksLikeData = /\b\d{2,7}-\d{2}-\d\b/.test(rJoined)
        || rCells.slice(1).some((t) => /^\s*(?:[<>≤≥~～]|\d+(?:\.\d+)?)\s*(?:[%~～\-–]|ppm|mg|g|kg|ml|L|$)/i.test(t));
      if (looksLikeData) return false;
      return activePackRoot.sourceExtractionRules?.oelHeaderPattern
        && new RegExp(activePackRoot.sourceExtractionRules.oelHeaderPattern, 'i').test(rJoined);
    })) {
      // 多列组分记录表：通过 L1 row_filter 策略剥离迁移备注，其余按多列结构拆分
      const compHeaderExclRe = activePackRoot.sourceExtractionRules?.componentHeaderExcludePattern
        ? new RegExp(activePackRoot.sourceExtractionRules.componentHeaderExcludePattern, 'i')
        : null;
      for (const r of rows) {
        const full = (r.cells || []).map(c => c.text || '').join(' ').trim();
        if (r.rowIndex === 0) {
          items.push({
            rowIndex: 0,
            role: 'SECTION_HEADER',
            bold: true,
            textCn: full,
            textEn: resolveEn(full, STANDARD_SECTION_TITLE_EN[s] || translateLineEn(full), `S${s}:R0`),
            placement: { gridType: '1_COL_MERGED', colSpan: 3, targetCol: '0..2 (通栏合并)' }
          });
          continue;
        }
        const rowFilterPolicies = discoverMatchingPolicies('row_filter', { text: full, sectionNumber: Number(s), cellCount: (r.cells || []).length }, activeL1Policies);
        const migratedPol = rowFilterPolicies.find((p) => UNIVERSAL_OPERATORS[p.op]?.({ text: full }, p.params)?.action === 'MIGRATE');
        if (migratedPol) {
          const migRes = UNIVERSAL_OPERATORS[migratedPol.op]({ text: full }, migratedPol.params);
          items.push({ rowIndex: r.rowIndex, role: migRes.role, bold: false, textCn: full, note: migRes.note });
          continue;
        }
        if (!full) {
          continue;
        }
        const nonEmptyCells3 = (r.cells || []).map((c) => (c.text || '').trim()).filter(Boolean);
        if (nonEmptyCells3.length === 1 && (r.cells || []).length >= 3 && (!compHeaderExclRe || !compHeaderExclRe.test(full))) {
          const c0 = nonEmptyCells3[0];
          const seqInfo = parseSeqLabel(c0);
          if (seqInfo.isSeq || /[：:]$/.test(c0)) {
            const lblEnBase = translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''), activePackRoot);
            const defaultLblEn = seqInfo.seq ? `${seqInfo.seq} ${lblEnBase}:` : `${lblEnBase}:`;
            items.push({
              rowIndex: r.rowIndex,
              role: seqInfo.isSeq ? 'SEQ_LABEL' : 'SUB_LABEL',
              seq: seqInfo.seq,
              labelCn: seqInfo.label,
              valueCn: '',
              labelEn: resolveEn(seqInfo.label, defaultLblEn, `S3:R${r.rowIndex}:L`),
              valueEn: '',
              boldLabel: true,
              boldValue: false,
              indentDxa: seqInfo.indentDxa,
              placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
            });
            continue;
          }
        }
        const compHdrMatchRe = activePackRoot.sourceExtractionRules?.multiColTableHeaderPattern
          ? new RegExp(activePackRoot.sourceExtractionRules.multiColTableHeaderPattern, 'i')
          : null;
        if ((r.cells || []).length >= 3 && compHdrMatchRe && compHdrMatchRe.test(full)) {
          const rawHdrCells = r.cells.map(c => c.text.trim());
          const defaultEnHdrs = Array.isArray(activePackRoot.defaultComponentTableHeadersEn)
            ? activePackRoot.defaultComponentTableHeadersEn
            : rawHdrCells.map((c) => translateChemicalTerm(c, activePackRoot));
          items.push({
            rowIndex: r.rowIndex,
            role: 'TABLE_HEADER',
            bold: true,
            cellsCn: isEnSource ? rawHdrCells.map((c, ci) => resolveCn(c, '', `S${s}:R${r.rowIndex}:C${ci}`)) : rawHdrCells,
            cellsEn: isEnSource ? rawHdrCells : defaultEnHdrs,
            placement: { gridType: '3_COL_TABLE', colSpan: 1, targetCols: rawHdrCells.map((_, ci) => ci) }
          });
          continue;
        }
        if ((r.cells || []).length >= 3) {
          const rawCells3 = (r.cells || []).map((c) => (c.text || '').trim());
          const expandedRows = splitParallelMultilineCells(rawCells3);
          const rowCount = expandedRows.length;
          for (let k = 0; k < rowCount; k++) {
            const atomicCells = expandedRows[k];
            const subRowIdx = rowCount === 1 ? r.rowIndex : `${r.rowIndex}.${k + 1}`;
            const targetCols = atomicCells.map((_, ci) => ci);
            items.push({
              rowIndex: subRowIdx,
              role: 'COMPONENT_ROW',
              bold: false,
              cellsCn: isEnSource
                ? atomicCells.map((cell, ci) => resolveCn(cell, '', `S${s}:R${subRowIdx}:C${ci}`))
                : atomicCells,
              cellsEn: isEnSource
                ? atomicCells
                : atomicCells.map((cell, ci) => resolveEn(cell, translateChemicalTerm(cell), `S${s}:R${subRowIdx}:C${ci}`)),
              placement: { gridType: '3_COL_TABLE', colSpan: 1, targetCols }
            });
          }
          continue;
        }
        const c0 = r.cells?.[0]?.text?.trim() || '';
        const c1 = r.cells?.[1]?.text?.trim() || '';
        const seqInfo = parseSeqLabel(c0);
        const lblEn = seqInfo.seq ? `${seqInfo.seq} ${translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''))}:` : translateChemicalTerm(seqInfo.label);
        items.push({
          rowIndex: r.rowIndex,
          role: seqInfo.isSeq ? 'SEQ_LABEL' : 'SUB_LABEL',
          seq: seqInfo.seq,
          labelCn: seqInfo.label,
          valueCn: c1,
          labelEn: resolveEn(seqInfo.label, lblEn, `S3:R${r.rowIndex}:L`),
          valueEn: resolveEn(c1, c1 ? translateChemicalTerm(c1) : '', `S3:R${r.rowIndex}:V`),
          boldLabel: true,
          boldValue: false,
          indentDxa: seqInfo.indentDxa,
          placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
        });
      }
    } else if ((l1Policy?.toxicologyParadigmRules || activePackRoot.toxicologyParadigmRules) && rows.slice(1).every(r => (r.cells || []).length === 1) && allRawLinesForSection.some(l => l && new RegExp((l1Policy?.toxicologyParadigmRules || activePackRoot.toxicologyParadigmRules).endpointPattern, 'i').test(l))) {
      // 段落流范式动态判定：消费领域包 / L1 策略注入的 toxicologyParadigmRules，零章节号与零内置字面量
      const toxRules = l1Policy?.toxicologyParadigmRules || activePackRoot.toxicologyParadigmRules || null;
      const semanticOverrides = options?.semanticOverrides || {};
      const normalizeS11EndpointLabel = (rawEndpoint) => {
        const strippedKey = String(rawEndpoint || '').replace(/^\d+\.\d+[\s\t]*/, '').replace(/[：:]+$/, '').trim();
        const ov = semanticOverrides[strippedKey] || semanticOverrides[rawEndpoint] || null;
        return normalizeParentChildLabel(rawEndpoint, ov);
      };
      const S11_ENDPOINT_RE = toxRules?.endpointPattern ? new RegExp(toxRules.endpointPattern, 'i') : null;
      const S11_SUB_LINE_RE = toxRules?.subLinePattern ? new RegExp(toxRules.subLinePattern, 'i') : null;
      const S11_INTRO_RE = toxRules?.introPattern ? new RegExp(toxRules.introPattern, 'i') : null;
      const S11_DROP_HEADING_RE = toxRules?.dropHeadingPattern ? new RegExp(toxRules.dropHeadingPattern, 'i') : null;
      const S11_PARADIGM1_HINT_RE = toxRules?.paradigm1HintPattern ? new RegExp(toxRules.paradigm1HintPattern, 'i') : null;
      const S11_SUB_EXCLUDE_RE = toxRules?.substanceExcludePattern ? new RegExp(toxRules.substanceExcludePattern, 'i') : null;
      const S11_COMP_EXCLUDE_RE = toxRules?.componentHeaderExcludePattern ? new RegExp(toxRules.componentHeaderExcludePattern, 'i') : null;
      const stripIntroRes = (toxRules?.stripIntroPatterns || []).map((pat) => new RegExp(pat, 'i'));

      const parsedBlocks = [];
      let curBlock = null;
      const introLines = [];
      const allRawLines11 = [];
      for (const r of rows.slice(1)) {
        const txt = (r.cells || []).map(c => c.text || '').join('\n').trim();
        if (!txt) continue;
        txt.split(/\r?\n/).map(l => l.trim()).forEach(l => allRawLines11.push(l));
      }
      const isSingleColSource11 = rows.slice(1).every(r => (r.cells || []).length === 1);
      if (S11_ENDPOINT_RE && isSingleColSource11 && allRawLines11.some(l => l && S11_ENDPOINT_RE.test(l))) {
        for (const line of allRawLines11) {
          if (!line) {
            if (curBlock && curBlock.bodyLines.length > 0 && curBlock.bodyLines[curBlock.bodyLines.length - 1] !== '') {
              curBlock.bodyLines.push('');
            }
            continue;
          }
          if (S11_INTRO_RE && S11_INTRO_RE.test(line)) {
            introLines.push(line);
            continue;
          }
          if (S11_DROP_HEADING_RE && S11_DROP_HEADING_RE.test(line)) {
            continue;
          }
          if (S11_ENDPOINT_RE.test(line)) {
            while (curBlock && curBlock.bodyLines.length > 0 && curBlock.bodyLines[curBlock.bodyLines.length - 1] === '') {
              curBlock.bodyLines.pop();
            }
            curBlock = { endpoint: line, bodyLines: [], substances: new Set() };
            parsedBlocks.push(curBlock);
          } else if (curBlock) {
            curBlock.bodyLines.push(line);
            if ((!S11_SUB_LINE_RE || !S11_SUB_LINE_RE.test(line)) && (!S11_SUB_EXCLUDE_RE || !S11_SUB_EXCLUDE_RE.test(line)) && !/[。.;；]$/.test(line)) {
              curBlock.substances.add(line);
            }
          } else {
            introLines.push(line);
          }
        }
        if (curBlock) {
          while (curBlock.bodyLines.length > 0 && curBlock.bodyLines[curBlock.bodyLines.length - 1] === '') {
            curBlock.bodyLines.pop();
          }
        }
      }
      const hasMultiSubstanceBlock = parsedBlocks.some(b => b.substances.size >= 2);
      const isParadigm1 = (parsedBlocks.length === 0 && (
        context1.toxicology?.paradigm === 'PARADIGM_1_FULL_WIDTH_MERGED' ||
        (S11_PARADIGM1_HINT_RE && rows.filter(r => r.rowIndex >= 1).some(r => (r.cells || []).length === 1 && S11_PARADIGM1_HINT_RE.test(r.cells[0]?.text || '')))
      )) || hasMultiSubstanceBlock;

      items.push({
        rowIndex: 0,
        role: 'SECTION_HEADER',
        bold: true,
        textCn: rawSec.title || '',
        textEn: resolveEn(rawSec.title, STANDARD_SECTION_TITLE_EN[11], 'S11:R0'),
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
      });
      if (parsedBlocks.length > 0 && !hasMultiSubstanceBlock) {
        if (introLines.length > 0) {
          const introCn = introLines.join('\n');
          items.push({
            rowIndex: 1,
            role: 'EXPLANATION',
            boldLabel: false,
            textCn: introCn,
            textEn: resolveEn(introCn, introLines.map(l => translateChemicalTerm(l)).join('\n'), 'S11:INTRO'),
            placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
          });
        }
        parsedBlocks.forEach((blk, bIdx) => {
          const seqNum = `11.${bIdx + 1}`;
          const normLbl = normalizeS11EndpointLabel(blk.endpoint);
          const valCn = blk.bodyLines.join('\n');
          const valEn = blk.bodyLines.map(l => l ? resolveEn(l, translateChemicalTerm(l), `S11:B${bIdx}:${l.slice(0, 12)}`) : '').join('\n');
          const lblEnClean = translateChemicalTerm(normLbl.replace(/[：:]+$/, ''));
          const lblEn = normLbl.endsWith('：') ? `${seqNum} ${lblEnClean}:` : `${seqNum} ${lblEnClean}`;
          items.push({
            rowIndex: 2 + bIdx,
            role: 'SEQ_LABEL',
            seq: seqNum,
            labelCn: `${seqNum} ${normLbl}`,
            valueCn: valCn,
            labelEn: resolveEn(normLbl, lblEn, `S11:B${bIdx}:L`),
            valueEn: valEn,
            boldLabel: true,
            boldValue: false,
            indentDxa: Number(effectiveTopology?.typographyProfile?.docMultiColTabDxa || 0),
            placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
          });
        });
      } else if (isParadigm1) {
        if (toxRules?.noProductStudiesCn) {
          items.push({
            rowIndex: 1,
            role: 'EXPLANATION',
            bold: false,
            textCn: toxRules.noProductStudiesCn,
            textEn: resolveEn(toxRules.noProductStudiesCn, toxRules.noProductStudiesEn || '', 'S11:R1'),
            placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
          });
        }

        const rawDetailLines = [];
        for (const r of rows.slice(1)) {
          const txt = (r.cells || []).map(c => c.text || '').join('\n').trim();
          if (!txt) continue;
          txt.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(rawLine => {
            let line = rawLine;
            for (const sRe of stripIntroRes) line = line.replace(sRe, '');
            line = line.trim();
            if (!line || (S11_INTRO_RE && S11_INTRO_RE.test(line))) return;
            rawDetailLines.push(line);
          });
        }
        const s11OutlinePolicy = options?.outlinePolicy || userGov?.policy?.outlineAlignment || {};
        const normalizedDetailLines = normalizeOutlineLines(rawDetailLines, {
          ...s11OutlinePolicy,
          foldSingleValueGroup: false
        });
        const detailLines = normalizedDetailLines.map((line, idx) => {
          const isComp = !S11_COMP_EXCLUDE_RE || !S11_COMP_EXCLUDE_RE.test(line);
          return {
            lineIndex: idx + 1,
            role: isComp ? 'COMPONENT_HEADER' : 'ENDPOINT_KV',
            boldLabel: true,
            boldValue: false,
            textCn: line,
            textEn: resolveEn(line, translateChemicalTerm(line), `S11:L${idx + 1}`)
          };
        });
        if (detailLines.length > 0) {
          if (toxRules?.ingredientDataIntroCn) {
            items.push({
              rowIndex: 2,
              role: 'EXPLANATION',
              bold: false,
              textCn: toxRules.ingredientDataIntroCn,
              textEn: resolveEn(toxRules.ingredientDataIntroCn, toxRules.ingredientDataIntroEn || '', 'S11:R2'),
              placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
            });
          }
          items.push({
            rowIndex: 3,
            role: 'FULL_WIDTH_STRUCTURED',
            paradigm: 'PARADIGM_1_FULL_WIDTH_MERGED',
            placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' },
            lines: detailLines
          });
          editorOps.push({ op: 'renderFullWidthRow', sectionNumber: s, paradigm: 'PARADIGM_1_FULL_WIDTH_MERGED' });
        }
      } else {
        let s11SeqIdx = 1;
        const emptyMarkerSet = new Set(
          (Array.isArray(activePackRoot.emptyValueMarkers) ? activePackRoot.emptyValueMarkers : [])
            .map((m) => String(m).toLowerCase().replace(/[。.!]+$/, ''))
        );
        const isEmptyPlaceholder = (str) => emptyMarkerSet.has(String(str || '').trim().toLowerCase().replace(/[。.!]+$/, ''));
        for (const r of rows.slice(1)) {
          const c0 = r.cells?.[0]?.text?.trim() || '';
          const c1 = r.cells?.[r.cells.length - 1]?.text?.trim() || '';
          if (!c0 && !c1) {
            continue;
          }
          if (S11_DROP_HEADING_RE && (S11_DROP_HEADING_RE.test(c0) || S11_DROP_HEADING_RE.test(c1))) {
            continue;
          }
          const seqInfo = parseSeqLabel(c0);
          const isSingle = (r.cells || []).length === 1 || (!c0 && c1) || (Boolean(c0) && !c1 && !seqInfo.isSeq);
          if (isSingle) {
            const txt = c0 || c1;
            const prevItem = items[items.length - 1];
            if (
              prevItem &&
              (prevItem.role === 'SEQ_LABEL' || prevItem.role === 'SUB_LABEL') &&
              isEmptyPlaceholder(txt) &&
              isEmptyPlaceholder(prevItem.valueCn)
            ) {
              continue;
            }
            items.push({
              rowIndex: r.rowIndex,
              role: 'EXPLANATION',
              seq: null,
              labelCn: '',
              valueCn: txt,
              textCn: txt,
              textEn: resolveEn(txt, translateChemicalTerm(txt), `S${s}:R${r.rowIndex}`),
              boldLabel: false,
              boldValue: false,
              indentDxa: 0,
              placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
            });
          } else {
            const isEndpoint = seqInfo.isSeq || S11_ENDPOINT_RE.test(seqInfo.label);
            const seqNum = isEndpoint ? `${s}.${s11SeqIdx++}` : null;
            const normLbl = isEndpoint ? normalizeS11EndpointLabel(seqInfo.label) : seqInfo.label;
            const lblEnBase = translateChemicalTerm(normLbl.replace(/[：:]+$/, ''));
            const lblEn = seqNum
              ? (normLbl.endsWith('：') ? `${seqNum} ${lblEnBase}:` : `${seqNum} ${lblEnBase}`)
              : lblEnBase;
            const dynSeqIndent = seqNum
              ? (effectiveTopology?.typographyProfile?.docMultiColTabDxa || seqInfo.indentDxa || null)
              : seqInfo.indentDxa;
            items.push({
              rowIndex: r.rowIndex,
              role: seqNum ? 'SEQ_LABEL' : 'SUB_LABEL',
              seq: seqNum,
              labelCn: seqNum ? `${seqNum} ${normLbl}` : normLbl,
              valueCn: c1,
              labelEn: resolveEn(normLbl, lblEn, `S${s}:R${r.rowIndex}:L`),
              valueEn: resolveEn(c1, translateChemicalTerm(c1), `S${s}:R${r.rowIndex}:V`),
              boldLabel: true,
              boldValue: false,
              indentDxa: dynSeqIndent,
              placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
            });
          }
        }
      }
    } else {
      // 其余标准章节 (S1, S4~S10, S12~S16): 精确纠正 Context 1 的误分类
      const activePack = activePackRoot;
      const STANDARD_LABEL_EN = activePack.standardLabelsEn || {};
      const translateLineEn = (cnStr) => {
        if (!cnStr) return '';
        if (isEnSource && !/[\u4e00-\u9fff]/.test(String(cnStr))) {
          return sanitizeDegreeAndPunctuation(cnStr, unitFmtOptsEn);
        }
        let t = sanitizeDegreeAndPunctuation(cnStr, unitFmtOptsCn);
        t = translateChemicalTerm(t, activePack);
        for (const pRule of (activePack.phraseReplaceRules || [])) {
          if (!pRule?.pattern || pRule.replacement === undefined) continue;
          try {
            t = t.replace(new RegExp(pRule.pattern, pRule.flags || 'g'), pRule.replacement);
          } catch (patErr) {
            console.warn(`[context-governor] invalid phraseReplaceRules pattern "${pRule.pattern}":`, patErr?.message || patErr);
          }
        }
        for (const fRule of (activePack.postPhraseFormatRules || [])) {
          if (!fRule?.pattern || fRule.replacement === undefined) continue;
          try {
            t = t.replace(new RegExp(fRule.pattern, fRule.flags || 'gi'), (...args) => {
              let out = String(fRule.replacement);
              for (let gi = 1; gi <= 4; gi++) {
                if (typeof args[gi] === 'string') {
                  const val = fRule.normalizeDash ? args[gi].replace(/[－−–]/g, '-') : args[gi];
                  out = out.replace(new RegExp(`\\$${gi}`, 'g'), val);
                }
              }
              return out;
            });
          } catch (fmtErr) {
            console.warn('[context-governor] postPhraseFormatRules error:', fmtErr?.message || fmtErr);
          }
        }
        t = t.replace(/^(\d+(?:\s*[-–]\s*\d+)?\s*\([^)]+\))\.$/, '$1');
        return sanitizeDegreeAndPunctuation(t, unitFmtOptsEn);
      };

      for (const r of rows) {
        let c0 = r.cells?.[0]?.text?.trim() || '';
        if (c0.includes('\t')) {
          const beforeTab = c0.split('\t')[0].trim();
          if (matchGovRule(beforeTab, govRules.parentHeaderPatterns) || matchGovRule(beforeTab, l1Policy?.subLabelPatterns)) {
            c0 = beforeTab;
          }
        }
        const c1 = r.cells?.[1]?.text?.trim() || '';
        if (r.rowIndex === 0) {
          const hdrCn = c0 || rawSec.title;
          items.push({
            rowIndex: 0,
            role: 'SECTION_HEADER',
            bold: true,
            textCn: hdrCn,
            textEn: resolveEn(hdrCn, STANDARD_SECTION_TITLE_EN[s] || translateLineEn(hdrCn), `S${s}:R0`),
            placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
          });
          continue;
        }
        if (!c0 && !c1 && (r.cells || []).every(c => !(c.text || '').trim())) continue;
        if (r._consumedByPrev) continue;
        const cellCount = (r.cells || []).length;
        if (cellCount >= 3) {
          const rawCells = (r.cells || []).map(c => (c.text || '').trim());
          const fullRow = rawCells.join(' | ');
          const looksLikeData = /\b\d{2,7}-\d{2}-\d\b/.test(fullRow)
            || rawCells.slice(1).some((t) => /^\s*(?:[<>≤≥~～]|\d+(?:\.\d+)?)\s*(?:[%~～\-–]|ppm|mg|g|kg|ml|L|$)/i.test(t));
          const oelHdrRe = activePackRoot.sourceExtractionRules?.oelHeaderPattern
            ? new RegExp(activePackRoot.sourceExtractionRules.oelHeaderPattern, 'i')
            : null;
          const isHdr = !looksLikeData && (oelHdrRe ? oelHdrRe.test(fullRow) : false);
          const expandedRows = isHdr ? [rawCells] : splitParallelMultilineCells(rawCells);
          expandedRows.forEach((rowCells, k) => {
            const subRowIdx = expandedRows.length === 1 ? r.rowIndex : `${r.rowIndex}.${k + 1}`;
            items.push({
              rowIndex: subRowIdx,
              role: isHdr ? 'TABLE_HEADER' : 'MULTI_COL_DATA',
              bold: isHdr,
              cellsCn: isEnSource ? rowCells.map((cell, ci) => resolveCn(cell, '', `S${s}:R${subRowIdx}:C${ci}`)) : rowCells,
              cellsEn: isEnSource ? rowCells : rowCells.map((cell, ci) => resolveEn(cell, translateLineEn(cell), `S${s}:R${subRowIdx}:C${ci}`)),
              placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols: rowCells.map((_, ci) => ci) }
            });
          });
          continue;
        }
        if (cellCount === 1) {
          const rowTransformPolicies = discoverMatchingPolicies(
            'row_transform',
            { cellCount, hasMultiCol: false, sectionNumber: Number(s), text: c0, rowIndex: r.rowIndex },
            activeL1Policies
          );
          let transformed = false;
          for (const pol of rowTransformPolicies) {
            const res = UNIVERSAL_OPERATORS[pol.op]?.(
              { cellCount, text: c0, rowIndex: r.rowIndex },
              pol.params,
              effectiveTopology,
              {
                translateFn: translateLineEn,
                sanitizeFn: (str, uo) => sanitizeDegreeAndPunctuation(str, uo || unitFmtOpts),
                resolveEnFn: resolveEn,
                resolveCnFn: resolveCn,
                translateChannelFn: (tgtLang, txt, hint, fallback) => {
                  const ch = String(tgtLang || '').toLowerCase();
                  if (ch === 'zh' || ch === 'cn') {
                    return resolveCn(txt, (fallback && fallback !== txt) ? fallback : '', hint);
                  }
                  return resolveEn(txt, (fallback && fallback !== txt) ? fallback : translateLineEn(txt), hint);
                },
                sourceLanguage,
                unitFmtOpts
              }
            );
            if (res?.action === 'REPLACED_WITH_ITEMS' && Array.isArray(res.items)) {
              items.push(...res.items);
              transformed = true;
              break;
            }
          }
          if (transformed) continue;
          const seqInfo = parseSeqLabel(c0);
          // 通用单列伪 KV 拆解：当双列 KV 语境中出现单列 "短标签：\n正文" 时，拆解升格为标准 2_COL_KV
          const rawC0Lines = c0.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
          const hasTwoColKvSibling = rows.some(sr => (sr.cells || []).length >= 2 && (sr.cells?.[1]?.text || '').trim().length > 0);
          if (hasTwoColKvSibling && rawC0Lines.length >= 2 && /^[^：:\n]{1,24}[：:]$/.test(rawC0Lines[0]) && !/^(?:https?|ftp):$/i.test(rawC0Lines[0])) {
            const headInfo = parseSeqLabel(rawC0Lines[0]);
            const valCn = sanitizeDegreeAndPunctuation(rawC0Lines.slice(1).join('\n'), unitFmtOpts);
            const lblEnBase = STANDARD_LABEL_EN[headInfo.cleanKey] || translateChemicalTerm(headInfo.label.replace(/[：:]/g, ''));
            const defaultLblEn = headInfo.seq ? `${headInfo.seq} ${lblEnBase}:` : `${lblEnBase}:`;
            items.push({
              rowIndex: r.rowIndex,
              role: headInfo.isSeq ? 'SEQ_LABEL' : 'SUB_LABEL',
              seq: headInfo.seq,
              labelCn: headInfo.label,
              cleanKey: headInfo.cleanKey,
              valueCn: valCn,
              labelEn: resolveEn(headInfo.label, defaultLblEn, `S${s}:R${r.rowIndex}:L`),
              valueEn: resolveEn(valCn, translateLineEn(valCn), `S${s}:R${r.rowIndex}:V`),
              boldLabel: true,
              boldValue: false,
              indentDxa: headInfo.indentDxa,
              placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
            });
            continue;
          }
          const isBoldLabel = r.cells?.[0]?.typography?.isBold === true
            || matchGovRule(seqInfo.label, govRules.boldLabelPatterns)
            || matchGovRule(seqInfo.label, l1Policy?.subLabelPatterns);
          if (isBoldLabel || seqInfo.isSeq) {
            const nextRow = rows.find(nr => nr.rowIndex === r.rowIndex + 1);
            const nextText = (nextRow?.cells || []).map(c => (c.text || '').trim()).filter(Boolean).join(' ');
            if (nextRow && (nextRow.cells || []).length === 1 && matchGovRule(nextText, govRules.emptyHeaderMergeValuePatterns)) {
              const valCn = sanitizeDegreeAndPunctuation(nextText, unitFmtOpts);
              const lblEnBase = STANDARD_LABEL_EN[seqInfo.cleanKey] || translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''));
              const defaultLblEn = seqInfo.seq ? `${seqInfo.seq} ${lblEnBase}:` : `${lblEnBase}:`;
              items.push({
                rowIndex: r.rowIndex,
                role: seqInfo.isSeq ? 'SEQ_LABEL' : 'SUB_LABEL',
                seq: seqInfo.seq,
                labelCn: seqInfo.label,
                cleanKey: seqInfo.cleanKey,
                valueCn: valCn,
                labelEn: resolveEn(seqInfo.label, defaultLblEn, `S${s}:R${r.rowIndex}:L`),
                valueEn: resolveEn(valCn, translateLineEn(valCn), `S${s}:R${r.rowIndex}:V`),
                boldLabel: true,
                boldValue: false,
                indentDxa: seqInfo.indentDxa,
                placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
              });
              nextRow._consumedByPrev = true;
              continue;
            }
          }
          const isRegItem = matchGovRule(c0, govRules.regItemPatterns);
          const valCn = isBoldLabel || seqInfo.isSeq ? '' : sanitizeDegreeAndPunctuation(c0, unitFmtOpts);
          const resolvedEnText = resolveEn(c0, translateLineEn(c0), `S${s}:R${r.rowIndex}`);
          const lblEnBase = STANDARD_LABEL_EN[seqInfo.cleanKey] || translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''));
          const defaultLblEn = seqInfo.seq ? `${seqInfo.seq} ${lblEnBase}:` : `${lblEnBase}:`;
          items.push({
            rowIndex: r.rowIndex,
            role: seqInfo.isSeq ? 'SEQ_LABEL' : (isBoldLabel ? 'SUB_LABEL' : (isRegItem ? 'REGULATION_ITEM' : 'EXPLANATION')),
            seq: seqInfo.seq,
            labelCn: isBoldLabel || seqInfo.isSeq ? seqInfo.label : '—',
            cleanKey: seqInfo.cleanKey,
            labelEn: isBoldLabel || seqInfo.isSeq ? resolveEn(seqInfo.label, defaultLblEn, `S${s}:R${r.rowIndex}:L`) : '—',
            valueCn: valCn,
            valueEn: isBoldLabel || seqInfo.isSeq ? '' : resolvedEnText,
            textCn: c0,
            textEn: resolvedEnText,
            boldLabel: Boolean(isBoldLabel || seqInfo.isSeq),
            boldValue: false,
            indentDxa: seqInfo.isSeq ? seqInfo.indentDxa : 0,
            placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
          });
        } else if (!c0 && c1) {
          const valCn = sanitizeDegreeAndPunctuation(c1, unitFmtOpts);
          const prevItem = items[items.length - 1];
          const disableContMerge = Boolean(l1Policy?.sections?.[s]?.disableContinuationMerge || effectiveTopology?.sections?.[s]?.disableContinuationMerge);
          if (!disableContMerge && prevItem && prevItem.role === 'SEQ_LABEL' && prevItem.placement?.gridType === '2_COL_KV' && (prevItem.valueCn || '').trim()) {
            const valEnPart = resolveEn(valCn, translateLineEn(valCn), `S${s}:R${r.rowIndex}`);
            prevItem.valueCn = prevItem.valueCn ? `${prevItem.valueCn}\n${valCn}` : valCn;
            prevItem.valueEn = prevItem.valueEn ? `${prevItem.valueEn}\n${valEnPart}` : valEnPart;
            continue;
          }
          items.push({
            rowIndex: r.rowIndex,
            role: 'EXPLANATION',
            seq: null,
            labelCn: '—',
            valueCn: valCn,
            textCn: valCn,
            textEn: resolveEn(valCn, translateLineEn(valCn), `S${s}:R${r.rowIndex}`),
            boldLabel: false,
            boldValue: false,
            indentDxa: 0,
            placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
          });
        } else {
          // @FIX_TAG(2026-11-23/context-governor/FIX-SPACE-PACKED-KV): 通用多行打包 KV 拆分：兼容右值被压成单行空格分隔（如 "无数据 65℃"）及含无序号子标签（如 S14 附加信息：）的多行打包格
          const c0Lines = c0.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
          let c1Lines = c1.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
          const seqC0Count = c0Lines.filter(l => /^\d+\.\d+/.test(l)).length;
          if (c0Lines.length > 1 && seqC0Count === c0Lines.length && c1Lines.length === 1) {
            const spaceTokens = c1Lines[0].match(/\S+/g) || [];
            if (spaceTokens.length === c0Lines.length) c1Lines = spaceTokens;
          }
          let kvPairs = [{ rawLbl: c0, rawVal: c1 }];
          if (c0Lines.length > 1 && seqC0Count >= 2) {
            if (c0Lines.length === c1Lines.length) {
              kvPairs = c0Lines.map((l, idx) => ({ rawLbl: l, rawVal: c1Lines[idx] }));
            } else if (c1Lines.length > c0Lines.length) {
              // 若某无序号说明标签（如"附加信息："）对应多行右值，将其前后固定序号行首尾对齐后合并中间多行右值
              const extraIdx = c0Lines.findIndex(l => !/^\d+\.\d+/.test(l) && /[：:]$/.test(l));
              if (extraIdx > 0) {
                const tailCount = c0Lines.length - 1 - extraIdx;
                const headVals = c1Lines.slice(0, extraIdx);
                const midVal = c1Lines.slice(extraIdx, c1Lines.length - tailCount).join('\n');
                const tailVals = tailCount > 0 ? c1Lines.slice(c1Lines.length - tailCount) : [];
                const alignedVals = [...headVals, midVal, ...tailVals];
                if (alignedVals.length === c0Lines.length) {
                  kvPairs = c0Lines.map((l, idx) => ({ rawLbl: l, rawVal: alignedVals[idx] }));
                }
              }
            }
          }

          for (const pair of kvPairs) {
            const seqInfo = parseSeqLabel(pair.rawLbl);
            let cleanValCn = sanitizeDegreeAndPunctuation(pair.rawVal, unitFmtOpts);
            const proseSections = Array.isArray(l1Policy?.prosePeriodClosingSections)
              ? l1Policy.prosePeriodClosingSections
              : (Array.isArray(activePack.prosePeriodClosingSections) ? activePack.prosePeriodClosingSections : []);
            if (proseSections.includes(s) && cleanValCn) {
              cleanValCn = cleanValCn
                .split('\n')
                .map(seg => {
                  const st = seg.trim();
                  return (/[\u4e00-\u9fa5]{6,}$/.test(st) && !/[。！？.!?:：]$/.test(st)) ? `${st}。` : st;
                })
                .join('\n');
            }
            const roleEval = governByContentRole({
              role: seqInfo.isSeq ? UNIVERSAL_CONTENT_ROLES.KV_PAIR : UNIVERSAL_CONTENT_ROLES.SUB_LABEL_KV,
              label: seqInfo.label,
              value: cleanValCn,
              emptyMarkers: activePack.emptyValueMarkers || null
            });
            if (roleEval.isPrunableEmpty) {
              emptyDecisions.push({ section: s, rowIndex: r.rowIndex, label: seqInfo.label, value: cleanValCn });
            }
            const shouldAppendModel = Boolean(
              userGov.policy?.appendModelToProductName ?? activePack.defaultPolicyFlags?.appendModelToProductName
            );
            const kvEnrichPolicies = discoverMatchingPolicies(
              'kv_enrich',
              { cleanKey: seqInfo.cleanKey, value: cleanValCn, sectionNumber: Number(s), cellCount },
              activeL1Policies,
              { policyFlags: { appendModelToProductName: shouldAppendModel }, modelCode }
            );
            let appendedModel = false;
            for (const pol of kvEnrichPolicies) {
              const res = UNIVERSAL_OPERATORS[pol.op]?.(
                { cleanKey: seqInfo.cleanKey, value: cleanValCn },
                pol.params,
                effectiveTopology,
                { modelCode }
              );
              if (res?.action === 'UPDATED') {
                cleanValCn = res.value;
                appendedModel = true;
              }
            }
            const condMatch = cleanValCn.match(/^(.*?)\s*[（(]([^()（）]+)[）)]\s*$/);
            const lblEnBase = STANDARD_LABEL_EN[seqInfo.cleanKey] || translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''), activePack);
            const hasTempUnitSuffix = /\/[℃°]C?/i.test(seqInfo.label);
            const lblEnWithUnit = (hasTempUnitSuffix && !/[℃°]C?/i.test(lblEnBase))
              ? `${lblEnBase.replace(/[:：]$/, '')}/°C`
              : lblEnBase;
            const defaultLblEn = seqInfo.seq ? `${seqInfo.seq} ${lblEnWithUnit}:` : `${lblEnWithUnit}:`;
            let defaultValEn = translateLineEn(cleanValCn);
            if (appendedModel && modelCode && !defaultValEn.toUpperCase().includes(modelCode.toUpperCase())) {
              const baseCn = cleanValCn.replace(new RegExp(`\\s*${modelCode.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}$`, 'i'), '').trim();
              const baseEn = translateLineEn(baseCn);
              defaultValEn = `${baseEn} ${modelCode}`.trim();
            }
            items.push({
              rowIndex: r.rowIndex,
              role: seqInfo.isSeq ? 'SEQ_LABEL' : 'SUB_LABEL',
              seq: seqInfo.seq,
              labelCn: seqInfo.label,
              cleanKey: seqInfo.cleanKey,
              valueCn: cleanValCn,
              valuePure: condMatch ? condMatch[1].trim() : cleanValCn,
              conditionCn: condMatch ? condMatch[2].trim() : null,
              labelEn: resolveEn(seqInfo.label, defaultLblEn, `S${s}:R${r.rowIndex}:L`),
              valueEn: resolveEn(cleanValCn, defaultValEn, `S${s}:R${r.rowIndex}:V`),
              boldLabel: true,
              boldValue: false,
              indentDxa: seqInfo.indentDxa,
              placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
            });
          }
        }
      }
      const postSectionPolicies = discoverMatchingPolicies('post_section_items', { items, sectionNumber: Number(s) }, activeL1Policies);
      for (const pol of postSectionPolicies) {
        const res = UNIVERSAL_OPERATORS[pol.op]?.(
          { items },
          pol.params,
          effectiveTopology,
          { translateFn: translateLineEn, sourceLanguage }
        );
        if (res?.action === 'UPDATED' && Array.isArray(res.items)) {
          items.length = 0;
          items.push(...res.items);
        }
      }
      if (items.some((it) => it.role === 'SEQ_LABEL') && (effectiveTopology?.sections?.[s]?.hasSequencedKv ?? true)) {
        editorOps.push({
          op: 'formatLaserTabs',
          sectionNumber: s,
          rulerDxa: effectiveTopology?.typographyProfile?.docMultiColTabDxa || null
        });
      }
    }

    // 通用同节重复/逆序序号自动顺延修正（如 S9 9.20/9.20 -> 9.20/9.21/9.22/9.23）
    const seenSeqInSec = new Set();
    let expectedMinor = null;
    for (const it of items) {
      if (!it?.seq) continue;
      const seqM = String(it.seq).match(/^(\d+)\.(\d+)$/);
      if (!seqM || Number(seqM[1]) !== s) continue;
      let minor = Number(seqM[2]);
      if (seenSeqInSec.has(it.seq) || (expectedMinor !== null && minor < expectedMinor)) {
        minor = expectedMinor;
        const nextSeq = `${s}.${minor}`;
        it.seq = nextSeq;
        if (it.labelEn && /^\d+\.\d+\s*/.test(it.labelEn)) {
          it.labelEn = it.labelEn.replace(/^\d+\.\d+\s*/, `${nextSeq} `);
        }
        if (it.textEn && /^\d+\.\d+\s*/.test(it.textEn)) {
          it.textEn = it.textEn.replace(/^\d+\.\d+\s*/, `${nextSeq} `);
        }
      }
      seenSeqInSec.add(it.seq);
      expectedMinor = minor + 1;
    }

    annotatedSections[s] = {
      sectionNumber: s,
      title: rawSec.title,
      itemsCount: items.length,
      items
    };
  }

  // Context 2 输入规范全局文本归一化管道 (REQ-C2-01, REQ-C2-02)
  const normalizeCnText = (str) => {
    if (!str || typeof str !== 'string') return str;
    return sanitizeUniversalDegreeAndPunctuation(str, { ...unitFmtOptsCn, structuralCleanup: false });
  };
  const normalizeEnText = (str) => {
    if (!str || typeof str !== 'string') return str;
    return healEnSpacing(str
      .replace(/：/g, ':')
      .replace(/（/g, ' (')
      .replace(/）/g, ')')
      .replace(/[ \t]{2,}/g, ' ')
      .trim());
  };

  const hasCJK = (v) => /[\u4e00-\u9fff]/.test(String(v || ''));

  // 英文源稿统一反向映射 *Cn 槽位（仅对尚未含中文的 *Cn 走 resolveCn，保持 *En 100% 原汁原味）
  if (isEnSource) {
    for (const s of sectionNumbers) {
      for (const item of annotatedSections[s]?.items || []) {
        if (item.role === 'MIGRATED_TO_S2') continue;
        if (item.role === 'FULL_WIDTH_STRUCTURED') continue;
        if (Array.isArray(item.cellsEn) && Array.isArray(item.cellsCn)) {
          item.cellsCn = item.cellsCn.map((c, ci) =>
            (c && !hasCJK(c)) ? resolveCn(item.cellsEn[ci] || c, '', `S${s}:R${item.rowIndex}:C${ci}`) : c
          );
          continue;
        }
        if (item.labelCn && item.labelCn !== '—' && !hasCJK(item.labelCn)) {
          item.labelCn = resolveCn(normalizeEnText(item.labelEn || item.labelCn), '', `S${s}:R${item.rowIndex}:L`);
        }
        if (item.valueCn && !hasCJK(item.valueCn)) {
          item.valueCn = resolveCn(normalizeEnText(item.valueEn || item.valueCn), '', `S${s}:R${item.rowIndex}:V`);
        }
        if (item.textCn && !hasCJK(item.textCn)) {
          item.textCn = resolveCn(normalizeEnText(item.textEn || item.textCn), '', `S${s}:R${item.rowIndex}`);
        }
      }
    }
  }

  for (const s of sectionNumbers) {
    for (const item of annotatedSections[s]?.items || []) {
      if (item.labelCn) item.labelCn = normalizeCnText(item.labelCn);
      if (item.valueCn) item.valueCn = normalizeCnText(item.valueCn);
      if (item.textCn) item.textCn = normalizeCnText(item.textCn);
      if (item.valuePure) item.valuePure = normalizeCnText(item.valuePure);
      if (item.labelEn) item.labelEn = normalizeEnText(item.labelEn);
      if (item.valueEn) item.valueEn = normalizeEnText(item.valueEn);
      if (item.textEn) item.textEn = normalizeEnText(item.textEn);
      if (Array.isArray(item.cellsCn)) item.cellsCn = item.cellsCn.map(normalizeCnText);
      if (Array.isArray(item.cellsEn)) item.cellsEn = item.cellsEn.map(normalizeEnText);
      if (Array.isArray(item.lines)) {
        for (const sub of item.lines) {
          if (sub.labelCn) sub.labelCn = normalizeCnText(sub.labelCn);
          if (sub.valueCn) sub.valueCn = normalizeCnText(sub.valueCn);
          if (sub.textCn) sub.textCn = normalizeCnText(sub.textCn);
          if (sub.labelEn) sub.labelEn = normalizeEnText(sub.labelEn);
          if (sub.valueEn) sub.valueEn = normalizeEnText(sub.valueEn);
          if (sub.textEn) sub.textEn = normalizeEnText(sub.textEn);
        }
      }
    }
    // 通栏大纲章节子序号统一从 .1 开始（若含 s.0 概述，则顺延重排为 s.1, s.2, s.3...）
    const zeroSeqRe = new RegExp(`^${s}\\.0\\b`);
    const anySubSeqRe = new RegExp(`^${s}\\.\\d+\\b`);
    for (const item of annotatedSections[s]?.items || []) {
      if (item.role !== 'FULL_WIDTH_STRUCTURED' || !Array.isArray(item.lines)) continue;
      const hasZeroSeq = item.lines.some(sub => zeroSeqRe.test(String(sub.textCn || '').trim()));
      if (!hasZeroSeq) continue;
      let nextSub = 1;
      for (const sub of item.lines) {
        const cnTrim = String(sub.textCn || '').trim();
        if (anySubSeqRe.test(cnTrim)) {
          const newSeq = `${s}.${nextSub++}`;
          sub.textCn = cnTrim.replace(anySubSeqRe, newSeq);
          if (sub.labelCn && anySubSeqRe.test(sub.labelCn.trim())) {
            sub.labelCn = sub.labelCn.trim().replace(anySubSeqRe, newSeq);
          }
          if (sub.textEn && anySubSeqRe.test(sub.textEn.trim())) {
            sub.textEn = sub.textEn.trim().replace(anySubSeqRe, newSeq);
          }
        }
      }
    }
  }

  // 全量双向翻译完整性审计：依据源语种 (zh|en) 与目标语种对称检测缺失译文
  const targetLangs = Array.isArray(options?.targetLanguages) && options.targetLanguages.length
    ? options.targetLanguages
    : (options?.targetLang ? [options.targetLang] : ['zh', 'en']);
  const wantsEn = targetLangs.some((l) => /^en/i.test(String(l).trim()));
  const wantsZh = targetLangs.some((l) => /^(?:zh|cn)/i.test(String(l).trim()));
  const requiresTranslation = isEnSource ? wantsZh : wantsEn;

  const untranslatedItems = [];
  let totalItems = 0;
  let emptySectionsCount = 0;

  const pushReverseUntranslated = (sectionNumber, rowIndex, role, field, enSrc, curCn) => {
    if (!wantsZh) return;
    if (!isTranslatableProseForReverseZh(curCn)) return;
    untranslatedItems.push({
      sectionNumber,
      rowIndex,
      role,
      field,
      missingLang: 'zh',
      cnSource: enSrc,
      enSource: enSrc,
      currentCn: curCn,
      currentEn: enSrc
    });
  };

  for (const s of sectionNumbers) {
    const sec = annotatedSections[s];
    const secItems = sec?.items || [];
    totalItems += secItems.length;
    if (secItems.length === 0) emptySectionsCount++;

    for (const item of secItems) {
      if (item.role === 'MIGRATED_TO_S2') continue;
      if (isEnSource) {
        if (item.role === 'FULL_WIDTH_STRUCTURED') {
          for (const sub of item.lines || []) {
            pushReverseUntranslated(s, `L${sub.lineIndex}`, sub.role, 'textCn', sub.textEn || '', sub.textCn || '');
          }
        } else if (item.role === 'TABLE_HEADER' || item.role === 'MULTI_COL_DATA' || item.role === 'COMPONENT_ROW' || item.placement?.gridType === 'MULTI_COL_TABLE' || item.placement?.gridType === '3_COL_TABLE') {
          (item.cellsCn || []).forEach((cCn, ci) => {
            pushReverseUntranslated(s, item.rowIndex, item.role, `cellsCn[${ci}]`, item.cellsEn?.[ci] || '', cCn || '');
          });
        } else {
          if (item.labelCn && item.labelCn !== '—') {
            pushReverseUntranslated(s, item.rowIndex, item.role, 'labelCn', item.labelEn || '', item.labelCn);
          }
          if (item.valueCn) {
            pushReverseUntranslated(s, item.rowIndex, item.role, 'valueCn', item.valueEn || '', item.valueCn);
          }
          if (item.textCn && !item.labelCn && !item.valueCn) {
            pushReverseUntranslated(s, item.rowIndex, item.role, 'textCn', item.textEn || '', item.textCn);
          } else if (item.role === 'SECTION_HEADER' && item.textCn) {
            pushReverseUntranslated(s, item.rowIndex, item.role, 'textCn', item.textEn || '', item.textCn);
          }
        }
        continue;
      }
      if (item.role === 'FULL_WIDTH_STRUCTURED') {
        for (const sub of item.lines || []) {
          if (hasCJK(sub.textEn)) {
            untranslatedItems.push({
              sectionNumber: s,
              rowIndex: `L${sub.lineIndex}`,
              role: sub.role,
              field: 'textEn',
              cnSource: sub.textCn || `${sub.labelCn || ''}${sub.valueCn || ''}`,
              currentEn: sub.textEn
            });
          }
        }
      } else if (item.role === 'TABLE_HEADER' || item.role === 'MULTI_COL_DATA' || item.role === 'COMPONENT_ROW' || item.placement?.gridType === 'MULTI_COL_TABLE' || item.placement?.gridType === '3_COL_TABLE') {
        (item.cellsEn || []).forEach((cEn, ci) => {
          if (hasCJK(cEn)) {
            untranslatedItems.push({
              sectionNumber: s,
              rowIndex: item.rowIndex,
              role: item.role,
              field: `cellsEn[${ci}]`,
              cnSource: item.cellsCn?.[ci] || '',
              currentEn: cEn
            });
          }
        });
      } else {
        if (hasCJK(item.labelEn)) {
          untranslatedItems.push({
            sectionNumber: s,
            rowIndex: item.rowIndex,
            role: item.role,
            field: 'labelEn',
            cnSource: item.labelCn || '',
            currentEn: item.labelEn
          });
        }
        if (hasCJK(item.valueEn)) {
          untranslatedItems.push({
            sectionNumber: s,
            rowIndex: item.rowIndex,
            role: item.role,
            field: 'valueEn',
            cnSource: item.valueCn || '',
            currentEn: item.valueEn
          });
        }
        if (hasCJK(item.textEn)) {
          untranslatedItems.push({
            sectionNumber: s,
            rowIndex: item.rowIndex,
            role: item.role,
            field: 'textEn',
            cnSource: item.textCn || item.valueCn || '',
            currentEn: item.textEn
          });
        }
      }
    }
  }

  // 构建去重待译模板 + 双向数字/CAS 守恒校验
  const untranslatedTemplate = {};
  for (const u of untranslatedItems) {
    const key = String(isEnSource ? (u.enSource || u.cnSource || '') : (u.cnSource || '')).replace(/\r\n/g, '\n').trim();
    if (key && !(key in untranslatedTemplate)) {
      untranslatedTemplate[key] = '';
    }
  }

  const numericMismatches = [];
  const checkNumericConservation = (sectionNumber, rowIndex, field, cnSrc, enVal) => {
    if (isEnSource) {
      if (!wantsZh || !enVal || !cnSrc || !hasCJK(cnSrc)) return;
      const strippedEn = String(enVal).replace(/^\s*\d+(?:\.\d+)*\s*/, '');
      const nums = strippedEn.match(/\d+(?:[.-]\d+)*/g) || [];
      const normCn = String(cnSrc).replace(/[－−–]/g, '-').replace(/³/g, '3').replace(/²/g, '2').replace(/¹/g, '1');
      for (const n of nums) {
        if (!normCn.includes(n) && !normCn.includes(n.replace(/-/g, ' '))) {
          numericMismatches.push({ sectionNumber, rowIndex, field, missingNumber: n, cnSource: cnSrc, currentEn: enVal });
          break;
        }
      }
      return;
    }
    if (!cnSrc || !enVal || hasCJK(enVal)) return;
    const strippedCn = String(cnSrc).replace(/^\s*\d+(?:\.\d+)*\s*/, '');
    const nums = strippedCn.match(/\d+(?:[.-]\d+)*/g) || [];
    const normEn = String(enVal).replace(/[－−–]/g, '-').replace(/³/g, '3').replace(/²/g, '2').replace(/¹/g, '1');
    for (const n of nums) {
      if (!normEn.includes(n) && !normEn.includes(n.replace(/-/g, ' '))) {
        numericMismatches.push({ sectionNumber, rowIndex, field, missingNumber: n, cnSource: cnSrc, currentEn: enVal });
        break;
      }
    }
  };
  const bilingualReviewLedger = [];
  const fidelityIssues = [];
  const agentTrMap = (options?.translations && typeof options.translations === 'object') ? options.translations : {};
  const recordBilingualPair = (sectionNumber, slotId, role, cnSrc, enDst) => {
    const cnTrim = String(cnSrc || '').trim();
    const enTrim = String(enDst || '').trim();
    if (isEnSource) {
      if (!enTrim || enTrim === '—') return;
      if (!wantsZh) {
        bilingualReviewLedger.push({
          sectionNumber,
          slotId,
          role,
          sourceTag: 'SOURCE_EN_ONLY',
          reviewStatus: 'VERIFIED',
          cnSource: cnTrim,
          enTarget: enTrim,
          fidelityIssues: []
        });
        return;
      }
      const isUntranslated = isTranslatableProseForReverseZh(cnTrim);
      const hasExplicitAgent = Object.prototype.hasOwnProperty.call(agentTrMap, enTrim)
        || Object.prototype.hasOwnProperty.call(agentTrMap, String(enDst || '').replace(/\r\n/g, '\n').trim());
      const sourceTag = isUntranslated ? 'UNTRANSLATED' : (hasExplicitAgent ? 'AGENT_REVIEWED' : 'TM_DRAFT');
      const fidelity = (!isUntranslated && hasCJK(cnTrim)) ? auditBilingualSegmentFidelity(cnTrim, enTrim) : { issues: [] };
      for (const iss of fidelity.issues) {
        fidelityIssues.push({ sectionNumber, slotId, role, ...iss, cnSource: cnTrim, currentEn: enTrim });
      }
      bilingualReviewLedger.push({
        sectionNumber,
        slotId,
        role,
        sourceTag,
        reviewStatus: isUntranslated ? 'UNTRANSLATED' : (hasExplicitAgent ? 'VERIFIED' : 'PENDING_REVIEW'),
        cnSource: cnTrim,
        enTarget: enTrim,
        fidelityIssues: fidelity.issues
      });
      return;
    }
    if (!cnTrim || cnTrim === '—') return;
    const isUntranslated = hasCJK(enTrim);
    const hasExplicitAgent = Object.prototype.hasOwnProperty.call(agentTrMap, cnTrim)
      || Object.prototype.hasOwnProperty.call(agentTrMap, String(cnSrc || '').replace(/\r\n/g, '\n').trim());
    const sourceTag = isUntranslated ? 'UNTRANSLATED' : (hasExplicitAgent ? 'AGENT_REVIEWED' : 'TM_DRAFT');
    const fidelity = auditBilingualSegmentFidelity(cnTrim, enTrim);
    for (const iss of fidelity.issues) {
      fidelityIssues.push({ sectionNumber, slotId, role, ...iss, cnSource: cnTrim, currentEn: enTrim });
    }
    bilingualReviewLedger.push({
      sectionNumber,
      slotId,
      role,
      sourceTag,
      reviewStatus: isUntranslated ? 'UNTRANSLATED' : (hasExplicitAgent ? 'VERIFIED' : 'PENDING_REVIEW'),
      cnSource: cnTrim,
      enTarget: enTrim,
      fidelityIssues: fidelity.issues
    });
  };

  for (const s of sectionNumbers) {
    for (const item of (annotatedSections[s]?.items || [])) {
      if (item.role === 'MIGRATED_TO_S2' || item.role === 'SECTION_HEADER') continue;
      if (item.role === 'FULL_WIDTH_STRUCTURED') {
        for (const sub of (item.lines || [])) {
          checkNumericConservation(s, `L${sub.lineIndex}`, 'textEn', sub.textCn, sub.textEn);
          recordBilingualPair(s, `L${sub.lineIndex}`, item.role, sub.textCn, sub.textEn);
        }
      } else if (item.role === 'TABLE_HEADER' || item.role === 'MULTI_COL_DATA' || item.role === 'COMPONENT_ROW' || item.placement?.gridType === 'MULTI_COL_TABLE' || item.placement?.gridType === '3_COL_TABLE') {
        (item.cellsEn || []).forEach((cEn, ci) => {
          checkNumericConservation(s, item.rowIndex, isEnSource ? `cellsCn[${ci}]` : `cellsEn[${ci}]`, item.cellsCn?.[ci], cEn);
          recordBilingualPair(s, `R${item.rowIndex}C${ci}`, item.role, item.cellsCn?.[ci], cEn);
        });
      } else {
        checkNumericConservation(s, item.rowIndex, 'valueEn', item.valueCn, item.valueEn);
        checkNumericConservation(s, item.rowIndex, 'textEn', item.textCn, item.textEn);
        if (item.valueCn || item.valueEn) {
          recordBilingualPair(s, `R${item.rowIndex}.val`, item.role, item.valueCn, item.valueEn);
        } else if (item.textCn || item.textEn) {
          recordBilingualPair(s, `R${item.rowIndex}.txt`, item.role, item.textCn, item.textEn);
        }
        if (item.labelCn && item.labelCn !== '—') {
          recordBilingualPair(s, `R${item.rowIndex}.lbl`, item.role, item.labelCn, item.labelEn);
        }
      }
    }
  }

  // CAS 号跨阶段事实指纹守恒校验 (Hybrid Context 2 机械硬锁：严禁语义归类或翻译丢失任何 CAS 号)
  const extractCasSet = (txt) => new Set(String(txt || '').match(/\b\d{2,7}-\d{2}-\d\b/g) || []);
  const srcCasSet = extractCasSet(JSON.stringify(context1?.sections || {}));
  const ctx2CasSet = extractCasSet(JSON.stringify(annotatedSections || {}));
  const casMismatches = [];
  for (const cas of srcCasSet) {
    if (!ctx2CasSet.has(cas)) casMismatches.push(cas);
  }
  const factFingerprintOk = numericMismatches.length === 0 && casMismatches.length === 0;

  const actionLedger = buildGovernanceActionLedger({
    context1,
    governed,
    pendingGaps: pendingGapCollector.list(),
    emptyDecisions,
    userConfigEntriesCount: Object.keys(userGov.tmMap || {}).length + (userGov.fieldMappings || []).length,
    domainPackLoaded: Object.keys(activePackRoot.chemicalDict || {}).length > 0
  });
  for (const s of sectionNumbers) {
    for (const item of (annotatedSections[s]?.items || [])) {
      const texts = item.role === 'FULL_WIDTH_STRUCTURED'
        ? (item.lines || []).map((sub) => ({ slot: `S${s}:L${sub.lineIndex}`, text: isEnSource ? sub.textEn : sub.textCn }))
        : [{ slot: `S${s}:R${item.rowIndex}`, text: isEnSource ? (item.textEn || item.valueEn || '') : (item.textCn || item.valueCn || '') }];
      for (const entry of texts) {
        for (const iss of detectPunctuationMixedIssues(entry.text)) {
          contentPolicyReviews.push({ sectionNumber: Number(s), slot: entry.slot, ...iss });
        }
      }
    }
  }
  if (contentPolicyReviews.length > 0 && Array.isArray(actionLedger?.items)) {
    actionLedger.items.push({
      actionType: 'AGENT_CONTENT_POLICY_REVIEW',
      severity: 'INFO',
      count: contentPolicyReviews.length,
      items: contentPolicyReviews.slice(0, 30),
      resolution: '在 L1 user_governance_policies 配置 punctuationPolicy/typoCorrections 或在 context2_classification.json 中由 Agent 审校 textCn'
    });
  }
  const fingerprintCheck = verifyFactFingerprints(context1, { sections: annotatedSections });

  return {
    modelCode,
    sourceLanguage,
    generatedAt: new Date().toISOString(),
    stage: 'CONTEXT_2_STRUCTURED_GOVERNED',
    isHazardous: governed.cn.isHazardous,
    sourceFile: context1.sourceFile || context1.sourcePath || options?.sourceFile || null,
    governedModel: governed,
    userGovernance: governed.userGovernance,
    pendingTranslations: pendingGapCollector.list(),
    contentPolicyReviews,
    actionLedger,
    fingerprintCheck,
    sections: annotatedSections,
    editorOps,
    validation: {
      sourceLanguage,
      coveredSections: sectionNumbers.length - emptySectionsCount,
      emptySectionsCount,
      totalItems,
      tmSize: Object.keys(tm).length,
      requiresTranslation,
      untranslatedCount: untranslatedItems.length,
      numericMismatchCount: numericMismatches.length,
      casMismatchCount: casMismatches.length,
      casMismatches,
      factFingerprintOk,
      needsAgentTranslation: requiresTranslation && untranslatedItems.length > 0,
      untranslatedItems,
      untranslatedTemplate,
      numericMismatches,
      bilingualReviewLedger,
      fidelityIssues,
      bilingualFidelityOk: fidelityIssues.length === 0,
      isValid: emptySectionsCount === 0
        && totalItems > 0
        && factFingerprintOk
        && (!requiresTranslation || (untranslatedItems.length === 0 && fidelityIssues.length === 0))
    }
  };
}

/**
 * 将结构化 Context 2 序列化为人类与 Editor Agent 可直读核销的标准化多表格 Markdown 规范文档
 */
export function serializeContext2ToMarkdown(ctx2) {
  const esc = (v) => String(v ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ↵ ');
  const v = ctx2.validation || {};
  const srcLang = ctx2.sourceLanguage || v.sourceLanguage || 'zh';
  const lines = [];
  lines.push(`# ${ctx2.modelCode} Context 2 结构化标注与覆写治理资产`);
  lines.push('');
  lines.push(`> **生成时间**：${ctx2.generatedAt}`);
  lines.push(`> **数据阶段**：\`${ctx2.stage}\` (100% 溯源 Context 1，源语种=\`${srcLang}\`，已启用标准化表格拓扑 + 双向翻译守恒门禁)`);
  lines.push(`> **产品型号**：\`${ctx2.modelCode}\` | **GHS 判定**：${ctx2.isHazardous ? '危险化学品' : '非危险化学品 (未分类)'}`);
  lines.push('');
  lines.push('## 一、 全局治理与英文翻译门禁摘要');
  lines.push(`- **Section 1 品名/分类**：\`${ctx2.governedModel?.cn?.productName || ctx2.modelCode}\` / \`${ctx2.governedModel?.cn?.chemicalClassification || '—'}\` （EN: \`${ctx2.governedModel?.en?.productName || '—'}\`）`);
  lines.push(`- **Section 2 防外生虚增**：${ctx2.isHazardous ? '保留危险分类与象形图' : '非危品通栏模式，严禁虚增象形图/信号词；已将 S3 聚合物免责与成盐附注迁移归位至 S2'}`);
  const paradigmItem = Object.values(ctx2.sections || {}).flatMap((sec) => sec?.items || []).find((i) => i?.paradigm);
  lines.push(`- **段落流毒理/多态范式**：\`${paradigmItem?.paradigm || 'STANDARD_SLOTS'}\``);
  lines.push(`- **全量逐句英译门禁**：${v.untranslatedCount === 0 ? '✅ 0 中文残留 (`isValid=true`)' : `❌ 尚有 **${v.untranslatedCount}** 项含中文待 Agent 逐句补译 (\`isValid=false\`，严禁跳过进入写盘)`}`);
  lines.push(`- **编辑器调度意图总数**：${ctx2.editorOps.length} 项（全章节前置值格清零 + 动态拓扑渲染 + 激光标尺投影）`);

  if ((ctx2.contentPolicyReviews || []).length > 0) {
    lines.push('');
    lines.push('## 🔴 机械无法处理 / 标红警告清单（Agent 必须逐条裁决并标记 resolvedByAgent: true）');
    lines.push('| 节 | 级别 | 异常类型 | 涉及内容 | 机械告警原因与建议 |');
    lines.push('| :---: | :---: | :--- | :--- | :--- |');
    for (const r of ctx2.contentPolicyReviews) {
      const sev = r.severity === 'RED_WARNING' ? '🔴 RED_WARNING' : '🟠 REVIEW';
      const content = esc(r.text || r.line || r.rawText || '—');
      const reason = esc(r.reason || r.suggestedAction || r.message || r.issue || '需 Agent 裁决');
      lines.push(`| S${r.sectionNumber ?? '?'} | ${sev} | \`${esc(r.issue || r.type || 'POLICY_REVIEW')}\` | ${content} | ${reason} |`);
    }
  }

  if (v.untranslatedCount > 0) {
    lines.push('');
    lines.push('### ⚠️ 待 Agent 逐句全量英译清单（需补齐后通过 `--translations` 回填验证）');
    lines.push('| 节 | 行/槽位 | 字段 | 原文 (CN) | 当前值 (含中文) |');
    lines.push('| :---: | :---: | :--- | :--- | :--- |');
    for (const u of v.untranslatedItems.slice(0, 60)) {
      lines.push(`| S${u.sectionNumber} | ${u.rowIndex} | \`${u.field}\` | ${esc(u.cnSource)} | ${esc(u.currentEn)} |`);
    }
  }

  lines.push('');
  lines.push('## 二、 16 章节标准化表格结构与逐格定位清单');

  const rawSectionKeys = Object.keys(ctx2.sections || {})
    .map((k) => Number(k))
    .filter((n) => Number.isFinite(n))
    .sort((a, b) => a - b);
  const sectionNumbers = rawSectionKeys.length > 0
    ? rawSectionKeys
    : Array.from({ length: 16 }, (_, idx) => idx + 1);

  for (const s of sectionNumbers) {
    const sec = ctx2.sections[s];
    if (!sec) continue;
    lines.push('');
    lines.push(`### 第 ${s} 节：${sec.title || s}`);

    const kvOrMerged = sec.items.filter(i => !['FULL_WIDTH_STRUCTURED', 'TABLE_HEADER', 'COMPONENT_ROW', 'OEL_ROW', 'MULTI_COL_DATA'].includes(i.role));
    const multiGrid = sec.items.filter(i => ['TABLE_HEADER', 'COMPONENT_ROW', 'OEL_ROW', 'MULTI_COL_DATA'].includes(i.role));
    const fullMerged = sec.items.filter(i => i.role === 'FULL_WIDTH_STRUCTURED');

    if (kvOrMerged.length > 0) {
      lines.push('');
      lines.push('| 行 | 网格/合并定位 | 角色 (Role) | 序号 | Col 0: 中文标签 | Col 1: 中文值 (或通栏正文) | EN Col 0 | EN Col 1 (或通栏英文) |');
      lines.push('| :---: | :--- | :--- | :---: | :--- | :--- | :--- | :--- |');
      for (const item of kvOrMerged) {
        const roleZh = getRoleDisplayZh(item.role);
        if (item.role === 'MIGRATED_TO_S2') {
          lines.push(`| ${item.rowIndex} | 已迁移至 S2 | \`${roleZh}\` |  |  | ${esc(item.textCn)} |  | *(迁移至 Section 2)* |`);
          continue;
        }
        const pos = item.placement?.gridType === '1_COL_MERGED'
          ? `通栏合并 (\`colSpan=${item.placement?.colSpan || 2}\`)`
          : '双列 (`Col 0` \\| `Col 1`)';
        const cnC0 = item.placement?.gridType === '1_COL_MERGED' ? '*(通栏合并)*' : esc(item.labelCn);
        const cnC1 = item.placement?.gridType === '1_COL_MERGED' ? esc(item.valueCn || item.textCn) : esc(item.valueCn);
        const enC0 = item.placement?.gridType === '1_COL_MERGED' ? '*(Merged)*' : esc(item.labelEn);
        const enC1 = item.placement?.gridType === '1_COL_MERGED' ? esc(item.valueEn || item.textEn) : esc(item.valueEn);
        lines.push(`| ${item.rowIndex} | ${pos} | \`${roleZh}\` | ${item.seq || ''} | ${cnC0} | ${cnC1} | ${enC0} | ${enC1} |`);
      }
    }

    if (multiGrid.length > 0) {
      const colCount = Math.max(...multiGrid.map(m => (m.cellsCn || []).length), 3);
      const cnHeaders = Array.from({ length: colCount }, (_, i) => `Col ${i} (CN)`).join(' | ');
      const enHeaders = Array.from({ length: colCount }, (_, i) => `Col ${i} (EN)`).join(' | ');
      const sep = Array.from({ length: colCount * 2 + 2 }, () => ':---').join(' | ');
      lines.push('');
      lines.push(`**多行多列表格 (${colCount} 列分格写入)**：`);
      lines.push('');
      lines.push(`| 行 | 角色 | ${cnHeaders} | ${enHeaders} |`);
      lines.push(`| ${sep} |`);
      for (const item of multiGrid) {
        const cnCells = Array.from({ length: colCount }, (_, i) => esc(item.cellsCn?.[i] ?? '')).join(' | ');
        const enCells = Array.from({ length: colCount }, (_, i) => esc(item.cellsEn?.[i] ?? '')).join(' | ');
        lines.push(`| ${item.rowIndex} | \`${getRoleDisplayZh(item.role)}\` | ${cnCells} | ${enCells} |`);
      }
    }

    for (const block of fullMerged) {
      lines.push('');
      lines.push(`**通栏合并大纲正文 (\`colSpan=${block.placement?.colSpan || 2}\`, 行 ${block.rowIndex})**：`);
      lines.push('');
      lines.push('| 段落行 | 层级角色 | 缩进/粗细 | 通栏合并正文 (CN, Col 0..1) | 通栏合并正文 (EN, Col 0..1) |');
      lines.push('| :---: | :--- | :---: | :--- | :--- |');
      for (const sub of block.lines || []) {
        const styleStr = `${sub.boldLabel ? '标签加粗' : '常规'}${sub.indentDxa ? ` / ${sub.indentDxa}dxa` : ''}`;
        const cnTxt = sub.textCn || `${sub.labelCn || ''}${sub.valueCn ? ` ${sub.valueCn}` : ''}`.trim();
        lines.push(`| L${sub.lineIndex || ''} | \`${getRoleDisplayZh(sub.role)}\` | ${styleStr} | ${esc(cnTxt)} | ${esc(sub.textEn)} |`);
      }
    }
  }
  return lines.join('\n');
}
