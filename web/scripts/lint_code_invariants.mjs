/**
 * lint_code_invariants.mjs
 *
 * MSDS-Engine 通用静态架构不变量门禁 (Layer 2 Universal Static Analysis)
 *
 * 5 大通用门禁规则（零特定型号/特定企业名硬编码）：
 * 1. LINT-GEN-NO-MODEL-BRANCH   : 禁止在 web/src/*.js 中硬编码单型号条件分支
 * 2. LINT-GEN-NO-LOCAL-PATH     : 禁止在 web/src/*.js 中硬编码本机盘符或用户目录绝对路径
 * 3. LINT-GEN-PURE-LAYER-BOUNDARY: 表驱动校验 L2/L3 纯层模块边界与外置脱敏黑名单
 * 4. LINT-GEN-LOCK-PAIR         : 校验防篡改封印标记 @ANTIGRAVITY_INVARIANT_LOCK_START / END 成对完整
 * 5. LINT-GEN-ROOT-HYGIENE      : 禁止在仓库根目录或 web/ 根目录放置未授权脚本
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../..');
const SRC_DIR = path.join(REPO_ROOT, 'web/src');
const BLOCKLIST_PATH = path.join(__dirname, 'lint_blocklist.json');

const violations = [];

function loadBlocklist() {
  if (!fs.existsSync(BLOCKLIST_PATH)) {
    return { forbiddenBrandLiterals: [], forbiddenScenarioPatterns: {} };
  }
  return JSON.parse(fs.readFileSync(BLOCKLIST_PATH, 'utf8'));
}

function addViolation(ruleId, file, lineNum, code, message, remediation) {
  violations.push({
    ruleId,
    severity: 'ERROR',
    file: path.relative(REPO_ROOT, file),
    lineNum,
    code: String(code || '').trim(),
    message,
    remediation
  });
}

function scanLines(filePath, rules) {
  if (!fs.existsSync(filePath)) return;
  const lines = fs.readFileSync(filePath, 'utf8').split('\n');
  for (const rule of rules) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (/^\s*\/\//.test(line) || /^\s*\*/.test(line)) continue;
      if (rule.pattern.test(line)) {
        addViolation(rule.id, filePath, i + 1, line, rule.message, rule.remediation);
      }
    }
  }
}

console.log('========================================================================');
console.log('  MSDS-Engine 通用静态架构不变量门禁 (Universal Layer 2 Static Analysis)');
console.log('  5 项通用架构硬阻断检测 (Zero-Hardcoding Invariant Checks)');
console.log('========================================================================\n');

const blocklist = loadBlocklist();
const brandLiterals = blocklist.forbiddenBrandLiterals || [];
const brandRegex = brandLiterals.length > 0
  ? new RegExp(brandLiterals.map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'))
  : null;

function collectAllSrcFiles(dir = SRC_DIR, relPrefix = '', excludeTopDirs = new Set(['legacy', 'packs'])) {
  if (!fs.existsSync(dir)) return [];
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!relPrefix && entry.isDirectory() && excludeTopDirs.has(entry.name)) continue;
    const rel = relPrefix ? path.posix.join(relPrefix, entry.name) : entry.name;
    if (entry.isDirectory()) {
      results.push(...collectAllSrcFiles(path.join(dir, entry.name), rel, excludeTopDirs));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      results.push(rel);
    }
  }
  return results;
}

function collectSubdirFiles(subDir) {
  return collectAllSrcFiles(path.join(SRC_DIR, subDir), subDir, new Set());
}

const PURE_SUBDIR_PARENTS = {
  'ooxml': 'universal-editor-primitives.js',
  'topology': 'template-topology-recognizer.js',
  'editor': 'universal-editor-primitives.js',
  'audit': 'universal-mechanical-audit.js',
  'orchestrator': 'production-orchestrator.js',
  'governance': 'context-governor.js'
};

