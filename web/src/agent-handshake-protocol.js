/**
 * L2 纯通用 Agent-Pipeline 认知交接与 L1 正反例动态握手协议 (agent-handshake-protocol.js)
 *
 * 严格零硬编码原则（Browser & Node Shared，零 node:* 导入、零 DB/FS 直连、零业务字面量、零章节号）：
 *   1. computeL1GuidanceManifest: 对当前启用的 L1 正反例库、标签映射与治理策略动态计算确定性摘要；
 *      用户随时在 L1 数据库增删正反例，无需修改任何 L2 代码即可自动生效；
 *   2. buildStageAHandoffContract & formatStageAHandoffBanner: 生成 Axiom 98 显式认知交接契约
 *      (AWAITING_CALLER_COGNITIVE_ACTION)，一次性呈报分类文件、译文文件、标红冲突与 L1 正反例索引；
 *   3. verifyL1GuidanceReceipt: Stage B 准入前核验调用方是否签收了最新 L1 动态摘要，并对每条
 *      RED_WARNING 标红记录提供具体引用的正反例 ID 或不适用说明（向后兼容无 manifest 的历史夹具）。
 */

/**
 * 纯 JS 确定性双路 FNV-1a 64-bit 十六进制摘要（16 字符，Browser & Node 通用）
 */
export function stableHexDigest(input = '') {
  const str = String(input ?? '');
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < str.length; i++) {
    const c = str.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (c + (i & 0xff));
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0');
}

/**
 * 动态生成 L1 指导清单（正反例库 + 标签映射 + 策略键摘要）
 */
export function computeL1GuidanceManifest({
  classificationExamples = [],
  labelMappings = [],
  governancePolicy = null,
  governanceGuards = null
} = {}) {
  const examples = Array.isArray(classificationExamples) ? classificationExamples : [];
  const mappings = Array.isArray(labelMappings) ? labelMappings : [];

  const examplesIndex = examples
    .filter((ex) => ex && ex.enabled !== false && ex.enabled !== 0 && String(ex.id || '').trim())
    .map((ex) => ({
      id: String(ex.id).trim(),
      category: String(ex.category || 'general').trim(),
      sectionHint: String(ex.sectionHint ?? ex.section_hint ?? 'any').trim(),
      title: String(ex.title || ex.id).trim()
    }))
    .sort((a, b) => a.id.localeCompare(b.id));

  const resolvedGuards = governanceGuards || governancePolicy?.governanceGuards || null;

  const canonicalPayload = JSON.stringify({
    examples: examplesIndex.map((item) => {
      const raw = examples.find((e) => String(e?.id || '').trim() === item.id);
      return {
        ...item,
        ruleExplanation: String(raw?.ruleExplanation ?? raw?.rule_explanation ?? '').trim()
      };
    }),
    labelMappingsCount: mappings.length,
    policyKeys: governancePolicy && typeof governancePolicy === 'object'
      ? Object.keys(governancePolicy).sort()
      : [],
    ...(resolvedGuards?.unbackedRulingClaimPattern ? { unbackedRulingClaimPattern: resolvedGuards.unbackedRulingClaimPattern } : {})
  });

  return {
    digest: stableHexDigest(canonicalPayload),
    examplesCount: examplesIndex.length,
    labelMappingsCount: mappings.length,
    examplesIndex,
    ...(resolvedGuards?.unbackedRulingClaimPattern ? { unbackedRulingClaimPattern: resolvedGuards.unbackedRulingClaimPattern } : {}),
    ...(resolvedGuards?.maxOutlineDepth !== undefined ? { maxOutlineDepth: Number(resolvedGuards.maxOutlineDepth) } : {})
  };
}

/**
 * 构建 Stage A 显式认知交接状态契约 (Axiom 98: AWAITING_CALLER_COGNITIVE_ACTION)
 */
