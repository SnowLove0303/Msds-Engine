import {
  stitchSoftWrappedOutlineLines,
  prunePreParentDuplicateStems
} from '../outline-parity-primitives.js';

/**
 * 通用 L1 策略条件自动比对器（零业务词、零规则名指针）
 * 将当前处理单元的结构/拓扑/文本特征与 L1 自描述策略 match 条件自动比对。
 */
export function matchPolicyCondition(match = {}, unit = {}, context = {}) {
  if (!match || typeof match !== 'object') return false;
  if (match.isNonHazardous !== undefined && Boolean(context.isNonHazardous) !== Boolean(match.isNonHazardous)) return false;
  if (match.policyFlag && !context.policyFlags?.[match.policyFlag]) return false;
  const hasValidCellCount = unit.cellCount !== undefined
    && unit.cellCount !== null
    && String(unit.cellCount).trim() !== ''
    && Number.isFinite(Number(unit.cellCount));
  if (match.excludeMultiCol) {
    const inferredMultiCol = unit.hasMultiCol === true
      || (unit.hasMultiCol === undefined && hasValidCellCount && Number(unit.cellCount) >= 3);
    const missingGeometry = unit.hasMultiCol === undefined && !hasValidCellCount;
    if (inferredMultiCol || missingGeometry) return false;
  }
  if (match.cellCount !== undefined && (!hasValidCellCount || Number(unit.cellCount) !== Number(match.cellCount))) return false;
  if (match.minCellCount !== undefined && (!hasValidCellCount || Number(unit.cellCount) < Number(match.minCellCount))) return false;
  if (match.maxCellCount !== undefined && (!hasValidCellCount || Number(unit.cellCount) > Number(match.maxCellCount))) return false;
  if (Array.isArray(match.allowedSections) && match.allowedSections.length > 0) {
    const rawSec = unit.sectionNumber;
    const hasSec = rawSec !== undefined && rawSec !== null && String(rawSec).trim() !== '';
    const secNum = hasSec ? Number(rawSec) : NaN;
    if (!Number.isFinite(secNum) || !match.allowedSections.map(Number).includes(secNum)) return false;
  }
  if (match.sectionRole && unit.sectionRole !== match.sectionRole) return false;

  const testRe = (pat, target, flags = 'i') => {
    if (!pat) return true;
    const re = pat instanceof RegExp ? pat : new RegExp(pat, flags);
    return re.test(String(target || ''));
  };

  if (match.textPattern && !testRe(match.textPattern, unit.text, match.flags)) return false;
  if (match.labelOrKeyPattern) {
    const hit = testRe(match.labelOrKeyPattern, unit.label, match.flags) || testRe(match.labelOrKeyPattern, unit.slotKey, match.flags);
    if (!hit) return false;
  }
  if (match.cleanKeyPattern && !testRe(match.cleanKeyPattern, unit.cleanKey, match.flags)) return false;
  if (match.hasItemPattern) {
    const items = Array.isArray(unit.items) ? unit.items : [];
    const hit = items.some((it) => testRe(match.hasItemPattern, it?.cleanKey || it?.labelCn || it?.textCn || '', match.flags));
    if (!hit) return false;
  }
  return true;
}

/**
 * 协同自动发现：从 L1 全量策略集合中自动匹配适用于当前单元的策略（按 priority 升序）
 */
export function discoverMatchingPolicies(stage, unit = {}, l1Policies = [], context = {}) {
  if (!Array.isArray(l1Policies) || l1Policies.length === 0) return [];
  return l1Policies
    .filter((p) => p && p.enabled !== false && p.stage === stage && matchPolicyCondition(p.match, unit, context))
    .sort((a, b) => Number(a.priority ?? 100) - Number(b.priority ?? 100));
}

/**
 * 通用原子算子注册表 (Universal Operators — 仅消费拓扑参数与策略入参，零具体业务要求)
 */
