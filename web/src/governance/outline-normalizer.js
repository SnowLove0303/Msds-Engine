import { sanitizeDegreeAndPunctuation } from './unit-rule-ops.js';
import { normalizeRoleKey } from '../topology-classification-schema.js';
import { resolveChannelMapEntry, canonicalizeLocaleCode } from '../channel-symbol-primitives.js';
import {
  prunePromotedParentEmptyValues,
  parseOutlineKv,
  normalizeHeadingStem,
  resolveDeclaredNestedGroupLevel,
  hasOrphanIndentedChildBeforeParent,
  scanAdvisoryPolicies,
  splitLabelSequencePrefix,
  parseMultiSegmentSeqHeading
} from '../outline-parity-primitives.js';

export { splitLabelSequencePrefix };

/**
 * L1 可插拔内容重分类算子 (Pluggable Content Reclassification Operator)
 * 纯机制函数：不写死任何行业分组，完全按用户传入的声明式 strategy 将源文无序号条目重归类到目标序号父级下。
 */
export function applyContentReclassificationStrategy(lines = [], strategy = null, options = {}) {
  const list = Array.isArray(lines) ? lines.map(l => String(l || '').trim()).filter(Boolean) : [];
  if (!strategy || strategy.enabled === false || !Array.isArray(strategy.groups) || strategy.groups.length === 0) {
    return list;
  }

  const isEn = Boolean(options?.isEnglish);
  const buckets = strategy.groups.map((g) => ({
    group: g,
    regexes: (g.matchPatterns || []).map((p) => (p instanceof RegExp ? p : new RegExp(String(p), 'i'))),
    items: []
  }));
  const unmatched = [];

  let activeBucket = null;
  for (const line of list) {
    const hit = buckets.find((b) => b.regexes.some((re) => re.test(line)));
    if (hit) {
      activeBucket = hit;
      hit.items.push(line);
    } else if (activeBucket) {
      // 未命中其他组时保留在当前已打开分组的相对位置，避免子条目被踢至末尾
      activeBucket.items.push(line);
    } else {
      unmatched.push(line);
    }
  }

  const out = [];
  for (const b of buckets) {
    if (b.items.length === 0) continue;
    const title = isEn ? (b.group.titleEn || b.group.titleCn || '') : (b.group.titleCn || b.group.titleEn || '');
    const headerLine = b.group.seq ? `${b.group.seq}\t${title}`.trim() : title;
    if (headerLine) out.push(headerLine);
    const bareTitleRe = title ? new RegExp(`^${title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[：:]?$`, 'i') : null;
    for (const item of b.items) {
      if (bareTitleRe && bareTitleRe.test(item)) continue;
      out.push(item);
    }
  }
  if (unmatched.length > 0) {
    out.push(...unmatched);
  }
  return out;
}

/**
 * 通用大纲折叠与枚举拆行算子 (Zero-Hardcoding Outline Normalization)
 * 1. 父子同名标签折叠 (2.2 标签要素 + 标签要素：无 -> 2.2 标签要素：无)
 * 2. 单值悬空标签折叠 (短标签：+ 单一短值 -> 标签：值)
 * 3. 分号并列枚举拆行 (标签：A；B；C -> 标签： + 独立值行 A / B / C，与后续同级值对齐)
 */
