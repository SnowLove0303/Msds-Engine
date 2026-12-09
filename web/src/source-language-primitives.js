/**
 * L2 纯通用源语种识别、双向翻译索引与多列并行拆行原语 (source-language-primitives.js)
 *
 * 严格遵循 L0/L2 架构红线：
 * - 零业务词、零产品型号、零章节号、零 DB/FS 直连；
 * - 仅依赖 Unicode 字符集几何分布（CJK vs Latin）与矩阵行对齐不变量。
 */

const CJK_RE = /[\u4e00-\u9fff]/g;
const KANA_RE = /[\u3040-\u30ff]/g;
const LATIN_RE = /[A-Za-z\u00C0-\u024F]/g;
const HAS_CJK_RE = /[\u4e00-\u9fff]/;

export function countScriptChars(text) {
  const s = String(text || '');
  const cjkCount = (s.match(CJK_RE) || []).length;
  const kanaCount = (s.match(KANA_RE) || []).length;
  const latinCount = (s.match(LATIN_RE) || []).length;
  return { cjkCount, kanaCount, latinCount };
}

/**
 * 基于纯 Unicode 字符集分布及可配置 L1 阈值自动探测源文档主语种 ('zh' | 'en' | 'ja')。
 */
export function detectDocumentSourceLanguage(context1, options = {}) {
  if (!context1 || typeof context1 !== 'object') return options.defaultLanguage || 'zh';
  const explicitLang = options.explicitLanguage || options.documentLanguage || context1.explicitLanguage || context1.documentLanguage;
  if (explicitLang) return String(explicitLang).trim().toLowerCase();
  const pol = options.languageDetectionPolicy || {};
  const minKana = Number(pol.minKanaChars ?? 2);
  const latinRatio = Number(pol.latinToCjkRatio ?? 4);
  const maxCjkResidue = Number(pol.maxCjkResidue ?? 20);
  const minLatinWithResidue = Number(pol.minLatinChars ?? 40);
  const rawHints = Array.isArray(pol.scriptLanguageHints) ? pol.scriptLanguageHints : [];
  const compiledHints = rawHints
    .filter((h) => h && h.lang && h.pattern)
    .map((h) => {
      let re;
      try {
        re = new RegExp(String(h.pattern), 'g');
      } catch (reErr) {
        throw new Error(`[INVALID_LANGUAGE_PATTERN] 无效的 scriptLanguageHints 正则 "${h.pattern}": ${reErr?.message || reErr}`);
      }
      return { lang: String(h.lang).trim().toLowerCase(), re, minMatches: Math.max(1, Number(h.minMatches ?? 1)), matches: 0 };
    });

  let totalCjk = 0;
  let totalKana = 0;
  let totalLatin = 0;
  const accumulateText = (text) => {
    const c = countScriptChars(text);
    totalCjk += c.cjkCount;
    totalKana += c.kanaCount;
    totalLatin += c.latinCount;
    for (const h of compiledHints) {
      const m = String(text || '').match(h.re);
      if (m) h.matches += m.length;
    }
  };
  const sections = context1.sections && typeof context1.sections === 'object' ? context1.sections : {};
  for (const sec of Object.values(sections)) {
    if (!sec || typeof sec !== 'object') continue;
    if (sec.title) accumulateText(sec.title);
    for (const row of (Array.isArray(sec.rows) ? sec.rows : [])) {
      for (const cell of (Array.isArray(row?.cells) ? row.cells : [])) {
        if (cell?.text) accumulateText(cell.text);
      }
    }
  }
  if (!options.binaryZhEnOnly && totalKana >= minKana) {
    return 'ja';
  }
  const isLatinDominant = (totalCjk === 0 && totalLatin > 0)
    || (totalLatin >= minLatinWithResidue && totalCjk < maxCjkResidue && totalLatin > totalCjk * latinRatio);
  if (isLatinDominant) {
    for (const h of compiledHints) {
      if (h.matches >= h.minMatches) return h.lang;
    }
    return 'en';
  }
  return options.defaultLanguage || 'zh';
}

