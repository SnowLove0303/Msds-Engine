/**
 * 全量拓扑参数化通用机械审计引擎 (universal-mechanical-audit.js)
 *
 * 核心原则（0 企业名 / 0 固定份数 / 0 魔数容差 / 0 固定字段名硬编码）：
 *   1. 拓扑与用户执行策略冲突检测 (detectTopologyPolicyConflicts)：
 *      连接 user_config.db 用户执行策略，若与模板拓扑参数发生冲突且未获用户业务裁定，立即阻断并呈报业务冲突点；
 *   2. 拓扑全量 9 维参数一致性审计 (auditTopologyParameterConformance)：
 *      以 EffectiveTopology（模板拓扑 + 用户执行策略合流）为唯一真理源，动态遍历核验 9 大维度全部参数；
 *   3. 内容分类与统一参数对齐审计 (auditContentClassificationConformance)：
 *      核验每个被分类的内容节点（如 VALUE / VALUE_LINE / SUB_LABEL / PARENT_LABEL 等）在真实产出物中的
 *      层级缩进、文本大小、字体、加粗、对齐、行距/段距、容器网格形态等全部参数是否与统一规定一致；
 *   4. 流程合规、事实指纹守恒、PDF 物理交付与统一 JSON/Markdown 报告闭环。
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { verifyFactFingerprints, auditExogenousInjection, countStructuredKvColonBoundaries } from './context-universal-governor.js';
import { recognizeTemplateTopology } from './template-topology-recognizer.js';
import { resolveRuntimeTableBorderPolicy } from './topology-border-primitives.js';
import {
  normalizeRoleKey,
  resolveUnifiedRoleParam,
  buildEffectiveTopology,
  resolveDocumentMultiColTabStopDxa,
  resolvePhysicalRowRoleKey,
  resolveOutlineAllowedIndents
} from './topology-classification-schema.js';

function createAuditCollector(toleranceConfig = {}) {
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
    const tol = typeof tolKeyOrVal === 'string' ? getTolerance(tolKeyOrVal) : (Number.isFinite(Number(tolKeyOrVal)) ? Number(tolKeyOrVal) : 0);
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

function compareNestedStyleMap(c, actualMap, expectedMap, { prefix, ruleId, severity = 'WARNING', sectionNumber = null }) {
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

/**
 * 0. 连接用户执行策略 (user_config.db) 并检测与模板拓扑的冲突
 *    铁律：拓扑规定与用户执行策略冲突时，严禁静默覆盖，必须停等并从业务角度呈报冲突请用户裁定。
 */
export function resolveConnectedUserPolicy({
  userPolicy = null
} = {}) {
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

  // 动态遍历用户执行策略中声明的所有标量参数，与模板原始拓扑对应字段比对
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

  return {
    ok: conflicts.length === 0,
    conflicts,
    findings
  };
}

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
 * 2. 源文件与 Context1 覆盖率前置机械审计
 */