export function normalizeOutlineLines(lines = [], policy = {}) {
  const list = Array.isArray(lines) ? lines.map(l => String(l || '').trim()).filter(Boolean) : [];
  if (list.length === 0) return [];

  const foldRedundant = policy?.foldRedundantChildLabel !== false;
  const foldSingle = policy?.foldSingleValueGroup !== false;
  const maxFoldChars = Number(policy?.maxSingleValueFoldChars ?? 60);
  const splitThreshold = Number(policy?.splitSemicolonEnumThreshold ?? 2);

  const normLbl = (s) => String(s || '').replace(/[：:\s]/g, '').toLowerCase();
  const isSeqHeader = (s) => Boolean(parseMultiSegmentSeqHeading(s));
  const parseKv = (s) => parseOutlineKv(s);
  const resolvedNormColon = (policy?.kvColon !== undefined && policy?.kvColon !== null)
    ? String(policy.kvColon)
    : (policy?.kvColonByLang && policy?.sourceLanguage
        ? resolveChannelMapEntry(policy.kvColonByLang, policy.sourceLanguage, policy?.languageChannelAliases || null, null)
        : null);
  const resolvedNormValSep = (policy?.kvValueSeparator !== undefined && policy?.kvValueSeparator !== null)
    ? String(policy.kvValueSeparator)
    : (policy?.kvValueSeparatorByLang && policy?.sourceLanguage
        ? resolveChannelMapEntry(policy.kvValueSeparatorByLang, policy.sourceLanguage, policy?.languageChannelAliases || null, null)
        : null);
  const formatKvPrefix = (colon, hasValue) => {
    const effColon = resolvedNormColon !== null ? resolvedNormColon : colon;
    if (!hasValue) return effColon;
    if (resolvedNormValSep !== null && resolvedNormValSep !== undefined) {
      return `${effColon}${resolvedNormValSep}`;
    }
    return effColon === ':' ? ': ' : effColon;
  };

  // Pass 1: 父子同名标签折叠
  let step1 = [];
  for (let i = 0; i < list.length; i++) {
    const cur = list[i];
    const seqParsed = foldRedundant ? parseMultiSegmentSeqHeading(cur) : null;
    if (seqParsed && i + 1 < list.length) {
      const nextKv = parseKv(list[i + 1]);
      if (nextKv && nextKv.value && normLbl(seqParsed.stem) === normLbl(nextKv.label)) {
        const sep = formatKvPrefix(nextKv.colon, true);
        step1.push(`${seqParsed.seqPrefix}\t${nextKv.label}${sep}${nextKv.value}`);
        i++;
        continue;
      }
    }
    step1.push(cur);
  }

  // Pass 2: 单值悬空标签折叠
  let step2 = [];
  for (let i = 0; i < step1.length; i++) {
    const cur = step1[i];
    const curKv = !isSeqHeader(cur) ? parseKv(cur) : null;
    const preserveHangRe = policy?.preserveHangingLabelPattern ? new RegExp(policy.preserveHangingLabelPattern, 'i') : null;
    if (foldSingle && curKv && !curKv.value && !(preserveHangRe && preserveHangRe.test(cur)) && i + 1 < step1.length) {
      const nxt = step1[i + 1];
      const nxtIsPlainVal = !isSeqHeader(nxt) && !parseKv(nxt);
      const afterNxt = i + 2 < step1.length ? step1[i + 2] : '';
      const afterIsPlainVal = Boolean(afterNxt && !isSeqHeader(afterNxt) && !parseKv(afterNxt));
      const hasMultiEnum = splitThreshold >= 2 && nxt.split(/[；;]/).map(x => x.trim()).filter(Boolean).length >= splitThreshold;
      if (nxtIsPlainVal && !afterIsPlainVal && !hasMultiEnum && nxt.length <= maxFoldChars) {
        const sep = formatKvPrefix(curKv.colon, true);
        step2.push(`${curKv.label}${sep}${nxt}`);
        i++;
        continue;
      }
    }
    step2.push(cur);
  }

  // Pass 3: 分号并列枚举拆行 + 同行分号多键值拆行 (如 K1：V1；K2：V2)
  const step3 = [];
  for (const cur of step2) {
    const multiKvParts = !isSeqHeader(cur)
      ? cur.split(/[；;]\s*(?=[^；;：:]{1,16}[：:])/).map(x => x.trim()).filter(Boolean)
      : [cur];
    if (multiKvParts.length > 1) {
      step3.push(...multiKvParts);
      continue;
    }
    if (splitThreshold >= 2 && !isSeqHeader(cur)) {
      const kv = parseKv(cur);
      if (kv && kv.value) {
        const parts = kv.value.split(/[；;]/).map(x => x.trim()).filter(Boolean);
        if (parts.length >= splitThreshold) {
          step3.push(`${kv.label}${formatKvPrefix(kv.colon, false)}`);
          step3.push(...parts);
          continue;
        }
      }
    }
    step3.push(cur);
  }

  // Pass 4: 仅对真正跨 >=2 视觉行的多行/超宽值执行换行缩进对齐 (Topology-driven Line Capacity, 零魔数兜底)
  const unwrapMultiLine = policy?.unwrapMultiLineValues !== false;
  const colWidthDxa = policy?.colWidthDxa !== undefined && policy?.colWidthDxa !== null ? Number(policy.colWidthDxa) : null;
  const fontSz = policy?.fontSize !== undefined && policy?.fontSize !== null ? Number(policy.fontSize) : null;
  const defaultLineCapacity = (Number.isFinite(colWidthDxa) && colWidthDxa > 0 && Number.isFinite(fontSz) && fontSz > 0)
    ? Math.max(20, Math.floor((colWidthDxa - Math.round(fontSz * 10 * 3.5)) / (fontSz * 10)))
    : null;
  const lineCapacityChars = policy?.inlineValueWrapChars !== undefined && policy?.inlineValueWrapChars !== null
    ? Number(policy.inlineValueWrapChars)
    : defaultLineCapacity;
  const visualWidth = (str) => {
    let w = 0;
    for (const ch of String(str || '')) {
      w += ch.charCodeAt(0) > 0x7f ? 1 : 0.5;
    }
    return w;
  };
  const exceedsSingleVisualLine = (fullLine, val) => {
    const v = String(val || '').trim();
    if (!v) return false;
    if (v.includes('\n')) return true;
    if (!Number.isFinite(lineCapacityChars) || lineCapacityChars <= 0) return false;
    return visualWidth(fullLine) > lineCapacityChars;
  };
  if (!unwrapMultiLine) {
    return Array.isArray(policy?.emptyValueMarkers) && policy.emptyValueMarkers.length > 0
      ? prunePromotedParentEmptyValues(step3, {
          emptyValueMarkers: policy.emptyValueMarkers,
          seqPattern: policy.seqPattern,
          isParentPredicate: policy.promotedParentPredicate
        })
      : step3;
  }

  const step4 = [];
  for (const cur of step3) {
    const curKv = !isSeqHeader(cur) ? parseKv(cur) : null;
    if (curKv && curKv.value && exceedsSingleVisualLine(cur, curKv.value)) {
      step4.push(`${curKv.label}${formatKvPrefix(curKv.colon, false)}`);
      step4.push(curKv.value);
    } else {
      step4.push(cur);
    }
  }
  return Array.isArray(policy?.emptyValueMarkers) && policy.emptyValueMarkers.length > 0
    ? prunePromotedParentEmptyValues(step4, {
        emptyValueMarkers: policy.emptyValueMarkers,
        seqPattern: policy.seqPattern,
        isParentPredicate: policy.promotedParentPredicate
      })
    : step4;
}

/**
 * 纯形式通栏大纲结构分类器 (Zero-Hardcoding Outline Hierarchy Classifier)
 * 仅依据序号前缀、有效冒号边界与悬空分组栈推导层级深度与加粗策略，不硬编码行业词表。
 * 自动适配“含序号父级（如 2.X）”与“无序号源文（顶级标签顶格 0）”两种构型。
 */
