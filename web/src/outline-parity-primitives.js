/**
 * Pure L2 Outline Parity, Provenance & Advisory Primitives (outline-parity-primitives.js)
 * Zero business, locale, template, or product literals; all patterns flow via L1 parameters.
 */

import { normalizeRoleKey } from './topology-classification-schema.js';

function compileStrictRegex(pattern, flags = 'i', fieldName = 'regex') {
  if (!pattern) return null;
  if (pattern instanceof RegExp) return pattern;
  try {
    return new RegExp(String(pattern), flags);
  } catch (err) {
    throw new Error(`[OUTLINE_PRIMITIVES_CONFIG_ERROR] Invalid L1 regex in ${fieldName}: ${err?.message || err}`);
  }
}

export const LABEL_SEQ_PREFIX_RE = /^(\d+(?:\.\d+)+|\d+[.、])(?:([.\s\t]+)|(?=\p{Lu}\p{Ll}{2,}|[\u4e00-\u9fff\u3040-\u30ff\uac00-\ud7af]))(.*)$/u;

/**
 * 剥离前导显式序号前缀（多段 X.Y / X.Y.Z 或带定界符的 1. / 1、），避免误伤 10% / 50 mg/kg / 2-Phase / 3.5mm 等数值量词前缀。
 */
export function splitLabelSequencePrefix(text = '') {
  const raw = String(text || '').trim();
  if (!raw) return { seqPrefix: '', separator: '', stem: '' };
  const m = raw.match(LABEL_SEQ_PREFIX_RE);
  if (!m) return { seqPrefix: '', separator: '', stem: raw };
  return {
    seqPrefix: m[1] || '',
    separator: m[2] || '',
    stem: (m[3] || '').trim()
  };
}

/**
 * 识别多段显式序号标题（如 2.1 / 1.2État physique:），统一排除 3.5mm / 3.5MPa / 2.5D 等计量前缀。
 */
export function parseMultiSegmentSeqHeading(text = '') {
  const { seqPrefix, separator, stem } = splitLabelSequencePrefix(text);
  if (!seqPrefix || !stem || !/^\d+(?:\.\d+)+$/.test(seqPrefix)) return null;
  return { seqPrefix, separator, stem };
}

export function normalizeHeadingStem(text = '') {
  return String(splitLabelSequencePrefix(text).stem || '')
    .replace(/[：:。.!?,，\s\u3000]+$/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
}

function normalizeOutlineContentKey(text = '') {
  return String(text || '')
    .replace(/[：:。.!?,，;；\s\u3000]+$/gu, '')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLowerCase();
}

/**
 * Stitch soft-wrapped prose continuation fragments inside outline blocks.
 * Never merges across numbered headings, configured header/start boundaries, or parenthetical blocks.
 */
export function stitchSoftWrappedOutlineLines(lines = [], options = {}) {
  const list = Array.isArray(lines) ? lines : [];
  const nextLineStartRe = options instanceof RegExp
    ? options
    : compileStrictRegex(options?.nextLineStartPattern, 'i', 'nextLineStartPattern');
  const continuationStartRe = !(options instanceof RegExp)
    ? compileStrictRegex(options?.continuationStartPattern, '', 'continuationStartPattern')
    : null;
  const headingLineRe = !(options instanceof RegExp)
    ? compileStrictRegex(options?.headingLinePattern, 'i', 'headingLinePattern')
    : null;
  const isHeadingFn = !(options instanceof RegExp) && typeof options?.isHeadingFn === 'function'
    ? options.isHeadingFn
    : null;

  const out = [];
  const sentenceEndRe = /[。.!?:：;；]$/u;
  const commaOrHyphenWrapRe = /[,，、\-–—]$/u;
  const numberedHeadingRe = /^(?:[1-9]\d*(?:\.\d+)+(?:[\s.\t]+(?=[A-Z\u4e00-\u9fff])|(?=\s*[\u4e00-\u9fff])|[\s\t]+(?=\d+\.))|[1-9]\d*\.(?:[\s\t]+(?=[A-Z\u4e00-\u9fff])|(?=\s*[\u4e00-\u9fff])))/;
  const codeOrBulletStartRe = /^(?:[1-9]\d*(?:\.\d+)+\s+[A-Z\u4e00-\u9fff]|[A-Z]{1,4}\d{2,4}\b|[•●▪\-*]\s|\(\d+\)\s)/u;

  for (let i = 0; i < list.length; i++) {
    const curr = String(list[i] ?? '').trim();
    if (!curr) {
      out.push(curr);
      continue;
    }
    const prevIdx = out.length - 1;
    const prev = prevIdx >= 0 ? String(out[prevIdx] || '').trim() : '';

    const prevIsHeading = Boolean(
      prev
      && (numberedHeadingRe.test(prev)
        || (headingLineRe && headingLineRe.test(prev))
        || (isHeadingFn && isHeadingFn(prev)))
    );
    const currMatchesCont = (continuationStartRe ? continuationStartRe.test(curr) : /^[a-z]/u.test(curr))
      || (commaOrHyphenWrapRe.test(prev) && /^[\u4e00-\u9fffA-Za-z0-9]/u.test(curr));

    const canStitch = Boolean(
      prev
      && !prevIsHeading
      && !sentenceEndRe.test(prev)
      && !codeOrBulletStartRe.test(curr)
      && !(nextLineStartRe && nextLineStartRe.test(curr))
      && currMatchesCont
    );
    if (canStitch) {
      const joinWithSpace = /[A-Za-z0-9,)\]]$/.test(prev) && /^[A-Za-z0-9(]/.test(curr);
      out[prevIdx] = (joinWithSpace ? `${prev} ${curr}` : `${prev}${curr}`).replace(/\s+/g, ' ').trim();
    } else {
      out.push(curr);
    }
  }
  return out;
}