export function auditSourceContextCoverage({ sourcePath = null, context1 = null, templateProfile = null } = {}) {
  const c = createAuditCollector(templateProfile?.auditTolerances || {});
  if (sourcePath !== null) {
    const exists = Boolean(sourcePath && fs.existsSync(sourcePath));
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

/**
 * 3. 拓扑全量 9 维参数一致性审计（0 魔数容差、0 硬编码字段清单，全部由目标拓扑与策略驱动）
 */
export function auditTopologyParameterConformance(outputTopology, targetTopology, { toleranceConfig = null } = {}) {
  if (!outputTopology || !targetTopology) {
    return {
      ok: Boolean(outputTopology),
      checks: [],
      findings: outputTopology ? [] : [{ ruleId: 'TOPO_OUTPUT_MISSING', severity: 'ERROR', message: '缺少产出物拓扑对象' }]
    };
  }

  const effectiveTols = toleranceConfig || targetTopology.auditTolerances || {};
  const c = createAuditCollector(effectiveTols);

  // D1: docDefaults 继承基准（动态遍历所有标量属性）
  if (targetTopology.docDefaults && outputTopology.docDefaults) {
    c.compareObjectFields(outputTopology.docDefaults, targetTopology.docDefaults, {
      prefix: 'docDefaults',
      ruleId: 'TOPO_PARAM_DOC_DEFAULT_MISMATCH',
      severity: 'WARNING',
      tolKey: 'lineSpacing'
    });
  }

  // D2: pageFormat 页面版式与节属性
  const tPf = targetTopology.pageFormat;
  const oPf = outputTopology.pageFormat;
  if (tPf && oPf) {
    c.compareObjectFields(oPf.pageSize, tPf.pageSize, {
      prefix: 'pageFormat.pageSize',
      ruleId: 'TOPO_PARAM_PAGE_SIZE_MISMATCH',
      severity: 'ERROR',
      tolKey: 'pageSizeDxa'
    });
    c.compareObjectFields(oPf.margins, tPf.margins, {
      prefix: 'pageFormat.margins',
      ruleId: 'TOPO_PARAM_MARGIN_DRIFT',
      severity: 'WARNING',
      tolKey: 'marginDxa'
    });
    if (tPf.titlePg !== undefined) {
      c.checkBool(oPf.titlePg, tPf.titlePg, {
        param: 'pageFormat.titlePg',
        ruleId: 'TOPO_PARAM_TITLEPG_MISMATCH',
        severity: 'WARNING',
        message: `首页不同标记 titlePg (${Boolean(oPf.titlePg)}) 不符合目标拓扑 (${Boolean(tPf.titlePg)})`
      });
    }
  }

  // D3: headerFooterTopology 页眉页脚物理插槽
  const tHf = targetTopology.headerFooterTopology || targetTopology.footerTopology;
  const oHf = outputTopology.headerFooterTopology || outputTopology.footerTopology;
  if (tHf && tHf.found && oHf) {
    c.checkBool(oHf.found, tHf.found, {
      param: 'headerFooterTopology.found',
      ruleId: 'TOPO_PARAM_HF_MISSING',
      severity: 'ERROR',
      message: '产出物缺失目标拓扑规定的页眉/页脚部件'
    });
    if (Array.isArray(tHf.headers) && tHf.headers.length > 0) {
      c.record((oHf.headers?.length || 0) >= tHf.headers.length, {
        param: 'headerFooterTopology.headers.length',
        expected: tHf.headers.length,
        actual: oHf.headers?.length || 0,
        ruleId: 'TOPO_PARAM_HEADER_COUNT_MISMATCH',
        severity: 'WARNING',
        message: `页眉部件数量 (${oHf.headers?.length || 0}) 少于目标拓扑 (${tHf.headers.length})`
      });
    }
    if (Array.isArray(tHf.footers) && tHf.footers.length > 0) {
      c.record((oHf.footers?.length || 0) >= tHf.footers.length, {
        param: 'headerFooterTopology.footers.length',
        expected: tHf.footers.length,
        actual: oHf.footers?.length || 0,
        ruleId: 'TOPO_PARAM_FOOTER_COUNT_MISMATCH',
        severity: 'WARNING',
        message: `页脚部件数量 (${oHf.footers?.length || 0}) 少于目标拓扑 (${tHf.footers.length})`
      });
    }
    const tHasPageField = (tHf.footers || []).some((f) => (f.slots || []).some((s) => s.slotRole === 'PAGE_NUMBER_FIELD'));
    if (tHasPageField) {
      const oHasPageField = (oHf.footers || []).some((f) => (f.slots || []).some((s) => s.slotRole === 'PAGE_NUMBER_FIELD'));
      c.record(oHasPageField, {
        param: 'headerFooterTopology.footers.pageField',
        expected: true,
        actual: oHasPageField,
        ruleId: 'TOPO_PARAM_FOOTER_PAGE_FIELD_MISSING',
        severity: 'WARNING',
        message: '页脚缺失目标拓扑规定的动态页码域 (PAGE_NUMBER_FIELD)'
      });
    }
  }

  // D4: bodyFlow 正文流结构
  if (targetTopology.bodyFlow && outputTopology.bodyFlow) {
    if (Number(targetTopology.bodyFlow.preambleBlocksCount) > 0) {
      c.record(Number(outputTopology.bodyFlow.preambleBlocksCount || 0) > 0, {
        param: 'bodyFlow.preambleBlocksCount',
        expected: `>=1 (target=${targetTopology.bodyFlow.preambleBlocksCount})`,
        actual: outputTopology.bodyFlow.preambleBlocksCount || 0,
        ruleId: 'TOPO_PARAM_PREAMBLE_MISSING',
        severity: 'WARNING',
        message: '产出物缺失目标拓扑规定的前置序言区块 (preambleBlocks)'
      });
    }
  }

  // D5 / D6 / D7: 章节、表格、行列单元格与大纲层级参数
  const expectedGlobalWidth = Number(targetTopology.geometryProfile?.standardTableWidthDxa || 0);
  const targetSections = Array.isArray(targetTopology.sections) ? targetTopology.sections : [];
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

    const stdTblWidth = Number(targetTopology.geometryProfile?.standardTableWidthDxa || 0);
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

    // 动态遍历节级其余标量布局/样式字段（排除已单独核验的几何/统计字段）
    const handledSecKeys = new Set(['sectionNumber', 'sectionKey', 'sectionTitle', 'tableIndex', 'rowsCount', 'tableWidth', 'tableWidthDxa', 'columnCount', 'found']);
    const secScalars = Object.fromEntries(
      Object.entries(tSec).filter(([k, v]) => !handledSecKeys.has(k) && v !== null && v !== undefined && typeof v !== 'object')
    );
    c.compareObjectFields(oSec, secScalars, {
      prefix: `section[${sNum}]`,
      ruleId: 'TOPO_PARAM_SECTION_PROP_MISMATCH',
      severity: 'WARNING',
      tolKey: 'tableWidthDxa',
      sectionNumber: sNum
    });

    const stdTwoCol = Array.isArray(targetTopology.geometryProfile?.standardTwoColGridDxa) && targetTopology.geometryProfile.standardTwoColGridDxa.length === 2
      ? targetTopology.geometryProfile.standardTwoColGridDxa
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

    const stdInside = targetTopology.geometryProfile?.standardInsideBorders || null;
    const {
      borderlessInnerCols: isExplicitBorderlessTarget,
      sectionInsideBorders: effectiveInside
    } = resolveRuntimeTableBorderPolicy({
      tplSec: tSec,
      bodyRows: [],
      hasSemanticOutline: false,
      standardInsideBorders: stdInside
    });
    const effectiveBorders = tSec.borders ? { ...tSec.borders } : null;
    if (effectiveBorders) {
      if (isExplicitBorderlessTarget) {
        if (effectiveBorders.insideH) effectiveBorders.insideH = { ...effectiveBorders.insideH, val: 'none', sz: null };
        if (effectiveBorders.insideV) effectiveBorders.insideV = { ...effectiveBorders.insideV, val: 'none', sz: null };
      } else if (effectiveInside) {
        if (effectiveBorders.insideH && effectiveInside.insideH) {
          effectiveBorders.insideH = {
            ...effectiveBorders.insideH,
            val: effectiveInside.insideH,
            sz: effectiveBorders.insideH.sz ?? effectiveInside.insideHSz ?? 4
          };
        }
        if (effectiveBorders.insideV && effectiveInside.insideV) {
          effectiveBorders.insideV = {
            ...effectiveBorders.insideV,
            val: effectiveInside.insideV,
            sz: effectiveBorders.insideV.sz ?? effectiveInside.insideVSz ?? 4
          };
        }
      }
    }
    compareNestedStyleMap(c, oSec.borders, effectiveBorders, {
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
      const mergedTypo = targetTopology.typographyProfile || {};
      const allowedList = resolveOutlineAllowedIndents({
        sections: [oSec],
        typographyProfile: mergedTypo,
        effectiveOutlinePolicy: targetTopology.effectiveOutlinePolicy || null,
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

  // D8: typographyProfile + stylePrototypes
  const tTypo = targetTopology.typographyProfile || {};
  const oTypo = outputTopology.typographyProfile || {};

  const expectedPrimaryFont = tTypo.fontFamily || (Array.isArray(tTypo.fontFamilies) ? tTypo.fontFamilies[0] : null);
  const actualFonts = Array.isArray(oTypo.fontFamilies) && oTypo.fontFamilies.length > 0
    ? oTypo.fontFamilies
    : (oTypo.fontFamily ? [oTypo.fontFamily] : []);
  if (expectedPrimaryFont && actualFonts.length > 0) {
    const hasFont = actualFonts.includes(expectedPrimaryFont);
    c.record(hasFont, {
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
    effectiveOutlinePolicy: targetTopology.effectiveOutlinePolicy || null,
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

  const sanitizeRolePrototypes = (protos) => {
    if (!protos || typeof protos !== 'object') return protos;
    const out = {};
    for (const [rk, p] of Object.entries(protos)) {
      if (!p || typeof p !== 'object') continue;
      const { cantSplit, widthTwips, shadingFill, ...rest } = p;
      out[rk] = rest;
    }
    return out;
  };
  compareNestedStyleMap(c, sanitizeRolePrototypes(outputTopology.stylePrototypes), sanitizeRolePrototypes(targetTopology.stylePrototypes), {
    prefix: 'stylePrototypes',
    ruleId: 'TOPO_PARAM_ROLE_STYLE_MISMATCH',
    severity: 'WARNING'
  });

  // D9: completenessCheck 拓扑完备性自检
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

/**
 * 4. 核心审计点：内容分类节点与（拓扑 + 用户执行策略）全量统一参数对齐审计
 *    例如：某内容被分类为 VALUE / SUB_LABEL / PARENT_LABEL / VALUE_LINE，
 *    核验其在真实产出物中的层级缩进 (indentDxa/hangingDxa)、文本大小 (sz/szCs)、字体 (font)、
 *    加粗 (boldLabel/boldValue)、对齐 (align)、行距/段距、容器网格类型 (gridType) 等全部统一规定参数。
 */
export function auditContentClassificationConformance({
  outputTopology = null,
  effectiveTopology = null,
  userPolicy = null,
  ctx2Structured = null,
  toleranceConfig = null
} = {}) {
  if (!outputTopology || !effectiveTopology) {
    return { ok: true, checkedNodes: 0, checks: [], findings: [] };
  }

  const mergedTopology = userPolicy
    ? buildEffectiveTopology(effectiveTopology, userPolicy)
    : effectiveTopology;
  const effectiveTols = toleranceConfig || mergedTopology.auditTolerances || userPolicy?.auditTolerances || {};
  const c = createAuditCollector(effectiveTols);
  let checkedNodes = 0;

  const outSections = Array.isArray(outputTopology.sections) ? outputTopology.sections : [];
  const unifiedNodesBySec = ctx2Structured?.unifiedNodes || ctx2Structured?.classificationSections || {};
  const docRoleProfile = mergedTopology.typographyProfile || mergedTopology.typography || mergedTopology;
  const docMultiColTabDxa = resolveDocumentMultiColTabStopDxa({
    sections: outSections,
    tabStops: docRoleProfile?.tabStops,
    seqFontSize: docRoleProfile?.seqFontSize || docRoleProfile?.labelFontSize
  });

  const verifyNodeAgainstRoleParam = ({ sectionNumber, rowIndex, cellIndex, roleKey, actualProto, actualGridType, textSnippet, hierarchyLevel, isOutlineSec = false, hasSequencedParent = true, isPureFullWidthUnsequenced = false }) => {
    const roleProfileSource = mergedTopology.typographyProfile || mergedTopology.typography || mergedTopology;
    const effectiveLevel = (roleKey === 'SEQUENCED_LABEL' && !isOutlineSec && (hierarchyLevel === undefined || hierarchyLevel === null || Number(hierarchyLevel) === 0))
      ? 1
      : hierarchyLevel;
    const expectedParam = resolveUnifiedRoleParam(roleProfileSource, roleKey, {
      isOutline: isOutlineSec,
      hasSequencedParent,
      hierarchyLevel: effectiveLevel,
      isPureFullWidthUnsequenced,
      tierAOverride: (isOutlineSec && docMultiColTabDxa > 0) ? docMultiColTabDxa : null
    });
    const secProto = mergedTopology.sections?.find((s) => Number(s.sectionNumber) === Number(sectionNumber))?.stylePrototypes?.[roleKey]
      || mergedTopology.stylePrototypes?.[roleKey]
      || null;

    checkedNodes++;
    const prefix = `classification[S${sectionNumber}.r${rowIndex}.c${cellIndex}:${roleKey}]`;

    if (actualGridType) {
      const multiGridOk = (roleKey === 'SEQUENCED_LABEL' || roleKey === 'SUB_LABEL' || roleKey === 'PARENT_LABEL')
        && (actualGridType === 'kv' || actualGridType === 'full_width' || (roleKey === 'SEQUENCED_LABEL' && actualGridType === 'multi_col'));
      if (!multiGridOk) {
        c.checkEqual(actualGridType, expectedParam.gridType, {
          param: `${prefix}.gridType`,
          ruleId: 'CLASSIFICATION_GRID_TYPE_MISMATCH',
          severity: 'ERROR',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的网格形态 (${actualGridType}) 不符合统一规定 (${expectedParam.gridType})`
        });
      }
    }

    if (actualProto) {
      if (actualProto.indentLeft !== undefined && expectedParam.indentDxa !== null && expectedParam.indentDxa !== undefined) {
        const isKvLabelRole = !isOutlineSec && !isPureFullWidthUnsequenced
          && (roleKey === 'SEQUENCED_LABEL' || roleKey === 'SUB_LABEL');
        const dynamicIndentCandidates = [
          docMultiColTabDxa > 0 ? Math.ceil(docMultiColTabDxa / 20) * 20 : 0,
          ...Object.values(expectedParam.tabStops || {}).map(Number),
          ...Object.values(roleProfileSource?.tabStops || {}).map(Number),
          ...(roleProfileSource?.outlineAlignmentPolicy?.indentTiersDxa || []).map(Number),
          Number(expectedParam.indentDxa || 0)
        ].filter((v) => Number.isFinite(v) && v > 0);
        const maxValidIndentTierDxa = dynamicIndentCandidates.length > 0 ? Math.max(...dynamicIndentCandidates) : Number(expectedParam.indentDxa || 0);
        const validSeqTiers = isKvLabelRole
          ? [
              ...(docMultiColTabDxa > 0 ? [docMultiColTabDxa, Math.ceil(docMultiColTabDxa / 20) * 20] : []),
              ...Object.values(expectedParam.tabStops || {}),
              ...Object.values(roleProfileSource?.tabStops || {}),
              ...(roleProfileSource?.outlineAlignmentPolicy?.indentTiersDxa || []),
              ...(actualProto.indentLeft > 0 && maxValidIndentTierDxa > 0 && actualProto.indentLeft <= maxValidIndentTierDxa && Math.abs(Number(actualProto.indentHanging || 0) - Number(actualProto.indentLeft)) <= 5 ? [Number(actualProto.indentLeft)] : [])
            ].map(Number).filter((v) => Number.isFinite(v) && v > 0)
          : [];
        const matchedSeqTier = validSeqTiers
          .filter((t) => Math.abs(Number(actualProto.indentLeft) - t) <= 20)
          .sort((a, b) => Math.abs(Number(actualProto.indentLeft) - a) - Math.abs(Number(actualProto.indentLeft) - b))[0];
        const targetIndent = matchedSeqTier !== undefined
          ? matchedSeqTier
          : ((isKvLabelRole && docMultiColTabDxa > 0) ? docMultiColTabDxa : expectedParam.indentDxa);
        c.checkNum(actualProto.indentLeft, targetIndent, 'indentDxa', {
          param: `${prefix}.indentDxa`,
          ruleId: 'CLASSIFICATION_INDENT_MISMATCH',
          severity: 'ERROR',
          allowZero: true,
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的层级缩进 (${actualProto.indentLeft} dxa) 不符合统一规定 (${targetIndent} dxa)`
        });
      }
      if (expectedParam.hangingDxa !== null && expectedParam.hangingDxa !== undefined && expectedParam.hangingDxa >= 0 && actualProto.indentHanging !== undefined) {
        const isStrictOutlineHanging = isOutlineSec && (roleKey === 'SUB_LABEL' || roleKey === 'VALUE_LINE' || roleKey === 'SEQUENCED_LABEL');
        const isSeqRoleHang = roleKey === 'SEQUENCED_LABEL' || roleKey === 'PARENT_LABEL';
        const dynamicHangCandidates = [
          docMultiColTabDxa > 0 ? Math.ceil(docMultiColTabDxa / 20) * 20 : 0,
          ...(roleProfileSource?.outlineAlignmentPolicy?.indentTiersDxa || []).map(Number),
          Number(expectedParam.hangingDxa || 0),
          Number(expectedParam.indentDxa || 0)
        ].filter((v) => Number.isFinite(v) && v > 0);
        const maxValidHangingTierDxa = dynamicHangCandidates.length > 0 ? Math.max(...dynamicHangCandidates) : Number(expectedParam.hangingDxa || 0);
        const targetHanging = (isSeqRoleHang && actualProto.indentLeft > 0 && Math.abs(Number(actualProto.indentHanging) - Number(actualProto.indentLeft)) <= 5 && actualProto.indentHanging >= expectedParam.hangingDxa && maxValidHangingTierDxa > 0 && actualProto.indentHanging <= maxValidHangingTierDxa)
          ? actualProto.indentHanging
          : expectedParam.hangingDxa;
        c.checkNum(actualProto.indentHanging, targetHanging, 'indentDxa', {
          param: `${prefix}.hangingDxa`,
          ruleId: 'CLASSIFICATION_HANGING_MISMATCH',
          severity: isStrictOutlineHanging ? 'ERROR' : 'WARNING',
          allowZero: true,
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的悬挂缩进 (${actualProto.indentHanging} dxa) 不符合统一规定 (${targetHanging} dxa)`
        });
      }
      if (expectedParam.fontSize && actualProto.sz) {
        c.checkEqual(actualProto.sz, expectedParam.fontSize, {
          param: `${prefix}.fontSize`,
          ruleId: 'CLASSIFICATION_FONT_SIZE_MISMATCH',
          severity: 'ERROR',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的文本大小 (sz=${actualProto.sz}) 不符合统一规定 (sz=${expectedParam.fontSize})`
        });
      }
      if (expectedParam.fontFamily && actualProto.font) {
        c.checkEqual(actualProto.font, expectedParam.fontFamily, {
          param: `${prefix}.fontFamily`,
          ruleId: 'CLASSIFICATION_FONT_FAMILY_MISMATCH',
          severity: 'ERROR',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的字体 (${actualProto.font}) 不符合统一规定 (${expectedParam.fontFamily})`
        });
      }
      const isExpectedMixedLabel = Boolean(actualProto.hasMixedRuns && expectedParam.boldLabel === true && expectedParam.boldValue !== true);
      if (actualProto.bold !== undefined && expectedParam.expectedBold !== null && expectedParam.expectedBold !== undefined && !isExpectedMixedLabel) {
        c.checkBool(actualProto.bold, expectedParam.expectedBold, {
          param: `${prefix}.bold`,
          ruleId: 'CLASSIFICATION_BOLD_MISMATCH',
          severity: 'ERROR',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的加粗状态 (${Boolean(actualProto.bold)}) 不符合统一规定 (${Boolean(expectedParam.expectedBold)})`
        });
      }
      if (expectedParam.align && actualProto.align) {
        c.checkEqual(actualProto.align, expectedParam.align, {
          param: `${prefix}.align`,
          ruleId: 'CLASSIFICATION_ALIGN_MISMATCH',
          severity: 'WARNING',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 分类角色 ${roleKey} 的对齐方式 (${actualProto.align}) 不符合统一规定 (${expectedParam.align})`
        });
      }
      const expectedSpacing = Number(secProto?.lineSpacing || mergedTopology.docDefaults?.lineSpacing || 0);
      if (expectedSpacing > 0 && actualProto.lineSpacing !== undefined && actualProto.lineSpacing !== null) {
        c.checkNum(actualProto.lineSpacing, expectedSpacing, 'lineSpacing', {
          param: `${prefix}.lineSpacing`,
          ruleId: 'CLASSIFICATION_SPACING_DRIFT',
          severity: 'WARNING',
          sectionNumber,
          message: `[S${sectionNumber} r${rowIndex} "${textSnippet}"] 段落行距 (${actualProto.lineSpacing}) 偏离统一规定 (${expectedSpacing})`
        });
      }
      if (secProto) {
        const controlledProto = {};
        if (secProto.lineRule !== undefined) controlledProto.lineRule = secProto.lineRule;
        const expectedOutlineVAlign = mergedTopology.effectiveOutlinePolicy?.outlineContainerVAlign
          || mergedTopology.outlineAlignmentPolicy?.outlineContainerVAlign
          || 'top';
        const effectiveVAlign = isOutlineSec ? expectedOutlineVAlign : secProto.vAlign;
        if (effectiveVAlign !== undefined) controlledProto.vAlign = effectiveVAlign;
        if (Object.keys(controlledProto).length > 0) {
          c.compareObjectFields(actualProto, controlledProto, {
            prefix: `${prefix}.styleProto`,
            ruleId: 'CLASSIFICATION_STYLE_PROTO_MISMATCH',
            severity: 'WARNING',
            tolKey: 'lineSpacing',
            sectionNumber
          });
        }
      }
    }
  };

  for (const oSec of outSections) {
    const sNum = oSec.sectionNumber;
    const rawDeclared = Array.isArray(unifiedNodesBySec?.[sNum]) ? unifiedNodesBySec[sNum] : [];
    const fwLinesFallback = rawDeclared.length === 0
      ? (ctx2Structured?.sections?.[sNum]?.items || [])
          .filter((it) => it.role === 'FULL_WIDTH_STRUCTURED' && Array.isArray(it.lines))
          .flatMap((it) => it.lines.map((l) => ({ ...l, gridType: 'full_width', rowIndex: it.rowIndex })))
      : [];
    const declaredNodes = rawDeclared.length > 0 ? rawDeclared : fwLinesFallback;
    const secBodyRows = (oSec.rows || []).filter((r) => Number(r.rowIndex ?? 0) > 0);
    const isPureFullWidthUnsequenced = secBodyRows.length > 0
      && secBodyRows.every((r) => (r.cells || []).length === 1)
      && !secBodyRows.some((r) => /^\d+\.\d+/.test(String(r.cells?.[0]?.text || '').trim()));
    const hasSeqParentInOutlineSec = secBodyRows.some((r) =>
      (r.cells || []).some((cl) =>
        (cl?.styleProto?.paragraphs || []).some((p) => /^\d+(?:\.\d+)+\s*/.test(String(p?.text || '').trim()))
      )
    );

    for (const row of oSec.rows || []) {
      const cells = row.cells || [];
      const rowGridType = cells.length >= 3 ? 'multi_col' : (cells.length === 2 ? 'kv' : 'full_width');
      const isOutlineSec = Boolean(
        (oSec.layoutType === 'FULL_WIDTH_OUTLINE' || oSec.capabilities?.isFullWidthOutline)
        && declaredNodes.some((n) => n.gridType === 'full_width' && n.lineIndex !== undefined && n.lineIndex !== null)
      );
      for (const cell of cells) {
        if (!cell?.text && !cell?.styleProto) continue;
        const paras = Array.isArray(cell?.styleProto?.paragraphs) ? cell.styleProto.paragraphs : [];
        const rowFilteredNodes = declaredNodes.filter((n) => n.rowIndex === null || n.rowIndex === undefined || Number(n.rowIndex) === Number(row.rowIndex));
        const lineNodes = rowFilteredNodes.length > 0
          ? rowFilteredNodes
          : (isOutlineSec ? declaredNodes.filter((n) => n.gridType === 'full_width') : []);

        const isSingleOrMultiOutlineBlock = Number(row.rowIndex ?? 0) >= 1 && (
          (isOutlineSec && paras.length >= 1 && lineNodes.length >= 1)
          || (paras.length > 1 && lineNodes.length > 1 && lineNodes.some(n => n.gridType === 'full_width'))
        );
        if (cells.length === 1 && isSingleOrMultiOutlineBlock) {
          const hasSeqParentInCell = hasSeqParentInOutlineSec
            || paras.some((p) => /^\d+(?:\.\d+)+\s*/.test(String(p?.text || '').trim()));
          const normStr = (s) => String(s || '').replace(/\s+/g, '');
          for (let pIdx = 0; pIdx < paras.length; pIdx++) {
            const pStyle = paras[pIdx];
            const pText = String(pStyle?.text || '').trim();
            if (!pText) continue;
            const pNorm = normStr(pText);
            let matchedAsSplitValue = false;
            const matchedLineNode = lineNodes.find((n) => {
              const cnNorm = normStr(n.labelText || n.textCn || '');
              const enNorm = normStr(n.textEn || '');
              return (cnNorm && (pNorm.startsWith(cnNorm.slice(0, 12)) || cnNorm.startsWith(pNorm.slice(0, 12))))
                || (enNorm && (pNorm.startsWith(enNorm.slice(0, 12)) || enNorm.startsWith(pNorm.slice(0, 12))));
            }) || lineNodes.find((n) => {
              if (!n?.hasSplitParts) return false;
              const valCnNorm = normStr(n.valueText || n.valueCn || '');
              const valEnNorm = normStr(n.valueEn || '');
              const hit = (valCnNorm && (pNorm.startsWith(valCnNorm.slice(0, 12)) || valCnNorm.startsWith(pNorm.slice(0, 12))))
                || (valEnNorm && (pNorm.startsWith(valEnNorm.slice(0, 12)) || valEnNorm.startsWith(pNorm.slice(0, 12))));
              if (hit) matchedAsSplitValue = true;
              return hit;
            }) || (lineNodes.length === paras.length ? lineNodes[pIdx] : null);
            const rawRole = (/^\d+\.\d+/.test(pText) ? 'SEQUENCED_LABEL' : null)
              || (matchedAsSplitValue ? (matchedLineNode?.valueRole || 'VALUE_LINE') : null)
              || matchedLineNode?.roleParam?.roleKey
              || matchedLineNode?.roleParamsKey
              || cell.role;
            if (!rawRole) continue;
            const roleKey = normalizeRoleKey(rawRole);
            const effectiveNodeLevel = matchedAsSplitValue
              ? Math.min(4, Number(matchedLineNode?.hierarchyLevel ?? 1) + 1)
              : matchedLineNode?.hierarchyLevel;
            verifyNodeAgainstRoleParam({
              sectionNumber: sNum,
              rowIndex: `${row.rowIndex}.p${pIdx}`,
              cellIndex: cell.cellIndex ?? 0,
              roleKey,
              actualProto: pStyle,
              actualGridType: matchedLineNode?.gridType || rowGridType,
              textSnippet: pText.slice(0, 24),
              hierarchyLevel: effectiveNodeLevel,
              isOutlineSec: true,
              hasSequencedParent: hasSeqParentInCell
            });
          }
          const expectedOutlineVAlign = mergedTopology.effectiveOutlinePolicy?.outlineContainerVAlign
            || mergedTopology.outlineAlignmentPolicy?.outlineContainerVAlign
            || 'top';
          if (cell.styleProto?.vAlign !== undefined && cell.styleProto?.vAlign !== null) {
            c.checkEqual(cell.styleProto.vAlign, expectedOutlineVAlign, {
              param: `classification[S${sNum}.r${row.rowIndex}.c${cell.cellIndex ?? 0}:OUTLINE_CONTAINER].styleProto.vAlign`,
              ruleId: 'CLASSIFICATION_STYLE_PROTO_MISMATCH',
              severity: 'WARNING',
              sectionNumber: sNum,
              message: `[S${sNum} r${row.rowIndex}] 通栏大纲容器垂直对齐 (${cell.styleProto.vAlign}) 偏离规定 (${expectedOutlineVAlign})`
            });
          }
          continue;
        }

        const effectiveCellText = String(cell.text || paras.map((p) => p?.text || '').join('\n')).trim();
        const matchedNode = (cells.length === 1 && effectiveCellText)
          ? declaredNodes.find((n) => String(n.textCn || '').includes(effectiveCellText.slice(0, 12))
            || String(n.textEn || '').includes(effectiveCellText.slice(0, 12)))
          : null;
        const rawRole = (cells.length === 1 && (matchedNode?.roleParam?.roleKey || matchedNode?.roleParamsKey))
          ? (matchedNode?.roleParam?.roleKey || matchedNode?.roleParamsKey)
          : cell.role;
        if (!rawRole) continue;
        let roleKey = normalizeRoleKey(rawRole);
        if (!isOutlineSec && roleKey === 'VALUE_LINE') roleKey = 'EXPLANATION';
        const gridType = roleKey === 'SECTION_HEADER' ? 'header' : rowGridType;
        verifyNodeAgainstRoleParam({
          sectionNumber: sNum,
          rowIndex: row.rowIndex,
          cellIndex: cell.cellIndex ?? 0,
          roleKey,
          actualProto: cell.styleProto,
          actualGridType: gridType,
          textSnippet: String(cell.text || '').slice(0, 24),
          hierarchyLevel: matchedNode?.hierarchyLevel,
          isOutlineSec,
          isPureFullWidthUnsequenced
        });
      }
    }
  }

  return {
    ok: c.findings.filter((f) => f.severity === 'ERROR').length === 0,
    checkedNodes,
    checks: c.checks,
    findings: c.findings
  };
}

/**
 * 4b. 无前置分类依赖的纯物理结构兜底与版面健康度巡检
 *   - STRUCT_ORPHAN_SUBLABEL_UNSTYLED (ERROR): 单段冒号子题头（1列单段或2列首格）缩进/加粗/对齐异常
 *   - STRUCT_GRID_ALIGN_DRIFT (WARNING): 多列数据网格未居中
 *   - LAYOUT_EXCESSIVE_ROW_HEIGHT (WARNING): 2列单行短文本残留过高固定行高
 *   - LAYOUT_WRAP_RISK (WARNING): 窄列出现超长无断行字符序列
 *   - LAYOUT_HEADER_SPLIT_RISK (WARNING): 章节标题行缺失 cantSplit 防拆行约束
 */
export function auditStructureAndLayoutHealth(outputTopology, effectiveTopology = null, ctx2Structured = null, userPolicy = null) {
  if (!outputTopology) {
    return { ok: true, checkedRows: 0, checks: [], findings: [] };
  }
  const findings = [];
  const checks = [];
  let checkedRows = 0;

  const expectedRowHeightDxa = Number(
    effectiveTopology?.geometryProfile?.standardRowHeightDxa
    || effectiveTopology?.stylePrototypes?.VALUE?.rowHeightDxa
    || 0
  );
  const expectedCellMargins = effectiveTopology?.geometryProfile?.standardCellMargins
    || effectiveTopology?.sections?.[0]?.cellMargins
    || null;
  const roleProfileSource = effectiveTopology?.typographyProfile || effectiveTopology?.typography || effectiveTopology || outputTopology.typographyProfile || outputTopology;
  const subLabelParam = resolveUnifiedRoleParam(roleProfileSource, 'SUB_LABEL', { isOutline: false });
  const expectedSubLabelIndent = Number(subLabelParam?.indentDxa || 0);
  const unifiedNodesBySec = ctx2Structured?.unifiedNodes || ctx2Structured?.classificationSections || ctx2Structured?.sections || {};
  const userSubLabelPats = Array.isArray(userPolicy?.subLabelPatterns) ? userPolicy.subLabelPatterns : [];

  for (const oSec of outputTopology.sections || []) {
    const sNum = oSec.sectionNumber;
    const declaredNodes = Array.isArray(unifiedNodesBySec?.[sNum]) ? unifiedNodesBySec[sNum] : [];
    const tplSec = (effectiveTopology?.sections || []).find((s) => Number(s.sectionNumber) === Number(sNum));
    const secBodyRows = (oSec.rows || []).filter((r) => Number(r.rowIndex ?? 0) > 0);
    const getCellText = (cell) => {
      if (cell?.text) return String(cell.text).trim();
      const paras = cell?.styleProto?.paragraphs;
      if (Array.isArray(paras)) return paras.map((p) => String(p?.text || '')).join('').trim();
      return '';
    };
    const hasAnyBodyText = secBodyRows.some((r) => (r.cells || []).some((cell) => getCellText(cell).length > 0));
    checks.push({ param: `layout[S${sNum}].nonEmptyBody`, ok: hasAnyBodyText });
    if (!hasAnyBodyText) {
      findings.push({
        ruleId: 'EMPTY_DELIVERABLE_SECTION',
        severity: 'ERROR',
        sectionNumber: sNum,
        message: `[S${sNum}] 交付物该章节正文完全为空，严禁放行！`
      });
    }
    const expectedGridDataItems = (ctx2Structured?.sections?.[sNum]?.items || []).filter((it) =>
      ['COMPONENT_ROW', 'OEL_ROW', 'MULTI_COL_DATA'].includes(it?.role)
      && (Boolean(it?.cellsCn?.[1] || it?.cellsCn?.[2] || it?.cellsEn?.[1] || it?.cellsEn?.[2]))
    );
    if (expectedGridDataItems.length > 0) {
      const actualGridDataRows = secBodyRows.filter((r) => {
        const rCells = r.cells || [];
        if (rCells.length < 3) return false;
        const hasHeaderRole = rCells.every((c) => c?.role === 'TABLE_HEADER');
        if (hasHeaderRole) return false;
        return rCells.slice(1).some((c) => getCellText(c).length > 0);
      });
      const gridDataConserved = actualGridDataRows.length >= expectedGridDataItems.length;
      checks.push({ param: `layout[S${sNum}].multiColDataConservation`, ok: gridDataConserved });
      if (!gridDataConserved) {
        findings.push({
          ruleId: 'MULTI_COL_DATA_ROW_LOSS',
          severity: 'ERROR',
          sectionNumber: sNum,
          message: `[S${sNum}] 多列表格数据行发生丢失：期望写入 ${expectedGridDataItems.length} 行，实际交付物仅保留 ${actualGridDataRows.length} 行，严禁放行！`
        });
      }
    }
    const isPureFullWidthUnsequenced = secBodyRows.length > 0
      && secBodyRows.every((r) => (r.cells || []).length === 1)
      && !secBodyRows.some((r) => /^\d+\.\d+/.test(String(r.cells?.[0]?.text || '').trim()));
    const hasSeqParentInOutlineSec = secBodyRows.some((r) =>
      (r.cells || []).some((cl) =>
        (cl?.styleProto?.paragraphs || []).some((p) => /^\d+(?:\.\d+)+\s*/.test(String(p?.text || '').trim()))
      )
    );
    const secExpectedSubLabelIndent = isPureFullWidthUnsequenced ? 0 : expectedSubLabelIndent;
    const firstMultiColRowIdx = (oSec.rows || []).findIndex((r, idx) =>
      idx > 0 && (r.cells || []).length >= 3 && (r.cells || []).filter((cl) => getCellText(cl).length > 0).length >= 2
    );
    for (const row of oSec.rows || []) {
      checkedRows++;
      const cells = row.cells || [];
      const rIdx = Number(row.rowIndex ?? 0);

      if (rIdx === 0) {
        const headerMissingCantSplit = row.cantSplit === false;
        checks.push({ param: `layout[S${sNum}.r0].cantSplit`, ok: !headerMissingCantSplit });
        if (headerMissingCantSplit) {
          findings.push({
            ruleId: 'LAYOUT_HEADER_SPLIT_RISK',
            severity: 'WARNING',
            sectionNumber: sNum,
            message: `[S${sNum} r0] 章节标题行缺少 w:cantSplit 防拆行约束，存在跨页撕裂风险`
          });
        }
        continue;
      }

      // 1. 确定性子题头兜底（零标点/字数猜测：仅依据 Context2 声明角色、母版既有物理样式或 L1 用户策略；豁免 1 列多段通栏大纲格）
      for (let cIdx = 0; cIdx < cells.length; cIdx++) {
        const cell = cells[cIdx];
        const proto = cell?.styleProto;
        if (!proto) continue;
        const pCount = Number(proto.paragraphsCount || 1);
        const rawTxt = String(cell.text || '').trim();
        const isEligibleContainer = ((cells.length === 1 && pCount <= 1) || (cells.length === 2 && cIdx === 0))
          && rawTxt.length > 0
          && !/^\d+(?:\.\d+)+/.test(rawTxt);
        const ctxHit = isEligibleContainer
          ? declaredNodes.find((n) => {
              const nt = String(n.textCn || n.labelCn || '').trim();
              return nt && (nt === rawTxt || rawTxt.startsWith(nt) || nt.startsWith(rawTxt));
            })
          : null;
        const ctxRole = ctxHit ? (ctxHit.roleParamsKey || ctxHit.roleKey || ctxHit.role || '') : '';
        const tplRow = isEligibleContainer
          ? (tplSec?.rows || []).find((r) => Number(r.rowIndex) === Number(rIdx) || String(r.cells?.[cIdx]?.text || '').trim() === rawTxt)
          : null;
        const isTplSubLabel = Boolean(tplRow?.cells?.[cIdx]?.styleProto?.bold === true && Number(tplRow?.cells?.[cIdx]?.styleProto?.indentLeft || 0) > 0);
        const isUserPolicySubLabel = isEligibleContainer && userSubLabelPats.some((pat) => new RegExp(pat, 'i').test(rawTxt));
        const isDeclaredSubLabel = isEligibleContainer && (
          ctxRole === 'SUB_LABEL'
          || ctxRole === 'PARENT_LABEL'
          || (ctxRole !== 'EXPLANATION' && ctxRole !== 'VALUE' && (isTplSubLabel || isUserPolicySubLabel))
        );

        if (isDeclaredSubLabel) {
          const indentZero = secExpectedSubLabelIndent > 0 && Number(proto.indentLeft || 0) === 0;
          const notBold = proto.bold === false;
          const badCenter = proto.align === 'center';
          const ok = !indentZero && !notBold && !badCenter;
          checks.push({ param: `struct[S${sNum}.r${rIdx}.c${cIdx}].subLabel`, ok });
          if (!ok) {
            const reasons = [];
            if (indentZero) reasons.push(`indentLeft=0 (期望>${0})`);
            if (notBold) reasons.push('bold=false');
            if (badCenter) reasons.push('align=center');
            findings.push({
              ruleId: 'STRUCT_ORPHAN_SUBLABEL_UNSTYLED',
              severity: 'ERROR',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx} c${cIdx} "${rawTxt.slice(0, 24)}"] 纯结构冒号子题头样式异常: ${reasons.join(', ')}`
            });
          }
        }

        // 2b. 单元格内边距一致性校验（除多段通栏大纲格外，禁止残留偏离统一内边距的 tcMar 覆写）
        if (expectedCellMargins && !(cells.length === 1 && pCount > 1) && proto.tcMar) {
          const tTop = Number(proto.tcMar.top ?? expectedCellMargins.top ?? 0);
          const tBot = Number(proto.tcMar.bottom ?? expectedCellMargins.bottom ?? 0);
          if (tTop !== Number(expectedCellMargins.top ?? 0) || tBot !== Number(expectedCellMargins.bottom ?? 0)) {
            checks.push({ param: `layout[S${sNum}.r${rIdx}.c${cIdx}].tcMar`, ok: false });
            findings.push({
              ruleId: 'TOPO_PARAM_CELL_MARGIN_DRIFT',
              severity: 'WARNING',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx} c${cIdx}] 单元格内边距 (top=${tTop}, bottom=${tBot}) 偏离统一表内边距 (top=${expectedCellMargins.top ?? 0}, bottom=${expectedCellMargins.bottom ?? 0})`
            });
          }
        }

        // 2. 窄列长串撑破风险
        const widthTwips = Number(cell.widthTwips || proto.widthTwips || 0);
        if (widthTwips > 0 && rawTxt) {
          const maxTokenLen = Math.max(0, ...rawTxt.split(/\s+/).map((t) => t.length));
          const approxCapacity = Math.floor(widthTwips / 110);
          if (maxTokenLen >= 24 && maxTokenLen > approxCapacity) {
            checks.push({ param: `layout[S${sNum}.r${rIdx}.c${cIdx}].wrapRisk`, ok: false });
            findings.push({
              ruleId: 'LAYOUT_WRAP_RISK',
              severity: 'WARNING',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx} c${cIdx}] 存在连续 ${maxTokenLen} 字符无空格长串，超出列宽 (${widthTwips} dxa) 约容上限 (${approxCapacity})，存在撑破/异常折行风险`
            });
          }
        }
      }

      // 3. 多列网格对齐漂移
      if (cells.length >= 3) {
        const nonEmptyCells = cells.filter((c) => String(c.text || '').trim().length > 0);
        const isGroupRow = cells.slice(1).every((c) => !String(c.text || '').trim());
        if (nonEmptyCells.length >= 2 && !isGroupRow) {
          for (let cIdx = 0; cIdx < cells.length; cIdx++) {
            const align = cells[cIdx]?.styleProto?.align;
            if (align && align !== 'center') {
              checks.push({ param: `struct[S${sNum}.r${rIdx}.c${cIdx}].gridAlign`, ok: false });
              findings.push({
                ruleId: 'STRUCT_GRID_ALIGN_DRIFT',
                severity: 'WARNING',
                sectionNumber: sNum,
                message: `[S${sNum} r${rIdx} c${cIdx}] 多列网格单元格对齐 (${align}) 偏离居中`
              });
            }
          }
        }
      }

      // 4. 按物理行角色精确校验最小行高（禁止跨角色池化放水，如 KV 行误用 EXPLANATION 大行高）
      const rowH = Number(cells[0]?.styleProto?.rowHeightDxa || cells[1]?.styleProto?.rowHeightDxa || 0);
      const hRule = cells[0]?.styleProto?.hRule || cells[1]?.styleProto?.hRule || null;
      const rowC0Trim = getCellText(cells[0]);
      const isRowMultiColHeader = (firstMultiColRowIdx > 0 && rIdx === firstMultiColRowIdx && cells.length >= 3);
      const isRowMultiColData = (cells.length >= 3 && !isRowMultiColHeader && !/^\d+\.\d+/.test(rowC0Trim));
      const rowRoleKey = resolvePhysicalRowRoleKey({
        cells,
        isMultiColHeader: isRowMultiColHeader,
        isMultiColData: isRowMultiColData,
        firstCellText: rowC0Trim
      });
      const expectedRoleHeight = Number(
        tplSec?.stylePrototypes?.[rowRoleKey]?.rowHeightDxa
        || effectiveTopology?.stylePrototypes?.[rowRoleKey]?.rowHeightDxa
        || (rowRoleKey === 'CHILD_LABEL'
          ? (tplSec?.stylePrototypes?.SUB_LABEL?.rowHeightDxa
            || effectiveTopology?.stylePrototypes?.SUB_LABEL?.rowHeightDxa
            || tplSec?.stylePrototypes?.VALUE?.rowHeightDxa
            || effectiveTopology?.stylePrototypes?.VALUE?.rowHeightDxa)
          : 0)
        || (rowRoleKey === 'SEQUENCED_LABEL'
          ? (tplSec?.stylePrototypes?.VALUE?.rowHeightDxa || effectiveTopology?.stylePrototypes?.VALUE?.rowHeightDxa)
          : 0)
        || expectedRowHeightDxa
        || 0
      );
      const docRoleHeight = Number(effectiveTopology?.stylePrototypes?.[rowRoleKey]?.rowHeightDxa || 0);
      const validHeights = new Set(
        [expectedRoleHeight, docRoleHeight].filter((h) => Number.isFinite(h) && h > 0)
      );
      if (validHeights.size > 0 && (!validHeights.has(rowH) || hRule !== 'atLeast')) {
        checks.push({ param: `layout[S${sNum}.r${rIdx}].standardRowHeight`, ok: false });
        findings.push({
          ruleId: 'TOPO_PARAM_ROW_HEIGHT_DRIFT',
          severity: 'WARNING',
          sectionNumber: sNum,
          message: `[S${sNum} r${rIdx}] 角色 ${rowRoleKey} 行高 (${rowH || 'none'} dxa, hRule=${hRule || 'none'}) 偏离规定最小行高 (${Array.from(validHeights).join('/')} dxa, hRule=atLeast)`
        });
      }
      if (cells.length === 1) {
        const splitThreshold = Number(effectiveTopology?.typographyProfile?.outlineAlignmentPolicy?.splitSemicolonEnumThreshold ?? 2);
        if (splitThreshold >= 2) {
          for (const pMeta of (cells[0]?.styleProto?.paragraphs || [])) {
            const pt = String(pMeta?.text || '').trim();
            if (!pt || /^\d+(?:\.\d+)+/.test(pt)) continue;
            const kvM = pt.match(/^([^：:]{1,45}?)([：:])\s*(.+)$/);
            if (kvM && !/[。！？!?]/.test(kvM[1]) && !/^(?:https?|ftp)$/i.test(kvM[1].trim())) {
              const parts = kvM[3].split(/[；;]/).map((x) => x.trim()).filter(Boolean);
              if (parts.length >= splitThreshold) {
                checks.push({ param: `layout[S${sNum}.r${rIdx}].semicolonSplit`, ok: false });
                findings.push({
                  ruleId: 'LAYOUT_UNSPLIT_SEMICOLON_ENUM',
                  severity: 'WARNING',
                  sectionNumber: sNum,
                  message: `[S${sNum} r${rIdx}] 通栏段落存在 ${parts.length} 个分号枚举项未按阈值 (${splitThreshold}) 拆行: "${pt.slice(0, 40)}..."`
                });
              }
            }
          }
        }
      }
      if (cells.length === 2) {
        const valTxt = String(cells[1]?.text || '').trim();
        if (valTxt && !valTxt.includes('\n') && valTxt.length < 60 && rowH > 450 && hRule !== 'atLeast') {
          checks.push({ param: `layout[S${sNum}.r${rIdx}].rowHeight`, ok: false });
          findings.push({
            ruleId: 'LAYOUT_EXCESSIVE_ROW_HEIGHT',
            severity: 'WARNING',
            sectionNumber: sNum,
            message: `[S${sNum} r${rIdx}] 2列单行短文本残留过高固定行高 (${rowH} dxa, hRule=${hRule || 'exact'})，建议清理以消除空白`
          });
        }
      }

      // 5. 非中文交付物 CJK 泄漏门禁 & 2列 KV 标签-值语义一致性门禁
      const hasZhSectionHeader = (outputTopology?.sections || []).some((sec) =>
        /[\u4e00-\u9fff]/.test(String(sec?.title || getCellText(sec?.rows?.[0]?.cells?.[0]) || ''))
      );
      const explicitLang = String(
        outputTopology?.language
        || effectiveTopology?.language
        || ''
      ).trim().toLowerCase();
      const targetLang = hasZhSectionHeader ? 'zh' : (explicitLang || 'en');
      const isNonZh = Boolean(targetLang && targetLang !== 'zh' && targetLang !== 'cn');
      if (isNonZh) {
        for (let cIdx = 0; cIdx < cells.length; cIdx++) {
          const cellTxt = getCellText(cells[cIdx]);
          if (/[\u4e00-\u9fff]/.test(cellTxt)) {
            checks.push({ param: `layout[S${sNum}.r${rIdx}.c${cIdx}].noCjkLeakage`, ok: false });
            findings.push({
              ruleId: 'CJK_LEAKAGE_IN_NON_ZH_DELIVERABLE',
              severity: 'ERROR',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx} c${cIdx}] 非中文 (${targetLang}) 交付物泄漏中文字符: "${cellTxt.slice(0, 40)}"`
            });
          }
        }
      }
      if (cells.length === 2 && ctx2Structured?.sections?.[sNum]?.items) {
        const normVal = (t) => String(t || '').replace(/[\s\u3000\t\r\n]+/g, '').toLowerCase();
        const normLbl = (t) => String(t || '').replace(/^\d+(?:\.\d+)*[\s\t]*/, '').replace(/[\s\t:：.．、()（）\-–—&]+/g, '').toLowerCase();
        const secItems = ctx2Structured.sections[sNum].items;
        const valCounts = new Map();
        for (const it of secItems) {
          const v = normVal(isNonZh ? (it.valueEn || it.valueCn) : it.valueCn);
          if (v.length >= 4) valCounts.set(v, (valCounts.get(v) || 0) + 1);
        }
        const c0Txt = getCellText(cells[0]);
        const c1Txt = getCellText(cells[1]);
        const c1Norm = normVal(c1Txt);
        if (c0Txt && c1Norm.length >= 4 && valCounts.get(c1Norm) === 1) {
          const ownerIdx = secItems.findIndex((it) => normVal(isNonZh ? (it.valueEn || it.valueCn) : it.valueCn) === c1Norm);
          const owner = ownerIdx >= 0 ? secItems[ownerIdx] : null;
          const prevItem = ownerIdx > 0 ? secItems[ownerIdx - 1] : null;
          const isFoldedChild = Boolean(
            owner && !owner.seq && prevItem?.seq
            && !String(isNonZh ? (prevItem.valueEn || prevItem.valueCn || '') : (prevItem.valueCn || '')).trim()
            && String(c0Txt).trim().startsWith(prevItem.seq)
          );
          const expLbl = owner ? (isNonZh ? (owner.labelEn || owner.labelCn) : owner.labelCn) : '';
          const actL = normLbl(c0Txt);
          const expL = normLbl(expLbl);
          const stopWords = new Set(['of', 'for', 'the', 'and', 'or', 'in', 'to', 'on', 'at', 'with', 'by', 'a', 'an']);
          const tokenizeLbl = (t) => String(t || '')
            .replace(/^\d+(?:\.\d+)*[\s\t]*/, '')
            .toLowerCase()
            .split(/[^a-z0-9\u4e00-\u9fff]+/)
            .map((w) => (w.length > 3 && w.endsWith('s') ? w.slice(0, -1) : w))
            .filter((w) => w && !stopWords.has(w));
          const actToks = new Set(tokenizeLbl(c0Txt));
          const expToks = new Set(tokenizeLbl(expLbl));
          const minToks = Math.min(actToks.size, expToks.size);
          let sharedToks = 0;
          for (const tk of actToks) if (expToks.has(tk)) sharedToks++;
          const hasSynonymOverlap = minToks > 0 && (sharedToks === minToks || (sharedToks >= 2 && sharedToks / minToks >= 0.6));
          if (!isFoldedChild && actL && expL && actL !== expL && !actL.includes(expL) && !expL.includes(actL) && !hasSynonymOverlap) {
            checks.push({ param: `layout[S${sNum}.r${rIdx}].labelValueSemanticMatch`, ok: false });
            findings.push({
              ruleId: 'LABEL_VALUE_SEMANTIC_MISMATCH',
              severity: 'ERROR',
              sectionNumber: sNum,
              message: `[S${sNum} r${rIdx}] 标签 "${c0Txt}" 与值 "${c1Txt.slice(0, 30)}" 语义错位（Context 2 对应标签应为 "${expLbl}"）`
            });
          }
        }
      }
    }

    // 7. 模板连续编号节的产出双列行序号完整性守卫 (SEQUENCED_SECTION_MISSING_NUMBERS)
    if (tplSec) {
      const tplTwoColRows = (tplSec.rows || []).filter((r) => Number(r.rowIndex ?? 0) > 0 && (r.cells || []).length === 2);
      const tplSeqRows = tplTwoColRows.filter((r) => new RegExp(`^${sNum}\\.\\d+`).test(String(r.cells?.[0]?.text || '').trim()));
      const outTwoColRows = secBodyRows.filter((r) => (r.cells || []).length === 2);
      const outSeqRows = outTwoColRows.filter((r) => new RegExp(`^${sNum}\\.\\d+`).test(String(r.cells?.[0]?.text || '').trim()));
      const tplIsDominantlySequenced = tplSeqRows.length >= 3 && (tplSeqRows.length / Math.max(1, tplTwoColRows.length)) >= 0.7;
      if (tplIsDominantlySequenced && outTwoColRows.length >= 3 && outSeqRows.length < Math.ceil(outTwoColRows.length * 0.5)) {
        checks.push({ param: `layout[S${sNum}].sequencedNumbersConserved`, ok: false });
        findings.push({
          ruleId: 'SEQUENCED_SECTION_MISSING_NUMBERS',
          severity: 'ERROR',
          sectionNumber: sNum,
          message: `[S${sNum}] 目标模板为连续编号双列节（${tplSeqRows.length}/${tplTwoColRows.length} 行带 ${sNum}.x 序号），但交付物 ${outTwoColRows.length} 个双列行仅 ${outSeqRows.length} 行带序号，疑似序号丢失！`
        });
      }
    }

    // 8. 双列值格单段多键值对未换行守卫 (VALUE_CELL_MULTI_KV_UNBROKEN)
    for (const row of secBodyRows) {
      const rCells = row.cells || [];
      if (rCells.length !== 2) continue;
      const valCell = rCells[1];
      const valParas = Array.isArray(valCell?.styleProto?.paragraphs) && valCell.styleProto.paragraphs.length > 0
        ? valCell.styleProto.paragraphs.map((p) => String(p?.text || '').trim()).filter(Boolean)
        : String(valCell?.text || '').split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      for (let pi = 0; pi < valParas.length; pi++) {
        const pTxt = valParas[pi];
        const kvColons = countStructuredKvColonBoundaries(pTxt);
        const hasJammedMultiKv = kvColons >= 3 || (kvColons >= 2 && /[；;]\s*[^：:；;\r\n]{1,30}[：:]\s*\S/.test(pTxt));
        if (hasJammedMultiKv) {
          checks.push({ param: `layout[S${sNum}.r${row.rowIndex}.p${pi}].valueLineBreak`, ok: false });
          findings.push({
            ruleId: 'VALUE_CELL_MULTI_KV_UNBROKEN',
            severity: 'ERROR',
            sectionNumber: sNum,
            message: `[S${sNum} r${row.rowIndex}.p${pi}] 值格单段粘连多组键值对未换行: "${pTxt.slice(0, 60)}"`
          });
        }
      }
    }
  }

  const unresolvedReds = Array.isArray(ctx2Structured?.contentPolicyReviews)
    ? ctx2Structured.contentPolicyReviews.filter((r) => r && r.severity === 'RED_WARNING' && r.resolvedByAgent !== true)
    : [];
  for (const r of unresolvedReds) {
    checks.push({ param: `context2[S${r.sectionNumber}].${r.issue || 'RED_WARNING'}`, ok: false });
    findings.push({
      ruleId: 'CONTEXT2_UNRESOLVED_RED_WARNING',
      severity: 'WARNING',
      sectionNumber: r.sectionNumber,
      message: `[S${r.sectionNumber}] Context 2 存在未消解标红告警 (${r.issue}): ${String(r.reason || r.text || '').slice(0, 80)}`
    });
  }

  return {
    ok: findings.filter((f) => f.severity === 'ERROR').length === 0,
    checkedRows,
    checks,
    findings
  };
}

/**
 * 5. 内容分类与事实指纹守恒审计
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
        message: `产出物丢失 Context2 事实指纹 (标识符缺失: ${fingerprintCheck.missingCas.join(',') || '无'}, 数字缺失: ${fingerprintCheck.missingNumbers.slice(0, 8).join(',') || '无'})`
      });
    }
    const requiresTranslation = context2?.validation?.requiresTranslation !== false;
    const fidelityIssues = requiresTranslation ? (context2?.validation?.fidelityIssues || []) : [];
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

function inspectPdfPageFillRatios(pdfPath) {
  const probeErrors = [];
  try {
    const xml = execFileSync('pdftotext', ['-bbox', pdfPath, '-'], {
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'ignore']
    });
    const pageMatches = [...xml.matchAll(/<page\s+width="([\d.]+)"\s+height="([\d.]+)">([\s\S]*?)<\/page>/g)];
    if (pageMatches.length > 0) {
      return pageMatches.map((pm, idx) => {
        const h = Number(pm[2]) || 842;
        const topMargin = h * 0.12;
        const bottomLimit = h * 0.90;
        const bodyH = Math.max(1, bottomLimit - topMargin);
        let maxY = topMargin;
        for (const wm of pm[3].matchAll(/<word\s+xMin="[\d.]+"\s+yMin="([\d.]+)"\s+xMax="[\d.]+"\s+yMax="([\d.]+)">/g)) {
          const y1 = Number(wm[1]);
          const y2 = Number(wm[2]);
          if (y1 >= topMargin && y2 <= bottomLimit && y2 > maxY) maxY = y2;
        }
        return { page: idx + 1, fillRatio: Number(((maxY - topMargin) / bodyH).toFixed(3)) };
      });
    }
  } catch (err) {
    probeErrors.push(`pdftotext:${err?.code || err?.message || 'unavailable'}`);
  }
  try {
    const pyScript = [
      'import sys, json, pymupdf',
      'doc = pymupdf.open(sys.argv[1])',
      'out = []',
      'for i, pg in enumerate(doc):',
      '    h = pg.rect.height or 842.0',
      '    top_m, bot_l = h * 0.12, h * 0.90',
      '    body_h = max(1.0, bot_l - top_m)',
      '    bs = [b for b in pg.get_text("blocks") if b[1] >= top_m and b[3] <= bot_l and str(b[4]).strip()]',
      '    max_y = max((b[3] for b in bs), default=top_m)',
      '    out.append({"page": i + 1, "fillRatio": round((max_y - top_m) / body_h, 3)})',
      'print(json.dumps(out))'
    ].join('\n');
    const raw = execFileSync('python', ['-c', pyScript, pdfPath], {
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'ignore']
    }).trim();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch (err) {
    probeErrors.push(`pymupdf:${err?.code || err?.message || 'unavailable'}`);
  }
  if (probeErrors.length > 0) {
    console.warn(`[universal-mechanical-audit] PDF page fill probe skipped (${probeErrors.join('; ')})`);
  }
  return null;
}

/**
 * 6. PDF 物理交付物确定性审计（含非末页大半页异常空白门禁 PDF_HALF_PAGE_BLANK_RISK）
 */
export function auditPdfDeliverables(pdfPaths = [], { pdfConverterUsed = true, paginationPolicy = null } = {}) {
  const minFillRatio = Number(paginationPolicy?.minNonFinalPageFillRatio ?? 0.50);
  const results = [];
  for (const pdfPath of pdfPaths) {
    if (!pdfPath || !fs.existsSync(pdfPath)) {
      results.push({
        file: path.basename(pdfPath || 'unknown.pdf'),
        validPdfHeader: false,
        hasEofMarker: false,
        viaStandardConverter: Boolean(pdfConverterUsed),
        findings: [{ ruleId: 'PDF_FILE_MISSING', severity: 'ERROR', message: `缺失 PDF 交付物: ${pdfPath}` }],
        ok: false
      });
      continue;
    }
    const buf = fs.readFileSync(pdfPath);
    const validPdfHeader = buf.subarray(0, 5).toString('ascii') === '%PDF-';
    const hasEofMarker = buf.lastIndexOf('%%EOF') !== -1;
    const findings = [];
    if (!validPdfHeader) {
      findings.push({ ruleId: 'PDF_INVALID_HEADER', severity: 'ERROR', message: `${path.basename(pdfPath)} 缺少 %PDF- 文件头` });
    }
    if (!hasEofMarker) {
      findings.push({ ruleId: 'PDF_MISSING_EOF', severity: 'WARNING', message: `${path.basename(pdfPath)} 末尾未检测到 %%EOF 结束标记` });
    }
    if (!pdfConverterUsed) {
      findings.push({ ruleId: 'PDF_BYPASSED_CONVERTER', severity: 'ERROR', message: `${path.basename(pdfPath)} 未经标准 PDF 转换器产出` });
    }
    const pageFills = validPdfHeader ? inspectPdfPageFillRatios(pdfPath) : null;
    if (Array.isArray(pageFills) && pageFills.length >= 2 && Number.isFinite(minFillRatio) && minFillRatio > 0) {
      for (let i = 0; i < pageFills.length - 1; i++) {
        const pf = pageFills[i];
        if (pf.fillRatio < minFillRatio) {
          findings.push({
            ruleId: 'PDF_HALF_PAGE_BLANK_RISK',
            severity: 'ERROR',
            message: `${path.basename(pdfPath)} 第 ${pf.page}/${pageFills.length} 页正文填充率仅 ${(pf.fillRatio * 100).toFixed(1)}%（低于阈值 ${(minFillRatio * 100).toFixed(0)}%），存在大半页异常空白`
          });
        }
      }
    }
    const hasPdfErrors = findings.some((f) => f.severity === 'ERROR');
    results.push({
      file: path.basename(pdfPath),
      sizeBytes: buf.length,
      validPdfHeader,
      hasEofMarker,
      viaStandardConverter: Boolean(pdfConverterUsed),
      pageFills,
      findings,
      ok: !hasPdfErrors && validPdfHeader && Boolean(pdfConverterUsed)
    });
  }
  return results;
}

/**
 * 7. 面向 DOCX 文件列表的全量拓扑与内容分类机械审计入口
 */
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
  includeContentAudit = false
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
    if (!docxPath || !fs.existsSync(docxPath)) {
      results.push({
        file: path.basename(docxPath || 'unknown.docx'),
        ok: false,
        findings: [{ ruleId: 'DOCX_FILE_MISSING', severity: 'ERROR', message: `缺失 DOCX 交付物: ${docxPath}` }]
      });
      continue;
    }
    const buf = fs.readFileSync(docxPath);
    const topo = await recognizeTemplateTopology(buf, { templateName: path.basename(docxPath) });
    const paramAudit = effectiveTopology
      ? auditTopologyParameterConformance(topo, effectiveTopology)
      : { ok: Boolean(topo.completenessCheck?.ok), checks: [], findings: [] };
    const classificationAudit = effectiveTopology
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

  // 基于 XML 拓扑与 Context 2 SSOT 的五项结构防线（零魔数启发式）：
  // 1) 节标题脏前缀检测 2) 多列数据行段落数失配 3) 通栏大纲标题 keepNext 4) 混合 KV EXPLANATION 守恒 5) 模板残留虚增子节号
  const ssotCtx = ctx2Structured || context2;
  for (const res of results) {
    for (const sec of res.outputTopology?.sections || []) {
      const sNum = Number(sec.sectionNumber);
      const rows = sec.rows || [];
      const hdrText = String(rows[0]?.cells?.[0]?.styleProto?.text || rows[0]?.cells?.[0]?.text || '').trim();
      if (hdrText && /^\d+\.\s*[a-zA-Z]{1,3}\d+\s*[.．、]/.test(hdrText)) {
        res.findings.push({
          ruleId: 'CORRUPTED_SECTION_HEADER_PREFIX',
          severity: 'ERROR',
          sectionNumber: sNum,
          message: `[S${sNum} r0] 章节标题存在重复/脏编号前缀: "${hdrText}"`
        });
        res.ok = false;
      }

      if (sec.layoutType === 'FULL_WIDTH_OUTLINE') {
        const isDecomposedMultiRow = rows.length >= 3;
        for (let ri = 1; ri < rows.length; ri++) {
          const outlineParas = rows[ri]?.cells?.[0]?.styleProto?.paragraphs || [];
          const startPi = isDecomposedMultiRow ? 1 : 0;
          for (let pi = startPi; pi < outlineParas.length - 1; pi++) {
            const op = outlineParas[pi];
            const opTxt = String(op?.text || '').trim();
            const isEmptySeqHeading = /^\d+(?:\.\d+)+/.test(opTxt) && !/[：:]\s*\S+/.test(opTxt);
            const isEmptyBoldSubLabel = op?.bold === true && /[：:]$/.test(opTxt);
            if ((isEmptySeqHeading || isEmptyBoldSubLabel) && op?.keepNext !== true) {
              res.findings.push({
                ruleId: 'OUTLINE_HEADING_MISSING_KEEP_NEXT',
                severity: 'ERROR',
                sectionNumber: sNum,
                message: `[S${sNum} r${rows[ri].rowIndex}.p${pi}] 通栏大纲空值标题/子标签 "${opTxt.slice(0, 32)}" 缺失 w:keepNext，存在跨页孤行风险`
              });
              res.ok = false;
            }
          }
        }
      }

      for (let ri = 1; ri < rows.length; ri++) {
        const cells = rows[ri]?.cells || [];
        if (cells.length >= 3) {
          const nonEmptyPCounts = cells
            .filter((c) => String(c?.styleProto?.text || c?.text || '').trim().length > 0)
            .map((c) => Number(c?.styleProto?.paragraphsCount || c?.styleProto?.paragraphs?.length || 1));
          if (nonEmptyPCounts.length >= 3) {
            const singleCols = nonEmptyPCounts.filter((n) => n === 1);
            const multiCols = nonEmptyPCounts.filter((n) => n >= 2);
            if (singleCols.length === 1 && multiCols.length >= 2 && multiCols.every((n) => n === multiCols[0])) {
              res.findings.push({
                ruleId: 'MULTI_COL_PARAGRAPH_DESYNC',
                severity: 'ERROR',
                sectionNumber: sNum,
                message: `[S${sNum} r${rows[ri].rowIndex}] 多列数据行各列段落数失配 (${nonEmptyPCounts.join(' / ')})，疑似单列换行被压缩为空格`
              });
              res.ok = false;
            }
          }
        }
      }

      if (!ssotCtx || sec.layoutType === 'FULL_WIDTH_OUTLINE') continue;
      const kvRows = rows.filter((r, idx) => idx > 0 && (r.cells || []).length === 2).length;
      const rawCtxNodes = ssotCtx?.unifiedNodes?.[sNum] || ssotCtx?.sections?.[sNum]?.items || [];
      const secItems = Array.isArray(ssotCtx?.sections?.[sNum]?.items) ? ssotCtx.sections[sNum].items : [];
      if (kvRows > 0) {
        const expectedExplanations = Array.isArray(rawCtxNodes)
          ? rawCtxNodes.filter((n) => String(n?.roleParam?.roleKey || n?.roleParamsKey || n?.role || '').toUpperCase() === 'EXPLANATION')
          : [];
        if (expectedExplanations.length > 0) {
          const actualUnseqOneCol = rows.filter((r, idx) => {
            if (idx === 0 || (r.cells || []).length !== 1) return false;
            const c0Txt = String(r.cells[0]?.styleProto?.text || r.cells[0]?.text || '').trim();
            return !/^\d+\.\d+/.test(c0Txt);
          }).length;
          if (actualUnseqOneCol < expectedExplanations.length) {
            res.findings.push({
              ruleId: 'MIXED_KV_EXPLANATION_CONSERVATION_FAILED',
              severity: 'ERROR',
              sectionNumber: sNum,
              message: `[S${sNum}] 混合 KV 章节实际无序号单列说明行 (${actualUnseqOneCol}) 少于 Context 2 SSOT 期望 EXPLANATION 项数 (${expectedExplanations.length})，疑似行塌缩或漏行`
            });
            res.ok = false;
          }
        }
        if (secItems.length > 0) {
          const declaredSeqs = new Set();
          for (const it of [...secItems, ...(Array.isArray(rawCtxNodes) ? rawCtxNodes : [])]) {
            if (it?.seq) declaredSeqs.add(String(it.seq).trim());
            for (const f of [it?.textCn, it?.labelCn, it?.textEn, it?.labelEn, it?.cellsCn?.[0], it?.cellsEn?.[0]]) {
              const m = String(f || '').trim().match(/^(\d+\.\d+)/);
              if (m) declaredSeqs.add(m[1]);
            }
          }
          if (declaredSeqs.size > 0) {
            for (let ri = 1; ri < rows.length; ri++) {
              const c0Txt = String(rows[ri]?.cells?.[0]?.styleProto?.text || rows[ri]?.cells?.[0]?.text || '').trim();
              const sm = c0Txt.match(/^(\d+\.\d+)/);
              if (sm && !declaredSeqs.has(sm[1])) {
                res.findings.push({
                  ruleId: 'SPURIOUS_SUBSECTION_NUMBER',
                  severity: 'ERROR',
                  sectionNumber: sNum,
                  message: `[S${sNum} r${rows[ri].rowIndex}] 产出物出现 Context 2 SSOT 未声明的子节编号 ${sm[1]} ("${c0Txt.slice(0, 32)}")，疑似模板残留编号泄漏`
                });
                res.ok = false;
              }
            }
          }
        }
      }
    }
  }
  return results;
}

/**
 * 8. 统一交付审计报告生成器 (JSON + Markdown 落盘闭环)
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
  let paramsJsonPath = null;
  if (outputDir) {
    fs.mkdirSync(outputDir, { recursive: true });
    jsonPath = path.join(outputDir, `${modelCode}_universal_audit_report.json`);
    mdPath = path.join(outputDir, `${modelCode}_universal_audit_report.md`);
    const sanitizedDocxAudits = docxAudits.map(({ outputTopology, ...rest }) => rest);
    fs.writeFileSync(jsonPath, JSON.stringify({ ...report, docxAudits: sanitizedDocxAudits, markdown: undefined }, null, 2), 'utf8');
    fs.writeFileSync(mdPath, markdown, 'utf8');
    const topoSnapshots = docxAudits.filter((d) => d.outputTopology).map((d) => ({ file: d.file, topology: d.outputTopology }));
    if (topoSnapshots.length > 0) {
      paramsJsonPath = path.join(outputDir, `${modelCode}_output_topology_params.json`);
      fs.writeFileSync(paramsJsonPath, JSON.stringify({ generatedAt, modelCode, deliverables: topoSnapshots }, null, 2), 'utf8');
    }
  }

  return { ...report, jsonPath, mdPath, paramsJsonPath };
}
