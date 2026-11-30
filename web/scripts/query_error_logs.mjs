/**
 * query_error_logs.mjs
 *
 * 运行报错日志治理排查与状态流转 CLI
 * 用法:
 *   node web/scripts/query_error_logs.mjs --top
 *   node web/scripts/query_error_logs.mjs --open
 *   node web/scripts/query_error_logs.mjs --regressions
 *   node web/scripts/query_error_logs.mjs --model=PA-4840
 *   node web/scripts/query_error_logs.mjs --report=PA-4840
 *   node web/scripts/query_error_logs.mjs --mark-false-positive=<SIG> --reason="合法白名单豁免"
 *   node web/scripts/query_error_logs.mjs --mark-resolved=<SIG> --note="已修复"
 *   node web/scripts/query_error_logs.mjs --self-test
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import {
  captureStructuredError,
  markSignatureStatus,
  queryErrorDiagnostics,
  formatBlockedDiagnosticReport
} from '../src/error-governance.js';
import { closeUserExecDb } from '../src/user-exec-db.js';

function runSelfTest() {
  const tmpDb = path.join(os.tmpdir(), `msds_err_gov_test_${Date.now()}.db`);
  try {
    // 1. 跨型号相同根因自动聚合 (REQ-2 & REQ-3)
    const r1 = captureStructuredError({
      modelCode: 'PA-4840',
      phase: 'STAGE_06_AUDIT',
      message: '[STAGE-06 FATAL] 防复发机械硬门禁未通过: P5_S8_OEL_WIDTH: PA-4840 8.2 列宽不一致',
      customDbPath: tmpDb
    });
    const r2 = captureStructuredError({
      modelCode: 'PA-4910',
      phase: 'STAGE_06_AUDIT',
      message: '[STAGE-06 FATAL] 防复发机械硬门禁未通过: P5_S8_OEL_WIDTH: PA-4910 8.2 列宽不一致',
      customDbPath: tmpDb
    });
    assert.equal(r1.errorSignature, r2.errorSignature, '跨型号相同根因应生成相同指纹');
    assert.equal(r2.occurrenceCount, 2, '重复发生应累加 occurrenceCount');
    assert.deepEqual(r2.affectedModels, ['PA-4840', 'PA-4910']);
    assert.equal(r2.taxonomyCode, 'ERR-CLS-003');

    // 2. 标记 RESOLVED 后再次触发应告警 REGRESSION (REQ-3)
    assert.equal(markSignatureStatus(r1.errorSignature, { status: 'RESOLVED', note: '已修 S8.2 列宽' }, tmpDb), true);
    const r3 = captureStructuredError({
      modelCode: 'PA-4911',
      phase: 'STAGE_06_AUDIT',
      message: '[STAGE-06 FATAL] 防复发机械硬门禁未通过: P5_S8_OEL_WIDTH: PA-4911 8.2 列宽不一致',
      customDbPath: tmpDb
    });
    assert.equal(r3.isRegression, true, '已解决指纹复发必须标记 isRegression=true');

    // 3. 标记 FALSE_POSITIVE 后不再计为真缺陷阻塞 (REQ-5)
    const fp1 = captureStructuredError({
      modelCode: 'EC-1804',
      phase: 'STAGE_06_AUDIT',
      message: 'Section 1.1 留空告警',
      ruleId: 'INV-S1-01',
      customDbPath: tmpDb
    });
    assert.equal(markSignatureStatus(fp1.errorSignature, { status: 'FALSE_POSITIVE', reason: '法定 S1.1 留空规范' }, tmpDb), true);
    const fp2 = captureStructuredError({
      modelCode: 'EC-1805',
      phase: 'STAGE_06_AUDIT',
      message: 'Section 1.1 留空告警',
      ruleId: 'INV-S1-01',
      customDbPath: tmpDb
    });
    assert.equal(fp2.exemptedAsFalsePositive, true, '标记 FALSE_POSITIVE 后应自动豁免');

    // 4. 阻塞故障报告生成 (REQ-4 & EXT-1)
    const report = formatBlockedDiagnosticReport('PA-4911', tmpDb);
    assert.ok(report.includes('《生产阻塞详细故障报告》') && report.includes('ERR-CLS-003'));

    console.log('✅ [ERROR-GOVERNANCE SELF-TEST PASS] 跨型号指纹聚合、回归预警、误报豁免与阻塞报告 4/4 验证通过！');
  } finally {
    closeUserExecDb(tmpDb);
    for (const suffix of ['', '-wal', '-shm']) {
      if (fs.existsSync(tmpDb + suffix)) fs.unlinkSync(tmpDb + suffix);
    }
  }
}

const args = process.argv.slice(2);
if (args.includes('--self-test')) {
  runSelfTest();
  process.exit(0);
}

const getArg = (prefix) => args.find((a) => a.startsWith(prefix))?.slice(prefix.length) || null;
const fpSig = getArg('--mark-false-positive=');
const resSig = getArg('--mark-resolved=');
const reportModel = getArg('--report=');
const model = getArg('--model=');
const sig = getArg('--signature=');

if (fpSig) {
  const reason = getArg('--reason=') || '人工确认为合法规范/误报';
  const ok = markSignatureStatus(fpSig, { status: 'FALSE_POSITIVE', reason });
  console.log(ok ? `✅ 已将指纹 ${fpSig} 标记为 FALSE_POSITIVE (${reason})` : `❌ 未找到指纹 ${fpSig}`);
} else if (resSig) {
  const note = getArg('--note=') || '已根治修复';
  const ok = markSignatureStatus(resSig, { status: 'RESOLVED', note });
  console.log(ok ? `✅ 已将指纹 ${resSig} 标记为 RESOLVED (${note})` : `❌ 未找到指纹 ${resSig}`);
} else if (reportModel) {
  console.log(formatBlockedDiagnosticReport(reportModel));
} else if (model) {
  console.table(queryErrorDiagnostics({ modelCode: model }));
} else if (sig) {
  console.log(JSON.stringify(queryErrorDiagnostics({ signature: sig }), null, 2));
} else if (args.includes('--open')) {
  console.table(queryErrorDiagnostics({ mode: 'open' }));
} else if (args.includes('--regressions')) {
  console.table(queryErrorDiagnostics({ mode: 'regressions' }));
} else {
  console.table(queryErrorDiagnostics({ mode: 'top' }));
}