/**
 * Remove duplicate unnumbered heading stems appearing directly before the first
 * matching numbered parent item (exact normalized stem equality only).
 */
export function prunePreParentDuplicateStems(lines = [], seqPatternInput = null) {
  const list = Array.isArray(lines) ? lines : [];
  const seqRe = compileStrictRegex(
    seqPatternInput || '^\\s*(\\d+(?:\\.\\d+)+)(?:[\\s.\\t]+|(?=[A-Za-z\\u4e00-\\u9fff]))(.+)$',
    'u',
    'seqPattern'
  );
  const firstSeqIdx = list.findIndex((l) => seqRe.test(String(l || '').trim()));
  if (firstSeqIdx <= 0) return list;
  const firstMatch = String(list[firstSeqIdx] || '').trim().match(seqRe);
  const rawTitle = firstMatch ? (firstMatch[2] ?? firstMatch[1]) : '';
  const firstStem = normalizeHeadingStem(rawTitle);
  if (!firstStem) return list;

  return list.filter((line, idx) => {
    if (idx >= firstSeqIdx) return true;
    const stem = normalizeHeadingStem(line);
    return stem !== firstStem;
  });
}

const OUTLINE_PARENT_ROLES = new Set([
  'SEQUENCED_LABEL',
  'SEQ_LABEL',
  'PARENT_LABEL',
  'PARENT_HEADER',
  'SECTION_HEADER'
]);

/**
 * Validate outline hierarchy so no indented child (VALUE_LINE or SUB_LABEL with lvl>0)
 * precedes an active parent node. Reuses SSOT normalizeRoleKey.
 */
export function hasOrphanIndentedChildBeforeParent(nodes = []) {
  let hasParent = false;
  for (const node of (Array.isArray(nodes) ? nodes : [])) {
    const rawRk = String(node?.roleParamsKey || node?.roleKey || node?.role || '');
    const upperRaw = rawRk.toUpperCase();
    const rk = normalizeRoleKey(rawRk);
    const lvl = Number(node?.hierarchyLevel ?? 0);
    if (
      OUTLINE_PARENT_ROLES.has(upperRaw)
      || OUTLINE_PARENT_ROLES.has(rk)
      || (rk === 'SUB_LABEL' && lvl === 0)
    ) {
      hasParent = true;
      continue;
    }
    if (!hasParent && ((rk === 'VALUE_LINE' || rk === 'SUB_LABEL') && lvl > 0)) {
      return { orphan: true, node };
    }
  }
  return { orphan: false, node: null };
}

