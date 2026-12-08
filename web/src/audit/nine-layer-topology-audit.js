import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { recognizeTemplateTopology } from '../template-topology-recognizer.js';
import { buildEffectiveTopology, resolveUnifiedRoleParam } from '../topology-classification-schema.js';
import { projectAuditTargetTopology } from '../topology-audit-primitives.js';
import { estimateTopologyRowVisualLines } from '../topology-pagination-primitives.js';
import { discoverDeliverablesInDir } from './four-layer-content-audit.js';

const EN_DELIVERABLE_NAME_RE = /(?:^|[\s_.-])EN(?:[\s_.-]|$)|\bEnglish\b/i;

const AUDITED_ROLES = Object.freeze([
  'SECTION_HEADER',
  'TABLE_HEADER',
  'SEQUENCED_LABEL',
  'PARENT_LABEL',
  'SUB_LABEL',
  'VALUE_LINE',
  'DATA_ROW',
  'EXPLANATION'
]);

/**
 * 评估单个参数实际值 vs EffectiveTopology 预期值的 4 档合规状态
 * @returns {{ status: 'PASS'|'PASS_WITH_NOTE'|'FAIL', note: string }}
 */
export function adjudicateTopologyParam({
  actual,
  expected,
  tolerance = 0,
  provenance = 'from_template',
  isHardInvariant = true,
  noteLabel = ''
} = {}) {
  if (expected === null || expected === undefined || expected === '') {
    return { status: 'PASS', note: provenance === 'overridden_by_policy' ? 'L1策略未限定' : '母版未限定' };
  }
  if (actual === null || actual === undefined || actual === '') {
    return isHardInvariant
      ? { status: 'FAIL', note: `${noteLabel}缺失实测值 (期望=${expected})` }
      : { status: 'PASS_WITH_NOTE', note: `${noteLabel}实测未显式声明 (原型参考=${expected})` };
  }
  if (typeof expected === 'number' && typeof actual === 'number') {
    const diff = Math.abs(actual - expected);
    if (diff === 0) {
      return { status: 'PASS', note: provenance === 'overridden_by_policy' ? '符合 L1 策略' : '精确一致' };
    }
    if (diff <= tolerance) {
      return { status: 'PASS', note: `容差内一致 (Δ=${diff} <= ${tolerance})` };
    }
    return isHardInvariant
      ? { status: 'FAIL', note: `偏差超限 (${actual} ≠ ${expected})` }
      : { status: 'PASS_WITH_NOTE', note: `非阻断原型差异 (${actual} vs ${expected})` };
  }
  const same = String(actual).trim().toLowerCase() === String(expected).trim().toLowerCase();
  if (same) {
    return { status: 'PASS', note: provenance === 'overridden_by_policy' ? '符合 L1 策略' : '精确一致' };
  }
  return isHardInvariant
    ? { status: 'FAIL', note: `值不匹配 (${actual} ≠ ${expected})` }
    : { status: 'PASS_WITH_NOTE', note: `非阻断原型差异 (${actual} vs ${expected})` };
}

/**
 * 提取 PDF 物理渲染指标（页数、末页是否纯空、页均字符数）
 */
export function inspectPdfRenderingMetrics(pdfPath) {
  if (!pdfPath || !fs.existsSync(pdfPath)) {
    return { available: false, file: path.basename(pdfPath || 'unknown.pdf'), pageCount: null, emptyLastPage: null, pages: [] };
  }
  const infoRes = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf8' });
  let pageCount = null;
  if ((infoRes.status ?? 1) === 0 && infoRes.stdout) {
    const m = infoRes.stdout.match(/Pages:\s*(\d+)/i);
    if (m) pageCount = Number(m[1]);
  }
  const txtRes = spawnSync('pdftotext', ['-layout', pdfPath, '-'], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024
  });
  if ((txtRes.status ?? 1) !== 0) {
    return { available: false, file: path.basename(pdfPath), pageCount, emptyLastPage: null, pages: [] };
  }
  const rawPages = String(txtRes.stdout || '').split('\f');
  const pages = (rawPages.length > 1 && rawPages[rawPages.length - 1].trim() === '')
    ? rawPages.slice(0, -1)
    : rawPages;
  const pageChars = pages.map((p) => p.replace(/\s+/g, '').length);
  const lastPageChars = pageChars.length > 0 ? pageChars[pageChars.length - 1] : 0;
  return {
    available: true,
    file: path.basename(pdfPath),
    pageCount: pageCount ?? pages.length,
    totalChars: pageChars.reduce((a, b) => a + b, 0),
    lastPageChars,
    emptyLastPage: pages.length > 0 && lastPageChars === 0,
    pageChars
  };
}

