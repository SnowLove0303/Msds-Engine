import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { canonicalizeLocaleCode } from './channel-symbol-primitives.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const DEFAULT_DATA_DIR = path.resolve(__dirname, '../data');
const DEFAULT_DB_PATH = process.env.MSDS_USER_CONFIG_DB_PATH || path.resolve(DEFAULT_DATA_DIR, 'user_config.db');
const DEFAULT_LANGUAGE_CHANNEL_ALIASES = {
  cn: 'zh',
  'zh-cn': 'zh',
  zh_cn: 'zh',
  'zh-hans': 'zh',
  chinese: 'zh',
  'en-us': 'en',
  en_us: 'en',
  english: 'en'
};

const dbInstances = new Map();

export function getUserConfigDb(customDbPath = null) {
  const dbPath = path.resolve(customDbPath || DEFAULT_DB_PATH);
  if (dbInstances.has(dbPath)) return dbInstances.get(dbPath);
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  try {
    initUserConfigSchema(db);
    if (!customDbPath) {
      migrateLegacyRepoConfigsIfNeeded(db);
    }
  } catch (initErr) {
    try {
      db.close();
    } catch (closeErr) {
      console.warn('[user-config-db] Failed to close DB after init error:', closeErr?.message || closeErr);
    }
    throw initErr;
  }
  dbInstances.set(dbPath, db);
  return db;
}

/**
 * 幂等迁移旧版 msds_repo.db 中的 presets / naming_patterns 到 V2 user_config.db（仅当默认库表为空时触发一次）
 */