function extractTopicTokens(s = '') {
  const matches = String(s || '').match(/[A-Za-z]{2,}\s*[-/]?\s*\d[\w.-]*|\d{3,}/g) || [];
  return matches.map((tok) => tok.replace(/\s+/g, '').toLowerCase());
}

/**
 * Guard submissions against unbacked claims of user rulings without structured userRulings provenance.
 * Consumes external L1 `claimPattern` strictly; never hardcodes language wordlists or swallows invalid regex.
 */
export function findUnbackedUserRulingClaim({
  notes = [],
  userRulings = null,
  claimPattern = null,
  failClosedOnMissingPattern = false
} = {}) {
  if (!claimPattern) {
    if (failClosedOnMissingPattern) {
      throw new Error('[OUTLINE_PRIMITIVES_CONFIG_ERROR] unbackedRulingClaimPattern is required when user-ruling guard is enforced.');
    }
    return { blocked: false, excerpts: [] };
  }
  const re = compileStrictRegex(claimPattern, 'i', 'claimPattern');
  const noteItems = (Array.isArray(notes) ? notes : []).map((n) => (
    typeof n === 'object' && n !== null
      ? { text: String(n.text || '').trim(), section: n.section ?? null, topic: String(n.topic || '').trim() }
      : { text: String(n || '').trim(), section: null, topic: '' }
  ));

  const matchedNotes = noteItems.filter((item) => item.text && re.test(item.text));
  if (matchedNotes.length === 0) return { blocked: false, excerpts: [] };

  const validRulings = Array.isArray(userRulings)
    ? userRulings.filter((r) => {
        const hasDecision = Boolean(String(r?.ruling || r?.decision || '').trim());
        const hasSource = Boolean(String(r?.source || r?.reviewer || '').trim());
        const hasSec = r?.section !== undefined && r?.section !== null && String(r.section).trim() !== '';
        const hasTopic = Boolean(String(r?.topic || '').trim());
        return hasDecision && hasSource && (hasSec || hasTopic);
      })
    : [];

  const uncovered = matchedNotes.filter((item) => {
    if (validRulings.length === 0) return true;
    const itemSec = item.section !== null && item.section !== undefined && String(item.section).trim() !== ''
      ? String(item.section).trim()
      : null;
    const itemTopicLow = item.topic.toLowerCase();
    const itemIds = extractTopicTokens(`${item.topic} ${item.text}`);

    return !validRulings.some((r) => {
      const rSec = r?.section !== undefined && r?.section !== null && String(r.section).trim() !== ''
        ? String(r.section).trim()
        : null;
      const rTopic = String(r?.topic || '').trim().toLowerCase();
      const rIds = extractTopicTokens(r?.topic || '');
      const topicMatchesTextOrField = () => {
        if (!rTopic) return false;
        const combinedFieldAndText = `${itemTopicLow} ${item.text.toLowerCase()}`;
        if (combinedFieldAndText.includes(rTopic)) return true;
        if (itemTopicLow && rTopic.includes(itemTopicLow)) return true;
        if (itemIds.length > 0 && rIds.length > 0) {
          return itemIds.some((id) => rIds.some((rid) => rid.includes(id) || id.includes(rid)));
        }
        return false;
      };

      if (itemSec !== null) {
        if (rSec === null || rSec !== itemSec) return false;
        return rTopic ? topicMatchesTextOrField() : true;
      }
      return Boolean(rSec === null && rTopic && topicMatchesTextOrField());
    });
  });

  if (uncovered.length === 0) return { blocked: false, excerpts: [] };
  return {
    blocked: true,
    code: 'AGENT_FABRICATED_USER_RULING_BLOCKED',
    excerpts: uncovered.map((u) => u.text.slice(0, 120))
  };
}

/**
 * Evaluate L1 advisory pattern rules strictly read-only. Explicit error on invalid L1 regex.
 */
