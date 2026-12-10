import { normalizeRoleKey } from '../topology-classification-schema.js';
import { resolveChannelMapEntry, canonicalizeLocaleCode } from '../channel-symbol-primitives.js';
import {
  applyGovernancePolicyToText,
  normalizeHeadingStem,
  consolidateOutlineNoteBlocks,
  buildOutlineGroupHierarchyHints,
  applyContentReclassificationStrategy,
  normalizeOutlineLines,
  classifyOutlineHierarchy,
  detectUniversalSectionAnomalies,
  applyLabelMappingsAndParentRestore,
  createLabelMappingResolver,
  filterActiveLabelMappings,
  normalizeLabelMappingKey,
  resolveLabelMappingOptions,
  discoverMatchingPolicies,
  UNIVERSAL_OPERATORS
} from '../context-universal-governor.js';
import { isTranslatableProseForReverseZh } from '../source-language-primitives.js';
import { translateChemicalTerm } from './l1-acl-translators.js';

export function buildPreOutlineSectionItems(ctx) {
  const {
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
  } = ctx;
  const items = [];

      // 通栏大纲章节：通过 L1 自描述策略 + 通用算子完成清洗与父级归一化
      items.push({
        rowIndex: 0,
        role: 'SECTION_HEADER',
        bold: true,
        textCn: rawSec.title || `${s}.`,
        textEn: resolveEn(rawSec.title, STANDARD_SECTION_TITLE_EN[s] || translateLineEn(rawSec.title), `S${s}:R0`),
        placement: { gridType: '1_COL_MERGED', colSpan: 2, targetCol: '0..1 (通栏合并)' }
      });

      const polymerPat = activePackRoot.sourceExtractionRules?.polymerNotePattern;
      const polymerRe = polymerPat ? new RegExp(polymerPat, 'i') : null;
      const polymerNote = polymerRe ? (context1.componentsNotes || []).find(n => polymerRe.test(n)) : null;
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
      const s2Mappings = filterActiveLabelMappings(userGov?.labelMappings || [], String(s));
      const parentTitlesEnMap = s2Policy?.parentTitlesEn || {};
      const parentTitleEnToCn = {};
      for (const [cnTitle, enTitle] of Object.entries(parentTitlesEnMap)) {
        const nkEn = normalizeLabelMappingKey(enTitle);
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
      const s2LabelMapOpts = resolveLabelMappingOptions({ l1Policy, userGov, activePackRoot, sourceLanguage });
      const isCanonicalEnSource = canonicalizeLocaleCode(sourceLanguage, s2LabelMapOpts.languageChannelAliases) === 'en';
      const hasExplicitColonPolicy = Boolean(
        l1Policy?.punctuationPolicy?.normalizeColon
        || userGov?.policy?.punctuationPolicy?.normalizeColon
        || l1Policy?.punctuationPolicy?.kvColonByLang
        || userGov?.policy?.punctuationPolicy?.kvColonByLang
        || l1Policy?.outlinePolicyDefaults?.kvColonByLang
        || userGov?.policy?.outlinePolicyDefaults?.kvColonByLang
      );
      const s2ChannelColon = hasExplicitColonPolicy && sourceLanguage
        ? resolveChannelMapEntry(s2LabelMapOpts.kvColonByLang, sourceLanguage, s2LabelMapOpts.languageChannelAliases, null)
        : null;
      const s2ChannelValueSep = hasExplicitColonPolicy && sourceLanguage && s2LabelMapOpts.kvValueSeparatorByLang
        ? resolveChannelMapEntry(s2LabelMapOpts.kvValueSeparatorByLang, sourceLanguage, s2LabelMapOpts.languageChannelAliases, null)
        : null;
      const s2ColonTextOpts = {
        sourceLanguage,
        kvColonByLang: hasExplicitColonPolicy ? s2LabelMapOpts.kvColonByLang : null,
        kvValueSeparatorByLang: hasExplicitColonPolicy ? s2LabelMapOpts.kvValueSeparatorByLang : null,
        languageChannelAliases: s2LabelMapOpts.languageChannelAliases,
        ...(s2ChannelColon ? { kvColon: String(s2ChannelColon) } : {}),
        ...(s2ChannelValueSep !== null && s2ChannelValueSep !== undefined ? { kvValueSeparator: String(s2ChannelValueSep) } : {})
      };
      if (agentClassification && agentClassification.length > 0) {
        const expandedCls = agentClassification.flatMap((c) =>
          Array.isArray(c?.lines) && c.lines.length > 0 ? c.lines : [c]
        );
        effectiveS2Lines = expandedCls.map(c => applyGovernancePolicyToText(String(c.textCn || c.text || '').trim(), userGov?.policy, s2ColonTextOpts)).filter(Boolean);
        if (allRawLinesForSection.length > 0 && effectiveS2Lines.length === 0) {
          throw new Error(`[CONTEXT2_S2_EMPTY_BLOCKED] Section ${s} 源文含 ${allRawLinesForSection.length} 行，但 classification 过滤后为空，严禁静默清空！`);
        }
        outlineClassified = expandedCls.map((c, idx) => {
          const txt = applyGovernancePolicyToText(String(c.textCn || c.text || '').trim(), userGov?.policy, s2ColonTextOpts);
          const normRole = normalizeRoleKey(c.roleParamsKey || (Number(c.hierarchyLevel) === 0 ? 'SEQUENCED_LABEL' : (c.boldLabel ? 'SUB_LABEL' : 'VALUE_LINE')));
          const codedPatSrc = normRules?.codedStatementPattern;
          const codedStmtRe = codedPatSrc ? new RegExp(codedPatSrc, 'i') : /^[A-Z]{1,4}\d{3}(?:\s*\+\s*[A-Z]{1,4}\d{3})*(?=\s|\p{L})/iu;
          const isCodedStatement = codedStmtRe.test(txt);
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
        const labelMappedS2 = applyLabelMappingsAndParentRestore(consolidatedReclassS2, userGov?.labelMappings || [], String(s), {
          ...s2LabelMapOpts,
          ...(s2ChannelValueSep !== null && s2ChannelValueSep !== undefined ? { kvValueSeparator: String(s2ChannelValueSep) } : {}),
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
          ...(s2ChannelColon ? { kvColon: String(s2ChannelColon) } : {}),
          ...(s2ChannelValueSep !== null && s2ChannelValueSep !== undefined ? { kvValueSeparator: String(s2ChannelValueSep) } : {}),
          emptyValueMarkers: Array.isArray(l1Policy?.emptyValueMarkers) && l1Policy.emptyValueMarkers.length > 0
            ? l1Policy.emptyValueMarkers
            : (activePackRoot.emptyValueMarkers || [])
        };
        effectiveS2Lines = normalizeOutlineLines(labelMappedS2, outlinePolicy)
          .map((l) => applyGovernancePolicyToText(l, userGov?.policy, s2ColonTextOpts));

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
          .map((l) => applyGovernancePolicyToText(l, userGov?.policy, s2ColonTextOpts));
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
          const normKey = normalizeLabelMappingKey;
          const hasExplicitEnParentTitles = Boolean(
            s2Policy?.parentTitlesByLang
            && typeof s2Policy.parentTitlesByLang === 'object'
            && Object.keys(s2Policy.parentTitlesByLang).some((k) => k.trim().toLowerCase() === 'en')
          );
          const parentTitlesChannelMap = {
            ...(s2Policy?.parentTitlesByLang && typeof s2Policy.parentTitlesByLang === 'object' ? s2Policy.parentTitlesByLang : {}),
            ...(Object.keys(parentTitlesEnMap).length > 0 && !hasExplicitEnParentTitles ? { en: parentTitlesEnMap } : {})
          };
          const cleanParentTitlesMap = Object.fromEntries(
            Object.entries(parentTitlesChannelMap).filter(([k]) => k !== '*' && k.toLowerCase() !== 'default')
          );
          const resolvedParentTable = (sourceLanguage && Object.keys(cleanParentTitlesMap).length > 0)
            ? resolveChannelMapEntry(cleanParentTitlesMap, sourceLanguage, s2LabelMapOpts.languageChannelAliases, null)
            : null;
          const localizedParentTitlesForChannel = (resolvedParentTable && typeof resolvedParentTable === 'object' && Object.keys(resolvedParentTable).length > 0)
            ? resolvedParentTable
            : null;
          const hasLocalizedParentTable = Boolean(localizedParentTitlesForChannel);
          const parentMatchesText = (pt, candidate) => {
            const nk = normKey(candidate);
            if (!nk) return false;
            if (nk === normKey(pt)) return true;
            const localTitle = localizedParentTitlesForChannel?.[pt] || parentTitlesEnMap[pt];
            return Boolean(localTitle && nk === normKey(localTitle));
          };
          const s2GroupingMapOpts = hasLocalizedParentTable
            ? { ...s2LabelMapOpts, allowedSourceLanguages: null }
            : s2LabelMapOpts;
          const s2MapResolver = createLabelMappingResolver(s2Mappings, String(s), s2GroupingMapOpts);
          const matchMapping = (lineText) => {
            const headPart = String(lineText || '').split(/[：:]/)[0];
            return s2MapResolver.match(headPart);
          };
          const transformed = [];
          for (const lineRaw of effectiveS2Lines) {
            let lineStr = String(lineRaw || '').trim();
            if (!lineStr) continue;
            const hit = matchMapping(lineStr);
            if (hit) {
              if (/^\d+\.\d+/.test(lineStr) && hit.parentGroup && parentMatchesText(hit.parentGroup, lineStr)) {
                const emitParent = localizedParentTitlesForChannel ? (localizedParentTitlesForChannel[hit.parentGroup] || lineStr) : hit.parentGroup;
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
                const srcKvMatch = lineStr.match(/^([^：:]+)([：:])(\s*)(.*)$/);
                const kvBody = srcKvMatch ? srcKvMatch[4].trim() : '';
                const srcHead = srcKvMatch ? srcKvMatch[1].trim() : lineStr;
                const mappedParent = localizedParentTitlesForChannel
                  ? localizedParentTitlesForChannel[hit.targetLabel]
                  : null;
                let localizedTarget;
                if (mappedParent) {
                  localizedTarget = mappedParent;
                } else if (localizedParentTitlesForChannel) {
                  if (isCanonicalEnSource) {
                    const enResolved = resolveEn(hit.targetLabel, '');
                    localizedTarget = (enResolved && enResolved !== hit.targetLabel && !/[\u4e00-\u9fff]/.test(enResolved))
                      ? enResolved
                      : srcHead;
                  } else {
                    localizedTarget = srcHead;
                  }
                } else {
                  localizedTarget = hit.targetLabel;
                }
                const targetTrailingColon = localizedTarget.match(/[：:]$/)?.[0] || null;
                const cleanTarget = localizedTarget.replace(/[：:]$/, '').trimEnd();
                const effectiveColon = s2ChannelColon || targetTrailingColon || srcKvMatch?.[2] || '';
                const valJoinSep = s2ChannelValueSep !== null && s2ChannelValueSep !== undefined
                  ? String(s2ChannelValueSep)
                  : (srcKvMatch ? srcKvMatch[3] : '');
                let joinedLine;
                if (kvBody) {
                  joinedLine = effectiveColon
                    ? `${cleanTarget}${effectiveColon}${valJoinSep}${kvBody}`
                    : `${cleanTarget}${valJoinSep || ' '}${kvBody}`;
                } else if (mappedParent || !srcKvMatch) {
                  joinedLine = localizedTarget;
                } else {
                  joinedLine = `${cleanTarget}${effectiveColon}`;
                }
                transformed.push({ text: joinedLine.trim(), group: hit.targetLabel, isParent: true });
                continue;
              }
            }
            if (s2Policy?.breakBeforeCodedStatements && !/^\d+\.\d+/.test(lineStr)) {
              const codedPrefixSrc = s2Policy?.codedKvValuePattern || '[A-Z]{1,4}\\d{3}';
              const codedKvRe = new RegExp(`^([^：:\\n]{1,30}?)([：:])\\s*((?:${codedPrefixSrc})[^\\n]*)$`, 'i');
              const codedKv = lineStr.match(codedKvRe);
              if (codedKv) {
                transformed.push({ text: `${codedKv[1].trim()}${codedKv[2]}`, group: null, isParent: false });
                transformed.push({ text: codedKv[3].trim(), group: null, isParent: false });
                continue;
              }
            }
            transformed.push({ text: lineStr, group: null, isParent: /^\d+\.\d+/.test(lineStr) });
          }

          if (!s2MapResolver.skipped && s2Policy?.useLabelMappingsGrouping && Array.isArray(s2Policy.parentOrder) && s2Policy.parentOrder.length > 0) {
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
              const matchesTopBucketParent = (e) => !e.subGroup && (
                headingStemMatchesBucket(bKey, e.text)
                || (e.isParent && normKey(e.group) === normKey(bKey))
              );
              const standaloneTopParents = itemsInGroup.filter(
                (e) => matchesTopBucketParent(e) && !hasInlineValueOnHeading(e.text)
              );
              const hasInlineValuedTopParent = itemsInGroup.some(
                (e) => e.isParent && matchesTopBucketParent(e) && hasInlineValueOnHeading(e.text)
              );
              if (!hasInlineValuedTopParent) {
                const topHeadingText = standaloneTopParents[0]?.text
                  || (localizedParentTitlesForChannel ? (localizedParentTitlesForChannel[bKey] || (isCanonicalEnSource ? resolveEn(bKey, bKey) : bKey)) : bKey);
                groupedLines.push(topHeadingText);
              }
              const emittedSubGroups = new Set();
              let emittedInlineValuedParent = false;
              for (const e of itemsInGroup) {
                if (matchesTopBucketParent(e)) {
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
                      groupedLines.push(localizedParentTitlesForChannel ? (localizedParentTitlesForChannel[e.subGroup] || (isCanonicalEnSource ? resolveEn(e.subGroup, e.subGroup) : e.subGroup)) : e.subGroup);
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
              const chTitle = localizedParentTitlesForChannel?.[bk] ? stripInlineHeadingValue(localizedParentTitlesForChannel[bk]) : '';
              for (const cand of [cnBare, enTitle, chTitle]) {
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
            effectiveS2Lines = normalizeOutlineLines(groupedLines, groupNormPolicy)
              .map((l) => applyGovernancePolicyToText(l, userGov?.policy, s2ColonTextOpts));
          } else {
            effectiveS2Lines = normalizeOutlineLines(transformed.map((e) => e.text), outlinePolicy)
              .map((l) => applyGovernancePolicyToText(l, userGov?.policy, s2ColonTextOpts));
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
        const nk = normalizeLabelMappingKey(text);
        return parentTitleEnToCn[String(text || '').trim()] || parentTitleEnToCn[nk] || null;
      };
      const cnAnnotated = effectiveS2Lines.map((l, idx) => {
        const meta = outlineClassified[idx] || { hierarchyLevel: 1, outlineRole: 'VALUE_LINE', roleParamsKey: 'VALUE_LINE', boldLabel: false, boldValue: false };
        const legacyRole = meta.outlineRole === 'PARENT_HEADER'
          ? 'PARENT_HEADER'
          : (meta.boldLabel ? 'SUB_LABEL_KV' : 'VALUE_LINE');
        const lineTextEn = (isCanonicalEnSource && !/[\u4e00-\u9fff]/.test(l))
          ? applyEnCleanupRules(l)
          : resolveEn(l, parentTitlesEnMap[l] || translateChemicalTerm(l), `S2:L${idx + 1}`);
        let lineTextCn = l;
        if (isCanonicalEnSource) {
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

  return items;
}
