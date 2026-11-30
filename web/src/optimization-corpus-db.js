/**
 * optimization-corpus-db.js
 *
 * MSDS 算法优化与黄金回归标本库 (Node-only SQLite 引擎，严禁引入浏览器端)
 * 独立库路径: web/data/msds_optimization_corpus.db
 *
 * 核心设计思想:
 * 1. 三层全链路快照: 原材料真实内容(Raw XML) -> 识别/Context 2 分类内容 -> 产出再识别与拓扑参数
 * 2. 分类驱动拓扑: 重点沉淀 Context 2 每节每行 role/gridType/indentDxa 分类明细
 * 3. 问题分类与报错编码体系 (Error Taxonomy) + 历史故障台账 (Defect Incidents)
 * 4. 已验收正确项冻结契约 (Frozen Contracts) + 跨版本回归门禁 (Regression Runs)
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DATA_DIR = path.resolve(__dirname, '../data');
export const CORPUS_DB_PATH = path.resolve(DATA_DIR, 'msds_optimization_corpus.db');

let corpusDb = null;

/**
 * 标准问题分类与报错编码字典 (Error Taxonomy Seed)
 */
export const DEFAULT_ERROR_TAXONOMY = [
  {
    error_code: 'ERR-CLS-001',
    category: 'CLASSIFICATION',
    stage: 'CONTEXT2_GOVERN',
    title: '源文行角色误分类 (父标题/子标签误判为说明行)',
    description: '例如 2.3 其他危险：无适用资料 被归类为 EXPLANATION 而非 PARENT_HEADER，导致缩进与加粗全错。',
    severity: 'HIGH'
  },
  {
    error_code: 'ERR-CLS-002',
    category: 'CLASSIFICATION',
    stage: 'CONTEXT2_GOVERN',
    title: 'Section 11 双范式误判 (单物质端点误压为多组分通栏)',
    description: '例如 PA-4840 中 NOAEL:/染毒途径: 等子属性行被误计为物质名，导致本该 2_COL_KV 分列的 S11 崩成单一通栏。',
    severity: 'CRITICAL'
  },
  {
    error_code: 'ERR-CLS-003',
    category: 'CLASSIFICATION',
    stage: 'CONTEXT2_GOVERN',
    title: 'Section 8 嵌套 4 列 OEL 表未结构化拆解',
    description: '例如 PA-4910/4911 源文 8.2 控制参数下含 物质/标准来源/类型/数值 文本块，未被拆解为 TABLE_HEADER + OEL_ROW。',
    severity: 'HIGH'
  },
  {
    error_code: 'ERR-CLS-004',
    category: 'CLASSIFICATION',
    stage: 'CONTEXT2_GOVERN',
    title: 'Section 2 四级缩进层级分类偏差 (L1/L2/L3 错位)',
    description: '例如 Label elements: None 与物理化学危险/健康危害/环境危害在引擎与审计间的 L1/L2 归类不一致。',
    severity: 'HIGH'
  },
  {
    error_code: 'ERR-CLS-005',
    category: 'CLASSIFICATION',
    stage: 'CONTEXT2_GOVERN',
    title: 'vMerge 跨行续写文本未合并入 Col 1 值格',
    description: '例如 PU-202C S11/S12 跨行续写被当成独立 EXPLANATION 行，未合并进上一条 SEQ_LABEL 的右值。',
    severity: 'HIGH'
  },
  {
    error_code: 'ERR-SYM-001',
    category: 'NORMALIZATION',
    stage: 'CONTEXT2_GOVERN',
    title: '源文拼写笔误或符号未归一化',
    description: '例如 CHS危险性类别 未纠正为 GHS、PU-202C 被摄氏度正则误转为 PU-202 °C、英文残留全角逗号或 >=。',
    severity: 'MEDIUM'
  },
  {
    error_code: 'ERR-TOPO-001',
    category: 'TOPOLOGY',
    stage: 'TOPOLOGY_RENDER',
    title: '表格列宽/行高/加粗投影偏差',
    description: '例如 S8.2 OEL 4 列表格列宽不均导致 丙二醇甲醚 行折行撑高、或 OEL_ROW 数据格残留加粗 <w:b/>。',
    severity: 'MEDIUM'
  },
  {
    error_code: 'ERR-AUD-001',
    category: 'AUDIT_SYNC',
    stage: 'AUDIT_GATE',
    title: '审计算法与生成引擎同义变体口径不一致 (假阳性误报)',
    description: '例如引擎已支持 标准来源/Source/8.2 控制参数/成盐豁免，但审计脚本正则仍按旧写法拦截。',
    severity: 'HIGH'
  }
];