const PURE_MODULES = [
  'recognition-engine.js',
  'template-topology-recognizer.js',
  'topology-border-primitives.js',
  'topology-audit-primitives.js',
  'topology-plugin-slot.js',
  'local-slot-synthesizer.js',
  'unmatched-child-folding.js',
  'outline-parity-primitives.js',
  'channel-symbol-primitives.js',
  'render-utils.js',
  'universal-editor-primitives.js',
  'context-universal-governor.js',
  'context-governor.js',
  'production-orchestrator.js',
  'universal-mechanical-audit.js',
  'user-config-db.js',
  ...collectSubdirFiles('ooxml'),
  ...collectSubdirFiles('topology'),
  ...collectSubdirFiles('editor'),
  ...collectSubdirFiles('audit'),
  ...collectSubdirFiles('orchestrator'),
  ...collectSubdirFiles('governance').filter((rel) => !path.basename(rel).startsWith('source-semantic-'))
];

const MAX_NON_LEGACY_MODULE_BYTES = 51200; // 50 KB
const FILE_SIZE_EXEMPT = new Set([
  'user-config-db.js',     // L1 SQLite Store
  'msds-api-controller.js', // L4 HTTP API Controller
  'main.js'                // L4 Web UI Bundle Entry
]);

// 1 & 2 & 4: 全仓递归扫描 web/src/**/*.js (自动发现全部子目录，豁免 legacy/ 与 packs/)
if (fs.existsSync(SRC_DIR)) {
  const srcFiles = collectAllSrcFiles(SRC_DIR);

  for (const fileName of srcFiles) {
    const fp = path.join(SRC_DIR, fileName);

    // LINT-L2-MAX-FILE-SIZE: L2 纯净引擎与拆分流水线子模块不得超过 50 KB 巨石红线
    if (!FILE_SIZE_EXEMPT.has(fileName) && fs.statSync(fp).size > MAX_NON_LEGACY_MODULE_BYTES) {
      addViolation(
        'LINT-L2-MAX-FILE-SIZE',
        fp,
        1,
        `${(fs.statSync(fp).size / 1024).toFixed(2)} KB > 50 KB`,
        `源码模块 (${fileName}) 体积超过 50 KB (51200 bytes) 巨石模块上限！`,
        '按变化率内聚原则拆分为子模块并保留薄外观门面 (Facade)。'
      );
    }

    // LINT-GEN-NO-MODEL-BRANCH: 禁止任意单型号硬编码分支
    // LINT-GEN-NO-LOCAL-PATH: 禁止本机盘符/家目录绝对路径
    scanLines(fp, [
      {
        id: 'LINT-GEN-NO-MODEL-BRANCH',
        pattern: /if\s*\(\s*(?:modelCode|targetModel|model)\s*===?\s*['"][A-Za-z0-9_-]{3,}['"]\s*\)/,
        message: '禁止在源码中硬编码单型号特判分支！必须基于通用数据形态或用户配置分流。',
        remediation: '改为读取 user_config.db 策略或通用拓扑属性。'
      },
      {
        id: 'LINT-GEN-NO-LOCAL-PATH',
        pattern: /['"][A-Za-z]:[/\\]{1,2}(?:Users|App|Desktop|Documents)[^'"]*['"]|['"]\/Users\/[^'"]+['"]/i,
        message: '禁止在源码中硬编码本机绝对路径！',
        remediation: '使用基于 REPO_ROOT / process.cwd() 的相对路径解析。'
      }
    ]);

    // LINT-GEN-LOCK-PAIR: 封印标记成对校验
    const srcText = fs.readFileSync(fp, 'utf8');
    const starts = (srcText.match(/@ANTIGRAVITY_INVARIANT_LOCK_START/g) || []).length;
    const ends = (srcText.match(/@ANTIGRAVITY_INVARIANT_LOCK_END/g) || []).length;
    if (starts !== ends) {
      addViolation(
        'LINT-GEN-LOCK-PAIR',
        fp,
        1,
        `START=${starts}, END=${ends}`,
        '防篡改封印标记 @ANTIGRAVITY_INVARIANT_LOCK_START 与 END 数量不成对！',
        '核对并恢复成对注释标记。'
      );
    }
  }
}

// 3. LINT-GEN-PURE-LAYER-BOUNDARY: 纯层模块边界与外置脱敏黑名单校验
for (const modName of PURE_MODULES) {
  const fp = path.join(SRC_DIR, modName);
  const rules = [];
  if (brandRegex) {
    rules.push({
      id: 'LINT-GEN-PURE-LAYER-BOUNDARY',
      pattern: brandRegex,
      message: `${modName} 禁止包含特定企业/品牌字面量！`,
      remediation: '请将企业/客户信息迁移至 SQLite user_config.db。'
    });
  }
  const subPrefix = modName.includes('/') ? modName.split('/')[0] : null;
  const parentMod = subPrefix ? PURE_SUBDIR_PARENTS[subPrefix] : null;
  const extraPatterns = [
    ...(blocklist.forbiddenScenarioPatterns?.[modName] || []),
    ...(parentMod ? (blocklist.forbiddenScenarioPatterns?.[parentMod] || []) : [])
  ];
  for (const pat of extraPatterns) {
    rules.push({
      id: 'LINT-GEN-PURE-LAYER-BOUNDARY',
      pattern: new RegExp(pat),
      message: `${modName} 触发纯洁度边界禁令（模式: ${pat}）！`,
      remediation: '请将业务规则或词库抽离至外部数据包或 L1 user_config.db。'
    });
  }
  scanLines(fp, rules);
}

// 5. LINT-GEN-ROOT-HYGIENE: 仓库根目录与 web/ 根目录单入口卫生门禁
const ROOT_SCRIPT_ALLOWLIST = new Set([]);
const WEB_ROOT_SCRIPT_ALLOWLIST = new Set(['server.mjs', 'vite.config.js']);

for (const entry of fs.readdirSync(REPO_ROOT, { withFileTypes: true })) {
  if (entry.isFile() && /\.(?:js|mjs|py)$/i.test(entry.name) && !ROOT_SCRIPT_ALLOWLIST.has(entry.name)) {
    addViolation(
      'LINT-GEN-ROOT-HYGIENE',
      path.join(REPO_ROOT, entry.name),
      1,
      entry.name,
      '禁止在仓库根目录放置临时或绕过统一入口的脚本！',
      '请复用 web/server.mjs、标准化流程/run_standard_production.mjs 或将测试放入 web/tests/。'
    );
  }
}

const WEB_ROOT_DIR = path.join(REPO_ROOT, 'web');
if (fs.existsSync(WEB_ROOT_DIR)) {
  for (const entry of fs.readdirSync(WEB_ROOT_DIR, { withFileTypes: true })) {
    if (entry.isFile() && /\.(?:js|mjs|py)$/i.test(entry.name) && !WEB_ROOT_SCRIPT_ALLOWLIST.has(entry.name)) {
      addViolation(
        'LINT-GEN-ROOT-HYGIENE',
        path.join(WEB_ROOT_DIR, entry.name),
        1,
        `web/${entry.name}`,
        '禁止在 web/ 根目录放置临时或绕过统一入口的脚本！',
        '请复用 web/server.mjs、web/src/* 或将测试放入 web/tests/。'
      );
    }
  }
}

const PURIFIED_GOV_L2 = [
  'governance/unit-rule-ops.js',
  'governance/content-role-policy.js',
  'governance/outline-normalizer.js',
  'governance/agent-review-validator.js',
  'governance/governance-policy-engine.js'
];

const PURIFIED_L2_CORE = [
  'recognition-engine.js',
  'ooxml-io.js',
  'template-topology-recognizer.js',
  'topology-border-primitives.js',
  'topology-audit-primitives.js',
  'topology-classification-schema.js',
  'topology-plugin-slot.js',
  'local-slot-synthesizer.js',
  'unmatched-child-folding.js',
  'outline-parity-primitives.js',
  'channel-symbol-primitives.js',
  'topology-matcher.js',
  'topology-pagination-primitives.js',
  'context-universal-governor.js',
  'context2-row-restructure.js',
  'source-language-primitives.js',
  'agent-handshake-protocol.js',
  'universal-editor-primitives.js',
  'template-editor.js',
  'audit-planner.js',
  'production-orchestrator.js',
  'render-utils.js',
  'annotation-engine.js',
  'sentence-translator.js',
  'universal-mechanical-audit.js',
  'pdf-converter.js',
  ...collectSubdirFiles('ooxml'),
  ...collectSubdirFiles('topology'),
  ...collectSubdirFiles('editor'),
  ...collectSubdirFiles('audit'),
  ...collectSubdirFiles('orchestrator'),
  ...PURIFIED_GOV_L2
];
for (const l2File of PURIFIED_L2_CORE) {
  const l2Path = path.join(SRC_DIR, l2File);
  scanLines(l2Path, [
    {
      id: 'LINT-L2-NO-SECTION-HARDCODE',
      pattern: /(?:if\s*\([^)]*|\?\s*.*|&&\s*|\(\s*)(?:secNum|sectionNumber|record\?\.sectionNumber|\bs)\s*[!=]==?\s*\d+\b/,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁硬编码具体章节号特判分支 (secNum/sectionNumber === N)！`,
      remediation: '改为消费拓扑角色 (role / gridType / EffectiveTopology) 或由 L1 用户数据层注入。'
    },
    {
      id: 'LINT-L2-NO-MODEL-LITERAL',
      pattern: /PEA-4139|P\\s\*EA\\s\*-\\s\*4139/,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁硬编码具体产品型号字面量 (如 PEA-4139)！`,
      remediation: '改为从 Template Profile / headerFooterTopology.placeholderTokens 或调用参数动态传入。'
    },
    {
      id: 'LINT-L2-NO-MAGIC-LAYOUT',
      pattern: /(?:\|\|\s*(?:9781|9579|3519|6262|5500)\b|\?\?\s*5500\b|\b9579\b|Math\.round\([^;]*\*\s*1\.33\b|80\.28\b|indent(?:Left|Hanging)\s*<=\s*560\b|indentDxa\s*[:=][^,\n;]*\b(?:420|560)\b|rowHeightRule\s*:\s*[^,\n;]*['"]atLeast['"])/,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁硬编码纸张/列宽/缩进上限/坐标魔数兜底！`,
      remediation: '改为从 templateProfile / EffectiveTopology / measureWidthFromSession() 动态获取。'
    },
    {
      id: 'LINT-L2-NO-SECTION-ARRAY',
      pattern: /\[\s*(?:\d+\s*,\s*){2,}\d+\s*\]\.includes\(/,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁硬编码章节号数组判断！`,
      remediation: '改为由 L1 策略包或拓扑角色属性驱动。'
    },
    {
      id: 'LINT-L2-NO-DOMAIN-LITERALS-IN-CORE',
      pattern: /羟基丙烯酸|GHS危险性类别|workplaceoeltitle|suitableglovematerial|userprecautions|Hazardous decomposition products:|Minimum film-forming temperature|温度不可高于|1%水溶液/,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁回流具体化学品/GHS/MSDS 业务字面量！`,
      remediation: '请下沉至 L1 packs/msds-chemical-domain-pack.json 或 user_config.db，经 IoC 参数注入。'
    },
    {
      id: 'LINT-L2-NO-SCRIPT-AUDIT-IMPORT',
      pattern: /from\s+['"]\.\.\/scripts\/[^'"]+['"]/,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁直接导入 scripts/ 下的领域专有审计脚本！`,
      remediation: '改为通过 IoC 注入 domainAuditors / bilingualFidelityAuditor。'
    },
    {
      id: 'LINT-L2-NO-DB-IMPORT',
      pattern: /(?:from\s+['"]\.\.?\/user-config-db\.js['"]|import\s*\(\s*['"]\.\.?\/user-config-db\.js['"]\s*\))/,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁直接静态或动态导入 L1 数据库模块 user-config-db.js！`,
      remediation: '改为通过 IoC 注入 l1ConfigProvider。'
    },
    {
      id: 'LINT-L2-NO-HEURISTIC-SUBLABEL',
      pattern: /\[：:\]\$\/\.test\([^)]+\)\s*&&[^;\n]*\.length\s*<=/,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁用“冒号结尾 + 长度阈值”启发式猜测子题头！`,
      remediation: '改为消费 Context2 审批角色 + 母版固有物理样式 + L1 user_config.db 用户策略。'
    },
    ...(l2File === 'context-universal-governor.js' || l2File.startsWith('governance/') ? [{
      id: 'LINT-L2-NO-HARDCODED-LOCALE',
      pattern: /['"](?:Arial|宋体|Times New Roman)['"]/,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁硬编码字体字面量回退！`,
      remediation: '改为从 typographyProfile 动态读取。'
    }] : []),
    {
      id: 'LINT-L2-NO-BRAND-HARDCODE',
      pattern: /冠志|国彩|Guanzhi|Guocai|CN_GUANZHI|baseline_cn_guanzhi/i,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁出现具体企业/品牌字面量！`,
      remediation: '改为从 L1 user_config.db 或调用参数注入。'
    },
    ...(l2File !== 'ooxml-io.js' && !l2File.startsWith('ooxml/') ? [{
      id: 'LINT-L2-NO-LEGACY-DOCX-ENGINE-IMPORT',
      pattern: /from\s+['"]\.\.?\/(?:legacy\/)?docx-engine\.js['"]/,
      message: `已净化的 L2 纯通用模块 (${l2File}) 严禁直接导入旧版混杂文件 docx-engine.js！`,
      remediation: '请改为从纯净通道 ./ooxml-io.js 导入。'
    }] : [])
  ]);

  if (fs.existsSync(l2Path)) {
    const raw = fs.readFileSync(l2Path, 'utf8');
    const silentCatchRe = /catch\s*(?:\([^)]*\))?\s*\{\s*(?:\/\/[^\r\n]*)?\s*\}/g;
    let m;
    while ((m = silentCatchRe.exec(raw)) !== null) {
      const lineNum = raw.slice(0, m.index).split('\n').length;
      addViolation(
        'LINT-L2-NO-SILENT-CATCH',
        l2Path,
        lineNum,
        m[0].replace(/\s+/g, ' ').trim(),
        `已净化的 L2 纯通用模块 (${l2File}) 严禁使用空/静默 catch {} 吞错！`,
        '改为显式记录告警、返回结构化错误或向上抛出。'
      );
    }
  }
}

// 针对 template-editor.js 及其拆分模块 editor/*.js 施加防回流守卫（零章节特判分支 + 零魔数兜底 + 零已清理业务词回归）
for (const edFile of ['template-editor.js', ...collectSubdirFiles('editor')]) {
  scanLines(path.join(SRC_DIR, edFile), [
    {
      id: 'LINT-L2-NO-SECTION-HARDCODE',
      pattern: /(?:if\s*\([^)]*|\?\s*.*|&&\s*|\(\s*)\bsecNum\s*[!=]==?\s*\d+\b/,
      message: `${edFile} 严禁在通用排版/对齐逻辑中硬编码 secNum === N 分支！`,
      remediation: '改为基于列数、网格结构与冒号/编号形态判定。'
    },
    {
      id: 'LINT-L2-NO-MAGIC-LAYOUT',
      pattern: /(?:\|\|\s*(?:9781|9579|3519|6262|5500)\b|\?\?\s*5500\b|\b9579\b|Math\.round\([^;]*\*\s*1\.33\b)/,
      message: `${edFile} 严禁硬编码纸张/列宽/Tab 倍率魔数兜底！`,
      remediation: '改为从 templateProfile / measureWidthFromSession() 动态获取。'
    },
    {
      id: 'LINT-L2-NO-HARDCODED-LOCALE',
      pattern: /氟化橡胶|丁基橡胶|丁腈橡胶|其它的规定|符合下列法规|处理方法/,
      message: `${edFile} 严禁回流已清理的具体业务词正则！`,
      remediation: '改为基于结构特征或 L1 用户策略判定。'
    },
    {
      id: 'LINT-L2-NO-DB-IMPORT',
      pattern: /(?:from\s+['"]\.\.?\/user-config-db\.js['"]|import\s*\(\s*['"]\.\.?\/user-config-db\.js['"]\s*\))/,
      message: `${edFile} 严禁直接静态或动态导入 L1 数据库模块 user-config-db.js！`,
      remediation: '改为通过 registerL1ConfigProvider() 或 options.l1Provider IoC 注入。'
    },
    {
      id: 'LINT-L2-NO-HEURISTIC-SUBLABEL',
      pattern: /\[：:\]\$\/\.test\([^)]+\)\s*&&[^;\n]*\.length\s*<=/,
      message: `${edFile} 严禁用“冒号结尾 + 长度阈值”启发式猜测子题头！`,
      remediation: '改为消费 Context2 审批角色 + 母版固有物理样式 + L1 user_config.db 用户策略。'
    }
  ]);
}

// 针对 context-governor.js 及其拆分模块 governance/* 与 orchestrator/* 施加 Batch 2/4 防回流守卫
const CONTEXT_GOV_MODULES = [
  'context-governor.js',
  'governance/l1-acl-translators.js',
  'governance/section-pipeline-builders.js',
  'governance/structured-context-outline.js',
  'governance/structured-context-rows.js',
  'governance/structured-context-builder.js',
  'governance/context2-markdown.js'
];
for (const cgFile of CONTEXT_GOV_MODULES) {
  scanLines(path.join(SRC_DIR, cgFile), [
    {
      id: 'LINT-L2-NO-HARDCODED-LOCALE',
      pattern: /其它的规定|符合下列法规要求|不含有职业接触限值|宇防护服|废物外理厂|氟化橡胶|丁基橡胶|丁腈橡胶/,
      message: `${cgFile} 严禁回流已下沉至 L1 l1Policies[] 的引导语/错字/手套词表！`,
      remediation: '改为在 L1 packs/msds-chemical-domain-pack.json 或 user_config.db 的 l1Policies[] 声明。'
    },
    {
      id: 'LINT-L2-NO-SECTION-HARDCODE',
      pattern: /(?:if\s*\([^)]*|\?\s*.*|&&\s*|\(\s*)(?:sNum|sectionNumber|\bs)\s*[!=]==?\s*(?:1|2|3|8|9|11)\b/,
      message: `${cgFile} 严禁硬编码特定章节号分支 (s === 1/2/3/8/9/11)！`,
      remediation: '改为使用 discoverMatchingPolicies + UNIVERSAL_OPERATORS + EffectiveTopology 驱动。'
    },
    {
      id: 'LINT-L2-NO-MAGIC-LAYOUT',
      pattern: /420\/560\s*dxa|indentDxa\s*[:=][^,\n;]*\b(?:420|560)\b/,
      message: `${cgFile} 严禁硬编码 420/560 dxa 标尺或缩进魔数！`,
      remediation: '改为消费 effectiveTopology.typographyProfile.docMultiColTabDxa。'
    },
    {
      id: 'LINT-L2-NO-SECTION-ARRAY',
      pattern: /\[\s*(?:\d+\s*,\s*){2,}\d+\s*\]\.includes\(/,
      message: `${cgFile} 严禁硬编码章节号数组！`,
      remediation: '改为消费 L1 prosePeriodClosingSections 或拓扑属性。'
    },
    {
      id: 'LINT-L2-NO-DOMAIN-LITERALS-IN-CORE',
      pattern: /急性毒性|生殖毒性|STOT\\s\*评估|温度不可高于|1%水溶液|diluted with water at a ratio of|Not classified as dangerous goods/,
      message: `${cgFile} 严禁硬编码化学短语/运输兜底翻译规则！`,
      remediation: '改为在 L1 packs/msds-chemical-domain-pack.json 声明。'
    }
  ]);
}

for (const orchFile of ['production-orchestrator.js', ...collectSubdirFiles('orchestrator')]) {
  scanLines(path.join(SRC_DIR, orchFile), [
    {
      id: 'LINT-L2-NO-DB-IMPORT',
      pattern: /(?:from\s+['"]\.\.?\/user-config-db\.js['"]|import\s*\(\s*['"]\.\.?\/user-config-db\.js['"]\s*\))/,
      message: `${orchFile} 严禁直接导入 user-config-db.js，必须通过 registerOrchestratorL1Provider IoC 注入！`,
      remediation: '改为经由 getOrchestratorL1Provider() 读取 L1 配置。'
    },
    {
      id: 'LINT-L2-NO-SECTION-HARDCODE',
      pattern: /(?:if\s*\([^)]*|\?\s*.*|&&\s*|\(\s*)(?:secNum|sectionNumber)\s*[!=]==?\s*\d+\b/,
      message: `${orchFile} 严禁硬编码具体章节号分支！`,
      remediation: '改为消费拓扑角色与 L1 domainPack 配置。'
    }
  ]);
}

scanLines(path.join(SRC_DIR, 'msds-api-controller.js'), [
  {
    id: 'LINT-L2-NO-BRAND-HARDCODE',
    pattern: /['"](?:CN_GUANZHI|baseline_cn_guanzhi|GUOCAI|PU-Standard)['"]/,
    message: 'msds-api-controller.js 严禁硬编码默认企业品牌/型号字面量！',
    remediation: '改为由请求参数或 L1 user_config.db 动态解析。'
  }
]);

scanLines(path.join(SRC_DIR, 'msds-handoff.js'), [
  {
    id: 'LINT-L3-NO-FIXED-ROW-CUTOFF',
    pattern: /row\.index\s*>=\s*3\b|sectionNumber\s*===\s*3\b|sectionNumber\s*>\s*16\b/,
    message: 'msds-handoff.js 严禁写死 sectionNumber === 3、row.index >= 3 或 sectionNumber > 16！',
    remediation: '改为消费动态表头行位置与动态章节数上限。'
  },
  {
    id: 'LINT-L3-NO-INLINE-DOMAIN-TABLES',
    pattern: /(?:const\s+SECTION_ALIAS_GROUPS\b|const\s+MISSING_VALUE\b|section\s*===\s*(?:8|11|12|13|15|16)\s*&&|Number\(sectionNumber\)\s*===\s*9\b|fact\.section\s*===\s*3\b|'s11_availability')/,
    message: 'msds-handoff.js 严禁内联 SECTION_ALIAS_GROUPS、MISSING_VALUE、固定节号 1/3/9 或附注键名！',
    remediation: '改为从 L1 domainPack.handoffRules 动态读取。'
  }
]);

scanLines(path.join(SRC_DIR, 'governance', 'source-semantic-classifier.js'), [
  {
    id: 'LINT-L3-NO-INLINE-SECTION-KEYWORDS',
    pattern: /const\s+SECTION_KEYWORDS\b/,
    message: 'source-semantic-classifier.js 严禁内联 SECTION_KEYWORDS 章节词典！',
    remediation: '改为从 L1 sourceSectionKeywords 动态读取。'
  }
]);

scanLines(path.join(SRC_DIR, 'governance', 'source-semantic-parsers.js'), [
  {
    id: 'LINT-L3-NO-INLINE-GHS-REGEXES',
    pattern: /\/(?:[^/\n]*(?:GHS危险性类别|象形图|信号词|不属于|危\[险害\]性说明|请注意以下物质|P\\d\{3\}))[^/\n]*\//,
    message: 'source-semantic-parsers.js 严禁内联 GHS/化学领域解析正则或重复 componentsNotePattern！',
    remediation: '改为从 L1 sourceSemanticParserRules 动态编译。'
  }
]);

for (const govFile of ['governance/section-pipeline-builders.js', 'governance/context2-markdown.js', 'governance/content-role-policy.js']) {
  scanLines(path.join(SRC_DIR, govFile), [
    {
      id: 'LINT-L2-NO-DOMAIN-DISPLAY-FALLBACKS',
      pattern: /'非危险货物'|'GHS 判定'|'GHS属性'|非危险品源事实被下游注入了象形图标记|多译外生危害编码/,
      message: `${govFile} 严禁硬编码化学/危险品默认兜底文案！`,
      remediation: '改为通过 L1 策略注入或使用领域中立通用描述。'
    }
  ]);
}

for (const auditFile of ['audit/four-layer-content-audit.js', 'error-diagnostics.js', 'orchestrator/stage-audit-runner.js']) {
  scanLines(path.join(SRC_DIR, auditFile), [
    {
      id: 'LINT-L2-NO-DOMAIN-AUDIT-LITERALS',
      pattern: /CAS 编码|CAS 守恒差集|\| H码=|\| P码=|CAS 缺失/,
      message: `${auditFile} 严禁硬编码化学专用审计术语标签！`,
      remediation: '改为通用强标识符标签并支持 L1 domainTerms 覆盖。'
    }
  ]);
}

console.log(`扫描完成。发现违规项: ${violations.length} 项\n`);

if (violations.length === 0) {
  console.log('✅ [LINT PASSED] 5 项通用静态架构不变量门禁 100% 通过！\n');
  process.exit(0);
} else {
  console.error('❌ [LINT FAILED] 检测到源码架构违规，触发硬阻断：\n');
  violations.forEach((v, idx) => {
    console.error(`[${v.severity}] #${idx + 1} [${v.ruleId}] ${v.file}:${v.lineNum}`);
    console.error(`    代码: ${v.code}`);
    console.error(`    规则: ${v.message}`);
    console.error(`    指引: ${v.remediation}\n`);
  });
  process.exit(1);
}
