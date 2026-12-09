import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  saveUserErrorLog,
  listUserErrorLogs,
  getUserErrorLogById,
  closeUserConfigDb
} from '../src/user-config-db.js';
import {
  produceStandardDeliverables,
  registerOrchestratorL1Provider,
  isErrorLoggedToDb,
  getErrorDiagnosticsLogPath
} from '../src/production-orchestrator.js';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-errdb-'));
const tmpDbPath = path.join(tmpDir, 'test_user_config.db');
const tmpOutDir = path.join(tmpDir, 'out');

try {
  // 1. Direct L1 user_error_logs save / get / list
  const saved = saveUserErrorLog({
    docId: 'UNIT-ERR-01',
    stage: 'STAGE_06',
    primaryCode: 'STAGE-06 FATAL',
    errorCount: 2,
    summary: 'Sample failure summary',
    diagnostics: [{ code: 'ERR_A', reason: 'First' }, { code: 'ERR_B', reason: 'Second' }],
    logText: 'line1\nline2',
    logPath: '/tmp/UNIT-ERR-01_error_diagnostics.log',
    executionMode: 'docker-api'
  }, tmpDbPath);

  assert.ok(saved?.id, 'Saved error log must have id');
  const fetched = getUserErrorLogById(saved.id, tmpDbPath);
  assert.equal(fetched?.docId, 'UNIT-ERR-01');
  assert.equal(fetched?.diagnostics?.length, 2);

  const list = listUserErrorLogs({ docId: 'UNIT-ERR-01' }, tmpDbPath);
  assert.equal(list.length, 1);

  // 2. Orchestrator all-stage error capture writes .log AND persists to L1 DB via IoC
  registerOrchestratorL1Provider({
    saveUserErrorLog: (entry) => saveUserErrorLog(entry, tmpDbPath)
  });

  let caught = null;
  try {
    await produceStandardDeliverables({
      sourceFilePath: path.join(tmpDir, 'nonexistent_source.docx'),
      documentId: 'UNIT-STAGE1-FAIL',
      targetDir: tmpOutDir,
      confirmRequirements: true,
      prepareOnly: true,
      presets: ['none'],
      formats: ['docx'],
      languages: ['zh']
    });
  } catch (err) {
    caught = err;
  }

  assert.ok(caught, 'Missing sourceFilePath must throw');
  const diagLogPath = getErrorDiagnosticsLogPath(caught);
  assert.ok(diagLogPath && fs.existsSync(diagLogPath), 'All-stage error must write .log file');
  assert.equal(isErrorLoggedToDb(caught), true);

  const dbRows = listUserErrorLogs({ docId: 'UNIT-STAGE1-FAIL' }, tmpDbPath);
  assert.equal(dbRows.length, 1, 'Stage 1 failure must be persisted into user_error_logs');
  assert.match(dbRows[0].summary, /STAGE-01 FATAL/);

  console.log('✅ [TEST PASSED] All-Stage Error Log & User DB Persistence 100% passed!');
} finally {
  registerOrchestratorL1Provider(null);
  closeUserConfigDb(tmpDbPath);
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
