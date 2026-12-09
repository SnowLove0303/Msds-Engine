/**
 * L2 参数化机械拓扑合规审计器 (audit/mechanical-param-audit.js)
 * 职责：9 维拓扑参数对齐、用户策略冲突检测、阶段合规与源文件覆盖率纯审计（无硬盘写入）。
 */

import fs from 'node:fs';
import {
  projectAuditTargetTopology,
  sanitizeAuditRolePrototypes,
  resolveAuditSectionExpectation
} from '../topology-audit-primitives.js';
import { resolveOutlineAllowedIndents } from '../topology-classification-schema.js';

export function createAuditCollector(toleranceConfig = {}) {
  const checks = [];
  const findings = [];

  const getTolerance = (key) => {
    const val = Number(toleranceConfig?.[key]);
    return Number.isFinite(val) && val >= 0 ? val : 0;
  };

  const record = (pass, { param, expected = null, actual = null, ruleId, severity = 'ERROR', sectionNumber = null, message }) => {
    checks.push({ param, expectedX: expected, actual, ok: Boolean(pass) });
    if (!pass) {
      findings.push({
        ruleId,
        severity,
        ...(sectionNumber !== null ? { sectionNumber } : {}),
        message
      });
    }
    return Boolean(pass);
  };

  const checkEqual = (actual, expected, opts) => {
    if (expected === null || expected === undefined || expected === '') return true;
    if (actual === null || actual === undefined || actual === '') {
      return record(false, { ...opts, expected, actual: actual ?? 'MISSING' });
    }
    return record(String(actual) === String(expected), { ...opts, expected, actual });
  };

  const checkNum = (actual, expected, tolKeyOrVal, opts) => {
    const exp = Number(expected);
    const allowZero = Boolean(opts?.allowZero);
    if (!Number.isFinite(exp) || (allowZero ? exp < 0 : exp <= 0)) return true;
    const act = Number(actual);
    if (!Number.isFinite(act)) {
      return record(false, { ...opts, expected: exp, actual: actual ?? 'MISSING' });
    }
    const tol = typeof tolKeyOrVal === 'string'
      ? getTolerance(tolKeyOrVal)
      : (Number.isFinite(Number(tolKeyOrVal)) ? Number(tolKeyOrVal) : 0);
    return record(Math.abs(act - exp) <= tol, { ...opts, expected: exp, actual: act });
  };

  const checkBool = (actual, expected, opts) => {
    if (expected === undefined || expected === null) return true;
    return record(Boolean(actual) === Boolean(expected), { ...opts, expected: Boolean(expected), actual: Boolean(actual) });
  };

  const compareObjectFields = (actualObj, expectedObj, { prefix, ruleId, severity = 'WARNING', tolKey = null, sectionNumber = null }) => {
    if (!expectedObj || typeof expectedObj !== 'object') return;
    for (const [k, expVal] of Object.entries(expectedObj)) {
      if (expVal === null || expVal === undefined || typeof expVal === 'object') continue;
      const actVal = actualObj?.[k];
      if (typeof expVal === 'boolean') {
        checkBool(actVal, expVal, {
          param: `${prefix}.${k}`,
          ruleId,
          severity,
          sectionNumber,
          message: `${prefix}.${k} (${Boolean(actVal)}) 不符合目标拓扑 (${expVal})`
        });
      } else if (typeof expVal === 'number') {
        checkNum(actVal, expVal, tolKey, {
          param: `${prefix}.${k}`,
          ruleId,
          severity,
          sectionNumber,
          message: `${prefix}.${k} (${actVal ?? 'MISSING'}) 偏离目标拓扑 (${expVal})`
        });
      } else {
        checkEqual(actVal, expVal, {
          param: `${prefix}.${k}`,
          ruleId,
          severity,
          sectionNumber,
          message: `${prefix}.${k} (${actVal ?? 'MISSING'}) 不符合目标拓扑 (${expVal})`
        });
      }
    }
  };

  return { checks, findings, record, checkEqual, checkNum, checkBool, compareObjectFields, getTolerance };
}

export function compareNestedStyleMap(c, actualMap, expectedMap, { prefix, ruleId, severity = 'WARNING', sectionNumber = null }) {
  if (!expectedMap || typeof expectedMap !== 'object') return;
  for (const [entryKey, expSpec] of Object.entries(expectedMap)) {
    if (!expSpec || typeof expSpec !== 'object') continue;
    c.compareObjectFields(actualMap?.[entryKey], expSpec, {
      prefix: `${prefix}.${entryKey}`,
      ruleId,
      severity,
      sectionNumber
    });
  }
}

