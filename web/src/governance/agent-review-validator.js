import { verifyL1GuidanceReceipt } from '../agent-handshake-protocol.js';
import { normalizeRoleKey } from '../topology-classification-schema.js';
import { findUnbackedUserRulingClaim, hasOrphanIndentedChildBeforeParent } from '../outline-parity-primitives.js';
import { detectCompoundRegisteredLabels, detectPunctuationMixedIssues } from './outline-normalizer.js';

/**
 * L2 通用协同分类器：基于通用结构特征生成机械分类提案、置信度与冲突标记
 * （纯结构判断，禁止硬编码企业名/固定章节/业务词）
 */
export function buildMechanicalClassificationProposal(node = {}, l1Context = {}) {
  const text = String(node?.textCn || node?.text || '').trim();
  const conflictFlags = [];
  const punctIssues = text ? detectPunctuationMixedIssues(text) : [];
  const multiKvIssues = punctIssues.filter((i) => i.type === 'COMPOUND_MULTI_KV_LINE');
  const formatPunctIssues = punctIssues.filter((i) => i.type !== 'COMPOUND_MULTI_KV_LINE');
  if (multiKvIssues.length > 0) {
    conflictFlags.push({
      code: 'COMPOUND_MULTI_KV_LINE',
      structural: true,
      count: multiKvIssues.length,
      message: '检测到单行粘连多组键值（>=2 有效冒号边界），必须由 Agent 执行结构拆分或重构，禁止仅改冒号敷衍通过'
    });
  } else if (formatPunctIssues.length > 0) {
    conflictFlags.push({
      code: 'PUNCTUATION_MIXED_CANDIDATE',
      structural: false,
      count: formatPunctIssues.length,
      message: '检测到疑似标点/分号拼接多条候选标签或值，需 Agent 确认是否拆分'
    });
  }
  const labelMappings = Array.isArray(l1Context?.labelMappings) ? l1Context.labelMappings : [];
  const secHint = node?.sectionNumber !== undefined && node?.sectionNumber !== null ? String(node.sectionNumber) : '';
  const compoundLabelIssues = (text && labelMappings.length >= 2)
    ? detectCompoundRegisteredLabels(text, labelMappings, secHint)
    : [];
  if (compoundLabelIssues.length > 0) {
    conflictFlags.push({
      code: 'COMPOUND_SIBLING_LABELS_UNSPLIT',
      structural: true,
      matchedLabels: compoundLabelIssues[0].matchedLabels,
      message: `检测到单行粘连多个同级已注册标签（${compoundLabelIssues[0].matchedLabels.join(' + ')}），必须拆分为独立同级节点`
    });
  }
  if (!text) {
    conflictFlags.push({ code: 'EMPTY_TEXT', structural: false, message: '节点文本为空' });
  }
  const hasExplicitRole = Boolean(node?.roleParamsKey || node?.role);
  const confidence = conflictFlags.length > 0 ? 0.65 : (hasExplicitRole ? 0.92 : 0.75);
  const ruleSources = ['L2_STRUCTURAL_GEOMETRY'];
  if (l1Context?.l1Applied) ruleSources.push('L1_USER_POLICY_OR_MAPPING');

  return {
    roleParamsKey: node?.roleParamsKey || node?.role || 'LEAF_KV',
    hierarchyLevel: Number.isFinite(Number(node?.hierarchyLevel)) ? Number(node.hierarchyLevel) : 0,
    confidence,
    ruleSource: ruleSources.join('+'),
    l1Applied: Boolean(l1Context?.l1Applied),
    conflictFlags
  };
}

/**
 * 解析 Agent 提交的 Context2.md + 确认参数
 */
export function parseAgentContext2Markdown(markdownText = '', confirmedParams = null) {
  const md = String(markdownText || '');
  let parsed = confirmedParams && typeof confirmedParams === 'object' ? JSON.parse(JSON.stringify(confirmedParams)) : null;

  if (!parsed && md.trim()) {
    const commentMatch = md.match(/<!--\s*CONTEXT2_PARAMS:\s*([\s\S]*?)\s*-->/);
    if (commentMatch) {
      try {
        parsed = JSON.parse(commentMatch[1]);
      } catch (err) {
        console.warn('[context-universal-governor] CONTEXT2_PARAMS comment JSON parse failed:', err?.message || err);
      }
    }
    if (!parsed) {
      const fenceMatch = md.match(/```json\s*(?:\/\/\s*CONTEXT2_PARAMS[^\n]*\n)?([\s\S]*?)```/i);
      if (fenceMatch) {
        try {
          parsed = JSON.parse(fenceMatch[1]);
        } catch (err) {
          console.warn('[context-universal-governor] CONTEXT2_PARAMS fence JSON parse failed:', err?.message || err);
        }
      }
    }
  }
  return parsed;
}