export function scanAdvisoryPolicies(text = '', sectionNumber = null, advisoryRules = []) {
  const src = String(text || '');
  if (!src || !Array.isArray(advisoryRules) || advisoryRules.length === 0) return [];
  const findings = [];
  const seen = new Set();
  for (const rule of advisoryRules) {
    if (!rule?.pattern) continue;
    const hasSec = sectionNumber !== null && sectionNumber !== undefined;
    if (rule.sectionHint && hasSec && String(rule.sectionHint) !== String(sectionNumber)) continue;
    if (rule.sectionHint && !hasSec) continue;
    const re = compileStrictRegex(rule.pattern, rule.flags || 'i', `advisoryRule:${rule.id || rule.code}`);
    const m = src.match(re);
    if (m) {
      const key = `${rule.id || rule.code}::${sectionNumber ?? ''}`;
      if (seen.has(key)) continue;
      seen.add(key);
      findings.push({
        severity: 'POLICY_ADVISORY',
        code: rule.code || 'POLICY_ADVISORY',
        ruleId: rule.id || null,
        sectionNumber,
        matched: m[0],
        message: String(rule.message || '').replace(/\{match\}/g, m[0])
      });
    }
  }
  return findings;
}

/**
 * Shared SSOT key:value outline boundary parser (reused by normalization, pruning, and classifier).
 */
export function parseOutlineKv(line = '', { maxLabelChars = 45, maxNumericPrefixDigits = 2 } = {}) {
  const raw = String(line || '');
  const m = raw.match(new RegExp(`^([^：:\\r\\n]{1,${Number(maxLabelChars) || 45}}?)([：:])(\\s*)(.*)$`));
  if (!m) return null;
  const trimmedHead = m[1].trim();
  const numRe = new RegExp(`^\\d{1,${Number(maxNumericPrefixDigits) || 2}}$`);
  if (/[。；！？!?]/.test(m[1]) || /^(?:https?|ftp)$/i.test(trimmedHead) || numRe.test(trimmedHead)) return null;
  return {
    label: trimmedHead,
    rawLabel: m[1].trimEnd(),
    colon: m[2],
    whitespace: m[3] || '',
    value: (m[4] || '').trim()
  };
}

/**
 * Conditionally prune redundant empty placeholder values from promoted parent outline
 * headings (inline "Parent: None" or immediate orphan child "None") strictly when
 * substantive child lines exist inside the same parent scope. Never strips leaf KV rows
 * or childless parents. Consumes external L1 emptyValueMarkers (zero hardcoded literals).
 */
export function prunePromotedParentEmptyValues(lines = [], options = {}) {
  const list = Array.isArray(lines) ? lines.map((l) => String(l ?? '').trim()).filter(Boolean) : [];
  if (list.length === 0) return [];
  const rawMarkers = Array.isArray(options?.emptyValueMarkers) ? options.emptyValueMarkers : [];
  if (rawMarkers.length === 0) return list;

  const normEmpty = (s) => String(s || '').trim().replace(/[。．.\s]+$/u, '').trim().toLowerCase();
  const emptySet = new Set(rawMarkers.map(normEmpty).filter(Boolean));
  if (emptySet.size === 0) return list;

  const seqRe = compileStrictRegex(
    options?.seqPattern || '^\\s*(\\d+(?:\\.\\d+)+)(?:[.\\s\\t]+|(?=\\p{Lu}\\p{Ll}{2,}|[\\u4e00-\\u9fff\\u3040-\\u30ff\\uac00-\\ud7af]))(.+)$',
    'u',
    'seqPattern'
  );
  const customIsParent = typeof options?.isParentPredicate === 'function' ? options.isParentPredicate : null;
  const extractSeqDepth = (line) => {
    const m = String(line || '').match(seqRe);
    return m ? m[1].split('.').filter(Boolean).length : 0;
  };
  const isParentLine = (line, idx) => (
    seqRe.test(line) || Boolean(customIsParent && customIsParent(line, idx, list))
  );
  const isScopeBoundary = (candidateLine, idx, parentDepth) => {
    if (!isParentLine(candidateLine, idx)) return false;
    const candDepth = extractSeqDepth(candidateLine);
    if (parentDepth > 0 && candDepth > parentDepth) {
      return false;
    }
    return true;
  };
  const isSubstantiveChildLine = (line) => {
    if (!line) return false;
    if (seqRe.test(line) || parseOutlineKv(line)) return true;
    return !emptySet.has(normEmpty(line));
  };

  const out = [];
  for (let i = 0; i < list.length; i++) {
    const cur = list[i];
    if (!isParentLine(cur, i)) {
      out.push(cur);
      continue;
    }

    const parentDepth = extractSeqDepth(cur);
    let scopeEnd = i + 1;
    while (scopeEnd < list.length && !isScopeBoundary(list[scopeEnd], scopeEnd, parentDepth)) {
      scopeEnd++;
    }
    const children = list.slice(i + 1, scopeEnd);
    if (!children.some(isSubstantiveChildLine)) {
      out.push(cur);
      continue;
    }

    const parentKv = parseOutlineKv(cur);
    if (parentKv && parentKv.value && emptySet.has(normEmpty(parentKv.value))) {
      out.push(parentDepth > 0 ? parentKv.label : `${parentKv.label}${parentKv.colon}`);
    } else {
      out.push(cur);
    }

    let skippingLeadingOrphans = true;
    for (const ch of children) {
      const chKv = parseOutlineKv(ch);
      if (skippingLeadingOrphans && !chKv && !seqRe.test(ch) && emptySet.has(normEmpty(ch))) {
        continue;
      }
      skippingLeadingOrphans = false;
      out.push(ch);
    }
    i = scopeEnd - 1;
  }
  return out;
}

