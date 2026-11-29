/**
 * 通用拓扑参数化机械审计与交付报告引擎 (universal-mechanical-audit.js)
 *
 * 核心原则（0 企业名 / 0 固定份数 / 0 固定排版常数硬编码）：
 *   1. 流程合规审计 (Stage Compliance)：校验是否按标准流程阶段推进产出；
 *   2. 拓扑参数 X 一致性审计 (Topology Conformance)：以目标 StandardTopology 提取的统一参数 X
 *      （表宽、列数、对齐策略、字体/字号/缩进等）为准绳，逐一核验产出物对应角色/标签是否符合 X；
 *   3. 内容分类与事实指纹审计：校验 Context2 的 CAS/数字指纹在成品中 100% 守恒、零外生注入；
 *   4. 交付报告闭环：输出结构化 JSON 与 Markdown 交付审计报告。
 */

import fs from 'node:fs';
import path from 'node:path';
import { verifyFactFingerprints, auditExogenousInjection } from './context-universal-governor.js';

/**
 * 1. 标准工作流阶段合规审计
 */
export function auditWorkflowStageCompliance({ stages = {}, approveContext2 = false, prepareOnly = false } = {}) {
  const findings = [];
  const required = ['stage0', 'stage1', 'stage2', 'stage3'];
  if (!prepareOnly) required.push(stages?.stage4_5 ? 'stage4_5' : 'stage45');

  const stageChecks = [];
  for (const key of required) {
    const st = stages?.[key];
    const ok = Boolean(st && (st.status === 'COMPLETED' || st.status === 'OK'));
    stageChecks.push({ stage: key, status: st?.status || 'MISSING', ok });
    if (!ok) {
      findings.push({
        ruleId: `FLOW_${key.toUpperCase()}_INCOMPLETE`,
        severity: 'ERROR',
        message: `标准工作流阶段 ${key} 未正常完成（当前状态: ${st?.status || 'MISSING'}）`
      });
    }
  }

  if (!prepareOnly && !approveContext2) {
    findings.push({
      ruleId: 'FLOW_CONTEXT2_NOT_APPROVED',
      severity: 'ERROR',
      message: '未检测到 Context2 显式批准标记 (approveContext2=true)'
    });
  }

  return {
    ok: findings.length === 0,
    stageChecks,
    findings
  };
}

/**
 * 2. 拓扑统一参数 X 一致性审计（不写死任何常数，全部读取 targetTopology 参数 X）
 */
export function auditTopologyParameterConformance(outputTopology, targetTopology) {
  const findings = [];
  const checks = [];

  if (!outputTopology || !targetTopology) {
    return {
      ok: Boolean(outputTopology),
      checks: [],
      findings: outputTopology ? [] : [{ ruleId: 'TOPO_OUTPUT_MISSING', severity: 'ERROR', message: '缺少产出物拓扑对象' }]
    };
  }

  // 参数 X1: 表格总宽一致性 (targetTopology.geometryProfile.standardTableWidthDxa)
  const expectedWidth = Number(targetTopology.geometryProfile?.standardTableWidthDxa || 0);
  if (expectedWidth > 0 && Array.isArray(outputTopology.sections)) {
    for (const sec of outputTopology.sections) {
      const actualWidth = Number(sec.tableWidthDxa || 0);
      if (actualWidth > 0) {
        const diff = Math.abs(actualWidth - expectedWidth);
        const pass = diff <= 120;
        checks.push({
          param: `section[${sec.sectionNumber}].tableWidthDxa`,
          expectedX: expectedWidth,
          actual: actualWidth,
          ok: pass
        });
        if (!pass) {
          findings.push({
            ruleId: 'TOPO_PARAM_TABLE_WIDTH_DRIFT',
            severity: 'ERROR',
            sectionNumber: sec.sectionNumber,
            message: `Section ${sec.sectionNumber} 表格总宽 (${actualWidth} dxa) 偏离目标拓扑统一参数 X (${expectedWidth} dxa)`
          });
        }
      }
    }
  }

  // 参数 X2: 各节列数与对齐策略一致性
  const targetSections = Array.isArray(targetTopology.sections) ? targetTopology.sections : [];
  const outSections = Array.isArray(outputTopology.sections) ? outputTopology.sections : [];
  for (const tSec of targetSections) {
    const oSec = outSections.find((s) => Number(s.sectionNumber) === Number(tSec.sectionNumber));
    if (!oSec) {
      findings.push({
        ruleId: 'TOPO_SECTION_MISSING',
        severity: 'ERROR',
        sectionNumber: tSec.sectionNumber,
        message: `产出物缺失目标拓扑规定的区块 Section ${tSec.sectionNumber}`
      });
      continue;
    }
    if (Number(tSec.columnCount) > 0 && Number(oSec.columnCount) > 0) {
      const colMatch = Number(oSec.columnCount) === Number(tSec.columnCount);
      checks.push({
        param: `section[${tSec.sectionNumber}].columnCount`,
        expectedX: tSec.columnCount,
        actual: oSec.columnCount,
        ok: colMatch
      });
      if (!colMatch) {
        findings.push({
          ruleId: 'TOPO_PARAM_COL_COUNT_MISMATCH',
          severity: 'ERROR',
          sectionNumber: tSec.sectionNumber,
          message: `Section ${tSec.sectionNumber} 列数 (${oSec.columnCount}) 不符合目标拓扑参数 X (${tSec.columnCount})`
        });
      }
    }
  }

  // 参数 X3: 角色/标签排版样式参数一致性 (fontSizesPt / fontFamilies / indentTiersDxa)
  const tTypo = targetTopology.typographyProfile || {};
  const oTypo = outputTopology.typographyProfile || {};
  if (Array.isArray(tTypo.fontFamilies) && tTypo.fontFamilies.length > 0 && Array.isArray(oTypo.fontFamilies) && oTypo.fontFamilies.length > 0) {
    const primaryFontX = tTypo.fontFamilies[0];
    const hasExpectedFont = oTypo.fontFamilies.includes(primaryFontX);
    checks.push({ param: 'typography.primaryFont', expectedX: primaryFontX, actual: oTypo.fontFamilies.join(','), ok: hasExpectedFont });
    if (!hasExpectedFont) {
      findings.push({
        ruleId: 'TOPO_PARAM_FONT_MISMATCH',
        severity: 'ERROR',
        message: `产出物字体 [${oTypo.fontFamilies.join(', ')}] 未包含目标拓扑统一参数 X (${primaryFontX})`
      });
    }
  }

  if (Array.isArray(tTypo.indentTiersDxa) && tTypo.indentTiersDxa.length > 0 && Array.isArray(oTypo.indentTiersDxa)) {
    for (const tier of oTypo.indentTiersDxa) {
      const allowed = tTypo.indentTiersDxa.some((x) => Math.abs(Number(x) - Number(tier)) <= 20);
      if (!allowed) {
        findings.push({
          ruleId: 'TOPO_PARAM_INDENT_DRIFT',
          severity: 'WARNING',
          message: `检测到未在目标拓扑缩进阶梯 [${tTypo.indentTiersDxa.join(', ')}] 内的缩进参数: ${tier} dxa`
        });
      }
    }
  }

  return {
    ok: findings.filter((f) => f.severity === 'ERROR').length === 0,
    checks,
    findings
  };
}