/**
 * 执行全量交付物（DOCX + PDF）的 9 层动态拓扑与策略对照审计
 */
export async function buildNineLayerTopologyAudit({
  targetDir = '',
  templatePath = '',
  modelCode = '',
  deliverables = null,
  l1Policy = {},
  l1PoliciesByLang = null
} = {}) {
  const effectiveModel = modelCode || (targetDir ? path.basename(targetDir) : 'MSDS');
  const resolvedDeliverables = Array.isArray(deliverables) && deliverables.length > 0
    ? deliverables
    : discoverDeliverablesInDir(targetDir, effectiveModel);

  const tplTopo = (templatePath && fs.existsSync(templatePath))
    ? await recognizeTemplateTopology(templatePath, { templateName: path.basename(templatePath) })
    : null;

  const docxFiles = resolvedDeliverables.filter((fp) => /\.docx$/i.test(fp));
  const pdfFiles = resolvedDeliverables.filter((fp) => /\.pdf$/i.test(fp));

  const docxTopologies = [];
  for (const fp of docxFiles) {
    const topo = await recognizeTemplateTopology(fp, { templateName: path.basename(fp) });
    docxTopologies.push({ file: path.basename(fp), path: fp, sizeBytes: fs.statSync(fp).size, topo });
  }

  const tplIsEn = Boolean(templatePath && EN_DELIVERABLE_NAME_RE.test(path.basename(templatePath)));
  const refBaseTopoEn = (tplTopo && tplIsEn)
    ? tplTopo
    : (docxTopologies.find((d) => EN_DELIVERABLE_NAME_RE.test(d.file))?.topo || tplTopo || docxTopologies[0]?.topo || null);
  const refBaseTopoZh = (tplTopo && !tplIsEn)
    ? tplTopo
    : (docxTopologies.find((d) => !EN_DELIVERABLE_NAME_RE.test(d.file))?.topo || tplTopo || docxTopologies[0]?.topo || null);
  const policyEn = l1PoliciesByLang?.en || l1Policy || {};
  const policyZh = l1PoliciesByLang?.zh || l1Policy || {};
  const effectiveTopologyEn = projectAuditTargetTopology(buildEffectiveTopology(refBaseTopoEn, policyEn), policyEn);
  const effectiveTopologyZh = projectAuditTargetTopology(buildEffectiveTopology(refBaseTopoZh, policyZh), policyZh);
  const effectiveTopology = effectiveTopologyZh || effectiveTopologyEn;
  const provenance = effectiveTopology?.effectiveOutlinePolicy?.provenance || {};

  const docxAudits = [];
  for (const entry of docxTopologies) {
    const t = entry.topo;
    const isEn = EN_DELIVERABLE_NAME_RE.test(entry.file);
    const entryPolicy = isEn ? policyEn : policyZh;
    const maxCantSplitVisualLines = Number(entryPolicy?.paginationPolicy?.maxCantSplitVisualLines ?? 4);
    const entryEffectiveTopology = isEn ? effectiveTopologyEn : effectiveTopologyZh;
    const entryProvenance = entryEffectiveTopology?.effectiveOutlinePolicy?.provenance || provenance;
    const defaultValSz = Number(t.typographyProfile?.valueFontSize || (isEn ? 19 : 24));
    const defaultColW = Number(t.geometryProfile?.standardTwoColGridDxa?.[1] || 5500);
    const bodyRows = (t.sections || []).flatMap((sec) =>
      (sec.rows || []).filter((r) =>
        Number(r.rowIndex || 0) > 0
        && (!Number.isFinite(maxCantSplitVisualLines) || maxCantSplitVisualLines <= 0
          ? false
          : estimateTopologyRowVisualLines(r, { defaultColWidthDxa: defaultColW, defaultFontSizeHalfPt: defaultValSz }) <= maxCantSplitVisualLines)
      )
    );
    const missingCantSplitCount = bodyRows.filter((r) => r.cantSplit === false).length;
    const tblWidthAdj = adjudicateTopologyParam({
      actual: t.geometryProfile?.standardTableWidthDxa,
      expected: entryEffectiveTopology.geometryProfile?.standardTableWidthDxa,
      tolerance: 40,
      isHardInvariant: true,
      noteLabel: '标准表宽'
    });
    const rowHeightAdj = adjudicateTopologyParam({
      actual: t.geometryProfile?.standardRowHeightDxa,
      expected: entryEffectiveTopology.geometryProfile?.standardRowHeightDxa,
      tolerance: 20,
      isHardInvariant: false,
      noteLabel: '标准行高'
    });
    const completenessOk = Boolean(t.completenessCheck?.ok);

    // 角色统一参数对照（按同语种模板基准做字阶核验，允许 PARENT_LABEL 与 SUB_LABEL 共享字号字体）
    const roleComparisons = [];
    for (const roleKey of AUDITED_ROLES) {
      const actualProto = t.stylePrototypes?.[roleKey] || null;
      if (!actualProto) continue;
      const expectedRole = resolveUnifiedRoleParam(entryEffectiveTopology, roleKey, { isOutline: false });
      const szAdj = adjudicateTopologyParam({
        actual: actualProto.sz ? Number(actualProto.sz) : null,
        expected: expectedRole.fontSize ? Number(expectedRole.fontSize) : null,
        tolerance: 0,
        provenance: entryProvenance.fontSize || 'from_template',
        isHardInvariant: true,
        noteLabel: `${roleKey}.fontSize`
      });
      const boldAdj = (expectedRole.expectedBold !== null && expectedRole.expectedBold !== undefined)
        ? adjudicateTopologyParam({
            actual: actualProto.bold !== undefined ? String(Boolean(actualProto.bold)) : null,
            expected: String(Boolean(expectedRole.expectedBold)),
            isHardInvariant: false,
            noteLabel: `${roleKey}.bold`
          })
        : { status: 'PASS', note: '未限定' };
      roleComparisons.push({
        roleKey,
        actualFont: actualProto.font || '—',
        actualAsciiFont: actualProto.asciiFont || '—',
        actualSz: actualProto.sz || '—',
        actualBold: actualProto.bold ?? '—',
        actualAlign: actualProto.align || '—',
        expectedSz: expectedRole.fontSize || '—',
        expectedBold: expectedRole.expectedBold ?? '—',
        status: (szAdj.status === 'FAIL' || boldAdj.status === 'FAIL')
          ? 'FAIL'
          : ((szAdj.status === 'PASS_WITH_NOTE' || boldAdj.status === 'PASS_WITH_NOTE') ? 'PASS_WITH_NOTE' : 'PASS'),
        note: `${szAdj.note}; ${boldAdj.note}`
      });
    }

    const hasFail = !completenessOk
      || tblWidthAdj.status === 'FAIL'
      || missingCantSplitCount > 0
      || roleComparisons.some((rc) => rc.status === 'FAIL');
    const hasWarn = rowHeightAdj.status === 'PASS_WITH_NOTE'
      || roleComparisons.some((rc) => rc.status === 'PASS_WITH_NOTE');

    docxAudits.push({
      file: entry.file,
      sizeBytes: entry.sizeBytes,
      sectionsCount: t.sectionsCount,
      completeness: `${t.completenessCheck?.passedCount}/${t.completenessCheck?.totalChecks}`,
      tableWidthDxa: t.geometryProfile?.standardTableWidthDxa ?? '—',
      twoColGridDxa: Array.isArray(t.geometryProfile?.standardTwoColGridDxa) ? t.geometryProfile.standardTwoColGridDxa.join(':') : '—',
      rowHeightDxa: t.geometryProfile?.standardRowHeightDxa ?? '—',
      insideBorders: t.geometryProfile?.standardInsideBorders ? `${t.geometryProfile.standardInsideBorders.insideH}/${t.geometryProfile.standardInsideBorders.insideV}` : '—',
      tabTierA: t.typographyProfile?.tabStops?.tierA ?? '—',
      missingCantSplitCount,
      tblWidthAdj,
      rowHeightAdj,
      roleComparisons,
      status: hasFail ? 'FAIL' : (hasWarn ? 'PASS_WITH_NOTE' : 'PASS')
    });
  }

  const pdfAudits = pdfFiles.map((fp) => {
    const m = inspectPdfRenderingMetrics(fp);
    const sizeBytes = fs.existsSync(fp) ? fs.statSync(fp).size : 0;
    const status = !m.available
      ? 'INFO (宿主机缺 pdftotext)'
      : (m.emptyLastPage ? 'FAIL (末页纯空)' : 'PASS');
    return { ...m, sizeBytes, status };
  });

  // 生成详细的 9 层 + L1 策略溯源 + PDF 渲染对照报告
  const md = [];
  md.push(`# ${effectiveModel} 9 层动态拓扑与 L1 策略对照矩阵（Task 2 前置量化账本）\n`);
  md.push(`> **对照基准**：\`EffectiveTopology = 合并(${tplTopo ? path.basename(templatePath) : '产物基准'}, L1 UserPolicy)\``);
  md.push(`> **L1 策略溯源 (\`provenance\`)**：\`alignMode=${provenance.alignMode || 'unset'}\` | \`multiColKvAlignMode=${provenance.multiColKvAlignMode || 'unset'}\` | \`fullWidthAlignMode=${provenance.fullWidthAlignMode || 'unset'}\` | \`indentStepDxa=${provenance.indentStepDxa || 'unset'}\` | \`tierA=${provenance.tierA || 'unset'}\`\n`);

  md.push(`## 一、全量 DOCX 9 层几何与结构守恒对比（${docxAudits.length} 份）\n`);
  md.push(`| DOCX 文件名 | 字节数 | 9层完备性 | 标准表宽 (dxa) | 两列网格 | 标准行高 (dxa) | 内框 | Seq TabA | 缺 \`cantSplit\` 行数 | 综合判定 |`);
  md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
  for (const d of docxAudits) {
    md.push(`| \`${d.file}\` | ${d.sizeBytes} | ${d.completeness} | ${d.tableWidthDxa} | ${d.twoColGridDxa} | ${d.rowHeightDxa} | ${d.insideBorders} | ${d.tabTierA} | ${d.missingCantSplitCount} | ${d.status} |`);
  }
  md.push('');

  md.push(`## 二、分角色统一参数对照明细（\`resolveUnifiedRoleParam\`，允许 \`PARENT_LABEL\` 与 \`SUB_LABEL\` 共享字阶字体）\n`);
  for (const d of docxAudits) {
    md.push(`### \`${d.file}\``);
    md.push(`| 角色 (\`roleKey\`) | 实测字体 (CJK / ASCII) | 实测字号 (\`sz\`) | 期望字号 | 实测粗体 | 期望粗体 | 对齐 | 判定与说明 |`);
    md.push(`| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :--- |`);
    for (const rc of d.roleComparisons) {
      md.push(`| \`${rc.roleKey}\` | ${rc.actualFont} / ${rc.actualAsciiFont} | ${rc.actualSz} | ${rc.expectedSz} | ${rc.actualBold} | ${rc.expectedBold} | ${rc.actualAlign} | ${rc.status} (${rc.note}) |`);
    }
    md.push('');
  }

  md.push(`## 三、全量 PDF 物理渲染指标对照（${pdfAudits.length} 份）\n`);
  md.push(`| PDF 文件名 | 字节数 | 页数 | 提取总字符 | 末页字符数 | 末页纯空 | 状态 |`);
  md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: |`);
  for (const p of pdfAudits) {
    md.push(`| \`${p.file}\` | ${p.sizeBytes} | ${p.pageCount ?? '—'} | ${p.totalChars ?? '—'} | ${p.lastPageChars ?? '—'} | ${p.emptyLastPage === null ? '—' : (p.emptyLastPage ? '❌ 是' : '✅ 否')} | ${p.status} |`);
  }
  md.push('');

  return {
    modelCode: effectiveModel,
    effectiveOutlinePolicy: effectiveTopology?.effectiveOutlinePolicy || null,
    docxAudits,
    pdfAudits,
    matrixMarkdown: md.join('\n')
  };
}
