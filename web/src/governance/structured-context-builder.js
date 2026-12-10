import {
  createPendingGapCollector,
  healTargetSpacing,
  resolveTranslationWithPriority,
  auditBilingualSegmentFidelity,
  verifyFactFingerprints,
  buildGovernanceActionLedger,
  detectPunctuationMixedIssues,
  detectUniversalSectionAnomalies,
  discoverMatchingPolicies,
  splitLabelSequencePrefix,
  normalizeCleanKey,
  sanitizeDegreeAndPunctuation as sanitizeUniversalDegreeAndPunctuation
} from '../context-universal-governor.js';
import { computeSafeSeqTabStopDxa } from '../topology-classification-schema.js';
import {
  detectDocumentSourceLanguage,
  buildReverseTranslationMap,
  resolveReverseChineseTranslation,
  isTranslatableProseForReverseZh
} from '../source-language-primitives.js';
import { findNumericConservationMismatch, canonicalizeLocaleCode } from '../channel-symbol-primitives.js';
import {
  loadTranslationMemory,
  loadDomainPack,
  translateChemicalTerm,
  sanitizeDegreeAndPunctuation
} from './l1-acl-translators.js';
import { governContext } from './section-pipeline-builders.js';
import { buildPreOutlineSectionItems } from './structured-context-outline.js';
import { buildStructuredSectionRows } from './structured-context-rows.js';

