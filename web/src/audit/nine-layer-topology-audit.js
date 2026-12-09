import fs from 'node:fs';
import path from 'node:path';
import { recognizeTemplateTopology } from '../template-topology-recognizer.js';
import { buildEffectiveTopology, resolveUnifiedRoleParam } from '../topology-classification-schema.js';
import { projectAuditTargetTopology } from '../topology-audit-primitives.js';
import { estimateTopologyRowVisualLines } from '../topology-pagination-primitives.js';
import { discoverDeliverablesInDir } from './four-layer-content-audit.js';
import { inspectPdfRenderingMetrics } from './pdf-metrics.js';

export { inspectPdfRenderingMetrics };

const EN_DELIVERABLE_NAME_RE = /(?:^|[\s_.-])EN(?:[\s_.-]|$)|\bEnglish\b/i;

const AUDITED_ROLES = Object.freeze([
  'SECTION_HEADER',
  'TABLE_HEADER',
  'SEQUENCED_LABEL',
  'PARENT_LABEL',
  'SUB_LABEL',
  'VALUE',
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

  // Note: duplicated inspectPdfRenderingMetrics body removed and imported from ./pdf-metrics.js SSOT.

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
  const provenance = effectiveTopology?.provenance || effectiveTopology?.effectiveOutlinePolicy?.provenance || {};

  const docxAudits = [];
  for (const entry of docxTopologies) {
    const t = entry.topo;
    const isEn = EN_DELIVERABLE_NAME_RE.test(entry.file);
    const entryPolicy = isEn ? policyEn : policyZh;
    const entryEffectiveTopology = isEn ? effectiveTopologyEn : effectiveTopologyZh;
    const entryProvenance = entryEffectiveTopology?.provenance || entryEffectiveTopology?.effectiveOutlinePolicy?.provenance || provenance;
    const rawMaxCantSplit = entryPolicy?.paginationPolicy?.maxCantSplitVisualLines
      ?? entryEffectiveTopology?.effectivePaginationPolicy?.maxCantSplitVisualLines
      ?? entryEffectiveTopology?.paginationPolicy?.maxCantSplitVisualLines
      ?? entryPolicy?.maxCantSplitVisualLines;
    const maxCantSplitVisualLines = (rawMaxCantSplit !== undefined && rawMaxCantSplit !== null)
      ? Number(rawMaxCantSplit)
      : null;
    const defaultValSz = Number(t.typographyProfile?.valueFontSize || entryEffectiveTopology?.typographyProfile?.valueFontSize || 0) || null;
    const docStdTableW = Number(t.geometryProfile?.standardTableWidthDxa || entryEffectiveTopology?.geometryProfile?.standardTableWidthDxa || 0) || null;
    const twoColValW = Number(t.geometryProfile?.standardTwoColGridDxa?.[1] || entryEffectiveTopology?.geometryProfile?.standardTwoColGridDxa?.[1] || 0) || null;

    const allBodyRowContexts = [];
    for (const sec of (t.sections || [])) {
      const startIdx = sec.hasExternalTitle ? 0 : 1;
      const secTableW = (typeof sec.tableWidth === 'object' && sec.tableWidth !== null
        ? Number(sec.tableWidth.w)
        : Number(sec.tableWidth)) || docStdTableW || 0;
      const secColWidths = Array.isArray(sec.columnWidths)
        ? sec.columnWidths.map(Number).filter((w) => Number.isFinite(w) && w > 0)
        : [];
      for (const r of (sec.rows || [])) {
        if (Number(r.rowIndex || 0) < startIdx) continue;
        const cells = Array.isArray(r.cells) ? r.cells : [];
        const hasAllCellWidths = cells.length > 0 && cells.every((c, ci) =>
          Number(c?.widthTwips ?? c?.styleProto?.widthTwips ?? c?.widthDxa ?? c?.tcW ?? 0) > 400
          || (cells.length > 1 && Number(secColWidths[ci] || 0) > 400)
        );
        const rowFallbackColW = cells.length === 1
          ? ((secColWidths.length === 1
              ? secColWidths[0]
              : (secTableW || secColWidths.reduce((a, b) => a + b, 0) || secColWidths[0])) || twoColValW || 0)
          : (secColWidths[secColWidths.length - 1] || (secTableW ? Math.round(secTableW / Math.max(1, cells.length)) : (twoColValW || 0)));
        allBodyRowContexts.push({
          row: r,
          hasWidth: hasAllCellWidths || rowFallbackColW > 400,
          colWidthFallback: rowFallbackColW,
          secColWidths: cells.length > 1 ? secColWidths : null
        });
      }
    }

    const canEvaluateCantSplit = Boolean(
      Number.isFinite(maxCantSplitVisualLines)
      && maxCantSplitVisualLines > 0
      && defaultValSz
      && allBodyRowContexts.every((ctx) => ctx.hasWidth)
    );
    const cantSplitEvaluationSkipped = allBodyRowContexts.length > 0 && !canEvaluateCantSplit;
    const shortBodyRows = canEvaluateCantSplit
      ? allBodyRowContexts
          .filter((ctx) => estimateTopologyRowVisualLines(ctx.row, {
            defaultColWidthDxa: ctx.colWidthFallback,
            defaultFontSizeHalfPt: defaultValSz,
            sectionColWidthsDxa: ctx.secColWidths
          }) <= maxCantSplitVisualLines)
          .map((ctx) => ctx.row)
      : [];
    const oversizedCantSplitCount = canEvaluateCantSplit
      ? allBodyRowContexts.filter((ctx) => ctx.row.cantSplit === true && estimateTopologyRowVisualLines(ctx.row, {
          defaultColWidthDxa: ctx.colWidthFallback,
          defaultFontSizeHalfPt: defaultValSz,
          sectionColWidthsDxa: ctx.secColWidths
        }) > maxCantSplitVisualLines).length
      : 0;
    const missingCantSplitCount = shortBodyRows.filter((r) => r.cantSplit === false).length;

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

    // 角色统一参数对照（严格按章节容器作用域匹配 isOutline，禁止把 Outline 预期串漏到 KV 模态原型）
    const nonOutlineSections = (t.sections || []).filter((s) => s.layoutType !== 'FULL_WIDTH_OUTLINE' && !s.capabilities?.isFullWidthOutline);
    const outlineSections = (t.sections || []).filter((s) => s.layoutType === 'FULL_WIDTH_OUTLINE' || s.capabilities?.isFullWidthOutline);
    const pickScopedProto = (secs, roleKey) => {
      for (const s of secs) {
        if (s?.stylePrototypes?.[roleKey]) return s.stylePrototypes[roleKey];
      }
      return null;
    };
    const roleComparisons = [];
    for (const roleKey of AUDITED_ROLES) {
      const checksToRun = [];
      if (outlineSections.length > 0 || nonOutlineSections.length > 0) {
        const outlineProto = pickScopedProto(outlineSections, roleKey);
        const nonOutlineProto = pickScopedProto(nonOutlineSections, roleKey);
        if (nonOutlineProto) checksToRun.push({ proto: nonOutlineProto, isOutline: false, scopeTag: 'grid' });
        if (outlineProto) checksToRun.push({ proto: outlineProto, isOutline: true, scopeTag: 'outline' });
      }
      if (checksToRun.length === 0 && t.stylePrototypes?.[roleKey]) {
        checksToRun.push({ proto: t.stylePrototypes[roleKey], isOutline: roleKey === 'VALUE_LINE', scopeTag: 'global' });
      }
      for (const { proto: actualProto, isOutline, scopeTag } of checksToRun) {
        const expectedRole = resolveUnifiedRoleParam(entryEffectiveTopology, roleKey, { isOutline });
        const szAdj = adjudicateTopologyParam({
          actual: actualProto.sz ? Number(actualProto.sz) : null,
          expected: expectedRole.fontSize ? Number(expectedRole.fontSize) : null,
          tolerance: 0,
          provenance: entryProvenance.fontSize || (entryPolicy?.outlineAlignment?.fontSize !== undefined ? 'overridden_by_policy' : 'from_template'),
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
          scope: scopeTag,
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
    }

    const hasFail = !completenessOk
      || tblWidthAdj.status === 'FAIL'
      || missingCantSplitCount > 0
      || roleComparisons.some((rc) => rc.status === 'FAIL');
    const hasWarn = rowHeightAdj.status === 'PASS_WITH_NOTE'
      || oversizedCantSplitCount > 0
      || cantSplitEvaluationSkipped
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
      oversizedCantSplitCount,
      cantSplitEvaluationSkipped,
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
  md.push(`| DOCX 文件名 | 字节数 | 9层完备性 | 标准表宽 (dxa) | 两列网格 | 标准行高 (dxa) | 内框 | Seq TabA | 缺 / 超长 \`cantSplit\` 行数 | 综合判定 |`);
  md.push(`| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: | :---: |`);
  for (const d of docxAudits) {
    const csCell = d.cantSplitEvaluationSkipped ? '未配置策略' : `${d.missingCantSplitCount} / ${d.oversizedCantSplitCount}`;
    md.push(`| \`${d.file}\` | ${d.sizeBytes} | ${d.completeness} | ${d.tableWidthDxa} | ${d.twoColGridDxa} | ${d.rowHeightDxa} | ${d.insideBorders} | ${d.tabTierA} | ${csCell} | ${d.status} |`);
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
