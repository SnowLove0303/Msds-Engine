import crypto from 'node:crypto';
import path from 'node:path';
import {
  getUserExecDb,
  createExecutionRun,
  recordWorkflowError,
  finishExecutionRun
} from './user-exec-db.js';
import { DEFAULT_ERROR_TAXONOMY } from './optimization-corpus-db.js';

const TAXONOMY_MAP = new Map(DEFAULT_ERROR_TAXONOMY.map((t) => [t.error_code, t]));

const EXTRA_TAXONOMY = new Map([
  ['ERR-GATE-CONTEXT2', { error_code: 'ERR-GATE-CONTEXT2', category: 'GATE_HOLD', stage: 'CONTEXT2_GATE', title: '等待 Agent 逐行校对 Context 2 门禁', severity: 'INFO' }],
  ['ERR-ENV-WPS', { error_code: 'ERR-ENV-WPS', category: 'ENVIRONMENT', stage: 'PDF_EXPORT', title: 'Windows COM / WPS PDF 转换环境阻塞', severity: 'HIGH' }],
  ['ERR-AUDIT-P5P6', { error_code: 'ERR-AUDIT-P5P6', category: 'AUDIT_GATE', stage: 'STAGE_06_AUDIT', title: '防复发机械硬门禁 (P5/P6) 未通过', severity: 'HIGH' }],
  ['ERR-AUDIT-BILAYER', { error_code: 'ERR-AUDIT-BILAYER', category: 'AUDIT_GATE', stage: 'STAGE_06_AUDIT', title: '双极双层全景深度审计未通过', severity: 'HIGH' }],
  ['ERR-AUDIT-BILINGUAL', { error_code: 'ERR-AUDIT-BILINGUAL', category: 'AUDIT_GATE', stage: 'STAGE_06_AUDIT', title: '16 章节中英文双向物理对账未通过', severity: 'HIGH' }],
  ['ERR-AUDIT-MASTER', { error_code: 'ERR-AUDIT-MASTER', category: 'AUDIT_GATE', stage: 'STAGE_06_AUDIT', title: '主机械审计门禁未通过', severity: 'HIGH' }],
  ['ERR-RUNTIME-UNKNOWN', { error_code: 'ERR-RUNTIME-UNKNOWN', category: 'RUNTIME', stage: 'UNKNOWN', title: '未分类运行时异常', severity: 'HIGH' }]
]);

export function getTaxonomyMeta(code) {
  return TAXONOMY_MAP.get(code) || EXTRA_TAXONOMY.get(code) || EXTRA_TAXONOMY.get('ERR-RUNTIME-UNKNOWN');
}

