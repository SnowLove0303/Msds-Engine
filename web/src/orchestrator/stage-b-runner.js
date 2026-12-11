import fs from 'node:fs';
import path from 'node:path';
import { buildEffectiveTopology } from '../topology-classification-schema.js';
import { resolveTranslationWithPriority } from '../context-universal-governor.js';
import { loadDomainPack } from '../context-governor.js';
import { inspectTemplateSchema, resolveDefaultTemplate, executeEditorOpsBatch } from '../template-editor.js';
import { compileTopologyOps } from '../topology-matcher.js';
import { convertBatchDocxToPdf } from '../pdf-converter.js';
import { collectContext2Diagnostics, normalizeErrorDiagnostics, formatDiagnosticsSummary, writeDiagnosticsLog } from '../error-diagnostics.js';
import {
  ORCH_SRC_DIR,
  getOrchestratorL1Provider,
  getDomainAuditors,
  listCfgNamingPatterns,
  getCfgNamingPatternById,
  getDefaultUserTemplate,
  syncDeliverablesToUserDir,
  generateVerificationLedger,
  fetchAvailableUserPresets,
  validateWorkflowRequirements,
  fetchAvailableNamingPatterns,
  formatDeliverableBaseName
} from './stage-gates.js';
import { runUniversalDeliverableAudit } from './stage-audit-runner.js';
import { persistPipelineErrorRecord } from './error-reporting.js';
import { runStage2AndStage3Assembly } from './context2-assembler.js';
import { canonicalizeLocaleCode } from '../channel-symbol-primitives.js';
import { executeStageAPrepareHandoff } from './stage-a-handoff.js';

export async function produceStandardDeliverables(params = {}) {
  try {
    return await _produceStandardDeliverablesCore(params);
  } catch (err) {
    await persistPipelineErrorRecord(err, params);
    throw err;
  }
}