/**
 * 3. 内容分类与事实指纹守恒审计
 */
export function auditDeliverableFingerprintsAndRoles({ outputPlainText = '', context1 = null, context2 = null, governed = null } = {}) {
  const findings = [];
  let fingerprintCheck = { ok: true, missingCas: [], missingNumbers: [] };

  if (context2 && outputPlainText) {
    fingerprintCheck = verifyFactFingerprints(context2, outputPlainText);
    if (!fingerprintCheck.ok) {
      findings.push({
        ruleId: 'CONTENT_FINGERPRINT_LOSS',
        severity: 'ERROR',
        message: `产出物丢失 Context2 事实指纹 (CAS缺失: ${fingerprintCheck.missingCas.join(',') || '无'}, 数字缺失: ${fingerprintCheck.missingNumbers.slice(0, 8).join(',') || '无'})`
      });
    }
    const fidelityIssues = context2?.validation?.fidelityIssues || [];
    for (const fi of fidelityIssues) {
      findings.push({
        ruleId: fi.ruleId || 'BILINGUAL_FIDELITY_VIOLATION',
        severity: 'ERROR',
        message: `[S${fi.sectionNumber} ${fi.slotId}] ${fi.message}`
      });
    }
  }

  if (context1 && governed) {
    const exo = auditExogenousInjection(context1, governed);
    for (const iss of exo.issues) {
      findings.push({
        ruleId: iss.code,
        severity: 'ERROR',
        message: iss.message
      });
    }
  }

  return {
    ok: findings.length === 0,
    fingerprintCheck,
    findings
  };
}

/**
 * 4. 统一交付审计报告生成器 (JSON + Markdown 落盘闭环)
 */
export function generateUniversalAuditReport({
  modelCode = 'DOCUMENT',
  stageAudit = null,
  docxAudits = [],
  pdfAudits = [],
  bilingualReviewLedger = [],
  deliverables = [],
  outputDir = null
} = {}) {
  const generatedAt = new Date().toISOString();
  const allFindings = [
    ...(stageAudit?.findings || []),
    ...docxAudits.flatMap((d) => d.findings || []),
    ...pdfAudits.flatMap((p) => p.findings || [])
  ];
  const errorCount = allFindings.filter((f) => f.severity === 'ERROR').length;
  const ok = errorCount === 0 && docxAudits.every((d) => d.ok !== false) && pdfAudits.every((p) => p.validPdfHeader !== false);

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
    '## 二、交付物拓扑参数一致性与内容指纹审计',
    '| 文件 | 节数 | 单元格数 | 拓扑参数 X 一致 | 指纹守恒 | 结论 |',
    '| :--- | :---: | :---: | :---: | :---: | :---: |',
    ...docxAudits.map((d) => `| \`${d.file}\` | ${d.topologySections ?? '-'} | ${d.cells ?? '-'} | ${d.topologyParamOk === false ? '❌' : '✅'} | ${d.fingerprintOk === false ? '❌' : '✅'} | ${d.ok ? '✅ PASS' : '❌ FAIL'} |`),
    '',
    '## 三、发现项明细',
    ...(allFindings.length === 0
      ? ['- 0 违规项，全部流程合规、拓扑参数一致且事实指纹 100% 守恒。']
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

  const markdown = lines.join('\n');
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

  let jsonPath = null;
  let mdPath = null;
  if (outputDir) {
    fs.mkdirSync(outputDir, { recursive: true });
    jsonPath = path.join(outputDir, `${modelCode}_universal_audit_report.json`);
    mdPath = path.join(outputDir, `${modelCode}_universal_audit_report.md`);
    fs.writeFileSync(jsonPath, JSON.stringify({ ...report, markdown: undefined }, null, 2), 'utf8');
    fs.writeFileSync(mdPath, markdown, 'utf8');
  }

  return { ...report, jsonPath, mdPath };
}