export function classifyOutlineHierarchy(lines = [], options = {}) {
  const overrides = (options?.roleOverrides && typeof options.roleOverrides === 'object') ? options.roleOverrides : {};
  const list = Array.isArray(lines) ? lines : [];
  const hasSequencedParents = list.some((raw) => Boolean(parseMultiSegmentSeqHeading(raw)));
  const hasNestedParents = Boolean(options?.nestedGroupParents && Object.keys(options.nestedGroupParents).length > 0);
  const hasNestedPairs = Array.isArray(options?.nestedChildParentPairs) && options.nestedChildParentPairs.length > 0;
  const hasHierarchyHints = hasNestedParents || hasNestedPairs;
  const openGroupsByLevel = new Map();
  const clearOpenGroups = (fromLevel = 0) => {
    for (const k of Array.from(openGroupsByLevel.keys())) {
      if (k >= fromLevel) openGroupsByLevel.delete(k);
    }
  };
  const recordOpenGroup = (lvl, textLine, isDeclaredChild = false) => {
    clearOpenGroups(lvl);
    const stem = normalizeHeadingStem(textLine);
    if (stem) openGroupsByLevel.set(lvl, { stem, raw: String(textLine || '').trim(), isDeclaredChild });
  };
  let hasSeenActiveParent = false;
  let currentGroupLevel = 0;
  let lastWasHangingGroup = false;
  let lastWasValueLine = false;
  let groupHasKvChildren = false;
  let lastLineLevel = 0;

  return list.map((rawLine, idx) => {
    const line = String(rawLine || '').trim();
    const override = overrides[line] || null;
    if (override) {
      const ovRoleNorm = normalizeRoleKey(override.roleParamsKey || override.outlineRole || '');
      if (ovRoleNorm !== 'EXPLANATION') hasSeenActiveParent = true;
      if (override.hierarchyLevel === 0) {
        currentGroupLevel = 0;
        clearOpenGroups(0);
        lastWasHangingGroup = false;
        groupHasKvChildren = false;
      }
      lastWasValueLine = false;
      lastLineLevel = override.hierarchyLevel ?? currentGroupLevel;
      return {
        lineIndex: idx + 1,
        text: line,
        hierarchyLevel: lastLineLevel,
        outlineRole: override.outlineRole || 'KV_INLINE',
        roleParamsKey: override.roleParamsKey || (lastLineLevel === 0 ? 'PARENT_LABEL' : 'SUB_LABEL'),
        boldLabel: Boolean(override.boldLabel),
        boldValue: Boolean(override.boldValue)
      };
    }

    // 1. 序号父标题信号 (如 "2.1 物质或混合物的分类" / "2.2 标签要素：无" / "1.2État physique:")
    if (parseMultiSegmentSeqHeading(line)) {
      hasSeenActiveParent = true;
      currentGroupLevel = 0;
      clearOpenGroups(0);
      lastWasHangingGroup = false;
      lastWasValueLine = false;
      groupHasKvChildren = false;
      lastLineLevel = 0;
      const hasInlineVal = /^[^：:]{1,45}[：:]\s*\S+/.test(line);
      return {
        lineIndex: idx + 1,
        text: line,
        hierarchyLevel: 0,
        outlineRole: 'PARENT_HEADER',
        roleParamsKey: 'SEQUENCED_LABEL',
        boldLabel: true,
        boldValue: !hasInlineVal
      };
    }

    // 2. 有效冒号边界信号 (使用共享 parseOutlineKv 保持全链路严格对齐，跳过通用编码前缀句)
    const codedPat = options?.codedStatementPattern;
    const codedRe = codedPat
      ? (codedPat instanceof RegExp ? codedPat : new RegExp(String(codedPat), 'i'))
      : /^[A-Z]{1,4}\d{3}(?:\s*\+\s*[A-Z]{1,4}\d{3})*(?=\s|\p{L})/iu;
    const isCodedStatement = codedRe.test(line);
    const kvObj = isCodedStatement ? null : parseOutlineKv(line);
    if (kvObj) {
      hasSeenActiveParent = true;
      const val = kvObj.value;
      const maxGroup = hasSequencedParents ? 2 : 1;
      const baseGroup = hasSequencedParents ? 1 : 0;
      if (!val) {
        // 悬空分组题头：优先匹配 L1 声明的子容器嵌套关系；否则支持连续悬空递进并在非子级兄弟出现时准确弹栈
        const declaredLevel = hasHierarchyHints
          ? resolveDeclaredNestedGroupLevel({
              rawLine: line,
              openGroupsByLevel,
              nestedGroupParents: options?.nestedGroupParents,
              nestedChildParentPairs: options?.nestedChildParentPairs
            })
          : null;
        const activeIsDeclaredNested = Boolean(openGroupsByLevel.get(currentGroupLevel)?.isDeclaredChild);
        let nextLevel;
        if (declaredLevel !== null) {
          nextLevel = Math.min(declaredLevel, maxGroup);
        } else if (lastWasHangingGroup) {
          nextLevel = Math.min(currentGroupLevel + 1, maxGroup);
        } else if (currentGroupLevel === 0) {
          nextLevel = baseGroup;
        } else if (activeIsDeclaredNested && currentGroupLevel > baseGroup) {
          nextLevel = baseGroup;
        } else {
          nextLevel = currentGroupLevel;
        }
        currentGroupLevel = nextLevel;
        recordOpenGroup(nextLevel, line, declaredLevel !== null);
        lastWasHangingGroup = true;
        lastWasValueLine = false;
        groupHasKvChildren = false;
        lastLineLevel = nextLevel;
        return {
          lineIndex: idx + 1,
          text: line,
          hierarchyLevel: nextLevel,
          outlineRole: 'GROUP_HEADER',
          roleParamsKey: nextLevel === 0 ? 'PARENT_LABEL' : 'SUB_LABEL',
          boldLabel: true,
          boldValue: false
        };
      }
      // 行内键值：先检查是否属于已打开容器的声明式子标签；若脱离深层嵌套子块回到同级则恢复基线层
      const declaredKvLevel = hasHierarchyHints
        ? resolveDeclaredNestedGroupLevel({
            rawLine: kvObj.label,
            openGroupsByLevel,
            nestedGroupParents: options?.nestedGroupParents,
            nestedChildParentPairs: options?.nestedChildParentPairs
          })
        : null;
      let kvLevel;
      let isSiblingAtGroupLevel = false;
      const activeKvIsDeclaredNested = Boolean(openGroupsByLevel.get(currentGroupLevel)?.isDeclaredChild);
      if (declaredKvLevel !== null) {
        kvLevel = Math.min(declaredKvLevel, maxGroup);
        currentGroupLevel = Math.max(baseGroup, kvLevel - 1);
        clearOpenGroups(kvLevel);
      } else if (activeKvIsDeclaredNested && !lastWasHangingGroup && currentGroupLevel > baseGroup) {
        currentGroupLevel = baseGroup;
        clearOpenGroups(baseGroup + 1);
        groupHasKvChildren = false;
        kvLevel = baseGroup;
      } else {
        const shouldResetToTop = !hasSequencedParents && (
          (!lastWasHangingGroup && currentGroupLevel === 0)
          || (lastWasValueLine && !groupHasKvChildren)
        );
        isSiblingAtGroupLevel = hasSequencedParents && currentGroupLevel >= 1 && !lastWasHangingGroup && !groupHasKvChildren;
        kvLevel = shouldResetToTop ? 0 : (isSiblingAtGroupLevel ? currentGroupLevel : (currentGroupLevel + 1));
      }
      if (kvLevel === 0) {
        currentGroupLevel = 0;
        clearOpenGroups(0);
        groupHasKvChildren = false;
      } else if (currentGroupLevel > 0 && !isSiblingAtGroupLevel && declaredKvLevel === null) {
        groupHasKvChildren = true;
      }
      lastWasHangingGroup = false;
      lastWasValueLine = false;
      lastLineLevel = kvLevel;
      return {
        lineIndex: idx + 1,
        text: line,
        hierarchyLevel: kvLevel,
        outlineRole: 'KV_INLINE',
        roleParamsKey: kvLevel === 0 ? 'PARENT_LABEL' : 'SUB_LABEL',
        boldLabel: true,
        boldValue: false
      };
    }

    // 3. 无冒号纯值行：未见过任何有效父级前严禁产生孤立子级缩进，统一归为 level 0 EXPLANATION
    if (!hasSeenActiveParent) {
      clearOpenGroups(0);
      lastWasHangingGroup = false;
      lastWasValueLine = false;
      lastLineLevel = 0;
      return {
        lineIndex: idx + 1,
        text: line,
        hierarchyLevel: 0,
        outlineRole: 'EXPLANATION',
        roleParamsKey: 'EXPLANATION',
        boldLabel: false,
        boldValue: false
      };
    }
    const valLevel = lastWasHangingGroup
      ? currentGroupLevel + 1
      : (lastLineLevel === 0 ? 1 : (currentGroupLevel > 0 ? currentGroupLevel + 1 : Math.max(hasSequencedParents ? 2 : 1, lastLineLevel)));
    lastWasHangingGroup = false;
    lastWasValueLine = true;
    lastLineLevel = valLevel;
    return {
      lineIndex: idx + 1,
      text: line,
      hierarchyLevel: valLevel,
      outlineRole: 'VALUE_LINE',
      roleParamsKey: 'VALUE_LINE',
      boldLabel: false,
      boldValue: false
    };
  });
}


