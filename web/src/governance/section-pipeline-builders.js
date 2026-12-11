import {
  cloneFactImmutable,
  applyUserFieldMappings,
  auditExogenousInjection,
  buildGovernanceActionLedger,
  discoverMatchingPolicies,
  UNIVERSAL_OPERATORS
} from '../context-universal-governor.js';
import {
  UN_PROPER_SHIPPING_NAMES,
  loadDomainPack,
  translateChemicalTerm,
  translateSection3Notes,
  sanitizeDegreeAndPunctuation
} from './l1-acl-translators.js';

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
  const compileRuleRe = (pat, label) => {
    if (!pat) return null;
    if (pat instanceof RegExp) return pat;
    try { return new RegExp(String(pat), 'i'); } catch (err) { throw new Error(`[L1_RULE_CONFIG_ERROR] Invalid ${label}: ${err?.message || err}`); }
  };
  const nonHazRe = compileRuleRe(hazRules.nonHazardousPattern, 'hazardClassificationRules.nonHazardousPattern')
  const nonDangTrRe = compileRuleRe(hazRules.nonDangerousTransportPattern, 'hazardClassificationRules.nonDangerousTransportPattern')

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
      shippingName: isTransportNonDangerous ? (fallbacks.generalStatementCnNonDangerous || '') : (raw.transport?.shippingNameCn || unProper?.cn || ''),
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
          } catch (ruleErr) {
            console.warn('[context-governor] invalid L1 scenarioPostRules pattern:', sRule?.modelCodePattern || sRule?.valuePattern, ruleErr?.message || ruleErr);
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
  const mdLabels = options?.markdownLabels || {};
  let mdOutput = `# Context 2 数据资产与编辑器写入意图清单: ${modelCode} (${variant})\n\n`
  mdOutput += `> **生成机制**: 匹配引擎拓扑映射 + Agent 全局/局部规范二次打磨 (Ps-openspec)\n`
  mdOutput += `> **产品型号**: ${modelCode} | **语言版本**: ${variant} | **${mdLabels.attributeLabel || '分类属性'}**: ${isNonHazardous ? (mdLabels.nonHazardousValue || '常规/未分类') : (mdLabels.hazardousValue || '受控分类')}\n`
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