function extractBlockAnchorParts(line, anchorRe) {
  const s = String(line || '').trim();
  if (!s) return null;
  const kv = parseOutlineKv(s);
  if (kv && anchorRe.test(kv.label)) {
    return {
      header: `${kv.label}${kv.colon}`,
      inlineDesc: kv.value || null
    };
  }
  if (anchorRe.test(s)) {
    return { header: s, inlineDesc: null };
  }
  return null;
}

function mergeClausesIntoDescription(descLine, appendClauses = [], rule = {}) {
  if (!appendClauses.length) return descLine;
  const base = String(descLine || '').replace(/[，,；;。.\s]+$/u, '').trim();
  const normBase = normalizeOutlineContentKey(base);
  const sep = rule.joinSeparator ?? ', ';
  const suffix = rule.joinedSuffix ?? '';
  const uniqueParts = [];

  for (const rawClause of appendClauses) {
    let clean = String(rawClause || '').replace(/[，,；;。.\s]+$/u, '').trim();
    if (!clean) continue;
    if (rule.lowercaseAppendedAsciiStart && base) {
      clean = clean.replace(/^[A-Z](?=[a-z])/, (ch) => ch.toLowerCase());
    }
    const normClause = normalizeOutlineContentKey(clean);
    if (normClause && (normBase.includes(normClause) || uniqueParts.some((p) => normalizeOutlineContentKey(p) === normClause))) {
      continue;
    }
    uniqueParts.push(clean);
  }
  if (uniqueParts.length === 0) {
    if (!base) return descLine;
    return suffix ? `${base}${suffix}` : descLine;
  }
  const merged = [base, ...uniqueParts].filter(Boolean).join(sep);
  return suffix && !merged.endsWith(suffix) ? `${merged}${suffix}` : merged;
}

function consolidateSingleBlock(anchorInfo, rawChildren, rule, compiled) {
  const blockLines = anchorInfo.inlineDesc ? [anchorInfo.inlineDesc, ...rawChildren] : [...rawChildren];
  const hasModifier = blockLines.some((l) => compiled.appendRes.some((re) => re.test(l)));
  const hasChildGroup = blockLines.some((l) => compiled.childHdrRes.some((re) => re.test(l)));
  if (!hasModifier && (!hasChildGroup || blockLines.length <= 1)) {
    return null;
  }

  const preChildLines = [];
  const postChildLines = [];
  const appendClauses = [];
  const childGroupLines = [];
  const coveredChildKeys = new Set();
  let inChildGroup = false;
  let hasSeenChildGroup = false;

  for (const bl of blockLines) {
    if (compiled.appendRes.some((re) => re.test(bl))) {
      inChildGroup = false;
      appendClauses.push(bl);
      continue;
    }
    if (compiled.childHdrRes.some((re) => re.test(bl))) {
      hasSeenChildGroup = true;
      childGroupLines.push(bl);
      const kv = parseOutlineKv(bl);
      if (kv && kv.value) {
        kv.value.split(/[；;]/).map((x) => normalizeOutlineContentKey(x)).filter(Boolean).forEach((k) => coveredChildKeys.add(k));
        inChildGroup = false;
      } else {
        inChildGroup = true;
      }
      continue;
    }
    if (inChildGroup) {
      const kv = parseOutlineKv(bl);
      if (kv) {
        inChildGroup = false;
      } else {
        const nk = normalizeOutlineContentKey(bl);
        if (compiled.dedupeTrailing && nk && coveredChildKeys.has(nk)) {
          continue;
        }
        if (nk) coveredChildKeys.add(nk);
        childGroupLines.push(bl);
        continue;
      }
    }
    if (compiled.dedupeTrailing && childGroupLines.length > 0 && coveredChildKeys.has(normalizeOutlineContentKey(bl))) {
      continue;
    }
    if (hasSeenChildGroup) {
      postChildLines.push(bl);
    } else {
      preChildLines.push(bl);
    }
  }

  if (preChildLines.length > 0 && appendClauses.length > 0) {
    preChildLines[0] = mergeClausesIntoDescription(preChildLines[0], appendClauses, rule);
  } else if (preChildLines.length === 0 && appendClauses.length > 0) {
    preChildLines.push(mergeClausesIntoDescription('', appendClauses, rule));
  }

  return [anchorInfo.header, ...preChildLines, ...childGroupLines, ...postChildLines];
}