/**
 * 多序号打包双列 KV 通用拆分器：
 * 当左侧单元格包含 >=2 个 `\d+\.\d+` 序号标签，且右侧存在对应数量的换行/空白分段时，
 * 按 1:1 顺序拆分为多条独立 KV 记录（零章节/字段硬编码）。
 */
export function unpackMultiSeqKvRow(labelCell, valueCell, opts = undefined) {
  const lblRaw = String(labelCell || '').trim();
  const valRaw = String(valueCell || '').trim();
  if (!lblRaw) return [];

  const seqMatches = [...lblRaw.matchAll(/(?:^|\s)(\d+\.\d+[\s\S]*?)(?=\s+\d+\.\d+|$)/g)];
  if (seqMatches.length < 2) {
    return [{ label: sanitizeDegreeAndPunctuation(lblRaw, opts), value: sanitizeDegreeAndPunctuation(valRaw, opts) }];
  }

  const labels = seqMatches.map((m) => sanitizeDegreeAndPunctuation(m[1].trim(), opts));
  let values = valRaw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  if (values.length < labels.length) {
    const spaceSplit = valRaw.split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
    if (spaceSplit.length === labels.length) {
      values = spaceSplit;
    } else if (values.length === 1 && labels.length === 2) {
      const twoTokenSplit = valRaw.match(/^(\S+)\s+([＜<>≥≤]?\s*\d+.*)$/);
      if (twoTokenSplit) values = [twoTokenSplit[1], twoTokenSplit[2]];
    }
  }

  return labels.map((lbl, idx) => ({
    label: lbl,
    value: sanitizeDegreeAndPunctuation(values[idx] ?? (idx === 0 ? valRaw : ''), opts)
  }));
}

/**
 * 多列粘连数据行通用拆分器：
 * 依据存在换行或多 Token 的锚点列（优先 CAS 校验列），将单行粘连记录无损拆分为 N 行。
 */
export function unpackMultiColPackedRow(cells = [], opts = undefined) {
  const arr = (cells || []).map((c) => String(typeof c === 'string' ? c : (c?.text ?? '')).trim());
  if (arr.length === 0) return [];

  const splitCellLines = arr.map((text) => {
    const byNewline = text.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
    if (byNewline.length > 1) return byNewline;
    const byMultiSpace = text.split(/\s{2,}/).map((s) => s.trim()).filter(Boolean);
    if (byMultiSpace.length > 1) return byMultiSpace;
    const multiTokens = opts?.multiRecordTokenPattern
      ? text.match(opts.multiRecordTokenPattern instanceof RegExp ? opts.multiRecordTokenPattern : new RegExp(String(opts.multiRecordTokenPattern), 'g'))
      : text.match(/\b\d+(?:[-/]\d+)+\b/g);
    if (multiTokens && multiTokens.length > 1) {
      return text.split(/\s+/).map((s) => s.trim()).filter(Boolean);
    }
    return [text];
  });

  const maxRecords = Math.max(...splitCellLines.map((x) => x.length));
  if (maxRecords <= 1) return [arr];

  const rows = [];
  for (let i = 0; i < maxRecords; i++) {
    rows.push(splitCellLines.map((colItems) => sanitizeDegreeAndPunctuation(colItems[i] ?? '', opts)));
  }
  return rows;
}

/**
 * 单格 K:V 文本向目标拓扑投影器：
 * 当目标模板槽位为 2_COL_KV 而源文是单格通栏 `Label: Value` 时，按首个冒号边界自动拆成两列。
 */
