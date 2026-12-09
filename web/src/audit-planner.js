import fs from 'node:fs';
import path from 'node:path';
import { inspectPdfPageFillRatios } from './audit/pdf-metrics.js';

/**
 * 通用前置审计目标规划引擎 (Audit-Driven by Design / ADD)
 * 职责：根据 EffectiveTopology 与 L1 策略动态生成《终审审计目标清单》，通过 IoC 执行文件筛选与 PDF 物理检视。
 */

function derivePageFillBandsFromTopology(effectiveTopology = null, l1Expectations = {}) {
  const pageFmt = effectiveTopology?.pageFormat || null;
  const pageH = Number(pageFmt?.pageSize?.heightDxa || 0);
  const topDxa = Number(pageFmt?.margins?.topDxa ?? 0);
  const botDxa = Number(pageFmt?.margins?.bottomDxa ?? 0);
  const explicitPolicy = l1Expectations?.pageFillPolicy || effectiveTopology?.paginationPolicy || null;

  let topMarginRatio = explicitPolicy?.topMarginRatio !== undefined ? Number(explicitPolicy.topMarginRatio) : null;
  let bottomLimitRatio = explicitPolicy?.bottomLimitRatio !== undefined ? Number(explicitPolicy.bottomLimitRatio) : null;

  if ((!Number.isFinite(topMarginRatio) || topMarginRatio === null) && pageH > 0) {
    topMarginRatio = Math.max(0, Math.min(0.45, topDxa / pageH));
  }
  if ((!Number.isFinite(bottomLimitRatio) || bottomLimitRatio === null) && pageH > 0) {
    bottomLimitRatio = Math.max(0.55, Math.min(1, (pageH - botDxa) / pageH));
  }
  return {
    topMarginRatio: Number.isFinite(topMarginRatio) && topMarginRatio !== null ? topMarginRatio : 0.12,
    bottomLimitRatio: Number.isFinite(bottomLimitRatio) && bottomLimitRatio !== null ? bottomLimitRatio : 0.90,
    minNonFinalPageFillRatio: Number.isFinite(Number(explicitPolicy?.minNonFinalPageFillRatio))
      ? Number(explicitPolicy.minNonFinalPageFillRatio)
      : 0.50
  };
}

export function planAuditTargets(modelCode, sourceFacts = {}, options = {}) {
  const model = modelCode || sourceFacts?.modelCode || 'DOCUMENT';
  const isDomainFlag = typeof sourceFacts?.ghs?.isHazardous === 'boolean'
    ? sourceFacts.ghs.isHazardous
    : (typeof sourceFacts?.isHazardous === 'boolean' ? sourceFacts.isHazardous : null);
  const effectiveTopology = options.effectiveTopology || null;
  const l1Expectations = options.l1Policy?.auditExpectations || options.sectionExpectations || {};
  const expectedFiles = Array.isArray(options.expectedFiles) ? options.expectedFiles : [];
  const pageFillPolicy = derivePageFillBandsFromTopology(effectiveTopology, l1Expectations);

  return {
    modelCode: model,
    createdAt: new Date().toISOString(),
    ...(isDomainFlag !== null ? { isHazardous: isDomainFlag } : {}),
    targets: {
      global: {
        canonicalDeliverablesCount: options.canonicalDeliverablesCount ?? expectedFiles.length,
        expectedFiles,
        ...(options.deliverablePattern ? { deliverablePattern: String(options.deliverablePattern) } : {}),
        zeroJunkFiles: true,
        maxTimestampDifferenceSeconds: l1Expectations.maxTimestampDifferenceSeconds ?? 300,
        opcContentTypesVerified: true,
        disallowedScriptCheck: options.disallowedScriptCheck ?? options.zeroChineseInEnglish ?? true,
        assertNoEmptyTrailingPage: options.assertNoEmptyTrailingPage ?? true,
        pageFillPolicy,
        ...(effectiveTopology?.geometryProfile ? { geometryProfile: effectiveTopology.geometryProfile } : {}),
        ...(effectiveTopology?.typographyProfile ? { typographyProfile: effectiveTopology.typographyProfile } : {})
      },
      sections: l1Expectations.sections || {}
    }
  };
}