export function ensureErrorGovernanceSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS error_signatures (
      error_signature TEXT PRIMARY KEY,
      taxonomy_code TEXT NOT NULL,
      phase TEXT NOT NULL,
      rule_id TEXT DEFAULT '',
      normalized_pattern TEXT NOT NULL,
      occurrence_count INTEGER NOT NULL DEFAULT 1,
      affected_models_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'OPEN',
      false_positive_reason TEXT DEFAULT '',
      resolution_note TEXT DEFAULT '',
      first_seen_at TEXT NOT NULL,
      last_seen_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS error_occurrences (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      error_signature TEXT NOT NULL,
      run_id TEXT DEFAULT '',
      model_code TEXT DEFAULT '',
      phase TEXT NOT NULL,
      taxonomy_code TEXT NOT NULL,
      raw_message TEXT NOT NULL,
      context_snapshot_json TEXT DEFAULT '{}',
      is_regression INTEGER NOT NULL DEFAULT 0,
      exempted_as_false_positive INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_err_occ_sig ON error_occurrences(error_signature);
    CREATE INDEX IF NOT EXISTS idx_err_occ_model ON error_occurrences(model_code);
  `);
}

export function classifyError({ phase = 'UNKNOWN', message = '', ruleId = '' } = {}) {
  const msg = String(message || '');
  const rid = String(ruleId || '');
  const combined = `${phase} ${rid} ${msg}`;

  if (/CONTEXT2_AGENT_APPROVAL_REQUIRED/i.test(combined)) {
    return { taxonomyCode: 'ERR-GATE-CONTEXT2', ruleId: rid || 'CONTEXT2_GATE' };
  }
  if (/WPS|COM|ConvertToPdf|soffice|pdf-converter/i.test(combined) && /STAGE-05|PDF|转换/i.test(combined)) {
    return { taxonomyCode: 'ERR-ENV-WPS', ruleId: rid || 'PDF_COM_EXPORT' };
  }
  if (/P5_S2_|GHS|Label elements|象形图|四级缩进/i.test(combined)) {
    return { taxonomyCode: 'ERR-CLS-004', ruleId: rid || extractRuleId(msg) || 'S2_CLASSIFICATION' };
  }
  if (/S11|11\.|NOAEL|2_COL_KV|双范式/i.test(combined)) {
    return { taxonomyCode: 'ERR-CLS-002', ruleId: rid || extractRuleId(msg) || 'S11_CLASSIFICATION' };
  }
  if (/S8|8\.2|OEL|接触限值|控制参数/i.test(combined)) {
    return { taxonomyCode: 'ERR-CLS-003', ruleId: rid || extractRuleId(msg) || 'S8_OEL_SPLIT' };
  }
  if (/EXPLANATION|PARENT_HEADER|2\.3\s*其他危险/i.test(combined)) {
    return { taxonomyCode: 'ERR-CLS-001', ruleId: rid || extractRuleId(msg) || 'ROLE_CLASSIFICATION' };
  }
  if (/vMerge|跨行续写/i.test(combined)) {
    return { taxonomyCode: 'ERR-CLS-005', ruleId: rid || extractRuleId(msg) || 'VMERGE_CONTINUATION' };
  }
  if (/CHS|°C|℃|mPa\.s|标点|符号/i.test(combined)) {
    return { taxonomyCode: 'ERR-SYM-001', ruleId: rid || extractRuleId(msg) || 'SYMBOL_NORMALIZATION' };
  }
  if (/列宽|行高|dxa|TYPOGRAPHY|GLOBAL_ROLE|trHeight|vAlign/i.test(combined)) {
    return { taxonomyCode: 'ERR-TOPO-001', ruleId: rid || extractRuleId(msg) || 'TOPOLOGY_LAYOUT' };
  }
  if (/16 章节双语|audit16Sections|bilingual/i.test(combined)) {
    return { taxonomyCode: 'ERR-AUDIT-BILINGUAL', ruleId: rid || extractRuleId(msg) || 'AUDIT_BILINGUAL' };
  }
  if (/双极双层|bilayer/i.test(combined)) {
    return { taxonomyCode: 'ERR-AUDIT-BILAYER', ruleId: rid || extractRuleId(msg) || 'AUDIT_BILAYER' };
  }
  if (/防复发机械硬门禁|P5_|P6_/i.test(combined)) {
    return { taxonomyCode: 'ERR-AUDIT-P5P6', ruleId: rid || extractRuleId(msg) || 'AUDIT_P5P6' };
  }
  if (/masterAudit|主审计/i.test(combined)) {
    return { taxonomyCode: 'ERR-AUDIT-MASTER', ruleId: rid || extractRuleId(msg) || 'AUDIT_MASTER' };
  }
  return { taxonomyCode: 'ERR-RUNTIME-UNKNOWN', ruleId: rid || extractRuleId(msg) || 'RUNTIME' };
}

function extractRuleId(msg) {
  const m = String(msg || '').match(/\b(P[56]_[A-Z0-9_]+|G-\d{2}|INV-[A-Z0-9-]+)\b/);
  return m ? m[1] : '';
}

export function normalizeErrorPattern(message) {
  return String(message || '')
    .replace(/[A-Za-z]:\\[^\s|;"']+/g, '<PATH>')
    .replace(/\/(?:[^\s|;"'/]+\/)+[^\s|;"']+/g, '<PATH>')
    .replace(/\b[A-Z]{2,4}-\d{3,5}[A-Z0-9-]*\b/gi, '<MODEL>')
    .replace(/\b\d+(\.\d+)?\s*(ms|s|bytes|dxa|pt)\b/gi, '<NUM>$2')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 180);
}

export function computeErrorSignature({ taxonomyCode, phase, ruleId, message }) {
  const normalizedPattern = normalizeErrorPattern(message);
  const seed = `${taxonomyCode}|${phase}|${ruleId}|${normalizedPattern}`;
  const errorSignature = crypto.createHash('sha256').update(seed).digest('hex').slice(0, 16);
  return { errorSignature, normalizedPattern };
}

export function captureStructuredError({
  modelCode = 'UNKNOWN',
  sourcePath = '',
  phase = 'UNKNOWN',
  message = '',
  stackTrace = '',
  ruleId = '',
  contextSnapshot = {},
  runId = null,
  customDbPath = null
} = {}) {
  const db = getUserExecDb(customDbPath);
  ensureErrorGovernanceSchema(db);

  const normModel = String(modelCode || 'UNKNOWN').toUpperCase();
  const { taxonomyCode, ruleId: resolvedRuleId } = classifyError({ phase, message, ruleId });
  const { errorSignature, normalizedPattern } = computeErrorSignature({
    taxonomyCode,
    phase,
    ruleId: resolvedRuleId,
    message
  });

  const ts = new Date().toISOString();
  let effectiveRunId = runId;
  if (!effectiveRunId) {
    effectiveRunId = createExecutionRun({
      userId: 'system_pipeline',
      displayName: 'Standard 7-Step Pipeline',
      actorType: 'agent',
      modelCode: normModel,
      sourcePath: String(sourcePath || ''),
      targetDir: '',
      mode: 'STANDARD_7_STEP'
    }, customDbPath);
  }

  recordWorkflowError({
    runId: effectiveRunId,
    phase,
    errorCode: `${taxonomyCode}:${errorSignature}`,
    message: String(message || ''),
    stackTrace: String(stackTrace || '')
  }, customDbPath);
  finishExecutionRun(effectiveRunId, {
    status: taxonomyCode === 'ERR-GATE-CONTEXT2' ? 'AWAITING_PROOFREAD' : 'FAILED',
    summary: { taxonomyCode, errorSignature, ruleId: resolvedRuleId }
  }, customDbPath);

  const existing = db.prepare(`SELECT * FROM error_signatures WHERE error_signature = ?`).get(errorSignature);
  let occurrenceCount = 1;
  let status = 'OPEN';
  let isRegression = false;
  let exemptedAsFalsePositive = false;
  let falsePositiveReason = '';
  let affectedModels = [normModel];

  if (!existing) {
    db.prepare(`
      INSERT INTO error_signatures (
        error_signature, taxonomy_code, phase, rule_id, normalized_pattern,
        occurrence_count, affected_models_json, status, first_seen_at, last_seen_at
      ) VALUES (?, ?, ?, ?, ?, 1, ?, 'OPEN', ?, ?)
    `).run(
      errorSignature,
      taxonomyCode,
      String(phase),
      resolvedRuleId,
      normalizedPattern,
      JSON.stringify(affectedModels),
      ts,
      ts
    );
  } else {
    occurrenceCount = Number(existing.occurrence_count || 0) + 1;
    status = existing.status || 'OPEN';
    falsePositiveReason = existing.false_positive_reason || '';
    isRegression = status === 'RESOLVED';
    exemptedAsFalsePositive = status === 'FALSE_POSITIVE';
    try {
      affectedModels = JSON.parse(existing.affected_models_json || '[]');
    } catch {
      affectedModels = [];
    }
    if (normModel && !affectedModels.includes(normModel)) {
      affectedModels.push(normModel);
    }
    db.prepare(`
      UPDATE error_signatures
      SET occurrence_count = ?, affected_models_json = ?, last_seen_at = ?
      WHERE error_signature = ?
    `).run(occurrenceCount, JSON.stringify(affectedModels), ts, errorSignature);
  }

  db.prepare(`
    INSERT INTO error_occurrences (
      error_signature, run_id, model_code, phase, taxonomy_code,
      raw_message, context_snapshot_json, is_regression, exempted_as_false_positive, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    errorSignature,
    effectiveRunId,
    normModel,
    String(phase),
    taxonomyCode,
    String(message || ''),
    JSON.stringify(contextSnapshot || {}),
    isRegression ? 1 : 0,
    exemptedAsFalsePositive ? 1 : 0,
    ts
  );

  return {
    runId: effectiveRunId,
    errorSignature,
    taxonomyCode,
    taxonomyTitle: getTaxonomyMeta(taxonomyCode).title,
    phase,
    ruleId: resolvedRuleId,
    normalizedPattern,
    occurrenceCount,
    status,
    isRegression,
    exemptedAsFalsePositive,
    falsePositiveReason,
    affectedModels
  };
}

export function markSignatureStatus(signature, { status = 'OPEN', reason = '', note = '' } = {}, customDbPath = null) {
  const db = getUserExecDb(customDbPath);
  ensureErrorGovernanceSchema(db);
  const allowed = new Set(['OPEN', 'DIAGNOSED', 'RESOLVED', 'FALSE_POSITIVE']);
  if (!allowed.has(status)) {
    throw new Error(`Invalid signature status: ${status}`);
  }
  const res = db.prepare(`
    UPDATE error_signatures
    SET status = ?,
        false_positive_reason = CASE WHEN ? != '' THEN ? ELSE false_positive_reason END,
        resolution_note = CASE WHEN ? != '' THEN ? ELSE resolution_note END,
        last_seen_at = ?
    WHERE error_signature = ?
  `).run(status, reason, reason, note, note, new Date().toISOString(), signature);
  return res.changes > 0;
}

export function queryErrorDiagnostics({ mode = 'top', modelCode = null, signature = null, limit = 20 } = {}, customDbPath = null) {
  const db = getUserExecDb(customDbPath);
  ensureErrorGovernanceSchema(db);

  if (signature) {
    const sigRow = db.prepare(`SELECT * FROM error_signatures WHERE error_signature = ?`).get(signature);
    const occurrences = db.prepare(`
      SELECT id, run_id, model_code, phase, taxonomy_code, raw_message, is_regression, exempted_as_false_positive, created_at
      FROM error_occurrences WHERE error_signature = ? ORDER BY id DESC LIMIT ?
    `).all(signature, limit);
    return { signature: sigRow || null, occurrences };
  }

  if (modelCode) {
    const norm = String(modelCode).toUpperCase();
    return db.prepare(`
      SELECT o.id, o.error_signature, o.model_code, o.phase, o.taxonomy_code, o.raw_message,
             o.is_regression, o.exempted_as_false_positive, o.created_at,
             s.occurrence_count, s.status
      FROM error_occurrences o
      LEFT JOIN error_signatures s ON o.error_signature = s.error_signature
      WHERE o.model_code = ?
      ORDER BY o.id DESC LIMIT ?
    `).all(norm, limit);
  }

  if (mode === 'open') {
    return db.prepare(`
      SELECT * FROM error_signatures WHERE status IN ('OPEN', 'DIAGNOSED')
      ORDER BY occurrence_count DESC, last_seen_at DESC LIMIT ?
    `).all(limit);
  }

  if (mode === 'regressions') {
    return db.prepare(`
      SELECT o.id, o.error_signature, o.model_code, o.phase, o.taxonomy_code, o.raw_message, o.created_at, s.resolution_note
      FROM error_occurrences o
      LEFT JOIN error_signatures s ON o.error_signature = s.error_signature
      WHERE o.is_regression = 1
      ORDER BY o.id DESC LIMIT ?
    `).all(limit);
  }

  return db.prepare(`
    SELECT * FROM error_signatures
    ORDER BY occurrence_count DESC, last_seen_at DESC LIMIT ?
  `).all(limit);
}

export function formatBlockedDiagnosticReport(modelCode, customDbPath = null) {
  const norm = String(modelCode || 'UNKNOWN').toUpperCase();
  const rows = queryErrorDiagnostics({ modelCode: norm, limit: 5 }, customDbPath);
  if (!Array.isArray(rows) || rows.length === 0) {
    return `# 《生产阻塞详细故障报告》 — ${norm}\n\n暂无该型号在 user_exec_logs.db 中的阻塞报错记录。`;
  }
  const latest = rows[0];
  const meta = getTaxonomyMeta(latest.taxonomy_code);
  return [
    `# 《生产阻塞详细故障报告》 — ${norm}`,
    ``,
    `- **① 基本信息**：型号 \`${norm}\` | 失败阶段 \`${latest.phase}\` | 发生时间 \`${latest.created_at}\``,
    `- **② 报错分类与指纹**：\`${latest.taxonomy_code}\`（${meta.title}）| 指纹 \`${latest.error_signature}\` | 累计跨型号频次 **${latest.occurrence_count || 1}** 次 | 当前状态 \`${latest.status || 'OPEN'}\``,
    `- **③ 回归 / 误报标识**：\`is_regression=${latest.is_regression}\` | \`exempted_as_false_positive=${latest.exempted_as_false_positive}\``,
    `- **④ 原始阻塞信息**：`,
    '```text',
    latest.raw_message,
    '```',
    `- **⑤ 冻结纪律提示**：严禁私自修改受保护底层对象；请呈报用户裁决是否解锁对应模块，或若为合法白名单项则执行 \`node web/scripts/query_error_logs.mjs --mark-false-positive=${latest.error_signature} --reason="..."\`。`
  ].join('\n');
}
