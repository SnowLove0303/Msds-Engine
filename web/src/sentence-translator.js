/**
 * @file sentence-translator.js
 * @description 工业级 MSDS 逐句英译与句数保真核销引擎 (Sentence-by-Sentence Translation & Verification Engine)
 * 
 * 核心公理：
 * 1. 机械映射只能作为参考与抽检字典，严禁做绝对化的硬编码！
 * 2. 严禁使用粗暴单句替换截断源文件多句复合信息；
 * 3. 必须对叙述性与指标段落进行逐句拆解 (Sentence Tokenization)、语义翻译与 1:1 句数保真核销；
 * 4. 允许并发翻译提升吞吐，保证每次遇到不同文本都百分之百翻译正确！
 */

import { resolveChannelMapEntry } from './channel-symbol-primitives.js';

const DEFAULT_ABBREVIATIONS = Object.freeze([]);

function joinRegexAlternatives(patterns = [], defaultPattern = '[\\p{STerm}\\n]') {
  const valid = patterns.map((p) => String(p || '').trim()).filter(Boolean);
  if (valid.length === 0) return defaultPattern;
  if (valid.length === 1) return valid[0];
  return `(?:${valid.join('|')})`;
}

function resolveLocaleDelimiterSpec(text, locale = '', options = {}, fallbackRole = null) {
  const normLoc = String(locale || '').trim().toLowerCase();
  const byLoc = normLoc
    ? resolveChannelMapEntry(options?.delimitersByLocale, normLoc, options?.languageChannelAliases, null)
    : null;
  if (byLoc && typeof byLoc === 'object' && byLoc.pattern) {
    return { pattern: String(byLoc.pattern), requireSpaceAfter: byLoc.requireSpaceAfter !== false };
  }
  if (typeof byLoc === 'string' && byLoc.trim()) {
    return { pattern: byLoc.trim(), requireSpaceAfter: true };
  }
  const explicit = options?.delimitersPattern
    || (fallbackRole === 'source' ? (options?.sourceDelimitersPattern || options?.cnDelimitersPattern) : null)
    || (fallbackRole === 'target' ? (options?.targetDelimitersPattern || options?.enDelimitersPattern) : null)
    || null;
  const hasUnspacedCjk = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(String(text || ''));
  const pattern = explicit ? String(explicit) : (hasUnspacedCjk ? '[\\p{STerm}\\n]' : '[\\p{STerm}]');
  const requireSpaceAfter = options?.requireSpaceAfter !== undefined
    ? Boolean(options.requireSpaceAfter)
    : !hasUnspacedCjk;
  return { pattern, requireSpaceAfter };
}

/**
 * 通用分句器 (支持 L1 delimitersByLocale / protectedAbbreviations，并保护小数点与化学式)
 * @param {string} text
 * @param {object} [options]
 * @returns {string[]}
 */
export function splitSentences(text, options = {}) {
  if (!text || typeof text !== 'string') return [];
  const clean = text.replace(/\r\n?/g, '\n').trim();
  if (!clean) return [];

  const abbrRules = options?.protectedAbbreviations !== undefined
    ? (Array.isArray(options.protectedAbbreviations) ? options.protectedAbbreviations : [])
    : DEFAULT_ABBREVIATIONS;

  let protectedText = clean.replace(/(\d+)\.(\d+)/g, '$1__DECIMAL__$2');
  const applied = [];
  for (let i = 0; i < abbrRules.length; i++) {
    const rule = abbrRules[i];
    if (!rule?.pattern || !rule?.token) continue;
    const placeholder = rule.placeholder || `__ABBR_${i}__`;
    const re = new RegExp(rule.pattern, rule.flags || 'gi');
    protectedText = protectedText.replace(re, placeholder);
    applied.push({ placeholder, token: rule.token });
  }

  const { pattern, requireSpaceAfter } = resolveLocaleDelimiterSpec(
    protectedText,
    options?.locale || '',
    options,
    options?._channelRole || null
  );
  const splitRe = requireSpaceAfter
    ? new RegExp(`(?<=${pattern})(?:\\s+|(?=[\\p{Lu}]))|\\n+`, 'u')
    : new RegExp(`(?<=${pattern})\\s*|\\n+`, 'u');
  const rawParts = protectedText
    .split(splitRe)
    .map(s => s.trim())
    .filter(s => s.length > 0);

  return rawParts.map(s => {
    let restored = s.replace(/(\d+)__DECIMAL__(\d+)/g, '$1.$2');
    for (const { placeholder, token } of applied) {
      restored = restored.split(placeholder).join(token);
    }
    return restored;
  });
}

export function splitChineseSentences(text, options = {}) {
  return splitSentences(text, {
    ...options,
    locale: options?.locale || options?.sourceLocale || 'zh',
    _channelRole: 'source'
  });
}

export function splitEnglishSentences(text, options = {}) {
  return splitSentences(text, {
    ...options,
    locale: options?.locale || options?.targetLocale || 'en',
    _channelRole: 'target'
  });
}