function migrateLegacyRepoConfigsIfNeeded(db) {
  const legacyDbPath = path.resolve(DEFAULT_DATA_DIR, 'msds_repo.db');
  if (!fs.existsSync(legacyDbPath)) return;
  let legacyDb = null;
  try {
    const presetCount = Number(db.prepare('SELECT COUNT(1) AS cnt FROM user_presets').get()?.cnt || 0);
    const namingCount = Number(db.prepare('SELECT COUNT(1) AS cnt FROM user_naming_patterns').get()?.cnt || 0);
    if (presetCount > 0 && namingCount > 0) return;

    legacyDb = new DatabaseSync(legacyDbPath, { readOnly: true });
    const now = Date.now();

    if (presetCount === 0) {
      const hasPresets = legacyDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='presets'").get();
      if (hasPresets) {
        const cols = new Set(legacyDb.prepare('PRAGMA table_info(presets)').all().map((c) => c.name));
        const rows = legacyDb.prepare('SELECT * FROM presets').all();
        const insertPreset = db.prepare(`
          INSERT OR IGNORE INTO user_presets (
            id, name, entity, language, target_template_id,
            header_footer_json, field_overrides_json, enabled, is_default, created_at, updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        for (const r of rows) {
          if (!r?.id || !r?.name) continue;
          insertPreset.run(
            r.id,
            r.name,
            r.entity || '',
            r.language || 'zh',
            (cols.has('target_template') ? r.target_template : '') || '',
            (cols.has('header_footer_json') ? r.header_footer_json : '{}') || '{}',
            (cols.has('field_overrides_json') ? r.field_overrides_json : '{}') || '{}',
            cols.has('enabled_for_export') ? (r.enabled_for_export ? 1 : 0) : 1,
            cols.has('is_default') ? (r.is_default ? 1 : 0) : 0,
            Number(r.updated_at || now),
            Number(r.updated_at || now)
          );
        }
      }
    }

    if (namingCount === 0) {
      const hasNaming = legacyDb.prepare("SELECT name FROM sqlite_master WHERE type='table' AND name='naming_patterns'").get();
      if (hasNaming) {
        const rows = legacyDb.prepare('SELECT * FROM naming_patterns').all();
        const insertNaming = db.prepare(`
          INSERT OR IGNORE INTO user_naming_patterns (id, name, pattern, description, is_default, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);
        for (const r of rows) {
          if (!r?.id || !r?.name || !r?.pattern) continue;
          insertNaming.run(
            r.id,
            r.name,
            r.pattern,
            r.description || '',
            r.is_default ? 1 : 0,
            Number(r.created_at || now),
            Number(r.updated_at || now)
          );
        }
      }
    }
  } catch {
    // 旧库不存在或只读打开失败时静默跳过，不影响 V2 主库启动
  } finally {
    if (legacyDb) {
      try { legacyDb.close(); } catch (closeErr) { console.warn('[user-config-db] legacyDb close error:', closeErr?.message || closeErr); }
    }
  }
}

export function closeUserConfigDb(customDbPath = null) {
  const dbPath = path.resolve(customDbPath || DEFAULT_DB_PATH);
  const db = dbInstances.get(dbPath);
  if (db) {
    try { db.close(); } catch (closeErr) { console.warn('[user-config-db] db close error:', closeErr?.message || closeErr); }
    dbInstances.delete(dbPath);
  }
}

export function initUserConfigSchema(db) {
  db.exec('PRAGMA busy_timeout = 5000;');
  // 默认使用 DELETE 回滚日志模式，确保 Windows 宿主机与 Linux Docker 挂载卷跨 OS 共享同一 DB 文件时零 WAL -shm 锁冲突
  const requestedMode = String(process.env.MSDS_DB_JOURNAL_MODE || 'DELETE').toUpperCase() === 'WAL' ? 'WAL' : 'DELETE';
  try {
    db.exec(`PRAGMA journal_mode = ${requestedMode};`);
  } catch (jErr) {
    console.warn(`[user-config-db] journal_mode=${requestedMode} failed, falling back to DELETE: ${jErr?.message || jErr}`);
    db.exec('PRAGMA journal_mode = DELETE;');
  }
  db.exec(`
    PRAGMA synchronous = NORMAL;

    CREATE TABLE IF NOT EXISTS user_templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      language TEXT DEFAULT 'zh',
      file_name TEXT NOT NULL,
      sha256 TEXT DEFAULT '',
      docx_blob BLOB,
      topology_json TEXT DEFAULT '{}',
      completeness_ok INTEGER DEFAULT 0,
      sections_count INTEGER DEFAULT 0,
      is_default INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_utpl_default ON user_templates(is_default, updated_at DESC);

    CREATE TABLE IF NOT EXISTS topology_temp_cache (
      cache_key TEXT PRIMARY KEY,
      template_sha256 TEXT NOT NULL,
      schema_version TEXT NOT NULL,
      template_name TEXT DEFAULT '',
      topology_json TEXT NOT NULL,
      effective_topology_json TEXT DEFAULT '{}',
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_topo_temp_sha_ver ON topology_temp_cache(template_sha256, schema_version);

    CREATE TABLE IF NOT EXISTS user_presets (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      entity TEXT DEFAULT '',
      language TEXT DEFAULT 'zh',
      target_template_id TEXT DEFAULT '',
      header_footer_json TEXT DEFAULT '{}',
      field_overrides_json TEXT DEFAULT '{}',
      enabled INTEGER DEFAULT 1,
      is_default INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_upreset_enabled ON user_presets(enabled, is_default, updated_at DESC);

    CREATE TABLE IF NOT EXISTS user_naming_patterns (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      pattern TEXT NOT NULL,
      description TEXT DEFAULT '',
      is_default INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_translation_memory (
      id TEXT PRIMARY KEY,
      scope_type TEXT DEFAULT 'global',
      scope_id TEXT DEFAULT '',
      target_lang TEXT DEFAULT 'en',
      source_text TEXT NOT NULL,
      target_text TEXT NOT NULL,
      origin TEXT DEFAULT 'user',
      priority INTEGER DEFAULT 100,
      enabled INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_utm_scope ON user_translation_memory(scope_type, scope_id, target_lang, enabled);

    CREATE TABLE IF NOT EXISTS user_field_mappings (
      id TEXT PRIMARY KEY,
      scope_type TEXT DEFAULT 'global',
      scope_id TEXT DEFAULT '',
      section_hint TEXT DEFAULT '',
      slot_key TEXT NOT NULL,
      alias_keys_json TEXT DEFAULT '[]',
      transform_rule_json TEXT DEFAULT '{}',
      enabled INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ufm_scope ON user_field_mappings(scope_type, scope_id, slot_key, enabled);

    CREATE TABLE IF NOT EXISTS user_governance_policies (
      id TEXT PRIMARY KEY,
      scope_type TEXT DEFAULT 'global',
      scope_id TEXT DEFAULT '',
      policy_json TEXT DEFAULT '{}',
      is_default INTEGER DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ugp_scope ON user_governance_policies(scope_type, scope_id, is_default);

    CREATE TABLE IF NOT EXISTS user_label_mappings (
      id TEXT PRIMARY KEY,
      scope_type TEXT DEFAULT 'global',
      scope_id TEXT DEFAULT '',
      section_hint TEXT DEFAULT '',
      source_label TEXT NOT NULL,
      aliases_json TEXT DEFAULT '[]',
      target_label TEXT NOT NULL,
      parent_group TEXT DEFAULT '',
      target_role TEXT DEFAULT '',
      hierarchy_level INTEGER,
      enabled INTEGER DEFAULT 1,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_ulm_scope ON user_label_mappings(scope_type, scope_id, enabled);

    CREATE TABLE IF NOT EXISTS user_error_logs (
      id TEXT PRIMARY KEY,
      doc_id TEXT NOT NULL,
      stage TEXT DEFAULT '',
      primary_code TEXT DEFAULT '',
      error_count INTEGER DEFAULT 1,
      summary TEXT DEFAULT '',
      diagnostics_json TEXT DEFAULT '[]',
      log_text TEXT DEFAULT '',
      log_path TEXT DEFAULT '',
      source_path TEXT DEFAULT '',
      execution_mode TEXT DEFAULT 'local',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_uel_doc ON user_error_logs(doc_id, created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_uel_created ON user_error_logs(created_at DESC);

    CREATE TABLE IF NOT EXISTS user_classification_examples (
      id TEXT PRIMARY KEY,
      category TEXT NOT NULL,
      section_hint TEXT DEFAULT '',
      title TEXT NOT NULL,
      bad_input_json TEXT NOT NULL,
      good_output_json TEXT NOT NULL,
      rule_explanation TEXT DEFAULT '',
      enabled INTEGER DEFAULT 1,
      priority INTEGER DEFAULT 100,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_uce_cat ON user_classification_examples(category, enabled, priority);
  `);

  const exCount = db.prepare('SELECT COUNT(*) AS cnt FROM user_classification_examples').get();
  if (!exCount || exCount.cnt === 0) {
    const nowEx = Date.now();
    const seedExamples = [
      {
        id: 'ex_merge_broken_line',
        category: 'merge_broken_line',
        sectionHint: 'any',
        title: '① 断行缝合（Merge）：跨行括号或未完结标签合并',
        badInput: [
          { roleParamsKey: 'SEQUENCED_LABEL', textCn: '11.8 端点主标题：' },
          { roleParamsKey: 'EXPLANATION', textCn: '（补充限定条件）：' }
        ],
        goodOutput: [
          { roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, textCn: '11.8 端点主标题（补充限定条件）：' }
        ],
        ruleExplanation: 'PDF 或表格跨行导致序号标签与括号限定后缀拆成两行时，直接缝合为一个完整 SEQUENCED_LABEL 节点。',
        priority: 10
      },
      {
        id: 'ex_split_sticky_kv',
        category: 'split_sticky_kv',
        sectionHint: 'outline',
        title: '② 粘连拆分（Split 1:N）：父级分组标签吞并首条值',
        badInput: [
          { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, textCn: '分组标签：首条规定值' },
          { roleParamsKey: 'EXPLANATION', hierarchyLevel: 0, textCn: '第二条同级规定值' }
        ],
        goodOutput: [
          { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, boldLabel: true, textCn: '分组标签：' },
          { roleParamsKey: 'VALUE_LINE', hierarchyLevel: 2, boldValue: false, textCn: '首条规定值' },
          { roleParamsKey: 'VALUE_LINE', hierarchyLevel: 2, boldValue: false, textCn: '第二条同级规定值' }
        ],
        ruleExplanation: '父级标签右列吞并首条值且后续还有同级值行时，拆为 1 个空值 SUB_LABEL + N 个同级 VALUE_LINE，并同步补齐 translations.json 拆分子键。',
        priority: 20
      },
      {
        id: 'ex_unswallow_label',
        category: 'unswallow_label',
        sectionHint: 'outline',
        title: '③ 误吞剥离（Un-swallow）：空值标签右列误吞下一行子标签',
        badInput: [
          { roleParamsKey: 'SUB_LABEL', labelText: '标签A：', valueText: '子标签B：' }
        ],
        goodOutput: [
          { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, textCn: '标签A：' },
          { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, textCn: '子标签B：' }
        ],
        ruleExplanation: '空值标签的 value 位置出现带冒号的独立子标签时，将其剥离还原为同级独立 SUB_LABEL。',
        priority: 30
      },
      {
        id: 'ex_rebucket_group',
        category: 'rebucket_group',
        sectionHint: 'outline',
        title: '④ 错桶归位与幽灵清理（Re-bucket & Dedupe）',
        badInput: [
          { roleParamsKey: 'EXPLANATION', parentGroup: '2.3', textCn: '引用标准条款（本应归属 2.1）' },
          { roleParamsKey: 'EXPLANATION', textCn: '无数据资料。（跨页重复孤立行）' }
        ],
        goodOutput: [
          { roleParamsKey: 'VALUE_LINE', parentGroup: '2.1', textCn: '引用标准条款' }
        ],
        ruleExplanation: '对照源文逻辑归属将错入相邻分组的条目移回正确父级，并清理无意义孤立重复行。',
        priority: 40
      }
    ];
    const insEx = db.prepare(`
      INSERT INTO user_classification_examples (
        id, category, section_hint, title, bad_input_json, good_output_json, rule_explanation, enabled, priority, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `);
    for (const ex of seedExamples) {
      insEx.run(
        ex.id,
        ex.category,
        ex.sectionHint,
        ex.title,
        JSON.stringify(ex.badInput),
        JSON.stringify(ex.goodOutput),
        ex.ruleExplanation,
        ex.priority,
        nowEx,
        nowEx
      );
    }
  }

  const npCount = db.prepare('SELECT COUNT(*) AS cnt FROM user_naming_patterns').get();
  if (!npCount || npCount.cnt === 0) {
    const now = Date.now();
    db.prepare(`
      INSERT INTO user_naming_patterns (id, name, pattern, description, is_default, created_at, updated_at)
      VALUES (?, ?, ?, ?, 0, ?, ?)
    `).run('default_standard', '通用标准命名', '{docId}_{lang}_{preset}', '通用占位符: {docId}, {lang}, {preset}, {date}', now, now);
  }
  const msdsStdNp = db.prepare("SELECT id FROM user_naming_patterns WHERE id = 'msds_standard'").get();
  if (!msdsStdNp) {
    const nowNp = Date.now();
    db.prepare('UPDATE user_naming_patterns SET is_default = 0').run();
    db.prepare(`
      INSERT INTO user_naming_patterns (id, name, pattern, description, is_default, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, ?, ?)
    `).run('msds_standard', 'MSDS 标准交付命名', '{docId} msds_{lang} {preset}', '通用占位符: {docId}, {lang}, {preset}, {date}', nowNp, nowNp);
  }

  // L1 全局默认策略校准：补齐 namingLangLabels，并清除历史遗留未裁定的 9579 魔数 colWidthDxa（令其动态继承所选模板实测 standardTableWidthDxa）
  const globalPol = db.prepare("SELECT id, policy_json FROM user_governance_policies WHERE id = 'ugp_global_msds_standard'").get();
  if (globalPol) {
    let parsedGlb = {};
    try { parsedGlb = JSON.parse(globalPol.policy_json || '{}'); } catch (polErr) {
      throw new Error(`[CORRUPT_USER_POLICY] 无法解析 ugp_global_msds_standard: ${polErr?.message || polErr}`);
    }
    let glbChanged = false;
    if (!parsedGlb.namingLangLabels) {
      parsedGlb.namingLangLabels = { zh: 'CN', cn: 'CN', en: 'EN' };
      glbChanged = true;
    }
    if (parsedGlb.outlineAlignment?.colWidthDxa === 9579 && !parsedGlb.conflictResolutions?.colWidthDxa) {
      delete parsedGlb.outlineAlignment.colWidthDxa;
      glbChanged = true;
    }
    if (!parsedGlb.formulaSuperSubRules) {
      parsedGlb.formulaSuperSubRules = [
        { id: 'diatomic_oxides', pattern: '\\b(CO|H|NO|SO)(2)\\b', flags: 'g', parts: [{ group: 1 }, { group: 2, vertAlign: 'subscript' }] },
        { id: 'water', pattern: '\\b(H)(2)(O)\\b', flags: 'g', parts: [{ group: 1 }, { group: 2, vertAlign: 'subscript' }, { group: 3 }] },
        { id: 'tox_thresholds', pattern: '\\b(LD|LC)(50)\\b', flags: 'g', parts: [{ group: 1 }, { group: 2, vertAlign: 'subscript' }] },
        { id: 'vol_unicode_cube', pattern: '(cm|m)(³)', flags: 'g', parts: [{ group: 1 }, { literal: '3', vertAlign: 'superscript' }] },
        { id: 'vol_ascii_cube', pattern: '\\b(cm|m)(3)\\b', flags: 'g', parts: [{ group: 1 }, { group: 2, vertAlign: 'superscript' }] }
      ];
      glbChanged = true;
    }
    if (!parsedGlb.typographyFallbacks) {
      parsedGlb.typographyFallbacks = {
        CN: {
          SECTION_HEADER: { font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: true },
          SUBHEADER: { font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: true },
          LABEL_BOLD: { font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: true },
          LABEL_SEQ: { font: 'Times New Roman', asciiFont: 'Times New Roman', sz: '21', szCs: '21', sizePt: 10.5, bold: true },
          LABEL_SEQ_TIER_B: { font: 'Times New Roman', asciiFont: 'Times New Roman', sz: '19', szCs: '19', sizePt: 9.5, bold: true },
          TABLE_VALUE: { font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: false },
          TABLE_HEADER: { font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: true },
          PREAMBLE: { font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: false }
        },
        EN: {
          SECTION_HEADER: { font: 'Arial', asciiFont: 'Arial', sz: '22', szCs: '22', sizePt: 11, bold: true },
          SUBHEADER: { font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: true },
          LABEL_BOLD: { font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: true },
          LABEL_SEQ: { font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, "bold": true },
          LABEL_SEQ_TIER_B: { font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: true },
          TABLE_VALUE: { font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: false },
          TABLE_HEADER: { font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: true },
          PREAMBLE: { font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: false }
        }
      };
      glbChanged = true;
    }
    if (!parsedGlb.identitySlotPolicies) {
      parsedGlb.identitySlotPolicies = {
        entitySlotMatchers: [
          { slot: 'COMPANY_NAME', field: 'companyName', patterns: ['供应商名称', 'Company\\s*name', 'Manufacturer', 'Name\\s*of\\s*supplier', '制造商'] },
          { slot: 'COMPANY_ADDRESS', field: 'address', patterns: ['供应商地址', '地址', 'Address'] },
          { slot: 'EMERGENCY_TEL', field: 'emergencyPhone', patterns: ['应急电话', '应急咨询电话', 'Emergency\\s*telephone', 'Emergency\\s*phone'] },
          { slot: 'COMPANY_TEL', field: 'tel', patterns: ['电话', 'Telephone', 'Phone', '\\bTel\\b'] },
          { slot: 'COMPANY_FAX', field: 'fax', patterns: ['传真', 'Fax'] }
        ],
        slotTransformPolicy: {
          targetLanguages: ['zh'],
          clearSourceSlot: true,
          clearSourcePatterns: ['产品名称', 'Product\\s*name'],
          appendModelToTargetSlot: true,
          targetSlotPatterns: ['中文名称', 'Chinese\\s*name']
        }
      };
      glbChanged = true;
    } else if (parsedGlb.identitySlotPolicies.cnProductNamePolicy && !parsedGlb.identitySlotPolicies.slotTransformPolicy) {
      const legacyPol = parsedGlb.identitySlotPolicies.cnProductNamePolicy;
      parsedGlb.identitySlotPolicies.slotTransformPolicy = {
        targetLanguages: Array.isArray(legacyPol.targetLanguages) ? legacyPol.targetLanguages : ['zh'],
        clearSourceSlot: legacyPol.clearProductNameRow ?? legacyPol.clearSourceSlot ?? true,
        clearSourcePatterns: legacyPol.clearProductNamePatterns || legacyPol.clearSourcePatterns || ['产品名称', 'Product\\s*name'],
        appendModelToTargetSlot: legacyPol.appendModelToChineseName ?? legacyPol.appendModelToTargetSlot ?? true,
        targetSlotPatterns: legacyPol.chineseNamePatterns || legacyPol.targetSlotPatterns || ['中文名称', 'Chinese\\s*name']
      };
      delete parsedGlb.identitySlotPolicies.cnProductNamePolicy;
      glbChanged = true;
    }
    if (!parsedGlb.emptyPlaceholder) {
      parsedGlb.emptyPlaceholder = '—';
      glbChanged = true;
    }
    if (!parsedGlb.roleAliases) {
      parsedGlb.roleAliases = {
        COMPONENT_ROW: 'DATA_ROW',
        OEL_ROW: 'DATA_ROW',
        MULTI_COL_DATA: 'DATA_ROW',
        MIGRATED_TO_S2: 'MIGRATED'
      };
      glbChanged = true;
    }
    if (!parsedGlb.excludedRenderRoles || !parsedGlb.excludedRenderRoles.includes('MIGRATED')) {
      parsedGlb.excludedRenderRoles = ['MIGRATED', 'MIGRATED_TO_S2'];
      glbChanged = true;
    }
    if (!parsedGlb.multiColDataRoles) {
      parsedGlb.multiColDataRoles = ['DATA_ROW', 'MULTI_COL_DATA', 'COMPONENT_ROW', 'OEL_ROW'];
      glbChanged = true;
    }
    if (!parsedGlb.languageFieldSuffixes) {
      parsedGlb.languageFieldSuffixes = {
        zh: 'Cn',
        cn: 'Cn',
        'zh-cn': 'Cn',
        en: 'En',
        de: 'De',
        ja: 'Ja',
        fr: 'Fr'
      };
      glbChanged = true;
    }
    if (!parsedGlb.languageChannelAliases || !parsedGlb.languageChannelAliases.english) {
      parsedGlb.languageChannelAliases = { ...DEFAULT_LANGUAGE_CHANNEL_ALIASES };
      glbChanged = true;
    }
    if (!parsedGlb.localSlotPolicy || !parsedGlb.localSlotPolicy.localNameAnchorPattern) {
      parsedGlb.localSlotPolicy = {
        synthesizeLocalNameWhenMissing: true,
        localNameAnchorPattern: '^(?:1\\.2\\s*)?(?:中文名称|产品中文名称|本地品名)[：:]?$',
        existingSlotPatterns: ['1\\.2\\s*中文名称', '中文名称', 'Chinese\\s*name'],
        afterAnchorPatterns: ['1\\.1\\s*产品名称', '产品名称', 'Product\\s*name'],
        fallbackCategoryPatterns: ['化学品分类', '物料分类', 'Chemical\\s*category'],
        targetSlotRole: 'SUB_LABEL',
        targetLabelByChannel: {
          zh: '中文名称：',
          en: 'Product Chinese name:'
        },
        channelValueKeys: { zh: ['valueCn', 'valueZh'], en: ['valueEn'] },
        channelOutputAliases: { zh: ['Cn'], en: ['En'] },
        presetValueKeysByChannel: { zh: ['productNameCn', 'nameCn'], en: ['productNameEn', 'nameEn'] }
      };
      glbChanged = true;
    }
    if (!Array.isArray(parsedGlb.noTerminalPunctuationPatterns) || parsedGlb.noTerminalPunctuationPatterns.length < 2) {
      parsedGlb.noTerminalPunctuationPatterns = [
        '[°º℃℉]\\s*[A-Za-z]?[)）]?$',
        '[⁰¹²³⁴⁵⁶⁷⁸⁹]+$'
      ];
      glbChanged = true;
    }
    if (!parsedGlb.scriptConstraints) {
      parsedGlb.scriptConstraints = {
        en: { disallowedCharsPattern: '[\\u4e00-\\u9fff]' },
        de: { disallowedCharsPattern: '[\\u4e00-\\u9fff]' },
        fr: { disallowedCharsPattern: '[\\u4e00-\\u9fff]' }
      };
      glbChanged = true;
    }
    if (!parsedGlb.fontMetrics) {
      parsedGlb.fontMetrics = {
        sansFontPattern: '\\b(?:arial|helvetica|calibri|segoe|roboto|noto\\s*sans|inter|tahoma|verdana|sans)\\b',
        serifDigitRatio: 0.50,
        serifDotRatio: 0.25,
        sansDigitRatio: 0.556,
        sansDotRatio: 0.278
      };
      glbChanged = true;
    }
    if (!parsedGlb.preserveFontSizeRoles) {
      parsedGlb.preserveFontSizeRoles = ['SECTION_HEADER'];
      glbChanged = true;
    }
    if (!parsedGlb.roleAlignDefaults) {
      parsedGlb.roleAlignDefaults = { TABLE_HEADER: 'center', DATA_ROW: 'center' };
      glbChanged = true;
    }
    if (!parsedGlb.roleAuditRules) {
      parsedGlb.roleAuditRules = {
        SECTION_HEADER: { isBannerHeader: true, lockHeaderVAlignCenter: true, keepNextInvariant: true },
        TABLE_HEADER: { lockGridCenter: true },
        DATA_ROW: { lockGridCenter: true },
        SEQUENCED_LABEL: { kvVAlignToCenter: true, keepSeqSeparator: true },
        CHILD_LABEL: { kvVAlignToCenter: true },
        SUB_LABEL: { kvVAlignToCenter: true },
        VALUE: { kvVAlignToCenter: true, delegatedRowHeight: true },
        VALUE_LINE: { delegatedRowHeight: true }
      };
      glbChanged = true;
    }
    if (!parsedGlb.multiColRoleClassifier) {
      parsedGlb.multiColRoleClassifier = {
        componentPattern: '\\b\\d{2,7}-\\d{2}-\\d\\b',
        componentRole: 'COMPONENT_ROW',
        defaultDataRole: 'MULTI_COL_DATA',
        dataRowPatterns: [
          '\\b\\d{2,7}-\\d{2}-\\d\\b',
          '^(?:CAS|TWA|STEL|TLV|PEL|OEL|LD50|LC50)\\b',
          '(?:^|\\s)[<>≤≥~～]?\\d+(?:\\.\\d+)?\\s*%'
        ]
      };
      glbChanged = true;
    } else if (!parsedGlb.multiColRoleClassifier.dataRowPatterns || parsedGlb.multiColRoleClassifier.dataRowPatterns.includes('%\\s*(?:\\(w\\/w\\)|w\\/w)?')) {
      parsedGlb.multiColRoleClassifier.dataRowPatterns = [
        '\\b\\d{2,7}-\\d{2}-\\d\\b',
        '^(?:CAS|TWA|STEL|TLV|PEL|OEL|LD50|LC50)\\b',
        '(?:^|\\s)[<>≤≥~～]?\\d+(?:\\.\\d+)?\\s*%'
      ];
      glbChanged = true;
    }
    if (!parsedGlb.sourceLanguagePolicy) {
      parsedGlb.sourceLanguagePolicy = {
        latinToCjkRatio: 4,
        minLatinChars: 40,
        maxCjkResidue: 20,
        minKanaChars: 2,
        scriptLanguageHints: [
          { lang: 'de', pattern: '[äöüßÄÖÜ]', minMatches: 2 },
          { lang: 'fr', pattern: '[àâæçéèêëîïôœùûüÿÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ]', minMatches: 2 }
        ]
      };
      glbChanged = true;
    } else if (!parsedGlb.sourceLanguagePolicy.scriptLanguageHints) {
      parsedGlb.sourceLanguagePolicy.scriptLanguageHints = [
        { lang: 'de', pattern: '[äöüßÄÖÜ]', minMatches: 2 },
        { lang: 'fr', pattern: '[àâæçéèêëîïôœùûüÿÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ]', minMatches: 2 }
      ];
      glbChanged = true;
    }
    if (!parsedGlb.outlinePolicyDefaults) {
      parsedGlb.outlinePolicyDefaults = {
        subLabelAlignWithParentTextStart: true,
        fullWidthAlign: 'left',
        seqSeparator: '\t',
        foldRedundantChildLabel: true,
        foldSingleValueGroup: true,
        maxSingleValueFoldChars: 60,
        splitSemicolonEnumThreshold: 2,
        codedStatementPatterns: ['^(?:[PH]|EUH)\\d{3}[^\\n]*$'],
        kvColonByLang: { zh: '：', ja: '：', default: ':' },
        kvValueSeparatorByLang: { zh: '', default: ' ' }
      };
      glbChanged = true;
    } else if (!parsedGlb.outlinePolicyDefaults.codedStatementPatterns || !parsedGlb.outlinePolicyDefaults.kvColonByLang || !parsedGlb.outlinePolicyDefaults.seqSeparator) {
      parsedGlb.outlinePolicyDefaults = {
        seqSeparator: '\t',
        codedStatementPatterns: ['^(?:[PH]|EUH)\\d{3}[^\\n]*$'],
        kvColonByLang: { zh: '：', ja: '：', default: ':' },
        kvValueSeparatorByLang: { zh: '', default: ' ' },
        ...parsedGlb.outlinePolicyDefaults
      };
      glbChanged = true;
    }
    if (!parsedGlb.structuralAuditPolicy) {
      parsedGlb.structuralAuditPolicy = {
        dominantSequencedRatio: 0.7,
        minSequencedRetentionRatio: 0.5,
        minSequencedRowCount: 3
      };
      glbChanged = true;
    }
    if (glbChanged) {
      db.prepare('UPDATE user_governance_policies SET policy_json = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(parsedGlb), Date.now(), globalPol.id);
    }
  }

  // L1 默认英文版全篇排版与子标识折叠策略 (scope_type='language', scope_id='en' -> Arial 9.5pt sz=19 + unmatchedChildFoldRules)
  const defaultEnUnmatchedChildFoldRules = [
    {
      id: 'fold_local_name_into_product_name',
      enabled: true,
      parentAnchorPatterns: [
        '^(?:1\\.1\\s*)?(?:Product\\s*name|产品名称|化学品名称)[：:]?$'
      ],
      childAnchorPatterns: [
        '^(?:1\\.2\\s*)?(?:Product\\s*Chinese\\s*name|Chinese\\s*name|中文(?:产品)?名称?|产品中文名称?|化学品中文名称?)[：:]?$'
      ],
      replaceableParentValuePatterns: [
        '^[A-Za-z0-9][A-Za-z0-9._/-]{0,31}$'
      ],
      emptyValuePatterns: [
        '^(?:无|无数据|无资料|不适用|暂无|None|N/?A|Not\\s*applicable|-+|/+)$'
      ],
      composeOrder: 'child_then_parent',
      separator: ' ',
      dedupeContainedToken: true,
      onFullParentConflict: 'keep_parent_suppress_child',
      suppressEmptyMatchedChild: true
    }
  ];
  const enPol = db.prepare("SELECT id, policy_json FROM user_governance_policies WHERE scope_type = 'language' AND scope_id = 'en'").get();
  const nowPol = Date.now();
  if (!enPol) {
    db.prepare(`
      INSERT INTO user_governance_policies (id, scope_type, scope_id, policy_json, is_default, created_at, updated_at)
      VALUES (?, 'language', 'en', ?, 0, ?, ?)
    `).run('policy_lang_en_typography', JSON.stringify({
      foldEmptySeqParentWithUnmatchedChild: true,
      unmatchedChildFoldRules: defaultEnUnmatchedChildFoldRules,
      outlineAlignment: { fontFamily: 'Arial', fontSize: 19 },
      conflictResolutions: { fontFamily: 'user_policy', fontSize: 'user_policy' },
      headerFooterLayoutPolicy: {
        rules: [
          {
            id: 'en_balanced_footer_width',
            language: 'en',
            partPattern: '^word\\/footer\\d+\\.xml$',
            matchWidthPairDxa: [4984, 4984],
            targetColumnWidthsDxa: [7100, 2868],
            fontSizeReplaceMap: { '21': '18' }
          }
        ]
      }
    }), nowPol, nowPol);
  } else {
    let parsedEnPol = {};
    try { parsedEnPol = JSON.parse(enPol.policy_json || '{}'); } catch (e) { console.warn('[user-config-db] invalid policy_json:', e?.message || e); parsedEnPol = {}; }
    let enPolChanged = false;
    if (parsedEnPol.foldEmptySeqParentWithUnmatchedChild === undefined) {
      parsedEnPol.foldEmptySeqParentWithUnmatchedChild = true;
      enPolChanged = true;
    }
    if (parsedEnPol.unmatchedChildFoldRules === undefined) {
      parsedEnPol.unmatchedChildFoldRules = defaultEnUnmatchedChildFoldRules;
      enPolChanged = true;
    }
    if (!parsedEnPol.outlineAlignment?.fontFamily || !parsedEnPol.outlineAlignment?.fontSize) {
      parsedEnPol.outlineAlignment = {
        ...(parsedEnPol.outlineAlignment || {}),
        fontFamily: parsedEnPol.outlineAlignment?.fontFamily || 'Arial',
        fontSize: parsedEnPol.outlineAlignment?.fontSize || 19
      };
      enPolChanged = true;
    }
    if (!parsedEnPol.conflictResolutions?.fontFamily || !parsedEnPol.conflictResolutions?.fontSize) {
      parsedEnPol.conflictResolutions = {
        ...(parsedEnPol.conflictResolutions || {}),
        fontFamily: parsedEnPol.conflictResolutions?.fontFamily || 'user_policy',
        fontSize: parsedEnPol.conflictResolutions?.fontSize || 'user_policy'
      };
      enPolChanged = true;
    }
    if (!parsedEnPol.headerFooterLayoutPolicy) {
      parsedEnPol.headerFooterLayoutPolicy = {
        rules: [
          {
            id: 'en_balanced_footer_width',
            language: 'en',
            partPattern: '^word\\/footer\\d+\\.xml$',
            matchWidthPairDxa: [4984, 4984],
            targetColumnWidthsDxa: [7100, 2868],
            fontSizeReplaceMap: { '21': '18' }
          }
        ]
      };
      enPolChanged = true;
    }
    if (enPolChanged) {
      db.prepare('UPDATE user_governance_policies SET policy_json = ?, updated_at = ? WHERE id = ?')
        .run(JSON.stringify(parsedEnPol), nowPol, enPol.id);
    }
  }

  // L1 通用 GHS 章节标准英译记忆 (来自三任务内容审计高频优化词条)
  const tmSeeds = [
    { id: 'tm_ghs_s6_1', src: '6. 泄漏应急处理', tgt: '6. Accidental release measures' },
    { id: 'tm_ghs_s6_2', src: '6. 泄露应急处理', tgt: '6. Accidental release measures' },
    { id: 'tm_ghs_s7', src: '7. 操作处置与储存', tgt: '7. Handling and storage' },
    { id: 'tm_ghs_s11', src: '11. 毒理学资料', tgt: '11. Toxicological information' },
    { id: 'tm_ghs_s13', src: '13. 废弃处置', tgt: '13. Disposal considerations' }
  ];
  const insTm = db.prepare(`
    INSERT OR IGNORE INTO user_translation_memory (
      id, scope_type, scope_id, target_lang, source_text, target_text, origin, priority, enabled, created_at, updated_at
    ) VALUES (?, 'global', '', 'en', ?, ?, 'l1_audit_seed', 90, 1, ?, ?)
  `);
  const nowTm = Date.now();
  for (const t of tmSeeds) {
    insTm.run(t.id, t.src, t.tgt, nowTm, nowTm);
  }
}

/**
 * 可选显式引导：向指定/正式 SQLite 库幂等写入 Section 2 嵌套容器标签与 S2 附注标准英译
 * (保持 initUserConfigSchema 对沙盒/盲域空库 0 业务污染)
 */
export function seedDefaultMsdsLabelMappings(customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const nowTm = Date.now();
  const msdsS2TmSeeds = [
    { id: 'tm_s2_note_substance', src: '请注意以下物质：', tgt: 'Please note the following substance:' },
    { id: 'tm_s2_ghs_classification', src: 'GHS分类：', tgt: 'GHS Classification:' },
    { id: 'tm_s2_ghs_h226', src: '依然液体3 H226', tgt: 'Flammable liquid 3 H226' },
    { id: 'tm_s2_ghs_h332', src: '急性毒性4 吸入性 H332', tgt: 'Acute toxicity 4 (inhalation) H332' },
    { id: 'tm_s2_ghs_h312', src: '急性毒性4 经皮H312', tgt: 'Acute toxicity 4 (dermal) H312' },
    { id: 'tm_s2_ghs_h314', src: '皮肤腐蚀1B H314', tgt: 'Skin corrosion 1B H314' },
    { id: 'tm_s2_ghs_h335', src: '特异性靶器官系统毒性（一次接触）3 H335', tgt: 'Specific target organ toxicity (single exposure) 3 H335' }
  ];
  const insTm = db.prepare(`
    INSERT OR IGNORE INTO user_translation_memory (
      id, scope_type, scope_id, target_lang, source_text, target_text, origin, priority, enabled, created_at, updated_at
    ) VALUES (?, 'global', '', 'en', ?, ?, 'l1_msds_seed', 90, 1, ?, ?)
  `);
  for (const t of msdsS2TmSeeds) {
    insTm.run(t.id, t.src, t.tgt, nowTm, nowTm);
  }
  const s2LabelSeeds = [
    {
      id: 'ulm_s2_note_substance',
      sectionHint: '2',
      sourceLabel: '请注意以下物质',
      aliases: [
        '请注意以下物质',
        '请注意以下物质：',
        '请注意以下物质:',
        'Please note the following substance',
        'Please note the following substance:',
        'Please note the following substances',
        'Please note the following substances:'
      ],
      targetLabel: '请注意以下物质：',
      parentGroup: '2.1 物质或混合物的分类',
      targetRole: 'SUB_LABEL',
      hierarchyLevel: 1
    },
    {
      id: 'ulm_s2_ghs_classification',
      sectionHint: '2',
      sourceLabel: 'GHS分类',
      aliases: [
        'GHS分类',
        'GHS分类：',
        'GHS分类:',
        'GHS Classification',
        'GHS Classification:',
        'GHS classification',
        'GHS classification:'
      ],
      targetLabel: 'GHS分类：',
      parentGroup: '请注意以下物质：',
      targetRole: 'SUB_LABEL',
      hierarchyLevel: 2
    }
  ];
  const insUlm = db.prepare(`
    INSERT OR IGNORE INTO user_label_mappings (
      id, scope_type, scope_id, section_hint, source_label, aliases_json,
      target_label, parent_group, target_role, hierarchy_level, enabled, created_at, updated_at
    ) VALUES (?, 'global', '', ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
  `);
  for (const u of s2LabelSeeds) {
    insUlm.run(
      u.id,
      u.sectionHint,
      u.sourceLabel,
      JSON.stringify(u.aliases),
      u.targetLabel,
      u.parentGroup,
      u.targetRole,
      u.hierarchyLevel,
      nowTm,
      nowTm
    );
  }
  return listUserLabelMappings({ sectionHint: '2' }, customDbPath);
}

// =========================================================================
// 1. User Templates (含 9 层 MsdsEngineStandardTopology 持久化缓存)
// =========================================================================

function mapTemplateRow(r, includeBlob = false) {
  if (!r) return null;
  let topology = null;
  try { topology = JSON.parse(r.topology_json || '{}'); } catch (e) { console.warn('[user-config-db] invalid topology_json:', e?.message || e); topology = null; }
  const out = {
    id: r.id,
    name: r.name,
    language: r.language || 'zh',
    fileName: r.file_name,
    sha256: r.sha256 || '',
    topology,
    completenessOk: Boolean(r.completeness_ok),
    sectionsCount: Number(r.sections_count || 0),
    isDefault: Boolean(r.is_default),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
  if (includeBlob && r.docx_blob) {
    out.docxBuffer = Buffer.from(r.docx_blob);
  }
  return out;
}

export function saveUserTemplate({
  id = null,
  name,
  language = 'zh',
  fileName,
  docxBuffer = null,
  topology = null,
  isDefault = false
} = {}, customDbPath = null) {
  if (!name || !fileName) throw new Error('模板 name 和 fileName 不能为空');
  const db = getUserConfigDb(customDbPath);
  const now = Date.now();
  const targetId = id || `tpl_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const buf = docxBuffer ? (Buffer.isBuffer(docxBuffer) ? docxBuffer : Buffer.from(docxBuffer)) : null;
  const sha256 = buf ? crypto.createHash('sha256').update(buf).digest('hex') : (topology?.sourceSha256 || '');
  const completenessOk = topology?.completenessCheck?.ok ? 1 : 0;
  const sectionsCount = Number(topology?.sectionsCount || topology?.sections?.length || 0);
  const topologyJson = JSON.stringify(topology || {});

  if (isDefault) db.prepare('UPDATE user_templates SET is_default = 0').run();
  const existing = db.prepare('SELECT id FROM user_templates WHERE id = ?').get(targetId);
  if (existing) {
    db.prepare(`
      UPDATE user_templates
      SET name = ?, language = ?, file_name = ?, sha256 = ?, docx_blob = COALESCE(?, docx_blob),
          topology_json = ?, completeness_ok = ?, sections_count = ?, is_default = ?, updated_at = ?
      WHERE id = ?
    `).run(name, language, fileName, sha256, buf, topologyJson, completenessOk, sectionsCount, isDefault ? 1 : 0, now, targetId);
  } else {
    db.prepare(`
      INSERT INTO user_templates (id, name, language, file_name, sha256, docx_blob, topology_json, completeness_ok, sections_count, is_default, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(targetId, name, language, fileName, sha256, buf, topologyJson, completenessOk, sectionsCount, isDefault ? 1 : 0, now, now);
  }
  return getUserTemplateById(targetId, { includeBlob: false }, customDbPath);
}

export function listUserTemplates({ language = null, includeTopology = false } = {}, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const rows = language
    ? db.prepare('SELECT * FROM user_templates WHERE language = ? ORDER BY is_default DESC, updated_at DESC').all(language)
    : db.prepare('SELECT * FROM user_templates ORDER BY is_default DESC, updated_at DESC').all();
  return rows.map((r) => {
    const mapped = mapTemplateRow(r, false);
    if (!includeTopology) delete mapped.topology;
    return mapped;
  });
}

export function getUserTemplateById(id, { includeBlob = false } = {}, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const r = db.prepare('SELECT * FROM user_templates WHERE id = ?').get(id);
  return mapTemplateRow(r, includeBlob);
}

export function getDefaultUserTemplate(language = null, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const glbRow = db.prepare('SELECT policy_json FROM user_governance_policies WHERE id = ?').get('ugp_global_msds_standard');
  let globalAliases = null;
  if (glbRow?.policy_json) {
    try {
      globalAliases = JSON.parse(glbRow.policy_json)?.languageChannelAliases || null;
    } catch {}
  }
  const canonicalLang = language
    ? canonicalizeLocaleCode(language, { ...DEFAULT_LANGUAGE_CHANNEL_ALIASES, ...(globalAliases || {}) })
    : '';
  const r = canonicalLang
    ? db.prepare('SELECT * FROM user_templates WHERE LOWER(language) = ? ORDER BY is_default DESC, updated_at DESC LIMIT 1').get(canonicalLang)
    : db.prepare('SELECT * FROM user_templates ORDER BY is_default DESC, updated_at DESC LIMIT 1').get();
  return mapTemplateRow(r, false);
}

export function setDefaultUserTemplate(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  if (!db.prepare('SELECT id FROM user_templates WHERE id = ?').get(id)) {
    throw new Error(`未找到用户模板: ${id}`);
  }
  db.prepare('UPDATE user_templates SET is_default = 0').run();
  db.prepare('UPDATE user_templates SET is_default = 1, updated_at = ? WHERE id = ?').run(Date.now(), id);
  return getUserTemplateById(id, { includeBlob: false }, customDbPath);
}

export function deleteUserTemplate(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  db.prepare('DELETE FROM user_templates WHERE id = ?').run(id);
  return { deleted: true, id };
}

export function saveTempTopologyCache({
  templateSha256,
  schemaVersion,
  templateName = '',
  topology = null,
  effectiveTopology = null,
  ttlMs = 1000 * 60 * 60 * 24
} = {}, customDbPath = null) {
  if (!templateSha256 || !schemaVersion || !topology) {
    throw new Error('saveTempTopologyCache 需要 templateSha256、schemaVersion 与 topology');
  }
  const db = getUserConfigDb(customDbPath);
  const now = Date.now();
  const expiresAt = now + Math.max(1000, Number(ttlMs) || 86400000);
  const cacheKey = `${templateSha256}:${schemaVersion}`;
  const topoJson = JSON.stringify(topology);
  const effJson = JSON.stringify(effectiveTopology || {});
  db.prepare(`
    INSERT INTO topology_temp_cache (cache_key, template_sha256, schema_version, template_name, topology_json, effective_topology_json, created_at, expires_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(cache_key) DO UPDATE SET
      template_name = excluded.template_name,
      topology_json = excluded.topology_json,
      effective_topology_json = excluded.effective_topology_json,
      expires_at = excluded.expires_at
  `).run(cacheKey, templateSha256, schemaVersion, templateName, topoJson, effJson, now, expiresAt);
  return { cacheKey, templateSha256, schemaVersion, expiresAt };
}

export function getValidTempTopologyCache({
  templateSha256,
  schemaVersion
} = {}, customDbPath = null) {
  if (!templateSha256 || !schemaVersion) return null;
  const db = getUserConfigDb(customDbPath);
  const cacheKey = `${templateSha256}:${schemaVersion}`;
  const row = db.prepare('SELECT * FROM topology_temp_cache WHERE cache_key = ?').get(cacheKey);
  if (!row) return null;
  if (Number(row.expires_at || 0) <= Date.now()) {
    db.prepare('DELETE FROM topology_temp_cache WHERE cache_key = ?').run(cacheKey);
    return null;
  }
  try {
    return {
      cacheKey: row.cache_key,
      templateSha256: row.template_sha256,
      schemaVersion: row.schema_version,
      templateName: row.template_name,
      topology: JSON.parse(row.topology_json || '{}'),
      effectiveTopology: JSON.parse(row.effective_topology_json || '{}'),
      createdAt: row.created_at,
      expiresAt: row.expires_at
    };
  } catch (e) {
    console.warn('[user-config-db] invalid temp topology cache json:', e?.message || e);
    return null;
  }
}

export function promoteTempTopologyToUserTemplate({
  templateSha256,
  schemaVersion,
  id = null,
  name,
  language = 'zh',
  fileName = 'promoted-topology.docx',
  docxBuffer = null,
  isDefault = false
} = {}, customDbPath = null) {
  const cached = getValidTempTopologyCache({ templateSha256, schemaVersion }, customDbPath);
  if (!cached) {
    throw new Error(`未找到有效临时拓扑缓存 (${templateSha256}:${schemaVersion})，请先重新识别模板`);
  }
  return saveUserTemplate({
    id,
    name: name || cached.templateName || fileName,
    language,
    fileName,
    docxBuffer,
    topology: cached.topology,
    isDefault
  }, customDbPath);
}

// =========================================================================
// 2. User Presets (零硬编码用户主体/内容预设)
// =========================================================================

function mapPresetRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    entity: r.entity || '',
    language: r.language || 'zh',
    targetTemplateId: r.target_template_id || '',
    headerFooter: JSON.parse(r.header_footer_json || '{}'),
    fieldOverrides: JSON.parse(r.field_overrides_json || '{}'),
    enabled: Boolean(r.enabled),
    isDefault: Boolean(r.is_default),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export function saveUserPreset({
  id = null,
  name,
  entity = '',
  language = 'zh',
  targetTemplateId = '',
  headerFooter = {},
  fieldOverrides = {},
  enabled = true,
  isDefault = false
} = {}, customDbPath = null) {
  if (!name) throw new Error('预设 name 不能为空');
  const db = getUserConfigDb(customDbPath);
  const now = Date.now();
  const targetId = id || `up_${now}_${Math.random().toString(36).slice(2, 6)}`;
  if (isDefault) db.prepare('UPDATE user_presets SET is_default = 0').run();
  const existing = db.prepare('SELECT id FROM user_presets WHERE id = ?').get(targetId);
  if (existing) {
    db.prepare(`
      UPDATE user_presets
      SET name = ?, entity = ?, language = ?, target_template_id = ?, header_footer_json = ?, field_overrides_json = ?, enabled = ?, is_default = ?, updated_at = ?
      WHERE id = ?
    `).run(name, entity, language, targetTemplateId, JSON.stringify(headerFooter || {}), JSON.stringify(fieldOverrides || {}), enabled ? 1 : 0, isDefault ? 1 : 0, now, targetId);
  } else {
    db.prepare(`
      INSERT INTO user_presets (id, name, entity, language, target_template_id, header_footer_json, field_overrides_json, enabled, is_default, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(targetId, name, entity, language, targetTemplateId, JSON.stringify(headerFooter || {}), JSON.stringify(fieldOverrides || {}), enabled ? 1 : 0, isDefault ? 1 : 0, now, now);
  }
  return getUserPresetById(targetId, customDbPath);
}

export function listUserPresets({ enabledOnly = false, language = null } = {}, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  let sql = 'SELECT * FROM user_presets WHERE 1=1';
  const params = [];
  if (enabledOnly) { sql += ' AND enabled = 1'; }
  if (language) { sql += ' AND language = ?'; params.push(language); }
  sql += ' ORDER BY is_default DESC, updated_at DESC';
  return db.prepare(sql).all(...params).map(mapPresetRow);
}

export function getUserPresetById(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  return mapPresetRow(db.prepare('SELECT * FROM user_presets WHERE id = ?').get(id));
}

export function getDefaultUserPreset(language = null, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  let row;
  if (language) {
    row = db.prepare('SELECT * FROM user_presets WHERE enabled = 1 AND is_default = 1 AND UPPER(language) = UPPER(?) ORDER BY updated_at DESC LIMIT 1').get(language);
  }
  if (!row) {
    row = db.prepare('SELECT * FROM user_presets WHERE enabled = 1 AND is_default = 1 ORDER BY updated_at DESC LIMIT 1').get();
  }
  return mapPresetRow(row);
}

export function setDefaultUserPreset(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  if (!db.prepare('SELECT id FROM user_presets WHERE id = ?').get(id)) {
    throw new Error(`未找到用户预设: ${id}`);
  }
  db.prepare('UPDATE user_presets SET is_default = 0').run();
  db.prepare('UPDATE user_presets SET is_default = 1, updated_at = ? WHERE id = ?').run(Date.now(), id);
  return getUserPresetById(id, customDbPath);
}

export function deleteUserPreset(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  db.prepare('DELETE FROM user_presets WHERE id = ?').run(id);
  return { deleted: true, id };
}

// =========================================================================
// 3. User Naming Patterns (可复用产出物命名格式)
// =========================================================================

function mapNamingRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    name: r.name,
    pattern: r.pattern,
    description: r.description || '',
    isDefault: Boolean(r.is_default),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export function listUserNamingPatterns(customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  return db.prepare('SELECT * FROM user_naming_patterns ORDER BY is_default DESC, updated_at DESC').all().map(mapNamingRow);
}

export function getUserNamingPatternById(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  return mapNamingRow(db.prepare('SELECT * FROM user_naming_patterns WHERE id = ?').get(id));
}

export function saveUserNamingPattern({ id = null, name, pattern, description = '', isDefault = false } = {}, customDbPath = null) {
  if (!name || !pattern) throw new Error('命名格式预设的 name 和 pattern 不能为空');
  const db = getUserConfigDb(customDbPath);
  const now = Date.now();
  const targetId = id || `unp_${now}_${Math.random().toString(36).slice(2, 6)}`;
  if (isDefault) db.prepare('UPDATE user_naming_patterns SET is_default = 0').run();
  const existing = db.prepare('SELECT id FROM user_naming_patterns WHERE id = ?').get(targetId);
  if (existing) {
    db.prepare(`
      UPDATE user_naming_patterns SET name = ?, pattern = ?, description = ?, is_default = ?, updated_at = ?
      WHERE id = ?
    `).run(String(name), String(pattern), String(description || ''), isDefault ? 1 : 0, now, targetId);
  } else {
    db.prepare(`
      INSERT INTO user_naming_patterns (id, name, pattern, description, is_default, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(targetId, String(name), String(pattern), String(description || ''), isDefault ? 1 : 0, now, now);
  }
  return getUserNamingPatternById(targetId, customDbPath);
}

export function setDefaultUserNamingPattern(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  if (!db.prepare('SELECT id FROM user_naming_patterns WHERE id = ?').get(id)) {
    throw new Error(`未找到命名格式预设: ${id}`);
  }
  db.prepare('UPDATE user_naming_patterns SET is_default = 0').run();
  db.prepare('UPDATE user_naming_patterns SET is_default = 1, updated_at = ? WHERE id = ?').run(Date.now(), id);
  return getUserNamingPatternById(id, customDbPath);
}

export function deleteUserNamingPattern(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  if (id === 'default_standard') throw new Error('系统通用默认命名预设不可删除');
  db.prepare('DELETE FROM user_naming_patterns WHERE id = ?').run(id);
  return { deleted: true, id };
}

// =========================================================================
// 4. Context2 User Governance Layer (TM / Field Mappings / Policies)
// =========================================================================

function mapTmRow(r) {
  if (!r) return null;
  return {
    id: r.id,
    scopeType: r.scope_type || 'global',
    scopeId: r.scope_id || '',
    targetLang: r.target_lang || 'en',
    sourceText: r.source_text,
    targetText: r.target_text,
    origin: r.origin || 'user',
    priority: Number(r.priority ?? 100),
    enabled: Boolean(r.enabled),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export function listUserTranslationMemory({ scopeType = null, scopeId = null, targetLang = null, enabledOnly = false, db: customDb = null } = {}, customDbPath = null) {
  const db = customDb || getUserConfigDb(customDbPath);
  const clauses = [];
  const params = [];
  if (scopeType) { clauses.push('scope_type = ?'); params.push(String(scopeType)); }
  if (scopeId !== null && scopeId !== undefined) { clauses.push('scope_id = ?'); params.push(String(scopeId)); }
  if (targetLang) { clauses.push('LOWER(target_lang) = LOWER(?)'); params.push(String(targetLang)); }
  if (enabledOnly) { clauses.push('enabled = 1'); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`SELECT * FROM user_translation_memory ${where} ORDER BY priority DESC, updated_at DESC`).all(...params).map(mapTmRow);
}

export function saveUserTranslationMemory({
  id = null,
  scopeType = 'global',
  scopeId = '',
  targetLang = 'en',
  sourceText,
  targetText,
  origin = 'user',
  priority = 100,
  enabled = true
} = {}, customDbPath = null) {
  if (!sourceText || !targetText) throw new Error('sourceText 与 targetText 不能为空');
  const db = getUserConfigDb(customDbPath);
  const now = Date.now();
  const normSource = String(sourceText).replace(/\r\n/g, '\n').trim();
  const normTarget = String(targetText).replace(/\r\n/g, '\n').trim();
  const targetId = id || `utm_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const existing = db.prepare('SELECT id FROM user_translation_memory WHERE id = ?').get(targetId);
  if (existing) {
    db.prepare(`
      UPDATE user_translation_memory
      SET scope_type = ?, scope_id = ?, target_lang = ?, source_text = ?, target_text = ?,
          origin = ?, priority = ?, enabled = ?, updated_at = ?
      WHERE id = ?
    `).run(String(scopeType), String(scopeId || ''), String(targetLang || 'en'), normSource, normTarget, String(origin), Number(priority), enabled ? 1 : 0, now, targetId);
  } else {
    db.prepare(`
      INSERT INTO user_translation_memory (
        id, scope_type, scope_id, target_lang, source_text, target_text,
        origin, priority, enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(targetId, String(scopeType), String(scopeId || ''), String(targetLang || 'en'), normSource, normTarget, String(origin), Number(priority), enabled ? 1 : 0, now, now);
  }
  return mapTmRow(db.prepare('SELECT * FROM user_translation_memory WHERE id = ?').get(targetId));
}

export function deleteUserTranslationMemory(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const res = db.prepare('DELETE FROM user_translation_memory WHERE id = ?').run(id);
  return { deleted: res.changes > 0, id };
}

function mapFieldMappingRow(r) {
  if (!r) return null;
  let aliasKeys = [];
  let transformRule = {};
  try { aliasKeys = JSON.parse(r.alias_keys_json || '[]'); } catch (e) { console.warn('[user-config-db] invalid alias_keys_json:', e?.message || e); }
  try { transformRule = JSON.parse(r.transform_rule_json || '{}'); } catch (e) { console.warn('[user-config-db] invalid transform_rule_json:', e?.message || e); }
  return {
    id: r.id,
    scopeType: r.scope_type || 'global',
    scopeId: r.scope_id || '',
    sectionHint: r.section_hint || '',
    slotKey: r.slot_key,
    aliasKeys: Array.isArray(aliasKeys) ? aliasKeys : [],
    transformRule,
    enabled: Boolean(r.enabled),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export function listUserFieldMappings({ scopeType = null, scopeId = null, enabledOnly = false, db: customDb = null } = {}, customDbPath = null) {
  const db = customDb || getUserConfigDb(customDbPath);
  const clauses = [];
  const params = [];
  if (scopeType) { clauses.push('scope_type = ?'); params.push(String(scopeType)); }
  if (scopeId !== null && scopeId !== undefined) { clauses.push('scope_id = ?'); params.push(String(scopeId)); }
  if (enabledOnly) { clauses.push('enabled = 1'); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`SELECT * FROM user_field_mappings ${where} ORDER BY updated_at DESC`).all(...params).map(mapFieldMappingRow);
}

export function saveUserFieldMapping({
  id = null,
  scopeType = 'global',
  scopeId = '',
  sectionHint = '',
  slotKey,
  aliasKeys = [],
  transformRule = {},
  enabled = true
} = {}, customDbPath = null) {
  if (!slotKey) throw new Error('slotKey 不能为空');
  const db = getUserConfigDb(customDbPath);
  const now = Date.now();
  const targetId = id || `ufm_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const existing = db.prepare('SELECT id FROM user_field_mappings WHERE id = ?').get(targetId);
  if (existing) {
    db.prepare(`
      UPDATE user_field_mappings
      SET scope_type = ?, scope_id = ?, section_hint = ?, slot_key = ?,
          alias_keys_json = ?, transform_rule_json = ?, enabled = ?, updated_at = ?
      WHERE id = ?
    `).run(String(scopeType), String(scopeId || ''), String(sectionHint || ''), String(slotKey), JSON.stringify(aliasKeys || []), JSON.stringify(transformRule || {}), enabled ? 1 : 0, now, targetId);
  } else {
    db.prepare(`
      INSERT INTO user_field_mappings (
        id, scope_type, scope_id, section_hint, slot_key,
        alias_keys_json, transform_rule_json, enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(targetId, String(scopeType), String(scopeId || ''), String(sectionHint || ''), String(slotKey), JSON.stringify(aliasKeys || []), JSON.stringify(transformRule || {}), enabled ? 1 : 0, now, now);
  }
  return mapFieldMappingRow(db.prepare('SELECT * FROM user_field_mappings WHERE id = ?').get(targetId));
}

export function deleteUserFieldMapping(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const res = db.prepare('DELETE FROM user_field_mappings WHERE id = ?').run(id);
  return { deleted: res.changes > 0, id };
}

function mapPolicyRow(r) {
  if (!r) return null;
  let policy = {};
  try { policy = JSON.parse(r.policy_json || '{}'); } catch (e) { console.warn('[user-config-db] invalid mapPolicyRow json:', e?.message || e); }
  return {
    id: r.id,
    scopeType: r.scope_type || 'global',
    scopeId: r.scope_id || '',
    policy,
    isDefault: Boolean(r.is_default),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export function listUserGovernancePolicies({ scopeType = null, scopeId = null, db: customDb = null } = {}, customDbPath = null) {
  const db = customDb || getUserConfigDb(customDbPath);
  const clauses = [];
  const params = [];
  if (scopeType) { clauses.push('scope_type = ?'); params.push(String(scopeType)); }
  if (scopeId !== null && scopeId !== undefined) { clauses.push('scope_id = ?'); params.push(String(scopeId)); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`SELECT * FROM user_governance_policies ${where} ORDER BY is_default DESC, updated_at DESC`).all(...params).map(mapPolicyRow);
}

export function saveUserGovernancePolicy({
  id = null,
  scopeType = 'global',
  scopeId = '',
  policy = {},
  isDefault = false
} = {}, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const now = Date.now();
  const targetId = id || `ugp_${now}_${Math.random().toString(36).slice(2, 6)}`;
  if (isDefault) db.prepare('UPDATE user_governance_policies SET is_default = 0').run();
  const existing = db.prepare('SELECT id FROM user_governance_policies WHERE id = ?').get(targetId);
  if (existing) {
    db.prepare(`
      UPDATE user_governance_policies
      SET scope_type = ?, scope_id = ?, policy_json = ?, is_default = ?, updated_at = ?
      WHERE id = ?
    `).run(String(scopeType), String(scopeId || ''), JSON.stringify(policy || {}), isDefault ? 1 : 0, now, targetId);
  } else {
    db.prepare(`
      INSERT INTO user_governance_policies (
        id, scope_type, scope_id, policy_json, is_default, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(targetId, String(scopeType), String(scopeId || ''), JSON.stringify(policy || {}), isDefault ? 1 : 0, now, now);
  }
  return mapPolicyRow(db.prepare('SELECT * FROM user_governance_policies WHERE id = ?').get(targetId));
}

export function deleteUserGovernancePolicy(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const res = db.prepare('DELETE FROM user_governance_policies WHERE id = ?').run(id);
  return { deleted: res.changes > 0, id };
}

function mapLabelMappingRow(r) {
  if (!r) return null;
  let aliases = [];
  try { aliases = JSON.parse(r.aliases_json || '[]'); } catch (e) { console.warn('[user-config-db] invalid aliases_json:', e?.message || e); }
  return {
    id: r.id,
    scopeType: r.scope_type || 'global',
    scopeId: r.scope_id || '',
    sectionHint: r.section_hint || '',
    sourceLabel: r.source_label,
    aliases: Array.isArray(aliases) ? aliases : [],
    targetLabel: r.target_label,
    parentGroup: r.parent_group || '',
    targetRole: r.target_role || '',
    hierarchyLevel: r.hierarchy_level !== null && r.hierarchy_level !== undefined ? Number(r.hierarchy_level) : null,
    enabled: Boolean(r.enabled),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export function listUserLabelMappings({ scopeType = null, scopeId = null, sectionHint = null, enabledOnly = false, db: customDb = null } = {}, customDbPath = null) {
  const db = customDb || getUserConfigDb(customDbPath);
  const clauses = [];
  const params = [];
  if (scopeType) { clauses.push('scope_type = ?'); params.push(String(scopeType)); }
  if (scopeId !== null && scopeId !== undefined) { clauses.push('scope_id = ?'); params.push(String(scopeId)); }
  if (sectionHint !== null && sectionHint !== undefined && sectionHint !== '') { clauses.push('section_hint = ?'); params.push(String(sectionHint)); }
  if (enabledOnly) { clauses.push('enabled = 1'); }
  const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
  return db.prepare(`SELECT * FROM user_label_mappings ${where} ORDER BY updated_at DESC`).all(...params).map(mapLabelMappingRow);
}

export function saveUserLabelMapping({
  id = null,
  scopeType = 'global',
  scopeId = '',
  sectionHint = '',
  sourceLabel,
  aliases = [],
  targetLabel,
  parentGroup = '',
  targetRole = '',
  hierarchyLevel = null,
  enabled = true
} = {}, customDbPath = null) {
  if (!sourceLabel || !targetLabel) throw new Error('sourceLabel 与 targetLabel 不能为空');
  const db = getUserConfigDb(customDbPath);
  const now = Date.now();
  const targetId = id || `ulm_${now}_${Math.random().toString(36).slice(2, 6)}`;
  const existing = db.prepare('SELECT id FROM user_label_mappings WHERE id = ?').get(targetId);
  const lvl = hierarchyLevel !== null && hierarchyLevel !== undefined && hierarchyLevel !== '' ? Number(hierarchyLevel) : null;
  if (existing) {
    db.prepare(`
      UPDATE user_label_mappings
      SET scope_type = ?, scope_id = ?, section_hint = ?, source_label = ?,
          aliases_json = ?, target_label = ?, parent_group = ?, target_role = ?,
          hierarchy_level = ?, enabled = ?, updated_at = ?
      WHERE id = ?
    `).run(String(scopeType), String(scopeId || ''), String(sectionHint || ''), String(sourceLabel).trim(), JSON.stringify(aliases || []), String(targetLabel).trim(), String(parentGroup || '').trim(), String(targetRole || '').trim(), lvl, enabled ? 1 : 0, now, targetId);
  } else {
    db.prepare(`
      INSERT INTO user_label_mappings (
        id, scope_type, scope_id, section_hint, source_label, aliases_json,
        target_label, parent_group, target_role, hierarchy_level, enabled, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(targetId, String(scopeType), String(scopeId || ''), String(sectionHint || ''), String(sourceLabel).trim(), JSON.stringify(aliases || []), String(targetLabel).trim(), String(parentGroup || '').trim(), String(targetRole || '').trim(), lvl, enabled ? 1 : 0, now, now);
  }
  return mapLabelMappingRow(db.prepare('SELECT * FROM user_label_mappings WHERE id = ?').get(targetId));
}

export function deleteUserLabelMapping(id, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const res = db.prepare('DELETE FROM user_label_mappings WHERE id = ?').run(id);
  return { deleted: res.changes > 0, id };
}

/**
 * 按作用域优先级 (global < template < preset) 合并用户治理资产
 */
export function resolveUserGovernanceContext({ presetId = null, templateId = null, targetLang = 'en', readOnly = false } = {}, customDbPath = null) {
  const roDb = readOnly
    ? new DatabaseSync(path.resolve(customDbPath || DEFAULT_DB_PATH), { readOnly: true })
    : null;
  let tmRows;
  let mappingRows;
  let labelMappingRows;
  let policyRows;
  let classificationExamples;
  try {
    tmRows = listUserTranslationMemory({ targetLang, enabledOnly: true, db: roDb }, customDbPath);
    mappingRows = listUserFieldMappings({ enabledOnly: true, db: roDb }, customDbPath);
    labelMappingRows = listUserLabelMappings({ enabledOnly: true, db: roDb }, customDbPath);
    policyRows = listUserGovernancePolicies({ db: roDb }, customDbPath);
    classificationExamples = listUserClassificationExamples({ enabledOnly: true, db: roDb }, customDbPath);
  } finally {
    if (roDb) {
      try { roDb.close(); } catch (closeErr) { console.warn('[user-config-db] roDb close error:', closeErr?.message || closeErr); }
    }
  }

  const scopeRank = (row) => {
    if (row.scopeType === 'preset' && presetId && row.scopeId === presetId) return 4;
    if (row.scopeType === 'template' && templateId && row.scopeId === templateId) return 3;
    if (row.scopeType === 'language' && targetLang && row.scopeId === targetLang) return 2;
    if (row.scopeType === 'global') return 1;
    return 0;
  };

  const tmMap = {};
  for (const row of tmRows.filter((r) => scopeRank(r) > 0).sort((a, b) => scopeRank(a) - scopeRank(b) || a.priority - b.priority)) {
    tmMap[row.sourceText] = row.targetText;
  }

  const fieldMappings = mappingRows
    .filter((r) => scopeRank(r) > 0)
    .sort((a, b) => scopeRank(b) - scopeRank(a));

  const labelMappings = labelMappingRows
    .filter((r) => scopeRank(r) > 0)
    .sort((a, b) => scopeRank(b) - scopeRank(a));

  let mergedPolicy = {
    entitySlotMatchers: [
      { slot: 'COMPANY_NAME', field: 'companyName', fieldAliases: ['supplier_name', 'companyName', 'company', 'entity', 'name', 'name_zh', 'name_en'], patterns: ['供应商名称', 'Company\\s*name', 'Manufacturer', 'Name\\s*of\\s*supplier', '制造商'] },
      { slot: 'COMPANY_ADDRESS', field: 'address', fieldAliases: ['supplier_address', 'address', 'address_zh', 'address_en'], patterns: ['供应商地址', '地址', 'Address'] },
      { slot: 'EMERGENCY_TEL', field: 'emergencyPhone', fieldAliases: ['emergency_phone', 'emergencyPhone', 'emergency_tel', 'emergencyTel_zh', 'emergencyTel_en'], fallbackFromFields: ['tel'], patterns: ['应急电话', '应急咨询电话', 'Emergency\\s*telephone', 'Emergency\\s*phone'] },
      { slot: 'COMPANY_TEL', field: 'tel', fieldAliases: ['phone', 'tel', 'telephone'], patterns: ['电话', 'Telephone', 'Phone', '\\bTel\\b'] },
      { slot: 'COMPANY_FAX', field: 'fax', fieldAliases: ['fax'], patterns: ['传真', 'Fax'] }
    ],
    mediaSlotRules: [
      { slot: 'GHS_PICTOGRAM', pattern: '\\[(?:象形图|Pictogram|GHS\\s*Pictogram)\\]' }
    ],
    fontMetrics: {
      sansFontPattern: '\\b(?:arial|helvetica|calibri|segoe|roboto|noto\\s*sans|inter|tahoma|verdana|sans)\\b',
      serifDigitRatio: 0.50,
      serifDotRatio: 0.25,
      sansDigitRatio: 0.556,
      sansDotRatio: 0.278
    },
    preserveFontSizeRoles: ['SECTION_HEADER'],
    roleAlignDefaults: { TABLE_HEADER: 'center', DATA_ROW: 'center' },
    roleAuditRules: {
      SECTION_HEADER: { isBannerHeader: true, lockHeaderVAlignCenter: true, keepNextInvariant: true },
      TABLE_HEADER: { lockGridCenter: true },
      DATA_ROW: { lockGridCenter: true },
      SEQUENCED_LABEL: { kvVAlignToCenter: true, keepSeqSeparator: true },
      CHILD_LABEL: { kvVAlignToCenter: true },
      SUB_LABEL: { kvVAlignToCenter: true },
      VALUE: { kvVAlignToCenter: true, delegatedRowHeight: true },
      VALUE_LINE: { delegatedRowHeight: true }
    },
    emptyPlaceholder: '—',
    roleAliases: {
      COMPONENT_ROW: 'DATA_ROW',
      OEL_ROW: 'DATA_ROW',
      MULTI_COL_DATA: 'DATA_ROW',
      MIGRATED_TO_S2: 'MIGRATED'
    },
    excludedRenderRoles: ['MIGRATED', 'MIGRATED_TO_S2'],
    languageFieldSuffixes: {
      zh: 'Cn',
      cn: 'Cn',
      'zh-cn': 'Cn',
      en: 'En',
      de: 'De',
      ja: 'Ja',
      fr: 'Fr'
    },
    scriptConstraints: {
      en: { disallowedCharsPattern: '[\\u4e00-\\u9fff]' },
      de: { disallowedCharsPattern: '[\\u4e00-\\u9fff]' },
      fr: { disallowedCharsPattern: '[\\u4e00-\\u9fff]' }
    },
    languageChannelAliases: { ...DEFAULT_LANGUAGE_CHANNEL_ALIASES },
    localSlotPolicy: {
      synthesizeLocalNameWhenMissing: true,
      localNameAnchorPattern: '^(?:1\\.2\\s*)?(?:中文名称|产品中文名称|本地品名)[：:]?$',
      existingSlotPatterns: ['1\\.2\\s*中文名称', '中文名称', 'Chinese\\s*name'],
      afterAnchorPatterns: ['1\\.1\\s*产品名称', '产品名称', 'Product\\s*name'],
      fallbackCategoryPatterns: ['化学品分类', '物料分类', 'Chemical\\s*category'],
      targetSlotRole: 'SUB_LABEL',
      targetLabelByChannel: {
        zh: '中文名称：',
        en: 'Product Chinese name:'
      },
      channelValueKeys: { zh: ['valueCn', 'valueZh'], en: ['valueEn'] },
      channelOutputAliases: { zh: ['Cn'], en: ['En'] },
      presetValueKeysByChannel: { zh: ['productNameCn', 'nameCn'], en: ['productNameEn', 'nameEn'] }
    },
    noTerminalPunctuationPatterns: [
      '[°º℃℉]\\s*[A-Za-z]?[)）]?$',
      '[⁰¹²³⁴⁵⁶⁷⁸⁹]+$'
    ],
    multiColDataRoles: ['DATA_ROW', 'MULTI_COL_DATA', 'COMPONENT_ROW', 'OEL_ROW'],
    multiColRoleClassifier: {
      componentPattern: '\\b\\d{2,7}-\\d{2}-\\d\\b',
      componentRole: 'COMPONENT_ROW',
      defaultDataRole: 'MULTI_COL_DATA',
      dataRowPatterns: [
        '\\b\\d{2,7}-\\d{2}-\\d\\b',
        '^(?:CAS|TWA|STEL|TLV|PEL|OEL|LD50|LC50)\\b',
        '(?:^|\\s)[<>≤≥~～]?\\d+(?:\\.\\d+)?\\s*%'
      ]
    },
    structuralAuditPolicy: {
      dominantSequencedRatio: 0.7,
      minSequencedRetentionRatio: 0.5,
      minSequencedRowCount: 3
    },
    sourceLanguagePolicy: {
      latinToCjkRatio: 4,
      minLatinChars: 40,
      maxCjkResidue: 20,
      minKanaChars: 2,
      scriptLanguageHints: [
        { lang: 'de', pattern: '[äöüßÄÖÜ]', minMatches: 2 },
        { lang: 'fr', pattern: '[àâæçéèêëîïôœùûüÿÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ]', minMatches: 2 }
      ]
    },
    outlinePolicyDefaults: {
      subLabelAlignWithParentTextStart: true,
      fullWidthAlign: 'left',
      seqSeparator: '\t',
      foldRedundantChildLabel: true,
      foldSingleValueGroup: true,
      maxSingleValueFoldChars: 60,
      splitSemicolonEnumThreshold: 2,
      codedStatementPatterns: ['^(?:[PH]|EUH)\\d{3}[^\\n]*$'],
      kvColonByLang: { zh: '：', ja: '：', default: ':' },
      kvValueSeparatorByLang: { zh: '', default: ' ' }
    },
    headerFooterSchema: {
      dateSlot: {
        dateFormats: {
          zh: '{YYYY}年{MM}月{DD}日',
          en: '{YYYY}-{MM}-{DD}',
          default: '{YYYY}-{MM}-{DD}'
        }
      }
    }
  };
  const mergeNamedPolicyRules = (baseArr, nextArr) => {
    if (!Array.isArray(nextArr)) return Array.isArray(baseArr) ? baseArr : undefined;
    if (nextArr.length === 0) return [];
    const merged = Array.isArray(baseArr) ? baseArr.map((r) => ({ ...r })) : [];
    for (const rule of nextArr) {
      if (!rule || typeof rule !== 'object') continue;
      const rid = String(rule.id || '').trim();
      if (!rid) {
        merged.push({ ...rule });
        continue;
      }
      const existingIdx = merged.findIndex((r) => String(r?.id || '').trim() === rid);
      if (existingIdx >= 0) {
        merged[existingIdx] = { ...merged[existingIdx], ...rule };
      } else {
        merged.push({ ...rule });
      }
    }
    return merged;
  };
  for (const row of policyRows.filter((r) => scopeRank(r) > 0).sort((a, b) => scopeRank(a) - scopeRank(b))) {
    const nextPol = row.policy || {};
    const mergedFoldRules = (mergedPolicy.unmatchedChildFoldRules !== undefined || nextPol.unmatchedChildFoldRules !== undefined)
      ? mergeNamedPolicyRules(mergedPolicy.unmatchedChildFoldRules, nextPol.unmatchedChildFoldRules)
      : undefined;
    const mergedFormulaRules = (mergedPolicy.formulaSuperSubRules !== undefined || nextPol.formulaSuperSubRules !== undefined)
      ? mergeNamedPolicyRules(mergedPolicy.formulaSuperSubRules, nextPol.formulaSuperSubRules)
      : undefined;
    const mergedHfRules = (mergedPolicy.headerFooterLayoutPolicy?.rules !== undefined || nextPol.headerFooterLayoutPolicy?.rules !== undefined)
      ? mergeNamedPolicyRules(mergedPolicy.headerFooterLayoutPolicy?.rules, nextPol.headerFooterLayoutPolicy?.rules)
      : undefined;
    const mergedPatternTranslationRules = (mergedPolicy.patternTranslationRules !== undefined || nextPol.patternTranslationRules !== undefined)
      ? mergeNamedPolicyRules(mergedPolicy.patternTranslationRules, nextPol.patternTranslationRules)
      : undefined;
    mergedPolicy = {
      ...mergedPolicy,
      ...nextPol,
      ...(mergedFoldRules !== undefined ? { unmatchedChildFoldRules: mergedFoldRules } : {}),
      ...(mergedFormulaRules !== undefined ? { formulaSuperSubRules: mergedFormulaRules } : {}),
      ...(mergedPatternTranslationRules !== undefined ? { patternTranslationRules: mergedPatternTranslationRules } : {}),
      ...(mergedPolicy.headerFooterLayoutPolicy || nextPol.headerFooterLayoutPolicy
        ? {
            headerFooterLayoutPolicy: {
              ...(mergedPolicy.headerFooterLayoutPolicy || {}),
              ...(nextPol.headerFooterLayoutPolicy || {}),
              ...(mergedHfRules !== undefined ? { rules: mergedHfRules } : {})
            }
          }
        : {}),
      ...(mergedPolicy.identitySlotPolicies || nextPol.identitySlotPolicies
        ? { identitySlotPolicies: { ...(mergedPolicy.identitySlotPolicies || {}), ...(nextPol.identitySlotPolicies || {}) } }
        : {}),
      ...(mergedPolicy.typographyFallbacks || nextPol.typographyFallbacks
        ? { typographyFallbacks: { ...(mergedPolicy.typographyFallbacks || {}), ...(nextPol.typographyFallbacks || {}) } }
        : {}),
      ...(mergedPolicy.outlineAlignment || nextPol.outlineAlignment
        ? { outlineAlignment: { ...(mergedPolicy.outlineAlignment || {}), ...(nextPol.outlineAlignment || {}) } }
        : {}),
      ...(mergedPolicy.conflictResolutions || nextPol.conflictResolutions
        ? { conflictResolutions: { ...(mergedPolicy.conflictResolutions || {}), ...(nextPol.conflictResolutions || {}) } }
        : {}),
      ...(mergedPolicy.languageFieldSuffixes || nextPol.languageFieldSuffixes
        ? { languageFieldSuffixes: { ...(mergedPolicy.languageFieldSuffixes || {}), ...(nextPol.languageFieldSuffixes || {}) } }
        : {}),
      ...(mergedPolicy.languageChannelAliases || nextPol.languageChannelAliases
        ? { languageChannelAliases: { ...(mergedPolicy.languageChannelAliases || {}), ...(nextPol.languageChannelAliases || {}) } }
        : {}),
      ...(mergedPolicy.localSlotPolicy || nextPol.localSlotPolicy
        ? {
            localSlotPolicy: {
              ...(mergedPolicy.localSlotPolicy || {}),
              ...(nextPol.localSlotPolicy || {}),
              targetLabelByChannel: {
                ...(mergedPolicy.localSlotPolicy?.targetLabelByChannel || {}),
                ...(nextPol.localSlotPolicy?.targetLabelByChannel || {})
              }
            }
          }
        : {}),
      ...(mergedPolicy.scriptConstraints || nextPol.scriptConstraints
        ? { scriptConstraints: { ...(mergedPolicy.scriptConstraints || {}), ...(nextPol.scriptConstraints || {}) } }
        : {}),
      ...(mergedPolicy.namingLangLabels || nextPol.namingLangLabels
        ? { namingLangLabels: { ...(mergedPolicy.namingLangLabels || {}), ...(nextPol.namingLangLabels || {}) } }
        : {}),
      ...(mergedPolicy.roleAliases || nextPol.roleAliases
        ? { roleAliases: { ...(mergedPolicy.roleAliases || {}), ...(nextPol.roleAliases || {}) } }
        : {}),
      ...(mergedPolicy.outlinePolicyDefaults || nextPol.outlinePolicyDefaults
        ? { outlinePolicyDefaults: { ...(mergedPolicy.outlinePolicyDefaults || {}), ...(nextPol.outlinePolicyDefaults || {}) } }
        : {}),
      ...(mergedPolicy.sourceLanguagePolicy || nextPol.sourceLanguagePolicy
        ? { sourceLanguagePolicy: { ...(mergedPolicy.sourceLanguagePolicy || {}), ...(nextPol.sourceLanguagePolicy || {}) } }
        : {}),
      ...(mergedPolicy.multiColRoleClassifier || nextPol.multiColRoleClassifier
        ? { multiColRoleClassifier: { ...(mergedPolicy.multiColRoleClassifier || {}), ...(nextPol.multiColRoleClassifier || {}) } }
        : {}),
      ...(mergedPolicy.structuralAuditPolicy || nextPol.structuralAuditPolicy
        ? { structuralAuditPolicy: { ...(mergedPolicy.structuralAuditPolicy || {}), ...(nextPol.structuralAuditPolicy || {}) } }
        : {}),
      ...(mergedPolicy.headerFooterSchema || nextPol.headerFooterSchema
        ? {
            headerFooterSchema: {
              ...(mergedPolicy.headerFooterSchema || {}),
              ...(nextPol.headerFooterSchema || {}),
              dateSlot: {
                ...(mergedPolicy.headerFooterSchema?.dateSlot || {}),
                ...(nextPol.headerFooterSchema?.dateSlot || {}),
                dateFormats: {
                  ...(mergedPolicy.headerFooterSchema?.dateSlot?.dateFormats || {}),
                  ...(nextPol.headerFooterSchema?.dateSlot?.dateFormats || {})
                }
              }
            }
          }
        : {})
    };
  }

  return { tmMap, fieldMappings, labelMappings, policy: mergedPolicy, classificationExamples };
}

// =========================================================================
// 7. User Error Logs (全阶段错误诊断日志持久化与检索)
// =========================================================================

function mapErrorLogRow(r) {
  if (!r) return null;
  let diagnostics = [];
  try { diagnostics = JSON.parse(r.diagnostics_json || '[]'); } catch { diagnostics = []; }
  return {
    id: r.id,
    docId: r.doc_id,
    stage: r.stage || '',
    primaryCode: r.primary_code || '',
    errorCount: Number(r.error_count || 1),
    summary: r.summary || '',
    diagnostics,
    logText: r.log_text || '',
    logPath: r.log_path || '',
    sourcePath: r.source_path || '',
    executionMode: r.execution_mode || 'local',
    createdAt: r.created_at,
    createdAtIso: new Date(Number(r.created_at || 0)).toISOString()
  };
}

export function saveUserErrorLog(entry = {}, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const now = Number(entry.createdAt || Date.now());
  const id = entry.id || `err_${now}_${crypto.randomBytes(3).toString('hex')}`;
  const diagnostics = Array.isArray(entry.diagnostics) ? entry.diagnostics : [];
  db.prepare(`
    INSERT INTO user_error_logs (
      id, doc_id, stage, primary_code, error_count, summary,
      diagnostics_json, log_text, log_path, source_path, execution_mode, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    String(entry.docId || 'DOCUMENT'),
    String(entry.stage || ''),
    String(entry.primaryCode || 'PIPELINE_ERROR'),
    Number(entry.errorCount ?? (diagnostics.length || 1)),
    String(entry.summary || ''),
    JSON.stringify(diagnostics),
    String(entry.logText || ''),
    String(entry.logPath || ''),
    String(entry.sourcePath || ''),
    String(entry.executionMode || 'local'),
    now
  );
  return getUserErrorLogById(id, customDbPath);
}

export function getUserErrorLogById(id, customDbPath = null) {
  if (!id) return null;
  const db = getUserConfigDb(customDbPath);
  const row = db.prepare('SELECT * FROM user_error_logs WHERE id = ?').get(id);
  return mapErrorLogRow(row);
}

export function listUserErrorLogs({ docId = null, limit = 50, sinceMs = null } = {}, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const clauses = [];
  const params = [];
  if (docId) {
    clauses.push('doc_id = ?');
    params.push(String(docId));
  }
  if (Number.isFinite(Number(sinceMs)) && Number(sinceMs) > 0) {
    clauses.push('created_at >= ?');
    params.push(Number(sinceMs));
  }
  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const safeLimit = Math.max(1, Math.min(200, Number(limit) || 50));
  const rows = db.prepare(`SELECT * FROM user_error_logs ${whereSql} ORDER BY created_at DESC LIMIT ?`).all(...params, safeLimit);
  return rows.map(mapErrorLogRow);
}

// =========================================================================
// 8. User Classification Examples (L1 治乱正反例策略库)
// =========================================================================

function mapClassificationExampleRow(r) {
  if (!r) return null;
  let badInput = [];
  let goodOutput = [];
  try { badInput = JSON.parse(r.bad_input_json || '[]'); } catch { badInput = []; }
  try { goodOutput = JSON.parse(r.good_output_json || '[]'); } catch { goodOutput = []; }
  return {
    id: r.id,
    category: r.category,
    sectionHint: r.section_hint || '',
    title: r.title,
    badInput,
    goodOutput,
    ruleExplanation: r.rule_explanation || '',
    enabled: Boolean(r.enabled),
    priority: Number(r.priority || 100),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

export function listUserClassificationExamples({ category = null, sectionHint = null, enabledOnly = true, db: customDb = null } = {}, customDbPath = null) {
  const db = customDb || getUserConfigDb(customDbPath);
  const clauses = [];
  const params = [];
  if (enabledOnly) {
    clauses.push('enabled = 1');
  }
  if (category) {
    clauses.push('category = ?');
    params.push(String(category));
  }
  if (sectionHint) {
    clauses.push('(section_hint = ? OR section_hint = ? OR section_hint = ?)');
    params.push(String(sectionHint), 'any', '');
  }
  const whereSql = clauses.length > 0 ? `WHERE ${clauses.join(' AND ')}` : '';
  const rows = db.prepare(`SELECT * FROM user_classification_examples ${whereSql} ORDER BY priority ASC, created_at ASC`).all(...params);
  return rows.map(mapClassificationExampleRow);
}

export function upsertUserClassificationExample(entry = {}, customDbPath = null) {
  const db = getUserConfigDb(customDbPath);
  const now = Date.now();
  const id = entry.id || `ex_${now}_${crypto.randomBytes(3).toString('hex')}`;
  const existing = db.prepare('SELECT id FROM user_classification_examples WHERE id = ?').get(id);
  const badJson = JSON.stringify(entry.badInput || []);
  const goodJson = JSON.stringify(entry.goodOutput || []);
  if (existing) {
    db.prepare(`
      UPDATE user_classification_examples
      SET category = ?, section_hint = ?, title = ?, bad_input_json = ?, good_output_json = ?,
          rule_explanation = ?, enabled = ?, priority = ?, updated_at = ?
      WHERE id = ?
    `).run(
      String(entry.category || 'general'),
      String(entry.sectionHint || 'any'),
      String(entry.title || id),
      badJson,
      goodJson,
      String(entry.ruleExplanation || ''),
      entry.enabled === false ? 0 : 1,
      Number(entry.priority ?? 100),
      now,
      id
    );
  } else {
    db.prepare(`
      INSERT INTO user_classification_examples (
        id, category, section_hint, title, bad_input_json, good_output_json, rule_explanation, enabled, priority, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      String(entry.category || 'general'),
      String(entry.sectionHint || 'any'),
      String(entry.title || id),
      badJson,
      goodJson,
      String(entry.ruleExplanation || ''),
      entry.enabled === false ? 0 : 1,
      Number(entry.priority ?? 100),
      now,
      now
    );
  }
  return mapClassificationExampleRow(db.prepare('SELECT * FROM user_classification_examples WHERE id = ?').get(id));
}
