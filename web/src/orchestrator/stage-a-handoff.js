import fs from 'node:fs';
import path from 'node:path';
import { loadDomainPack, serializeContext2ToMarkdown } from '../context-governor.js';
import {
  buildMechanicalClassificationProposal,
  computeClassificationStructureDigest,
  computeStructuralSkeletonDigest
} from '../context-universal-governor.js';
import { buildUnifiedClassificationNode } from '../topology-classification-schema.js';
import { computeL1GuidanceManifest, buildStageAHandoffContract } from '../agent-handshake-protocol.js';
import { inspectTemplateSchema } from '../template-editor.js';
import { getOrchestratorL1Provider } from './stage-gates.js';

export async function executeStageAPrepareHandoff({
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
}) {
    const reviewMdPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_review.md`);
    const translationsJsonPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_translations.json`);
    const srcLang = ctx2Structured.sourceLanguage || 'zh';
    const isEnSrc = srcLang === 'en';
    const translationsMap = {};
    const recordTrEntry = (cnVal, enVal) => {
      if (isEnSrc) {
        const enK = String(enVal || '').trim();
        const cnV = String(cnVal || '').trim();
        if (!enK || enK === '—') return;
        translationsMap[enK] = /[\u4e00-\u9fff]/.test(cnV) ? cnV : '';
      } else {
        const cnK = String(cnVal || '').trim();
        const enV = String(enVal || '').trim();
        if (cnK && cnK !== '—' && enV) translationsMap[cnK] = enV;
      }
    };
    for (const s of Object.keys(ctx2Structured.sections || {})) {
      for (const item of (ctx2Structured.sections?.[s]?.items || [])) {
        recordTrEntry(item.labelCn, item.labelEn);
        recordTrEntry(item.valueCn, item.valueEn);
        recordTrEntry(item.textCn, item.textEn);
        for (const sub of (item.lines || [])) {
          const k = sub.textCn || `${sub.labelCn || ''}${sub.valueCn ? ` ${sub.valueCn}` : ''}`.trim();
          recordTrEntry(k, sub.textEn);
        }
        if (Array.isArray(item.cellsCn) && Array.isArray(item.cellsEn)) {
          item.cellsCn.forEach((cnC, ci) => {
            recordTrEntry(cnC, item.cellsEn[ci]);
          });
        }
      }
    }
    const ledger = ctx2Structured.validation?.bilingualReviewLedger || [];
    const tmDraftCount = ledger.filter((r) => r.sourceTag === 'TM_DRAFT').length;
    const untranslatedCount = ctx2Structured.validation?.untranslatedCount || 0;
    const outJson = {
      __review_meta__: {
        sourceLanguage: srcLang,
        translationDirection: isEnSrc ? 'en->zh' : 'zh->en',
        requireFullSegmentReview: true,
        allSegmentsReviewed: false,
        totalSegments: ledger.length,
        tmDraftCount,
        untranslatedCount,
        reviewerNote: ''
      },
      ...translationsMap
    };
    const classificationJsonPath = path.join(effectiveTargetDir, `${effectiveModel}_context2_classification.json`);
    const classificationSections = {};
    const unifiedNodes = {};
    const activeTopologyProfile = templatePath ? (await inspectTemplateSchema(templatePath))?.topology || null : null;
    const l1LabelMappings = Array.isArray(userGovernance?.labelMappings) ? userGovernance.labelMappings : [];
    const attachCollabMeta = (node) => ({
      ...node,
      mechanicalProposal: buildMechanicalClassificationProposal(node, { labelMappings: l1LabelMappings }),
      agentReview: {
        status: 'PENDING_AGENT_CONFIRM',
        confirmedByAgent: false,
        note: ''
      }
    });
    for (const s of Object.keys(ctx2Structured.sections || {})) {
      const items = ctx2Structured.sections?.[s]?.items || [];
      const fw = items.find(i => i.role === 'FULL_WIDTH_STRUCTURED');
      if (fw && Array.isArray(fw.lines)) {
        classificationSections[s] = fw.lines.map((l) => {
          const lRole = l.roleParamsKey || l.role;
          const node = buildUnifiedClassificationNode({
            sectionNumber: Number(s),
            lineIndex: l.lineIndex,
            gridType: 'full_width',
            textCn: l.textCn,
            roleParamsKey: lRole,
            hierarchyLevel: l.hierarchyLevel ?? 0,
            boldLabel: Boolean(l.boldLabel),
            boldValue: Boolean(l.boldValue)
          }, activeTopologyProfile);
          if (l.textCn) {
            node.textCn = l.textCn;
          }
          if (l.textEn) {
            node.textEn = l.textEn;
          }
          if (l.labelCn) {
            node.labelText = l.labelCn;
            node.labelRole = lRole;
          }
          if (l.valueCn) {
            node.valueText = l.valueCn;
            node.valueRole = 'VALUE_LINE';
            if (l.labelCn) node.hasSplitParts = true;
          }
          return attachCollabMeta(node);
        });
      }
      unifiedNodes[s] = items.flatMap((item) => {
        if (item.role === 'FULL_WIDTH_STRUCTURED' && Array.isArray(item.lines)) {
          return item.lines.map((l) => {
            const lRole = l.roleParamsKey || l.role;
            const realLabel = l.labelCn && l.labelCn.trim() !== '—' ? l.labelCn.trim() : '';
            const realVal = l.valueCn && l.valueCn.trim() !== '—' ? l.valueCn.trim() : '';
            const hasSplitVal = Boolean(realLabel && realVal);
            const node = buildUnifiedClassificationNode({
              sectionNumber: Number(s),
              rowIndex: item.rowIndex,
              lineIndex: l.lineIndex,
              gridType: 'full_width',
              textCn: l.textCn,
              roleParamsKey: lRole,
              hierarchyLevel: l.hierarchyLevel ?? 0,
              boldLabel: Boolean(l.boldLabel),
              boldValue: Boolean(l.boldValue)
            }, activeTopologyProfile);
            if (l.textCn) {
              node.textCn = l.textCn;
            }
            if (l.textEn) {
              node.textEn = l.textEn;
            }
            if (realLabel) {
              node.labelText = realLabel;
              node.labelRole = lRole;
            }
            if (realVal) {
              node.valueText = realVal;
              node.valueRole = 'VALUE_LINE';
              if (hasSplitVal) node.hasSplitParts = true;
            }
            return attachCollabMeta(node);
          });
        }
        const rawRowRole = item.roleParamsKey || item.role;
        const isSeqPreGridRow = (rawRowRole === 'DATA_ROW' || rawRowRole === 'MULTI_COL_DATA')
          && Array.isArray(item.cellsCn)
          && /^\d+\.\d+/.test(String(item.cellsCn[0] || '').trim())
          && item.cellsCn.slice(1).every((c) => !String(c || '').trim());
        const rowRole = isSeqPreGridRow ? 'SEQUENCED_LABEL' : rawRowRole;
        const seqPreGrid = isSeqPreGridRow ? String(item.cellsCn[0] || '').trim().match(/^(\d+\.\d+)/)?.[1] : null;
        const resolvedRowSeq = (item.seq !== undefined && item.seq !== null && String(item.seq).trim() !== '')
          ? String(item.seq).trim()
          : (seqPreGrid || null);
        const realRowLabel = item.labelCn && item.labelCn.trim() !== '—' ? item.labelCn.trim() : '';
        const realRowVal = item.valueCn && item.valueCn.trim() !== '—' ? item.valueCn.trim() : '';
        const rowNode = buildUnifiedClassificationNode({
          sectionNumber: Number(s),
          rowIndex: item.rowIndex,
          ...(resolvedRowSeq ? { seq: resolvedRowSeq } : {}),
          textCn: item.textCn || `${item.labelCn || ''}${item.valueCn ? ` ${item.valueCn}` : ''}`.trim() || (item.cellsCn || []).join(' | '),
          roleParamsKey: rowRole,
          hierarchyLevel: item.hierarchyLevel ?? 0,
          boldLabel: item.boldLabel,
          boldValue: item.boldValue
        }, activeTopologyProfile);
        if (realRowLabel) {
          rowNode.labelText = realRowLabel;
          rowNode.labelRole = rowRole;
        }
        if (realRowVal) {
          rowNode.valueText = realRowVal;
          rowNode.valueRole = rowRole === 'DATA_ROW' ? 'DATA_ROW' : 'VALUE_LINE';
          if (realRowLabel) rowNode.hasSplitParts = true;
        }
        const rowSrcText = item.textCn || `${item.labelCn || ''}${item.valueCn ? ` ${item.valueCn}` : ''}`.trim() || (item.cellsCn || []).join(' | ');
        if (rowSrcText) rowNode.textCn = rowSrcText;
        if (item.textEn) rowNode.textEn = item.textEn;
        if (item.labelEn) rowNode.labelEn = item.labelEn;
        if (item.valueEn) rowNode.valueEn = item.valueEn;
        if (Array.isArray(item.cellsCn) && item.cellsCn.length >= 3) {
          rowNode.cellsCn = [...item.cellsCn];
        }
        if (Array.isArray(item.cellsEn) && item.cellsEn.length >= 3) {
          rowNode.cellsEn = [...item.cellsEn];
        }
        return [attachCollabMeta(rowNode)];
      });
    }
    const allPolicyReviews = [...(ctx2Structured.contentPolicyReviews || [])];
    ctx2Structured.unifiedNodes = unifiedNodes;
    for (const [secKey, nodes] of Object.entries(unifiedNodes)) {
      for (const n of nodes) {
        const flags = n?.mechanicalProposal?.conflictFlags || [];
        const lowConf = Number(n?.mechanicalProposal?.confidence ?? 1) < 0.8;
        if (flags.length > 0 || lowConf) {
          const primaryFlag = flags.find((f) => f?.structural === true) || flags[0];
          const already = allPolicyReviews.some((r) => String(r.sectionNumber) === String(secKey) && String(r.text || '') === String(n.text || n.textCn || ''));
          if (!already) {
            allPolicyReviews.push({
              sectionNumber: Number(secKey),
              severity: 'RED_WARNING',
              issue: primaryFlag?.code || 'LOW_CONFIDENCE_CLASSIFICATION',
              text: n.text || n.textCn,
              reason: flags.map((f) => f.message).join('; ') || '机械分类置信度低于 0.8，需 Agent 核实',
              resolvedByAgent: false
            });
          }
        }
      }
    }
    ctx2Structured.contentPolicyReviews = allPolicyReviews;

    const l1Examples = Array.isArray(userGovernance?.classificationExamples)
      ? userGovernance.classificationExamples
      : (getOrchestratorL1Provider()?.listUserClassificationExamples?.({ enabledOnly: true }) || []);
    let reviewMdContent = serializeContext2ToMarkdown(ctx2Structured);
    if (l1Examples.length > 0) {
      const exLines = [
        '\n\n---',
        '## L1 治乱正反例策略参考（来自用户策略库 `user_classification_examples`）',
        '> 遇到 PDF 断行、粘连、误吞或错桶时，请直接对照 `Context 1` 原文并参考以下 L1 正反例执行结构手术；凡 `1:N` 拆分须同步补齐 `translations.json` 子键。\n'
      ];
      for (const ex of l1Examples) {
        exLines.push(`### ${ex.title} (\`${ex.category}\`)`);
        exLines.push(`- **说明**：${ex.ruleExplanation}`);
        exLines.push(`- **反例（待修正）**：\`${JSON.stringify(ex.badInput)}\``);
        exLines.push(`- **正例（标准结构）**：\`${JSON.stringify(ex.goodOutput)}\`\n`);
      }
      reviewMdContent += exLines.join('\n');
    }
    fs.writeFileSync(reviewMdPath, reviewMdContent, 'utf8');
    fs.writeFileSync(translationsJsonPath, JSON.stringify(outJson, null, 2), 'utf8');
    const mechanicalDigest = computeClassificationStructureDigest(classificationSections, unifiedNodes);
    const sectionDigests = {};
    const sectionSkeletonDigests = {};
    for (const secKey of new Set([...Object.keys(classificationSections), ...Object.keys(unifiedNodes)])) {
      const secPart = classificationSections[secKey] ? { [secKey]: classificationSections[secKey] } : {};
      const uniPart = unifiedNodes[secKey] ? { [secKey]: unifiedNodes[secKey] } : {};
      sectionDigests[secKey] = computeClassificationStructureDigest(secPart, uniPart);
      sectionSkeletonDigests[secKey] = computeStructuralSkeletonDigest(secPart, uniPart);
    }
    const hasMechanicalConflicts = allPolicyReviews.length > 0
      || Object.values(unifiedNodes).flat().some((n) => (n?.mechanicalProposal?.conflictFlags || []).length > 0);
    const activeGuardsForManifest = loadDomainPack()?.governanceGuards || null;
    const l1GuidanceManifest = computeL1GuidanceManifest({
      classificationExamples: l1Examples,
      labelMappings: userGovernance?.labelMappings || [],
      governancePolicy: userGovernance?.policy || userGovernance?.governancePolicy || null,
      governanceGuards: activeGuardsForManifest
    });
    const redWarningCount = allPolicyReviews.filter((r) => r && r.severity === 'RED_WARNING').length;
    fs.writeFileSync(classificationJsonPath, JSON.stringify({
      __review_meta__: {
        note: '机械预处理结果禁止直接流入编辑器！Agent 必须先对照 L1 正反例库（l1GuidanceManifest）逐项确认/修改（agentReview.confirmedByAgent=true），写回 l1GuidanceReceipt 并消解全部标红 contentPolicyReviews，或回传 Context2.md + 确认参数',
        isMechanicalPreprocessingOnly: true,
        forbiddenForDirectEditorInput: true,
        reviewedByAgent: false,
        mechanicalDigest,
        sectionDigests,
        sectionSkeletonDigests,
        hasMechanicalConflicts,
        contentPolicyReviewCount: allPolicyReviews.length,
        redWarningCount,
        l1GuidanceManifest,
        l1GuidanceReceipt: {
          acknowledgedDigest: null,
          reviewedExampleIds: []
        }
      },
      sections: classificationSections,
      unifiedNodes,
      contentPolicyReviews: allPolicyReviews
    }, null, 2), 'utf8');
    let recentErrorLogs = [];
    if (getOrchestratorL1Provider()?.listUserErrorLogs) {
      try {
        const docErrors = getOrchestratorL1Provider().listUserErrorLogs({ docId: effectiveModel, limit: 5 }) || [];
        recentErrorLogs = docErrors.length > 0
          ? docErrors
          : (getOrchestratorL1Provider().listUserErrorLogs({ limit: 3 }) || []);
      } catch (errLogReadErr) {
        console.warn('[production-orchestrator] 读取近期错误日志摘要失败:', errLogReadErr?.message || errLogReadErr);
      }
    }
    const stageAHandoffContract = buildStageAHandoffContract({
      modelCode: effectiveModel,
      sourceLanguage: ctx2Structured.sourceLanguage || 'zh',
      targetLanguages: confirmedReq.languages,
      paths: {
        context1JsonPath,
        context1MdPath: context1.context1MdPath,
        reviewMdPath,
        classificationJsonPath,
        translationsJsonPath
      },
      counts: {
        untranslatedCount: ctx2Structured.validation?.untranslatedCount || 0,
        redWarningCount,
        totalPolicyReviewCount: allPolicyReviews.length,
        factFingerprintOk: Boolean(ctx2Structured.validation?.factFingerprintOk)
      },
      l1Manifest: l1GuidanceManifest,
      recentErrorLogs
    });
    return {
      success: true,
      status: 'AWAITING_AGENT_PROOFREAD',
      modelCode: effectiveModel,
      targetDir: effectiveTargetDir,
      context1JsonPath,
      context1MdPath: context1.context1MdPath,
      context1DraftMdPath,
      agentContext1MdPath,
      context1VerificationPath: context1Verification ? context1VerificationPath : null,
      context1Verified: Boolean(context1Verification?.passed),
      reviewMdPath,
      translationsJsonPath,
      classificationJsonPath,
      requiresAgentTranslation: confirmedReq.languages.includes('en'),
      untranslatedCount: ctx2Structured.validation?.untranslatedCount || 0,
      redWarningCount,
      l1GuidanceManifest,
      stageAHandoffContract,
      factFingerprintOk: Boolean(ctx2Structured.validation?.factFingerprintOk),
      totalDurationSec: Number(((Date.now() - globalStartTime) / 1000).toFixed(2)),
      stages
    };
}
