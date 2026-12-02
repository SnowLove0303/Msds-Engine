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
  applyLabelMappingsAndParentRestore
} from './context-universal-governor.js';
import { normalizeRoleKey, computeSafeSeqTabStopDxa } from './topology-classification-schema.js';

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

  // 参数化稀释/溶液浓度数值保留格式化（通用数值结构规则）
  if (/(?:按\s*)?(\d+:\d+)(?:.*比例)?.*稀释/i.test(trimmed)) {
    const mRatio = trimmed.match(/(\d+:\d+)/);
    const numMatch = trimmed.match(/[\d.-]+/);
    return `${numMatch ? numMatch[0] : ''} (diluted with water at a ratio of ${mRatio ? mRatio[1] : ''}).`.trim();
  }
  if (/1%水溶液|1%.*溶液/i.test(trimmed)) {
    const numMatch = trimmed.match(/[\d.-]+/);
    return `${numMatch ? numMatch[0] : ''} (1% aqueous solution).`.trim();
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
export function sanitizeDegreeAndPunctuation(text) {
  if (!text || typeof text !== 'string') return text
  return text
    // 治理缺失度数符号的 100 C / 100C 为 100 °C
    .replace(/(\d+)\s*C\b/g, '$1 °C')
    // 治理全角冒号与连续多冒号
    .replace(/：+/g, ': ')
    // 治理段末悬挂冒号 (如 "11.1 毒理学信息: ")
    .replace(/:\s*$/, '')
    // 治理多余连续空格
    .replace(/[ \t]{2,}/g, ' ')
    .trim()
}

export function normalizeParentChildLabel(rawEndpoint, semanticOverride = null) {
  if (semanticOverride?.parentConcept && semanticOverride?.childConcept) {
    return `${String(semanticOverride.parentConcept).trim()}（${String(semanticOverride.childConcept).trim()}）：`;
  }
  const stripped = String(rawEndpoint || '').replace(/^\d+\.\d+[\s\t]*/, '').replace(/[：:]+$/, '').trim();
  if (/^亚急性[，,\s]*亚慢性和延迟毒性$/i.test(stripped)) return '亚急性，亚慢性和延迟毒性';
  const parentChildMatch = stripped.match(/^(急性毒性|生殖毒性|STOT\s*评估)[，,\s\/\-–—]+(.+)$/i);
  if (parentChildMatch) {
    const parent = parentChildMatch[1].replace(/\s+/g, '');
    const child = parentChildMatch[2].replace(/^[（(]|[)）]$/g, '').trim();
    return `${parent}（${child}）：`;
  }
  const existingParenMatch = stripped.match(/^(急性毒性|生殖毒性|STOT\s*评估)\s*[（(]([^)）]+)[)）]$/i);
  if (existingParenMatch) {
    const parent = existingParenMatch[1].replace(/\s+/g, '');
    return `${parent}（${existingParenMatch[2].trim()}）：`;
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

  // 2. GHS 非危品判定与防外生虚增契约 (INV-ZERO-EXOGENOUS)
  const sec2Raw = raw.sections?.['2'] || raw.sections?.[2] || ''
  const sec2Text = typeof sec2Raw === 'string' ? sec2Raw : JSON.stringify(sec2Raw)
  const isNonHazardous = !raw.ghs?.isHazardous ||
    /不属于危险[品物]|非危险[品物]|不属于危害|未分类为危险|Not classified as hazardous/i.test(sec2Text) ||
    Boolean(raw.isNonHazardousComposite)

  // 运输分类独立判定 (非危化品或未归入危运)
  const isTransportNonDangerous = Boolean(raw.transport?.isNonDangerousGoods) ||
    !raw.transport?.unNumber ||
    raw.transport?.unNumber === '无' ||
    /非危险/i.test(raw.transport?.shippingNameCn || '') ||
    /非危险/i.test(raw.transport?.generalStatement || '')

  const activePack = loadDomainPack(overrides.domainPack)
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
      label: sanitizeDegreeAndPunctuation(prop.label || ''),
      value: sanitizeDegreeAndPunctuation(prop.value || ''),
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

  const enPhysicalProperties = cn.physicalProperties.map(prop => {
    const mapped = applyUserFieldMappings({
      slotKey: prop.label,
      sectionHint: '9',
      value: prop.value,
      userFieldMappings: userGov.fieldMappings
    })
    return {
      label: prop.label,
      value: resolveWithUserTm(mapped.value)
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
    ? 'Not classified as dangerous goods'
    : (raw.transport?.shippingNameEn && raw.transport.shippingNameEn !== 'CHEMICALS'
        ? raw.transport.shippingNameEn
        : (unProper?.en || (raw.transport?.shippingNameCn ? translateChemicalTerm(raw.transport.shippingNameCn) : 'Dangerous goods')));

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
      signalWord: raw.ghs?.signalWord === '危险' ? 'Danger' : (raw.ghs?.signalWord === '警告' ? 'Warning' : (raw.ghs?.signalWord ? translateChemicalTerm(raw.ghs.signalWord) : null)),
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

      // 全局治理 1: 度数符号西文化与标点纠偏
      val = sanitizeDegreeAndPunctuation(val)

      // 全局治理 2: 声明式情境后置规则（来自外部领域数据包或用户策略，禁止硬编码特判）
      const activePack = loadDomainPack(options.domainPack);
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

      // 全局治理 4: 落实 GHS 非危品防虚增 (INV-ZERO-EXOGENOUS)
      if (isNonHazardous && sNum === 2) {
        if (/象形图|pictogram|信号词|signal\s*word/i.test(label) || /象形图|信号词/i.test(slot.slotKey)) {
          // 彻底跳过象形图与信号词虚增项
          continue
        }
      }

      refinedSlots.push({
        ...slot,
        label,
        value: val
      })
    }

    // 局部规范装配: 针对特定章节生成万能编辑器原语意图
    if (sNum === 3) {
      // 组分行克隆与写入原语
      refinedSlots.forEach((slot, idx) => {
        if (slot.slotKey.startsWith('3.2_component_')) {
          const compIdx = parseInt(slot.slotKey.split('_').pop(), 10) - 1
          if (compIdx >= 2) {
            secOps.push({
              op: 'insertRow',
              sectionNumber: 3,
              targetRowIndex: compIdx + 1,
              cloneFromRowIndex: 1
            })
          }
        }
      })
    } else if (sNum === 9) {
      // Section 9 冒号垂直对齐原语
      secOps.push({
        op: 'formatLaserTabs',
        sectionNumber: 9,
        rowIndex: 0,
        cellIndex: 1
      })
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
  const healEnSpacing = healTargetSpacing;

  const resolveEn = (cnText, fallbackEn, keyHint = null) => {
    const resolved = resolveTranslationWithPriority({
      sourceText: cnText,
      keyHint,
      targetLang: options?.targetLang || 'en',
      runtimeTranslations: rawTrans,
      userTmMap: userGov.tmMap,
      domainPackMap: tm,
      fallbackText: fallbackEn,
      pendingCollector: pendingGapCollector
    });
    return resolved.text;
  };

  const activePackRoot = loadDomainPack(options?.domainPack);
  const STANDARD_SECTION_TITLE_EN = activePackRoot.standardSectionTitlesEn || {};
  const emptyDecisions = [];
  const l1Policy = options?.userPolicy || userGov?.policy || {};
  const govRules = l1Policy?.sourceAdapterRules || {};
  const matchGovRule = (txt, pats) => Boolean(txt && Array.isArray(pats) && pats.some((p) => { try { return new RegExp(p, 'i').test(txt); } catch { return false; } }));
  const tplTabStops = options?.templateTopology?.typographyProfile?.tabStops || null;

  const getRawRows = (s) => context1.sections?.[s]?.rows || context1.sections?.[String(s)]?.rows || [];

  // 辅助：提取并清洗序号（缩进由 templateTopology.tabStops 动态计算，零 420/560 硬编码）
  const parseSeqLabel = (rawText) => {
    const t = String(rawText || '').trim();
    const m = t.match(/^(\d+\.\d+)[.\s\t]*(.*)$/);
    if (m) {
      const seq = m[1];
      const body = m[2].replace(/^[.\s\t]+/, '').trim();
      const label = body.endsWith('：') || body.endsWith(':') ? body : `${body}：`;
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

    if (s === 2) {
      // Section 2: 依据全局/局部规范重组为独立自然通栏行并精确标注每行粗细与缩进层级
      items.push({
        rowIndex: 0,
        role: 'SECTION_HEADER',
        bold: true,
        textCn: rawSec.title || '2. 危险性概述',
        textEn: resolveEn(rawSec.title, STANDARD_SECTION_TITLE_EN[2], 'S2:R0'),
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
      });

      const polymerNote = (context1.componentsNotes || []).find(n => /聚合物.*分类|不适用/i.test(n));
      const saltNotes = (context1.componentsNotes || []).filter(n => n !== polymerNote);

      const rawS2Lines = [];
      for (const r of rows) {
        if (r.rowIndex === 0) continue;
        for (const c of (r.cells || [])) {
          if (c.text) {
            c.text.split(/\r?\n/).map(l => l.trim()).filter(Boolean).forEach(l => rawS2Lines.push(l));
          }
        }
      }

      // 通用清洗：拆解粘连标签行、修正已知 GHS 标准短语错字，并去除重复父级标题
      const s2Lines = [];
      const normalizeS2RawLine = (line) => line
        .replace(/宇防护服/g, '穿防护服')
        .replace(/P403\+\.P233/g, 'P403+P233')
        .replace(/废物外理厂/g, '废物处理厂')
        .replace(/([：:])[ \t]{2,}/g, '$1 ');
      for (const rawLine of rawS2Lines) {
        const l = normalizeS2RawLine(rawLine);
        const jamMatch = l.match(/^(?:GHS-?象形图\s+)?(必须列在标签上的有害成[份分])[：:\s]+(危害性?说明[：:]?)$/i);
        const inlineHdrJam = !jamMatch && l.match(/^([^：:]{1,20}[：:]\s*\S+?)\s*(警示性说明[：:]|危害性?说明[：:]|危险性?说明[：:])$/);
        if (jamMatch) {
          s2Lines.push(`${jamMatch[1]}：`);
          s2Lines.push(jamMatch[2]);
        } else if (inlineHdrJam) {
          s2Lines.push(inlineHdrJam[1].trim());
          s2Lines.push(inlineHdrJam[2].trim());
        } else {
          s2Lines.push(l);
        }
      }
      // 通用断行合并：当 S2 某行以逗号/顿号结尾且下一行为纯续行（非编号/非标签/非 P/H 码开头）时自动合并
      if (userGov?.policy?.outlineAlignment?.unwrapMultiLineValues !== false) {
        for (let i = 0; i < s2Lines.length - 1; ) {
          const cur = s2Lines[i];
          const nxt = s2Lines[i + 1];
          const endsWithComma = /[,，、]$/.test(cur);
          const nxtStartsNew = /^(?:2\.\d+|(?:P|H|EUH)\d{3}|[^：:]{1,24}[：:])/i.test(nxt);
          if (endsWithComma && !nxtStartsNew) {
            s2Lines[i] = `${cur}${nxt}`;
            s2Lines.splice(i + 1, 1);
          } else {
            i++;
          }
        }
      }
      // 若源文仅提出"必须列在标签上的有害成分"且后面紧邻其他标签（无具体成分内容），自动补全为"必须列在标签上的有害成分：无"
      for (let i = 0; i < s2Lines.length; i++) {
        if (/^必须列在标签上的有害成[份分][：:]?$/i.test(s2Lines[i])) {
          const nextL = (s2Lines[i + 1] || '').trim();
          const nextIsSectionOrLabel = !nextL || /^(?:2\.\d+|危害性?说明|危险性?说明|防范说明|预防措施|事故响应|安全储存|安全存储|废弃处置|GHS|信号词|警告词|其他危[害险])/i.test(nextL);
          if (nextIsSectionOrLabel) {
            s2Lines[i] = '必须列在标签上的有害成分：无';
          }
        }
      }

      // @FIX_TAG(2026-11-24/context-governor/FIX-S2-COMPLETE-PARENTS): 若原文缺失 2.1/2.2 父级标签（如仅写"物质或混合物分类"或直接写"GHS象形图："），自动补全父级序号与"2.2 标签要素"，并将子标签归纳于其下；同时去除连续/重复的父级标题
      const hasClassSeq = s2Lines.some(l => /^2\.\d+\s*物质或混合物的?分类/i.test(l));
      for (let i = 0; i < s2Lines.length; i++) {
        if (!hasClassSeq && /^物质或混合物的?分类[：:]?$/i.test(s2Lines[i])) {
          s2Lines[i] = '2.1 物质或混合物的分类';
          break;
        }
      }
      const seenS2Headers = new Set();
      for (let i = s2Lines.length - 1; i >= 0; i--) {
        if (hasClassSeq && /^物质或混合物的?分类[：:]?$/i.test(s2Lines[i])) {
          s2Lines.splice(i, 1);
        }
      }
      const dedupedS2Lines = [];
      for (const l of s2Lines) {
        const hdrKey = l.replace(/[：:\s]/g, '');
        const isRepeatableHdr = /^(?:2\.\d+)?(?:物质或混合物的?分类|紧急情况概述|GHS?标签要素|标签要素|危害性说明|危险性说明|防范说明)$/i.test(hdrKey);
        if (isRepeatableHdr) {
          if (seenS2Headers.has(hdrKey)) continue;
          seenS2Headers.add(hdrKey);
        }
        dedupedS2Lines.push(l);
      }
      s2Lines.length = 0;
      s2Lines.push(...dedupedS2Lines);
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

      const agentClassification = Array.isArray(options?.classification?.[2]) || Array.isArray(options?.classification?.['2'])
        ? (options.classification[2] || options.classification['2'])
        : null;
      let effectiveS2Lines;
      let outlineClassified;
      if (agentClassification && agentClassification.length > 0) {
        const expandedCls = agentClassification.flatMap((c) =>
          Array.isArray(c?.lines) && c.lines.length > 0 ? c.lines : [c]
        );
        effectiveS2Lines = expandedCls.map(c => applyGovernancePolicyToText(String(c.textCn || c.text || '').trim(), userGov?.policy)).filter(Boolean);
        if (rawS2Lines.length > 0 && effectiveS2Lines.length === 0) {
          throw new Error(`[CONTEXT2_S2_EMPTY_BLOCKED] Section 2 源文含 ${rawS2Lines.length} 行，但 classification 过滤后为空，严禁静默清空！`);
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
        const reclassifiedS2 = applyContentReclassificationStrategy(s2Lines, reclassStrategy, { isEnglish: false });
        const labelMappedS2 = applyLabelMappingsAndParentRestore(reclassifiedS2, userGov?.labelMappings || [], '2');
        const outlinePolicy = options?.outlinePolicy || userGov?.policy?.outlineAlignment || {};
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
        const normalizedMigrated = normalizeOutlineLines(migratedRawLines, outlinePolicy)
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

        // 动态消费 L1 user_label_mappings 与 section2OutlinePolicy（零业务词硬编码）
        const s2Policy = userGov?.policy?.section2OutlinePolicy || l1Policy?.section2OutlinePolicy || null;
        const s2Mappings = (userGov?.labelMappings || []).filter((m) => !m.sectionHint || String(m.sectionHint) === '2');
        if (s2Policy || s2Mappings.length > 0) {
          const normKey = (s) => String(s || '').replace(/^\d+(?:\.\d+)*[\s\t]*/, '').replace(/[：:\s]/g, '').toLowerCase();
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
              if (hit.parentGroup) {
                // 命中带 parentGroup 的子级映射：剥离误挂父级序号并确保父级存在
                lineStr = lineStr.replace(/^\d+(?:\.\d+)+[\s\t]*/, '').trim();
                transformed.push({ text: lineStr, group: hit.parentGroup, isParent: false });
                continue;
              }
              if (hit.targetRole === 'SEQUENCED_LABEL' && hit.targetLabel) {
                const kvBody = lineStr.match(/^[^：:]+[：:]\s*(.+)$/)?.[1] || '';
                const hasColonTarget = /[：:]$/.test(hit.targetLabel);
                lineStr = kvBody && hasColonTarget ? `${hit.targetLabel}${kvBody}` : (kvBody ? `${hit.targetLabel} ${kvBody}` : hit.targetLabel);
                transformed.push({ text: lineStr, group: hit.targetLabel, isParent: true });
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
            const buckets = new Map();
            let activeGroup = s2Policy.parentOrder[0];
            for (const entry of transformed) {
              const g = entry.group || activeGroup;
              if (entry.isParent && entry.group) activeGroup = entry.group;
              if (!buckets.has(g)) buckets.set(g, []);
              buckets.get(g).push(entry);
            }
            const groupedLines = [];
            for (const pTitle of s2Policy.parentOrder) {
              const itemsInGroup = buckets.get(pTitle);
              if (!itemsInGroup || itemsInGroup.length === 0) continue;
              const hasParentLine = itemsInGroup.some((e) => e.isParent);
              if (!hasParentLine) groupedLines.push(pTitle);
              for (const e of itemsInGroup) groupedLines.push(e.text);
            }
            effectiveS2Lines = groupedLines;
          } else {
            effectiveS2Lines = transformed.map((e) => e.text);
          }
        }

        const seqAnomalies = detectUniversalSectionAnomalies(effectiveS2Lines, 2);
        contentPolicyReviews.push(...seqAnomalies);

        outlineClassified = classifyOutlineHierarchy(effectiveS2Lines, {
          roleOverrides: options?.outlineRoleOverrides || null
        });
      }
      const cnAnnotated = effectiveS2Lines.map((l, idx) => {
        const meta = outlineClassified[idx] || { hierarchyLevel: 1, outlineRole: 'VALUE_LINE', roleParamsKey: 'VALUE_LINE', boldLabel: false, boldValue: false };
        const legacyRole = meta.outlineRole === 'PARENT_HEADER'
          ? 'PARENT_HEADER'
          : (meta.boldLabel ? 'SUB_LABEL_KV' : 'VALUE_LINE');
        const kv = l.match(/^([^：:]+[：:])\s*(.*)$/);
        const labelPart = meta.boldLabel && kv ? kv[1] : (meta.boldLabel ? l : null);
        const valPart = meta.boldLabel && kv ? kv[2] : (meta.boldLabel ? '' : l);
        return {
          lineIndex: idx + 1,
          role: legacyRole,
          outlineRole: meta.outlineRole,
          roleParamsKey: meta.roleParamsKey || legacyRole,
          hierarchyLevel: meta.hierarchyLevel,
          labelCn: labelPart,
          valueCn: valPart,
          textCn: l,
          boldLabel: Boolean(meta.boldLabel),
          boldValue: Boolean(meta.boldValue),
          textEn: resolveEn(l, translateChemicalTerm(l), `S2:L${idx + 1}`)
        };
      });

      items.push({
        rowIndex: 1,
        role: 'FULL_WIDTH_STRUCTURED',
        layout: '通栏大纲树状层级 (无内框虚线)',
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' },
        lines: cnAnnotated
      });
      editorOps.push({ op: 'renderFullWidthRow', sectionNumber: 2, isSection2: true });
    } else if (s === 3) {
      // Section 3: 剥离已迁移至 S2 的附注，保留纯粹的 3.1 / 3.2 / 表头 / 组分行（多行组分强制拆分为独立行）
      for (const r of rows) {
        const full = (r.cells || []).map(c => c.text || '').join(' ').trim();
        if (r.rowIndex === 0) {
          items.push({
            rowIndex: 0,
            role: 'SECTION_HEADER',
            bold: true,
            textCn: full,
            textEn: resolveEn(full, STANDARD_SECTION_TITLE_EN[3], 'S3:R0'),
            placement: { gridType: '1_COL_MERGED', colSpan: 3, targetCol: '0..2 (通栏合并)' }
          });
          continue;
        }
        if (/(?:请注意以下物质|中和剂|已键合为盐|聚合物GHS危险性分类)/i.test(full)) {
          items.push({ rowIndex: r.rowIndex, role: 'MIGRATED_TO_S2', bold: false, textCn: full, note: '已按规范迁移至 Section 2，Section 3 物理剔除' });
          continue;
        }
        if (!full) {
          continue;
        }
        const nonEmptyCells3 = (r.cells || []).map((c) => (c.text || '').trim()).filter(Boolean);
        if (nonEmptyCells3.length === 1 && (r.cells || []).length >= 3 && !/化学品名称|CAS/i.test(full)) {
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
        if ((r.cells || []).length >= 3 && /化学品名称|CAS/i.test(full)) {
          items.push({
            rowIndex: r.rowIndex,
            role: 'TABLE_HEADER',
            bold: true,
            cellsCn: r.cells.map(c => c.text.trim()),
            cellsEn: ['Chemical name', 'CAS NO.', 'Concentration % (w/w)'],
            placement: { gridType: '3_COL_TABLE', colSpan: 1, targetCols: [0, 1, 2] }
          });
          continue;
        }
        if ((r.cells || []).length >= 3) {
          const nameCnRaw = r.cells[0]?.text?.trim() || '';
          const casRaw = r.cells[1]?.text?.trim() || '';
          const concRaw = r.cells[r.cells.length - 1]?.text?.trim() || '';
          const names = nameCnRaw.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
          const cass = casRaw.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
          const concs = concRaw.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
          const rowCount = Math.max(names.length, cass.length, concs.length, 1);
          for (let k = 0; k < rowCount; k++) {
            const nCn = names[k] ?? (rowCount === 1 ? nameCnRaw : '');
            const cCn = cass[k] ?? (rowCount === 1 ? casRaw : '');
            const pCn = concs[k] ?? (rowCount === 1 ? concRaw : '');
            const subRowIdx = rowCount === 1 ? r.rowIndex : `${r.rowIndex}.${k + 1}`;
            items.push({
              rowIndex: subRowIdx,
              role: 'COMPONENT_ROW',
              bold: false,
              cellsCn: [nCn, cCn, pCn],
              cellsEn: [
                resolveEn(nCn, translateChemicalTerm(nCn), `S3:R${subRowIdx}:C0`),
                resolveEn(cCn, translateChemicalTerm(cCn), `S3:R${subRowIdx}:C1`),
                resolveEn(pCn, translateChemicalTerm(pCn), `S3:R${subRowIdx}:C2`)
              ],
              placement: { gridType: '3_COL_TABLE', colSpan: 1, targetCols: [0, 1, 2] }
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
    } else if (s === 11) {
      // 毒理学双范式动态判定：消费领域包 / L1 策略注入的 toxicologyParadigmRules，零内置行业字面量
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
            indentDxa: 420,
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
          editorOps.push({ op: 'renderFullWidthRow', sectionNumber: 11, paradigm: 'PARADIGM_1_FULL_WIDTH_MERGED' });
        }
      } else {
        let s11SeqIdx = 1;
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
            const noDataRe = /^(?:无数据资料|无可用资料|无数据|暂无数据|No\s+data(?:\s+available)?)[。.]?$/i;
            if (
              prevItem &&
              (prevItem.role === 'SEQ_LABEL' || prevItem.role === 'SUB_LABEL') &&
              noDataRe.test(txt) &&
              noDataRe.test((prevItem.valueCn || '').trim())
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
              textEn: resolveEn(txt, translateChemicalTerm(txt), `S11:R${r.rowIndex}`),
              boldLabel: false,
              boldValue: false,
              indentDxa: 0,
              placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
            });
          } else {
            const isEndpoint = seqInfo.isSeq || S11_ENDPOINT_RE.test(seqInfo.label);
            const seqNum = isEndpoint ? `11.${s11SeqIdx++}` : null;
            const normLbl = isEndpoint ? normalizeS11EndpointLabel(seqInfo.label) : seqInfo.label;
            const lblEnBase = translateChemicalTerm(normLbl.replace(/[：:]+$/, ''));
            const lblEn = seqNum
              ? (normLbl.endsWith('：') ? `${seqNum} ${lblEnBase}:` : `${seqNum} ${lblEnBase}`)
              : lblEnBase;
            items.push({
              rowIndex: r.rowIndex,
              role: seqNum ? 'SEQ_LABEL' : 'SUB_LABEL',
              seq: seqNum,
              labelCn: seqNum ? `${seqNum} ${normLbl}` : normLbl,
              valueCn: c1,
              labelEn: resolveEn(normLbl, lblEn, `S11:R${r.rowIndex}:L`),
              valueEn: resolveEn(c1, translateChemicalTerm(c1), `S11:R${r.rowIndex}:V`),
              boldLabel: true,
              boldValue: false,
              indentDxa: seqNum ? 420 : seqInfo.indentDxa,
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
        let t = sanitizeDegreeAndPunctuation(cnStr);
        t = translateChemicalTerm(t, activePack);
        for (const pRule of (activePack.phraseReplaceRules || [])) {
          if (!pRule?.pattern || pRule.replacement === undefined) continue;
          try {
            t = t.replace(new RegExp(pRule.pattern, pRule.flags || 'g'), pRule.replacement);
          } catch {
            // ignore invalid pattern
          }
        }
        t = t
          .replace(/温度不可高于\s*([+\-－−–]?\d+)\s*(?:°C|℃|C)?[，,]?\s*温度不可低于\s*([+\-－−–]?\d+)\s*(?:°C|℃|C)?[。.]?/gi, (_, hi, lo) => {
            const norm = v => v.replace(/[－−–]/g, '-');
            return `Temperature must not exceed ${norm(hi)}°C and must not fall below ${norm(lo)}°C.`;
          })
          .replace(/^(\d+(?:\s*[-–]\s*\d+)?\s*\([^)]+\))\.$/, '$1');
        return t;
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
        if (s === 8 && cellCount >= 3) {
          const cellsCn = (r.cells || []).map(c => (c.text || '').trim());
          const fullRow = cellsCn.join(' | ');
          const isHdr = /物质|CAS|TWA|STEL|限值|OEL|组分|MAC/i.test(fullRow);
          items.push({
            rowIndex: r.rowIndex,
            role: isHdr ? 'TABLE_HEADER' : 'OEL_ROW',
            bold: isHdr,
            cellsCn,
            cellsEn: cellsCn.map((cell, ci) => resolveEn(cell, translateLineEn(cell), `S8:R${r.rowIndex}:C${ci}`)),
            placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols: cellsCn.map((_, ci) => ci) }
          });
          continue;
        }
        if (cellCount === 1) {
          // S8 扁平化 OEL 4列表格文本块通用结构化解析
          if (s === 8 && /工作场所.*控制参数/.test(c0) && /物质[\r\n]+依据[\r\n]+类型[\r\n]+数值/.test(c0)) {
            const oelLines = c0.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
            const hdrIdx = oelLines.findIndex(x => x === '物质');
            if (hdrIdx >= 0 && oelLines[hdrIdx + 1] === '依据' && oelLines[hdrIdx + 2] === '类型' && oelLines[hdrIdx + 3] === '数值') {
              if (hdrIdx > 0) {
                const titleCn = oelLines.slice(0, hdrIdx).join(' ');
                items.push({
                  rowIndex: r.rowIndex,
                  role: 'EXPLANATION',
                  seq: null,
                  labelCn: '—',
                  valueCn: titleCn,
                  textCn: titleCn,
                  labelEn: '—',
                  valueEn: resolveEn(titleCn, 'Workplace component control parameters', `S8:R${r.rowIndex}:T`),
                  textEn: resolveEn(titleCn, 'Workplace component control parameters', `S8:R${r.rowIndex}:T`),
                  boldLabel: false,
                  boldValue: false,
                  indentDxa: 0,
                  placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
                });
              }
              const hdrCells = oelLines.slice(hdrIdx, hdrIdx + 4);
              items.push({
                rowIndex: r.rowIndex,
                role: 'TABLE_HEADER',
                bold: true,
                cellsCn: hdrCells,
                cellsEn: ['Substance', 'Basis', 'Type', 'Value'],
                placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols: [0, 1, 2, 3] }
              });
              for (let k = hdrIdx + 4; k + 3 < oelLines.length; k += 4) {
                const rowCells = oelLines.slice(k, k + 4);
                items.push({
                  rowIndex: r.rowIndex,
                  role: 'OEL_ROW',
                  bold: false,
                  cellsCn: rowCells,
                  cellsEn: rowCells.map((cell, ci) => resolveEn(cell, translateLineEn(cell), `S8:R${r.rowIndex}:C${ci}`)),
                  placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols: [0, 1, 2, 3] }
                });
              }
              continue;
            }
          }
          const seqInfo = parseSeqLabel(c0);
          // @FIX_TAG(2026-11-23/context-governor/FIX-S8-GLOVE-KV): S8 手套明细按标准拆分为 2_COL_KV（标签-值），与模板双列拓扑1:1对齐
          const ppeKv = s === 8 && c0.match(/^((?:氟化橡胶|丁基橡胶|丁腈橡胶)[^：:]*[：:])\s*(.*)$/);
          if (ppeKv) {
            const lblCn = ppeKv[1].replace(/:$/, '：');
            const valCn = sanitizeDegreeAndPunctuation(ppeKv[2]);
            const defaultLblEn = lblCn
              .replace(/氟化橡胶\s*[–-]\s*FKM[：:]?/, 'Fluororubber – FKM:')
              .replace(/丁基橡胶\s*[–-]\s*IIR[：:]?/, 'Butyl rubber – IIR:')
              .replace(/丁腈橡胶\s*[–-]\s*NBR[：:]?/, 'Nitrile rubber – NBR:');
            const defaultValEn = sanitizeDegreeAndPunctuation(translateChemicalTerm(valCn));
            items.push({
              rowIndex: r.rowIndex,
              role: 'SUB_LABEL',
              seq: null,
              labelCn: lblCn,
              cleanKey: lblCn.replace(/[：:\s]/g, ''),
              valueCn: valCn,
              labelEn: resolveEn(lblCn, defaultLblEn, `S8:R${r.rowIndex}:L`),
              valueEn: resolveEn(valCn, defaultValEn, `S8:R${r.rowIndex}:V`),
              boldLabel: true,
              boldValue: false,
              indentDxa: 420,
              placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
            });
            continue;
          }
          // 通用单列伪 KV 拆解：当双列 KV 语境中出现单列 "短标签：\n正文" 时，拆解升格为标准 2_COL_KV
          const rawC0Lines = c0.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
          const hasTwoColKvSibling = rows.some(sr => (sr.cells || []).length >= 2 && (sr.cells?.[1]?.text || '').trim().length > 0);
          if (hasTwoColKvSibling && rawC0Lines.length >= 2 && /^[^：:\n]{1,24}[：:]$/.test(rawC0Lines[0]) && !/^(?:https?|ftp):$/i.test(rawC0Lines[0])) {
            const headInfo = parseSeqLabel(rawC0Lines[0]);
            const valCn = sanitizeDegreeAndPunctuation(rawC0Lines.slice(1).join('\n'));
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
              const valCn = sanitizeDegreeAndPunctuation(nextText);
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
          const valCn = isBoldLabel || seqInfo.isSeq ? '' : sanitizeDegreeAndPunctuation(c0);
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
          const valCn = sanitizeDegreeAndPunctuation(c1);
          const prevItem = items[items.length - 1];
          if (s !== 8 && s !== 13 && s !== 15 && prevItem && prevItem.role === 'SEQ_LABEL' && prevItem.placement?.gridType === '2_COL_KV') {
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
            const spaceTokens = c1Lines[0].match(/无数据|不适用|\S+/g) || [];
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
            let cleanValCn = sanitizeDegreeAndPunctuation(pair.rawVal);
            // @FIX_TAG(2026-11-23/context-governor/FIX-CN-PROSE-PUNCT): 中文长句正文多行/句末缺句号自动闭合，避免换行无标点
            if ([4, 5, 6, 7, 10, 12, 13].includes(s) && cleanValCn) {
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
              value: cleanValCn
            });
            if (roleEval.isPrunableEmpty) {
              emptyDecisions.push({ section: s, rowIndex: r.rowIndex, label: seqInfo.label, value: cleanValCn });
            }
            const shouldAppendModel = Boolean(
              userGov.policy?.appendModelToProductName ?? activePack.defaultPolicyFlags?.appendModelToProductName
            );
            if (shouldAppendModel && s === 1 && /中文名称|产品中文名称/i.test(seqInfo.cleanKey) && modelCode && cleanValCn && !cleanValCn.toUpperCase().includes(modelCode.toUpperCase())) {
              cleanValCn = `${cleanValCn} ${modelCode}`.trim();
            }
            const condMatch = cleanValCn.match(/^(.*?)\s*[（(]([^()（）]+)[）)]\s*$/);
            const lblEnBase = STANDARD_LABEL_EN[seqInfo.cleanKey] || translateChemicalTerm(seqInfo.label.replace(/[：:]/g, ''), activePack);
            const hasTempUnitSuffix = /\/[℃°]C?/i.test(seqInfo.label);
            const lblEnWithUnit = (hasTempUnitSuffix && !/[℃°]C?/i.test(lblEnBase))
              ? `${lblEnBase.replace(/[:：]$/, '')}/°C`
              : lblEnBase;
            const defaultLblEn = seqInfo.seq ? `${seqInfo.seq} ${lblEnWithUnit}:` : `${lblEnWithUnit}:`;
            let defaultValEn = translateLineEn(cleanValCn);
            if (shouldAppendModel && s === 1 && /中文名称|产品中文名称/i.test(seqInfo.cleanKey) && modelCode && !defaultValEn.toUpperCase().includes(modelCode.toUpperCase())) {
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
      if (s === 8) {
        // @ANTIGRAVITY_INVARIANT_LOCK_START: Section 8 唯一规范顺序契约（8.1 暴露控制 严格先于 8.2 控制参数），严禁擅自更改或回退为源文反向顺序
        const hdrItems = items.filter(it => it.role === 'SECTION_HEADER');
        const bodyItems = items.filter(it => it.role !== 'SECTION_HEADER');
        const isExpHdr = (it) => /暴露控制|Exposure\s*controls?/i.test(it.cleanKey || it.labelCn || it.textCn || '');
        const isCtrlHdr = (it) => /^(?:\d+\.\d+\s*)?控制参数|Control\s*parameters?/i.test(it.cleanKey || it.labelCn || it.textCn || '') && !/工作场所.*控制参数/i.test(it.textCn || it.labelCn || '');
        const expGroup = [];
        const ctrlGroup = [];
        const otherGroup = [];
        let activeBucket = otherGroup;
        for (const it of bodyItems) {
          if (isExpHdr(it)) {
            it.seq = '8.1';
            it.role = 'SEQ_LABEL';
            it.labelCn = '8.1 暴露控制：';
            it.labelEn = '8.1 Exposure controls:';
            it.textCn = '8.1 暴露控制：';
            it.textEn = '8.1 Exposure controls:';
            it.cleanKey = '暴露控制';
            it.indentDxa = 420;
            activeBucket = expGroup;
            activeBucket.push(it);
          } else if (isCtrlHdr(it)) {
            it.seq = '8.2';
            it.role = 'SEQ_LABEL';
            it.labelCn = '8.2 控制参数：';
            it.labelEn = '8.2 Control parameters:';
            it.textCn = '8.2 控制参数：';
            it.textEn = '8.2 Control parameters:';
            it.cleanKey = '控制参数';
            it.indentDxa = 420;
            activeBucket = ctrlGroup;
            activeBucket.push(it);
          } else {
            activeBucket.push(it);
          }
        }
        // 8.2 控制参数：若紧随其后为单行说明（如 "根据EC指令2006/121/EG,无可用的接触限值信息"），合并为 8.2 的右侧值形成两列结构
        if (ctrlGroup.length > 1 && !(ctrlGroup[0].valueCn || '').trim()) {
          const nextIt = ctrlGroup[1];
          const nextTxtCn = (nextIt.textCn || nextIt.valueCn || '').trim();
          const nextTxtEn = (nextIt.textEn || nextIt.valueEn || '').trim();
          if (nextIt.role === 'EXPLANATION' || /根据\s*EC\s*指令|无可用的接触限值|No\s+exposure\s+limit/i.test(nextTxtCn)) {
            ctrlGroup[0].valueCn = nextTxtCn;
            ctrlGroup[0].valueEn = nextTxtEn || translateLineEn(nextTxtCn);
            ctrlGroup[0].placement = { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } };
            ctrlGroup.splice(1, 1);
          }
        }
        items.length = 0;
        items.push(...hdrItems, ...expGroup, ...ctrlGroup, ...otherGroup);
        // @ANTIGRAVITY_INVARIANT_LOCK_END
      }
      if (s === 9) {
        editorOps.push({ op: 'formatLaserTabs', sectionNumber: 9, ruler: '420/560 dxa' });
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
  const normalizeSharedSymbols = (str) => {
    if (!str || typeof str !== 'string') return str;
    return str
      .replace(/≧/g, '≥')
      .replace(/≦/g, '≤')
      .replace(/(\d+(?:\.\d+)?)\s*(g\/cm3|g\/cm³|mm|min|cm|mg|kg|hPa|mPa·s|mPa\.s)\b/gi, '$1 $2');
  };
  const normalizeCnText = (str) => {
    if (!str || typeof str !== 'string') return str;
    return normalizeSharedSymbols(str)
      .replace(/(\b(?:mm|min|cm|mg|kg|hPa))\.(?=\s|$|；|;)/gi, '$1');
  };
  const normalizeEnText = (str) => {
    if (!str || typeof str !== 'string') return str;
    return healEnSpacing(normalizeSharedSymbols(str)
      .replace(/：/g, ':')
      .replace(/（/g, ' (')
      .replace(/）/g, ')')
      .replace(/[ \t]{2,}/g, ' ')
      .trim());
  };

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
          if (sub.textEn) sub.textEn = normalizeEnText(sub.textEn);
        }
      }
    }
    // @FIX_TAG(2026-11-24/context-governor/FIX-S2-START-AT-21): Section 2 序号统一从 .1 开始（若含 2.0 紧急情况概述，则顺延重排为 2.1, 2.2, 2.3, 2.4...）
    if (s === 2) {
      for (const item of annotatedSections[2]?.items || []) {
        if (item.role !== 'FULL_WIDTH_STRUCTURED' || !Array.isArray(item.lines)) continue;
        const has20 = item.lines.some(sub => /^2\.0\b/.test(String(sub.textCn || '').trim()));
        if (!has20) continue;
        let nextSub = 1;
        for (const sub of item.lines) {
          const cnTrim = String(sub.textCn || '').trim();
          if (/^2\.\d+\b/.test(cnTrim)) {
            const newSeq = `2.${nextSub++}`;
            sub.textCn = cnTrim.replace(/^2\.\d+\b/, newSeq);
            if (sub.labelCn && /^2\.\d+\b/.test(sub.labelCn.trim())) {
              sub.labelCn = sub.labelCn.trim().replace(/^2\.\d+\b/, newSeq);
            }
            if (sub.textEn && /^2\.\d+\b/.test(sub.textEn.trim())) {
              sub.textEn = sub.textEn.trim().replace(/^2\.\d+\b/, newSeq);
            }
          }
        }
      }
    }
  }

  // 全量英文完整性审计：任何英文输出槽位残留中文字符均标记为待 Agent 逐句翻译项
  const hasCJK = (v) => /[\u4e00-\u9fff]/.test(String(v || ''));
  const untranslatedItems = [];
  let totalItems = 0;
  let emptySectionsCount = 0;

  for (const s of sectionNumbers) {
    const sec = annotatedSections[s];
    const secItems = sec?.items || [];
    totalItems += secItems.length;
    if (secItems.length === 0) emptySectionsCount++;

    for (const item of secItems) {
      if (item.role === 'MIGRATED_TO_S2') continue;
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
      } else if (item.role === 'TABLE_HEADER' || item.role === 'COMPONENT_ROW' || item.role === 'OEL_ROW') {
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

  // 构建去重待译模板 + 数字/CAS 守恒校验
  const untranslatedTemplate = {};
  for (const u of untranslatedItems) {
    const key = String(u.cnSource || '').replace(/\r\n/g, '\n').trim();
    if (key && !(key in untranslatedTemplate)) {
      untranslatedTemplate[key] = '';
    }
  }

  const numericMismatches = [];
  const checkNumericConservation = (sectionNumber, rowIndex, field, cnSrc, enVal) => {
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
      } else if (item.role === 'TABLE_HEADER' || item.role === 'COMPONENT_ROW' || item.role === 'OEL_ROW') {
        (item.cellsEn || []).forEach((cEn, ci) => {
          checkNumericConservation(s, item.rowIndex, `cellsEn[${ci}]`, item.cellsCn?.[ci], cEn);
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
        ? (item.lines || []).map((sub) => ({ slot: `S${s}:L${sub.lineIndex}`, text: sub.textCn }))
        : [{ slot: `S${s}:R${item.rowIndex}`, text: item.textCn || item.valueCn || '' }];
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
  const targetLangs = Array.isArray(options?.targetLanguages) && options.targetLanguages.length
    ? options.targetLanguages
    : (options?.targetLang ? [options.targetLang] : ['zh', 'en']);
  const requiresTranslation = targetLangs.some((l) => !/^(?:zh|cn)$/i.test(String(l).trim()));

  return {
    modelCode,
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
  const lines = [];
  lines.push(`# ${ctx2.modelCode} Context 2 结构化标注与覆写治理资产`);
  lines.push('');
  lines.push(`> **生成时间**：${ctx2.generatedAt}`);
  lines.push(`> **数据阶段**：\`${ctx2.stage}\` (100% 溯源 Context 1，已启用标准化表格拓扑 + 全量英译零中文残留门禁)`);
  lines.push(`> **产品型号**：\`${ctx2.modelCode}\` | **GHS 判定**：${ctx2.isHazardous ? '危险化学品' : '非危险化学品 (未分类)'}`);
  lines.push('');
  lines.push('## 一、 全局治理与英文翻译门禁摘要');
  lines.push(`- **Section 1 品名/分类**：\`${ctx2.governedModel?.cn?.productName || ctx2.modelCode}\` / \`${ctx2.governedModel?.cn?.chemicalClassification || '—'}\` （EN: \`${ctx2.governedModel?.en?.productName || '—'}\`）`);
  lines.push(`- **Section 2 防外生虚增**：${ctx2.isHazardous ? '保留危险分类与象形图' : '非危品通栏模式，严禁虚增象形图/信号词；已将 S3 聚合物免责与成盐附注迁移归位至 S2'}`);
  lines.push(`- **Section 11 毒理学范式**：\`${ctx2.sections?.[11]?.items?.find(i => i.paradigm)?.paradigm || 'PARADIGM_2_STANDARD_SLOTS'}\``);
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

    const kvOrMerged = sec.items.filter(i => !['FULL_WIDTH_STRUCTURED', 'TABLE_HEADER', 'COMPONENT_ROW', 'OEL_ROW'].includes(i.role));
    const multiGrid = sec.items.filter(i => ['TABLE_HEADER', 'COMPONENT_ROW', 'OEL_ROW'].includes(i.role));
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
