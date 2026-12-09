/**
 * L2/L4 审计交付物读取与统一报告落盘器 (audit/audit-report-writer.js)
 * 职责：分离磁盘 IO（DOCX 读取 + JSON/Markdown 报告落盘）与纯计算审计内核。
 */

import fs from 'node:fs';
import path from 'node:path';
import { recognizeTemplateTopology } from '../template-topology-recognizer.js';
import { buildEffectiveTopology } from '../topology-classification-schema.js';
import {
  detectTopologyPolicyConflicts,
  auditTopologyParameterConformance
} from './mechanical-param-audit.js';
import { auditContentClassificationConformance } from './classification-conformance-audit.js';
import {
  auditStructureAndLayoutHealth,
  auditDeliverableFingerprintsAndRoles,
  applyStructuralOutputGuards
} from './layout-health-audit.js';

export async function auditDocxFilesWithTopology({
  docxPaths = [],
  targetTopology = null,
  rawTopology = null,
  userPolicy = null,
  conflictResolutions = {},
  context1 = null,
  context2 = null,
  ctx2Structured = null,
  governed = null,
  includeContentAudit = true,
  allowTargetless = false,
  fileIo = fs
} = {}) {
  const effectivePolicy = userPolicy || {};
  const conflictCheck = (rawTopology && effectivePolicy)
    ? detectTopologyPolicyConflicts(rawTopology, effectivePolicy, { conflictResolutions })
    : { ok: true, conflicts: [], findings: [] };

  const effectiveTopology = targetTopology
    ? (Object.keys(effectivePolicy).length > 0 ? buildEffectiveTopology(targetTopology, effectivePolicy) : targetTopology)
    : null;

  const results = [];
  for (const docxPath of docxPaths) {
    if (!docxPath || !fileIo.existsSync(docxPath)) {
      results.push({
        file: path.basename(docxPath || 'unknown.docx'),
        ok: false,
        findings: [{ ruleId: 'DOCX_FILE_MISSING', severity: 'ERROR', message: `缺失 DOCX 交付物: ${docxPath}` }]
      });
      continue;
    }
    const buf = fileIo.readFileSync(docxPath);
    const topo = await recognizeTemplateTopology(buf, { templateName: path.basename(docxPath) });
    const paramAudit = (effectiveTopology || !allowTargetless)
      ? auditTopologyParameterConformance(topo, effectiveTopology, {
          ctx2Structured: ctx2Structured || context2,
          userPolicy: effectivePolicy
        })
      : { ok: Boolean(topo.completenessCheck?.ok), checks: [], findings: [] };
    const classificationAudit = (effectiveTopology || !allowTargetless)
      ? auditContentClassificationConformance({
          outputTopology: topo,
          effectiveTopology,
          userPolicy: effectivePolicy,
          ctx2Structured: ctx2Structured || context2
        })
      : { ok: true, checkedNodes: 0, checks: [], findings: [] };
    const structLayoutAudit = auditStructureAndLayoutHealth(topo, effectiveTopology, ctx2Structured || context2, effectivePolicy);
    let fpAudit = { ok: true, skipped: true, findings: [] };
    if (includeContentAudit) {
      const plainText = (topo.sections || [])
        .flatMap((s) => (s.rows || []).flatMap((r) => (r.cells || []).map((c) => c.text || '')))
        .join('\n');
      fpAudit = auditDeliverableFingerprintsAndRoles({ outputPlainText: plainText, context1, context2, governed });
    }
    const findings = [
      ...(conflictCheck.findings || []),
      ...(paramAudit.findings || []),
      ...(classificationAudit.findings || []),
      ...(structLayoutAudit.findings || []),
      ...(fpAudit.findings || [])
    ];
    results.push({
      file: path.basename(docxPath),
      topologySections: topo.sectionsCount,
      completeness: `${topo.completenessCheck?.passedCount ?? 0}/${topo.completenessCheck?.totalChecks ?? 0}`,
      topologyParamOk: paramAudit.ok && conflictCheck.ok,
      classificationOk: classificationAudit.ok && structLayoutAudit.ok,
      checkedClassificationNodes: classificationAudit.checkedNodes,
      fingerprintOk: fpAudit.ok,
      checksCount: paramAudit.checks.length + classificationAudit.checks.length + structLayoutAudit.checks.length,
      outputTopology: topo,
      findings,
      ok: Boolean(topo.completenessCheck?.ok) && conflictCheck.ok && paramAudit.ok && classificationAudit.ok && structLayoutAudit.ok && fpAudit.ok
    });
  }

  return applyStructuralOutputGuards(results, ctx2Structured || context2, effectivePolicy);
}