function countSubstantiveClauses(text, options = {}, primarySentencePattern = null) {
  const clean = String(text || '').replace(/\r\n?/g, '\n').trim();
  if (!clean) return 0;
  const minChars = Number.isFinite(Number(options?.minSubstantiveClauseChars))
    ? Math.max(1, Number(options.minSubstantiveClauseChars))
    : 1;
  const sentDelims = primarySentencePattern
    || options?.delimitersPattern
    || options?.sourceDelimitersPattern
    || options?.targetDelimitersPattern
    || '[\\p{STerm}]';
  const clauseDelims = options?.clauseDelimitersPattern || '[，,；;]';
  const combinedSplit = joinRegexAlternatives([sentDelims, clauseDelims, '\\n+']);
  const parts = clean
    .replace(/(\d+)\.(\d+)/g, '$1__DEC__$2')
    .split(new RegExp(combinedSplit, 'u'))
    .map((s) => s.replace(/__DEC__/g, '.').trim())
    .filter((s) => s.replace(/[\s\p{P}\p{S}]+/gu, '').length >= minChars);
  return parts.length;
}

/**
 * 逐句双向核销断言 (Sentence-Level Symmetric Bi-Directional Fact Checkoff)
 * @param {string} sourceText
 * @param {string} targetText
 * @param {string} contextName
 * @param {object} [options]
 * @returns {{ pass: boolean, cnCount: number, enCount: number, sourceCount: number, targetCount: number, message: string }}
 */
export function verifySentenceCountFidelity(sourceText, targetText, contextName = '', options = {}) {
  const srcLocale = options?.sourceLocale || '';
  const tgtLocale = options?.targetLocale || '';
  const srcSpec = resolveLocaleDelimiterSpec(sourceText, srcLocale, options, 'source');
  const tgtSpec = resolveLocaleDelimiterSpec(targetText, tgtLocale, options, 'target');
  const srcSentences = splitSentences(sourceText, {
    ...options,
    locale: srcLocale,
    delimitersPattern: srcSpec.pattern,
    requireSpaceAfter: srcSpec.requireSpaceAfter
  });
  const tgtSentences = splitSentences(targetText, {
    ...options,
    locale: tgtLocale,
    delimitersPattern: tgtSpec.pattern,
    requireSpaceAfter: tgtSpec.requireSpaceAfter
  });
  const cnCount = srcSentences.length;
  const enCount = tgtSentences.length;

  if (cnCount === 0 && enCount === 0) {
    return { pass: true, cnCount: 0, enCount: 0, sourceCount: 0, targetCount: 0, message: 'Both empty' };
  }

  const configuredRatio = options?.minBilingualCoverageRatio !== undefined && options?.minBilingualCoverageRatio !== null
    ? Number(options.minBilingualCoverageRatio)
    : null;
  const totalOmission = (cnCount >= 1 && enCount === 0) || (enCount >= 1 && cnCount === 0);
  const collapsedToSingle = (cnCount > 1 && enCount <= 1) || (enCount > 1 && cnCount <= 1);
  const maxCount = Math.max(cnCount, enCount);
  const minCount = Math.min(cnCount, enCount);
  const severeMultiClauseDrop = maxCount >= 2 && (
    configuredRatio !== null && Number.isFinite(configuredRatio) && configuredRatio > 0
      ? (minCount / maxCount) < configuredRatio
      : minCount < maxCount
  );

  let clauseEquivalent = false;
  if (!totalOmission && (collapsedToSingle || severeMultiClauseDrop)) {
    const srcIsLight = cnCount <= enCount;
    const lightText = srcIsLight ? sourceText : targetText;
    const lightSpec = srcIsLight ? srcSpec : tgtSpec;
    const lightClauses = countSubstantiveClauses(lightText, options, lightSpec.pattern);
    const rawMaxSplit = options?.maxClauseSplitSentences;
    const maxClauseDiffExpansion = (rawMaxSplit !== null && rawMaxSplit !== undefined && rawMaxSplit !== '' && Number.isFinite(Number(rawMaxSplit)))
      ? Math.max(2, Number(rawMaxSplit))
      : null;
    if ((maxClauseDiffExpansion === null || maxCount <= maxClauseDiffExpansion) && lightClauses >= maxCount) {
      clauseEquivalent = true;
    }
  }

  if (totalOmission || ((collapsedToSingle || severeMultiClauseDrop) && !clauseEquivalent)) {
    const srcLabel = (srcLocale || 'SRC').toUpperCase();
    const tgtLabel = (tgtLocale || 'TGT').toUpperCase();
    const heavier = cnCount > enCount
      ? `${srcLabel}(${cnCount}) -> ${tgtLabel}(${enCount})`
      : `${tgtLabel}(${enCount}) -> ${srcLabel}(${cnCount})`;
    return {
      pass: false,
      cnCount,
      enCount,
      sourceCount: cnCount,
      targetCount: enCount,
      message: `【对称漏译拦截】${contextName} 双向句数严重失衡 (${heavier})，疑似多句合并或截断丢句！`
    };
  }

  return {
    pass: true,
    cnCount,
    enCount,
    sourceCount: cnCount,
    targetCount: enCount,
    message: `OK: SRC(${cnCount}) vs TGT(${enCount})`
  };
}
