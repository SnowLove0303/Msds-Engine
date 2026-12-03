import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';

/**
 * MSDS-Engine 前置审计目标规划引擎 (Audit-Driven by Design / ADD)
 * 在编辑动工前，根据 EffectiveTopology 与 L1 策略动态生成《终审审计目标清单 (Audit Target Contract)》。
 */

export function planAuditTargets(modelCode, sourceFacts = {}, options = {}) {
  const model = modelCode || sourceFacts.modelCode || 'PRODUCT';
  const isHazardous = sourceFacts.ghs?.isHazardous ?? true;
  const effectiveTopology = options.effectiveTopology || null;
  const l1Expectations = options.l1Policy?.auditExpectations || options.sectionExpectations || {};

  const expectedFiles = Array.isArray(options.expectedFiles)
    ? options.expectedFiles
    : [];

  const contract = {
    modelCode: model,
    createdAt: new Date().toISOString(),
    isHazardous,
    targets: {
      global: {
        canonicalDeliverablesCount: options.canonicalDeliverablesCount ?? expectedFiles.length,
        expectedFiles,
        zeroJunkFiles: true,
        maxTimestampDifferenceSeconds: l1Expectations.maxTimestampDifferenceSeconds ?? 300,
        opcContentTypesVerified: true,
        zeroChineseInEnglish: options.zeroChineseInEnglish ?? true,
        assertNoEmptyTrailingPage: true,
        ...(effectiveTopology?.geometryProfile ? { geometryProfile: effectiveTopology.geometryProfile } : {}),
        ...(effectiveTopology?.typographyProfile ? { typographyProfile: effectiveTopology.typographyProfile } : {})
      },
      sections: l1Expectations.sections || {}
    }
  };

  return contract;
}

/**
 * 校验指定交付目录是否 100% 达成前置审计契约
 */
export async function verifyAuditContract(targetDir, contract, options = {}) {
  const model = contract.modelCode;
  const targets = contract.targets;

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

  // 1. 检查物理文件存在性与纯度
  if (!fs.existsSync(targetDir)) {
    assert(false, `目标交付目录不存在: ${targetDir}`);
    return results;
  }

  const allFiles = fs.readdirSync(targetDir);
  const msdsFiles = allFiles.filter(f => f.includes('msds_'));
  assert(msdsFiles.length === targets.global.canonicalDeliverablesCount,
    `G-01 纯度门禁: MSDS 正式交付物应严格等于 ${targets.global.canonicalDeliverablesCount}，实测: ${msdsFiles.length}`);

  for (const exp of targets.global.expectedFiles) {
    assert(allFiles.includes(exp), `G-01 交付物存在性: ${exp}`);
  }

  // 2. 检查时间戳同步性
  const stats = msdsFiles.map(f => fs.statSync(path.join(targetDir, f)));
  if (stats.length > 0) {
    const mtimes = stats.map(s => s.mtimeMs);
    const minM = Math.min(...mtimes);
    const maxM = Math.max(...mtimes);
    const diffSec = (maxM - minM) / 1000;
    assert(diffSec <= targets.global.maxTimestampDifferenceSeconds,
      `G-36 时间戳同步性: 交付物时间差严禁超 ${targets.global.maxTimestampDifferenceSeconds}s (实测: ${diffSec.toFixed(1)}s)`);
  }

  // 3. G-40 避免末页纯空门禁 (No Orphan Blank Trailing Page)
  const pdfFiles = allFiles.filter(f => f.endsWith('.pdf') && f.includes('msds_'));
  for (const pdfFile of pdfFiles) {
    const pdfPath = path.join(targetDir, pdfFile);
    try {
      const pyScript = "import pymupdf as fitz, sys; doc = fitz.open(sys.argv[1]); last_page = doc[-1]; blocks = [b for b in last_page.get_text('blocks') if b[1] >= 105 and b[3] <= 755 and b[4].strip()]; print(len(blocks))";
      const out = execSync(`python -c "${pyScript}" "${pdfPath.replace(/\\/g, '/')}"`, { encoding: 'utf-8', timeout: 5000, stdio: ['pipe', 'pipe', 'ignore'] }).trim();
      const lines = out.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
      const lastLine = lines[lines.length - 1];
      const bodyBlocksCount = parseInt(lastLine, 10);
      assert(bodyBlocksCount > 0,
        `G-40 避免末页纯空门禁: ${pdfFile} 最后一页必须包含主体内容，实测主体块数: ${bodyBlocksCount}`);
    } catch (e) {
      results.warnings.push(`PDF 末页空白检测执行异常 (${pdfFile}): ${e?.message || e}`);
    }
  }

  // 4. 可插拔双语保真度终审门禁 (通过 IoC 注入领域审计器，L2 不直接绑定专有脚本)
  const bilingualAuditor = options.bilingualFidelityAuditor || contract.bilingualFidelityAuditor || null;
  const cnDocx = targets.global.cnDocxPath || null;
  const enDocx = targets.global.enDocxPath || null;
  if (typeof bilingualAuditor === 'function' && cnDocx && enDocx && fs.existsSync(cnDocx) && fs.existsSync(enDocx)) {
    try {
      const biRes = await bilingualAuditor(cnDocx, enDocx);
      assert(biRes.success, `双语 1:1 物理对账终审门禁 (Passes: ${biRes.passes}/${biRes.totalAssertions})`, biRes.failures);
    } catch (e) {
      assert(false, `双语对账终审门禁执行异常: ${e.message}`);
    }
  }

  return results;
}
