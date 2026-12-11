import fs from 'node:fs';
import path from 'node:path';
import { recognizeDocumentUniversal } from '../recognition-engine.js';
import { recognizeTemplateTopology } from '../template-topology-recognizer.js';
import { DOMParser } from '@xmldom/xmldom';
import { extractNumericAndCasFingerprints } from '../context-universal-governor.js';
import { loadDocx, W_NS } from '../ooxml-io.js';
import {
  auditWorkflowStageCompliance,
  auditTopologyParameterConformance,
  auditContentClassificationConformance,
  auditStructureAndLayoutHealth,
  detectTopologyPolicyConflicts,
  resolveConnectedUserPolicy,
  auditDeliverableFingerprintsAndRoles,
  auditPdfDeliverables,
  generateUniversalAuditReport
} from '../universal-mechanical-audit.js';
import { resolveUserGovernanceContext } from './stage-gates.js';

export async function runUniversalDeliverableAudit({
  generatedDocxPaths = [],
  deliverables = [],
  pdfConverterUsed = false,
  stages = null,
  approveContext2 = false,
  context1 = null,
  context2 = null,
  ctx2Structured = null,
  governed = null,
  targetTopology = null,
  rawTopology = null,
  topologyByDocxPath = null,
  userPolicy = null,
  conflictResolutions = {},
  outputDir = null,
  modelCode = 'DOCUMENT',
  includeContentAudit = true
} = {}) {
  const docxAudit = [];
  const pdfAudit = [];
  const failures = [];

  const connectedPolicy = userPolicy || ctx2Structured?.userGovernance?.policy || resolveConnectedUserPolicy({ userPolicy: resolveUserGovernanceContext({ targetLang: null })?.policy || {} });
  const hasPerDocTopology = topologyByDocxPath && ((topologyByDocxPath instanceof Map && topologyByDocxPath.size > 0) || (typeof topologyByDocxPath === 'object' && Object.keys(topologyByDocxPath).length > 0));
  let conflictAudit = { ok: true, conflicts: [], findings: [] };
  if (!hasPerDocTopology) {
    const fallbackResolutions = { ...(conflictResolutions || {}), ...(connectedPolicy?.conflictResolutions || {}) };
    conflictAudit = (rawTopology && connectedPolicy)
      ? detectTopologyPolicyConflicts(rawTopology, connectedPolicy, { conflictResolutions: fallbackResolutions })
      : { ok: true, conflicts: [], findings: [] };
    if (!conflictAudit.ok) {
      for (const f of conflictAudit.findings) failures.push(`${f.ruleId}:${f.message}`);
    }
  }

  if (!approveContext2) {
    failures.push('FLOW_CONTEXT2_NOT_APPROVED:未检测到 Context2 显式批准标记 (approveContext2=true)');
  }
  const stageAudit = stages
    ? auditWorkflowStageCompliance({ stages, approveContext2 })
    : null;
  if (stageAudit && !stageAudit.ok) {
    for (const f of stageAudit.findings) failures.push(`${f.ruleId}:${f.message}`);
  }

  for (const docxPath of generatedDocxPaths) {
    if (!fs.existsSync(docxPath)) {
      failures.push(`MISSING_DOCX:${path.basename(docxPath)}`);
      continue;
    }
    const buf = fs.readFileSync(docxPath);
    const uni = await recognizeDocumentUniversal(buf, { sourceName: path.basename(docxPath) });
    const topo = await recognizeTemplateTopology(buf, { templateName: path.basename(docxPath) });
    const uniOk = Boolean(uni.coverage?.tableCountMatches && uni.coverage?.normalizedCellCount > 0);
    const topoOk = Boolean(topo.completenessCheck?.ok);
    const entryTopo = (topologyByDocxPath instanceof Map
      ? topologyByDocxPath.get(docxPath)
      : (topologyByDocxPath && typeof topologyByDocxPath === 'object' ? topologyByDocxPath[docxPath] : null)) || null;
    const docTargetTopology = entryTopo?.effectiveTopology || targetTopology;
    const docRawTopology = entryTopo?.rawTopology || rawTopology;
    const docUserPolicy = entryTopo?.userPolicy || connectedPolicy;
    const docTargetLang = entryTopo?.targetLang || docTargetTopology?.language || docUserPolicy?.targetLang || '';
    const docConflictResolutions = {
      ...(conflictResolutions || {}),
      ...(entryTopo?.conflictResolutions || docUserPolicy?.conflictResolutions || {})
    };
    let docConflictAudit = conflictAudit;
    if (hasPerDocTopology && docRawTopology && docUserPolicy) {
      docConflictAudit = detectTopologyPolicyConflicts(docRawTopology, docUserPolicy, { conflictResolutions: docConflictResolutions });
      if (!docConflictAudit.ok) {
        for (const f of docConflictAudit.findings) failures.push(`${f.ruleId}:${f.message}`);
      }
    }
    const paramAudit = auditTopologyParameterConformance(topo, docTargetTopology, {
      ctx2Structured: ctx2Structured || context2,
      userPolicy: docUserPolicy
    });
    const classAudit = auditContentClassificationConformance({
      outputTopology: topo,
      effectiveTopology: docTargetTopology,
      userPolicy: docUserPolicy,
      ctx2Structured: ctx2Structured || context2,
      targetLang: docTargetLang
    });
    const structLayoutAudit = auditStructureAndLayoutHealth(topo, docTargetTopology, ctx2Structured || context2, docUserPolicy, {
      targetLang: docTargetLang
    });
    const plainText = uni.tables
      .flatMap((t) => (t.rows || []).flatMap((r) => (r.cells || []).map((c) => c.text || '')))
      .join('\n');
    const engForHf = await loadDocx(buf, path.basename(docxPath));
    const hfXmlParser = new DOMParser();
    const footerParagraphs = [];
    for (const [k, v] of Object.entries(engForHf?.supportingXml || {})) {
      if (!/footer\d*\.xml$/i.test(k) || !v) continue;
      const fDoc = hfXmlParser.parseFromString(v, 'text/xml');
      if (fDoc.getElementsByTagName('parsererror').length > 0) {
        throw new Error(`[INVALID_FOOTER_XML] ${path.basename(docxPath)} (${k}) XML 解析失败`);
      }
      for (const pEl of Array.from(fDoc.getElementsByTagNameNS(W_NS, 'p'))) {
        const pTxt = Array.from(pEl.getElementsByTagNameNS(W_NS, 't'))
          .map((tEl) => tEl.textContent || '')
          .join('')
          .replace(/\s+/g, ' ')
          .trim();
        if (pTxt) footerParagraphs.push(pTxt);
      }
    }
    const footerText = footerParagraphs.join('\n');
    let fpAudit;
    if (includeContentAudit === true) {
      fpAudit = auditDeliverableFingerprintsAndRoles({
        outputPlainText: plainText,
        context1,
        context2: ctx2Structured || context2,
        governed,
        entityPreset: entryTopo?.entityPreset || null,
        userPolicy: docUserPolicy || null,
        footerParagraphs,
        footerText,
        modelCode: entryTopo?.modelCode || modelCode,
        headerFooterSchema: docUserPolicy?.headerFooterSchema || null
      });
    } else {
      const expectedCas = extractNumericAndCasFingerprints(ctx2Structured || context1 || '').cas || [];
      const actualCasSet = new Set(extractNumericAndCasFingerprints(plainText).cas || []);
      const missingCas = expectedCas.filter((cas) => !actualCasSet.has(cas) && !plainText.includes(cas));
      fpAudit = missingCas.length > 0
        ? {
            ok: false,
            fingerprintCheck: { ok: false, missingCas, missingNumbers: [] },
            findings: [{
              ruleId: 'CONTENT_CAS_FINGERPRINT_LOSS',
              severity: 'ERROR',
              message: `[${path.basename(docxPath)}] 最终交付物丢失源文档/Context2 强标识符 (${docUserPolicy?.auditDomainTerms?.identifierShort || connectedPolicy?.auditDomainTerms?.identifierShort || userPolicy?.auditDomainTerms?.identifierShort || '标识编码'} 缺失 ${missingCas.length}/${expectedCas.length}: ${missingCas.join(', ')})`
            }]
          }
        : { ok: true, skipped: false, fingerprintCheck: { ok: true, missingCas: [], missingNumbers: [] }, findings: [] };
    }

    if (!uniOk) failures.push(`UNIVERSAL_CONTENT_MISMATCH:${path.basename(docxPath)}`);
    if (!topoOk) failures.push(`TOPOLOGY_INCOMPLETE:${path.basename(docxPath)}:${(topo.completenessCheck?.missingItems || []).map(m => m.id).join(',')}`);
    if (!paramAudit.ok) failures.push(...paramAudit.findings.filter(f => f.severity === 'ERROR').map(f => `${f.ruleId}:${f.message}`));
    if (!classAudit.ok) failures.push(...classAudit.findings.filter(f => f.severity === 'ERROR').map(f => `${f.ruleId}:${f.message}`));
    if (!structLayoutAudit.ok) failures.push(...structLayoutAudit.findings.filter(f => f.severity === 'ERROR').map(f => `${f.ruleId}:${f.message}`));
    if (!fpAudit.ok) failures.push(...fpAudit.findings.map(f => `${f.ruleId}:${f.message}`));

    docxAudit.push({
      file: path.basename(docxPath),
      tables: uni.tables.length,
      cells: uni.coverage.normalizedCellCount,
      topologySections: topo.sectionsCount,
      completeness: `${topo.completenessCheck?.passedCount}/${topo.completenessCheck?.totalChecks}`,
      topologyParamOk: paramAudit.ok && docConflictAudit.ok,
      classificationOk: classAudit.ok && structLayoutAudit.ok,
      checkedClassificationNodes: classAudit.checkedNodes,
      fingerprintOk: fpAudit.ok,
      outputTopology: topo,
      findings: [...(docConflictAudit.findings || []), ...(paramAudit.findings || []), ...(classAudit.findings || []), ...(structLayoutAudit.findings || []), ...(fpAudit.findings || [])],
      ok: uniOk && topoOk && docConflictAudit.ok && paramAudit.ok && classAudit.ok && structLayoutAudit.ok && fpAudit.ok
    });
  }

  const pdfPaths = deliverables.filter((p) => /\.pdf$/i.test(p));
  const pdfResults = auditPdfDeliverables(pdfPaths, {
    pdfConverterUsed,
    paginationPolicy: ctx2Structured?.userGovernance?.policy?.paginationPolicy || null
  });
  for (const pRes of pdfResults) {
    if (!pRes.ok) {
      failures.push(...pRes.findings.filter((f) => f.severity === 'ERROR').map((f) => `${f.ruleId}:${f.message}`));
    }
    pdfAudit.push(pRes);
  }

  const report = generateUniversalAuditReport({
    modelCode,
    stageAudit,
    docxAudits: docxAudit,
    pdfAudits: pdfAudit,
    bilingualReviewLedger: ctx2Structured?.validation?.bilingualReviewLedger || [],
    deliverables,
    outputDir
  });

  return { ok: failures.length === 0, failures, docxAudit, pdfAudit, stageAudit, report };
}