export function buildStageAHandoffContract({
  modelCode = 'DOCUMENT',
  sourceLanguage = 'zh',
  targetLanguages = ['zh', 'en'],
  paths = {},
  counts = {},
  l1Manifest = null,
  recentErrorLogs = []
} = {}) {
  const manifest = l1Manifest || computeL1GuidanceManifest();
  const recentErrorHints = (Array.isArray(recentErrorLogs) ? recentErrorLogs : [])
    .slice(0, 5)
    .map((e) => ({
      docId: String(e?.docId ?? e?.doc_id ?? '').trim(),
      stage: String(e?.stage || '').trim(),
      primaryCode: String(e?.primaryCode ?? e?.primary_code ?? 'UNKNOWN').trim(),
      errorCount: Number(e?.errorCount ?? e?.error_count ?? 1),
      summary: String(e?.summary || '').replace(/\s+/g, ' ').trim().slice(0, 120)
    }))
    .filter((e) => e.primaryCode);
  return {
    state: 'AWAITING_CALLER_COGNITIVE_ACTION',
    owner: 'CALLING_AGENT_YOU',
    forbiddenAction: 'RETRY_MECHANICAL_STEP_OR_BATCH_RUBBER_STAMP',
    modelCode,
    sourceLanguage,
    targetLanguages: Array.isArray(targetLanguages) ? targetLanguages : ['zh', 'en'],
    requiredFilesToReview: {
      context1JsonPath: paths.context1JsonPath || null,
      context1MdPath: paths.context1MdPath || null,
      reviewMdPath: paths.reviewMdPath || null,
      classificationJsonPath: paths.classificationJsonPath || null,
      translationsJsonPath: paths.translationsJsonPath || null
    },
    pendingCounts: {
      untranslatedCount: Number(counts.untranslatedCount || 0),
      redWarningCount: Number(counts.redWarningCount || 0),
      totalPolicyReviewCount: Number(counts.totalPolicyReviewCount || 0),
      factFingerprintOk: Boolean(counts.factFingerprintOk)
    },
    l1GuidanceManifest: manifest,
    recentErrorHints,
    requiredCognitiveReceiptSchema: {
      classificationMetaPath: '__review_meta__.l1GuidanceReceipt',
      fields: {
        acknowledgedDigest: manifest.digest,
        reviewedExampleIds: manifest.examplesIndex.map((e) => e.id)
      },
      perRedWarningFields: ['resolvedByAgent: true', 'appliedExampleId: "<L1_EXAMPLE_ID | NONE_APPLICABLE>"', 'resolutionRationale: "<concise reason>"']
    }
  };
}

/**
 * 将 Stage A 交接契约渲染为清晰的终端指令块
 */
export function formatStageAHandoffBanner(contract) {
  if (!contract || typeof contract !== 'object') return '';
  const f = contract.requiredFilesToReview || {};
  const c = contract.pendingCounts || {};
  const m = contract.l1GuidanceManifest || { digest: '', examplesCount: 0, labelMappingsCount: 0, examplesIndex: [] };
  const lines = [
    '============================================================',
    `⏸️  [GATE: ${contract.state}] (${contract.owner}) ${contract.modelCode} Context 1 & Context 2 已就绪！`,
    `   • 禁止动作: ${contract.forbiddenAction}（严禁跳过分类审校或脚本批量盖章）`,
    `   • 语种通道: sourceLanguage=${contract.sourceLanguage || 'zh'} | targetLanguages=${(contract.targetLanguages || ['zh', 'en']).join(',')} (${contract.sourceLanguage === 'en' ? 'EN→CN 双向治理' : 'CN→EN 标准治理'})`,
    `   • Context 1 (JSON): ${f.context1JsonPath || '-'}`,
    `   • Context 1 (1:1 MD): ${f.context1MdPath || '-'}`,
    `   • Context 2 校对视图 (MD): ${f.reviewMdPath || '-'}`,
    `   • Context 2 分类结构 (JSON · 必审): ${f.classificationJsonPath || '-'}`,
    `   • Context 2 译文补丁 (JSON · 必审): ${f.translationsJsonPath || '-'}`,
    `   • 待治理计数: 未译项=${c.untranslatedCount} | RED_WARNING 标红=${c.redWarningCount} | 全部策略告警=${c.totalPolicyReviewCount} | 指纹守恒=${c.factFingerprintOk}`,
    `   • L1 动态指导摘要 (l1GuidanceDigest): ${m.digest} (正反例=${m.examplesCount} 条 | 标签映射=${m.labelMappingsCount} 条)`
  ];
  if (Array.isArray(m.examplesIndex) && m.examplesIndex.length > 0) {
    lines.push('   • 当前 L1 正反例索引（治理前必须对照查阅并在 __review_meta__.l1GuidanceReceipt 签收）:');
    for (const ex of m.examplesIndex) {
      lines.push(`       - [${ex.id}] (${ex.category} / hint=${ex.sectionHint}) ${ex.title}`);
    }
  }
  const hints = Array.isArray(contract.recentErrorHints) ? contract.recentErrorHints : [];
  if (hints.length > 0) {
    lines.push('   • 历史报错日志库近期预警（来自 user_error_logs，治理时优先防踩坑）:');
    for (const h of hints) {
      lines.push(`       - [${h.primaryCode}] (${h.docId || 'global'} / ${h.stage} / x${h.errorCount}) ${h.summary}`);
    }
  }
  lines.push(
    `   • 下一步（强制）: Agent 亲自通读 Context 1 + L1 正反例库，同步完成 classification.json（写回 l1GuidanceReceipt 与逐条 RED_WARNING 处置凭证）与 translations.json 审校后，再执行 --approveContext2 --translations="${f.translationsJsonPath || ''}"！`,
    '============================================================'
  );
  return lines.join('\n');
}