/**
 * Consolidate multi-line declared container note blocks via L1 rules:
 * merges trailing modifier/threshold clauses onto the lead description before
 * child sub-groups and drops intra-block redundant trailing duplicates.
 * Zero hardcoded domain literals; no-op when modifiers and child groups are absent.
 */
export function consolidateOutlineNoteBlocks(lines = [], rules = []) {
  let current = Array.isArray(lines) ? lines.map((l) => String(l ?? '').trim()).filter(Boolean) : [];
  const ruleList = Array.isArray(rules) ? rules : [];
  if (current.length === 0 || ruleList.length === 0) return current;

  for (let rIdx = 0; rIdx < ruleList.length; rIdx++) {
    const rule = ruleList[rIdx];
    if (!rule || rule.enabled === false) continue;
    if (!rule.anchorPattern) {
      throw new Error(`[OUTLINE_PRIMITIVES_CONFIG_ERROR] noteConsolidationRule[${rIdx}] requires anchorPattern`);
    }
    const anchorRe = compileStrictRegex(rule.anchorPattern, rule.anchorFlags || 'i', `noteRule[${rIdx}].anchorPattern`);
    const boundaryRe = rule.blockBoundaryPattern
      ? compileStrictRegex(rule.blockBoundaryPattern, 'i', `noteRule[${rIdx}].blockBoundaryPattern`)
      : null;
    const appendRes = (Array.isArray(rule.appendToDescPatterns) ? rule.appendToDescPatterns : [])
      .map((p, k) => compileStrictRegex(p, 'i', `noteRule[${rIdx}].appendToDescPatterns[${k}]`));
    const childHdrRes = (Array.isArray(rule.childGroupHeaderPatterns) ? rule.childGroupHeaderPatterns : [])
      .map((p, k) => compileStrictRegex(p, 'i', `noteRule[${rIdx}].childGroupHeaderPatterns[${k}]`));
    const compiled = {
      appendRes,
      childHdrRes,
      dedupeTrailing: rule.dedupeTrailingWithinBlock !== false
    };

    const next = [];
    for (let i = 0; i < current.length; i++) {
      const anchorInfo = extractBlockAnchorParts(current[i], anchorRe);
      if (!anchorInfo) {
        next.push(current[i]);
        continue;
      }
      let endIdx = i + 1;
      while (endIdx < current.length) {
        const cand = current[endIdx];
        if (parseMultiSegmentSeqHeading(cand) || Boolean(extractBlockAnchorParts(cand, anchorRe)) || (boundaryRe && boundaryRe.test(cand))) {
          break;
        }
        endIdx++;
      }
      const consolidated = consolidateSingleBlock(anchorInfo, current.slice(i + 1, endIdx), rule, compiled);
      if (consolidated) {
        next.push(...consolidated);
      } else {
        next.push(...current.slice(i, endIdx));
      }
      i = endIdx - 1;
    }
    current = next;
  }
  return current;
}

/**
 * Derive purely structural container-nesting and hanging-header preservation hints
 * from injected L1 labelMappings and noteConsolidationRules.
 */