export const UNIVERSAL_OPERATORS = Object.freeze({
  skip_slot() {
    return { action: 'SKIP' };
  },

  mark_migrated(_unit, params = {}) {
    return { action: 'MIGRATE', role: params.role || 'MIGRATED_NOTE', note: params.note || '' };
  },

  append_model_if_missing(unit, _params = {}, _effectiveTopology = null, context = {}) {
    const modelCode = String(context.modelCode || '').trim();
    const val = String(unit.value || '').trim();
    if (!modelCode || !val || val.toUpperCase().includes(modelCode.toUpperCase())) {
      return { action: 'NOOP', value: val };
    }
    return { action: 'UPDATED', value: `${val} ${modelCode}`.trim(), appendedModel: modelCode };
  },

  text_replace_and_split(unit, params = {}, _effectiveTopology = null, context = {}) {
    const rawLines = Array.isArray(unit.lines) ? [...unit.lines] : [];
    const replacements = Array.isArray(params.replacements) ? params.replacements : [];
    const splitRules = Array.isArray(params.splitRules) ? params.splitRules : [];

    const normalize = (line) => {
      let out = String(line || '');
      for (const r of replacements) {
        if (!r?.pattern) continue;
        const re = new RegExp(r.pattern, r.flags || 'g');
        out = out.replace(re, r.replacement ?? '');
      }
      return out;
    };

    let lines = [];
    for (const rawLine of rawLines) {
      const l = normalize(rawLine);
      let splitApplied = false;
      for (const sr of splitRules) {
        if (!sr?.pattern) continue;
        const m = l.match(new RegExp(sr.pattern, sr.flags || ''));
        if (m) {
          const first = sr.firstSuffix ? `${m[1]}${sr.firstSuffix}` : m[1].trim();
          const second = m[2].trim();
          lines.push(first, second);
          splitApplied = true;
          break;
        }
      }
      if (!splitApplied) lines.push(l);
    }

    if (params.unwrapSoftWraps && context.unwrapMultiLineValues !== false) {
      lines = stitchSoftWrappedOutlineLines(lines, {
        nextLineStartPattern: params.nextLineStartPattern,
        continuationStartPattern: params.continuationStartPattern,
        headingLinePattern: params.headingLinePattern
      });
    }

    if (params.unwrapCommaContinuations && context.unwrapMultiLineValues !== false) {
      const nextStartRe = params.nextLineStartPattern ? new RegExp(params.nextLineStartPattern, 'i') : null;
      const commaEndRe = /[,，、]$/;
      for (let i = 0; i < lines.length - 1;) {
        if (commaEndRe.test(lines[i]) && (!nextStartRe || !nextStartRe.test(lines[i + 1]))) {
          lines[i] = `${lines[i]}${lines[i + 1]}`;
          lines.splice(i + 1, 1);
        } else {
          i++;
        }
      }
    }

    if (Array.isArray(params.emptyCompletions)) {
      for (const ec of params.emptyCompletions) {
        const triggerRe = new RegExp(ec.triggerPattern, 'i');
        const nextBoundaryRe = ec.nextBoundaryPattern ? new RegExp(ec.nextBoundaryPattern, 'i') : null;
        for (let i = 0; i < lines.length; i++) {
          if (triggerRe.test(lines[i])) {
            const nxt = (lines[i + 1] || '').trim();
            if (!nxt || !nextBoundaryRe || nextBoundaryRe.test(nxt)) {
              lines[i] = ec.completedLine;
            }
          }
        }
      }
    }

    const upgradeSpecs = Array.isArray(params.parentUpgrades)
      ? params.parentUpgrades
      : (params.parentUpgrade ? [params.parentUpgrade] : []);
    for (const up of upgradeSpecs) {
      if (!up?.presentSeqPattern || !up?.bareParentPattern) continue;
      const seqRe = new RegExp(up.presentSeqPattern, 'i');
      const bareRe = new RegExp(up.bareParentPattern, 'i');
      const hasSeq = lines.some((l) => seqRe.test(l));
      if (!hasSeq) {
        for (let i = 0; i < lines.length; i++) {
          if (bareRe.test(lines[i])) {
            lines[i] = up.upgradedTitle;
            break;
          }
        }
      } else {
        for (let i = lines.length - 1; i >= 0; i--) {
          if (bareRe.test(lines[i])) lines.splice(i, 1);
        }
      }
    }

    if (params.dedupeHeaderPattern) {
      const dedupeRe = new RegExp(params.dedupeHeaderPattern, 'i');
      const seen = new Set();
      const deduped = [];
      for (const l of lines) {
        const normTxt = l.replace(/[：:\s]+$/g, '').trim();
        const key = l.replace(/[：:\s]/g, '').toLowerCase();
        if (dedupeRe.test(normTxt) || dedupeRe.test(key)) {
          if (seen.has(key)) continue;
          seen.add(key);
        }
        deduped.push(l);
      }
      lines = prunePreParentDuplicateStems(deduped, params.seqPattern || null);
      return { action: 'UPDATED', lines };
    }

    lines = prunePreParentDuplicateStems(lines, params.seqPattern || null);
    return { action: 'UPDATED', lines };
  },

  flat_to_table(unit, params = {}, _effectiveTopology = null, context = {}) {
    const rawLines = String(unit.text || '').split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    const hdrTokens = Array.isArray(params.headerTokens) ? params.headerTokens : [];
    const colCount = hdrTokens.length;
    if (colCount < 2) return { action: 'NOOP' };
    const hdrIdx = rawLines.findIndex((x, idx) => hdrTokens.every((tok, offset) => rawLines[idx + offset] === tok));
    if (hdrIdx < 0) return { action: 'NOOP' };

    const items = [];
    const translate = typeof context.translateFn === 'function' ? context.translateFn : ((s) => s);
    const resolveEn = typeof context.resolveEnFn === 'function' ? context.resolveEnFn : ((_cn, def) => def);
    if (hdrIdx > 0) {
      const titleCn = rawLines.slice(0, hdrIdx).join(' ');
      items.push({
        rowIndex: unit.rowIndex,
        role: 'EXPLANATION',
        seq: null,
        labelCn: '—',
        valueCn: titleCn,
        textCn: titleCn,
        labelEn: '—',
        valueEn: resolveEn(titleCn, params.titleEnFallback || translate(titleCn), `R${unit.rowIndex}:T`),
        textEn: resolveEn(titleCn, params.titleEnFallback || translate(titleCn), `R${unit.rowIndex}:T`),
        boldLabel: false,
        boldValue: false,
        indentDxa: 0,
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1' }
      });
    }
    const targetCols = Array.from({ length: colCount }, (_, i) => i);
    items.push({
      rowIndex: unit.rowIndex,
      role: 'TABLE_HEADER',
      bold: true,
      cellsCn: rawLines.slice(hdrIdx, hdrIdx + colCount),
      cellsEn: Array.isArray(params.headerEn) && params.headerEn.length === colCount
        ? params.headerEn
        : rawLines.slice(hdrIdx, hdrIdx + colCount).map((c) => translate(c)),
      placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols }
    });
    for (let k = hdrIdx + colCount; k + colCount - 1 < rawLines.length; k += colCount) {
      const rowCells = rawLines.slice(k, k + colCount);
      items.push({
        rowIndex: unit.rowIndex,
        role: params.dataRole || 'MULTI_COL_DATA_ROW',
        bold: false,
        cellsCn: rowCells,
        cellsEn: rowCells.map((cell, ci) => resolveEn(cell, translate(cell), `R${unit.rowIndex}:C${ci}`)),
        placement: { gridType: 'MULTI_COL_TABLE', colSpan: 1, targetCols }
      });
    }
    return { action: 'REPLACED_WITH_ITEMS', items };
  },

  inline_kv_split(unit, params = {}, effectiveTopology = null, context = {}) {
    const pat = params.splitPattern ? new RegExp(params.splitPattern, params.splitFlags || 'i') : null;
    if (!pat) return { action: 'NOOP' };
    const m = String(unit.text || '').match(pat);
    if (!m) return { action: 'NOOP' };

    const unitOpts = context.unitFmtOpts || {};
    const sanitize = typeof context.sanitizeFn === 'function'
      ? ((s, ch = null) => context.sanitizeFn(s, ch ? { ...unitOpts, channel: ch } : unitOpts))
      : ((s) => s);
    const srcLang = String(context?.sourceLanguage || '').toLowerCase();
    if (!srcLang) {
      return { action: 'NOOP' };
    }
    const indentDxa = Number(effectiveTopology?.typographyProfile?.docMultiColTabDxa || 0);
    const colons = params.colonByChannel || {};
    const outputAliases = params.channelOutputAliases || {};

    // 1. Normalize source channel cleanly without altering source semantics
    let lblSrc = String(m[1] || '').trim();
    if (colons[srcLang]) lblSrc = lblSrc.replace(/[：:]$/, '') + colons[srcLang];
    for (const rep of (params.labelNormalizers?.[srcLang] || [])) {
      if (!rep?.pattern || rep.replacement === undefined) continue;
      lblSrc = lblSrc.replace(new RegExp(rep.pattern, rep.flags || ''), rep.replacement);
    }
    let valSrcRaw = String(m[2] || '').trim();
    for (const rep of (params.valueNormalizers?.[srcLang] || [])) {
      if (!rep?.pattern || rep.replacement === undefined) continue;
      valSrcRaw = valSrcRaw.replace(new RegExp(rep.pattern, rep.flags || 'gi'), rep.replacement);
    }
    const valSrc = sanitize(valSrcRaw, srcLang) || valSrcRaw;

    // 2. Project target channels symmetrically (zero hardcoded locale literals)
    const translateCh = typeof context.translateChannelFn === 'function'
      ? context.translateChannelFn
      : ((tgtLang, txt, hint) => {
          if (typeof context.resolveCnFn === 'function' && (outputAliases[tgtLang] || []).includes('Cn')) {
            return context.resolveCnFn(txt, '', hint);
          }
          if (typeof context.resolveEnFn === 'function') {
            return context.resolveEnFn(txt, context.translateFn ? context.translateFn(txt) : txt, hint);
          }
          return txt;
        });

    const outItem = {
      rowIndex: unit.rowIndex,
      role: 'SUB_LABEL',
      seq: null,
      boldLabel: true,
      boldValue: false,
      indentDxa,
      placement: { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } }
    };

    const setChannel = (ch, lbl, val) => {
      const cap = ch.charAt(0).toUpperCase() + ch.slice(1).toLowerCase();
      outItem[`label${cap}`] = lbl;
      outItem[`value${cap}`] = val;
      for (const alias of (Array.isArray(outputAliases[ch]) ? outputAliases[ch] : [])) {
        if (!alias) continue;
        outItem[`label${alias}`] = lbl;
        outItem[`value${alias}`] = val;
      }
    };

    setChannel(srcLang, lblSrc, valSrc);
    const channelMap = params.labelMaps?.[srcLang] || {};
    const explicitTargets = Array.isArray(params.targetChannelsBySource?.[srcLang])
      ? params.targetChannelsBySource[srcLang]
      : null;
    const contextTarget = context?.targetLanguage && String(context.targetLanguage).toLowerCase() !== srcLang
      ? [String(context.targetLanguage).toLowerCase()]
      : [];
    const targetChannels = Object.keys(channelMap).length > 0
      ? Object.keys(channelMap)
      : (explicitTargets || contextTarget);

    for (const tgtCh of targetChannels) {
      if (tgtCh === srcLang) continue;
      const mappedLbl = channelMap[tgtCh]?.[lblSrc]
        || (colons[srcLang] ? channelMap[tgtCh]?.[lblSrc.replace(/[：:]$/, '') + colons[srcLang]] : null)
        || null;
      let defaultLbl = mappedLbl || lblSrc;
      const lblRepls = params.labelReplacementsByChannel?.[srcLang]?.[tgtCh] || [];
      if (!mappedLbl && Array.isArray(lblRepls) && lblRepls.length > 0) {
        for (const rep of lblRepls) {
          defaultLbl = defaultLbl.replace(new RegExp(rep.pattern, rep.flags || ''), rep.replacement ?? '');
        }
      }
      const tgtLbl = mappedLbl || translateCh(tgtCh, lblSrc, `R${unit.rowIndex}:L`, defaultLbl !== lblSrc ? defaultLbl : '');
      const rawTgtVal = translateCh(tgtCh, valSrc, `R${unit.rowIndex}:V`, '');
      const tgtVal = sanitize(rawTgtVal, tgtCh);
      setChannel(tgtCh, tgtLbl, tgtVal);
    }

    const cnCleanSource = outItem.labelCn || lblSrc;
    outItem.cleanKey = String(cnCleanSource).replace(/[：:]$/, '');
    return { action: 'REPLACED_WITH_ITEMS', items: [outItem] };
  },

  reorder_and_merge_groups(unit, params = {}, effectiveTopology = null, context = {}) {
    const items = Array.isArray(unit.items) ? unit.items : [];
    const hdrItems = items.filter((it) => it.role === 'SECTION_HEADER');
    const bodyItems = items.filter((it) => it.role !== 'SECTION_HEADER');
    const groupDefs = Array.isArray(params.groups) ? params.groups : [];
    if (groupDefs.length === 0) return { action: 'NOOP', items };

    const buckets = Object.fromEntries(groupDefs.map((g) => [g.id, []]));
    const otherBucket = [];
    let activeBucket = otherBucket;
    const dynamicIndentDxa = Number(effectiveTopology?.typographyProfile?.docMultiColTabDxa || 0);

    for (const origItem of bodyItems) {
      const it = origItem && typeof origItem === 'object' ? { ...origItem } : origItem;
      const candidateText = it.cleanKey || it.labelEn || it.labelCn || it.textEn || it.textCn || '';
      const rawLineText = it.textEn || it.labelEn || it.textCn || it.labelCn || '';
      const matchedDef = groupDefs.find((g) => {
        const inc = new RegExp(g.matchPattern, g.flags || 'i').test(candidateText)
          || new RegExp(g.matchPattern, g.flags || 'i').test(rawLineText);
        const exc = g.excludePattern ? new RegExp(g.excludePattern, 'i').test(it.textCn || it.labelCn || it.textEn || it.labelEn || '') : false;
        return inc && !exc;
      });
      if (matchedDef) {
        if (matchedDef.assignSeq) it.seq = matchedDef.assignSeq;
        if (matchedDef.assignRole) it.role = matchedDef.assignRole;
        if (matchedDef.assignLabelCn) {
          it.labelCn = matchedDef.assignLabelCn;
          it.textCn = matchedDef.assignLabelCn;
        }
        if (matchedDef.assignLabelEn) {
          it.labelEn = matchedDef.assignLabelEn;
          it.textEn = matchedDef.assignLabelEn;
        }
        if (matchedDef.assignCleanKey) it.cleanKey = matchedDef.assignCleanKey;
        if (dynamicIndentDxa > 0) it.indentDxa = dynamicIndentDxa;
        activeBucket = buckets[matchedDef.id];
        activeBucket.push(it);
      } else {
        activeBucket.push(it);
      }
    }

    if (params.adjacentMerge?.targetGroupId) {
      const grp = buckets[params.adjacentMerge.targetGroupId];
      const isEnSource = context.sourceLanguage === 'en';
      const firstEmptyVal = isEnSource ? !(grp?.[0]?.valueEn || '').trim() : !(grp?.[0]?.valueCn || '').trim();
      if (grp && grp.length > 1 && firstEmptyVal) {
        const nextIt = grp[1];
        const nextTxtCn = (nextIt.textCn || nextIt.valueCn || '').trim();
        const nextTxtEn = (nextIt.textEn || nextIt.valueEn || '').trim();
        const mergeRe = params.adjacentMerge.nextTextPattern ? new RegExp(params.adjacentMerge.nextTextPattern, 'i') : null;
        if (nextIt.role === 'EXPLANATION' || (mergeRe && (mergeRe.test(nextTxtCn) || mergeRe.test(nextTxtEn)))) {
          const translate = typeof context.translateFn === 'function' ? context.translateFn : ((s) => s);
          grp[0].valueCn = nextTxtCn;
          grp[0].valueEn = isEnSource ? (nextTxtEn || nextTxtCn) : (nextTxtEn || translate(nextTxtCn));
          grp[0].placement = { gridType: '2_COL_KV', colSpan: 1, targetCols: { label: 0, value: 1 } };
          grp.splice(1, 1);
        }
      }
    }

    const ordered = [...hdrItems];
    for (const g of groupDefs) ordered.push(...buckets[g.id]);
    ordered.push(...otherBucket);
    return { action: 'UPDATED', items: ordered };
  },

  branch_kv_sequence_by_shape(unit, params = {}, effectiveTopology = null, context = {}) {
    const items = Array.isArray(unit.items) ? unit.items : [];
    const secNum = unit.sectionNumber ?? context.sectionNumber;
    if (!Number.isFinite(Number(secNum)) || items.length === 0) {
      return { action: 'NOOP', items };
    }

    const maxLeadingExplanations = Number(params.maxLeadingExplanations ?? 0);
    const minParallelKvItems = Number(params.minParallelKvItems ?? 2);
    const targetRole = String(params.targetRole || 'SEQ_LABEL');
    const preserveExistingSeq = params.preserveExistingSeq !== false;
    const dynamicIndentDxa = Number(
      params.tabStopDxa
      ?? effectiveTopology?.typographyProfile?.docMultiColTabDxa
      ?? 0
    );

    const hdrItems = [];
    const bodyItems = [];
    for (const it of items) {
      if (it?.role === 'SECTION_HEADER') hdrItems.push(it);
      else bodyItems.push(it);
    }

    const firstKvIdx = bodyItems.findIndex((it) => it?.placement?.gridType === '2_COL_KV');
    const preambleSlice = firstKvIdx >= 0 ? bodyItems.slice(0, firstKvIdx) : bodyItems;
    const leadingExplanationCount = preambleSlice.filter((it) => it?.role === 'EXPLANATION').length;

    const kvItems = bodyItems.filter(
      (it) => it?.placement?.gridType === '2_COL_KV' && (it?.role === 'SUB_LABEL' || it?.role === 'SEQ_LABEL')
    );

    if (leadingExplanationCount > maxLeadingExplanations || kvItems.length < minParallelKvItems) {
      return { action: 'NOOP', items };
    }

    let seqCounter = 0;
    const kvSet = new Set(kvItems);
    const updatedBody = bodyItems.map((origItem) => {
      if (!kvSet.has(origItem)) return origItem;
      seqCounter += 1;
      const it = { ...origItem };
      const existingSeq = String(it.seq || '').trim();
      const seq = (preserveExistingSeq && existingSeq) ? existingSeq : `${Number(secNum)}.${seqCounter}`;
      const prefixRe = new RegExp(`^${seq.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\t]+`);
      it.role = targetRole;
      it.seq = seq;
      if (it.labelCn && !prefixRe.test(it.labelCn)) {
        it.labelCn = `${seq} ${it.labelCn}`.trim();
      }
      if (it.labelEn && !prefixRe.test(it.labelEn)) {
        it.labelEn = `${seq} ${it.labelEn}`.trim();
      }
      if (dynamicIndentDxa > 0) {
        it.indentDxa = dynamicIndentDxa;
      }
      return it;
    });

    return {
      action: 'UPDATED',
      branchedShape: 'PARALLEL_KV_AUTO_SEQ',
      items: [...hdrItems, ...updatedBody]
    };
  }
});