export async function verifyAuditContract(targetDir, contract, options = {}) {
  const model = contract.modelCode;
  const targets = contract.targets || {};
  const fileIo = options.fileIo || fs;

  const results = {
    success: true,
    modelCode: model,
    targetDir,
    failCount: 0,
    failures: [],
    passes: [],
    warnings: []
  };

  const assert = (cond, msg, detail = null) => {
    if (!cond) {
      results.success = false;
      results.failCount++;
      results.failures.push({ msg, detail });
    } else {
      results.passes.push(msg);
    }
  };

  if (!targetDir || !fileIo.existsSync(targetDir)) {
    assert(false, `目标交付目录不存在: ${targetDir}`);
    return results;
  }

  const allFiles = fileIo.readdirSync(targetDir);
  const expectedFiles = Array.isArray(targets.global?.expectedFiles) ? targets.global.expectedFiles : [];
  const expectedSet = new Set(expectedFiles);
  const patSrc = options.deliverablePattern || targets.global?.deliverablePattern || null;
  const patRe = patSrc ? (patSrc instanceof RegExp ? patSrc : new RegExp(String(patSrc), 'i')) : null;
  const filePredicate = typeof options.deliverablePredicate === 'function'
    ? options.deliverablePredicate
    : (patRe
        ? (f) => patRe.test(f)
        : (expectedSet.size > 0 ? (f) => expectedSet.has(f) : () => false));

  const matchedDeliverables = allFiles.filter(filePredicate);
  const expectedCount = Number(targets.global?.canonicalDeliverablesCount ?? expectedFiles.length);
  if (expectedCount > 0 || matchedDeliverables.length > 0 || typeof options.deliverablePredicate === 'function' || patRe) {
    assert(
      matchedDeliverables.length === expectedCount,
      `G-01 纯度门禁: 正式交付物应严格等于 ${expectedCount}，实测: ${matchedDeliverables.length}`
    );
  }

  for (const exp of expectedFiles) {
    assert(allFiles.includes(exp), `G-01 交付物存在性: ${exp}`);
  }

  const stats = matchedDeliverables.map((f) => fileIo.statSync(path.join(targetDir, f)));
  if (stats.length > 0) {
    const mtimes = stats.map((s) => s.mtimeMs);
    const diffSec = (Math.max(...mtimes) - Math.min(...mtimes)) / 1000;
    const maxDiff = Number(targets.global?.maxTimestampDifferenceSeconds ?? 300);
    assert(
      diffSec <= maxDiff,
      `G-36 时间戳同步性: 交付物时间差严禁超 ${maxDiff}s (实测: ${diffSec.toFixed(1)}s)`
    );
  }

  const pdfFiles = matchedDeliverables.filter((f) => /\.pdf$/i.test(f));
  const pdfInspector = typeof options.pdfBlankPageInspector === 'function'
    ? options.pdfBlankPageInspector
    : ((pdfPath, bands) => inspectPdfPageFillRatios(pdfPath, bands));
  const pageBands = options.pageFillPolicy || targets.global?.pageFillPolicy || { topMarginRatio: 0.12, bottomLimitRatio: 0.90 };

  for (const pdfFile of pdfFiles) {
    const pdfPath = path.join(targetDir, pdfFile);
    try {
      const probe = await pdfInspector(pdfPath, pageBands);
      if (probe && Array.isArray(probe.pageFills) && probe.available) {
        const lastFill = probe.pageFills[probe.pageFills.length - 1];
        const hasBody = Boolean(lastFill && (lastFill.fillRatio > 0 || Number(lastFill.blockCount || 0) > 0));
        assert(hasBody, `G-40 避免末页纯空门禁: ${pdfFile} 最后一页必须包含主体内容`);
      } else if (typeof probe?.bodyBlocksCount === 'number') {
        assert(probe.bodyBlocksCount > 0, `G-40 避免末页纯空门禁: ${pdfFile} 最后一页必须包含主体内容，实测: ${probe.bodyBlocksCount}`);
      } else {
        assert(false, `G-40 PDF 末页物理探测失败 (Fail-Closed): ${pdfFile} (${(probe?.errors || []).join('; ') || 'UNAVAILABLE'})`);
      }
    } catch (e) {
      assert(false, `PDF 末页空白检测执行异常 (${pdfFile}): ${e?.message || e}`);
    }
  }

  const bilingualAuditor = options.bilingualFidelityAuditor || contract.bilingualFidelityAuditor || null;
  const cnDocx = targets.global?.cnDocxPath || null;
  const enDocx = targets.global?.enDocxPath || null;
  if (typeof bilingualAuditor === 'function' && cnDocx && enDocx && fileIo.existsSync(cnDocx) && fileIo.existsSync(enDocx)) {
    try {
      const biRes = await bilingualAuditor(cnDocx, enDocx);
      assert(biRes.success, `双语 1:1 物理对账终审门禁 (Passes: ${biRes.passes}/${biRes.totalAssertions})`, biRes.failures);
    } catch (e) {
      assert(false, `双语对账终审门禁执行异常: ${e.message}`);
    }
  }

  return results;
}