async function _produceStandardDeliverablesCore({
  sourceFilePath,
  documentId = null,
  modelCode = null,
  outputNamePattern = null,
  namingPatternId = null,
  targetDir = null,
  wordDir = null,
  pdfDir = null,
  userSyncDir = null,
  facts = {},
  presets = [],
  formats = [],
  languages = [],
  confirmRequirements = false,
  apiBase = null,
  templatePath = null,
  topologyPath = null,
  legacy8FormatAudit = false,
  prepareOnly = false,
  approveContext2 = false,
  context1MdPath = null,
  requireContext1Verification = true,
  context2MdPath = null,
  classificationSubmission = null,
  requireContext2AgentSubmission = true,
  skipAudit = false,
  skipUserSync = false,
  domainAuditors = null
}) {
  // =========================================================================
  // 阶段 0: 机械层需求确认门禁 + API 预设拉取 (Stage 0 Gate)
  // =========================================================================
  const availablePresets = await fetchAvailableUserPresets({ apiBase });
  const confirmedReq = validateWorkflowRequirements({
    confirmRequirements,
    presets,
    formats,
    languages,
    availablePresets
  });

  if (!prepareOnly && !approveContext2) {
    throw new Error(
      '[CONTEXT2_AGENT_APPROVAL_REQUIRED] 禁止机械程序直接完成 Context1->Context2->产出！请先运行 --prepareOnly 生成 Context 1 (JSON+MD) 与 Context 2 校对包，由 Agent 结合映射库完成逐句校对翻译后，再传入 --approveContext2（及可选 --translations=<json>）放行编辑器写入与产出。'
    );
  }
  const explicitRawTranslations = facts?.translations && typeof facts.translations === 'object' ? facts.translations : null;
  const globalStartTime = Date.now();
  const stages = {
    stage0: {
      name: 'Requirements Confirmation & Preset Fetch',
      status: 'COMPLETED',
      presets: confirmedReq.presets,
      formats: confirmedReq.formats,
      languages: confirmedReq.languages,
      availablePresetsCount: availablePresets.length
    }
  };

  // =========================================================================
  // 阶段 1: 物理源文件定位与存在性校验 (Source Discovery)
  // =========================================================================
  const s1Start = Date.now();
  if (!sourceFilePath || typeof sourceFilePath !== 'string') {
    throw new Error('[STAGE-01 FATAL] 未提供有效的源文件路径 sourceFilePath！');
  }

  const resolvedSourcePath = path.resolve(sourceFilePath);
  if (!fs.existsSync(resolvedSourcePath)) {
    throw new Error(`[STAGE-01 FATAL] 源文件物理不存在: ${resolvedSourcePath}`);
  }

  const sourceStat = fs.statSync(resolvedSourcePath);
  if (sourceStat.size <= 0) {
    throw new Error(`[STAGE-01 FATAL] 源文件字节数为 0，为空文件: ${resolvedSourcePath}`);
  }

  const sourceStem = path.basename(resolvedSourcePath, path.extname(resolvedSourcePath));
  const effectiveModel = String(documentId || modelCode || sourceStem).trim();
  const effectiveTargetDir = targetDir
    ? path.resolve(targetDir)
    : path.resolve(ORCH_SRC_DIR, '../../output', effectiveModel);
  const effectiveUserSyncDir = userSyncDir ? path.resolve(userSyncDir) : null;

  if (!fs.existsSync(effectiveTargetDir)) {
    fs.mkdirSync(effectiveTargetDir, { recursive: true });
  }

  let rawTranslations = explicitRawTranslations;
  if (!prepareOnly && approveContext2) {
    const siblingTrPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_translations.json`);
    if (fs.existsSync(siblingTrPath)) {
      const siblingTr = JSON.parse(fs.readFileSync(siblingTrPath, 'utf8'));
      if (siblingTr && typeof siblingTr === 'object') {
        rawTranslations = explicitRawTranslations
          ? { ...siblingTr, ...explicitRawTranslations }
          : siblingTr;
      }
    }
  }
  if (!prepareOnly && approveContext2 && skipAudit) {
    throw new Error(
      '[AUDIT_BYPASS_FORBIDDEN_IN_APPROVAL_MODE] 审批交付模式 (approveContext2=true) 严禁跳过 Stage 6 全景机械审计 (skipAudit=true)！'
    );
  }
  const canonReviewAliases = getOrchestratorL1Provider()?.resolveUserGovernanceContext?.({})?.policy?.languageChannelAliases
    || loadDomainPack()?.ooxmlDomainRules?.languageChannelAliases
    || null;
  const reviewMeta = rawTranslations?.__review_meta__ || null;
  const metaSrcLang = canonicalizeLocaleCode(reviewMeta?.sourceLanguage || 'zh', canonReviewAliases);
  const needsCrossLangReview = confirmedReq.languages.some(
    (l) => canonicalizeLocaleCode(l, canonReviewAliases) !== metaSrcLang
  );
  if (!prepareOnly && approveContext2 && needsCrossLangReview && reviewMeta?.allSegmentsReviewed !== true) {
    throw new Error(
      `[CONTEXT2_FULL_REVIEW_REQUIRED] 禁止强依赖映射库免检跳过！尚有 ${reviewMeta?.tmDraftCount ?? '?'} 条映射库草稿与 ${reviewMeta?.untranslatedCount ?? '?'} 条待译项需逐段核验（防漏翻/多翻/错翻）。请在完成逐句审校后，将 translations JSON 中的 __review_meta__.allSegmentsReviewed 置为 true 再执行 Stage B。`
    );
  }
  const cleanTranslations = rawTranslations
    ? Object.fromEntries(
        Object.entries(rawTranslations)
          .filter(([k]) => k !== '__review_meta__')
          .map(([k, v]) => [String(k).replace(/\r\n/g, '\n'), v])
      )
    : null;

  stages.stage1 = {
    name: 'Source Discovery',
    status: 'COMPLETED',
    sourceFilePath: resolvedSourcePath,
    modelCode: effectiveModel,
    targetDir: effectiveTargetDir,
    userSyncDir: effectiveUserSyncDir,
    sourceSizeBytes: sourceStat.size,
    durationMs: Date.now() - s1Start
  };


  const {
    effectiveSourceDocxPath,
    normalizedSourceTempPath,
    context1JsonPath,
    context1DraftMdPath,
    agentContext1MdPath,
    context1VerificationPath,
    context1Verification,
    context1,
    effectiveFacts,
    userGovernance,
    governed,
    ctx2Structured,
    context2,
    domainPack
  } = await runStage2AndStage3Assembly({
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
  });

  if (prepareOnly) {
    return executeStageAPrepareHandoff({
      effectiveTargetDir,
      effectiveModel,
      ctx2Structured,
      context1,
      userGovernance,
      templatePath,
      confirmedReq,
      globalStartTime,
      stages,
      context1JsonPath,
      context1DraftMdPath,
      agentContext1MdPath,
      context1VerificationPath,
      context1Verification
    });
  }

  // =========================================================================
  // 阶段 4 & 5: 按确认的 presets × languages 生成 DOCX，含 PDF 时强制走 pdf-converter.js
  // =========================================================================
  const s45Start = Date.now();
  const deliverables = [];
  const generatedDocxPaths = [];
  const generatedByPreset = new Map();
  const presetTopologyMeta = new Map();
  const topologyByDocxPath = new Map();

  let resolvedNamePattern = outputNamePattern;
  if (!resolvedNamePattern) {
    const allPatterns = await fetchAvailableNamingPatterns({ apiBase });
    const fallbackList = listCfgNamingPatterns();
    const combinedPatterns = allPatterns.length > 0 ? allPatterns : fallbackList;
    if (namingPatternId) {
      const hit = combinedPatterns.find((p) => p.id === namingPatternId || p.name === namingPatternId)
        || getCfgNamingPatternById(namingPatternId);
      if (hit?.pattern) resolvedNamePattern = hit.pattern;
    } else {
      const defHit = combinedPatterns.find((p) => p.isDefault || p.is_default === 1);
      if (defHit?.pattern) resolvedNamePattern = defHit.pattern;
    }
  }

  const c2Diagnostics = collectContext2Diagnostics(ctx2Structured);
  const collectedDiagnostics = [...c2Diagnostics];

  for (const presetId of confirmedReq.presets) {
    const isNonePreset = String(presetId).toLowerCase() === 'none';
    const matchedPreset = isNonePreset
      ? { id: 'none', name: 'none', entity: 'none' }
      : (availablePresets.find((p) => p.id === presetId || p.name === presetId) || { id: presetId, name: presetId, entity: presetId });
    const langPair = {};
    for (const lang of confirmedReq.languages) {
      const packOoxmlRules = domainPack?.ooxmlDomainRules || {};
      const langAliases = ctx2Structured?.userGovernance?.policy?.languageChannelAliases
        || packOoxmlRules?.languageChannelAliases
        || null;
      const presetLang = canonicalizeLocaleCode(matchedPreset.language, langAliases);
      const curLang = canonicalizeLocaleCode(lang, langAliases);
      const reqNormLangs = confirmedReq.languages.map((l) => canonicalizeLocaleCode(l, langAliases));
      if (presetLang && presetLang !== curLang && reqNormLangs.includes(presetLang)) {
        continue;
      }
      const targetLabel = `${matchedPreset.id}:${lang}`;
      try {
        const defaultUserTpl = getDefaultUserTemplate(lang)?.id || null;
        const tplKey = templatePath || matchedPreset.targetTemplateId || matchedPreset.targetTemplate || defaultUserTpl || resolveDefaultTemplate(lang);
        const langGov = getOrchestratorL1Provider()?.resolveUserGovernanceContext?.({
          presetId: matchedPreset.id,
          templateId: tplKey,
          targetLang: lang
        }) || ctx2Structured?.userGovernance;
        const baseDocPolicy = langGov?.policy || ctx2Structured?.userGovernance?.policy || {};
        const effectiveDocPolicy = {
          ...baseDocPolicy,
          ...(packOoxmlRules.localSlotPolicy || baseDocPolicy.localSlotPolicy
            ? {
                localSlotPolicy: {
                  ...(packOoxmlRules.localSlotPolicy || {}),
                  ...(baseDocPolicy.localSlotPolicy?.localNameAnchorPattern ? baseDocPolicy.localSlotPolicy : {})
                }
              }
            : {}),
          ...(packOoxmlRules.scriptConstraints || baseDocPolicy.scriptConstraints
            ? {
                scriptConstraints: {
                  ...(packOoxmlRules.scriptConstraints || {}),
                  ...(baseDocPolicy.scriptConstraints || {})
                }
              }
            : {}),
          ...(packOoxmlRules.languageChannelAliases || baseDocPolicy.languageChannelAliases
            ? {
                languageChannelAliases: {
                  ...(packOoxmlRules.languageChannelAliases || {}),
                  ...(baseDocPolicy.languageChannelAliases || {})
                }
              }
            : {}),
          ...(packOoxmlRules.languageFieldSuffixes || baseDocPolicy.languageFieldSuffixes
            ? {
                languageFieldSuffixes: {
                  ...(packOoxmlRules.languageFieldSuffixes || {}),
                  ...(baseDocPolicy.languageFieldSuffixes || {})
                }
              }
            : {}),
          ...(packOoxmlRules.fontMetrics || baseDocPolicy.fontMetrics
            ? {
                fontMetrics: {
                  ...(packOoxmlRules.fontMetrics || {}),
                  ...(baseDocPolicy.fontMetrics || {})
                }
              }
            : {}),
          ...(packOoxmlRules.headerFooterSchema || baseDocPolicy.headerFooterSchema
            ? {
                headerFooterSchema: {
                  ...(packOoxmlRules.headerFooterSchema || {}),
                  ...(baseDocPolicy.headerFooterSchema || {}),
                  ...(packOoxmlRules.headerFooterSchema?.typography || baseDocPolicy.headerFooterSchema?.typography
                    ? {
                        typography: {
                          ...(packOoxmlRules.headerFooterSchema?.typography || {}),
                          ...(baseDocPolicy.headerFooterSchema?.typography || {})
                        }
                      }
                    : {}),
                  ...(packOoxmlRules.headerFooterSchema?.dateSlot || baseDocPolicy.headerFooterSchema?.dateSlot
                    ? {
                        dateSlot: {
                          ...(packOoxmlRules.headerFooterSchema?.dateSlot || {}),
                          ...(baseDocPolicy.headerFooterSchema?.dateSlot || {}),
                          dateFormats: {
                            ...(packOoxmlRules.headerFooterSchema?.dateSlot?.dateFormats || {}),
                            ...(baseDocPolicy.headerFooterSchema?.dateSlot?.dateFormats || {})
                          }
                        }
                      }
                    : {}),
                  ...(packOoxmlRules.headerFooterSchema?.slots || baseDocPolicy.headerFooterSchema?.slots
                    ? {
                        slots: {
                          ...(packOoxmlRules.headerFooterSchema?.slots || {}),
                          ...(baseDocPolicy.headerFooterSchema?.slots || {})
                        }
                      }
                    : {}),
                  ...(packOoxmlRules.headerFooterSchema?.defaultTitles || baseDocPolicy.headerFooterSchema?.defaultTitles
                    ? {
                        defaultTitles: {
                          ...(packOoxmlRules.headerFooterSchema?.defaultTitles || {}),
                          ...(baseDocPolicy.headerFooterSchema?.defaultTitles || {})
                        }
                      }
                    : {})
                }
              }
            : {})
        };
        const baseName = formatDeliverableBaseName({
          docId: effectiveModel,
          lang,
          presetLabel: matchedPreset.entity || matchedPreset.name || matchedPreset.id,
          outputNamePattern: resolvedNamePattern,
          langLabels: langGov?.policy?.namingLangLabels || ctx2Structured?.userGovernance?.policy?.namingLangLabels || null
        });
        const docxOut = path.join(effectiveTargetDir, `${baseName}.docx`);

        const schema = await inspectTemplateSchema(tplKey);
        const effectiveTopology = buildEffectiveTopology(schema?.topology, effectiveDocPolicy);
        if (effectiveTopology && !effectiveTopology.language) {
          effectiveTopology.language = schema?.language || lang;
        }
        // 若 Context 2 自身已收集失败明细，仍继续探查所有目标模板与拓扑，但不重复叠加同一批 Context 2 错误
        if (c2Diagnostics.length > 0) {
          if (!schema?.sections || typeof schema.sections !== 'object') {
            collectedDiagnostics.push({
              code: 'TOPOLOGY_MISMATCH',
              stage: 'TOPOLOGY_INSPECT',
              target: targetLabel,
              sectionNumber: null,
              slotId: null,
              role: null,
              reason: `目标模板 ${tplKey} Schema 缺失 sections 拓扑定义`,
              cnSource: '',
              currentValue: '',
              remedyHint: '检查目标母版注册与模板结构完整性'
            });
          }
          continue;
        }
        const effectiveEntityPreset = (!isNonePreset && matchedPreset && (!matchedPreset.fieldOverrides || Object.keys(matchedPreset.fieldOverrides).length === 0) && getOrchestratorL1Provider()?.getUserPresetById)
          ? (getOrchestratorL1Provider().getUserPresetById(matchedPreset.id) || matchedPreset)
          : matchedPreset;
        const compiled = compileTopologyOps(ctx2Structured, schema, {
          ...(isNonePreset ? {} : { presetKey: effectiveEntityPreset.id, entityPreset: effectiveEntityPreset }),
          effectiveTopology,
          userPolicy: effectiveDocPolicy
        });
        await executeEditorOpsBatch({
          templateKey: tplKey,
          outputPath: docxOut,
          sourceDocxPath: effectiveSourceDocxPath,
          context2: ctx2Structured,
          userPolicy: effectiveDocPolicy,
          typographyProfile: effectiveTopology.typographyProfile,
          operations: compiled.operations
        });
        generatedDocxPaths.push(docxOut);
        topologyByDocxPath.set(docxOut, {
          effectiveTopology,
          rawTopology: schema?.topology || null,
          userPolicy: effectiveDocPolicy,
          targetLang: lang,
          entityPreset: isNonePreset ? null : effectiveEntityPreset,
          modelCode: effectiveModel,
          conflictResolutions: effectiveDocPolicy?.conflictResolutions || {}
        });
        const curMeta = presetTopologyMeta.get(matchedPreset.id) || { rawTopology: null, effectiveTopology: null };
        if (!curMeta.rawTopology) curMeta.rawTopology = schema?.topology || null;
        if (!curMeta.effectiveTopology) curMeta.effectiveTopology = effectiveTopology;
        presetTopologyMeta.set(matchedPreset.id, curMeta);
        langPair[lang] = docxOut;
        if (confirmedReq.formats.includes('docx')) {
          deliverables.push(docxOut);
        }
      } catch (targetErr) {
        collectedDiagnostics.push(...normalizeErrorDiagnostics(targetErr, {
          stage: 'TOPOLOGY_OR_EDITOR',
          target: targetLabel
        }));
      }
    }
    generatedByPreset.set(matchedPreset.id, langPair);
  }

  if (collectedDiagnostics.length > 0) {
    const diagLogPath = writeDiagnosticsLog(effectiveTargetDir, effectiveModel, collectedDiagnostics, {
      sourcePath: effectiveSourceDocxPath,
      stage: 'STAGE_B_PRECHECK_AND_COMPILE'
    });
    const detailSummary = formatDiagnosticsSummary(collectedDiagnostics, { maxItems: 25, logPath: diagLogPath });
    const primaryCode = c2Diagnostics.length > 0 ? 'TOPOLOGY_COMPILE_BLOCKED' : (collectedDiagnostics[0]?.code || 'PIPELINE_DIAGNOSTICS_FAILED');
    const err = new Error(
      `[${primaryCode}] 流水线全量诊断发现 ${collectedDiagnostics.length} 项阻断错误，已全部汇总输出：\n${detailSummary}`
    );
    err.diagnostics = collectedDiagnostics;
    err.diagnosticsLogPath = diagLogPath;
    throw err;
  }

  if (generatedDocxPaths.length === 0) {
    throw new Error('[STAGE-04 FATAL] 未生成任何符合预设与目标语种配置的 DOCX 交付物（请检查 preset 与 languages 配置是否冲突）！');
  }

  let pdfConverterUsed = false;
  if (confirmedReq.formats.includes('pdf')) {
    const batchInputs = generatedDocxPaths
      .filter((p) => fs.existsSync(p))
      .map((p) => ({ docxBuffer: fs.readFileSync(p), fileName: path.basename(p) }));
    if (batchInputs.length !== generatedDocxPaths.length) {
      throw new Error(`[STAGE-05 FATAL] 部分生成的 DOCX 在 PDF 转换前丢失 (${batchInputs.length}/${generatedDocxPaths.length})`);
    }
    const convertedPdfs = await convertBatchDocxToPdf(batchInputs);
    if (!Array.isArray(convertedPdfs) || convertedPdfs.length !== batchInputs.length) {
      throw new Error(`[STAGE-05 FATAL] PDF 批量转换数量失配 (${convertedPdfs?.length ?? 0}/${batchInputs.length})`);
    }
    pdfConverterUsed = true;
    for (let i = 0; i < convertedPdfs.length; i++) {
      const res = convertedPdfs[i];
      const srcDocx = generatedDocxPaths[i];
      if (!res || !res.pdfBuffer || !srcDocx) {
        throw new Error(`[STAGE-05 FATAL] 第 ${i + 1} 份 PDF 转换缺失缓冲区: ${srcDocx || 'unknown'}`);
      }
      const pdfOut = srcDocx.replace(/\.docx$/i, '.pdf');
      fs.writeFileSync(pdfOut, res.pdfBuffer);
      deliverables.push(pdfOut);
    }
  }

  stages.stage4_5 = {
    name: 'Universal Editor & Enforced DOCX->PDF Order',
    status: 'COMPLETED',
    deliverables,
    deliverablesCount: deliverables.length,
    pdfConverterModule: pdfConverterUsed ? 'web/src/pdf-converter.js' : null,
    durationMs: Date.now() - s45Start
  };

  // =========================================================================
  // 阶段 6: 两阶双轨全景深度审计 (Two-Step Deep Audit)
  // =========================================================================
  const s6Start = Date.now();
  let auditSummary = { skipped: true };

  if (!skipAudit) {
    const firstEffectiveTopo = Array.from(presetTopologyMeta.values()).find((p) => p.effectiveTopology)?.effectiveTopology || null;
    const firstRawTopo = Array.from(presetTopologyMeta.values()).find((p) => p.rawTopology)?.rawTopology || null;
    // 6.1 默认通用审计：对实际产出的每份 DOCX/PDF 执行 L2 内容覆盖率 + 9 层拓扑完整度 + PDF 规范核验（不锁死 8 格式或 16 节）
    const univAuditRes = await runUniversalDeliverableAudit({
      generatedDocxPaths,
      deliverables,
      pdfConverterUsed,
      stages,
      approveContext2,
      context1,
      context2,
      ctx2Structured,
      governed,
      targetTopology: firstEffectiveTopo,
      rawTopology: firstRawTopo,
      topologyByDocxPath,
      outputDir: effectiveTargetDir,
      modelCode: effectiveModel
    });
    if (!univAuditRes.ok) {
      throw new Error(`[STAGE-06 FATAL] 通用交付物内容/拓扑审计未通过: ${univAuditRes.failures.join(' | ')}`);
    }

    let legacyAudit = null;
    if (legacy8FormatAudit) {
      const activeAuditors = { ...getDomainAuditors(), ...(domainAuditors || {}) };
      if (typeof activeAuditors.runMasterMsdsAudit !== 'function'
        || typeof activeAuditors.runBipolarBilayerAudit !== 'function'
        || typeof activeAuditors.auditBilingualFidelity !== 'function') {
        throw new Error('[STAGE-06 CONFIG ERROR] 启用领域专项终审时必须通过 IoC 注入 domainAuditors (runMasterMsdsAudit / runBipolarBilayerAudit / auditBilingualFidelity)！');
      }
      const masterAuditRes = await activeAuditors.runMasterMsdsAudit({
        model: effectiveModel,
        targetDir: effectiveTargetDir,
        sourceDocx: resolvedSourcePath
      });
      if (!masterAuditRes.success) {
        throw new Error(`[STAGE-06 FATAL] 集中式主审计未通过，存在 ${masterAuditRes.failCount} 项违章，发布已阻断！`);
      }
      const bilayerAuditRes = await activeAuditors.runBipolarBilayerAudit(effectiveTargetDir, effectiveModel);
      if (!bilayerAuditRes.success) {
        throw new Error(`[STAGE-06 FATAL] 双极双层全景深度审计未通过，存在 ${bilayerAuditRes.failCount} 项违章，发布已阻断！`);
      }
      let fidelityRes = { success: true, totalAssertions: 0, passes: 0, failures: [] };
      for (const pair of generatedByPreset.values()) {
        const cnDocPath = pair.zh || pair.cn;
        const enDocPath = pair.en;
        if (cnDocPath && enDocPath && fs.existsSync(cnDocPath) && fs.existsSync(enDocPath)) {
          const pairRes = await activeAuditors.auditBilingualFidelity(cnDocPath, enDocPath, resolvedSourcePath);
          fidelityRes.totalAssertions += pairRes.totalAssertions || 0;
          fidelityRes.passes += pairRes.passes || 0;
          if (!pairRes.success) {
            fidelityRes.success = false;
            fidelityRes.failures.push(...(pairRes.failures || []));
          }
        }
      }
      if (!fidelityRes.success) {
        throw new Error(`[STAGE-06 FATAL] 双语保真度审计未通过，存在 ${fidelityRes.failures.length} 项违章，发布已阻断！`);
      }
      legacyAudit = {
        masterFailCount: masterAuditRes.failCount,
        bilayerFailCount: bilayerAuditRes.failCount,
        bilingualFailures: fidelityRes.failures.length
      };
    }

    auditSummary = {
      skipped: false,
      universalAudit: univAuditRes,
      legacyAudit
    };
  }

  stages.stage6 = {
    name: 'Two-Step Deep Audit',
    status: 'COMPLETED',
    summary: auditSummary,
    durationMs: Date.now() - s6Start
  };

  // =========================================================================
  // 阶段 7: 自动镜像分发与正式交付 (Delivery & Synchronization)
  // =========================================================================
  const s7Start = Date.now();
  let syncResults = [];

  if (!skipUserSync && effectiveUserSyncDir) {
    syncResults = await syncDeliverablesToUserDir(effectiveTargetDir, effectiveUserSyncDir, effectiveModel, deliverables);
  }
  if (wordDir) {
    fs.mkdirSync(path.resolve(wordDir), { recursive: true });
    for (const f of deliverables.filter(p => p.endsWith('.docx'))) {
      fs.copyFileSync(f, path.join(path.resolve(wordDir), path.basename(f)));
    }
  }
  if (pdfDir) {
    fs.mkdirSync(path.resolve(pdfDir), { recursive: true });
    for (const f of deliverables.filter(p => p.endsWith('.pdf'))) {
      fs.copyFileSync(f, path.join(path.resolve(pdfDir), path.basename(f)));
    }
  }

  const verificationLedger = generateVerificationLedger(syncResults, effectiveModel, auditSummary);

  stages.stage7 = {
    name: 'Delivery & Synchronization',
    status: 'COMPLETED',
    syncedFiles: syncResults,
    syncedCount: syncResults.filter(r => r.status === 'SYNCED').length,
    verificationLedger,
    durationMs: Date.now() - s7Start
  };

  const totalDurationMs = Date.now() - globalStartTime;

  return {
    success: true,
    modelCode: effectiveModel,
    sourceFilePath: resolvedSourcePath,
    targetDir: effectiveTargetDir,
    userSyncDir: effectiveUserSyncDir,
    verificationLedger,
    stages,
    totalDurationMs,
    totalDurationSec: (totalDurationMs / 1000).toFixed(2)
  };
}
