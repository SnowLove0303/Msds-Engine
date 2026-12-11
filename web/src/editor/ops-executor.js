import fs from 'node:fs';
import path from 'node:path';
import { loadDocx } from '../ooxml-io.js';
import { createWorkSession, createCheckpoint, rollbackSession } from './work-session.js';
import { executeFiveStepEditorPipeline } from './editor-pipeline.js';

export async function executeEditorOpsBatch(args = {}, { fileIo = fs } = {}) {
  const session = await createWorkSession(args.templateKey);
  if (args.userPolicy && typeof args.userPolicy === 'object') {
    session.userPolicy = { ...(session.userPolicy || {}), ...args.userPolicy };
  }
  const srcOpPath = args.sourceDocxPath
    || (args.operations || []).find((o) => o.options?.sourceDocxPath)?.options?.sourceDocxPath;
  if (srcOpPath && fileIo.existsSync(srcOpPath)) {
    try {
      session.sourceEngine = await loadDocx(fileIo.readFileSync(srcOpPath), path.basename(srcOpPath));
    } catch (err) {
      console.warn('[editor-ops-executor] Failed to preload sourceDocxPath:', srcOpPath, err?.message || err);
    }
  }
  const initialCheckpointId = `tx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  await createCheckpoint(session, initialCheckpointId);

  try {
    return await executeFiveStepEditorPipeline(session, {
      operations: args.operations || [],
      context2: args.context2 || null,
      outputPath: args.outputPath,
      typographyProfile: args.typographyProfile || null
    });
  } catch (err) {
    await rollbackSession(session, initialCheckpointId);
    if (args.outputPath && fileIo.existsSync(args.outputPath)) {
      try {
        fileIo.unlinkSync(args.outputPath);
      } catch (unlinkErr) {
        console.warn('[MCP Transaction Auto-Rollback] unlink failed:', unlinkErr?.message || unlinkErr);
      }
    }
    throw new Error(`[MCP Transaction Auto-Rollback] 操作执行异常已自动回滚并销毁半成品: ${err.message}`);
  }
}
