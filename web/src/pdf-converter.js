import { execFile, execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import JSZip from 'jszip';

const execFileAsync = promisify(execFile);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
/** 仓库根目录（web/src → ../..），用于定位交付物内置运行时。 */
const REPO_ROOT = path.resolve(__dirname, '..', '..');

/** 环境变量：显式指定转换器可执行文件（最高优先级）。 */
export const ENV_SOFFICE_PATH = 'MSDS_PDF_SOFFICE';
/** 环境变量：覆盖交付物内置运行时目录。 */
export const ENV_BUNDLED_DIR = 'MSDS_PDF_BUNDLED_DIR';
/** 环境变量：覆盖转换用 LibreOffice 用户配置目录（影响确定性）。 */
export const ENV_PROFILE_DIR = 'MSDS_PDF_PROFILE_DIR';
/** 环境变量：显式启用或禁用 Windows COM 层（'1'/'true' 启用，'0'/'false' 禁用）。 */
export const ENV_FORCE_COM = 'MSDS_PDF_FORCE_COM';
/** 环境变量：显式硬关闭 PDF 导出（'1'/'true' 禁用全部后端解析）。 */
export const ENV_DISABLE = 'MSDS_PDF_DISABLE';

/** 交付物内置运行时约定目录。 */
export const BUNDLED_RUNTIME_DIR = path.join(REPO_ROOT, 'tools', 'libreoffice');
/** 固定导出 filter，保证导出参数可复现。 */
export const EXPORT_FILTER = 'pdf:writer_pdf_Export';

const CAPABILITY_TTL_MS = 30_000;

/** 后端解析层级顺序（用于诊断输出的稳定排序）。 */
const TIER_ORDER = ['env', 'com', 'bundled', 'system'];
/** 各层级的人类可读名称。 */
const TIER_LABELS = {
  env: '环境变量指定',
  com: 'Windows COM 自动化',
  bundled: '交付物内置运行时',
  system: '系统已安装转换器',
};

/** @type {{ value: any, at: number } | null} */
let capabilityCache = null;
let comProbeCache = null;
const versionCache = new Map();

/* ------------------------------------------------------------------ *
 * 可执行文件探测
 * ------------------------------------------------------------------ */

function isExecutableFile(p) {
  try {
    const st = fsSync.statSync(p);
    if (!st.isFile()) return false;
    if (process.platform !== 'win32') {
      fsSync.accessSync(p, fsSync.constants.X_OK);
    }
    return true;
  } catch {
    return false;
  }
}

/** 在 PATH 中按平台后缀查找同名可执行文件。 */
function findOnPath(names) {
  const entries = (process.env.PATH || '').split(path.delimiter).filter(Boolean);
  const suffixes = process.platform === 'win32' ? ['', '.com', '.exe', '.cmd', '.bat'] : [''];
  for (const dir of entries) {
    for (const name of names) {
      for (const suffix of suffixes) {
        const candidate = path.join(dir, name + suffix);
        if (isExecutableFile(candidate)) return candidate;
      }
    }
  }
  return null;
}

/** 解析候选列表：绝对路径直接判定，裸名走 PATH 查找。 */
function resolveFromCandidates(candidates) {
  const bare = [];
  for (const c of candidates) {
    if (!c) continue;
    if (path.isAbsolute(c)) {
      if (isExecutableFile(c)) return c;
    } else {
      bare.push(c);
    }
  }
  if (bare.length) return findOnPath(bare);
  return null;
}

/** 交付物内置运行时候选路径（含可移植归档的多种布局）。 */
export function bundledCandidates() {
  const dir = process.env[ENV_BUNDLED_DIR] || BUNDLED_RUNTIME_DIR;
  const candidates = [];

  // 清单优先：获取脚本解包后会写入 runtime.json 记录真实可执行文件位置，
  // 使解析不受各平台官方归档内部布局差异影响。
  try {
    const manifestPath = path.join(dir, 'runtime.json');
    if (fsSync.existsSync(manifestPath)) {
      const manifest = JSON.parse(fsSync.readFileSync(manifestPath, 'utf8'));
      const declared = typeof manifest?.soffice === 'string' ? manifest.soffice : null;
      if (declared) {
        candidates.push(path.isAbsolute(declared) ? declared : path.join(dir, declared));
      }
    }
  } catch (manifestErr) {
    console.warn('[pdf-converter] runtime.json parse warning:', manifestErr?.message || manifestErr);
  }

  candidates.push(
    path.join(dir, 'program', 'soffice.com'),
    path.join(dir, 'program', 'soffice.exe'),
    path.join(dir, 'program', 'soffice'),
    path.join(dir, 'soffice'),
    path.join(dir, 'Contents', 'MacOS', 'soffice'),
    path.join(dir, 'MacOS', 'soffice'),
    path.join(dir, 'LibreOffice.app', 'Contents', 'MacOS', 'soffice'),
    path.join(dir, 'program', 'soffice.bin'),
  );
  return candidates;
}

/** 系统已安装转换器候选路径。 */
export function systemCandidates() {
  if (process.platform === 'win32') {
    return [
      'C:\\Program Files\\LibreOffice\\program\\soffice.com',
      'C:\\Program Files\\LibreOffice\\program\\soffice.exe',
      'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.com',
      'C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe',
      'soffice',
    ];
  }
  if (process.platform === 'darwin') {
    return [
      '/Applications/LibreOffice.app/Contents/MacOS/soffice',
      '/opt/homebrew/bin/soffice',
      '/usr/local/bin/soffice',
      'soffice',
    ];
  }
  return [
    '/usr/bin/soffice',
    '/usr/bin/libreoffice',
    '/usr/local/bin/soffice',
    '/snap/bin/libreoffice',
    '/opt/libreoffice/program/soffice',
    'soffice',
    'libreoffice',
  ];
}

/* ------------------------------------------------------------------ *
 * Windows COM 探测（保持既有语义，仅补缓存开关）
 * ------------------------------------------------------------------ */

/**
 * 探测 Windows 环境下是否存在 WPS 或 Office COM 自动化组件。
 * @param {{ refresh?: boolean }} [options]
 */
export function isWindowsComAvailable(options = {}) {
  if (process.platform !== 'win32') return false;
  if (!options.refresh && comProbeCache !== null) return comProbeCache;
  try {
    const stdout = execFileSync('powershell.exe', [
      '-NoProfile',
      '-ExecutionPolicy',
      'Bypass',
      '-Command',
      "$app = $null; try { try { $app = New-Object -ComObject kwps.application } catch { try { $app = New-Object -ComObject wps.application } catch { $app = New-Object -ComObject Word.Application } }; if ($app) { Write-Output 'OK' } } finally { if ($app) { $app.Quit() } }",
    ], { timeout: 8000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    comProbeCache = String(stdout).includes('OK');
  } catch {
    comProbeCache = false;
  }
  return comProbeCache;
}

/* ------------------------------------------------------------------ *
 * 字体就绪探测
 * ------------------------------------------------------------------ */

const CJK_FONT_DIR_HINTS = [
  '/usr/share/fonts/opentype/noto',
  '/usr/share/fonts/truetype/noto',
  '/usr/share/fonts/noto-cjk',
  '/usr/share/fonts/truetype/arphic',
  '/usr/share/fonts/truetype/wqy',
  '/usr/share/fonts/opentype/source-han-sans',
  '/usr/share/fonts/opentype/source-han-serif',
  '/Library/Fonts',
  '/System/Library/Fonts',
];

const CJK_FONT_STEMS = ['NotoSansCJK', 'NotoSerifCJK', 'SourceHanSans', 'SourceHanSerif', 'wqy', 'uming', 'ukai', 'msyh', 'simsun', 'simhei'];

function dirContainsCjkFont(dir) {
  try {
    const entries = fsSync.readdirSync(dir);
    return entries.some((name) => CJK_FONT_STEMS.some((stem) => name.toLowerCase().includes(stem.toLowerCase())));
  } catch {
    return false;
  }
}

/**
 * 判定中文字体是否就绪。
 * @returns {{ status: 'ready'|'missing'|'unknown', detail: string, matched: string|null }}
 */
export function checkCjkFonts() {
  if (process.platform === 'win32') {
    return { status: 'ready', detail: 'Windows 系统自带中文字体（无需额外安装）', matched: 'system' };
  }
  try {
    const out = execFileSync('fc-list', [':lang=zh', 'family'], {
      timeout: 5000,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    const first = String(out).split('\n').map((l) => l.trim()).filter(Boolean)[0] || null;
    if (first) return { status: 'ready', detail: `fontconfig 报告可用中文字体：${first}`, matched: first };
    return { status: 'missing', detail: 'fontconfig 未报告任何中文字体', matched: null };
  } catch {
    for (const hint of CJK_FONT_DIR_HINTS) {
      if (dirContainsCjkFont(hint)) {
        return { status: 'ready', detail: `字体目录命中：${hint}`, matched: hint };
      }
    }
    return { status: 'unknown', detail: '环境缺少 fc-list，且未在常见字体目录命中中文字体', matched: null };
  }
}

/* ------------------------------------------------------------------ *
 * 能力描述与四层解析
 * ------------------------------------------------------------------ */

function probeVersion(executable) {
  if (!executable) return null;
  if (versionCache.has(executable)) return versionCache.get(executable);
  let version = null;
  try {
    const out = execFileSync(executable, ['--version'], {
      timeout: 15000,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    version = String(out).split('\n').map((l) => l.trim()).filter(Boolean)[0] || null;
  } catch {
    version = null;
  }
  versionCache.set(executable, version);
  return version;
}

function buildCapability() {
  const attempts = [];
  let backend = null;
  let executable = null;

  // 显式硬关闭：运维可整体停用 PDF 导出；同时让"能力缺失"的降级路径可被确定性测试
  const disableSetting = (process.env[ENV_DISABLE] || '').trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(disableSetting)) {
    const fonts = checkCjkFonts();
    return {
      available: false,
      backend: null,
      backendLabel: null,
      executable: null,
      version: null,
      exportFilter: null,
      fontsReady: fonts.status === 'ready',
      fontsStatus: fonts.status,
      fontsDetail: fonts.detail,
      fontsMatched: fonts.matched,
      profileDir: resolveProfileDir(),
      platform: process.platform,
      reason: `PDF 导出已被环境变量 ${ENV_DISABLE} 显式禁用`,
      remedy: `如需恢复 PDF 导出，请移除环境变量 ${ENV_DISABLE} 并重启服务`,
      warnings: [],
      attempts: TIER_ORDER.map((tier) => ({
        source: tier,
        label: TIER_LABELS[tier],
        ok: false,
        skipped: true,
        detail: `未评估（已被 ${ENV_DISABLE} 禁用）`,
      })),
      probedAt: new Date().toISOString(),
      disabled: true,
    };
  }

  // 第 1 层：环境变量显式指定
  const envPath = (process.env[ENV_SOFFICE_PATH] || '').trim();
  if (envPath) {
    const resolved = path.isAbsolute(envPath)
      ? (isExecutableFile(envPath) ? envPath : null)
      : findOnPath([envPath]);
    attempts.push({
      source: 'env',
      label: '环境变量指定',
      ok: Boolean(resolved),
      detail: resolved ? `使用 ${resolved}` : `环境变量 ${ENV_SOFFICE_PATH} 指向的路径不可执行：${envPath}`,
    });
    if (resolved) {
      backend = 'env';
      executable = resolved;
    }
  } else {
    attempts.push({ source: 'env', label: '环境变量指定', ok: false, detail: `未设置 ${ENV_SOFFICE_PATH}` });
  }

  // 第 2 层：Windows COM（仅 Windows，可被 MSDS_PDF_FORCE_COM 显式开关）
  if (!backend) {
    const comSetting = (process.env[ENV_FORCE_COM] || '').trim().toLowerCase();
    const comDisabled = ['0', 'false', 'no', 'off'].includes(comSetting);
    const comForced = ['1', 'true', 'yes', 'on'].includes(comSetting);
    if (process.platform !== 'win32') {
      attempts.push({ source: 'com', label: 'Windows COM 自动化', ok: false, detail: `平台 ${process.platform} 不支持 COM` });
    } else if (comDisabled) {
      attempts.push({ source: 'com', label: 'Windows COM 自动化', ok: false, detail: `已被 ${ENV_FORCE_COM} 显式禁用` });
    } else {
      const comOk = comForced ? true : isWindowsComAvailable();
      attempts.push({
        source: 'com',
        label: 'Windows COM 自动化',
        ok: comOk,
        detail: comOk
          ? `检测到可用的 WPS/Word COM 组件${comForced ? `（由 ${ENV_FORCE_COM} 强制启用）` : ''}`
          : '未检测到可用的 WPS/Word COM 组件',
      });
      if (comOk) backend = 'com';
    }
  }

  // 第 3 层：交付物内置运行时
  if (!backend) {
    const bundled = resolveFromCandidates(bundledCandidates());
    attempts.push({
      source: 'bundled',
      label: '交付物内置运行时',
      ok: Boolean(bundled),
      detail: bundled ? `命中 ${bundled}` : `未在 ${process.env[ENV_BUNDLED_DIR] || BUNDLED_RUNTIME_DIR} 找到可执行转换器`,
    });
    if (bundled) {
      backend = 'bundled';
      executable = bundled;
    }
  }

  // 第 4 层：系统已安装转换器
  if (!backend) {
    const system = resolveFromCandidates(systemCandidates());
    attempts.push({
      source: 'system',
      label: '系统已安装转换器',
      ok: Boolean(system),
      detail: system ? `命中 ${system}` : '系统未安装 LibreOffice 或不在已知路径与 PATH 中',
    });
    if (system) {
      backend = 'system';
      executable = system;
    }
  }

  // 未被评估的层级（已由更高优先级后端满足）也如实登记，便于排查"为什么没走内置运行时"
  const evaluated = new Set(attempts.map((a) => a.source));
  for (const tier of TIER_ORDER) {
    if (!evaluated.has(tier)) {
      attempts.push({
        source: tier,
        label: TIER_LABELS[tier],
        ok: false,
        skipped: true,
        detail: '未评估（已由更高优先级的后端满足）',
      });
    }
  }
  attempts.sort((a, b) => TIER_ORDER.indexOf(a.source) - TIER_ORDER.indexOf(b.source));

  const fonts = checkCjkFonts();
  const available = Boolean(backend);
  const warnings = [];
  if (available && fonts.status === 'missing') {
    warnings.push('转换器可用，但未检测到中文字体，中文内容可能渲染为缺字方块');
  }
  if (available && fonts.status === 'unknown') {
    warnings.push('无法确认中文字体就绪状态，建议核对交付物字体安装');
  }

  const backendLabel = backend
    ? (attempts.find((a) => a.source === backend)?.label || backend)
    : null;
  const missingParts = attempts.filter((a) => !a.ok).map((a) => a.label);

  return {
    available,
    backend,
    backendLabel,
    executable,
    version: backend && backend !== 'com' ? probeVersion(executable) : (backend === 'com' ? 'via COM (WPS/Word)' : null),
    exportFilter: backend && backend !== 'com' ? EXPORT_FILTER : null,
    fontsReady: fonts.status === 'ready',
    fontsStatus: fonts.status,
    fontsDetail: fonts.detail,
    fontsMatched: fonts.matched,
    profileDir: resolveProfileDir(),
    platform: process.platform,
    reason: available ? null : `未找到可用的 PDF 转换运行时，已尝试：${missingParts.join(' → ')}`,
    remedy: available
      ? null
      : `请任选其一：1) 设置环境变量 ${ENV_SOFFICE_PATH} 指向转换器；2) 把运行时放入 ${BUNDLED_RUNTIME_DIR}（可执行 scripts/fetch-pdf-runtime.* 获取）；3) 在系统安装 LibreOffice；4) Windows 上安装 WPS 或 Office 以启用 COM 转换`,
    warnings,
    attempts,
    probedAt: new Date().toISOString(),
  };
}

/**
 * 读取当前 PDF 能力描述（带 30 秒缓存）。
 * @param {{ refresh?: boolean }} [options]
 */
export function getPdfCapability(options = {}) {
  const now = Date.now();
  if (!options.refresh && capabilityCache && now - capabilityCache.at < CAPABILITY_TTL_MS) {
    return capabilityCache.value;
  }
  const value = buildCapability();
  capabilityCache = { value, at: now };
  return value;
}

/** 兼容既有调用：保留布尔可用性语义。 */
export function isPdfConverterAvailable() {
  return getPdfCapability().available;
}

/** 兼容既有调用：返回解析到的转换器路径，未命中时回退为平台默认名。 */
export function getSofficePath() {
  const cap = getPdfCapability();
  if (cap.backend && cap.backend !== 'com') return cap.executable;
  return process.platform === 'win32' ? 'soffice.com' : 'soffice';
}

/* ------------------------------------------------------------------ *
 * 转换实现
 * ------------------------------------------------------------------ */

function resolveProfileDir() {
  const configured = (process.env[ENV_PROFILE_DIR] || '').trim();
  if (configured) return configured;
  return path.join(os.tmpdir(), 'msds-pdf-lo-profile');
}

/**
 * 基于 Windows COM (优先 WPS，其次 Word) 批量将临时目录下的 docx 转译为同名 pdf
 */
async function convertViaWindowsCom(tmpDir, timeoutMs = 60000) {
  const psScript = `
param([string]$dir)
$ErrorActionPreference = "Stop"
$app = $null
try {
    try {
        $app = New-Object -ComObject kwps.application
    } catch {
        try {
            $app = New-Object -ComObject wps.application
        } catch {
            $app = New-Object -ComObject Word.Application
        }
    }
    $app.Visible = $false
    $files = Get-ChildItem -Path $dir -Filter "*.docx"
    foreach ($f in $files) {
        $pdfPath = [System.IO.Path]::ChangeExtension($f.FullName, ".pdf")
        $doc = $app.Documents.Open($f.FullName, $false, $true)
        $doc.ExportAsFixedFormat($pdfPath, 17, $false)
        $doc.Close($false)
    }
} finally {
    if ($null -ne $app) {
        try { $app.Quit() } catch { Write-Verbose $_ }
        try { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($app) | Out-Null } catch { Write-Verbose $_ }
        [System.GC]::Collect()
        [System.GC]::WaitForPendingFinalizers()
    }
}
`;
  const psPath = path.join(tmpDir, 'convert_batch.ps1');
  await fs.writeFile(psPath, psScript, 'utf8');

  await execFileAsync('powershell.exe', [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    psPath,
    tmpDir,
  ], { timeout: timeoutMs, windowsHide: true });
}

/**
 * 基于 LibreOffice 批处理指令转换。
 * 固定用户配置目录与导出 filter，使同一运行时下的导出可复现。
 */
async function convertViaLibreOffice(soffice, inputPaths, tmpDir, timeoutMs = 60000) {
  if (!inputPaths || inputPaths.length === 0) return;

  // 单文件无并发需要，直接走固定 Profile 运行
  if (inputPaths.length === 1) {
    const profileDir = resolveProfileDir();
    await fs.mkdir(profileDir, { recursive: true });
    const args = [
      `-env:UserInstallation=${pathToFileURL(profileDir).href}`,
      '--headless',
      '--norestore',
      '--nolockcheck',
      '--nodefault',
      '--nologo',
      '--convert-to',
      EXPORT_FILTER,
      inputPaths[0],
      '--outdir',
      tmpDir,
    ];
    await execFileAsync(soffice, args, { timeout: timeoutMs, windowsHide: true });
    return;
  }

  // 多文件：多进程隔离并发转译 (每个子进程分配独立的 -env:UserInstallation 用户配置目录)
  try {
    const parallelTasks = inputPaths.map(async (inputPath, idx) => {
      const isolatedProfileDir = path.join(
        os.tmpdir(),
        `msds-lo-profile-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`
      );
      await fs.mkdir(isolatedProfileDir, { recursive: true });
      try {
        const args = [
          `-env:UserInstallation=${pathToFileURL(isolatedProfileDir).href}`,
          '--headless',
          '--norestore',
          '--nolockcheck',
          '--nodefault',
          '--nologo',
          '--convert-to',
          EXPORT_FILTER,
          inputPath,
          '--outdir',
          tmpDir,
        ];
        await execFileAsync(soffice, args, { timeout: timeoutMs, windowsHide: true });
      } finally {
        await fs.rm(isolatedProfileDir, { recursive: true, force: true }).catch(() => {});
      }
    });

    await Promise.all(parallelTasks);
  } catch (parallelErr) {
    console.warn(`[PDF-CONVERT] 多进程并发转译捕获异常，安全降级至单进程批处理:`, parallelErr.message);
    const profileDir = resolveProfileDir();
    await fs.mkdir(profileDir, { recursive: true });
    const fallbackArgs = [
      `-env:UserInstallation=${pathToFileURL(profileDir).href}`,
      '--headless',
      '--norestore',
      '--nolockcheck',
      '--nodefault',
      '--nologo',
      '--convert-to',
      EXPORT_FILTER,
      ...inputPaths,
      '--outdir',
      tmpDir,
    ];
    await execFileAsync(soffice, fallbackArgs, { timeout: timeoutMs, windowsHide: true });
  }
}

/**
 * 同步将单个 DOCX 二进制数据无损转换为高保真 PDF 二进制文件
 * @param {Buffer|ArrayBuffer|Uint8Array} docxBuffer 输入 DOCX 二进制数据
 * @param {string} fileName 基础文件名（如 PU-2702_MSDS_CN_国彩.docx）
 * @param {object} options 转换控制参数
 * @returns {Promise<{ pdfBuffer: Buffer, pdfName: string, size: number, durationMs: number, backend: string }>}
 */
async function normalizeDocxForLibreOfficePdf(docxPath) {
  const buf = await fs.readFile(docxPath);
  const zip = await JSZip.loadAsync(buf);
  const docFile = zip.file('word/document.xml');
  if (!docFile) return;
  let xml = await docFile.async('string');
  // 1. Disable Word docGrid linePitch snapping so LibreOffice honors paragraph w:spacing
  xml = xml.replace(/<w:docGrid\b[^>]*\/>/g, '<w:docGrid w:linePitch="0"/>');
  // 2. Replace <w:snapToGrid/> with <w:snapToGrid w:val="0"/> and add to table paragraphs lacking it
  xml = xml.replace(/<w:snapToGrid\s*\/>/g, '<w:snapToGrid w:val="0"/>');
  xml = xml.replace(/<w:pPr>(?![\s\S]*?<w:snapToGrid)/g, '<w:pPr><w:snapToGrid w:val="0"/>');
  // 2b. Give zero top/bottom cell margins a minimal 45 dxa (~2.25pt) vertical breathing space in LibreOffice PDF
  xml = xml.replace(/<w:(tblCellMar|tcMar)\b[^>]*>[\s\S]*?<\/w:\1>/g, (marBlock) =>
    marBlock.replace(/<w:(top|bottom)\b([^>]*)\bw:w="0"([^>]*)\/>/g, '<w:$1$2w:w="45"$3/>')
  );
  // 2c. Default missing w:vAlign to center on table cells
  xml = xml.replace(/<w:tcPr>(?![\s\S]*?<w:vAlign)/g, '<w:tcPr><w:vAlign w:val="center"/>');
  // 3. Prevent mid-row page-break clipping on normal table rows (<10 paragraphs)
  xml = xml.replace(/<w:tr\b([^>]*)>([\s\S]*?)<\/w:tr>/g, (full, attrs, inner) => {
    const pCount = (inner.match(/<w:p\b/g) || []).length;
    if (pCount >= 10 || /<w:cantSplit\b/.test(inner)) return full;
    if (/<w:trPr\b[^>]*>/.test(inner)) {
      return `<w:tr${attrs}>${inner.replace(/<w:trPr\b([^>]*)>/, '<w:trPr$1><w:cantSplit/>')}</w:tr>`;
    }
    return `<w:tr${attrs}><w:trPr><w:cantSplit/></w:trPr>${inner}</w:tr>`;
  });
  zip.file('word/document.xml', xml);
  const outBuf = await zip.generateAsync({ type: 'nodebuffer' });
  await fs.writeFile(docxPath, outBuf);
}

export async function convertDocxToPdf(docxBuffer, fileName = 'document.docx', options = {}) {
  const [res] = await convertBatchDocxToPdf([{ docxBuffer, fileName }], options);
  return res;
}

/**
 * 批量将多个 DOCX 文件一次性无损转换为高保真 PDF 二进制文件。
 * 后端由四层解析结果决定：Windows 上优先 COM（维持金标排版），其它平台使用内置/系统运行时。
 * @param {Array<{ docxBuffer?: Buffer|ArrayBuffer|Uint8Array, buffer?: Buffer|ArrayBuffer|Uint8Array, fileName?: string, name?: string }>} items 输入 DOCX 文件列表
 * @param {object} options 转换控制参数
 * @returns {Promise<Array<{ pdfBuffer: Buffer, pdfName: string, size: number, durationMs: number, fileName: string, backend: string }>>}
 */
export async function convertBatchDocxToPdf(items = [], options = {}) {
  if (!Array.isArray(items) || items.length === 0) return [];
  const startTime = Date.now();

  const capability = getPdfCapability({ refresh: Boolean(options.refreshCapability) });
  if (!capability.available) {
    const err = new Error(capability.reason || '未找到可用的 PDF 转换运行时');
    err.code = 'PDF_RUNTIME_UNAVAILABLE';
    err.capability = capability;
    throw err;
  }

  const tmpDir = path.join(os.tmpdir(), `msds_pdf_batch_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  await fs.mkdir(tmpDir, { recursive: true });

  try {
    const fileTasks = [];
    const inputPaths = [];
    const expectedOutputs = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const rawBuf = item.docxBuffer || item.buffer;
      if (!rawBuf) continue;
      const buf = Buffer.isBuffer(rawBuf) ? rawBuf : Buffer.from(rawBuf);
      const originalName = item.fileName || item.name || `document_${i + 1}.docx`;
      const baseCleanName = path.basename(originalName, path.extname(originalName));
      const inputDocxPath = path.join(tmpDir, `${baseCleanName}.docx`);
      const outputPdfPath = path.join(tmpDir, `${baseCleanName}.pdf`);

      inputPaths.push(inputDocxPath);
      expectedOutputs.push({
        baseCleanName,
        pdfName: `${baseCleanName}.pdf`,
        outputPdfPath,
        originalName,
      });

      fileTasks.push(fs.writeFile(inputDocxPath, buf));
    }

    await Promise.all(fileTasks);

    const timeoutMs = options.timeoutMs || Math.max(60000, items.length * 20000);
    let convertedSuccessfully = false;

    // 1. Windows COM（仅当解析结果选择 COM 时）
    if (capability.backend === 'com') {
      try {
        await convertViaWindowsCom(tmpDir, timeoutMs);
        convertedSuccessfully = expectedOutputs.every((meta) => fsSync.existsSync(meta.outputPdfPath));
        if (!convertedSuccessfully) {
          console.warn('WPS COM 未产出全部 PDF，尝试降级至 LibreOffice 路径');
        }
      } catch (comErr) {
        console.warn('WPS COM 渲染失败，尝试降级回退至 LibreOffice:', comErr.message);
      }
    }

    // 2. LibreOffice（内置 / 环境变量 / 系统）
    if (!convertedSuccessfully) {
      await Promise.all(inputPaths.map((p) => normalizeDocxForLibreOfficePdf(p)));
      await convertViaLibreOffice(capability.executable, inputPaths, tmpDir, timeoutMs);
    }

    const totalDurationMs = Date.now() - startTime;

    return await Promise.all(
      expectedOutputs.map(async (meta) => {
        if (!fsSync.existsSync(meta.outputPdfPath)) {
          throw new Error(`PDF 批处理输出文件未生成: ${meta.outputPdfPath}`);
        }
        const pdfBuffer = await fs.readFile(meta.outputPdfPath);
        return {
          pdfBuffer,
          pdfName: meta.pdfName,
          size: pdfBuffer.length,
          durationMs: totalDurationMs,
          fileName: meta.originalName,
          backend: convertedSuccessfully ? 'com' : capability.backend,
        };
      })
    );
  } finally {
    try {
      await fs.rm(tmpDir, { recursive: true, force: true });
    } catch (cleanupErr) {
      console.warn('[pdf-converter] temp dir cleanup warning:', cleanupErr?.message || cleanupErr);
    }
  }
}


function isZipMagic(buf) {
  return Boolean(buf && buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4B && buf[2] === 0x03 && buf[3] === 0x04);
}

function isOle2Magic(buf) {
  return Boolean(buf && buf.length >= 8 && buf[0] === 0xD0 && buf[1] === 0xCF && buf[2] === 0x11 && buf[3] === 0xE0);
}

function escapeXml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildParagraphXml(text) {
  const lines = String(text ?? '').split(/\r?\n/);
  return lines.map((line) => `<w:p><w:r><w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r></w:p>`).join('');
}

function joinWrappedLine(prev, next) {
  const a = String(prev || '').trimEnd();
  const b = String(next || '').trimStart();
  if (!a) return b;
  if (!b) return a;
  if (/[A-Za-z0-9]$/.test(a) && /^[A-Za-z0-9]/.test(b)) return `${a} ${b}`;
  return `${a}${b}`;
}

function isNewLogicalTableLine(line, prevText) {
  const t = String(line || '').trim();
  if (!t) return false;
  if (/^([^：:\n]{1,40}[：:])\s*(.*)$/.test(t)) return true;
  if (/^(?:\d+\.\d+|\d+\.)[\s\t]+|^(?:P\d{3}(?:\+P\d{3})*|H\d{3})[\s\t]+/i.test(t)) return true;
  if (/^[A-Z]{2,6}(?:\/[A-Z])?\s+\d{3,6}/.test(t)) return true;
  if (/\b(?:\d{2,7}-\d{2}-\d|N\/A)\b/.test(t)) return true;
  if (/^(?:[（(][^）)]{1,20}[）)][：:]?)$/.test(t)) return false;
  const p = String(prevText || '').trim();
  if (!p) return true;
  if (/^\d+\.\d+/.test(p) && !/[：:]$/.test(p) && /[。.!]$/.test(t)) return true;
  if (/[。；;！!？?]$/.test(p) && !/^[）)】\]」』等器]/.test(t)) return true;
  return false;
}

function trySplitBorderlessColumns(line, columnHeaderPattern = null) {
  const t = String(line || '').trim();
  if (!t) return null;
  const casMatch = t.match(/^(.+?)\s+(\d{2,7}-\d{2}-\d|N\/A)\s+(\S.*)$/);
  if (casMatch) return [casMatch[1].trim(), casMatch[2].trim(), casMatch[3].trim()];
  if (columnHeaderPattern) {
    const hdrMatch = t.match(new RegExp(columnHeaderPattern, 'i'));
    if (hdrMatch && hdrMatch.length >= 4) return [hdrMatch[1].trim(), hdrMatch[2].trim(), hdrMatch[3].trim()];
  }
  return null;
}

function healAndExpandTableRows(cleanedRows, options = {}) {
  const lineX0Queue = Array.isArray(options.lineX0Queue) ? [...options.lineX0Queue] : [];
  const pageWidth = Number(options.pageWidth) || 595;
  const consumeLineX0 = (lineText) => {
    const norm = String(lineText || '').replace(/\s+/g, '');
    if (!norm || lineX0Queue.length === 0) return null;
    const searchLimit = Math.min(lineX0Queue.length, 6);
    for (let k = 0; k < searchLimit; k += 1) {
      const [qNorm, qX0] = lineX0Queue[k];
      if (qNorm === norm || qNorm.includes(norm) || norm.includes(qNorm)) {
        lineX0Queue.splice(0, k + 1);
        return qX0;
      }
    }
    return null;
  };

  const rawUnits = [];
  for (let rIdx = 0; rIdx < cleanedRows.length; rIdx += 1) {
    const row = cleanedRows[rIdx];
    const nonEmpty = row.map((c) => String(c || '').trim()).filter(Boolean);
    if (rIdx > 0 && nonEmpty.length === 1 && nonEmpty[0].includes('\n')) {
      const lines = nonEmpty[0].split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      for (const line of lines) {
        const lineX0 = consumeLineX0(line);
        const multiCols = trySplitBorderlessColumns(line);
        if (multiCols) {
          rawUnits.push({ cells: multiCols, isSingle: false, x0: lineX0 });
        } else {
          const kv = line.match(/^([^：:\n]{1,40}[：:])\s*(.*)$/);
          if (kv) {
            rawUnits.push({ cells: [kv[1], kv[2]], isSingle: false, x0: lineX0 });
          } else {
            rawUnits.push({ cells: [line], isSingle: true, x0: lineX0 });
          }
        }
      }
    } else if (rIdx > 0 && nonEmpty.length === 1) {
      const lineX0 = consumeLineX0(nonEmpty[0]);
      const multiCols = trySplitBorderlessColumns(nonEmpty[0]);
      if (multiCols) {
        rawUnits.push({ cells: multiCols, isSingle: false, x0: lineX0 });
      } else {
        rawUnits.push({ cells: [nonEmpty[0]], isSingle: true, x0: lineX0 });
      }
    } else {
      const firstLine = nonEmpty[0] ? nonEmpty[0].split(/\r?\n/)[0].trim() : '';
      const rowX0 = firstLine ? consumeLineX0(firstLine) : null;
      rawUnits.push({ cells: row, isSingle: false, x0: rowX0 });
    }
  }

  const labelX0s = rawUnits
    .filter((u) => u.x0 !== null && /^(?:\d+\.\d+|[^：:\n]{1,40}[：:])/.test(String(u.cells[0] || '').trim()))
    .map((u) => u.x0);
  const labelBaselineX0 = labelX0s.length > 0 ? Math.min(...labelX0s) : null;
  const minColGap = Math.max(80, pageWidth * 0.15);
  const rightColThreshold = labelBaselineX0 !== null ? labelBaselineX0 + minColGap : null;

  const expandedRows = [];
  for (let i = 0; i < rawUnits.length; i += 1) {
    const u = rawUnits[i];
    const firstText = String(u.cells[0] || '').trim();
    const isParentheticalUnit = /^(?:[（(][^）)]{1,20}[）)][：:]?)$/.test(firstText) && (u.cells.length === 1 || !String(u.cells[1] || '').trim());
    if (isParentheticalUnit && expandedRows.length >= 1) {
      const prevRow = expandedRows[expandedRows.length - 1];
      const prev0 = String(prevRow[0] || '').trim();
      if (/^\d+\.\d+/.test(prev0) && !/[：:]$/.test(prev0)) {
        prevRow[0] = joinWrappedLine(prev0, firstText);
        continue;
      }
      if (prevRow.length === 1 && expandedRows.length >= 2) {
        const prev2Row = expandedRows[expandedRows.length - 2];
        const prev2Text = String(prev2Row[0] || '').trim();
        if (/^\d+\.\d+/.test(prev2Text) && !/[：:]$/.test(prev2Text)) {
          prev2Row[0] = joinWrappedLine(prev2Text, firstText);
          prev2Row[1] = prev0;
          expandedRows.pop();
          continue;
        }
      }
    }
    if (i === 0 || !u.isSingle || expandedRows.length <= 1) {
      expandedRows.push([...u.cells]);
      continue;
    }
    const line = u.cells[0];
    const prevRow = expandedRows[expandedRows.length - 1];
    const prevNonEmptyIdx = prevRow.reduce((acc, c, idx) => (String(c || '').trim() ? idx : acc), -1);
    const prevText = prevNonEmptyIdx >= 0 ? String(prevRow[prevNonEmptyIdx] || '').trim() : '';

    // Skip consecutive identical short placeholder lines (pure structural dedup)
    if (prevText === line && line.length <= 24 && !/\d/.test(line)) {
      continue;
    }

    const isRightColAligned = rightColThreshold !== null && u.x0 !== null && u.x0 >= rightColThreshold;
    const isParentheticalLabelSuffix = /^(?:[（(][^）)]{1,20}[）)][：:]?)$/.test(line);
    if (isParentheticalLabelSuffix) {
      if (prevRow.length >= 2 && /^\d+\.\d+/.test(String(prevRow[0] || '').trim()) && !/[：:]$/.test(String(prevRow[0] || '').trim())) {
        prevRow[0] = joinWrappedLine(String(prevRow[0] || '').trim(), line);
        continue;
      }
      if (prevRow.length === 1 && expandedRows.length >= 2) {
        const prev2Row = expandedRows[expandedRows.length - 2];
        const prev2Text = String(prev2Row[0] || '').trim();
        if (/^\d+\.\d+/.test(prev2Text) && !/[：:]$/.test(prev2Text)) {
          prev2Row[0] = joinWrappedLine(prev2Text, line);
          prev2Row[1] = prevText;
          expandedRows.pop();
          continue;
        }
      }
    }
    if (prevRow.length >= 2 && prevNonEmptyIdx === 0 && /[：:]$/.test(prevText) && !String(prevRow[1] || '').trim()) {
      if (isParentheticalLabelSuffix) {
        prevRow[0] = joinWrappedLine(prevText.replace(/[：:]$/, ''), line);
      } else if (isRightColAligned || !/^[A-Z]{2,}\/?[A-Z]*\s+\d+/.test(line)) {
        prevRow[1] = line;
      } else {
        expandedRows.push([line]);
      }
      continue;
    }

    const startsNewPrefix = /^(?:\d+\.\d+|\d+\.)[\s\t]*|^(?:P\d{3}(?:\+P\d{3})*|H\d{3})[\s\t]+|^([^：:\n]{1,40}[：:])|\b(?:\d{2,7}-\d{2}-\d|N\/A)\b/i.test(line);
    if (isRightColAligned && !startsNewPrefix && prevRow.length >= 2 && prevNonEmptyIdx >= 0) {
      if (/[。；;！!？?]$/.test(prevText)) {
        prevRow[prevNonEmptyIdx] = `${prevText}\n${line}`;
      } else {
        prevRow[prevNonEmptyIdx] = joinWrappedLine(prevText, line);
      }
      continue;
    }

    if (prevNonEmptyIdx >= 0 && !isNewLogicalTableLine(line, prevText)) {
      prevRow[prevNonEmptyIdx] = joinWrappedLine(prevText, line);
    } else {
      expandedRows.push([line]);
    }
  }

  const finalMaxCols = expandedRows.reduce((m, r) => Math.max(m, r.length), 1);
  return { expandedRows, maxCols: finalMaxCols };
}

async function convertPdfToDocxViaPyMuPdf(inputPath, expectedDocxPath, timeoutMs = 60000) {
  const jsonOutPath = `${inputPath}.layout.json`;
  const pyCode = [
    'import json, sys, pymupdf as fitz',
    'from collections import Counter',
    'doc = fitz.open(sys.argv[1])',
    'num_pages = len(doc)',
    'pages_items = []',
    'band_counts = Counter()',
    'for page in doc:',
    '    h = page.rect.height or 842.0',
    '    w = page.rect.width or 595.0',
    '    page_lines = []',
    '    for b in page.get_text("dict").get("blocks", []):',
    '        for l in b.get("lines", []):',
    '            lt = "".join(s.get("text", "") for s in l.get("spans", [])).strip()',
    '            if lt:',
    '                page_lines.append((l["bbox"][0], l["bbox"][1], l["bbox"][2], l["bbox"][3], "".join(lt.split())))',
    '    items = []',
    '    tab_boxes = []',
    '    for t in page.find_tables().tables:',
    '        bbox = list(t.bbox)',
    '        tab_boxes.append(bbox)',
    '        rows = [[(c or "").strip() for c in r] for r in t.extract()]',
    '        line_x0s = [[ln[4], round(ln[0], 1)] for ln in page_lines if (ln[0] + ln[2]) / 2.0 >= bbox[0] - 2 and (ln[0] + ln[2]) / 2.0 <= bbox[2] + 2 and (ln[1] + ln[3]) / 2.0 >= bbox[1] - 2 and (ln[1] + ln[3]) / 2.0 <= bbox[3] + 2]',
    '        y0r, y1r = round(bbox[1] / h, 2), round(bbox[3] / h, 2)',
    '        if y1r <= 0.15 or y0r >= 0.88:',
    '            band_counts[("t", y0r, y1r)] += 1',
    '        items.append({"type": "table", "y": bbox[1], "y0r": y0r, "y1r": y1r, "rows": rows, "lineX0s": line_x0s, "pageWidth": round(w, 1)})',
    '    for b in page.get_text("blocks"):',
    '        bx0, by0, bx1, by1, txt, *_ = b',
    '        txt = (txt or "").strip()',
    '        if not txt: continue',
    '        cx, cy = (bx0 + bx1) / 2.0, (by0 + by1) / 2.0',
    '        inside = any(tx0 <= cx <= tx1 and ty0 <= cy <= ty1 for tx0, ty0, tx1, ty1 in tab_boxes)',
    '        if not inside:',
    '            y0r, y1r = round(by0 / h, 2), round(by1 / h, 2)',
    '            if y1r <= 0.15 or y0r >= 0.88:',
    '                band_counts[("p", y0r, y1r)] += 1',
    '            p_line_x0s = [[ln[4], round(ln[0], 1)] for ln in page_lines if (ln[0] + ln[2]) / 2.0 >= bx0 - 2 and (ln[0] + ln[2]) / 2.0 <= bx1 + 2 and (ln[1] + ln[3]) / 2.0 >= by0 - 2 and (ln[1] + ln[3]) / 2.0 <= by1 + 2]',
    '            items.append({"type": "para", "y": by0, "y0r": y0r, "y1r": y1r, "text": txt, "lineX0s": p_line_x0s})',
    '    items.sort(key=lambda x: x["y"])',
    '    pages_items.append(items)',
    'min_repeat = max(2, num_pages // 2) if num_pages >= 2 else 999',
    'out = []',
    'headers = []',
    'footers = []',
    'def item_lines(it):',
    '    if it["type"] == "para": return [l.strip() for l in it["text"].splitlines() if l.strip()]',
    '    return [" | ".join(c for c in r if c) for r in it["rows"] if any(r)]',
    'for items in pages_items:',
    '    for it in items:',
    '        kind = "t" if it["type"] == "table" else "p"',
    '        if (it["y1r"] <= 0.15 or it["y0r"] >= 0.88) and band_counts[(kind, it["y0r"], it["y1r"])] >= min_repeat:',
    '            target = headers if it["y1r"] <= 0.15 else footers',
    '            for ln in item_lines(it):',
    '                if ln and ln not in target: target.append(ln)',
    '            continue',
    '        if it["type"] == "para" and out and out[-1]["type"] == "table":',
    '            last_row = out[-1]["rows"][-1]',
    '            last_idx = next((i for i in range(len(last_row) - 1, -1, -1) if last_row[i]), 0)',
    '            norm_last = "".join(last_row[last_idx].split())',
    '            norm_txt = "".join(it["text"].split())',
    '            if norm_txt and norm_txt in norm_last:',
    '                continue',
    '            last_row[last_idx] = (last_row[last_idx] + "\\n" + it["text"]).strip()',
    '            out[-1].setdefault("lineX0s", []).extend(it.get("lineX0s", []))',
    '            continue',
    '        out.append(it)',
    'with open(sys.argv[2], "w", encoding="utf-8") as f:',
    '    json.dump({"elements": out, "headers": headers, "footers": footers}, f, ensure_ascii=False)'
  ].join('\n');

  await execFileAsync('python', ['-c', pyCode, inputPath, jsonOutPath], {
    timeout: timeoutMs,
    maxBuffer: 50 * 1024 * 1024,
    windowsHide: true
  });
  const parsed = JSON.parse(await fs.readFile(jsonOutPath, 'utf8'));
  const elements = Array.isArray(parsed) ? parsed : (parsed.elements || []);
  const headers = Array.isArray(parsed?.headers) ? parsed.headers.filter(Boolean) : [];
  const footers = Array.isArray(parsed?.footers) ? parsed.footers.filter(Boolean) : [];
  const bodyParts = [];
  for (const el of elements) {
    if (el.type === 'table' && Array.isArray(el.rows) && el.rows.length > 0) {
      const rawMaxCols = el.rows.reduce((m, r) => Math.max(m, r.length), 1);
      const nonEmptyColIndices = [];
      for (let c = 0; c < rawMaxCols; c += 1) {
        if (el.rows.some((r) => String(r[c] || '').trim() !== '')) {
          nonEmptyColIndices.push(c);
        }
      }
      const cleanedRows = nonEmptyColIndices.length > 0
        ? el.rows.map((r) => nonEmptyColIndices.map((c) => r[c] || ''))
        : el.rows;
      const { expandedRows, maxCols } = healAndExpandTableRows(cleanedRows, {
        lineX0Queue: el.lineX0s,
        pageWidth: el.pageWidth
      });
      const trs = expandedRows.map((row) => {
        const spanAttr = row.length === 1 && maxCols > 1 ? `<w:gridSpan w:val="${maxCols}"/>` : '';
        const tcs = row.map((cellText) => `<w:tc><w:tcPr><w:tcW w:w="4500" w:type="dxa"/>${spanAttr}</w:tcPr>${buildParagraphXml(cellText)}</w:tc>`).join('');
        return `<w:tr>${tcs}</w:tr>`;
      }).join('');
      bodyParts.push(`<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>${trs}</w:tbl>`);
    } else if (el.type === 'para' && el.text) {
      bodyParts.push(buildParagraphXml(el.text));
    }
  }

  const sectRefs = [];
  const docRels = [];
  const extraOverrides = [];
  const zip = new JSZip();
  if (headers.length > 0) {
    const hdrXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${headers.map((h) => buildParagraphXml(h)).join('')}</w:hdr>`;
    zip.file('word/header1.xml', hdrXml);
    sectRefs.push('<w:headerReference w:type="default" r:id="rIdHdr1"/>');
    docRels.push('<Relationship Id="rIdHdr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>');
    extraOverrides.push('<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>');
  }
  if (footers.length > 0) {
    const ftrXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">${footers.map((f) => buildParagraphXml(f)).join('')}</w:ftr>`;
    zip.file('word/footer1.xml', ftrXml);
    sectRefs.push('<w:footerReference w:type="default" r:id="rIdFtr1"/>');
    docRels.push('<Relationship Id="rIdFtr1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>');
    extraOverrides.push('<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>');
  }

  const sectPr = sectRefs.length > 0 ? `<w:sectPr>${sectRefs.join('')}</w:sectPr>` : '<w:sectPr/>';
  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>${bodyParts.join('')}${sectPr}</w:body></w:document>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>${extraOverrides.join('')}</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;

  zip.file('[Content_Types].xml', contentTypes);
  zip.file('_rels/.rels', rels);
  if (docRels.length > 0) {
    zip.file('word/_rels/document.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${docRels.join('')}</Relationships>`);
  }
  zip.file('word/document.xml', docXml);
  const outBuf = await zip.generateAsync({ type: 'nodebuffer' });
  await fs.writeFile(expectedDocxPath, outBuf);
}

function isPdfMagic(buf) {
  return Boolean(buf && buf.length >= 5 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 && buf[4] === 0x2D);
}

/**
 * 通用源文档入口格式归一化 (.doc / .docx / .pdf -> 纯 OOXML .docx Buffer)
 * 仅在边界层执行格式归一化，不侵入 L2 纯 XML 内核；非 ZIP 且非可转换 .doc/.pdf 时 Fail-Closed 抛错。
 */
export async function normalizeWordBufferToDocx(inputBuffer, fileName = 'document.docx', options = {}) {
  const buf = Buffer.isBuffer(inputBuffer) ? inputBuffer : Buffer.from(inputBuffer || []);
  if (buf.length === 0) {
    throw new Error(`[UNSUPPORTED_OR_CORRUPT_SOURCE_DOC] 源文档为空: ${fileName}`);
  }
  if (isZipMagic(buf)) {
    return { buffer: buf, fileName, convertedFrom: null };
  }
  const isDocExt = /\.doc$/i.test(String(fileName || ''));
  const isPdf = isPdfMagic(buf) || /\.pdf$/i.test(String(fileName || ''));
  if (!isOle2Magic(buf) && !isDocExt && !isPdf) {
    throw new Error(`[UNSUPPORTED_OR_CORRUPT_SOURCE_DOC] 源文档既不是 OOXML (.docx)，也不是有效的 .doc 或 .pdf: ${fileName}`);
  }

  const timeoutMs = options.timeoutMs || 90000;
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), isPdf ? 'msds-pdf2docx-' : 'msds-doc2docx-'));
  const baseName = path.basename(String(fileName || 'document'), path.extname(String(fileName || 'document'))) || 'document';
  const inputPath = path.join(tmpDir, `${baseName}.${isPdf ? 'pdf' : 'doc'}`);
  const expectedDocxPath = path.join(tmpDir, `${baseName}.docx`);

  try {
    await fs.writeFile(inputPath, buf);
    const capability = getPdfCapability(options);
    let converted = false;
    const usePyMuPdfFirst = isPdf && options.preferPyMuPdf !== false;

    if (usePyMuPdfFirst) {
      try {
        await convertPdfToDocxViaPyMuPdf(inputPath, expectedDocxPath, timeoutMs);
        converted = fsSync.existsSync(expectedDocxPath);
      } catch (fitzErr) {
        console.warn('[pdf-converter] PyMuPDF pdf2docx primary failed, falling back:', fitzErr?.message || fitzErr);
      }
    }

    if (!converted && !usePyMuPdfFirst && capability.available && capability.backend !== 'com') {
      try {
        const profileDir = resolveProfileDir();
        await fs.mkdir(profileDir, { recursive: true });
        const loArgs = [
          `-env:UserInstallation=${pathToFileURL(profileDir).href}`,
          '--headless',
          '--norestore',
          '--invisible',
          '--nodefault',
          ...(isPdf ? ['--infilter=writer_pdf_import'] : []),
          '--convert-to',
          'docx',
          '--outdir',
          tmpDir,
          inputPath
        ];
        await execFileAsync(capability.executable, loArgs, { timeout: timeoutMs, windowsHide: true });
        converted = fsSync.existsSync(expectedDocxPath);
      } catch (err) {
        if (!isWindowsComAvailable(options) && !isPdf) throw err;
      }
    }

    if (!converted && process.platform === 'win32' && isWindowsComAvailable(options)) {
      const psScript = `
param([string]$srcPath, [string]$dstPath, [string]$preferWord)
$ErrorActionPreference = "Stop"
$app = $null
try {
    if ($preferWord -eq "1") {
        $app = New-Object -ComObject Word.Application
    } else {
        try {
            $app = New-Object -ComObject kwps.application
        } catch {
            try {
                $app = New-Object -ComObject wps.application
            } catch {
                $app = New-Object -ComObject Word.Application
            }
        }
    }
    $app.Visible = $false
    try { $app.DisplayAlerts = 0 } catch { Write-Verbose $_ }
    $doc = $app.Documents.Open($srcPath, $false, $true)
    $doc.SaveAs2($dstPath, 16)
    $doc.Close($false)
} finally {
    if ($null -ne $app) {
        try { $app.Quit() } catch { Write-Verbose $_ }
        try { [System.Runtime.InteropServices.Marshal]::ReleaseComObject($app) | Out-Null } catch { Write-Verbose $_ }
        [System.GC]::Collect()
        [System.GC]::WaitForPendingFinalizers()
    }
}
`;
      const psPath = path.join(tmpDir, 'src2docx.ps1');
      await fs.writeFile(psPath, psScript, 'utf8');
      try {
        await execFileAsync('powershell.exe', [
          '-NoProfile',
          '-ExecutionPolicy',
          'Bypass',
          '-File',
          psPath,
          inputPath,
          expectedDocxPath,
          isPdf ? '1' : '0'
        ], { timeout: timeoutMs, windowsHide: true });
        converted = fsSync.existsSync(expectedDocxPath);
      } catch (comErr) {
        console.warn(`[pdf-converter] COM ${isPdf ? 'pdf2docx' : 'doc2docx'} 转换失败:`, comErr?.message || comErr);
      }
    }

    if (!converted && isPdf) {
      try {
        await execFileAsync('python', [
          '-c',
          'from pdf2docx import Converter; import sys; cv = Converter(sys.argv[1]); cv.convert(sys.argv[2]); cv.close()',
          inputPath,
          expectedDocxPath
        ], { timeout: timeoutMs, windowsHide: true });
        converted = fsSync.existsSync(expectedDocxPath);
      } catch (pyErr) {
        console.warn('[pdf-converter] python pdf2docx unavailable, falling back to PyMuPDF OOXML builder:', pyErr?.message || pyErr);
      }
    }

    if (!converted && isPdf) {
      try {
        await convertPdfToDocxViaPyMuPdf(inputPath, expectedDocxPath, timeoutMs);
        converted = fsSync.existsSync(expectedDocxPath);
      } catch (fitzErr) {
        console.warn('[pdf-converter] PyMuPDF pdf2docx fallback failed:', fitzErr?.message || fitzErr);
      }
    }

    if (!converted || !fsSync.existsSync(expectedDocxPath)) {
      throw new Error(`[UNSUPPORTED_OR_CORRUPT_SOURCE_DOC] 无法将 .${isPdf ? 'pdf' : 'doc'} 转换为 .docx（请检查本机 LibreOffice、Word/WPS 或 pdf2docx 运行时）: ${fileName}`);
    }
    const outBuf = await fs.readFile(expectedDocxPath);
    if (!isZipMagic(outBuf)) {
      throw new Error(`[UNSUPPORTED_OR_CORRUPT_SOURCE_DOC] 转换产物不是有效的 OOXML (.docx): ${fileName}`);
    }
    return {
      buffer: outBuf,
      fileName: `${baseName}.docx`,
      convertedFrom: isPdf ? 'pdf' : 'doc'
    };
  } finally {
    try {
      await fs.rm(tmpDir, { recursive: true, force: true });
    } catch (cleanupErr) {
      console.warn('[pdf-converter] src2docx temp dir cleanup warning:', cleanupErr?.message || cleanupErr);
    }
  }
}
