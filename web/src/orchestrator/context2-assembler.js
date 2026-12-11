import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { recognizeSourceDocx } from '../msds-source-semantic-adapter.js';
import { recognizeDocumentUniversal, serializeUniversalToMarkdown, verifyContext1Markdown } from '../recognition-engine.js';
import { governContext, buildStructuredContext2, loadDomainPack } from '../context-governor.js';
import {
  verifyAgentContext2Submission,
  resolveTranslationWithPriority,
  discoverMatchingPolicies,
  UNIVERSAL_OPERATORS
} from '../context-universal-governor.js';
import { normalizeRoleKey } from '../topology-classification-schema.js';
import {
  shouldAllowRowRestructureOverride,
  materializeRestructuredRowItems,
  refreshValidationAfterRestructure
} from '../context2-row-restructure.js';
import { resolveReverseChineseTranslation, buildReverseTranslationMap } from '../source-language-primitives.js';
import { normalizeWordBufferToDocx } from '../source-doc-normalizer.js';
import { getOrchestratorL1Provider, resolveUserGovernanceContext } from './stage-gates.js';
import { canonicalizeLocaleCode, resolveDisallowedScriptRegex } from '../channel-symbol-primitives.js';

export async function runStage2AndStage3Assembly({
  resolvedSourcePath,
  effectiveModel,
  effectiveTargetDir,
  prepareOnly,
  approveContext2,
  context1MdPath,
  requireContext1Verification,
  context2MdPath,
  classificationSubmission,
  requireContext2AgentSubmission,
  facts,
  cleanTranslations,
  confirmedReq,
  availablePresets,
  templatePath,
  stages
}) {
  const s2Start = Date.now();
  const rawSrcBuffer = fs.readFileSync(resolvedSourcePath);
  const rawSrcBaseName = path.basename(resolvedSourcePath);
  const domainPack = loadDomainPack();
  const { buffer: srcBuffer, fileName: srcBaseName, convertedFrom: srcConvertedFrom } = await normalizeWordBufferToDocx(rawSrcBuffer, rawSrcBaseName, {
    sourcePdfNormalizationRules: domainPack?.sourcePdfNormalizationRules || null
  });
  let normalizedSourceTempPath = null;
  if (srcConvertedFrom) {
    normalizedSourceTempPath = path.join(os.tmpdir(), `msds-norm-src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.docx`);
    fs.writeFileSync(normalizedSourceTempPath, srcBuffer);
  }
  const effectiveSourceDocxPath = normalizedSourceTempPath || resolvedSourcePath;
  const universalContext1 = await recognizeDocumentUniversal(srcBuffer, { sourceName: srcBaseName });
  const context1JsonPath = path.join(effectiveTargetDir, `${effectiveModel}_context1_universal.json`);
  const context1DraftMdPath = path.join(effectiveTargetDir, `${effectiveModel}_context1_recognition.md`);
  const agentContext1MdPath = context1MdPath ? path.resolve(context1MdPath) : path.join(effectiveTargetDir, `${effectiveModel}_context1.md`);
  const context1VerificationPath = path.join(effectiveTargetDir, `${effectiveModel}_context1_verification.json`);
  fs.writeFileSync(context1JsonPath, JSON.stringify(universalContext1, null, 2), 'utf8');
  fs.writeFileSync(context1DraftMdPath, serializeUniversalToMarkdown(universalContext1), 'utf8');

  let context1Verification = null;
  if (fs.existsSync(agentContext1MdPath)) {
    const agentMdText = fs.readFileSync(agentContext1MdPath, 'utf8');
    context1Verification = verifyContext1Markdown(universalContext1, agentMdText);
    fs.writeFileSync(context1VerificationPath, JSON.stringify({
      modelCode: effectiveModel,
      context1JsonPath,
      agentContext1MdPath,
      ...context1Verification
    }, null, 2), 'utf8');
  }

  if (!prepareOnly && approveContext2) {
    if (requireContext1Verification && !fs.existsSync(agentContext1MdPath)) {
      throw new Error(
        `[CONTEXT1_AGENT_MD_REQUIRED] 未找到 Agent 产出的 Context1.md (${agentContext1MdPath})！请先由 Agent 根据 ${context1JsonPath} 生成高保真 Context1.md 并通过机械确认门禁。`
      );
    }
    if (context1Verification && !context1Verification.passed) {
      throw new Error(
        `[CONTEXT1_MD_VERIFICATION_FAILED] Agent 产出的 Context1.md 未通过机械确认门禁 (覆盖率=${context1Verification.coverageRate}, 漏项=${context1Verification.missingItems.length}, 加粗失真=${context1Verification.boldMismatches.length}, 序号失真=${context1Verification.numberingMismatches.length}, 排版失真=${context1Verification.layoutMismatches.length})！`
      );
    }
  }

  const context1 = await recognizeSourceDocx(srcBuffer, srcBaseName);
  context1.modelCode = effectiveModel;
  context1.context1JsonPath = context1JsonPath;
  context1.context1MdPath = fs.existsSync(agentContext1MdPath) ? agentContext1MdPath : context1DraftMdPath;

  stages.stage2 = {
    name: 'Recognition Engine to Context1 (JSON + Agent MD Gate)',
    status: 'COMPLETED',
    modelCode: effectiveModel,
    context1JsonPath,
    context1MdPath: context1.context1MdPath,
    context1DraftMdPath,
    context1VerificationPath: context1Verification ? context1VerificationPath : null,
    context1Verified: Boolean(context1Verification?.passed),
    recognizedTablesCount: universalContext1.tables.length,
    recognizedSectionsCount: Object.keys(context1.sections || {}).length,
    componentsCount: Array.isArray(context1.components) ? context1.components.length : 0,
    isHazardous: Boolean(context1.ghs?.isHazardous),
    durationMs: Date.now() - s2Start
  };

  // =========================================================================
  // 阶段 3: 事实标准化治理与 Context2 资产化 (Content Governance to Context2)
  // =========================================================================
  const s3Start = Date.now();
  const effectiveFacts = { ...(facts || {}) };
  let context2Verification = null;
  if (!prepareOnly && approveContext2) {
    const resolvedCtx2MdPath = context2MdPath
      ? path.resolve(context2MdPath)
      : path.join(effectiveTargetDir, `${effectiveModel}_context2.md`);
    const resolvedClsJsonPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_classification.json`);
    const hasCtx2Md = fs.existsSync(resolvedCtx2MdPath);
    const hasClsFile = fs.existsSync(resolvedClsJsonPath);
    const rawSub = classificationSubmission
      || effectiveFacts.classificationSubmission
      || (hasClsFile ? JSON.parse(fs.readFileSync(resolvedClsJsonPath, 'utf8')) : null);

    if (requireContext2AgentSubmission || hasCtx2Md || rawSub) {
      const activePackForVerify = loadDomainPack();
      context2Verification = verifyAgentContext2Submission({
        classificationSubmission: rawSub,
        context2MdText: hasCtx2Md ? fs.readFileSync(resolvedCtx2MdPath, 'utf8') : null,
        governanceGuards: activePackForVerify?.governanceGuards || null,
        enforceUserRulingGuard: true
      });
      const ctx2VerifyPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_verification.json`);
      fs.writeFileSync(ctx2VerifyPath, JSON.stringify({
        modelCode: effectiveModel,
        ...context2Verification
      }, null, 2), 'utf8');
      if (!context2Verification.passed) {
        throw new Error(
          `[CONTEXT2_AGENT_CONFIRMATION_REQUIRED] 机械预处理结果禁止直接流入编辑器！(${context2Verification.errors.map((e) => e.code).join(', ')}) 未确认项=${context2Verification.unconfirmedItems.length}，请由 Agent 逐项确认并回传 Context2.md + 确认参数或正式 Context2 结果。`
        );
      }
      if (context2Verification.resolvedClassification) {
        effectiveFacts.classification = context2Verification.resolvedClassification;
      }
      if (rawSub && !effectiveFacts.classificationSubmission) {
        effectiveFacts.classificationSubmission = rawSub;
      }
    }
  }
  const activePresetId = confirmedReq.presets[0] && confirmedReq.presets[0] !== 'none'
    ? confirmedReq.presets[0]
    : null;
  const activePresetObj = activePresetId
    ? availablePresets.find((p) => p.id === activePresetId)
    : null;
  const activeTemplateId = templatePath
    || activePresetObj?.targetTemplateId
    || activePresetObj?.targetTemplate
    || null;
  const packLangAliases = domainPack?.ooxmlDomainRules?.languageChannelAliases || null;
  const canonReqLangs = (confirmedReq.languages || []).map((l) => canonicalizeLocaleCode(l, packLangAliases));
  const activeTargetLang = canonReqLangs.find((l) => l && l !== 'zh') || canonReqLangs[0] || 'zh';
  const userGovernance = resolveUserGovernanceContext({
    presetId: activePresetId,
    templateId: activeTemplateId,
    targetLang: activeTargetLang
  });
  const govOptions = {
    ...(facts || {}),
    translations: cleanTranslations || facts?.translations || null,
    presetId: activePresetId,
    templateId: activeTemplateId,
    targetLang: activeTargetLang,
    userGovernance,
    userPolicy: userGovernance?.policy || {}
  };
  const governed = governContext(context1, govOptions);
  const ctx2Structured = buildStructuredContext2(context1, {
    translations: cleanTranslations,
    classification: effectiveFacts?.classification || null,
    reclassificationStrategy: effectiveFacts?.reclassificationStrategy || null,
    outlineRoleOverrides: effectiveFacts?.outlineRoleOverrides || null,
    presetId: activePresetId,
    templateId: activeTemplateId,
    targetLang: activeTargetLang,
    targetLanguages: confirmedReq.languages,
    userGovernance,
    userPolicy: userGovernance?.policy || {}
  });
  if (ctx2Structured && typeof ctx2Structured === 'object') {
    ctx2Structured.languageChannelAliases = userGovernance?.policy?.languageChannelAliases
      || domainPack?.ooxmlDomainRules?.languageChannelAliases
      || ctx2Structured.languageChannelAliases
      || null;
    ctx2Structured.scriptConstraints = userGovernance?.policy?.scriptConstraints
      || domainPack?.ooxmlDomainRules?.scriptConstraints
      || ctx2Structured.scriptConstraints
      || null;
  }
  const rawClassificationFallback = effectiveFacts?.classification && typeof effectiveFacts.classification === 'object'
    ? (effectiveFacts.classification.sections ? effectiveFacts.classification : { sections: effectiveFacts.classification })
    : null;
  const activeSubmission = classificationSubmission || effectiveFacts?.classificationSubmission || rawClassificationFallback;
  const submissionSecKeys = new Set([
    ...Object.keys(activeSubmission?.sections || {}),
    ...Object.keys(activeSubmission?.unifiedNodes || {})
  ]);
  const restructuredSectionKeys = [];
  if (submissionSecKeys.size > 0 && ctx2Structured.sections) {
    const orchestratorPack = loadDomainPack(effectiveFacts?.domainPack || effectiveFacts?.customPack || null);
    const orchestratorReverseZhMap = buildReverseTranslationMap({
      userTmMap: userGovernance?.tmMap,
      chemicalDict: orchestratorPack?.chemicalDict,
      standardLabelsEn: orchestratorPack?.standardLabelsEn,
      standardSectionTitlesEn: orchestratorPack?.standardSectionTitlesEn,
      labelMappings: userGovernance?.labelMappings || []
    });
    const orchestratorUnitRules = orchestratorPack?.unitFormattingRules || null;
    const orchestratorUserUnitRules = userGovernance?.policy?.unitFormattingRules || null;
    const orchestratorCnChannel = (ctx2Structured.sourceLanguage && ctx2Structured.sourceLanguage !== 'en')
      ? ctx2Structured.sourceLanguage
      : 'zh';
    for (const s of submissionSecKeys) {
      const subNodes = Array.isArray(activeSubmission?.sections?.[s]) ? activeSubmission.sections[s] : [];
      const unifiedSecNodes = Array.isArray(activeSubmission?.unifiedNodes?.[s]) ? activeSubmission.unifiedNodes[s] : [];
      if (subNodes.length === 0 && unifiedSecNodes.length === 0) continue;
      const items = ctx2Structured.sections?.[s]?.items;
      if (!Array.isArray(items)) continue;
      const fw = items.find(i => i.role === 'FULL_WIDTH_STRUCTURED');
      const fwUnifiedNodes = unifiedSecNodes.filter(n => n && (n.lineIndex != null || n.gridType === 'full_width'));
      const fwLegacySubNodes = subNodes.filter(n => n && (n.lineIndex != null || n.gridType === 'full_width'));
      const fwSubNodes = fw
        ? (fwUnifiedNodes.length > 0 ? fwUnifiedNodes : fwLegacySubNodes)
        : [];
      const isEnDocSource = (ctx2Structured.sourceLanguage || 'zh') === 'en';
      const fwDisallowedRe = resolveDisallowedScriptRegex(
        activeTargetLang,
        userGovernance?.policy?.scriptConstraints || orchestratorPack?.ooxmlDomainRules?.scriptConstraints || null
      );
      if (fw && fwSubNodes.length > 0 && fwSubNodes.every(n => n.textCn)) {
        const existingLines = Array.isArray(fw.lines) ? fw.lines : [];
        const normKey = (t) => String(t || '').replace(/[\s：:]+/g, '');
        const existingByCn = new Map();
        for (const el of existingLines) {
          const rawK = String(el?.textCn || '').trim();
          const normK = normKey(rawK);
          if (rawK && !existingByCn.has(rawK)) existingByCn.set(rawK, el);
          if (normK && !existingByCn.has(normK)) existingByCn.set(normK, el);
        }
        fw.lines = fwSubNodes.map((n, idx) => {
          const matched = existingByCn.get(String(n.textCn || '').trim())
            || existingByCn.get(normKey(n.textCn))
            || (existingLines.length === fwSubNodes.length ? existingLines[idx] : null);
          let resolvedCn = String(n.textCn || '').trim();
          if (isEnDocSource && resolvedCn && !/[\u4e00-\u9fff]/.test(resolvedCn)) {
            const revCn = resolveReverseChineseTranslation({
              sourceText: resolvedCn,
              runtimeTranslations: cleanTranslations,
              reverseMap: orchestratorReverseZhMap
            });
            if (revCn.text && /[\u4e00-\u9fff]/.test(revCn.text)) {
              resolvedCn = revCn.text;
            }
          }
          const trResolved = resolveTranslationWithPriority({
            sourceText: resolvedCn,
            targetLang: activeTargetLang,
            runtimeTranslations: cleanTranslations,
            userTmMap: userGovernance?.tmMap,
            unitFormattingRules: orchestratorUnitRules,
            userUnitFormattingRules: orchestratorUserUnitRules
          });
          const isAllowedTgt = (txt) => Boolean(
            txt
            && String(txt).trim() !== resolvedCn
            && (!fwDisallowedRe || !fwDisallowedRe.test(String(txt)))
          );
          const resolvedEn = (isAllowedTgt(n.textEn) ? String(n.textEn).trim() : '')
            || (trResolved.status === 'RESOLVED' && isAllowedTgt(trResolved.text) ? trResolved.text : '')
            || (isAllowedTgt(matched?.textEn) ? String(matched.textEn).trim() : '')
            || '';
          return {
            lineIndex: n.lineIndex ?? (idx + 1),
            role: n.roleParamsKey || n.role,
            roleParamsKey: n.roleParamsKey || n.role,
            hierarchyLevel: n.hierarchyLevel ?? 0,
            boldLabel: Boolean(n.boldLabel),
            boldValue: Boolean(n.boldValue),
            textCn: resolvedCn,
            ...(resolvedEn ? { textEn: resolvedEn } : {})
          };
        });
        fw.textCn = fw.lines.map(l => l.textCn).join('\n');
        restructuredSectionKeys.push(s);
      }

      // 通用行表格/混排章节 Agent 结构重组回写通道（支持合并/拆分/双列统一标签重构与显式覆写误归类通栏）
      const allowRowOverride = shouldAllowRowRestructureOverride({
        hasFullWidthItem: Boolean(fw),
        fwSubNodes,
        sectionKey: s,
        existingItems: items,
        unifiedNodes: unifiedSecNodes,
        activeSubmission,
        sourceLanguage: ctx2Structured.sourceLanguage || 'zh',
        targetLang: activeTargetLang,
        cnChannel: orchestratorCnChannel,
        userPolicy: userGovernance?.policy || ctx2Structured?.userGovernance?.policy || null
      });
      const nonFwCandidates = fw
        ? []
        : [
            ...unifiedSecNodes.filter(n => n && n.lineIndex == null),
            ...subNodes.filter(n => n && n.lineIndex == null)
          ];
      if (allowRowOverride) {
        const rebuiltItems = materializeRestructuredRowItems({
          existingItems: items,
          submittedNodes: unifiedSecNodes.filter((n) => n && n.lineIndex == null),
          runtimeTranslations: cleanTranslations,
          userTmMap: userGovernance?.tmMap,
          targetLang: activeTargetLang,
          sourceLanguage: ctx2Structured.sourceLanguage || 'zh',
          reverseZhMap: orchestratorReverseZhMap,
          unitFormattingRules: orchestratorUnitRules,
          userUnitFormattingRules: orchestratorUserUnitRules,
          cnChannel: orchestratorCnChannel,
          userPolicy: userGovernance?.policy || ctx2Structured?.userGovernance?.policy || null
        });
        if (rebuiltItems.length > 0) {
          const activeL1Policies = [
            ...(orchestratorPack?.l1Policies || []),
            ...(userGovernance?.policy?.l1Policies || [])
          ];
          const postPolicies = discoverMatchingPolicies('post_section_items', { items: rebuiltItems, sectionNumber: Number(s) }, activeL1Policies);
          let hasPostSectionUpdate = false;
          for (const pol of postPolicies) {
            const res = UNIVERSAL_OPERATORS[pol.op]?.(
              { items: rebuiltItems, sectionNumber: Number(s) },
              pol.params,
              ctx2Structured.effectiveTopology || null,
              { sourceLanguage: ctx2Structured.sourceLanguage || 'zh', sectionNumber: Number(s) }
            );
            if (res?.action === 'UPDATED' && Array.isArray(res.items)) {
              rebuiltItems.length = 0;
              rebuiltItems.push(...res.items);
              hasPostSectionUpdate = true;
            }
          }
          ctx2Structured.sections[s].items = rebuiltItems;
          if (hasPostSectionUpdate && rebuiltItems.some((it) => it.role === 'SEQ_LABEL') && Array.isArray(ctx2Structured.editorOps)) {
            const hasLaserOp = ctx2Structured.editorOps.some((op) => op?.op === 'formatLaserTabs' && Number(op.sectionNumber) === Number(s));
            if (!hasLaserOp) {
              ctx2Structured.editorOps.push({
                op: 'formatLaserTabs',
                sectionNumber: Number(s),
                rulerDxa: ctx2Structured.effectiveTopology?.typographyProfile?.docMultiColTabDxa || null
              });
            }
          }
          restructuredSectionKeys.push(s);
        }
      } else if (nonFwCandidates.length > 0) {
        const normTxt = (v) => String(v || '').replace(/\s+/g, '');
        for (const item of items) {
          if (item.role === 'FULL_WIDTH_STRUCTURED') continue;
          const itemJoined = normTxt((item.cellsCn || []).join('|'));
          const itemCn = normTxt(item.textCn || item.labelCn || '');
          const matchedSub = nonFwCandidates.find(n =>
            n.rowIndex !== undefined && n.rowIndex !== null && item.rowIndex !== undefined && String(n.rowIndex) === String(item.rowIndex)
          ) || nonFwCandidates.find(n => {
            const nCn = normTxt(n.textCn || (n.cellsCn || []).join('|'));
            return nCn && (nCn === itemCn || nCn === itemJoined);
          });
          if (!matchedSub) continue;
          const subRole = matchedSub.roleParamsKey || matchedSub.role;
          if (!subRole) continue;
          const govGuards = orchestratorPack?.governanceGuards || userGovernance?.policy?.governanceGuards || {};
          const roleAliasMap = { ...(orchestratorPack?.roleAliases || {}), ...(govGuards?.roleAliases || {}), ...(userGovernance?.policy?.roleAliases || {}) };
          const excludedMigratedSet = new Set(['MIGRATED', 'EXCLUDED', ...(govGuards?.excludedRenderRoles || []), ...(userGovernance?.policy?.excludedRenderRoles || [])]);
          const isMigrated = (r) => excludedMigratedSet.has(r) || excludedMigratedSet.has(normalizeRoleKey(r, r, roleAliasMap));
          if (isMigrated(item.role) && (isMigrated(subRole) || (matchedSub.restructuredByAgent !== true && (subRole === 'VALUE_LINE' || subRole === 'PLAIN_TEXT')))) {
            continue;
          }
          if (!isMigrated(item.role) && isMigrated(subRole)) {
            item.role = subRole;
            item.roleParamsKey = subRole;
            continue;
          }
          const multiColRoleSet = new Set(govGuards?.multiColDataRoles || ['DATA_ROW', 'MULTI_COL_DATA']);
          if (multiColRoleSet.has(subRole) || normalizeRoleKey(subRole, subRole, roleAliasMap) === 'DATA_ROW') {
            const rowJoined = (item.cellsCn || []).join(' ');
            const hasMultiCols = (item.cellsCn || []).length >= 3;
            const classifier = effectiveFacts?.multiColRoleClassifier || userGovernance?.policy?.multiColRoleClassifier || orchestratorPack?.multiColRoleClassifier || null;
            const defaultDataRole = classifier?.defaultDataRole || orchestratorPack?.sourceExtractionRules?.defaultDataRole || 'MULTI_COL_DATA';
            if (hasMultiCols && classifier?.componentPattern) {
              item.role = new RegExp(String(classifier.componentPattern)).test(rowJoined)
                ? (classifier.componentRole || subRole)
                : defaultDataRole;
            } else if (hasMultiCols && Array.isArray(orchestratorPack?.identifierRoleRules) && orchestratorPack.identifierRoleRules.length > 0) {
              const matchedRule = orchestratorPack.identifierRoleRules.find((r) => r?.pattern && new RegExp(String(r.pattern), r.flags || '').test(rowJoined));
              item.role = matchedRule?.role || defaultDataRole;
            } else {
              item.role = hasMultiCols ? defaultDataRole : subRole;
            }
          } else {
            item.role = subRole;
          }
          item.roleParamsKey = subRole;
          if (matchedSub.seq === null) {
            delete item.seq;
          } else if (matchedSub.seq !== undefined && String(matchedSub.seq).trim() !== '') {
            item.seq = String(matchedSub.seq).trim();
          }
          if (matchedSub.hierarchyLevel !== undefined) item.hierarchyLevel = matchedSub.hierarchyLevel;
          if (matchedSub.boldLabel !== undefined) item.bold = Boolean(matchedSub.boldLabel);
        }
      }
    }
    if (restructuredSectionKeys.length > 0) {
      refreshValidationAfterRestructure(ctx2Structured, context1, restructuredSectionKeys, {
        sentenceTranslationRules: effectiveFacts?.domainPack?.sentenceTranslationRules || ctx2Structured?.sentenceTranslationRules || null,
        unitFormattingRules: orchestratorUserUnitRules || orchestratorUnitRules || ctx2Structured?.unitFormattingRules || null,
        userPolicy: userGovernance?.policy || ctx2Structured?.userGovernance?.policy || null,
        cnChannel: orchestratorCnChannel
      });
    }
    const submittedReviews = Array.isArray(activeSubmission?.contentPolicyReviews)
      ? activeSubmission.contentPolicyReviews
      : [];
    if (Array.isArray(ctx2Structured.contentPolicyReviews) && submittedReviews.length > 0) {
      const normReviewText = (t) => String(t || '').replace(/\s+/g, ' ').trim();
      ctx2Structured.contentPolicyReviews = ctx2Structured.contentPolicyReviews.map((review) => {
        if (!review || review.resolvedByAgent === true) return review;
        const revText = normReviewText(review.text);
        if (!revText) return review;
        const exactMatch = submittedReviews.find((sr) =>
          sr
          && sr.resolvedByAgent === true
          && String(sr.sectionNumber ?? '') === String(review.sectionNumber ?? '')
          && String(sr.issue || '') === String(review.issue || '')
          && (!review.slot || String(sr.slot ?? '') === String(review.slot ?? ''))
          && normReviewText(sr.text) === revText
        );
        if (!exactMatch) return review;
        return {
          ...review,
          resolvedByAgent: true,
          ...(exactMatch.appliedExampleId ? { appliedExampleId: exactMatch.appliedExampleId } : {}),
          ...(exactMatch.resolutionRationale ? { resolutionRationale: exactMatch.resolutionRationale } : {}),
          ...(exactMatch.structuralAuditResolution ? { structuralAuditResolution: exactMatch.structuralAuditResolution } : {})
        };
      });
    }
  }
  const hasActiveSubmission = Boolean(
    (activeSubmission?.sections && Object.keys(activeSubmission.sections).length > 0)
    || (activeSubmission?.unifiedNodes && Object.keys(activeSubmission.unifiedNodes).length > 0)
  );
  if ((!ctx2Structured.unifiedNodes || hasActiveSubmission) && ctx2Structured.sections) {
    ctx2Structured.unifiedNodes = Object.fromEntries(
      Object.entries(ctx2Structured.sections).map(([s, sec]) => [
        s,
        (sec?.items || []).flatMap((item) => {
          if (item.role === 'FULL_WIDTH_STRUCTURED' && Array.isArray(item.lines)) {
            const breakCoded = Boolean(ctx2Structured?.userGovernance?.policy?.section2OutlinePolicy?.breakBeforeCodedStatements);
            const codedPatterns = Array.isArray(domainPack?.sourceExtractionRules?.codedStatementPatterns)
              ? domainPack.sourceExtractionRules.codedStatementPatterns
              : (domainPack?.sourceExtractionRules?.codedStatementPattern ? [domainPack.sourceExtractionRules.codedStatementPattern] : []);
            const combinedCodedBody = codedPatterns
              .map((p) => String(p).replace(/^\^/, '').replace(/\$$/, ''))
              .filter(Boolean)
              .join('|');
            const codedRe = (breakCoded && combinedCodedBody)
              ? new RegExp(`^([^：:\\n]{1,30}?)([：:])\\s*(${combinedCodedBody})$`, 'i')
              : null;
            return item.lines.map((l) => {
              const cnCoded = (!l.hasSplitParts && codedRe) ? String(l.textCn || '').trim().match(codedRe) : null;
              const enCoded = (!l.hasSplitParts && codedRe) ? String(l.textEn || '').trim().match(codedRe) : null;
              const autoSplit = Boolean(cnCoded || enCoded);
              return {
                sectionNumber: Number(s),
                rowIndex: item.rowIndex,
                lineIndex: l.lineIndex,
                gridType: 'full_width',
                textCn: l.textCn,
                ...(l.textEn ? { textEn: l.textEn } : {}),
                ...((l.hasSplitParts || autoSplit) ? { hasSplitParts: true } : {}),
                ...((l.labelText || (cnCoded ? `${cnCoded[1].trim()}${cnCoded[2]}` : ''))
                  ? { labelText: l.labelText || `${cnCoded[1].trim()}${cnCoded[2]}` }
                  : {}),
                ...((l.valueText || (cnCoded ? cnCoded[3].trim() : ''))
                  ? { valueText: l.valueText || cnCoded[3].trim() }
                  : {}),
                ...((l.valueCn || (cnCoded ? cnCoded[3].trim() : ''))
                  ? { valueCn: l.valueCn || cnCoded[3].trim() }
                  : {}),
                ...((l.valueEn || (enCoded ? enCoded[3].trim() : ''))
                  ? { valueEn: l.valueEn || enCoded[3].trim() }
                  : {}),
                ...((l.valueRole || (autoSplit ? 'VALUE_LINE' : ''))
                  ? { valueRole: l.valueRole || 'VALUE_LINE' }
                  : {}),
                roleParamsKey: l.roleParamsKey || l.role,
                hierarchyLevel: l.hierarchyLevel ?? 0,
                boldLabel: Boolean(l.boldLabel),
                boldValue: Boolean(l.boldValue)
              };
            });
          }
          return [{
            sectionNumber: Number(s),
            rowIndex: item.rowIndex,
            ...(item.seq !== undefined && item.seq !== null && String(item.seq).trim() !== ''
              ? { seq: String(item.seq).trim() }
              : {}),
            textCn: item.textCn || `${item.labelCn || ''}${item.valueCn ? ` ${item.valueCn}` : ''}`.trim() || (item.cellsCn || []).join(' | '),
            ...(item.textEn ? { textEn: item.textEn } : {}),
            ...(item.labelEn ? { labelEn: item.labelEn } : {}),
            ...(item.hasSplitParts ? { hasSplitParts: true } : {}),
            ...(item.labelText ? { labelText: item.labelText } : {}),
            ...(item.valueText ? { valueText: item.valueText } : {}),
            ...(item.valueCn ? { valueCn: item.valueCn } : {}),
            ...(item.valueEn ? { valueEn: item.valueEn } : {}),
            ...(Array.isArray(item.cellsCn) ? { cellsCn: [...item.cellsCn] } : {}),
            ...(Array.isArray(item.cellsEn) ? { cellsEn: [...item.cellsEn] } : {}),
            ...(item.valueRole ? { valueRole: item.valueRole } : {}),
            roleParamsKey: item.roleParamsKey || item.role,
            hierarchyLevel: item.hierarchyLevel ?? 0,
            boldLabel: item.boldLabel,
            boldValue: item.boldValue
          }];
        })
      ])
    );
  }
  const context2 = {
    ...context1,
    ...governed.cn,
    enComponents: governed.componentsEn,
    componentsEn: governed.componentsEn,
    enTransport: governed.en.transport,
    enValues: governed.en.fieldOverrides || {},
    ghs: governed.cn.ghs,
    physicalProperties: governed.cn.physicalProperties,
    componentsNotes: governed.cn.componentsNotes || context1.componentsNotes || [],
    otherHazards: governed.cn.otherHazards || context1.ghs?.otherHazards || null,
    hazardousComponentsOnLabel: governed.cn.hazardousComponentsOnLabel || context1.ghs?.hazardousComponentsOnLabel || null
  };

  const translationsDigest = crypto
    .createHash('sha256')
    .update(JSON.stringify(facts?.translations || {}))
    .digest('hex');

  stages.stage3 = {
    name: 'Content Governance to Context2',
    status: 'COMPLETED',
    isHazardous: Boolean(context2.ghs?.isHazardous),
    isNonHazardousComposite: Boolean(!context2.ghs?.isHazardous),
    hasPictograms: Boolean(context2.ghs?.hasPictograms),
    componentsEnCount: Array.isArray(context2.enComponents) ? context2.enComponents.length : 0,
    physicalPropsCount: Array.isArray(context2.physicalProperties) ? context2.physicalProperties.length : 0,
    translationsDigest,
    approvedByAgent: Boolean(approveContext2),
    durationMs: Date.now() - s3Start
  };


  return {
    effectiveSourceDocxPath,
    normalizedSourceTempPath,
    universalContext1,
    context1JsonPath,
    context1DraftMdPath,
    agentContext1MdPath,
    context1VerificationPath,
    context1Verification,
    context1,
    effectiveFacts,
    userGovernance,
    govOptions,
    governed,
    ctx2Structured,
    rawClassificationFallback,
    context2,
    domainPack
  };
}
