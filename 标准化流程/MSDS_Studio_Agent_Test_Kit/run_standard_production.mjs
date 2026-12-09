#!/usr/bin/env node

/**
 * MSDS-Studio 唯一标准七步覆写流水线统一执行入口 (Test Kit Standard Runner)
 *
 * 统一调度 ../../web/src/production-orchestrator.js (produceStandardDeliverables)，
 * 与 PA / HPU 全系统一，严禁绕过或使用旧版分步脚本。
 *
 * 用法:
 *   node run_standard_production.mjs [--source="<源文件路径>"] [--model="<产品型号>"] [--targetDir="<输出目录>"] [--wordDir="<Word目录>"] [--pdfDir="<PDF目录>"] [--skipUserSync]
 */

import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  produceStandardDeliverables,
  extractModelCodeFromPath,
  fetchAvailableUserPresets,
  fetchAvailableNamingPatterns,
  registerOrchestratorL1Provider,
  registerDomainAuditors
} from '../../web/src/production-orchestrator.js';
import * as userConfigDb from '../../web/src/user-config-db.js';
import { recognizeDocumentUniversal, serializeUniversalToMarkdown } from '../../web/src/recognition-engine.js';
import { createTopologyPluginSlot } from '../../web/src/topology-plugin-slot.js';
import { normalizeErrorDiagnostics, writeDiagnosticsLog } from '../../web/src/error-diagnostics.js';
import { formatStageAHandoffBanner } from '../../web/src/agent-handshake-protocol.js';
import {
  computeDeliverableSha256Manifest,
  verifyAuditReportCoverage,
  verifyThreeTaskVerdictConsistency,
  verifyAuditEvidenceChain,
  verifyAuditDefectClosure
} from '../../web/src/audit/four-layer-content-audit.js';