export function resolveConnectedUserPolicy({ userPolicy = null } = {}) {
  if (userPolicy && typeof userPolicy === 'object') return userPolicy;
  return {};
}

export function detectTopologyPolicyConflicts(rawTopology = null, userPolicy = null, { conflictResolutions = {} } = {}) {
  if (!rawTopology || !userPolicy || typeof userPolicy !== 'object') {
    return { ok: true, conflicts: [], findings: [] };
  }

  const rawTypo = rawTopology.typographyProfile || rawTopology.typography || {};
  const rawOutline = rawTypo.outlineAlignmentPolicy || {};
  const rawGeo = rawTopology.geometryProfile || {};
  const policyOutline = (userPolicy.outlineAlignment && typeof userPolicy.outlineAlignment === 'object')
    ? userPolicy.outlineAlignment
    : {};

  const mergedPolicyScalars = { ...userPolicy, ...policyOutline };
  const rawLookup = { ...rawGeo, ...rawTypo, ...rawOutline };
  if (rawLookup.valueFontSize !== undefined && rawLookup.fontSize === undefined) {
    rawLookup.fontSize = rawLookup.valueFontSize;
  }
  if (rawLookup.standardTableWidthDxa !== undefined && rawLookup.colWidthDxa === undefined) {
    rawLookup.colWidthDxa = rawLookup.standardTableWidthDxa;
  }

  const conflicts = [];
  const findings = [];

  for (const [key, polVal] of Object.entries(mergedPolicyScalars)) {
    if (polVal === undefined || polVal === null || typeof polVal === 'object') continue;
    const rawVal = rawLookup[key];
    if (rawVal === undefined || rawVal === null) continue;
    if (String(rawVal) === String(polVal)) continue;
    if (conflictResolutions && conflictResolutions[key] !== undefined) continue;

    const conflict = {
      param: key,
      topologyValue: rawVal,
      userPolicyValue: polVal,
      businessImpact: `模板拓扑规定 ${key}=${rawVal}，但用户执行策略规定 ${key}=${polVal}，二者冲突且尚未经用户业务裁定。`
    };
    conflicts.push(conflict);
    findings.push({
      ruleId: 'POLICY_TOPOLOGY_CONFLICT_REQUIRES_RULING',
      severity: 'ERROR',
      message: `${conflict.businessImpact} 请从业务角度确认采用模板拓扑还是用户执行策略。`
    });
  }

  return { ok: conflicts.length === 0, conflicts, findings };
}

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

  return { ok: findings.length === 0, stageChecks, findings };
}

export function auditSourceContextCoverage({ sourcePath = null, context1 = null, templateProfile = null, fileIo = fs } = {}) {
  const c = createAuditCollector(templateProfile?.auditTolerances || {});
  if (sourcePath !== null) {
    const exists = Boolean(sourcePath && fileIo.existsSync(sourcePath));
    c.record(exists, {
      param: 'source.exists',
      expected: true,
      actual: exists,
      ruleId: 'SRC_FILE_MISSING',
      severity: 'ERROR',
      message: `源文件不存在: ${sourcePath || '(empty)'}`
    });
  }
  const secObj = context1?.sections || {};
  const extractedCount = Object.keys(secObj).length;
  const expectedSections = Array.isArray(templateProfile?.sections) && templateProfile.sections.length > 0
    ? templateProfile.sections.map((s) => Number(s.sectionNumber)).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  c.record(extractedCount > 0, {
    param: 'context1.sectionsCount',
    expected: expectedSections.length || '>=1',
    actual: extractedCount,
    ruleId: 'SRC_SECTIONS_EMPTY',
    severity: 'ERROR',
    message: `Context1 未抽取到有效章节 (sectionsCount=${extractedCount})`
  });
  for (const sNum of expectedSections) {
    const hasSec = Boolean(secObj[sNum] || secObj[String(sNum)]);
    c.record(hasSec, {
      param: `context1.section[${sNum}]`,
      expected: true,
      actual: hasSec,
      ruleId: 'SRC_SECTION_MISSING',
      severity: 'WARNING',
      sectionNumber: sNum,
      message: `Context1 缺少模板定义的第 ${sNum} 节`
    });
  }
  return {
    ok: c.findings.filter((f) => f.severity === 'ERROR').length === 0,
    checks: c.checks,
    findings: c.findings
  };
}