export function projectColonTextToTopologyRow(text, targetGridType = '2_COL_KV', opts = undefined) {
  const clean = sanitizeDegreeAndPunctuation(text, opts);
  if (targetGridType !== '2_COL_KV') return [clean];
  const idxCn = clean.indexOf('：');
  const idxEn = clean.indexOf(':');
  let splitIdx = -1;
  if (idxCn > 0 && idxEn > 0) splitIdx = Math.min(idxCn, idxEn);
  else splitIdx = Math.max(idxCn, idxEn);

  if (splitIdx <= 0 || splitIdx >= clean.length - 1) return [clean, ''];
  const left = clean.slice(0, splitIdx + 1).trim();
  const right = clean.slice(splitIdx + 1).trim();
  return [left, right];
}



function stripProtectedColonSpans(line) {
  return String(line || '')
    .replace(/\b(?:https?|ftp):\/\/[^\s\u3000；。！？!?：，、（）()【】]*/gi, ' ')
    .replace(/(?<![A-Za-z0-9_.])\d{1,4}(?::\d{1,4})+(?![A-Za-z0-9_.])/g, ' ');
}

export function countStructuredKvColonBoundaries(line, options = {}) {
  const maxLabelLen = Number(options?.maxLabelLength ?? 45);
  const sanitized = stripProtectedColonSpans(line);
  const matches = sanitized.match(new RegExp(`(?:^|[\\s。；;！？!?])[^：:\\r\\n。；;！？!?]{1,${maxLabelLen}}[：:]`, 'g')) || [];
  return matches.length;
}

/**
 * 纯结构检测单行内的标点混用与多键值挤行（COMPOUND_MULTI_KV_LINE vs PUNCTUATION_MIXED_COLON），
 * 供 Action Ledger 与机械分类提案区分“仅需改标点”与“必须结构拆分”两类问题。
 */
export function detectPunctuationMixedIssues(text, options = {}) {
  const s = String(text || '').trim();
  if (!s) return [];
  const maxLabelLen = Number(options?.maxLabelLength ?? 45);
  const maxSemiLabelLen = Number(options?.maxSemiLabelLength ?? 16);
  const minSemiValueLen = Number(options?.minSemiValueLen ?? 4);
  const issues = [];
  const lines = s.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    if (countStructuredKvColonBoundaries(line, { maxLabelLength: maxLabelLen }) >= 2) {
      issues.push({
        type: 'COMPOUND_MULTI_KV_LINE',
        structural: true,
        text: line
      });
    }
  }
  const firstLine = lines[0] || s;
  const kvInspectLine = stripProtectedColonSpans(firstLine);
  const kv = kvInspectLine.match(new RegExp(`^([^：:]{1,${maxLabelLen}}?)([：:])\\s*(.*)$`));
  if (kv && kv[1].trim().length > 0 && !/[。；！？!?]/.test(kv[1]) && !/^(?:https?|ftp)$/i.test(kv[1].trim()) && !/^\d{1,4}$/.test(kv[1].trim())) {
    const explicitColon = options?.expectedColon || null;
    if (explicitColon) {
      if (kv[2] !== explicitColon) {
        issues.push({ type: 'PUNCTUATION_MIXED_COLON', structural: false, expected: explicitColon, actual: kv[2], text: firstLine });
      }
    } else if (options?.allowScriptColonCheck !== false) {
      const hasHanzi = /[\u4e00-\u9fff]/.test(firstLine);
      if (hasHanzi && kv[2] === ':') {
        issues.push({ type: 'PUNCTUATION_MIXED_COLON', structural: false, expected: '：', actual: ':', text: firstLine });
      } else if (!hasHanzi && kv[2] === '：') {
        issues.push({ type: 'PUNCTUATION_MIXED_COLON', structural: false, expected: ':', actual: '：', text: firstLine });
      }
    }
    return issues;
  }
  const semiKv = firstLine.match(new RegExp(`^([^：:；;。！？!?\\n]{1,${maxSemiLabelLen}})([；;])\\s*(.+)$`));
  let nonKvSemiRe = null;
  if (options?.nonKvSemicolonHeadPattern) {
    if (options.nonKvSemicolonHeadPattern instanceof RegExp) {
      nonKvSemiRe = options.nonKvSemicolonHeadPattern;
    } else {
      try {
        nonKvSemiRe = new RegExp(String(options.nonKvSemicolonHeadPattern), 'i');
      } catch (err) {
        throw new Error(`[OUTLINE_NORMALIZER_CONFIG_ERROR] Invalid L1 nonKvSemicolonHeadPattern: ${err?.message || err}`);
      }
    }
  }
  if (
    semiKv
    && semiKv[3].length >= minSemiValueLen
    && !/[=<>≤≥≈~～＜＞＝≧≦]/.test(semiKv[1])
    && !(nonKvSemiRe && nonKvSemiRe.test(semiKv[1].trim()))
  ) {
    issues.push({ type: 'CANDIDATE_KV_WITH_SEMICOLON', structural: false, expected: options?.expectedColon || '：', actual: semiKv[2], candidateLabel: semiKv[1].trim(), text: firstLine });
  }
  return issues;
}

/**
 * 纯 L1 注入驱动的多同级标签粘连检测器（L2 零业务字面量）：
 * 若单行文本同时命中 >= 2 个不同已启用的 L1 user_label_mappings 标签（含别名），
 * 则触发 COMPOUND_SIBLING_LABELS_UNSPLIT 结构标红，要求 Agent 拆分为独立同级节点。
 */
