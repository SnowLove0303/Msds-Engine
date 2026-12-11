import fs from 'node:fs';
import path from 'node:path';

/**
 * 通用错误诊断聚合、细化格式化与日志落盘工具 (L2 Pure Diagnostic Utility)
 * 严禁包含任何特定型号、企业、章节号或业务字面量硬编码。
 */

function trimPreview(val, maxLen = 160) {
  const s = String(val ?? '').replace(/\r?\n/g, ' ↵ ').trim();
  if (!s) return '(空)';
  return s.length > maxLen ? `${s.slice(0, maxLen)}…` : s;
}

/**
 * 从 Context 2 结构化校验结果中提取全量明细诊断条目
 * @param {object} context2
 * @returns {Array<object>}
 */
export function collectContext2Diagnostics(context2, options = {}) {
  const v = context2?.validation || {};
  if (v.isValid) return [];

  const diagnostics = [];
  const docId = context2?.modelCode || context2?.documentId || 'DOCUMENT';
  const targetLang = context2?.targetLanguage || context2?.language || 'en';
  const idLabel = options?.domainTerms?.identifierLabel || context2?.domainTerms?.identifierLabel || '强标识符';
  const transHint = `请在 ${docId}_context2_translations.json 中对应源文键修正或补全译文`;

  if ((v.emptySectionsCount || 0) > 0) {
    diagnostics.push({
      code: 'EMPTY_SECTIONS',
      stage: 'CONTEXT2_VALIDATION',
      target: 'global',
      sectionNumber: null,
      slotId: null,
      role: null,
      reason: `存在 ${v.emptySectionsCount} 个空白章节，无法通过完整性校验`,
      cnSource: '',
      currentValue: '',
      remedyHint: '核对 Context 1 识别结果与源文档章节映射，确保无空节遗漏'
    });
  }

  if ((v.totalItems || 0) <= 0) {
    diagnostics.push({
      code: 'EMPTY_CONTEXT2_ITEMS',
      stage: 'CONTEXT2_VALIDATION',
      target: 'global',
      sectionNumber: null,
      slotId: null,
      role: null,
      reason: 'Context 2 未包含任何有效条目 (totalItems=0)',
      cnSource: '',
      currentValue: '',
      remedyHint: '检查源文档识别输入是否有效'
    });
  }

  if (v.factFingerprintOk === false) {
    diagnostics.push({
      code: 'FACT_FINGERPRINT_MISMATCH',
      stage: 'CONTEXT2_VALIDATION',
      target: 'global',
      sectionNumber: null,
      slotId: null,
      role: null,
      reason: '源文档与 Context 2 核心事实指纹守恒校验未通过',
      cnSource: '',
      currentValue: '',
      remedyHint: `核查数值、${idLabel}或关键事实在 Context 2 治理过程中是否被意外修改或丢失`
    });
  }

  for (const u of (v.untranslatedItems || [])) {
    diagnostics.push({
      code: 'UNTRANSLATED',
      stage: 'CONTEXT2_VALIDATION',
      target: targetLang,
      sectionNumber: u.sectionNumber ?? null,
      slotId: u.slotId || (u.rowIndex != null ? `R${u.rowIndex}.${u.field || 'val'}` : null),
      role: u.role || null,
      reason: `存在未翻译或残留源语字符的字段 (${u.field || 'text'})`,
      cnSource: u.cnSource || '',
      currentValue: u.currentEn || '',
      remedyHint: transHint
    });
  }

  for (const m of (v.numericMismatches || [])) {
    diagnostics.push({
      code: 'NUMERIC_MISMATCH',
      stage: 'CONTEXT2_VALIDATION',
      target: targetLang,
      sectionNumber: m.sectionNumber ?? null,
      slotId: m.slotId || (m.rowIndex != null ? `R${m.rowIndex}.${m.field || 'val'}` : null),
      role: m.role || null,
      reason: `数值守恒异常：目标译文缺失源文数值 "${m.missingNumber || '?'}"`,
      cnSource: m.cnSource || '',
      currentValue: m.currentEn || '',
      remedyHint: `${transHint}，并确保数值 ${m.missingNumber || ''} 1:1 保留`
    });
  }

  for (const c of (v.casMismatches || [])) {
    diagnostics.push({
      code: 'CAS_MISMATCH',
      stage: 'CONTEXT2_VALIDATION',
      target: targetLang,
      sectionNumber: c.sectionNumber ?? null,
      slotId: c.slotId || (c.rowIndex != null ? `R${c.rowIndex}` : null),
      role: c.role || null,
      reason: c.message || c.reason || `${idLabel}守恒异常 (${c.missingCas || c.cas || '?'})`,
      cnSource: c.cnSource || '',
      currentValue: c.currentEn || '',
      remedyHint: `核对 Context 2 明细条目${idLabel}与源文完全一致`
    });
  }

  for (const fi of (v.fidelityIssues || [])) {
    diagnostics.push({
      code: fi.ruleId || fi.code || 'FIDELITY_ISSUE',
      stage: 'CONTEXT2_VALIDATION',
      target: targetLang,
      sectionNumber: fi.sectionNumber ?? null,
      slotId: fi.slotId || null,
      role: fi.role || null,
      reason: fi.message || fi.reason || fi.detail || `双语保真度规则未通过 (${fi.ruleId || 'UNKNOWN'})`,
      cnSource: fi.cnSource || '',
      currentValue: fi.currentEn ?? fi.currentValue ?? '',
      remedyHint: fi.remedyHint || transHint
    });
  }

  if (diagnostics.length === 0) {
    diagnostics.push({
      code: 'CONTEXT2_INVALID',
      stage: 'CONTEXT2_VALIDATION',
      target: 'global',
      sectionNumber: null,
      slotId: null,
      role: null,
      reason: 'Context 2 未通过前置校验 (validation.isValid=false)',
      cnSource: '',
      currentValue: '',
      remedyHint: '检查 Context 2 校验报告与翻译补丁'
    });
  }

  return diagnostics;
}