export function auditTopologyParameterConformance(outputTopology, targetTopology, { toleranceConfig = null, ctx2Structured = null, userPolicy = null } = {}) {
  if (!outputTopology || !targetTopology) {
    const missingFindings = [];
    if (!outputTopology) missingFindings.push({ ruleId: 'TOPO_OUTPUT_MISSING', severity: 'ERROR', message: '缺少产出物拓扑对象' });
    if (!targetTopology) missingFindings.push({ ruleId: 'TOPO_TARGET_MISSING', severity: 'ERROR', message: '缺少目标拓扑基线对象 (targetTopology)' });
    return { ok: false, checks: [], findings: missingFindings };
  }

  const auditTarget = projectAuditTargetTopology(targetTopology, userPolicy);
  const effectiveTols = toleranceConfig || auditTarget.auditTolerances || userPolicy?.auditTolerances || {};
  const c = createAuditCollector(effectiveTols);

  if (auditTarget.docDefaults && outputTopology.docDefaults) {
    c.compareObjectFields(outputTopology.docDefaults, auditTarget.docDefaults, {
      prefix: 'docDefaults',
      ruleId: 'TOPO_PARAM_DOC_DEFAULT_MISMATCH',
      severity: 'WARNING',
      tolKey: 'lineSpacing'
    });
  }

  if (auditTarget.pageFormat && outputTopology.pageFormat) {
    const tp = auditTarget.pageFormat;
    const op = outputTopology.pageFormat;
    c.compareObjectFields(op.pageSize, tp.pageSize, {
      prefix: 'pageFormat.pageSize',
      ruleId: 'TOPO_PARAM_PAGE_SIZE_MISMATCH',
      severity: 'ERROR',
      tolKey: 'pageDxa'
    });
    c.compareObjectFields(op.margins, tp.margins, {
      prefix: 'pageFormat.margins',
      ruleId: 'TOPO_PARAM_MARGIN_MISMATCH',
      severity: 'WARNING',
      tolKey: 'marginDxa'
    });
    if (tp.titlePg !== undefined) {
      c.checkBool(op.titlePg, tp.titlePg, {
        param: 'pageFormat.titlePg',
        ruleId: 'TOPO_PARAM_TITLEPG_MISMATCH',
        severity: 'WARNING',
        message: `首页不同设置 titlePg (${op.titlePg}) 不符合目标拓扑 (${tp.titlePg})`
      });
    }
  }

  if (auditTarget.headerFooterTopology && outputTopology.headerFooterTopology) {
    const thf = auditTarget.headerFooterTopology;
    const ohf = outputTopology.headerFooterTopology;
    if (thf.found) {
      c.checkBool(ohf.found, true, {
        param: 'headerFooter.found',
        ruleId: 'TOPO_PARAM_HF_MISSING',
        severity: 'ERROR',
        message: '产出物缺失目标拓扑规定的页眉/页脚对象'
      });
    }
    const targetHeaderSlots = (thf.headers || []).reduce((acc, h) => acc + (h.slots?.length || 0), 0);
    const outHeaderSlots = (ohf.headers || []).reduce((acc, h) => acc + (h.slots?.length || 0), 0);
    if (targetHeaderSlots > 0) {
      c.record(outHeaderSlots > 0, {
        param: 'header.slotsCount',
        expected: targetHeaderSlots,
        actual: outHeaderSlots,
        ruleId: 'TOPO_PARAM_HEADER_SLOTS_MISSING',
        severity: 'ERROR',
        message: `产出物页眉插槽数 (${outHeaderSlots}) 缺失（目标 ${targetHeaderSlots}）`
      });
    }
    const targetFooterSlots = (thf.footers || []).reduce((acc, f) => acc + (f.slots?.length || 0), 0);
    const outFooterSlots = (ohf.footers || []).reduce((acc, f) => acc + (f.slots?.length || 0), 0);
    if (targetFooterSlots > 0) {
      c.record(outFooterSlots > 0, {
        param: 'footer.slotsCount',
        expected: targetFooterSlots,
        actual: outFooterSlots,
        ruleId: 'TOPO_PARAM_FOOTER_SLOTS_MISSING',
        severity: 'WARNING',
        message: `产出物页脚插槽数 (${outFooterSlots}) 缺失（目标 ${targetFooterSlots}）`
      });
    }
  }

  if (auditTarget.bodyFlow && outputTopology.bodyFlow && Number(auditTarget.bodyFlow.preambleBlocksCount) > 0) {
    c.record(Number(outputTopology.bodyFlow.preambleBlocksCount || 0) > 0, {
      param: 'bodyFlow.preambleBlocksCount',
      expected: `>=1 (target=${auditTarget.bodyFlow.preambleBlocksCount})`,
      actual: outputTopology.bodyFlow.preambleBlocksCount || 0,
      ruleId: 'TOPO_PARAM_PREAMBLE_MISSING',
      severity: 'WARNING',
      message: '产出物缺失目标拓扑规定的前置序言区块 (preambleBlocks)'
    });
  }

  const expectedGlobalWidth = Number(auditTarget.geometryProfile?.standardTableWidthDxa || 0);
  const targetSections = Array.isArray(auditTarget.sections) ? auditTarget.sections : [];
  const outSections = Array.isArray(outputTopology.sections) ? outputTopology.sections : [];

  if (expectedGlobalWidth > 0) {
    for (const sec of outSections) {
      const actualWidth = Number(sec.tableWidthDxa || sec.tableWidth || 0);
      if (actualWidth > 0) {
        c.checkNum(actualWidth, expectedGlobalWidth, 'tableWidthDxa', {
          param: `section[${sec.sectionNumber}].tableWidthDxa`,
          ruleId: 'TOPO_PARAM_TABLE_WIDTH_DRIFT',
          severity: 'ERROR',
          sectionNumber: sec.sectionNumber,
          message: `Section ${sec.sectionNumber} 表格总宽 (${actualWidth} dxa) 偏离目标拓扑统一参数 (${expectedGlobalWidth} dxa)`
        });
      }
    }
  }

  for (const tSec of targetSections) {
    const sNum = tSec.sectionNumber;
    const oSec = outSections.find((s) => Number(s.sectionNumber) === Number(sNum));
    if (!oSec) {
      c.record(false, {
        param: `section[${sNum}]`,
        expected: 'PRESENT',
        actual: 'MISSING',
        ruleId: 'TOPO_SECTION_MISSING',
        severity: 'ERROR',
        sectionNumber: sNum,
        message: `产出物缺失目标拓扑规定的区块 Section ${sNum}`
      });
      continue;
    }

    const tColCount = Number(tSec.columnCount || tSec.columnWidths?.length || 0);
    const oColCount = Number(oSec.columnCount || oSec.columnWidths?.length || 0);
    if (tColCount > 0 && oColCount > 0) {
      c.record(oColCount >= 1 && oColCount <= tColCount, {
        param: `section[${sNum}].columnCount`,
        expected: `1..${tColCount}`,
        actual: oColCount,
        ruleId: 'TOPO_PARAM_COL_COUNT_MISMATCH',
        severity: 'ERROR',
        sectionNumber: sNum,
        message: `Section ${sNum} 列数 (${oColCount}) 超出目标拓扑最大列数上限 (${tColCount})`
      });
    }

    const stdTblWidth = Number(auditTarget.geometryProfile?.standardTableWidthDxa || 0);
    const tSecWidth = stdTblWidth > 0 ? stdTblWidth : Number(tSec.tableWidth || tSec.tableWidthDxa || 0);
    const oSecWidth = Number(oSec.tableWidth || oSec.tableWidthDxa || 0);
    if (tSecWidth > 0 && oSecWidth > 0) {
      c.checkNum(oSecWidth, tSecWidth, 'tableWidthDxa', {
        param: `section[${sNum}].tableWidth`,
        ruleId: 'TOPO_PARAM_TABLE_WIDTH_DRIFT',
        severity: 'ERROR',
        sectionNumber: sNum,
        message: `Section ${sNum} 表宽 (${oSecWidth} dxa) 偏离统一拓扑表宽 (${tSecWidth} dxa)`
      });
    }

    const handledSecKeys = new Set(['sectionNumber', 'sectionKey', 'sectionTitle', 'tableIndex', 'rowsCount', 'tableWidth', 'tableWidthDxa', 'columnCount', 'found']);
    const { expectedLayoutType, expectedBorders } = resolveAuditSectionExpectation({
      targetSec: tSec,
      outputSec: oSec,
      targetTopology: auditTarget,
      ctx2Structured,
      userPolicy
    });
    const secScalars = Object.fromEntries(
      Object.entries(tSec)
        .filter(([k, v]) => !handledSecKeys.has(k) && v !== null && v !== undefined && typeof v !== 'object')
        .map(([k, v]) => (k === 'layoutType' && expectedLayoutType ? [k, expectedLayoutType] : [k, v]))
    );
    c.compareObjectFields(oSec, secScalars, {
      prefix: `section[${sNum}]`,
      ruleId: 'TOPO_PARAM_SECTION_PROP_MISMATCH',
      severity: 'WARNING',
      tolKey: 'tableWidthDxa',
      sectionNumber: sNum
    });

    const stdTwoCol = Array.isArray(auditTarget.geometryProfile?.standardTwoColGridDxa) && auditTarget.geometryProfile.standardTwoColGridDxa.length === 2
      ? auditTarget.geometryProfile.standardTwoColGridDxa
      : null;
    const refColWidths = (Array.isArray(oSec.columnWidths) && oSec.columnWidths.length === 2 && stdTwoCol)
      ? stdTwoCol
      : tSec.columnWidths;
    if (Array.isArray(refColWidths) && Array.isArray(oSec.columnWidths) && refColWidths.length === oSec.columnWidths.length && refColWidths.length > 0) {
      for (let ci = 0; ci < refColWidths.length; ci++) {
        c.checkNum(oSec.columnWidths[ci], refColWidths[ci], 'columnWidthDxa', {
          param: `section[${sNum}].columnWidths[${ci}]`,
          ruleId: 'TOPO_PARAM_COL_WIDTH_DRIFT',
          severity: 'WARNING',
          sectionNumber: sNum,
          message: `Section ${sNum} 第 ${ci + 1} 列宽 (${oSec.columnWidths[ci]} dxa) 偏离统一拓扑列宽 (${refColWidths[ci]} dxa)`
        });
      }
    }

    compareNestedStyleMap(c, oSec.borders, expectedBorders, {
      prefix: `section[${sNum}].borders`,
      ruleId: 'TOPO_PARAM_BORDER_MISMATCH',
      severity: 'WARNING',
      sectionNumber: sNum
    });
    c.compareObjectFields(oSec.cellMargins, tSec.cellMargins, {
      prefix: `section[${sNum}].cellMargins`,
      ruleId: 'TOPO_PARAM_MARGIN_DRIFT',
      severity: 'WARNING',
      tolKey: 'marginDxa',
      sectionNumber: sNum
    });

    if (oSec.rowsCount !== undefined) {
      c.record(Number(oSec.rowsCount) > 0, {
        param: `section[${sNum}].rowsCount`,
        expected: '>=1',
        actual: oSec.rowsCount,
        ruleId: 'TOPO_PARAM_EMPTY_SECTION_ROWS',
        severity: 'ERROR',
        sectionNumber: sNum,
        message: `Section ${sNum} 物理行数为 0`
      });
    }
    if (Array.isArray(tSec.mediaSlots) && tSec.mediaSlots.length > 0 && Array.isArray(oSec.mediaSlots)) {
      c.record(oSec.mediaSlots.length > 0, {
        param: `section[${sNum}].mediaSlots`,
        expected: `>=1 (target=${tSec.mediaSlots.length})`,
        actual: oSec.mediaSlots.length,
        ruleId: 'TOPO_PARAM_MEDIA_SLOT_MISSING',
        severity: 'WARNING',
        sectionNumber: sNum,
        message: `Section ${sNum} 缺失目标拓扑规定的媒体插槽 (mediaSlots)`
      });
    }

    if (Array.isArray(tSec.outlineLevels) && tSec.outlineLevels.length > 0 && Array.isArray(oSec.outlineLevels) && oSec.outlineLevels.length > 0) {
      const tol = c.getTolerance('indentDxa');
      const mergedTypo = auditTarget.typographyProfile || {};
      const allowedList = resolveOutlineAllowedIndents({
        sections: [oSec],
        typographyProfile: mergedTypo,
        effectiveOutlinePolicy: auditTarget.effectiveOutlinePolicy || null,
        initialIndents: [
          0,
          ...tSec.outlineLevels.map((l) => Number(l.indentLeft || 0)),
          ...(mergedTypo.indentTiersDxa || []),
          mergedTypo.tabStops?.tierA,
          mergedTypo.tabStops?.tierB
        ]
      });
      for (const oLvl of oSec.outlineLevels) {
        const matched = allowedList.some((exp) => Math.abs(exp - Number(oLvl.indentLeft || 0)) <= tol);
        c.record(matched, {
          param: `section[${sNum}].outlineLevels.indentLeft`,
          expected: allowedList.join('/'),
          actual: oLvl.indentLeft,
          ruleId: 'TOPO_PARAM_OUTLINE_INDENT_DRIFT',
          severity: 'WARNING',
          sectionNumber: sNum,
          message: `Section ${sNum} 大纲缩进 ${oLvl.indentLeft} dxa 未落在合流拓扑阶梯 [${allowedList.join(', ')}] 内`
        });
      }
    }
  }

  const tTypo = auditTarget.typographyProfile || {};
  const oTypo = outputTopology.typographyProfile || {};
  const expectedPrimaryFont = tTypo.fontFamily || (Array.isArray(tTypo.fontFamilies) ? tTypo.fontFamilies[0] : null);
  const actualFonts = Array.isArray(oTypo.fontFamilies) && oTypo.fontFamilies.length > 0
    ? oTypo.fontFamilies
    : (oTypo.fontFamily ? [oTypo.fontFamily] : []);
  if (expectedPrimaryFont && actualFonts.length > 0) {
    c.record(actualFonts.includes(expectedPrimaryFont), {
      param: 'typography.primaryFont',
      expected: expectedPrimaryFont,
      actual: actualFonts.join(','),
      ruleId: 'TOPO_PARAM_FONT_MISMATCH',
      severity: 'ERROR',
      message: `产出物字体 [${actualFonts.join(', ')}] 未包含目标拓扑统一参数 (${expectedPrimaryFont})`
    });
  }

  c.compareObjectFields(oTypo, tTypo, {
    prefix: 'typographyProfile',
    ruleId: 'TOPO_PARAM_TYPOGRAPHY_MISMATCH',
    severity: 'WARNING',
    tolKey: 'fontSize'
  });

  const tTiers = Array.isArray(tTypo.indentTiersDxa) && tTypo.indentTiersDxa.length > 0
    ? tTypo.indentTiersDxa
    : (tTypo.outlineAlignmentPolicy?.indentTiersDxa || []);
  const outlineOutSecs = outSections.filter((sec) =>
    sec.layoutType === 'FULL_WIDTH_OUTLINE'
    || sec.capabilities?.isFullWidthOutline
    || (Array.isArray(sec.outlineLevels) && sec.outlineLevels.length > 0)
  );
  const allowedTierList = resolveOutlineAllowedIndents({
    sections: outlineOutSecs,
    typographyProfile: tTypo,
    effectiveOutlinePolicy: auditTarget.effectiveOutlinePolicy || null,
    initialIndents: tTiers
  });
  const oTiers = Array.isArray(oTypo.indentTiersDxa) && oTypo.indentTiersDxa.length > 0
    ? oTypo.indentTiersDxa
    : (oTypo.tiers || []);
  if (allowedTierList.length > 0 && oTiers.length > 0) {
    const tierTol = c.getTolerance('indentDxa');
    for (const tier of oTiers) {
      const allowed = allowedTierList.some((x) => Math.abs(Number(x) - Number(tier)) <= tierTol);
      c.record(allowed, {
        param: 'typographyProfile.indentTiersDxa',
        expected: allowedTierList.join(','),
        actual: tier,
        ruleId: 'TOPO_PARAM_INDENT_DRIFT',
        severity: 'WARNING',
        message: `检测到未在目标拓扑缩进阶梯 [${allowedTierList.join(', ')}] 内的缩进参数: ${tier} dxa`
      });
    }
  }

  compareNestedStyleMap(c, sanitizeAuditRolePrototypes(outputTopology.stylePrototypes), sanitizeAuditRolePrototypes(auditTarget.stylePrototypes), {
    prefix: 'stylePrototypes',
    ruleId: 'TOPO_PARAM_ROLE_STYLE_MISMATCH',
    severity: 'WARNING'
  });

  if (outputTopology.completenessCheck) {
    const comp = outputTopology.completenessCheck;
    c.record(Boolean(comp.ok), {
      param: 'completenessCheck.ok',
      expected: true,
      actual: Boolean(comp.ok),
      ruleId: 'TOPO_COMPLETENESS_INCOMPLETE',
      severity: 'ERROR',
      message: `产出物 9 层拓扑完备性校验未通过: ${(comp.missingItems || []).map((m) => m.id).join(', ')}`
    });
  }

  return {
    ok: c.findings.filter((f) => f.severity === 'ERROR').length === 0,
    checks: c.checks,
    findings: c.findings
  };
}