export function detectCompoundRegisteredLabels(text, labelMappings = [], sectionHint = '') {
  const raw = String(text || '').trim();
  if (!raw || !Array.isArray(labelMappings) || labelMappings.length < 2) return [];
  const activeMappings = filterActiveLabelMappings(labelMappings, sectionHint);
  if (activeMappings.length < 2) return [];

  const aliasEntries = [];
  for (const m of activeMappings) {
    const id = String(m.id || m.sourceLabel || m.targetLabel || '');
    if (!id) continue;
    const rawAliases = [m.sourceLabel, ...(Array.isArray(m.aliases) ? m.aliases : [])]
      .map((a) => String(a || '').replace(/[：:]$/, '').trim())
      .filter((a) => a.length >= 2);
    for (const alias of rawAliases) {
      aliasEntries.push({ id, alias, lower: alias.toLowerCase(), isAscii: /^[\x00-\x7f]+$/.test(alias) });
    }
  }
  aliasEntries.sort((a, b) => b.alias.length - a.alias.length);

  const issues = [];
  const lines = raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const line of lines) {
    const lowerLine = line.toLowerCase();
    const occupied = [];
    const matchedIds = new Set();
    const matchedLabels = [];
    for (const entry of aliasEntries) {
      if (matchedIds.has(entry.id)) continue;
      let searchFrom = 0;
      while (searchFrom < lowerLine.length) {
        const idx = lowerLine.indexOf(entry.lower, searchFrom);
        if (idx < 0) break;
        const end = idx + entry.lower.length;
        searchFrom = idx + 1;
        if (entry.isAscii) {
          const prevCh = idx > 0 ? lowerLine[idx - 1] : '';
          const nextCh = end < lowerLine.length ? lowerLine[end] : '';
          if (/[a-z0-9]/.test(prevCh) || /[a-z0-9]/.test(nextCh)) continue;
        }
        const overlaps = occupied.some(([s, e]) => idx < e && end > s);
        if (overlaps) continue;
        occupied.push([idx, end]);
        matchedIds.add(entry.id);
        matchedLabels.push(entry.alias);
        break;
      }
    }
    if (matchedIds.size >= 2) {
      issues.push({
        type: 'COMPOUND_SIBLING_LABELS_UNSPLIT',
        structural: true,
        matchedLabels,
        text: line
      });
    }
  }
  return issues;
}

/**
 * L2 纯通用结构异常检测（零业务词、零固定章节号）：
 * 1. 检测任意节内的数字序列断层（如 X.1 后直接跳到 X.3）
 * 2. 检测在最后一个编号子节之后孤立追加的未归位条目
 */
export function detectUniversalSectionAnomalies(lines = [], sectionNumber = null, options = {}) {
  const arr = Array.isArray(lines) ? lines.map((l) => String(l || '').trim()).filter(Boolean) : [];
  const anomalies = [];
  if (arr.length === 0) return anomalies;

  const seqItems = [];
  arr.forEach((line, idx) => {
    const m = line.match(/^(\d+)\.(\d+)(?!\d)/);
    if (m) {
      seqItems.push({ major: Number(m[1]), minor: Number(m[2]), idx, line });
    }
  });

  if (seqItems.length >= 2) {
    for (let i = 1; i < seqItems.length; i++) {
      const prev = seqItems[i - 1];
      const curr = seqItems[i];
      if (curr.major === prev.major && curr.minor - prev.minor > 1) {
        const missingNums = [];
        for (let k = prev.minor + 1; k < curr.minor; k++) missingNums.push(`${curr.major}.${k}`);
        anomalies.push({
          sectionNumber: sectionNumber ?? curr.major,
          severity: 'RED_WARNING',
          issue: 'SEQUENCE_GAP_DETECTED',
          text: `${prev.line} -> ${curr.line}`,
          reason: `检测到编号序列断层（缺失 ${missingNums.join(', ')}），需 Agent 核实是否遗漏父级编号或存在未归位分组`,
          resolvedByAgent: false
        });
      }
    }
  }
  if (Array.isArray(options?.classifiedNodes)) {
    const orphanRes = hasOrphanIndentedChildBeforeParent(options.classifiedNodes);
    if (orphanRes.orphan) {
      anomalies.push({
        sectionNumber,
        severity: 'RED_WARNING',
        issue: 'ORPHAN_INDENTED_CHILD_WITHOUT_PARENT',
        text: String(orphanRes.node?.text || ''),
        reason: '检测到无前置父级节点却带有子级缩进的孤立条目，禁止直接渲染为子级缩进',
        resolvedByAgent: false
      });
    }
  }
  const advisories = scanAdvisoryPolicies(
    arr.join('\n'),
    sectionNumber,
    options?.advisoryPolicies || []
  );
  for (const adv of advisories) {
    anomalies.push({
      sectionNumber: sectionNumber ?? adv.sectionNumber,
      severity: 'WARNING',
      issue: adv.code || 'POLICY_ADVISORY',
      text: adv.matched,
      reason: adv.message,
      resolvedByAgent: false
    });
  }
  return anomalies;
}

/**
 * 保留大小写的词条键清洗（剥离全半角冒号与空白含全角空格 \u3000，供区分大小写词典查表复用）。
 */
export function normalizeCleanKey(text = '') {
  return String(text || '').replace(/[：:\s\u3000]/g, '');
}

/**
 * 统一标签归一化键（剥离显式序号前缀、全半角冒号/分号与空白含全角空格 \u3000 并小写）
 */
export function normalizeLabelMappingKey(text = '') {
  const { stem } = splitLabelSequencePrefix(text);
  return normalizeCleanKey(stem).replace(/[；;]/g, '').toLowerCase();
}

/**
 * 统一按 sectionHint 过滤已启用的 L1 标签映射条目：
 * sectionHint 为空或 'any'（忽略大小写）的条目视为全局条目，否则严格匹配对应 sectionHint。
 */
export function filterActiveLabelMappings(labelMappings = [], sectionHint = '') {
  const mappings = Array.isArray(labelMappings)
    ? labelMappings.filter((m) => m && m.enabled !== false && m.enabled !== 0)
    : [];
  const secStr = sectionHint !== undefined && sectionHint !== null ? String(sectionHint).trim() : '';
  return mappings.filter((m) => {
    const mh = m.sectionHint !== undefined && m.sectionHint !== null ? String(m.sectionHint).trim() : '';
    if (!mh || mh.toLowerCase() === 'any') return true;
    return Boolean(secStr && mh === secStr);
  });
}

/**
 * SSOT 构造表驱动标签映射解析器的通道与语言选项：
 * 统一合并 L1 / userGov / activePackRoot 的部分 outlinePolicyDefaults 与 aliases，
 * 并严格仅从 L1 / userGov 读取 allowed/skip sourceLanguage 策略（不从 domain pack 注入）。
 */
