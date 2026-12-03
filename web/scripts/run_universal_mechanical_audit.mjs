#!/usr/bin/env node

/**
 * 全量拓扑参数化通用机械审计 CLI 入口 (run_universal_mechanical_audit.mjs)
 *
 * 用法:
 *   node web/scripts/run_universal_mechanical_audit.mjs --targetDir="..." [--template="..."] [--model=DOCUMENT] [--source="..."] [--json]
 */

import fs from 'node:fs';
import path from 'node:path';
import {
  auditSourceContextCoverage,
  auditDocxFilesWithTopology,
  auditPdfDeliverables,
  generateUniversalAuditReport
} from '../src/universal-mechanical-audit.js';
import { recognizeTemplateTopology, buildTemplateProfile } from '../src/template-topology-recognizer.js';
import { recognizeSourceDocx } from '../src/msds-source-semantic-adapter.js';
import { buildStructuredContext2 } from '../src/context-governor.js';

function parseArgs() {
  const opts = { targetDir: null, template: null, model: 'DOCUMENT', source: null, json: false };
  for (const a of process.argv.slice(2)) {
    if (a === '--json') opts.json = true;
    else if (a.startsWith('--targetDir=')) opts.targetDir = a.slice(12).replace(/^["']|["']$/g, '');
    else if (a.startsWith('--template=')) opts.template = a.slice(11).replace(/^["']|["']$/g, '');
    else if (a.startsWith('--model=')) opts.model = a.slice(8).replace(/^["']|["']$/g, '');
    else if (a.startsWith('--source=')) opts.source = a.slice(9).replace(/^["']|["']$/g, '');
  }
  return opts;
}

async function main() {
  const opts = parseArgs();
  let targetTopology = null;
  if (opts.template && fs.existsSync(opts.template)) {
    const bp = await recognizeTemplateTopology(fs.readFileSync(opts.template), { templateName: path.basename(opts.template) });
    targetTopology = buildTemplateProfile(bp);
  }

  let context1 = null;
  let context2 = null;
  let sourceAudit = null;
  if (opts.source) {
    context1 = await recognizeSourceDocx(opts.source, path.basename(opts.source));
    if (opts.model) context1.modelCode = opts.model;
    context2 = buildStructuredContext2(context1);
    sourceAudit = auditSourceContextCoverage({ sourcePath: opts.source, context1, templateProfile: targetTopology });
  }

  const allFiles = opts.targetDir && fs.existsSync(opts.targetDir)
    ? fs.readdirSync(opts.targetDir).map((f) => path.join(opts.targetDir, f))
    : [];
  const docxPaths = allFiles.filter((f) => /\.docx$/i.test(f));
  const pdfPaths = allFiles.filter((f) => /\.pdf$/i.test(f));

  const docxAudits = await auditDocxFilesWithTopology({ docxPaths, targetTopology, context1, context2 });
  const pdfAudits = auditPdfDeliverables(pdfPaths, { pdfConverterUsed: true });
  const report = generateUniversalAuditReport({
    modelCode: opts.model,
    stageAudit: sourceAudit ? { stageChecks: [{ stage: 'source_context1', status: sourceAudit.ok ? 'COMPLETED' : 'FAILED', ok: sourceAudit.ok }], findings: sourceAudit.findings } : null,
    docxAudits,
    pdfAudits,
    deliverables: [...docxPaths, ...pdfPaths],
    outputDir: opts.targetDir
  });

  if (opts.json) {
    console.log(JSON.stringify({ ...report, markdown: undefined }, null, 2));
  } else {
    console.log(`\n=== [全量拓扑通用机械审计] (${opts.model}) ===`);
    console.log(`DOCX: ${docxAudits.length} | PDF: ${pdfAudits.length} | 错误: ${report.summary.errorCount} | 警告: ${report.summary.warningCount}`);
    for (const f of report.findings) {
      console.log(`  [${f.severity}] (${f.ruleId}) ${f.message}`);
    }
    console.log(report.ok ? '✅ [UNIVERSAL MECHANICAL AUDIT PASSED]' : '❌ [UNIVERSAL MECHANICAL AUDIT BLOCKED]');
  }

  if (!report.ok) process.exit(1);
}

main().catch((err) => {
  console.error('❌ [UNIVERSAL MECHANICAL AUDIT ERROR]', err);
  process.exit(1);
});