/**
 * 核验 Stage B 提交的 Context 2 是否完成 L1 正反例动态握手与标红例证归因
 * 向后兼容：仅当 __review_meta__.l1GuidanceManifest.digest 存在时启用强校验
 */
export function verifyL1GuidanceReceipt({ submission = null } = {}) {
  const meta = submission?.__review_meta__ || {};
  const manifest = meta.l1GuidanceManifest;
  if (!manifest || !manifest.digest) {
    return { ok: true, enforced: false, errors: [] };
  }

  const errors = [];
  const expectedDigest = String(manifest.digest);
  const examplesIndex = Array.isArray(manifest.examplesIndex) ? manifest.examplesIndex : [];
  const validExampleIds = new Set(examplesIndex.map((e) => String(e?.id || '').trim()).filter(Boolean));

  const receipt = meta.l1GuidanceReceipt;
  if (!receipt || typeof receipt !== 'object' || String(receipt.acknowledgedDigest || '') !== expectedDigest) {
    errors.push({
      code: 'L1_GUIDANCE_RECEIPT_MISSING_OR_STALE',
      message: `AWAITING_CALLER_COGNITIVE_ACTION: __review_meta__.l1GuidanceReceipt.acknowledgedDigest 缺失或已过期（期望=${expectedDigest}），请先查阅本次 Stage A 绑定的 L1 正反例库并签收动态摘要！`
    });
  } else if (validExampleIds.size > 0) {
    const reviewedIds = Array.isArray(receipt.reviewedExampleIds)
      ? receipt.reviewedExampleIds.map((id) => String(id || '').trim()).filter(Boolean)
      : [];
    const unknownIds = reviewedIds.filter((id) => !validExampleIds.has(id));
    if (reviewedIds.length === 0 || unknownIds.length > 0) {
      errors.push({
        code: 'L1_EXAMPLES_REVIEW_RECEIPT_INVALID',
        message: `AWAITING_CALLER_COGNITIVE_ACTION: l1GuidanceReceipt.reviewedExampleIds 必须包含当前 L1 正反例库有效条目 ID（可选: ${Array.from(validExampleIds).join(', ')}）${unknownIds.length > 0 ? `，发现无效 ID: ${unknownIds.join(', ')}` : ''}`
      });
    }
  }

  const policyReviews = Array.isArray(submission?.contentPolicyReviews) ? submission.contentPolicyReviews : [];
  const redWarnings = policyReviews.filter((r) => r && r.severity === 'RED_WARNING');
  if (redWarnings.length > 0 && validExampleIds.size > 0) {
    const missingAttestation = [];
    for (let i = 0; i < redWarnings.length; i++) {
      const rw = redWarnings[i];
      const appliedId = String(rw.appliedExampleId || '').trim();
      const rationale = String(rw.resolutionRationale || rw.structuralAuditResolution || rw.resolution || '').trim();
      const isKnownEx = appliedId && validExampleIds.has(appliedId);
      const isExplicitNone = appliedId === 'NONE_APPLICABLE' && rationale.length >= 6;
      if (!isKnownEx && !isExplicitNone) {
        missingAttestation.push(`S${rw.sectionNumber ?? '?'}:${rw.issue || 'RED_WARNING'}#${i + 1}`);
      }
    }
    if (missingAttestation.length > 0) {
      errors.push({
        code: 'RED_WARNING_MISSING_L1_EXAMPLE_ATTESTATION',
        message: `AWAITING_CALLER_COGNITIVE_ACTION: 尚有 ${missingAttestation.length} 条 RED_WARNING 缺失 L1 正反例对照归因（需填写有效 appliedExampleId，或填 "NONE_APPLICABLE" 并附 >=6 字 resolutionRationale）：${missingAttestation.slice(0, 8).join(', ')}`
      });
    }
  }

  return {
    ok: errors.length === 0,
    enforced: true,
    errors
  };
}