export function buildOutlineGroupHierarchyHints(labelMappings = [], consolidationRules = []) {
  const nestedGroupParents = {};
  const containerStems = [];
  const preservePatterns = [];
  const nestedChildParentPairs = [];

  const addParentLink = (childLabel, parentLabel) => {
    const childStem = normalizeHeadingStem(childLabel);
    const parentStem = normalizeHeadingStem(parentLabel);
    if (!childStem || !parentStem || childStem === parentStem) return;
    if (!nestedGroupParents[childStem]) nestedGroupParents[childStem] = [];
    if (!nestedGroupParents[childStem].includes(parentStem)) {
      nestedGroupParents[childStem].push(parentStem);
    }
  };

  for (const m of (Array.isArray(labelMappings) ? labelMappings : [])) {
    if (!m || m.enabled === false) continue;
    const rawParent = String(m.parentGroup || '').trim();
    if (!rawParent || parseMultiSegmentSeqHeading(rawParent)) continue;
    const pStem = normalizeHeadingStem(rawParent);
    if (pStem && !containerStems.includes(pStem)) {
      containerStems.push(pStem);
      const esc = rawParent.replace(/[：:\s]+$/, '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      if (esc) preservePatterns.push(esc);
    }
    if (Number(m.hierarchyLevel) >= 2 || m.targetRole === 'SUB_LABEL') {
      const cands = [m.sourceLabel, m.targetLabel, ...(Array.isArray(m.aliases) ? m.aliases : [])];
      cands.forEach((c) => addParentLink(c, rawParent));
    }
  }

  for (let i = 0; i < (Array.isArray(consolidationRules) ? consolidationRules.length : 0); i++) {
    const rule = consolidationRules[i];
    if (!rule || rule.enabled === false || !rule.anchorPattern) continue;
    const parentRe = compileStrictRegex(rule.anchorPattern, rule.anchorFlags || 'i', `hierarchyRule[${i}].anchorPattern`);
    preservePatterns.push(String(rule.anchorPattern).trim().replace(/^\^/, '').replace(/\$$/, ''));
    for (let k = 0; k < (Array.isArray(rule.childGroupHeaderPatterns) ? rule.childGroupHeaderPatterns.length : 0); k++) {
      const childPat = rule.childGroupHeaderPatterns[k];
      if (!childPat) continue;
      nestedChildParentPairs.push({
        parentRe,
        childRe: compileStrictRegex(childPat, 'i', `hierarchyRule[${i}].childGroupHeaderPatterns[${k}]`)
      });
    }
  }

  return {
    nestedGroupParents,
    nestedChildParentPairs,
    containerStems,
    preserveHangingPattern: preservePatterns.length > 0
      ? `^(?:${preservePatterns.join('|')})[：:]?$`
      : null
  };
}

/**
 * Resolve target hierarchyLevel when a sub-group header declares nesting under
 * an active open container level in `openGroupsByLevel`, returning null when
 * no declared parent matches.
 */
export function resolveDeclaredNestedGroupLevel({
  rawLine = '',
  openGroupsByLevel = null,
  nestedGroupParents = null,
  nestedChildParentPairs = null
} = {}) {
  if (!(openGroupsByLevel instanceof Map) || openGroupsByLevel.size === 0) return null;
  const lineStr = String(rawLine || '').trim();
  const childStem = normalizeHeadingStem(lineStr);
  if (!lineStr || !childStem) return null;

  const parentMap = nestedGroupParents && typeof nestedGroupParents === 'object' ? nestedGroupParents : {};
  const pairs = Array.isArray(nestedChildParentPairs) ? nestedChildParentPairs : [];
  const levelsDesc = Array.from(openGroupsByLevel.keys()).sort((a, b) => b - a);

  for (const pLvl of levelsDesc) {
    const openGroup = openGroupsByLevel.get(pLvl);
    if (!openGroup) continue;
    const allowedParents = parentMap[childStem];
    if (Array.isArray(allowedParents) && allowedParents.includes(openGroup.stem)) {
      return pLvl + 1;
    }
    if (pairs.some((pair) => pair.parentRe?.test(openGroup.raw) && pair.childRe?.test(lineStr))) {
      return pLvl + 1;
    }
  }
  return null;
}