export function resolveLabelMappingOptions({
  l1Policy = null,
  userGov = null,
  activePackRoot = null,
  sourceLanguage = ''
} = {}) {
  const packDefaults = activePackRoot?.ooxmlDomainRules?.outlinePolicyDefaults || {};
  const userDefaults = userGov?.policy?.outlinePolicyDefaults || {};
  const userPunct = userGov?.policy?.punctuationPolicy || {};
  const l1Defaults = l1Policy?.outlinePolicyDefaults || {};
  const l1Punct = l1Policy?.punctuationPolicy || {};
  const mergedKvColonByLang = (
    packDefaults.kvColonByLang
    || userDefaults.kvColonByLang
    || userPunct.kvColonByLang
    || l1Defaults.kvColonByLang
    || l1Punct.kvColonByLang
  )
    ? {
        ...(packDefaults.kvColonByLang || {}),
        ...(userDefaults.kvColonByLang || {}),
        ...(userPunct.kvColonByLang || {}),
        ...(l1Defaults.kvColonByLang || {}),
        ...(l1Punct.kvColonByLang || {})
      }
    : null;
  const mergedKvValueSepByLang = (
    packDefaults.kvValueSeparatorByLang
    || userDefaults.kvValueSeparatorByLang
    || userPunct.kvValueSeparatorByLang
    || l1Defaults.kvValueSeparatorByLang
    || l1Punct.kvValueSeparatorByLang
  )
    ? {
        ...(packDefaults.kvValueSeparatorByLang || {}),
        ...(userDefaults.kvValueSeparatorByLang || {}),
        ...(userPunct.kvValueSeparatorByLang || {}),
        ...(l1Defaults.kvValueSeparatorByLang || {}),
        ...(l1Punct.kvValueSeparatorByLang || {})
      }
    : null;
  const mergedLangAliases = (
    activePackRoot?.ooxmlDomainRules?.languageChannelAliases
    || userGov?.policy?.languageChannelAliases
    || l1Policy?.languageChannelAliases
  )
    ? {
        ...(activePackRoot?.ooxmlDomainRules?.languageChannelAliases || {}),
        ...(userGov?.policy?.languageChannelAliases || {}),
        ...(l1Policy?.languageChannelAliases || {})
      }
    : null;
  const pickExplicit = (topL1, topGov, defL1, defGov) => {
    if (topL1 !== undefined) return topL1;
    if (topGov !== undefined) return topGov;
    if (defL1 !== undefined) return defL1;
    if (defGov !== undefined) return defGov;
    return null;
  };
  return {
    sourceLanguage: sourceLanguage || '',
    kvColonByLang: mergedKvColonByLang,
    kvValueSeparatorByLang: mergedKvValueSepByLang,
    languageChannelAliases: mergedLangAliases,
    allowedSourceLanguages: pickExplicit(
      l1Policy?.labelMappingAllowedSourceLanguages,
      userGov?.policy?.labelMappingAllowedSourceLanguages,
      l1Defaults?.labelMappingAllowedSourceLanguages,
      userDefaults?.labelMappingAllowedSourceLanguages
    ),
    skipSourceLanguages: pickExplicit(
      l1Policy?.labelMappingSkipSourceLanguages,
      userGov?.policy?.labelMappingSkipSourceLanguages,
      l1Defaults?.labelMappingSkipSourceLanguages,
      userDefaults?.labelMappingSkipSourceLanguages
    )
  };
}

function isMappingChannelSkipped(options = {}) {
  const aliases = options?.languageChannelAliases || null;
  const rawLang = String(options?.sourceLanguage || '').trim();
  const normLang = canonicalizeLocaleCode(rawLang, aliases);
  const baseLang = rawLang.toLowerCase().split(/[-_]/)[0];
  const matchesList = (list) => list.some((entry) => {
    const canon = canonicalizeLocaleCode(entry, aliases);
    const low = String(entry || '').trim().toLowerCase();
    return Boolean((normLang && canon && normLang === canon) || (baseLang && low && baseLang === low));
  });

  if (Array.isArray(options?.skipSourceLanguages) && options.skipSourceLanguages.length > 0 && rawLang) {
    if (matchesList(options.skipSourceLanguages)) return true;
  }
  if (Array.isArray(options?.allowedSourceLanguages) && options.allowedSourceLanguages.length > 0) {
    if (!rawLang || !matchesList(options.allowedSourceLanguages)) return true;
  }
  return false;
}

/**
 * SSOT 表驱动标签映射索引器与解析器（零业务词、零固定语种或章节字面量）：
 * 统一服务大纲段落还原 (`applyLabelMappingsAndParentRestore`)、行级查表 (`resolveRowLabelMapping`)
 * 与双语同构识别，支持注入 `skipSourceLanguages`、`allowedSourceLanguages`、`kvColon` 与 `kvColonByLang`。
 */
