/**
 * query_optimization_corpus.mjs
 *
 * 查询 msds_optimization_corpus.db：
 * - 查看标本三层快照对比 (原材料真实内容 vs Context 2 分类 vs 产出拓扑参数)
 * - 查看错误分类码统计与历史故障台账
 */

import { getCorpusDb } from '../src/optimization-corpus-db.js';

const args = process.argv.slice(2);
const db = getCorpusDb();

const modelArg = args.find(a => a.startsWith('--model='))?.slice(8);

if (modelArg) {
  const sp = db.prepare(`SELECT * FROM specimens WHERE model_code = ?`).get(modelArg);
  const raw = db.prepare(`SELECT tables_count, source_sha256 FROM raw_source_snapshots WHERE model_code = ?`).get(modelArg);
  const rec = db.prepare(`SELECT is_hazardous, s2_classification_json, s8_classification_json, s11_classification_json FROM recognition_snapshots WHERE model_code = ?`).get(modelArg);
  const out = db.prepare(`SELECT variant, tables_count, section_metrics_json FROM output_topology_snapshots WHERE model_code = ?`).all(modelArg);
  const ctrs = db.prepare(`SELECT contract_id, section_number, rule_key, reason FROM frozen_contracts WHERE model_code = ?`).all(modelArg);
  console.log(JSON.stringify({ specimen: sp, raw, recognition: rec ? { is_hazardous: rec.is_hazardous, s2Count: JSON.parse(rec.s2_classification_json).length, s8Count: JSON.parse(rec.s8_classification_json).length, s11Count: JSON.parse(rec.s11_classification_json).length } : null, outputs: out, frozen_contracts: ctrs }, null, 2));
} else {
  const specimens = db.prepare(`SELECT model_code, category_code, feature_tags_json, status FROM specimens ORDER BY category_code, model_code`).all();
  const taxonomy = db.prepare(`SELECT error_code, category, title, severity FROM error_taxonomy ORDER BY error_code`).all();
  const incidents = db.prepare(`SELECT incident_id, model_code, error_code, section_number, symptom FROM defect_incidents ORDER BY incident_id`).all();
  console.log('=== 标本清单 ===');
  console.table(specimens);
  console.log('=== 问题分类与报错编码 ===');
  console.table(taxonomy);
  console.log('=== 历史故障台账 ===');
  console.table(incidents);
}
