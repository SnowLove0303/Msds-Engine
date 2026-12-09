/**
 * Generic Oracle Invariant Matcher & Audit Report Context Classifier (L2 SSOT Primitive).
 *
 * All domain tokens (affirmative verdicts, defect markers, negation prefixes,
 * accusation predicates, and conjunctive/disjunctive co-occurrence rules)
 * MUST be supplied externally via L1 oracle JSON.
 */

const TABLE_SEPARATOR_RE = /^\|(?:\s*:?-+:?\s*\|)+$/;
const ASCII_WORD_CHAR_RE = /[A-Za-z0-9_]/;
const PRE_NEGATION_DISALLOWED_CHAR_RE = /[A-Za-z0-9_.-]/;

function normalizeVerdictToken(rawCell) {
  return String(rawCell || '')
    .replace(/[`*_]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

function isWordBoundaryOk(text, startIdx, length, token, enforceAsciiWordBoundary) {
  if (!enforceAsciiWordBoundary) return true;
  if (ASCII_WORD_CHAR_RE.test(token[0]) && startIdx > 0 && ASCII_WORD_CHAR_RE.test(text[startIdx - 1])) {
    return false;
  }
  const endIdx = startIdx + length;
  if (ASCII_WORD_CHAR_RE.test(token[token.length - 1]) && endIdx < text.length && ASCII_WORD_CHAR_RE.test(text[endIdx])) {
    return false;
  }
  return true;
}

function isPrecededByNegation(text, matchIdx, negationPrefixes, caseInsensitive) {
  if (!Array.isArray(negationPrefixes) || negationPrefixes.length === 0 || matchIdx <= 0) {
    return false;
  }

  let wsEnd = matchIdx;
  while (wsEnd > 0 && /\s/.test(text[wsEnd - 1])) {
    wsEnd--;
  }
  const hadTrailingWs = wsEnd < matchIdx;

  let maxPrefBodyLen = 0;
  for (const rawPref of negationPrefixes) {
    if (typeof rawPref !== 'string') continue;
    const bodyLen = rawPref.replace(/\s+$/, '').replace(/\s+/g, ' ').length;
    if (bodyLen > maxPrefBodyLen) maxPrefBodyLen = bodyLen;
  }
  if (maxPrefBodyLen === 0) return false;

  let logicalLen = 0;
  let sliceStart = wsEnd;
  let prevWasWs = false;
  while (sliceStart > 0 && logicalLen < maxPrefBodyLen + 1) {
    const chIsWs = /\s/.test(text[sliceStart - 1]);
    sliceStart--;
    if (!chIsWs || !prevWasWs) {
      logicalLen++;
    }
    prevWasWs = chIsWs;
  }

  const rawWindow = text.slice(sliceStart, wsEnd);
  const windowNorm = (caseInsensitive ? rawWindow.toLowerCase() : rawWindow).replace(/\s+/g, ' ');

  for (const rawPref of negationPrefixes) {
    if (typeof rawPref !== 'string' || rawPref.length === 0) continue;
    const requiresWs = /\s$/.test(rawPref);
    if (requiresWs && !hadTrailingWs) continue;

    const prefNorm = (caseInsensitive ? rawPref.toLowerCase() : rawPref)
      .replace(/\s+$/, '')
      .replace(/\s+/g, ' ');
    if (prefNorm.length === 0 || !windowNorm.endsWith(prefNorm)) continue;

    if (ASCII_WORD_CHAR_RE.test(prefNorm[0])) {
      const prefStart = windowNorm.length - prefNorm.length;
      if (prefStart > 0 && PRE_NEGATION_DISALLOWED_CHAR_RE.test(windowNorm[prefStart - 1])) {
        continue;
      }
    }
    return true;
  }
  return false;
}

function matchTokenWithPolicy(text, token, { caseInsensitive = false, asciiWordBoundary = false, negationPrefixes = null } = {}) {
  if (!text || typeof token !== 'string' || token.length === 0) return false;
  const haystack = caseInsensitive ? text.toLowerCase() : text;
  const needle = caseInsensitive ? token.toLowerCase() : token;

  let searchFrom = 0;
  while (searchFrom <= haystack.length - needle.length) {
    const idx = haystack.indexOf(needle, searchFrom);
    if (idx === -1) return false;

    const boundaryOk = isWordBoundaryOk(haystack, idx, needle.length, needle, asciiWordBoundary);
    const negated = boundaryOk && isPrecededByNegation(haystack, idx, negationPrefixes, caseInsensitive);
    if (boundaryOk && !negated) {
      return true;
    }
    searchFrom = idx + 1;
  }
  return false;
}

function findMatchedTokenWithPolicy(text, tokens, options = {}) {
  if (!Array.isArray(tokens) || !text) return null;
  for (const token of tokens) {
    if (matchTokenWithPolicy(text, token, options)) {
      return token;
    }
  }
  return null;
}

function validateLintPolicy(lintPolicy, { contextLabel = 'oracle.lintPolicy' } = {}) {
  if (!lintPolicy || typeof lintPolicy !== 'object' || Array.isArray(lintPolicy)) {
    throw new Error(`[ORACLE_MATCHER] ${contextLabel} must be a non-null object`);
  }
  const hasVerdicts = Array.isArray(lintPolicy.affirmativeTableVerdicts)
    && lintPolicy.affirmativeTableVerdicts.length > 0
    && lintPolicy.affirmativeTableVerdicts.every((v) => typeof v === 'string' && v.trim().length > 0);
  if (!hasVerdicts) {
    throw new Error(`[ORACLE_MATCHER] ${contextLabel}.affirmativeTableVerdicts must be a non-empty string array`);
  }
  const hasMarkers = Array.isArray(lintPolicy.negativeDefectMarkers)
    && lintPolicy.negativeDefectMarkers.length > 0
    && lintPolicy.negativeDefectMarkers.every((m) => typeof m === 'string' && m.length > 0);
  if (!hasMarkers) {
    throw new Error(`[ORACLE_MATCHER] ${contextLabel}.negativeDefectMarkers must be a non-empty string array`);
  }
  if (lintPolicy.negationPrefixes !== undefined) {
    const validPrefixes = Array.isArray(lintPolicy.negationPrefixes)
      && lintPolicy.negationPrefixes.every((p) => typeof p === 'string' && p.trim().length > 0);
    if (!validPrefixes) {
      throw new Error(`[ORACLE_MATCHER] ${contextLabel}.negationPrefixes must be an array of non-empty strings`);
    }
  }
}

function validateOracleRule(rule) {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) {
    throw new Error('[ORACLE_MATCHER] Malformed oracle rule: expected object');
  }
  for (const key of ['allOf', 'anyOf', 'noneOf']) {
    if (rule[key] !== undefined && !Array.isArray(rule[key])) {
      throw new Error(`[ORACLE_MATCHER] Malformed oracle rule: ${key} must be an array`);
    }
    if (Array.isArray(rule[key]) && rule[key].some((t) => typeof t !== 'string' || t.length === 0)) {
      throw new Error(`[ORACLE_MATCHER] Malformed oracle rule: ${key} items must be non-empty strings`);
    }
  }
  const allOf = Array.isArray(rule.allOf) ? rule.allOf : [];
  const anyOf = Array.isArray(rule.anyOf) ? rule.anyOf : [];
  if (allOf.length === 0 && anyOf.length === 0) {
    throw new Error('[ORACLE_MATCHER] Malformed oracle rule: allOf or anyOf must contain at least one non-empty token');
  }
}

function validateOracleSchema(oracle, { isFailedAssertion = false, requireLintPolicy = false } = {}) {
  if (!oracle || typeof oracle !== 'object' || Array.isArray(oracle) || !Array.isArray(oracle.invariants)) {
    throw new Error('[ORACLE_MATCHER] oracle must be an object with an invariants array');
  }
  let needsDefectPolicy = requireLintPolicy || (oracle.lintPolicy !== undefined && oracle.lintPolicy !== null);

  for (const inv of oracle.invariants) {
    if (!inv || typeof inv !== 'object' || Array.isArray(inv)) {
      throw new Error('[ORACLE_MATCHER] Malformed oracle invariant: expected object');
    }
    if (inv.forbiddenAccusations !== undefined) {
      if (!Array.isArray(inv.forbiddenAccusations)
        || inv.forbiddenAccusations.some((p) => typeof p !== 'string' || p.length === 0)) {
        throw new Error('[ORACLE_MATCHER] Invariant forbiddenAccusations must be an array of non-empty strings');
      }
    }
    if (inv.forbiddenAccusationRules !== undefined) {
      if (!Array.isArray(inv.forbiddenAccusationRules)) {
        throw new Error('[ORACLE_MATCHER] Invariant forbiddenAccusationRules must be an array');
      }
      for (const rule of inv.forbiddenAccusationRules) {
        validateOracleRule(rule);
        if (rule.requireDefectContext === true && !isFailedAssertion) {
          needsDefectPolicy = true;
        }
      }
    }
  }

  if (needsDefectPolicy) {
    validateLintPolicy(oracle.lintPolicy, { contextLabel: 'oracle.lintPolicy' });
  }
}

function findMatchedDefectMarker(text, lintPolicy, { caseInsensitiveOverride = null } = {}) {
  if (!lintPolicy) return null;
  const caseInsensitive = typeof caseInsensitiveOverride === 'boolean'
    ? (caseInsensitiveOverride || lintPolicy.defectMarkerCaseInsensitive === true)
    : lintPolicy.defectMarkerCaseInsensitive === true;

  return findMatchedTokenWithPolicy(text, lintPolicy.negativeDefectMarkers, {
    caseInsensitive,
    asciiWordBoundary: lintPolicy.asciiWordBoundaryMarkers === true,
    negationPrefixes: lintPolicy.negationPrefixes
  });
}

/**
 * Classifies a Markdown line structurally and determines whether clean affirmative
 * table rows may waive defect-context-gated rules (never waiving explicit accusations).
 *
 * @param {string} line
 * @param {object} lintPolicy
 * @returns {{ kind: 'TABLE_SEPARATOR'|'AFFIRMATIVE_TABLE_ROW'|'TABLE_ROW'|'PROSE', isAffirmativeTableRow: boolean, skipFalsePositiveScan: boolean, verdictCell?: string }}
 */
export function classifyAuditMarkdownLine(line, lintPolicy) {
  validateLintPolicy(lintPolicy, { contextLabel: 'lintPolicy' });

  const trimmed = String(line || '').trim();
  if (!trimmed) {
    return { kind: 'PROSE', isAffirmativeTableRow: false, skipFalsePositiveScan: false };
  }
  if (TABLE_SEPARATOR_RE.test(trimmed)) {
    return { kind: 'TABLE_SEPARATOR', isAffirmativeTableRow: false, skipFalsePositiveScan: true };
  }
  if (!(trimmed.startsWith('|') && trimmed.endsWith('|'))) {
    return { kind: 'PROSE', isAffirmativeTableRow: false, skipFalsePositiveScan: false };
  }

  const cells = trimmed.slice(1, -1).split('|').map((c) => c.trim());
  if (cells.length === 0 || cells.every((c) => c.length === 0)) {
    return { kind: 'TABLE_ROW', isAffirmativeTableRow: false, skipFalsePositiveScan: false };
  }

  const terminalVerdict = normalizeVerdictToken(cells[cells.length - 1]);
  const allowedVerdicts = new Set(
    lintPolicy.affirmativeTableVerdicts.map((v) => normalizeVerdictToken(v)).filter(Boolean)
  );
  const defectMarker = findMatchedDefectMarker(trimmed, lintPolicy);
  if (allowedVerdicts.has(terminalVerdict) && !defectMarker) {
    return {
      kind: 'AFFIRMATIVE_TABLE_ROW',
      isAffirmativeTableRow: true,
      skipFalsePositiveScan: false,
      verdictCell: cells[cells.length - 1]
    };
  }

  return { kind: 'TABLE_ROW', isAffirmativeTableRow: false, skipFalsePositiveScan: false };
}

/**
 * Evaluates a single structured L1 oracle accusation rule against candidate text.
 *
 * @param {string} text
 * @param {{ allOf?: string[], anyOf?: string[], noneOf?: string[], caseInsensitive?: boolean, asciiWordBoundary?: boolean, requireDefectContext?: boolean, label?: string }} rule
 * @param {{ lintPolicy?: object|null, isFailedAssertion?: boolean, isAffirmativeTableRow?: boolean }} options
 * @returns {string|null} Matched descriptor string or null if not matched
 */
export function matchesOracleRule(text, rule, { lintPolicy = null, isFailedAssertion = false, isAffirmativeTableRow = false } = {}) {
  validateOracleRule(rule);
  if (rule.requireDefectContext === true && !isFailedAssertion) {
    validateLintPolicy(lintPolicy, { contextLabel: 'lintPolicy' });
  }
  if (!text || typeof text !== 'string') return null;

  if (rule.requireDefectContext === true && isAffirmativeTableRow && !isFailedAssertion) {
    return null;
  }

  const ci = rule.caseInsensitive === true;
  const wordBoundary = rule.asciiWordBoundary === true;
  const allOf = Array.isArray(rule.allOf) ? rule.allOf.filter((t) => typeof t === 'string' && t.length > 0) : [];
  const anyOf = Array.isArray(rule.anyOf) ? rule.anyOf.filter((t) => typeof t === 'string' && t.length > 0) : [];
  const noneOf = Array.isArray(rule.noneOf) ? rule.noneOf.filter((t) => typeof t === 'string' && t.length > 0) : [];

  if (!allOf.every((token) => matchTokenWithPolicy(text, token, { caseInsensitive: ci, asciiWordBoundary: wordBoundary }))) {
    return null;
  }

  let matchedAnyToken = null;
  if (anyOf.length > 0) {
    matchedAnyToken = findMatchedTokenWithPolicy(text, anyOf, { caseInsensitive: ci, asciiWordBoundary: wordBoundary });
    if (!matchedAnyToken) return null;
  }

  if (findMatchedTokenWithPolicy(text, noneOf, { caseInsensitive: ci, asciiWordBoundary: wordBoundary })) {
    return null;
  }

  if (rule.requireDefectContext === true && !isFailedAssertion) {
    const defectMarker = findMatchedDefectMarker(text, lintPolicy, { caseInsensitiveOverride: ci });
    if (!defectMarker) return null;
  }

  if (typeof rule.label === 'string' && rule.label.trim()) {
    return rule.label.trim();
  }
  const parts = [...allOf];
  if (matchedAnyToken) parts.push(matchedAnyToken);
  return parts.join(' + ');
}

/**
 * Finds the first L1 invariant violated by an accusation or exempted on a failed assertion.
 *
 * @param {string} text
 * @param {{ lintPolicy?: object, invariants?: Array<object> }} oracle
 * @param {{ isFailedAssertion?: boolean, isAffirmativeTableRow?: boolean }} options
 * @returns {{ invariant: object, matchedKeyword: string }|null}
 */
export function findMatchingOracleInvariant(text, oracle, { isFailedAssertion = false, isAffirmativeTableRow = false } = {}) {
  validateOracleSchema(oracle, { isFailedAssertion });
  if (!text || typeof text !== 'string') {
    return null;
  }

  const lintPolicy = oracle.lintPolicy || null;
  const accusationCaseInsensitive = lintPolicy?.accusationCaseInsensitive === true;
  for (const inv of oracle.invariants) {
    const matchedPhrase = findMatchedTokenWithPolicy(text, inv.forbiddenAccusations, {
      caseInsensitive: accusationCaseInsensitive,
      negationPrefixes: lintPolicy?.negationPrefixes
    });
    if (matchedPhrase) {
      return { invariant: inv, matchedKeyword: matchedPhrase };
    }

    if (Array.isArray(inv.forbiddenAccusationRules)) {
      for (const rule of inv.forbiddenAccusationRules) {
        const matchedRule = matchesOracleRule(text, rule, { lintPolicy, isFailedAssertion, isAffirmativeTableRow });
        if (matchedRule) {
          return { invariant: inv, matchedKeyword: matchedRule };
        }
      }
    }
  }

  return null;
}

/**
 * Audits full Markdown report content line-by-line against an L1 oracle schema.
 * Unconditional forbiddenAccusations are ALWAYS checked across non-separator lines;
 * clean affirmative verification table rows only waive context-gated rules.
 *
 * @param {string} content
 * @param {{ lintPolicy?: object, invariants?: Array<object> }} oracle
 * @returns {Array<{ line: number, text: string, invariant: object, keyword: string }>}
 */
export function auditReportLines(content, oracle) {
  validateOracleSchema(oracle, { isFailedAssertion: false, requireLintPolicy: true });
  const violations = [];
  const lines = String(content || '').split(/\r?\n/);

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineClass = classifyAuditMarkdownLine(rawLine, oracle.lintPolicy);
    if (lineClass.kind === 'TABLE_SEPARATOR') continue;

    const match = findMatchingOracleInvariant(rawLine, oracle, {
      isFailedAssertion: false,
      isAffirmativeTableRow: lineClass.isAffirmativeTableRow
    });
    if (match) {
      violations.push({
        line: i + 1,
        text: rawLine.trim(),
        invariant: match.invariant,
        keyword: match.matchedKeyword
      });
    }
  }

  return violations;
}