export function formatUniversalAuditReportMarkdown({
  modelCode = 'DOCUMENT',
  generatedAt = new Date().toISOString(),
  ok = false,
  errorCount = 0,
  stageAudit = null,
  docxAudits = [],
  allFindings = [],
  deliverables = [],
  bilingualReviewLedger = []
} = {}) {
  const lines = [
    `# L3 通用机械质量审计与交付报告 (${modelCode})`,
    '',
    `> **生成时间**：${generatedAt} | **终审结论**：${ok ? '✅ PASS' : '❌ BLOCK'} | **错误数**：${errorCount}`,
    '',
    '## 一、标准工作流合规审计',
    '| 阶段 | 状态 | 合规 |',
    '| :--- | :---: | :---: |',
    ...(stageAudit?.stageChecks || []).map((s) => `| \`${s.stage}\` | ${s.status} | ${s.ok ? '✅' : '❌'} |`),
    '',
    '## 二、交付物拓扑全量参数、内容分类与指纹审计',
    '| 文件 | 节数 | 单元格数 | 拓扑全量参数一致 | 内容分类参数对齐 | 指纹守恒 | 结论 |',
    '| :--- | :---: | :---: | :---: | :---: | :---: | :---: |',
    ...docxAudits.map((d) => `| \`${d.file}\` | ${d.topologySections ?? '-'} | ${d.cells ?? '-'} | ${d.topologyParamOk === false ? '❌' : '✅'} | ${d.classificationOk === false ? '❌' : '✅'} | ${d.fingerprintOk === false ? '❌' : '✅'} | ${d.ok ? '✅ PASS' : '❌ FAIL'} |`),
    '',
    '## 三、发现项明细',
    ...(allFindings.length === 0
      ? ['- 0 违规项，全部流程合规、拓扑全量参数一致、内容分类参数对齐且事实指纹 100% 守恒。']
      : allFindings.map((f, i) => `- **[${f.severity}] #${i + 1} \`${f.ruleId}\`**：${f.message}`)),
    '',
    '## 四、实际交付物清单',
    ...deliverables.map((p) => `- \`${p}\``),
    ...(Array.isArray(bilingualReviewLedger) && bilingualReviewLedger.length > 0
      ? [
          '',
          '## 五、中英双语逐句逐段翻译对账审计（Agent 审计任务 1）',
          `> 共核验 **${bilingualReviewLedger.length}** 条双语槽位；其中保真异常 **${bilingualReviewLedger.filter((r) => r.fidelityIssues?.length > 0).length}** 条。`,
          '',
          '| 节 | 槽位 | 来源 | 中文源文 [CN Source] | 英文译文 [EN Target] | 判定 |',
          '| :---: | :---: | :---: | :--- | :--- | :---: |',
          ...bilingualReviewLedger.map((r) => {
            const cnCell = String(r.cnSource || '').replace(/\r?\n/g, '<br>').replace(/\|/g, '\\|');
            const enCell = String(r.enTarget || '').replace(/\r?\n/g, '<br>').replace(/\|/g, '\\|');
            const verdict = r.fidelityIssues?.length > 0
              ? `❌ ${r.fidelityIssues.map((i) => i.ruleId).join(',')}`
              : '✅ MATCH';
            return `| S${r.sectionNumber} | \`${r.slotId}\` | ${r.sourceTag} | ${cnCell} | ${enCell} | ${verdict} |`;
          })
        ]
      : [])
  ];
  return lines.join('\n');
}

export function writeUniversalAuditReportFiles(outputDir, { modelCode = 'DOCUMENT', report, markdown, docxAudits = [] } = {}, fileIo = fs) {
  if (!outputDir) return { jsonPath: null, mdPath: null, paramsJsonPath: null };
  fileIo.mkdirSync(outputDir, { recursive: true });
  const jsonPath = path.join(outputDir, `${modelCode}_universal_audit_report.json`);
  const mdPath = path.join(outputDir, `${modelCode}_universal_audit_report.md`);
  const sanitizedDocxAudits = docxAudits.map(({ outputTopology, ...rest }) => rest);
  fileIo.writeFileSync(jsonPath, JSON.stringify({ ...report, docxAudits: sanitizedDocxAudits, markdown: undefined }, null, 2), 'utf8');
  fileIo.writeFileSync(mdPath, markdown, 'utf8');
  let paramsJsonPath = null;
  const topoSnapshots = docxAudits.filter((d) => d.outputTopology).map((d) => ({ file: d.file, topology: d.outputTopology }));
  if (topoSnapshots.length > 0) {
    paramsJsonPath = path.join(outputDir, `${modelCode}_output_topology_params.json`);
    fileIo.writeFileSync(paramsJsonPath, JSON.stringify({ generatedAt: report.generatedAt, modelCode, deliverables: topoSnapshots }, null, 2), 'utf8');
  }
  return { jsonPath, mdPath, paramsJsonPath };
}

export function generateUniversalAuditReport({
  modelCode = 'DOCUMENT',
  stageAudit = null,
  docxAudits = [],
  pdfAudits = [],
  bilingualReviewLedger = [],
  deliverables = [],
  outputDir = null,
  fileIo = fs
} = {}) {
  const generatedAt = new Date().toISOString();
  const allFindings = [
    ...(stageAudit?.findings || []),
    ...docxAudits.flatMap((d) => d.findings || []),
    ...pdfAudits.flatMap((p) => p.findings || [])
  ];
  const errorCount = allFindings.filter((f) => f.severity === 'ERROR').length;
  const ok = errorCount === 0 && docxAudits.every((d) => d.ok !== false) && pdfAudits.every((p) => p.validPdfHeader !== false);

  const markdown = formatUniversalAuditReportMarkdown({
    modelCode,
    generatedAt,
    ok,
    errorCount,
    stageAudit,
    docxAudits,
    allFindings,
    deliverables,
    bilingualReviewLedger
  });

  const report = {
    ok,
    generatedAt,
    modelCode,
    summary: {
      deliverablesCount: deliverables.length,
      docxCount: docxAudits.length,
      pdfCount: pdfAudits.length,
      errorCount,
      warningCount: allFindings.filter((f) => f.severity === 'WARNING').length
    },
    stageAudit,
    docxAudits,
    pdfAudits,
    findings: allFindings,
    deliverables,
    markdown
  };

  const written = writeUniversalAuditReportFiles(outputDir, { modelCode, report, markdown, docxAudits }, fileIo);
  return { ...report, ...written };
}