export function getCorpusDb(dbPath = CORPUS_DB_PATH) {
  if (!corpusDb || dbPath !== CORPUS_DB_PATH) {
    const dir = path.dirname(dbPath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const db = new DatabaseSync(dbPath);
    initCorpusTables(db);
    if (dbPath === CORPUS_DB_PATH) {
      corpusDb = db;
    }
    return db;
  }
  return corpusDb;
}

export function initCorpusTables(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS specimens (
      model_code TEXT PRIMARY KEY,
      category_code TEXT NOT NULL,
      source_path TEXT NOT NULL,
      cn_output_path TEXT DEFAULT '',
      en_output_path TEXT DEFAULT '',
      feature_tags_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'ACCEPTED',
      notes TEXT DEFAULT '',
      accepted_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS raw_source_snapshots (
      model_code TEXT PRIMARY KEY,
      source_sha256 TEXT NOT NULL,
      tables_count INTEGER NOT NULL DEFAULT 0,
      sections_raw_json TEXT NOT NULL,
      captured_at INTEGER NOT NULL,
      FOREIGN KEY (model_code) REFERENCES specimens(model_code) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS recognition_snapshots (
      model_code TEXT PRIMARY KEY,
      is_hazardous INTEGER DEFAULT 0,
      context1_summary_json TEXT NOT NULL,
      context2_items_json TEXT NOT NULL,
      s2_classification_json TEXT NOT NULL DEFAULT '[]',
      s8_classification_json TEXT NOT NULL DEFAULT '[]',
      s11_classification_json TEXT NOT NULL DEFAULT '[]',
      captured_at INTEGER NOT NULL,
      FOREIGN KEY (model_code) REFERENCES specimens(model_code) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS output_topology_snapshots (
      id TEXT PRIMARY KEY,
      model_code TEXT NOT NULL,
      variant TEXT NOT NULL,
      output_sha256 TEXT NOT NULL,
      tables_count INTEGER NOT NULL DEFAULT 0,
      section_metrics_json TEXT NOT NULL,
      topology_params_json TEXT NOT NULL,
      captured_at INTEGER NOT NULL,
      FOREIGN KEY (model_code) REFERENCES specimens(model_code) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS error_taxonomy (
      error_code TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      stage TEXT NOT NULL,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'HIGH',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS frozen_contracts (
      contract_id TEXT PRIMARY KEY,
      model_code TEXT NOT NULL,
      section_number INTEGER NOT NULL,
      rule_key TEXT NOT NULL,
      assertion_type TEXT NOT NULL,
      expected_json TEXT NOT NULL,
      reason TEXT NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (model_code) REFERENCES specimens(model_code) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS defect_incidents (
      incident_id TEXT PRIMARY KEY,
      model_code TEXT NOT NULL,
      error_code TEXT NOT NULL,
      section_number INTEGER DEFAULT 0,
      symptom TEXT NOT NULL,
      root_cause TEXT NOT NULL,
      fix_ref TEXT DEFAULT '',
      regression_contract_id TEXT DEFAULT '',
      created_at INTEGER NOT NULL,
      FOREIGN KEY (error_code) REFERENCES error_taxonomy(error_code)
    );

    CREATE TABLE IF NOT EXISTS canonical_variant_rules (
      rule_id TEXT PRIMARY KEY,
      section_number INTEGER NOT NULL,
      rule_group TEXT NOT NULL,
      canonical_value TEXT NOT NULL,
      variants_json TEXT NOT NULL,
      description TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS regression_runs (
      run_id TEXT PRIMARY KEY,
      total_specimens INTEGER NOT NULL,
      passed_count INTEGER NOT NULL,
      failed_count INTEGER NOT NULL,
      details_json TEXT NOT NULL,
      ran_at INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_specimens_cat ON specimens(category_code);
    CREATE INDEX IF NOT EXISTS idx_out_topo_model ON output_topology_snapshots(model_code);
    CREATE INDEX IF NOT EXISTS idx_contracts_model ON frozen_contracts(model_code);
    CREATE INDEX IF NOT EXISTS idx_incidents_code ON defect_incidents(error_code);
  `);

  const now = Date.now();
  const stmt = db.prepare(`
    INSERT INTO error_taxonomy (error_code, category, stage, title, description, severity, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(error_code) DO UPDATE SET
      category = excluded.category,
      stage = excluded.stage,
      title = excluded.title,
      description = excluded.description,
      severity = excluded.severity,
      updated_at = excluded.updated_at
  `);
  for (const item of DEFAULT_ERROR_TAXONOMY) {
    stmt.run(item.error_code, item.category, item.stage, item.title, item.description, item.severity, now);
  }
}

export function upsertSpecimen(db, specimen) {
  const now = specimen.accepted_at || Date.now();
  db.prepare(`
    INSERT INTO specimens (model_code, category_code, source_path, cn_output_path, en_output_path, feature_tags_json, status, notes, accepted_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(model_code) DO UPDATE SET
      category_code = excluded.category_code,
      source_path = excluded.source_path,
      cn_output_path = excluded.cn_output_path,
      en_output_path = excluded.en_output_path,
      feature_tags_json = excluded.feature_tags_json,
      status = excluded.status,
      notes = excluded.notes,
      accepted_at = excluded.accepted_at
  `).run(
    specimen.model_code,
    specimen.category_code,
    specimen.source_path,
    specimen.cn_output_path || '',
    specimen.en_output_path || '',
    JSON.stringify(specimen.feature_tags || []),
    specimen.status || 'ACCEPTED',
    specimen.notes || '',
    now
  );
}

export function saveRawSourceSnapshot(db, { model_code, source_sha256, tables_count, sections_raw }) {
  db.prepare(`
    INSERT INTO raw_source_snapshots (model_code, source_sha256, tables_count, sections_raw_json, captured_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(model_code) DO UPDATE SET
      source_sha256 = excluded.source_sha256,
      tables_count = excluded.tables_count,
      sections_raw_json = excluded.sections_raw_json,
      captured_at = excluded.captured_at
  `).run(model_code, source_sha256, tables_count, JSON.stringify(sections_raw), Date.now());
}

export function saveRecognitionSnapshot(db, {
  model_code,
  is_hazardous,
  context1_summary,
  context2_items,
  s2_classification,
  s8_classification,
  s11_classification
}) {
  db.prepare(`
    INSERT INTO recognition_snapshots (
      model_code, is_hazardous, context1_summary_json, context2_items_json,
      s2_classification_json, s8_classification_json, s11_classification_json, captured_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(model_code) DO UPDATE SET
      is_hazardous = excluded.is_hazardous,
      context1_summary_json = excluded.context1_summary_json,
      context2_items_json = excluded.context2_items_json,
      s2_classification_json = excluded.s2_classification_json,
      s8_classification_json = excluded.s8_classification_json,
      s11_classification_json = excluded.s11_classification_json,
      captured_at = excluded.captured_at
  `).run(
    model_code,
    is_hazardous ? 1 : 0,
    JSON.stringify(context1_summary),
    JSON.stringify(context2_items),
    JSON.stringify(s2_classification || []),
    JSON.stringify(s8_classification || []),
    JSON.stringify(s11_classification || []),
    Date.now()
  );
}

export function saveOutputTopologySnapshot(db, {
  model_code,
  variant,
  output_sha256,
  tables_count,
  section_metrics,
  topology_params
}) {
  const id = `${model_code}:${variant}`;
  db.prepare(`
    INSERT INTO output_topology_snapshots (
      id, model_code, variant, output_sha256, tables_count, section_metrics_json, topology_params_json, captured_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      output_sha256 = excluded.output_sha256,
      tables_count = excluded.tables_count,
      section_metrics_json = excluded.section_metrics_json,
      topology_params_json = excluded.topology_params_json,
      captured_at = excluded.captured_at
  `).run(
    id,
    model_code,
    variant,
    output_sha256,
    tables_count,
    JSON.stringify(section_metrics),
    JSON.stringify(topology_params),
    Date.now()
  );
}

export function upsertFrozenContract(db, contract) {
  db.prepare(`
    INSERT INTO frozen_contracts (
      contract_id, model_code, section_number, rule_key, assertion_type, expected_json, reason, is_active, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(contract_id) DO UPDATE SET
      section_number = excluded.section_number,
      rule_key = excluded.rule_key,
      assertion_type = excluded.assertion_type,
      expected_json = excluded.expected_json,
      reason = excluded.reason,
      is_active = excluded.is_active
  `).run(
    contract.contract_id,
    contract.model_code,
    contract.section_number,
    contract.rule_key,
    contract.assertion_type,
    JSON.stringify(contract.expected),
    contract.reason,
    contract.is_active === undefined ? 1 : (contract.is_active ? 1 : 0),
    Date.now()
  );
}

export function upsertDefectIncident(db, inc) {
  db.prepare(`
    INSERT INTO defect_incidents (
      incident_id, model_code, error_code, section_number, symptom, root_cause, fix_ref, regression_contract_id, created_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(incident_id) DO UPDATE SET
      error_code = excluded.error_code,
      section_number = excluded.section_number,
      symptom = excluded.symptom,
      root_cause = excluded.root_cause,
      fix_ref = excluded.fix_ref,
      regression_contract_id = excluded.regression_contract_id
  `).run(
    inc.incident_id,
    inc.model_code,
    inc.error_code,
    inc.section_number || 0,
    inc.symptom,
    inc.root_cause,
    inc.fix_ref || '',
    inc.regression_contract_id || '',
    Date.now()
  );
}

export function upsertCanonicalVariantRule(db, rule) {
  db.prepare(`
    INSERT INTO canonical_variant_rules (
      rule_id, section_number, rule_group, canonical_value, variants_json, description, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(rule_id) DO UPDATE SET
      section_number = excluded.section_number,
      rule_group = excluded.rule_group,
      canonical_value = excluded.canonical_value,
      variants_json = excluded.variants_json,
      description = excluded.description,
      updated_at = excluded.updated_at
  `).run(
    rule.rule_id,
    rule.section_number,
    rule.rule_group,
    rule.canonical_value,
    JSON.stringify(rule.variants || []),
    rule.description,
    Date.now()
  );
}

export function recordRegressionRun(db, { run_id, total_specimens, passed_count, failed_count, details }) {
  db.prepare(`
    INSERT INTO regression_runs (run_id, total_specimens, passed_count, failed_count, details_json, ran_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(run_id, total_specimens, passed_count, failed_count, JSON.stringify(details), Date.now());
}