export function normalizeBilingualLookupKey(text) {
  return String(text || '')
    .replace(/\r\n?/g, '\n')
    .replace(/^\s*\d+(?:\.\d+)*[\s\t.]*/, '')
    .replace(/[：:；;]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

/**
 * 从现有 CN -> EN 词典、用户 TM 与 L1 标签映射动态构建反向 EN -> CN 查找索引。
 * 仅收录目标侧含有效 CJK 字符的词条，避免英文对英文污染。
 */
export function buildReverseTranslationMap({
  userTmMap = null,
  domainPackMap = null,
  chemicalDict = null,
  standardLabelsEn = null,
  standardSectionTitlesEn = null,
  labelMappings = []
} = {}) {
  const exactMap = new Map();
  const normMap = new Map();

  const registerPair = (enKey, cnVal) => {
    const enTrim = String(enKey || '').replace(/\r\n?/g, '\n').trim();
    const cnTrim = String(cnVal || '').replace(/\r\n?/g, '\n').trim();
    if (!enTrim || !cnTrim || !HAS_CJK_RE.test(cnTrim) || HAS_CJK_RE.test(enTrim)) return;
    if (!exactMap.has(enTrim)) exactMap.set(enTrim, cnTrim);
    const nk = normalizeBilingualLookupKey(enTrim);
    if (nk && !normMap.has(nk)) normMap.set(nk, cnTrim);
  };

  // 1. 用户级 L1 TM 优先（支持正向 en->cn 或反向 cn->en）
  if (userTmMap && typeof userTmMap === 'object') {
    for (const [k, v] of Object.entries(userTmMap)) {
      if (typeof v !== 'string') continue;
      if (HAS_CJK_RE.test(v) && !HAS_CJK_RE.test(k)) {
        registerPair(k, v);
      } else if (HAS_CJK_RE.test(k) && !HAS_CJK_RE.test(v)) {
        registerPair(v, k);
      }
    }
  }

  // 2. L1 labelMappings（英文别名 -> 标准中文标签）
  if (Array.isArray(labelMappings)) {
    for (const m of labelMappings) {
      if (!m || m.enabled === false) continue;
      const cnTarget = String(m.targetLabel || m.sourceLabel || '').trim();
      if (!HAS_CJK_RE.test(cnTarget)) continue;
      const cands = [m.sourceLabel, ...(Array.isArray(m.aliases) ? m.aliases : [])];
      for (const alias of cands) {
        if (alias && !HAS_CJK_RE.test(alias)) {
          registerPair(alias, cnTarget);
        }
      }
    }
  }

  // 3. 标准标签/化学词典/领域 TM 反向索引
  for (const dict of [standardLabelsEn, chemicalDict, domainPackMap]) {
    if (!dict || typeof dict !== 'object') continue;
    for (const [cnK, enV] of Object.entries(dict)) {
      if (typeof enV !== 'string') continue;
      registerPair(enV, cnK);
    }
  }

  // 4. 标准章节标题（仅当外部同时提供中英映射时通过上层注入；此处仅保留扩展槽位）
  if (standardSectionTitlesEn && typeof standardSectionTitlesEn === 'object') {
    for (const [k, v] of Object.entries(standardSectionTitlesEn)) {
      if (typeof v === 'string' && HAS_CJK_RE.test(k)) {
        registerPair(v, k);
      }
    }
  }

  return { exactMap, normMap };
}

/**
 * 反向 EN -> CN 优先级翻译解析器（运行时 translations.json > 反向 L1/TM 索引）
 */
export function resolveReverseChineseTranslation({
  sourceText,
  keyHint = null,
  runtimeTranslations = null,
  reverseMap = null,
  fallbackCn = ''
} = {}) {
  const raw = String(sourceText || '').replace(/\r\n?/g, '\n').trim();
  if (!raw) return { text: '', source: 'empty', status: 'RESOLVED' };
  if (HAS_CJK_RE.test(raw)) return { text: raw, source: 'already_zh', status: 'RESOLVED' };

  const rt = runtimeTranslations && typeof runtimeTranslations === 'object' ? runtimeTranslations : null;
  if (rt) {
    const byKey = keyHint && rt.byKey && typeof rt.byKey === 'object' ? rt.byKey[keyHint] : null;
    if (typeof byKey === 'string' && byKey.trim()) {
      return { text: byKey.trim(), source: 'runtime_byKey', status: 'RESOLVED' };
    }
    if (typeof rt[raw] === 'string' && rt[raw].trim()) {
      return { text: rt[raw].trim(), source: 'runtime_exact', status: 'RESOLVED' };
    }
    const colonAscii = raw.replace(/：/g, ':');
    if (colonAscii !== raw && typeof rt[colonAscii] === 'string' && rt[colonAscii].trim()) {
      return { text: rt[colonAscii].trim(), source: 'runtime_colon_norm', status: 'RESOLVED' };
    }
    const colonFull = raw.replace(/:/g, '：');
    if (colonFull !== raw && typeof rt[colonFull] === 'string' && rt[colonFull].trim()) {
      return { text: rt[colonFull].trim(), source: 'runtime_colon_full', status: 'RESOLVED' };
    }
    const strippedRaw = raw.replace(/[：:]+$/, '').trim();
    if (strippedRaw && typeof rt[strippedRaw] === 'string' && rt[strippedRaw].trim()) {
      const hasTrailingColon = /[：:]$/.test(raw);
      const val = rt[strippedRaw].trim();
      return {
        text: hasTrailingColon && !/[：:]$/.test(val) ? `${val}：` : val,
        source: 'runtime_stripped',
        status: 'RESOLVED'
      };
    }
  }

  if (reverseMap) {
    if (reverseMap.exactMap?.has(raw)) {
      return { text: reverseMap.exactMap.get(raw), source: 'reverse_exact', status: 'RESOLVED' };
    }
    const nk = normalizeBilingualLookupKey(raw);
    if (nk && reverseMap.normMap?.has(nk)) {
      const base = reverseMap.normMap.get(nk);
      const seqM = raw.match(/^(\d+\.\d+)(?!\d)/);
      const hasTrailingColon = /[：:]$/.test(raw);
      let out = base;
      if (seqM && !/^\d+\.\d+/.test(out)) out = `${seqM[1]} ${out}`;
      if (hasTrailingColon && !/[：:]$/.test(out)) out = `${out}：`;
      return { text: out, source: 'reverse_norm', status: 'RESOLVED' };
    }
  }

  const fb = String(fallbackCn || '').trim();
  if (fb && HAS_CJK_RE.test(fb)) {
    return { text: fb, source: 'fallback', status: 'RESOLVED' };
  }
  return { text: raw, source: 'untranslated', status: 'PENDING_TRANSLATION' };
}

/**
 * 纯结构判别：英文字符串是否包含需要译为中文的自然语言词（排除纯数值、CAS 号、物理单位、型号编码与标准号代码）
 */
export function isTranslatableProseForReverseZh(text, { unitTokens = null, nonTranslatablePatterns = null } = {}) {
  const raw = String(text || '').trim();
  if (!raw || raw === '—' || HAS_CJK_RE.test(raw)) return false;

  let stripped = raw
    // 1. 剥离含复合量纲符号的结构化“数值 + 符号量纲”（如 50-4000 mPa.s、12 kg/m3），绝不误吞 days/eyes 等常规英文单词
    .replace(/\b\d+(?:[.,\-–—±]\d+)*\s*(?:[a-zA-Z]+(?:[·./\u00B7][a-zA-Z0-9³²¹]+)+|%)\b/g, ' ')
    // 2a. 剥离连字符/下划线编目码（如 PA-4300F, ISO-9001）
    .replace(/\b[A-Z]{1,6}(?:\/[A-Z]{1,4})?[-_]+\d[\w.,\-/]*\b/g, ' ')
    // 2b. 剥离空格分隔的多段标准号（如 EN 374-3, ISO 9001-2015, GB/T 16483-2008），绝不误吞 "CLASS 3"/"PART 2"/"SECTION 2"
    .replace(/\b[A-Z]{1,6}(?:\/[A-Z]{1,4})?\s+\d+(?:[-./]\d+)+[\w\-/]*\b/g, ' ')
    .replace(/\b[A-Za-z]+\d+[A-Za-z0-9.\-]*\b/g, ' ')
    .replace(/\b\d+[A-Za-z]+\b/g, ' ');

  if (Array.isArray(unitTokens) && unitTokens.length > 0) {
    const esc = unitTokens.map((u) => String(u).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
    stripped = stripped.replace(new RegExp(`\\b\\d+(?:[.,\\-–—±]\\d+)*\\s*(?:${esc})\\b`, 'gi'), ' ');
  }
  if (Array.isArray(nonTranslatablePatterns)) {
    for (const pat of nonTranslatablePatterns) {
      if (!pat) continue;
      let patRe;
      try {
        patRe = new RegExp(String(pat), 'gi');
      } catch (patErr) {
        throw new Error(`[INVALID_LANGUAGE_PATTERN] 无效的 nonTranslatablePatterns 正则 "${pat}": ${patErr?.message || patErr}`);
      }
      stripped = stripped.replace(patRe, ' ');
    }
  }

  stripped = stripped
    .replace(/[\d\s.,;:：；+\-–—/<>≤≥±~～%°℃()（）\[\]|'"`]+/g, ' ')
    .trim();

  return /[A-Za-z\u00C0-\u024F]{2,}/.test(stripped);
}

/**
 * 纯结构矩阵原语：将 >=3 列单元格中“换行行数完全对齐”的堆叠行无损拆分为 N 条原子行。
 * 边界护栏：若多列换行行数不一致（如左列 3 行、中列 2 行），不盲猜对齐，原样返回单行交由 Agent 裁决。
 */
export function splitParallelMultilineCells(cells = []) {
  if (!Array.isArray(cells) || cells.length < 3) return [cells];
  const splitCols = cells.map((c) =>
    String(c ?? '')
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean)
  );
  const multiCounts = splitCols.map((arr) => arr.length).filter((n) => n > 1);
  if (multiCounts.length < 2) return [cells.map((c) => String(c ?? '').trim())];
  const uniqueCounts = new Set(multiCounts);
  if (uniqueCounts.size !== 1) return [cells.map((c) => String(c ?? '').trim())];

  const rowCount = multiCounts[0];
  const rows = [];
  for (let i = 0; i < rowCount; i++) {
    rows.push(
      splitCols.map((colLines, ci) => {
        if (colLines.length === rowCount) return colLines[i];
        if (colLines.length === 1) return colLines[0];
        return colLines[i] ?? String(cells[ci] ?? '').trim();
      })
    );
  }
  return rows;
}