registerOrchestratorL1Provider(userConfigDb);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function persistCliErrorLog({ docId, outDir, stage = 'CLI_RUNNER', err, sourcePath = '', apiBase = null } = {}) {
  try {
    const safeDocId = String(docId || 'CLI_RUNNER').trim();
    const resolvedDir = outDir ? path.resolve(outDir) : path.resolve(__dirname, 'output', safeDocId);
    const diagnostics = normalizeErrorDiagnostics(err, { stage, target: 'global' });
    const logPath = writeDiagnosticsLog(resolvedDir, safeDocId, diagnostics, { sourcePath, stage });
    const logText = logPath && fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8') : String(err?.message || err || '');
    const payload = {
      docId: safeDocId,
      stage: diagnostics[0]?.stage || stage,
      primaryCode: diagnostics[0]?.code || 'CLI_ERROR',
      errorCount: diagnostics.length,
      summary: String(err?.message || err || '').slice(0, 500),
      diagnostics,
      logText,
      logPath: logPath || '',
      sourcePath: sourcePath || '',
      executionMode: apiBase ? 'docker-api' : 'local'
    };
    userConfigDb.saveUserErrorLog(payload);
    if (apiBase && typeof fetch === 'function') {
      const base = String(apiBase).replace(/\/+$/, '');
      await fetch(`${base}/error-logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(3000)
      }).catch((postErr) => {
        console.warn('⚠️ 远端错误日志上报失败（已落本地库）:', postErr?.message || postErr);
      });
    }
    if (logPath) console.error(`📄 错误诊断日志已写入并入库: ${logPath}`);
  } catch (logErr) {
    console.warn('⚠️ 错误日志持久化失败:', logErr?.message || logErr);
  }
}

function parseArgs() {
  const args = process.argv.slice(2);
  const options = {
    source: null,
    sourceDir: null,
    concurrency: 3,
    model: null,
    documentId: null,
    outputNamePattern: null,
    namingPatternId: null,
    legacy8FormatAudit: false,
    targetDir: null,
    wordDir: null,
    pdfDir: null,
    userSyncDir: null,
    facts: null,
    translations: null,
    template: null,
    topology: null,
    presets: [],
    formats: [],
    languages: [],
    confirmRequirements: false,
    listPresets: false,
    listNamingPatterns: false,
    listErrorLogs: false,
    apiBase: process.env.MSDS_API_BASE || 'http://127.0.0.1:5173/api/msds',
    localOnly: false,
    recognizeOnly: false,
    buildTopology: false,
    prepareOnly: false,
    approveContext2: false,
    verifyAuditReports: false,
    skipAudit: false,
    skipUserSync: false,
    help: false
  };

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help' || arg === '-h') options.help = true;
    else if (arg.startsWith('--sourceDir=')) options.sourceDir = arg.slice(12).replace(/^["']|["']$/g, '');
    else if (arg === '--sourceDir' && args[i + 1]) options.sourceDir = args[++i].replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--concurrency=')) options.concurrency = Math.max(1, Math.min(8, Number(arg.slice(14)) || 3));
    else if (arg.startsWith('--source=')) options.source = arg.slice(9).replace(/^["']|["']$/g, '');
    else if (arg === '--source' && args[i + 1]) options.source = args[++i].replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--sourceDocx=')) options.source = arg.slice(13).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--model=')) options.model = arg.slice(8).replace(/^["']|["']$/g, '');
    else if (arg === '--model' && args[i + 1]) options.model = args[++i].replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--documentId=')) options.documentId = arg.slice(13).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--outputNamePattern=')) options.outputNamePattern = arg.slice(20).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--namingPatternId=')) options.namingPatternId = arg.slice(18).replace(/^["']|["']$/g, '');
    else if (arg === '--legacy8FormatAudit') options.legacy8FormatAudit = true;
    else if (arg === '--listNamingPatterns') options.listNamingPatterns = true;
    else if (arg.startsWith('--targetDir=')) options.targetDir = arg.slice(12).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--wordDir=')) options.wordDir = arg.slice(10).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--pdfDir=')) options.pdfDir = arg.slice(9).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--userSyncDir=')) options.userSyncDir = arg.slice(14).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--facts=')) options.facts = arg.slice(8).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--translations=')) options.translations = arg.slice(15).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--template=')) options.template = arg.slice(11).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--topology=')) options.topology = arg.slice(11).replace(/^["']|["']$/g, '');
    else if (arg.startsWith('--presets=')) options.presets = arg.slice(10).replace(/^["']|["']$/g, '').split(',').map(s => s.trim()).filter(Boolean);
    else if (arg.startsWith('--formats=')) options.formats = arg.slice(10).replace(/^["']|["']$/g, '').split(',').map(s => s.trim()).filter(Boolean);
    else if (arg.startsWith('--languages=')) options.languages = arg.slice(12).replace(/^["']|["']$/g, '').split(',').map(s => s.trim()).filter(Boolean);
    else if (arg.startsWith('--apiBase=')) options.apiBase = arg.slice(10).replace(/^["']|["']$/g, '');
    else if (arg === '--localOnly') { options.localOnly = true; options.apiBase = null; }
    else if (arg === '--confirmRequirements') options.confirmRequirements = true;
    else if (arg === '--listPresets') options.listPresets = true;
    else if (arg === '--listErrorLogs') options.listErrorLogs = true;
    else if (arg === '--recognizeOnly') options.recognizeOnly = true;
    else if (arg === '--buildTopology') options.buildTopology = true;
    else if (arg === '--prepareOnly') options.prepareOnly = true;
    else if (arg === '--approveContext2') options.approveContext2 = true;
    else if (arg === '--verifyAuditReports') options.verifyAuditReports = true;
    else if (arg === '--skipAudit') options.skipAudit = true;
    else if (arg === '--skipUserSync') options.skipUserSync = true;
    else if (!options.source && !arg.startsWith('--')) options.source = arg.replace(/^["']|["']$/g, '');
  }
  return options;
}

async function main() {
  const options = parseArgs();
  if (options.help) {
    console.log(`
MSDS-Studio 唯一标准七步覆写流水线 Runner (Test Kit)
用法:
  node run_standard_production.mjs [选项]

选项:
  --source=<路径>         单源文件路径 (默认: ./source/ 下第一个 docx)
  --sourceDir=<目录>      多源文件批量并发目录（扫描目录下全部 .docx 并行产出，各型号独立隔离）
  --concurrency=<N>       批量并发数 (默认 3，范围 1~8)
  --documentId=<标识>     通用文档标识 (默认取源文件名主干)
  --model=<型号>          可选：兼容别名，等同 --documentId
  --targetDir=<路径>      交付物生成目录 (默认: ./output/<documentId>/)
  --wordDir=<路径>        可选：同步实际产出的 DOCX 文件至指定目录
  --pdfDir=<路径>         可选：同步实际产出的 PDF 文件至指定目录
  --facts=<路径|JSON>     可选：非标源文件事实覆盖
  --template=<路径>       可选：指定自定义母版 .docx 路径
  --topology=<路径>       可选：指定 MsdsEngineStandardTopology JSON 路径
  --listPresets           通过 API/数据库列出全部可用用户预设
  --listNamingPatterns    通过 API/数据库列出全部可复用产出物命名格式预设
  --listErrorLogs         查询用户数据库中的历史报错诊断日志（支持 --model=<DOC_ID> 过滤）
  --namingPatternId=<ID>  选用已保存的命名格式预设 ID
  --outputNamePattern=<P> 直接指定命名模板 (如 "{date}_{docId}_{lang}_{preset}")
  --presets=<id1,id2>     已确认的用户预设列表（支持多选，或传 none）
  --formats=<docx,pdf>    已确认的产出格式（含 pdf 时强制先生成 docx 再经 pdf-converter.js 转换）
  --languages=<zh,en>     已确认的目标语言（支持任意语言代码）
  --confirmRequirements   显式声明已完成 Stage 0 需求确认门禁
  --apiBase=<URL>         可选：Web/Docker API 服务基地址（默认 http://127.0.0.1:5173/api/msds）
  --localOnly             可选：仅本机执行，不连接 Docker API
  --recognizeOnly         仅执行 L2 通用全量识别，输出 JSON 与 1:1 原样 MD
  --buildTopology         仅执行 L2 9 层拓扑识别与标准可复用包构建
  --legacy8FormatAudit    可选：显式启用旧版 8 格式/16 节专项审计
  --verifyAuditReports    终审门禁：校验 --targetDir 下 4 份 .md 审计报告齐备并通过 lint:audit 反假报错门禁
  --skipUserSync          可选：跳过同步至外部目录
  --skipAudit             仅调试用，正式批准流 (--approveContext2) 严禁使用
`);
    process.exit(0);
  }

  if (options.approveContext2 && options.skipAudit) {
    console.error('❌ [AUDIT_BYPASS_FORBIDDEN_IN_APPROVAL_MODE] 正式批准产出阶段 (--approveContext2) 严禁使用 --skipAudit 跳过审计！');
    process.exit(1);
  }

  if (options.legacy8FormatAudit) {
    const [{ runMasterMsdsAudit }, { runBipolarBilayerAudit }, { audit16SectionsBilingualFidelity }] = await Promise.all([
      import('../../web/scripts/run_master_msds_audit.mjs'),
      import('../../web/scripts/audit_bipolar_bilayer.mjs'),
      import('../../web/scripts/audit_16_sections_bilingual_fidelity.mjs')
    ]);
    registerDomainAuditors({
      runMasterMsdsAudit,
      runBipolarBilayerAudit,
      auditBilingualFidelity: audit16SectionsBilingualFidelity
    });
  }

  if (options.verifyAuditReports) {
    const dir = options.targetDir ? path.resolve(options.targetDir) : null;
    const model = (options.model || options.documentId || (dir ? path.basename(dir) : '')).trim();
    if (!dir || !fs.existsSync(dir) || !model) {
      console.error(`❌ [AUDIT_REPORTS_INVALID_ARGS] --verifyAuditReports 需要有效的 --targetDir 与 --model/--documentId`);
      process.exit(1);
    }
    const requiredReports = [
      `${model}_context3.md`,
      `${model}_content_audit_report.md`,
      `${model}_topology_audit_report.md`,
      `${model}_final_audit_report.md`
    ];
    const failAuditGate = async (code, message) => {
      const fullMsg = `[${code}] ${message}`;
      console.error(`❌ ${fullMsg}`);
      await persistCliErrorLog({
        docId: model,
        outDir: dir,
        stage: 'AUDIT_VERIFICATION',
        err: new Error(fullMsg),
        sourcePath: options.source || '',
        apiBase: options.apiBase
      });
      process.exit(1);
    };
    const missing = requiredReports.filter((f) => {
      const fp = path.join(dir, f);
      return !fs.existsSync(fp) || fs.statSync(fp).size === 0;
    });
    if (missing.length > 0) {
      await failAuditGate('AUDIT_REPORTS_INCOMPLETE', `缺少或为空的终审报告: ${missing.join(', ')}`);
    }
    const lintScript = path.resolve(__dirname, '../../web/scripts/lint_audit_false_positives.mjs');
    for (const f of requiredReports.slice(1)) {
      const fp = path.join(dir, f);
      const res = spawnSync('node', [lintScript, fp], { stdio: 'inherit' });
      if ((res.status ?? 1) !== 0) {
        await failAuditGate('AUDIT_REPORT_LINT_FAILED', `${f} 未通过反假报错门禁`);
      }
    }
    const ctx3Path = path.join(dir, `${model}_context3.md`);
    const ctx3Text = fs.readFileSync(ctx3Path, 'utf8');
    const c3Failures = [];
    if (/未匹配原始段落数\*\*:\s*[1-9]\d*/.test(ctx3Text)) {
      c3Failures.push('Context 3 存在未匹配原始段落 (>0)');
    }
    const covRes = verifyAuditReportCoverage({ dir, model });
    if (covRes.expectedDeliverables.length > 0 && !covRes.ok) {
      if (covRes.missingInContentReport.length > 0) {
        c3Failures.push(`任务 1 内容审计报告未覆盖全部交付物: ${covRes.missingInContentReport.join(', ')}`);
      }
      if (covRes.missingInTopologyReport?.length > 0) {
        c3Failures.push(`任务 2 拓扑审计报告未覆盖全部交付物: ${covRes.missingInTopologyReport.join(', ')}`);
      }
      if (covRes.missingInFinalReport.length > 0) {
        c3Failures.push(`任务 3 终审报告未覆盖全部交付物: ${covRes.missingInFinalReport.join(', ')}`);
      }
    }
    const verdictRes = verifyThreeTaskVerdictConsistency({ dir, model });
    if (!verdictRes.ok) {
      c3Failures.push(...verdictRes.errors);
    }

    const lockPath = path.join(dir, `${model}_three_task_audit_lock.json`);
    const lockObj = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, 'utf8')) : null;
    if (lockObj) {
      const lockDelivs = Array.isArray(lockObj.deliverables) ? lockObj.deliverables : [];
      if (lockDelivs.length === 0) {
        await failAuditGate('EMPTY_DELIVERABLES_LOCK', '审计锁 deliverables 为空，禁止放行！请重跑阶段 B。');
      }
      const latestDelivMtime = Math.max(0, ...lockDelivs.map((d) => Number(d.mtimeMs || 0)));
      const oldestReportMtime = Math.min(...requiredReports.map((f) => fs.statSync(path.join(dir, f)).mtimeMs));
      if (latestDelivMtime > 0 && oldestReportMtime < latestDelivMtime) {
        await failAuditGate('STALE_AUDIT_REAUDIT_REQUIRED', '交付物在审计报告之后被重新生成，旧审计已失效！请对最新交付物重做三任务审计。');
      }
    }

    const evidenceRes = verifyAuditEvidenceChain({ dir, model, lock: lockObj });
    if (!evidenceRes.ok) {
      c3Failures.push(...evidenceRes.errors);
    }
    if (c3Failures.length > 0) {
      await failAuditGate('DELIVERABLE_AUDIT_GATE_FAILED', c3Failures.join('; '));
    }

    const closureRes = verifyAuditDefectClosure({ dir, model, verdictRes });
    if (closureRes.hasOpenDefects) {
      if (lockObj) {
        lockObj.auditStatus = 'AUDIT_DEFECTS_OPEN';
        lockObj.finalVerdict = 'BLOCKED';
        lockObj.openDefects = closureRes.openDefects;
        lockObj.remediationRoute = closureRes.remediationRoute;
        lockObj.verifiedAt = new Date().toISOString();
        fs.writeFileSync(lockPath, JSON.stringify(lockObj, null, 2), 'utf8');
      }
      console.error(`\n============================================================`);
      console.error(`❌ [AUDIT_DEFECTS_OPEN] (AWAITING_CALLER_COGNITIVE_ACTION) ${model} 终审未通过，严禁放行归档！`);
      console.error(`   • 终审裁决: ${verdictRes.finalVerdict} | task1Fail=${verdictRes.task1Fail} | task2Fail=${verdictRes.task2Fail} | 未关闭缺陷数=${closureRes.openDefects.length}`);
      console.error(`   • 处置分流 (remediationRoute): ${closureRes.remediationRoute}`);
      if (closureRes.remediationRoute === 'ENGINE_OR_TEMPLATE_BLOCKER') {
        console.error(`   • 强制动作: 存在不改源码无法解决的引擎/模板级缺陷，立即停机并向用户呈报完整错误日志与实测截图，严禁私自改码或带病交付！`);
      } else {
        console.error(`   • 强制动作: 回流至 Context 2 修正全部缺陷 → 重跑阶段 B (--approveContext2) → 对最新产物重做三任务审计直至缺陷清零后重新执行 --verifyAuditReports！`);
      }
      console.error(`============================================================\n`);
      await persistCliErrorLog({
        docId: model,
        outDir: dir,
        stage: 'AUDIT_VERIFICATION',
        err: new Error(`[AUDIT_DEFECTS_OPEN] ${model} 终审阻断 (finalVerdict=${verdictRes.finalVerdict}, route=${closureRes.remediationRoute}, openDefects=${closureRes.openDefects.length})`),
        sourcePath: options.source || '',
        apiBase: options.apiBase
      });
      process.exit(1);
    }

    if (lockObj) {
      lockObj.auditStatus = 'VERIFIED';
      lockObj.finalVerdict = verdictRes.finalVerdict;
      lockObj.openDefects = [];
      lockObj.verifiedAt = new Date().toISOString();
      fs.writeFileSync(lockPath, JSON.stringify(lockObj, null, 2), 'utf8');
    }
    console.log(`✅ [AUDIT_REPORTS_VERIFIED] ${model} 全套 4 份终审报告齐备、SHA-256 证据链一致、晚于交付物且 0 未关闭缺陷！`);
    return;
  }

  if (options.listPresets) {
    const presets = await fetchAvailableUserPresets({ apiBase: options.apiBase });
    process.stdout.write(JSON.stringify({ count: presets.length, presets }, null, 2) + '\n');
    return;
  }
  if (options.listNamingPatterns) {
    const namingPatterns = await fetchAvailableNamingPatterns({ apiBase: options.apiBase });
    process.stdout.write(JSON.stringify({ count: namingPatterns.length, namingPatterns }, null, 2) + '\n');
    return;
  }
  if (options.listErrorLogs) {
    const filterDocId = options.model || options.documentId || null;
    let logs = null;
    if (options.apiBase && typeof fetch === 'function') {
      try {
        const base = String(options.apiBase).replace(/\/+$/, '');
        const qs = filterDocId ? `?docId=${encodeURIComponent(filterDocId)}` : '';
        const resp = await fetch(`${base}/error-logs${qs}`, { signal: AbortSignal.timeout(3000) });
        if (resp.ok) {
          const json = await resp.json();
          if (Array.isArray(json?.data)) logs = json.data;
        }
      } catch {}
    }
    if (!logs) {
      logs = userConfigDb.listUserErrorLogs({ docId: filterDocId, limit: 50 });
    }
    process.stdout.write(JSON.stringify({ count: logs.length, logs }, null, 2) + '\n');
    return;
  }

  if (options.recognizeOnly) {
    if (!options.source || !fs.existsSync(options.source)) {
      console.error(`❌ --recognizeOnly 需要有效的 --source 文件路径: ${options.source || '未指定'}`);
      process.exit(1);
    }
    const baseName = path.basename(options.source, path.extname(options.source));
    const outDir = options.targetDir ? path.resolve(options.targetDir) : path.resolve(__dirname, 'output', baseName);
    fs.mkdirSync(outDir, { recursive: true });
    const universal = await recognizeDocumentUniversal(options.source, { sourceName: path.basename(options.source), io: fs });
    const md = serializeUniversalToMarkdown(universal);
    const jsonOut = path.join(outDir, `${baseName}_universal_recognition.json`);
    const mdOut = path.join(outDir, `${baseName}_recognition_result.md`);
    fs.writeFileSync(jsonOut, JSON.stringify(universal, null, 2));
    fs.writeFileSync(mdOut, md);
    console.log(`✅ [RECOGNIZE_ONLY] 通用全量识别完成: ${universal.tables.length} 表 / ${universal.coverage.normalizedCellCount} 格`);
    console.log(`   • JSON: ${jsonOut}`);
    console.log(`   • MD (1:1): ${mdOut}`);
    return;
  }

  if (options.buildTopology) {
    const tplPath = options.template || options.source;
    if (!tplPath || !fs.existsSync(tplPath)) {
      console.error(`❌ --buildTopology 需要有效的 --template 或 --source 文件路径: ${tplPath || '未指定'}`);
      process.exit(1);
    }
    const baseName = path.basename(tplPath, path.extname(tplPath));
    const outDir = options.targetDir ? path.resolve(options.targetDir) : path.resolve(__dirname, 'output', baseName);
    fs.mkdirSync(outDir, { recursive: true });
    const slot = createTopologyPluginSlot({ io: fs });
    await slot.mountTemplate(tplPath, { templateName: path.basename(tplPath) });
    const bundle = slot.exportTopologyBundle();
    const topoOut = path.join(outDir, `${baseName}_built_topology.json`);
    fs.writeFileSync(topoOut, JSON.stringify(bundle, null, 2));
    slot.unmountTemplate();
    console.log(`✅ [BUILD_TOPOLOGY] 9层拓扑构建完成: ${bundle.sectionsCount} 节 | 完整度=${bundle.completenessCheck?.passedCount}/${bundle.completenessCheck?.totalChecks}`);
    console.log(`   • Bundle: ${topoOut}`);
    return;
  }

  if (options.sourceDir) {
    const srcDir = path.resolve(options.sourceDir);
    if (!fs.existsSync(srcDir)) {
      console.error(`❌ [BATCH_SOURCE_DIR_NOT_FOUND] 源目录不存在: ${srcDir}`);
      process.exit(1);
    }
    const batchFiles = fs.readdirSync(srcDir)
      .filter((f) => f.toLowerCase().endsWith('.docx') && !f.startsWith('~$'))
      .map((f) => path.join(srcDir, f));
    if (batchFiles.length === 0) {
      console.error(`❌ [BATCH_SOURCE_DIR_EMPTY] 源目录下未找到有效 .docx 文件: ${srcDir}`);
      process.exit(1);
    }
    const baseOutRoot = options.targetDir ? path.resolve(options.targetDir) : path.resolve(__dirname, 'output');
    console.log(`🚀 [BATCH_MODE] 发现 ${batchFiles.length} 份源文件，并发度=${options.concurrency}，输出根目录=${baseOutRoot}`);
    const batchResults = [];
    for (let idx = 0; idx < batchFiles.length; idx += options.concurrency) {
      const slice = batchFiles.slice(idx, idx + options.concurrency);
      const settled = await Promise.allSettled(slice.map(async (fp) => {
        const itemModel = (extractModelCodeFromPath(fp) || path.basename(fp, '.docx')).toUpperCase();
        const itemTargetDir = path.join(baseOutRoot, itemModel);
        let itemFacts = {};
        const autoTrans = path.join(itemTargetDir, `${itemModel}_context2_translations.json`);
        if (options.approveContext2 && fs.existsSync(autoTrans)) {
          itemFacts.translations = JSON.parse(fs.readFileSync(autoTrans, 'utf8'));
        }
        const res = await produceStandardDeliverables({
          sourceFilePath: fp,
          documentId: itemModel,
          modelCode: itemModel,
          outputNamePattern: options.outputNamePattern,
          namingPatternId: options.namingPatternId,
          targetDir: itemTargetDir,
          wordDir: options.wordDir,
          pdfDir: options.pdfDir,
          userSyncDir: options.userSyncDir,
          facts: itemFacts,
          presets: options.presets,
          formats: options.formats,
          languages: options.languages,
          confirmRequirements: options.confirmRequirements,
          apiBase: options.apiBase,
          templatePath: options.template,
          topologyPath: options.topology,
          legacy8FormatAudit: options.legacy8FormatAudit,
          prepareOnly: options.prepareOnly,
          approveContext2: options.approveContext2,
          skipAudit: options.skipAudit,
          skipUserSync: options.skipUserSync
        });
        return { file: fp, model: itemModel, status: res.status || 'SUCCESS', targetDir: itemTargetDir };
      }));
      for (let j = 0; j < settled.length; j++) {
        const s = settled[j];
        if (s.status === 'fulfilled') batchResults.push({ ok: true, ...s.value });
        else batchResults.push({ ok: false, file: slice[j], error: s.reason?.message || String(s.reason) });
      }
    }
    const failCount = batchResults.filter((r) => !r.ok).length;
    console.log(JSON.stringify({ total: batchResults.length, succeeded: batchResults.length - failCount, failed: failCount, results: batchResults }, null, 2));
    if (failCount > 0) process.exit(1);
    return;
  }

  let sourcePath = options.source;
  if (!sourcePath) {
    const defaultSourceDir = path.resolve(__dirname, 'source');
    if (fs.existsSync(defaultSourceDir)) {
      const candidates = fs.readdirSync(defaultSourceDir).filter(f => f.endsWith('.docx') && !f.startsWith('~$'));
      if (candidates.length > 0) sourcePath = path.join(defaultSourceDir, candidates[0]);
    }
  }
  if (!sourcePath || !fs.existsSync(sourcePath)) {
    console.error(`❌ 未找到有效的源文件: ${sourcePath || '未指定'}`);
    process.exit(1);
  }

  const modelCode = (options.model || extractModelCodeFromPath(sourcePath)).toUpperCase();
  const targetDir = options.targetDir
    ? path.resolve(options.targetDir)
    : path.resolve(__dirname, 'output', modelCode);

  let customFacts = {};
  if (options.facts) {
    customFacts = fs.existsSync(options.facts)
      ? JSON.parse(fs.readFileSync(options.facts, 'utf8'))
      : JSON.parse(options.facts);
  }

  if (options.translations) {
    const tObj = fs.existsSync(options.translations)
      ? JSON.parse(fs.readFileSync(options.translations, 'utf8'))
      : JSON.parse(options.translations);
    customFacts.translations = { ...(customFacts.translations || {}), ...tObj };
  }

  console.log(`============================================================`);
  console.log(`🚀 [MSDS-Studio Test Kit] 启动标准生产流水线 (${options.prepareOnly ? '阶段A: Context 2 预处理导出' : '阶段B: Agent 已校对批准，执行写入与产出'})`);
  console.log(`   • 产品型号: ${modelCode}`);
  console.log(`   • 源文件路径: ${sourcePath}`);
  console.log(`   • 输出目录: ${targetDir}`);
  console.log(`============================================================\n`);

  const result = await produceStandardDeliverables({
    sourceFilePath: sourcePath,
    documentId: options.documentId,
    modelCode: options.model,
    outputNamePattern: options.outputNamePattern,
    namingPatternId: options.namingPatternId,
    targetDir,
    wordDir: options.wordDir,
    pdfDir: options.pdfDir,
    userSyncDir: options.userSyncDir,
    facts: customFacts,
    presets: options.presets,
    formats: options.formats,
    languages: options.languages,
    confirmRequirements: options.confirmRequirements,
    apiBase: options.apiBase,
    templatePath: options.template,
    topologyPath: options.topology,
    legacy8FormatAudit: options.legacy8FormatAudit,
    prepareOnly: options.prepareOnly,
    approveContext2: options.approveContext2,
    skipAudit: options.skipAudit,
    skipUserSync: options.skipUserSync
  });

  if (result.status === 'AWAITING_AGENT_PROOFREAD') {
    if (result.stageAHandoffContract) {
      console.log(`\n${formatStageAHandoffBanner(result.stageAHandoffContract)}\n`);
    } else {
      console.log(`\n============================================================`);
      console.log(`⏸️  [GATE: AWAITING_AGENT_PROOFREAD] ${result.modelCode} Context 1 & Context 2 已就绪！`);
      console.log(`   • Context 1 (JSON): ${result.context1JsonPath}`);
      console.log(`   • Context 1 (1:1 MD): ${result.context1MdPath}`);
      console.log(`   • Context 2 校对视图 (MD): ${result.reviewMdPath}`);
      console.log(`   • Context 2 分类结构 (JSON): ${result.classificationJsonPath}`);
      console.log(`   • Context 2 译文补丁 (JSON): ${result.translationsJsonPath}`);
      console.log(`============================================================\n`);
    }
    return;
  }

  const resolvedOutDir = result.targetDir || targetDir;
  const lockPath = path.join(resolvedOutDir, `${result.modelCode}_three_task_audit_lock.json`);
  const rawDelivPaths = (result.deliverables || [])
    .flatMap((d) => (typeof d === 'string' ? [d] : [d?.path, d?.filePath, d?.docxPath, d?.pdfPath].filter(Boolean)));
  const scannedDelivPaths = rawDelivPaths.length > 0
    ? rawDelivPaths
    : (fs.existsSync(resolvedOutDir)
      ? fs.readdirSync(resolvedOutDir)
          .filter((f) => /\.(docx|pdf)$/i.test(f) && f.startsWith(result.modelCode))
          .map((f) => path.join(resolvedOutDir, f))
      : []);
  const delivEntries = computeDeliverableSha256Manifest(scannedDelivPaths);
  fs.writeFileSync(lockPath, JSON.stringify({
    modelCode: result.modelCode,
    auditStatus: 'PENDING_AGENT_THREE_TASK_AUDIT',
    generatedAt: new Date().toISOString(),
    deliverables: delivEntries
  }, null, 2), 'utf8');

  console.log(`\n============================================================`);
  console.log(`🎉 [SUCCESS] 🏆 ${result.modelCode} 标准七步覆写与机械审计全绿完成！`);
  console.log(`   • 总耗时: ${result.totalDurationSec} 秒`);
  console.log(`   • 交付目录: ${result.targetDir}`);
  console.log(`   • 审计状态锁: ${lockPath} (PENDING_AGENT_THREE_TASK_AUDIT)`);
  console.log(`   • 下一步（强制 AWAITING_CALLER_COGNITIVE_ACTION）: Agent 必须亲自执行三任务审计并输出 4 份 .md 报告，最后运行 --verifyAuditReports 解锁！`);
  console.log(`============================================================\n`);
}

main().catch(async (err) => {
  const cliOpts = parseArgs();
  if (!err?._errorLoggedToDb) {
    const docId = (cliOpts.model || cliOpts.documentId || (cliOpts.source ? path.basename(cliOpts.source, path.extname(cliOpts.source)) : 'CLI_RUNNER')).trim();
    const outDir = cliOpts.targetDir ? path.resolve(cliOpts.targetDir) : path.resolve(__dirname, 'output', docId);
    await persistCliErrorLog({
      docId,
      outDir,
      stage: 'CLI_RUNNER',
      err,
      sourcePath: cliOpts.source || '',
      apiBase: cliOpts.apiBase
    });
  } else if (err?.diagnosticsLogPath) {
    console.error(`📄 错误诊断日志已写入并入库: ${err.diagnosticsLogPath}`);
  }
  console.error('\n❌ 流水线执行异常中断:', err.message || err);
  process.exit(1);
});