export function createLabelMappingResolver(labelMappings = [], sectionHint = '', options = {}) {
  const activeMappings = filterActiveLabelMappings(labelMappings, sectionHint);
  const skipped = isMappingChannelSkipped(options);
  const lookup = new Map();
  if (!skipped && activeMappings.length > 0) {
    for (const m of activeMappings) {
      const keys = [m.sourceLabel, ...(Array.isArray(m.aliases) ? m.aliases : [])].filter(Boolean);
      for (const k of keys) {
        const nk = normalizeLabelMappingKey(k);
        if (nk && !lookup.has(nk)) lookup.set(nk, m);
      }
    }
  }
  const explicitColon = options?.kvColon !== undefined && options?.kvColon !== null ? String(options.kvColon) : null;
  const resolvedChannelColon = explicitColon ?? (
    options?.kvColonByLang && options?.sourceLanguage
      ? resolveChannelMapEntry(options.kvColonByLang, options.sourceLanguage, options?.languageChannelAliases || null, null)
      : null
  );
  const kvColon = resolvedChannelColon ? String(resolvedChannelColon) : null;
  const explicitValSep = options?.kvValueSeparator !== undefined && options?.kvValueSeparator !== null ? String(options.kvValueSeparator) : null;
  const resolvedValSep = explicitValSep ?? (
    options?.kvValueSeparatorByLang && options?.sourceLanguage
      ? resolveChannelMapEntry(options.kvValueSeparatorByLang, options.sourceLanguage, options?.languageChannelAliases || null, null)
      : null
  );
  const kvValueSeparator = resolvedValSep !== null && resolvedValSep !== undefined ? String(resolvedValSep) : null;

  const match = (rawLabel = '') => {
    if (skipped || lookup.size === 0) return null;
    const candKey = normalizeLabelMappingKey(rawLabel);
    return candKey ? (lookup.get(candKey) || null) : null;
  };

  const resolve = (rawLabel = '') => {
    const raw = String(rawLabel || '').trim();
    if (!raw || skipped || lookup.size === 0) return { matched: false, label: raw, mapping: null };
    const hit = match(raw);
    if (!hit || !hit.targetLabel) return { matched: false, label: raw, mapping: null };

    const { seqPrefix, separator: rawSeqSep } = splitLabelSequencePrefix(raw);
    const targetRaw = String(hit.targetLabel).trim();
    const { seqPrefix: targetSeqPrefix } = splitLabelSequencePrefix(targetRaw);
    const targetHasSeq = Boolean(targetSeqPrefix);
    const targetStem = targetRaw.replace(/[：:]+$/, '');
    const rawHasColon = /[：:]$/.test(raw);
    const targetTrailingColon = targetRaw.match(/[：:]+$/)?.[0]?.slice(0, 1) || '';
    const rawTrailingColon = raw.match(/[：:]+$/)?.[0]?.slice(0, 1) || '';
    const colonToUse = (rawHasColon || targetTrailingColon)
      ? (kvColon || targetTrailingColon || rawTrailingColon)
      : '';
    const formattedStem = `${targetStem}${colonToUse}`;
    let outLabel = formattedStem;
    if (seqPrefix && !targetHasSeq) {
      const sep = /\t/.test(rawSeqSep) ? '\t' : (rawSeqSep || !/[.、]$/.test(seqPrefix) ? ' ' : '');
      outLabel = `${seqPrefix}${sep}${formattedStem}`;
    }
    return { matched: true, label: outLabel, targetStem, mapping: hit };
  };

  return { skipped, kvColon, kvValueSeparator, activeMappings, lookup, match, resolve };
}

/**
 * 依据 L1 user_label_mappings 执行非标标签归一化与缺失父级分组补全
 * (L2 零硬编码：完全消费外部数据库映射规则，不内置任何业务词或语种默认表)
 */
export function applyLabelMappingsAndParentRestore(lines = [], labelMappings = [], sectionHint = '', options = {}) {
  const list = Array.isArray(lines) ? lines : [];
  if (!list.length) return list;
  const resolver = createLabelMappingResolver(labelMappings, sectionHint, options);
  if (resolver.skipped || resolver.activeMappings.length === 0) return list;

  const maxLabelLen = Number(options?.maxLabelLength ?? 45);
  const normBase = (s) => normalizeLabelMappingKey(s);
  const conditionalParentPatterns = Array.isArray(options?.conditionalParentPatterns) ? options.conditionalParentPatterns : [];
  const isConditionalParentGroup = (pg) => {
    if (!pg || conditionalParentPatterns.length === 0) return false;
    const rawPg = String(pg).trim();
    const stemPg = normalizeHeadingStem(rawPg);
    return conditionalParentPatterns.some((re) => re instanceof RegExp && (re.test(rawPg) || re.test(stemPg)));
  };

  const out = [];
  let activeParentGroup = '';
  for (const raw of list) {
    const line = String(raw || '').trim();
    if (!line) continue;
    const sepMatch = line.match(new RegExp(`^([^：:；;]{1,${maxLabelLen}}?)([：:；;])(\\s*)(.*)$`));
    const headPart = sepMatch ? sepMatch[1] : line;
    const matched = resolver.match(headPart);
    if (matched) {
      const hasVal = Boolean(sepMatch && (sepMatch[4] || '').trim());
      if (!hasVal && matched.parentGroup && normBase(line) === normBase(matched.parentGroup)) {
        if (normBase(activeParentGroup) !== normBase(matched.parentGroup)) {
          out.push(matched.parentGroup);
          activeParentGroup = matched.parentGroup;
        }
        continue;
      }
      if (matched.parentGroup && normBase(activeParentGroup) !== normBase(matched.parentGroup)) {
        const lastOut = out.length > 0 ? out[out.length - 1] : '';
        if (!isConditionalParentGroup(matched.parentGroup) && normBase(lastOut) !== normBase(matched.parentGroup)) {
          out.push(matched.parentGroup);
        }
        activeParentGroup = matched.parentGroup;
      }
      const val = sepMatch ? (sepMatch[4] || '').trim() : '';
      const resolvedLbl = resolver.resolve(val ? `${headPart}${sepMatch[2]}` : line).label;
      const sepColon = (sepMatch?.[2] && /[：:]/.test(sepMatch[2])) ? sepMatch[2] : '';
      const targetColon = resolver.kvColon || (String(matched.targetLabel || '').match(/[：:]$/)?.[0] || sepColon || ':');
      const finalLbl = /[：:]$/.test(resolvedLbl) ? resolvedLbl : `${resolvedLbl}${val ? targetColon : ''}`;
      const valSep = val
        ? (resolver.kvValueSeparator !== null ? resolver.kvValueSeparator : (sepMatch?.[3] ?? ''))
        : '';
      out.push(val ? `${finalLbl}${valSep}${val}` : resolvedLbl);
      if (!val && !matched.parentGroup) activeParentGroup = resolvedLbl;
    } else {
      if (sepMatch && !(sepMatch[4] || '').trim()) activeParentGroup = line;
      else if (/^\d+\.\d+/.test(line) && !sepMatch) activeParentGroup = line;
      out.push(line);
    }
  }
  return out;
}

/**
 * 表驱动行级标签归一查表原语（委托 SSOT `createLabelMappingResolver`）：
 * 仅依据注入的 labelMappings 标准化单行标签文本，严格保留原有前导分级序号与冒号形态。
 */
export function resolveRowLabelMapping(rawLabel = '', labelMappings = [], sectionHint = '', options = {}) {
  return createLabelMappingResolver(labelMappings, sectionHint, options).resolve(rawLabel);
}