/**
 * 将捕获的运行时异常归一化为诊断条目数组
 * @param {Error|any} err
 * @param {object} meta
 * @returns {Array<object>}
 */
export function normalizeErrorDiagnostics(err, meta = {}) {
  if (Array.isArray(err?.diagnostics) && err.diagnostics.length > 0) {
    return err.diagnostics.map((d) => ({
      ...d,
      target: d.target && d.target !== 'global' ? d.target : (meta.target || d.target || 'global'),
      stage: d.stage || meta.stage || 'RUNTIME'
    }));
  }
  const msg = String(err?.message || err || 'Unknown error');
  const stage06RuleMatch = msg.match(/\[STAGE-06[^\]]*\][^:：]*[:：]\s*([A-Z][A-Z0-9_]{3,})(?::|\s|$)/);
  const codeMatch = msg.match(/^\[([A-Z0-9_:-]+)\]/);
  const resolvedCode = stage06RuleMatch
    ? stage06RuleMatch[1]
    : (codeMatch ? codeMatch[1] : (meta.code || 'PIPELINE_ERROR'));
  return [{
    code: resolvedCode,
    stage: meta.stage || 'TOPOLOGY_OR_EDITOR',
    target: meta.target || 'global',
    sectionNumber: meta.sectionNumber ?? null,
    slotId: meta.slotId ?? null,
    role: meta.role ?? null,
    reason: msg,
    cnSource: '',
    currentValue: '',
    remedyHint: meta.remedyHint || '查看具体报错与目标模板/输入数据'
  }];
}

/**
 * 将诊断列表格式化为终端与异常文本
 * @param {Array<object>} diagnostics
 * @param {object} options
 * @returns {string}
 */
export function formatDiagnosticsSummary(diagnostics = [], options = {}) {
  const maxItems = Number.isFinite(options.maxItems) ? options.maxItems : 30;
  const total = diagnostics.length;
  const shown = diagnostics.slice(0, maxItems);
  const lines = [];

  shown.forEach((d, idx) => {
    const locParts = [];
    if (d.target && d.target !== 'global') locParts.push(`目标=${d.target}`);
    if (d.sectionNumber != null) locParts.push(`Section ${d.sectionNumber}`);
    if (d.slotId) locParts.push(`槽位=${d.slotId}`);
    if (d.role) locParts.push(`角色=${d.role}`);
    const loc = locParts.length > 0 ? locParts.join(' | ') : '全局';

    lines.push(`  [${idx + 1}/${total}] [${d.code}] (${loc}) ${d.reason}`);
    if (d.cnSource) lines.push(`       源文: ${trimPreview(d.cnSource)}`);
    if (d.currentValue !== '' && d.currentValue !== undefined) {
      lines.push(`       当前: ${trimPreview(d.currentValue)}`);
    }
    if (d.remedyHint) lines.push(`       建议: ${d.remedyHint}`);
  });

  if (total > maxItems) {
    lines.push(`  ... 其余 ${total - maxItems} 项已全部写入诊断日志文件。`);
  }
  if (options.logPath) {
    lines.push(`  诊断日志: ${options.logPath}`);
  }
  return lines.join('\n');
}

/**
 * 将全量诊断条目写入目标目录的 <DOC_ID>_error_diagnostics.log
 * @param {string} targetDir
 * @param {string} docId
 * @param {Array<object>} diagnostics
 * @param {object} contextMeta
 * @returns {string|null}
 */
export function writeDiagnosticsLog(targetDir, docId, diagnostics = [], contextMeta = {}) {
  if (!targetDir || !Array.isArray(diagnostics) || diagnostics.length === 0) return null;
  fs.mkdirSync(targetDir, { recursive: true });
  const safeDocId = String(docId || 'DOCUMENT').replace(/[\\/:*?"<>|]/g, '_');
  const logPath = path.join(targetDir, `${safeDocId}_error_diagnostics.log`);

  const countsByCode = {};
  for (const d of diagnostics) {
    const k = d.code || 'UNKNOWN';
    countsByCode[k] = (countsByCode[k] || 0) + 1;
  }

  const headerLines = [
    '========================================================================',
    `MSDS-Engine 错误诊断全量汇总日志`,
    `时间: ${new Date().toISOString()}`,
    `文档标识: ${safeDocId}`,
    `错误总数: ${diagnostics.length}`,
    `分类统计: ${JSON.stringify(countsByCode)}`,
    ...(contextMeta.sourcePath ? [`源文件: ${contextMeta.sourcePath}`] : []),
    ...(contextMeta.stage ? [`阶段: ${contextMeta.stage}`] : []),
    '========================================================================',
    ''
  ];

  const body = formatDiagnosticsSummary(diagnostics, { maxItems: diagnostics.length });
  fs.writeFileSync(logPath, `${headerLines.join('\n')}${body}\n`, 'utf8');
  return logPath;
}
