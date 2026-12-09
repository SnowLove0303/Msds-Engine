/**
 * Pure L2 Unmatched Child Identity Folding Engine
 *
 * Configuration-driven structural folding & precedence composition for sequenced
 * parent rows paired with subordinate unsequenced child rows whose slot does not
 * exist in the target template. Strictly domain-agnostic and L1-parameterized.
 */

function escapeRegExp(str) {
  return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function compileRegexList(patterns, fieldName) {
  if (!patterns) return [];
  if (!Array.isArray(patterns)) {
    throw new Error(`[INVALID_FOLD_POLICY] ${fieldName} must be an array of regex strings.`);
  }
  return patterns
    .filter((p) => p !== null && p !== undefined && String(p).trim() !== '')
    .map((p) => {
      try {
        return new RegExp(String(p), 'i');
      } catch (err) {
        throw new Error(`[INVALID_FOLD_POLICY_REGEX] Invalid regex "${p}" in ${fieldName}: ${err.message}`);
      }
    });
}

function normalizeLabelCandidate(raw) {
  return String(raw || '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function getFieldSuffix(lang, langSuffixMap = null) {
  const norm = String(lang || '').trim().toLowerCase();
  if (!norm) return '';
  const mapped = langSuffixMap?.[norm] || langSuffixMap?.[lang];
  if (mapped) return String(mapped);
  const base = norm.split(/[-_]/)[0];
  return base ? base.charAt(0).toUpperCase() + base.slice(1).toLowerCase() : '';
}

function getChannelField(item, baseKey, lang, langSuffixMap = null) {
  if (!item || typeof item !== 'object') return '';
  const norm = String(lang || '').trim().toLowerCase();
  if (norm) {
    const loc = item.localized?.[lang] ?? item.localized?.[norm] ?? item.translations?.[lang] ?? item.translations?.[norm];
    if (loc && typeof loc[baseKey] === 'string' && loc[baseKey]) return loc[baseKey];
    const byLang = item[`${baseKey}ByLang`]?.[lang] ?? item[`${baseKey}ByLang`]?.[norm];
    if (typeof byLang === 'string' && byLang) return byLang;
    const suffix = getFieldSuffix(norm, langSuffixMap);
    if (suffix && typeof item[`${baseKey}${suffix}`] === 'string' && item[`${baseKey}${suffix}`]) {
      return item[`${baseKey}${suffix}`];
    }
  }
  if (typeof item[baseKey] === 'string' && item[baseKey]) return item[baseKey];
  if (typeof item[`${baseKey}Text`] === 'string' && item[`${baseKey}Text`]) return item[`${baseKey}Text`];
  for (const [k, v] of Object.entries(item)) {
    if (k.startsWith(baseKey) && k.length > baseKey.length && /^[A-Z]/.test(k.slice(baseKey.length)) && typeof v === 'string' && v.trim()) {
      return v;
    }
  }
  return '';
}

function collectItemLabelVariants(item, itemTexts) {
  const raw = [itemTexts?.label, item?.labelText, item?.cleanKey];
  for (const [k, v] of Object.entries(item || {})) {
    if (k === 'label' || (k.startsWith('label') && k.length > 5 && /^[A-Z]/.test(k.slice(5)))) {
      if (typeof v === 'string' && v.trim()) raw.push(v);
    }
  }
  if (item?.labelByLang && typeof item.labelByLang === 'object') {
    for (const v of Object.values(item.labelByLang)) raw.push(v);
  }
  for (const locKey of ['localized', 'translations']) {
    const locMap = item?.[locKey];
    if (!locMap || typeof locMap !== 'object') continue;
    for (const entry of Object.values(locMap)) {
      if (entry?.label) raw.push(entry.label);
    }
  }
  const seen = new Set();
  const out = [];
  for (const cand of raw) {
    const clean = normalizeLabelCandidate(cand);
    if (clean && !seen.has(clean)) {
      seen.add(clean);
      out.push(clean);
    }
  }
  return out;
}

function matchesAnyRegex(candidates, regexes) {
  if (!Array.isArray(regexes) || regexes.length === 0) return false;
  return candidates.some((c) => regexes.some((re) => re.test(c)));
}

function containsTokenOrPhrase(haystack, needle) {
  const h = String(haystack || '').trim().replace(/\s+/g, ' ');
  const n = String(needle || '').trim().replace(/\s+/g, ' ');
  if (!h || !n) return false;
  if (h.toLowerCase() === n.toLowerCase()) return true;
  const re = new RegExp(`(?:^|[^A-Za-z0-9._-])${escapeRegExp(n)}(?:$|[^A-Za-z0-9._-])`, 'i');
  return re.test(h);
}

function compileFoldRule(rawRule) {
  const id = String(rawRule?.id || 'fold_rule').trim() || 'fold_rule';
  return {
    id,
    enabled: rawRule?.enabled !== false,
    allowUnsequencedParent: Boolean(rawRule?.allowUnsequencedParent),
    parentAnchorRegexes: compileRegexList(rawRule?.parentAnchorPatterns, `${id}.parentAnchorPatterns`),
    childAnchorRegexes: compileRegexList(rawRule?.childAnchorPatterns, `${id}.childAnchorPatterns`),
    replaceableParentValueRegexes: compileRegexList(
      rawRule?.replaceableParentValuePatterns,
      `${id}.replaceableParentValuePatterns`
    ),
    emptyValueRegexes: compileRegexList(rawRule?.emptyValuePatterns, `${id}.emptyValuePatterns`),
    composeOrder: rawRule?.composeOrder === 'parent_then_child' ? 'parent_then_child' : 'child_then_parent',
    separator: typeof rawRule?.separator === 'string' ? rawRule.separator : ' ',
    dedupeContainedToken: rawRule?.dedupeContainedToken !== false,
    onFullParentConflict: rawRule?.onFullParentConflict === 'skip_fold' ? 'skip_fold' : 'keep_parent_suppress_child',
    suppressEmptyMatchedChild: rawRule?.suppressEmptyMatchedChild !== false
  };
}

function readTplCellText(cell) {
  return String(cell?.text ?? cell?.styleProto?.text ?? '');
}

function findParentTplRow(cur, curTexts, tplRegularRows, normAnchorFn, extractSeqFn) {
  const curAnchor = normAnchorFn(curTexts?.label || '');
  const curAnchorAlt = normAnchorFn(cur?.cleanKey || collectItemLabelVariants(cur, curTexts)[0] || '');
  return tplRegularRows.find((r) => {
    const rAnc = normAnchorFn(readTplCellText(r.cells?.[0]));
    return (curAnchor && rAnc === curAnchor) || (curAnchorAlt && rAnc === curAnchorAlt);
  }) || (cur?.seq ? tplRegularRows.find((r) => extractSeqFn(readTplCellText(r.cells?.[0])) === cur.seq) : null) || null;
}

function doesTemplateHaveChildSlot(cand, candTexts, tplRegularRows, normAnchorFn, childAnchorRegexes = []) {
  const anchorCandidates = [
    normAnchorFn(candTexts?.label || ''),
    ...collectItemLabelVariants(cand, candTexts).map((lbl) => normAnchorFn(lbl))
  ].filter(Boolean);
  if (anchorCandidates.some((anc) => tplRegularRows.some((r) => normAnchorFn(readTplCellText(r.cells?.[0])) === anc))) {
    return true;
  }
  if (Array.isArray(childAnchorRegexes) && childAnchorRegexes.length > 0) {
    for (const r of tplRegularRows) {
      const cell0 = normalizeLabelCandidate(readTplCellText(r.cells?.[0]));
      if (cell0 && childAnchorRegexes.some((re) => re.test(cell0))) {
        return true;
      }
    }
  }
  return false;
}

function isNonFoldableItem(item) {
  return !item
    || item.placement?.gridType === '1_COL_MERGED'
    || item.role === 'EXPLANATION'
    || item.role === 'REGULATION_ITEM';
}

/**
 * Resolve folded target-channel scalar value from parent & child channel values
 * according to compiled L1 precedence rule.
 */
export function resolveFoldedChannelValue(parentVal, childVal, compiledRule) {
  const pTrim = String(parentVal || '').trim();
  const cTrim = String(childVal || '').trim();
  const isEmpty = (v) => !v || compiledRule.emptyValueRegexes.some((re) => re.test(v));
  const pEmpty = isEmpty(pTrim);
  const cEmpty = isEmpty(cTrim);

  if (cEmpty) {
    if (!pEmpty) return { fold: true, resolvedValue: pTrim, action: 'SUPPRESS_EMPTY_CHILD' };
    if (compiledRule.suppressEmptyMatchedChild) {
      return { fold: true, resolvedValue: '', action: 'SUPPRESS_BOTH_EMPTY_CHILD' };
    }
    return { fold: false, resolvedValue: pTrim, action: 'SKIP_EMPTY_BOTH' };
  }
  if (pEmpty) {
    return { fold: true, resolvedValue: cTrim, action: 'FILL_EMPTY_PARENT' };
  }
  if (compiledRule.dedupeContainedToken && containsTokenOrPhrase(cTrim, pTrim)) {
    return { fold: true, resolvedValue: cTrim, action: 'CHILD_CONTAINS_PARENT' };
  }
  if (compiledRule.dedupeContainedToken && containsTokenOrPhrase(pTrim, cTrim)) {
    return { fold: true, resolvedValue: pTrim, action: 'PARENT_CONTAINS_CHILD' };
  }

  const parentIsReplaceable = compiledRule.replaceableParentValueRegexes.some((re) => re.test(pTrim));
  if (parentIsReplaceable) {
    const sep = compiledRule.separator;
    const resolvedValue = compiledRule.composeOrder === 'parent_then_child'
      ? `${pTrim}${sep}${cTrim}`
      : `${cTrim}${sep}${pTrim}`;
    return { fold: true, resolvedValue, action: 'COMPOSE_CHILD_AND_PARENT' };
  }

  if (compiledRule.onFullParentConflict === 'skip_fold') {
    return { fold: false, resolvedValue: pTrim, action: 'SKIP_FULL_PARENT_CONFLICT' };
  }
  return { fold: true, resolvedValue: pTrim, action: 'KEEP_FULL_PARENT_SUPPRESS_CHILD' };
}

function applyChannelValue(item, lang, resolvedValue, langSuffixMap = null) {
  const norm = String(lang || '').trim().toLowerCase();
  const suffix = getFieldSuffix(norm, langSuffixMap);
  const next = { ...item };
  if (suffix) {
    next[`value${suffix}`] = resolvedValue;
  } else {
    next.value = resolvedValue;
  }
  if (item?.localized && norm && item.localized[norm] && typeof item.localized[norm] === 'object') {
    next.localized = { ...item.localized, [norm]: { ...item.localized[norm], value: resolvedValue } };
  }
  if (item?.valueByLang && norm) {
    next.valueByLang = { ...item.valueByLang, [norm]: resolvedValue };
  }
  return next;
}

function mergeEmptyParentValuesFromChild(cur, nxt) {
  const next = { ...cur };
  for (const [k, v] of Object.entries(nxt || {})) {
    if ((k === 'value' || k === 'valueText' || (k.startsWith('value') && k.length > 5 && /^[A-Z]/.test(k.slice(5)))) && typeof v === 'string' && v.trim() && !String(next[k] || '').trim()) {
      next[k] = v;
    }
  }
  if (nxt?.valueByLang && typeof nxt.valueByLang === 'object') {
    next.valueByLang = { ...(cur.valueByLang || {}) };
    for (const [l, v] of Object.entries(nxt.valueByLang)) {
      if (typeof v === 'string' && v.trim() && !String(next.valueByLang[l] || '').trim()) {
        next.valueByLang[l] = v;
      }
    }
  }
  return next;
}

/**
 * Pure L2 structural folding over effectiveRegularItems driven by L1 policy.
 */
export function foldUnmatchedChildItems(items, {
  lang = 'zh',
  tplRegularRows = [],
  userPolicy = null,
  normAnchorFn = (s) => String(s || '').trim().toLowerCase(),
  extractSeqFn = () => null,
  getItemTextsFn = null
} = {}) {
  const langSuffixMap = userPolicy?.languageFieldSuffixes || null;
  const resolveItemTexts = getItemTextsFn || ((it, l) => ({
    label: getChannelField(it, 'label', l, langSuffixMap),
    value: getChannelField(it, 'value', l, langSuffixMap)
  }));
  const sourceItems = Array.isArray(items) ? items : [];
  const foldEmptySeq = Boolean(userPolicy?.foldEmptySeqParentWithUnmatchedChild);
  const rawRules = Array.isArray(userPolicy?.unmatchedChildFoldRules)
    ? userPolicy.unmatchedChildFoldRules
    : [];
  const compiledRules = rawRules
    .filter((r) => r && r.enabled !== false)
    .map(compileFoldRule);

  if (!foldEmptySeq && compiledRules.length === 0) {
    return { items: [...sourceItems], foldedCount: 0, appliedRules: [] };
  }

  const consumedIndices = new Set();
  const folded = [];
  const appliedRules = [];
  let foldedCount = 0;

  for (let idx = 0; idx < sourceItems.length; idx++) {
    if (consumedIndices.has(idx)) continue;
    let cur = sourceItems[idx];
    let curTexts = resolveItemTexts(cur, lang);
    let ruleMatchedAndFolded = false;

    if (!isNonFoldableItem(cur) && compiledRules.length > 0) {
      const curLabels = collectItemLabelVariants(cur, curTexts);
      const curTplRow = findParentTplRow(cur, curTexts, tplRegularRows, normAnchorFn, extractSeqFn);

      if (curTplRow) {
        for (const rule of compiledRules) {
          if (!cur.seq && !rule.allowUnsequencedParent) continue;
          if (rule.parentAnchorRegexes.length > 0 && !matchesAnyRegex(curLabels, rule.parentAnchorRegexes)) {
            continue;
          }

          for (let j = idx + 1; j < sourceItems.length; j++) {
            if (consumedIndices.has(j)) continue;
            const cand = sourceItems[j];
            if (!cand || cand.seq || isNonFoldableItem(cand)) break;

            const candTexts = resolveItemTexts(cand, lang);
            const candLabels = collectItemLabelVariants(cand, candTexts);
            if (rule.childAnchorRegexes.length > 0 && !matchesAnyRegex(candLabels, rule.childAnchorRegexes)) {
              continue;
            }
            if (doesTemplateHaveChildSlot(cand, candTexts, tplRegularRows, normAnchorFn, rule.childAnchorRegexes)) {
              break;
            }

            const decision = resolveFoldedChannelValue(curTexts?.value, candTexts?.value, rule);
            if (decision.fold) {
              cur = applyChannelValue(cur, lang, decision.resolvedValue, langSuffixMap);
              curTexts = resolveItemTexts(cur, lang);
              consumedIndices.add(j);
              foldedCount++;
              ruleMatchedAndFolded = true;
              appliedRules.push({ ruleId: rule.id, action: decision.action, parentIdx: idx, childIdx: j });
              break;
            }
          }
          if (ruleMatchedAndFolded) break;
        }
      }
    }

    if (!ruleMatchedAndFolded && foldEmptySeq && idx + 1 < sourceItems.length && !consumedIndices.has(idx + 1)) {
      const nxt = sourceItems[idx + 1];
      const nxtTexts = resolveItemTexts(nxt, lang);
      const curIsEmptySeqParent = Boolean(
        cur?.seq && !isNonFoldableItem(cur) && !String(curTexts?.value || '').trim()
      );
      const nxtIsUnseqChildWithValue = Boolean(
        nxt && !nxt.seq && !isNonFoldableItem(nxt) && String(nxtTexts?.value || '').trim()
      );
      if (curIsEmptySeqParent && nxtIsUnseqChildWithValue) {
        const curTplRow = findParentTplRow(cur, curTexts, tplRegularRows, normAnchorFn, extractSeqFn);
        const curTplIsEmptyGroupHeader = Boolean(
          curTplRow && curTplRow.cellsCount === 2 && !readTplCellText(curTplRow.cells?.[1]).trim()
        );
        const nxtHasTplSlot = doesTemplateHaveChildSlot(nxt, nxtTexts, tplRegularRows, normAnchorFn);
        if (curTplRow && !curTplIsEmptyGroupHeader && !nxtHasTplSlot) {
          cur = mergeEmptyParentValuesFromChild(cur, nxt);
          consumedIndices.add(idx + 1);
          foldedCount++;
          appliedRules.push({ ruleId: 'foldEmptySeqParentWithUnmatchedChild', action: 'FOLD_EMPTY_SEQ_PARENT', parentIdx: idx, childIdx: idx + 1 });
        }
      }
    }

    folded.push(cur);
  }

  return { items: folded, foldedCount, appliedRules };
}