function isMigratedRole(role) {
  return role === 'MIGRATED' || role === 'MIGRATED_TO_S2';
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
  const mergedDomainPackMap = {
    ...(activePackRoot.transportMap || {}),
    ...(activePackRoot.chemicalDict || {}),
    ...tm
  };
  const rawPatternRuleCandidates = [
    ...(Array.isArray(options?.userPolicy?.patternTranslationRules) ? options.userPolicy.patternTranslationRules : []),
    ...(options?.userPolicy !== userGov?.policy && Array.isArray(userGov?.policy?.patternTranslationRules) ? userGov.policy.patternTranslationRules : []),
    ...(Array.isArray(activePackRoot?.patternTranslationRules) ? activePackRoot.patternTranslationRules : [])
  ];
  const seenPatIds = new Set();
  const mergedPatternRules = rawPatternRuleCandidates.filter((r) => {
    if (!r || typeof r !== 'object') return false;
    const rid = String(r.id || '').trim();
    if (!rid) return true;
    if (seenPatIds.has(rid)) return false;
    seenPatIds.add(rid);
    return true;
  });
  const activeScriptConstraints = options?.userPolicy?.scriptConstraints
    || userGov?.policy?.scriptConstraints
    || activePackRoot?.scriptConstraints
    || null;
  const builderLangAliases = options?.userPolicy?.languageChannelAliases
    || userGov?.policy?.languageChannelAliases
    || activePackRoot?.ooxmlDomainRules?.languageChannelAliases
    || null;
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
      domainPackMap: mergedDomainPackMap,
      patternRules: mergedPatternRules,
      scriptConstraints: activeScriptConstraints,
      languageChannelAliases: builderLangAliases,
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
  const translateLineEn = (cnStr) => {
    if (!cnStr) return '';
    if (isEnSource && !/[\u4e00-\u9fff]/.test(String(cnStr))) {
      return sanitizeDegreeAndPunctuation(cnStr, unitFmtOptsEn);
    }
    let t = sanitizeDegreeAndPunctuation(cnStr, unitFmtOptsCn);
    t = translateChemicalTerm(t, activePackRoot);
    for (const pRule of (activePackRoot.phraseReplaceRules || [])) {
      if (!pRule?.pattern || pRule.replacement === undefined) continue;
      try {
        t = t.replace(new RegExp(pRule.pattern, pRule.flags || 'g'), pRule.replacement);
      } catch (patErr) {
        console.warn(`[context-governor] invalid phraseReplaceRules pattern "${pRule.pattern}":`, patErr?.message || patErr);
      }
    }
    for (const fRule of (activePackRoot.postPhraseFormatRules || [])) {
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

  // 辅助：提取并清洗序号（委托 SSOT splitLabelSequencePrefix，支持多级 9.1 / 9.1.2 与无空格英汉连写 3.2Ingredient，缩进由 tabStops 动态计算）
  const parseSeqLabel = (rawText) => {
    const t = String(rawText || '').trim();
    const { seqPrefix, stem } = splitLabelSequencePrefix(t);
    if (seqPrefix && /^\d+(?:\.\d+)+$/.test(seqPrefix) && stem) {
      const defaultColon = isEnSource ? ':' : '：';
      const label = stem.endsWith('：') || stem.endsWith(':') ? stem : `${stem}${defaultColon}`;
      const dynIndent = tplTabStops ? computeSafeSeqTabStopDxa({ seqText: seqPrefix, tabStops: tplTabStops }) : null;
      return { isSeq: true, seq: seqPrefix, label, cleanKey: normalizeCleanKey(label), indentDxa: dynIndent };
    }
    return { isSeq: false, seq: null, label: t, cleanKey: normalizeCleanKey(t), indentDxa: tplTabStops?.tierA || null };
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


    const builtItems = preOutlinePolicies.length > 0
      ? buildPreOutlineSectionItems({
          s,
          rawSec,
          allRawLinesForSection,
          context1,
          governed,
          activeL1Policies,
          preOutlinePolicies,
          l1Policy,
          userGov,
          activePackRoot,
          effectiveTopology,
          isEnSource,
          sourceLanguage,
          STANDARD_SECTION_TITLE_EN,
          resolveEn,
          resolveCn,
          applyEnCleanupRules,
          translateLineEn,
          unitFmtOpts,
          options,
          contentPolicyReviews,
          editorOps,
          pendingGapCollector
        })
      : buildStructuredSectionRows({
          s,
          modelCode,
          rawSec,
          rows,
          allRawLinesForSection,
          context1,
          activeL1Policies,
          l1Policy,
          userGov,
          activePackRoot,
          effectiveTopology,
          isEnSource,
          sourceLanguage,
          STANDARD_SECTION_TITLE_EN,
          resolveEn,
          resolveCn,
          translateLineEn,
          parseSeqLabel,
          matchGovRule,
          govRules,
          unitFmtOpts,
          options,
          editorOps,
          emptyDecisions
        });
    items.push(...builtItems);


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
        if (isMigratedRole(item.role)) continue;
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
  const canonBuilderLangs = targetLangs.map((l) => canonicalizeLocaleCode(l, builderLangAliases));
  const wantsEn = canonBuilderLangs.includes('en');
  const wantsZh = canonBuilderLangs.includes('zh');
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
      if (isMigratedRole(item.role)) continue;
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
      const missingNumber = findNumericConservationMismatch({ srcText: enVal, tgtText: cnSrc });
      if (missingNumber) {
        numericMismatches.push({ sectionNumber, rowIndex, field, missingNumber, cnSource: cnSrc, currentEn: enVal });
      }
      return;
    }
    if (!cnSrc || !enVal || hasCJK(enVal)) return;
    const missingNumber = findNumericConservationMismatch({ srcText: cnSrc, tgtText: enVal });
    if (missingNumber) {
      numericMismatches.push({ sectionNumber, rowIndex, field, missingNumber, cnSource: cnSrc, currentEn: enVal });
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
      const fidelity = (!isUntranslated && hasCJK(cnTrim))
        ? auditBilingualSegmentFidelity(cnTrim, enTrim, {
            sentenceTranslationRules: activePackRoot.sentenceTranslationRules || null,
            unitTokens: activePackRoot.unitFormattingRules?.unitTokens || null,
            negationRules: activePackRoot.sentenceTranslationRules?.negationRules || null
          })
        : { issues: [] };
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
    const fidelity = auditBilingualSegmentFidelity(cnTrim, enTrim, {
      sentenceTranslationRules: activePackRoot.sentenceTranslationRules || null,
      unitTokens: activePackRoot.unitFormattingRules?.unitTokens || null,
      negationRules: activePackRoot.sentenceTranslationRules?.negationRules || null
    });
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
      if (isMigratedRole(item.role) || item.role === 'SECTION_HEADER') continue;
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
        for (const iss of detectPunctuationMixedIssues(entry.text, {
          nonKvSemicolonHeadPattern: l1Policy?.punctuationPolicy?.nonKvSemicolonHeadPattern
            || activePackRoot?.punctuationPolicy?.nonKvSemicolonHeadPattern
            || null
        })) {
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
  const fingerprintCheck = verifyFactFingerprints(context1, { sections: annotatedSections }, {
    roleAliases: userGov?.policy?.roleAliases || activePackRoot?.ooxmlDomainRules?.roleAliases || { MIGRATED_TO_S2: 'MIGRATED' },
    excludedRenderRoles: userGov?.policy?.excludedRenderRoles || activePackRoot?.ooxmlDomainRules?.excludedRenderRoles || null,
    sourceLanguage,
    languageFieldSuffixes: userGov?.policy?.languageFieldSuffixes || activePackRoot?.ooxmlDomainRules?.languageFieldSuffixes || null,
    languageChannelAliases: builderLangAliases
  });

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
    sentenceTranslationRules: activePackRoot.sentenceTranslationRules || null,
    roleDisplayMap: activePackRoot.roleDisplayMap || null,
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