function hashPayloadDualFnv1a(payload) {
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < payload.length; i++) {
    const c = payload.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= (c + i) & 0xff;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

/**
 * 计算分类结构体的纯 JS 确定性指纹（浏览器/Node 通用，零 node:* 依赖），
 * 用于检测是否对机械预处理结果“原样照抄盖章”。
 */
export function computeClassificationStructureDigest(sections = {}, unifiedNodes = {}) {
  const serializeMap = (obj) => {
    if (!obj || typeof obj !== 'object') return [];
    return Object.keys(obj).sort().map((k) => [
      k,
      Array.isArray(obj[k])
        ? obj[k].map((item) => [
            String(item?.textCn || item?.text || '').trim(),
            String(item?.roleParamsKey || item?.role || ''),
            Number(item?.hierarchyLevel ?? 0),
            Boolean(item?.boldLabel),
            Boolean(item?.boldValue)
          ])
        : []
    ]);
  };
  const payload = JSON.stringify({
    sections: serializeMap(sections),
    unifiedNodes: serializeMap(unifiedNodes)
  });
  return hashPayloadDualFnv1a(payload);
}

/**
 * 标点无关的结构骨架指纹（Punctuation-Invariant Structural Skeleton Digest）：
 * 归一化全半角冒号/分号/括号与空白后再哈希节点数、角色、层级、标签/值拆分边界与网格形态，
 * 专门用于拦截对结构性 RED_WARNING 章节“仅替换冒号而不做任何结构重组”的敷衍绕过。
 */
export function computeStructuralSkeletonDigest(sections = {}, unifiedNodes = {}) {
  const normSkeleton = (s) => String(s || '').replace(/[：:；;（）()\[\]\s\u3000]+/g, '').toLowerCase();
  const serializeMap = (obj) => {
    if (!obj || typeof obj !== 'object') return [];
    return Object.keys(obj).sort().map((k) => [
      k,
      Array.isArray(obj[k])
        ? obj[k].map((item) => [
            normSkeleton(item?.textCn || item?.text || ''),
            normSkeleton(item?.labelText || item?.labelCn || ''),
            normSkeleton(item?.valueText || item?.valueCn || ''),
            String(item?.roleParamsKey || item?.role || ''),
            Number(item?.hierarchyLevel ?? 0),
            String(item?.placement?.gridType || item?.gridType || ''),
            Boolean(item?.boldLabel),
            Boolean(item?.boldValue)
          ])
        : []
    ]);
  };
  const payload = JSON.stringify({
    sections: serializeMap(sections),
    unifiedNodes: serializeMap(unifiedNodes)
  });
  return hashPayloadDualFnv1a(payload);
}

export const STRUCTURAL_RED_WARNING_ISSUES = Object.freeze(new Set([
  'COMPOUND_MULTI_KV_LINE',
  'COMPOUND_SIBLING_LABELS_UNSPLIT',
  'SEQUENCE_GAP_DETECTED',
  'MIGRATED_NOTE_UNPLACED'
]));

/**
 * Context 2 双形态正式回传机械门禁：
 * 严禁机械预处理结果直接流入编辑器；必须由 Agent 逐项确认并回传：
 * 形态 A: Context2.md + 确认参数
 * 形态 B: Agent 修改并提交的正式 Context2 结构化结果 (classification JSON)
 */
export function verifyAgentContext2Submission({
  classificationSubmission = null,
  context2MdText = null,
  confirmedParams = null,
  governanceGuards = null,
  enforceUserRulingGuard = false
} = {}) {
  let submission = classificationSubmission;
  let submissionMode = 'FORMAL_CONTEXT2_JSON';

  if (context2MdText && String(context2MdText).trim()) {
    submissionMode = 'CONTEXT2_MD_AND_PARAMS';
    const mdParsed = parseAgentContext2Markdown(context2MdText, confirmedParams);
    if (!mdParsed) {
      return {
        passed: false,
        submissionMode,
        totalItems: 0,
        confirmedCount: 0,
        unconfirmedItems: [],
        hierarchyErrors: [],
        errors: [{ code: 'CONTEXT2_MD_PARAMS_MISSING', message: 'Context2.md 中缺少可解析的 CONTEXT2_PARAMS 确认参数块' }],
        resolvedClassification: null,
        verifiedAt: new Date().toISOString()
      };
    }
    submission = mdParsed;
  }

  if (!submission || typeof submission !== 'object') {
    return {
      passed: false,
      submissionMode,
      totalItems: 0,
      confirmedCount: 0,
      unconfirmedItems: [],
      hierarchyErrors: [],
      errors: [{ code: 'CONTEXT2_AGENT_SUBMISSION_MISSING', message: '未收到 Agent 提交的正式 Context2 结果或 Context2.md' }],
      resolvedClassification: null,
      verifiedAt: new Date().toISOString()
    };
  }

  const errors = [];
  const meta = submission.__review_meta__ || {};
  if (meta.isMechanicalPreprocessingOnly === true && meta.reviewedByAgent !== true) {
    errors.push({
      code: 'MECHANICAL_PREPROCESSING_FORBIDDEN',
      message: '机械预处理结果禁止直接流入编辑器，必须经过 Agent 逐项确认并回传正式结果'
    });
  }
  if (meta.reviewedByAgent !== true) {
    errors.push({
      code: 'CONTEXT2_AGENT_REVIEW_REQUIRED',
      message: '__review_meta__.reviewedByAgent 必须为 true'
    });
  }

  const unconfirmedItems = [];
  const hierarchyErrors = [];
  let totalItems = 0;
  let confirmedCount = 0;

  const distinctNotes = new Set();
  const inspectMap = (mapObj, groupName) => {
    if (!mapObj || typeof mapObj !== 'object') return;
    for (const [secKey, arr] of Object.entries(mapObj)) {
      if (!Array.isArray(arr)) continue;
      arr.forEach((item, idx) => {
        totalItems++;
        const rev = item?.agentReview || {};
        const isConfirmed = item?.confirmedByAgent === true
          || rev.confirmedByAgent === true
          || rev.status === 'CONFIRMED'
          || rev.status === 'MODIFIED';
        if (isConfirmed) {
          confirmedCount++;
          const noteStr = String(rev.note || '').trim();
          if (noteStr) distinctNotes.add(noteStr);
        } else {
          unconfirmedItems.push({
            location: `${groupName}.section[${secKey}][${idx}]`,
            text: String(item?.textCn || item?.text || '').slice(0, 80),
            status: rev.status || 'PENDING_AGENT_CONFIRM'
          });
        }
        const lvl = Number(item?.hierarchyLevel ?? 0);
        const maxAllowedLvl = Number(governanceGuards?.maxOutlineDepth ?? meta?.l1GuidanceManifest?.maxOutlineDepth ?? 6);
        if (!Number.isFinite(lvl) || lvl < 0 || lvl > maxAllowedLvl) {
          hierarchyErrors.push({
            location: `${groupName}.section[${secKey}][${idx}]`,
            hierarchyLevel: item?.hierarchyLevel,
            message: `hierarchyLevel 超出合法范围 [0..${maxAllowedLvl}]`
          });
        }
        if (item?.hasSplitParts && item?.labelText && item?.valueText) {
          if (['VALUE_LINE', 'EXPLANATION'].includes(item.labelRole) || ['SEQUENCED_LABEL', 'SUB_LABEL', 'SECTION_HEADER'].includes(item.valueRole)) {
            hierarchyErrors.push({
              location: `${groupName}.section[${secKey}][${idx}]`,
              message: `标签与值角色混淆 (labelRole=${item.labelRole}, valueRole=${item.valueRole})`
            });
          }
        }
        if (groupName === 'sections' && idx > 0) {
          const prevItem = arr[idx - 1];
          const prevRole = prevItem?.roleParamsKey || prevItem?.role;
          const curRole = item?.roleParamsKey || item?.role;
          if (prevRole === 'SUB_LABEL' && !String(prevItem?.valueCn || prevItem?.valueText || '').trim() && curRole === 'VALUE_LINE') {
            const prevLvl = Number(prevItem?.hierarchyLevel ?? 1);
            if (lvl !== prevLvl + 1) {
              hierarchyErrors.push({
                location: `${groupName}.section[${secKey}][${idx}]`,
                message: `空值子标签 (${prevLvl}) 与其紧邻值行 (${lvl}) 层级未保持 +1 缩进分离`
              });
            }
          }
        }
      });
    }
  };

  inspectMap(submission.sections, 'sections');
  inspectMap(submission.unifiedNodes, 'unifiedNodes');

  for (const [groupName, nodeMap] of [['sections', submission.sections], ['unifiedNodes', submission.unifiedNodes]]) {
    if (!nodeMap || typeof nodeMap !== 'object') continue;
    for (const [secKey, arr] of Object.entries(nodeMap)) {
      if (!Array.isArray(arr)) continue;
      const hasOutlineNode = arr.some((it) => {
        const rawRk = String(it?.roleParamsKey || it?.role || '');
        const rk = normalizeRoleKey(rawRk);
        return rk === 'VALUE_LINE'
          || rk === 'SEQUENCED_LABEL'
          || (rk === 'SUB_LABEL' && Number(it?.hierarchyLevel ?? 0) >= 2)
          || Boolean(it?.outlineRole)
          || it?.placement?.gridType === 'full_width'
          || it?.gridType === 'full_width';
      });
      if (!hasOutlineNode) continue;
      const orphanRes = hasOrphanIndentedChildBeforeParent(arr);
      if (orphanRes.orphan) {
        hierarchyErrors.push({
          location: `${groupName}.section[${secKey}]`,
          message: `无父级节点禁止子级值缩进 (${String(orphanRes.node?.textCn || orphanRes.node?.text || '').slice(0, 60)})`
        });
      }
    }
  }

  const collectedNotes = [
    { text: submission.__review_meta__?.reviewerNote, section: null, topic: '' },
    { text: submission.reviewerNote, section: null, topic: '' },
    ...((Array.isArray(submission.sections) ? [] : Object.entries(submission.sections || {})).flatMap(([secK, items]) =>
      (Array.isArray(items) ? items : []).map((it) => ({ text: it?.agentReview?.note, section: secK, topic: '' }))
    )),
    ...((Array.isArray(submission.unifiedNodes) ? [] : Object.entries(submission.unifiedNodes || {})).flatMap(([secK, items]) =>
      (Array.isArray(items) ? items : []).map((it) => ({ text: it?.agentReview?.note, section: secK, topic: '' }))
    )),
    ...((Array.isArray(submission.contentPolicyReviews) ? submission.contentPolicyReviews : []).flatMap((r) => [
      { text: r?.reason, section: r?.sectionNumber ?? null, topic: r?.topic || r?.issue || '' },
      { text: r?.resolution, section: r?.sectionNumber ?? null, topic: r?.topic || r?.issue || '' },
      { text: r?.agentNote, section: r?.sectionNumber ?? null, topic: r?.topic || r?.issue || '' },
      { text: r?.resolutionRationale, section: r?.sectionNumber ?? null, topic: r?.topic || r?.issue || '' },
      { text: r?.structuralAuditResolution, section: r?.sectionNumber ?? null, topic: r?.topic || r?.issue || '' }
    ]))
  ];
  const claimPat = governanceGuards?.unbackedRulingClaimPattern
    || submission.__review_meta__?.l1GuidanceManifest?.unbackedRulingClaimPattern
    || meta?.governanceGuards?.unbackedRulingClaimPattern
    || null;
  const fabricatedClaim = findUnbackedUserRulingClaim({
    notes: collectedNotes,
    userRulings: submission.userRulings || submission.__review_meta__?.userRulings || null,
    claimPattern: claimPat,
    failClosedOnMissingPattern: Boolean(enforceUserRulingGuard)
  });
  if (fabricatedClaim.blocked) {
    errors.push({
      code: fabricatedClaim.code,
      message: `检测到缺乏 userRulings 结构化凭据的伪造用户裁定声明: ${fabricatedClaim.excerpts.join('; ')}`
    });
  }

  if (unconfirmedItems.length > 0) {
    errors.push({
      code: 'CONTEXT2_PER_ITEM_CONFIRMATION_REQUIRED',
      message: `尚有 ${unconfirmedItems.length} 项未经过 Agent 逐项确认`
    });
  }
  if (confirmedCount >= 20 && distinctNotes.size <= 1) {
    errors.push({
      code: 'CONTEXT2_BOILERPLATE_BATCH_DETECTED',
      message: 'AWAITING_CALLER_COGNITIVE_ACTION: 检测到全量节点使用单一模板句批量代签，禁止跳过逐节实质性审校！'
    });
  }
  if (hierarchyErrors.length > 0) {
    errors.push({
      code: 'CONTEXT2_INVALID_HIERARCHY',
      message: `存在 ${hierarchyErrors.length} 项非法层级参数`
    });
  }

  const policyReviews = Array.isArray(submission.contentPolicyReviews) ? submission.contentPolicyReviews : [];
  const unresolvedPolicyReviews = policyReviews.filter((r) => r && r.resolvedByAgent !== true);
  if (unresolvedPolicyReviews.length > 0) {
    errors.push({
      code: 'CONTENT_POLICY_REVIEWS_UNRESOLVED',
      message: `尚有 ${unresolvedPolicyReviews.length} 条 contentPolicyReviews 未由 Agent 逐条消解 (resolvedByAgent !== true)`
    });
  }

  if (meta.mechanicalDigest && (policyReviews.length > 0 || meta.hasMechanicalConflicts === true)) {
    const currentDigest = computeClassificationStructureDigest(submission.sections, submission.unifiedNodes);
    if (currentDigest === meta.mechanicalDigest) {
      errors.push({
        code: 'CONTEXT2_RUBBER_STAMP_DETECTED',
        message: '检测到对存在冲突的机械预处理包原样照抄盖章（内容/层级与机械预处理完全一致），禁止直接流入编辑器！请由 Agent 实质性审校并修正后再回传。'
      });
    }
  }

  if (meta.sectionDigests && typeof meta.sectionDigests === 'object') {
    const redSections = new Set(
      policyReviews
        .filter((r) => r && r.severity === 'RED_WARNING' && r.sectionNumber !== undefined)
        .map((r) => String(r.sectionNumber))
    );
    for (const secKey of redSections) {
      const origSecDigest = meta.sectionDigests[secKey];
      if (!origSecDigest) continue;
      const secOnly = submission.sections?.[secKey] ? { [secKey]: submission.sections[secKey] } : {};
      const uniOnly = submission.unifiedNodes?.[secKey] ? { [secKey]: submission.unifiedNodes[secKey] } : {};
      const curSecDigest = computeClassificationStructureDigest(secOnly, uniOnly);
      if (curSecDigest === origSecDigest) {
        errors.push({
          code: 'CONTEXT2_RED_WARNING_NO_STRUCTURAL_ACTION',
          message: `第 ${secKey} 节存在 RED_WARNING 标红告警，但 Agent 仅修改了状态标记而未对该节做任何实质性结构/内容修正，禁止放行！`
        });
        continue;
      }
      const origSkeletonDigest = meta.sectionSkeletonDigests?.[secKey];
      const secStructuralReds = policyReviews.filter(
        (r) => r && String(r.sectionNumber) === secKey && r.severity === 'RED_WARNING' && STRUCTURAL_RED_WARNING_ISSUES.has(String(r.issue || ''))
      );
      if (origSkeletonDigest && secStructuralReds.length > 0) {
        const curSkeletonDigest = computeStructuralSkeletonDigest(secOnly, uniOnly);
        const allExplicitlyJustified = secStructuralReds.every(
          (r) => typeof r.structuralAuditResolution === 'string' && r.structuralAuditResolution.trim().length >= 6
        );
        if (curSkeletonDigest === origSkeletonDigest && !allExplicitlyJustified) {
          errors.push({
            code: 'CONTEXT2_RED_WARNING_PUNCTUATION_ONLY_BYPASS',
            message: `AWAITING_CALLER_COGNITIVE_ACTION: 第 ${secKey} 节存在 ${secStructuralReds.length} 条结构性 RED_WARNING（如多键值挤行/双同级标签粘连），但仅检测到标点/空格替换而无任何结构拆分或重组，禁止敷衍绕过！`
          });
        }
      }
    }
  }

  const l1ReceiptCheck = verifyL1GuidanceReceipt({ submission });
  if (l1ReceiptCheck.enforced && !l1ReceiptCheck.ok) {
    errors.push(...l1ReceiptCheck.errors);
  }

  return {
    passed: errors.length === 0,
    submissionMode,
    totalItems,
    confirmedCount,
    unconfirmedItems,
    unresolvedPolicyReviews,
    hierarchyErrors,
    l1ReceiptEnforced: l1ReceiptCheck.enforced,
    errors,
    resolvedClassification: submission.sections || submission,
    resolvedUnifiedNodes: submission.unifiedNodes || null,
    verifiedAt: new Date().toISOString()
  };
}
