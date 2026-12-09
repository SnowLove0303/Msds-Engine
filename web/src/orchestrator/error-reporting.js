import fs from 'node:fs';
import path from 'node:path';
import { normalizeErrorDiagnostics, writeDiagnosticsLog } from '../error-diagnostics.js';
import { getOrchestratorL1Provider, ORCH_SRC_DIR } from './stage-gates.js';

const loggedPipelineErrors = new WeakSet();
const errorDiagnosticsPaths = new WeakMap();

export function isErrorLoggedToDb(err) {
  return Boolean(err && typeof err === 'object' && loggedPipelineErrors.has(err));
}

export function getErrorDiagnosticsLogPath(err) {
  if (!err || typeof err !== 'object') return null;
  return err.diagnosticsLogPath || errorDiagnosticsPaths.get(err) || null;
}

export async function persistPipelineErrorRecord(err, params = {}) {
  try {
    const docId = String(
      params.documentId
      || params.modelCode
      || (params.sourceFilePath ? path.basename(params.sourceFilePath, path.extname(params.sourceFilePath)) : 'PIPELINE')
    ).trim();
    const outDir = params.targetDir ? path.resolve(params.targetDir) : path.resolve(ORCH_SRC_DIR, '../../output', docId);
    const centralLogDir = path.resolve(ORCH_SRC_DIR, '../data/logs');
    const diagnostics = normalizeErrorDiagnostics(err, {
      stage: err?.stage || 'PIPELINE_EXECUTION',
      target: 'global'
    });
    const primaryCode = diagnostics[0]?.code || 'PIPELINE_ERROR';
    const logPath = err?.diagnosticsLogPath && fs.existsSync(err.diagnosticsLogPath)
      ? err.diagnosticsLogPath
      : writeDiagnosticsLog(outDir, docId, diagnostics, {
          sourcePath: params.sourceFilePath || '',
          stage: diagnostics[0]?.stage || 'PIPELINE_EXECUTION'
        });
    const centralLogPath = writeDiagnosticsLog(centralLogDir, docId, diagnostics, {
      sourcePath: params.sourceFilePath || '',
      stage: diagnostics[0]?.stage || 'PIPELINE_EXECUTION'
    });
    const logText = logPath && fs.existsSync(logPath)
      ? fs.readFileSync(logPath, 'utf8')
      : String(err?.message || err || '');

    const payload = {
      docId,
      stage: diagnostics[0]?.stage || 'PIPELINE_EXECUTION',
      primaryCode,
      errorCount: diagnostics.length,
      summary: String(err?.message || err || '').slice(0, 500),
      diagnostics,
      logText,
      logPath: logPath || centralLogPath || '',
      sourcePath: params.sourceFilePath || '',
      executionMode: params.apiBase ? 'docker-api' : 'local'
    };

    if (getOrchestratorL1Provider()?.saveUserErrorLog) {
      getOrchestratorL1Provider().saveUserErrorLog(payload);
    }
    if (params.apiBase && typeof fetch === 'function') {
      const base = String(params.apiBase).replace(/\/+$/, '');
      await fetch(`${base}/error-logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000)
      }).catch((netErr) => {
        console.warn('[production-orchestrator] remote error-log sync skipped:', netErr?.message || netErr);
      });
    }
    if (err && typeof err === 'object') {
      errorDiagnosticsPaths.set(err, getErrorDiagnosticsLogPath(err) || logPath || centralLogPath);
      loggedPipelineErrors.add(err);
    }
  } catch (persistErr) {
    console.warn('[production-orchestrator] persistPipelineErrorRecord warning:', persistErr?.message || persistErr);
  }
}

