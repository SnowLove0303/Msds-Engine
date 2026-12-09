import { normalizeRoleKey } from '../topology-classification-schema.js';

/**
 * MSDS-Studio 拓扑匹配编译器 (topology-matcher.js)
 *
 * 核心定位：
 * 1. 纯结构对齐与编辑器原语编译器（Topology Matcher & Ops Compiler）；
 * 2. 将已通过校验的 Context 2 标准化结构与目标模板拓扑 Schema 精准匹配；
 * 3. 严禁修改或捏造任何化学事实与翻译文本；遇未知/不兼容模板直接报错阻断。
 */

export function normAnchor(text, synonymRules = []) {
  let normalized = String(text || '')
    .replace(/^\s*\d+(?:\.\d+)*\.?\s*/, '')
    .replace(/[：:\s\-_–—()（）/]/g, '')
    .toLowerCase();
  if (Array.isArray(synonymRules) && synonymRules.length > 0) {
    for (const rule of synonymRules) {
      if (!rule?.pattern || rule.replacement === undefined) continue;
      normalized = normalized.replace(new RegExp(rule.pattern, rule.flags || 'g'), rule.replacement);
    }
  }
  return normalized;
}

export function extractSeq(text) {
  const m = String(text || '').trim().match(/^(\d+\.\d+)/);
  return m ? m[1] : null;
}

function capitalizeLangCode(lang) {
  const clean = String(lang || '').trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

export function getLocalizedProp(obj, baseKey, lang, langSuffixMap = null) {
  if (!obj || typeof obj !== 'object') return undefined;
  const normLang = String(lang || '').trim().toLowerCase();
  if (normLang) {
    const locObj = obj.localized?.[lang] ?? obj.localized?.[normLang];
    if (locObj && locObj[baseKey] !== undefined && locObj[baseKey] !== null) return locObj[baseKey];
    const trObj = obj.translations?.[lang] ?? obj.translations?.[normLang];
    if (trObj && trObj[baseKey] !== undefined && trObj[baseKey] !== null) return trObj[baseKey];
    const byLangMap = obj[`${baseKey}ByLang`];
    if (byLangMap && (byLangMap[lang] ?? byLangMap[normLang]) !== undefined) {
      return byLangMap[lang] ?? byLangMap[normLang];
    }
    const mappedSuffix = langSuffixMap?.[normLang] || langSuffixMap?.[lang];
    if (mappedSuffix) {
      const mappedVal = obj[`${baseKey}${mappedSuffix}`];
      if (mappedVal !== undefined && mappedVal !== null) return mappedVal;
    }
    const capSuffix = capitalizeLangCode(normLang.split(/[-_]/)[0]);
    if (capSuffix) {
      const capVal = obj[`${baseKey}${capSuffix}`];
      if (capVal !== undefined && capVal !== null) return capVal;
    }
  }
  return obj[baseKey];
}

export function getLocalizedText(obj, baseKey, lang, langSuffixMap = null) {
  const val = getLocalizedProp(obj, baseKey, lang, langSuffixMap);
  return (val === undefined || val === null) ? '' : String(val);
}

export function hasAnyLocalizedText(obj, baseKeys = []) {
  if (!obj || typeof obj !== 'object') return false;
  for (const baseKey of baseKeys) {
    const val = obj[baseKey];
    if (typeof val === 'string' && val.trim()) return true;
    for (const [k, v] of Object.entries(obj)) {
      if (k.startsWith(baseKey) && k.length > baseKey.length && /^[A-Z]/.test(k.slice(baseKey.length)) && typeof v === 'string' && v.trim()) {
        return true;
      }
    }
    const byLangMap = obj[`${baseKey}ByLang`];
    if (byLangMap && typeof byLangMap === 'object' && Object.values(byLangMap).some((v) => typeof v === 'string' && v.trim())) {
      return true;
    }
  }
  for (const mapName of ['localized', 'translations']) {
    const mapObj = obj[mapName];
    if (!mapObj || typeof mapObj !== 'object') continue;
    for (const entry of Object.values(mapObj)) {
      if (entry && typeof entry === 'object' && baseKeys.some((bk) => typeof entry[bk] === 'string' && entry[bk].trim())) {
        return true;
      }
    }
  }
  return false;
}

export function getItemTexts(item, lang, langSuffixMap = null) {
  if (item.role === 'FULL_WIDTH_STRUCTURED') {
    const joined = (item.lines || [])
      .map((l) => {
        const txt = getLocalizedText(l, 'text', lang, langSuffixMap);
        if (txt) return txt;
        const lbl = getLocalizedText(l, 'label', lang, langSuffixMap);
        const val = getLocalizedText(l, 'value', lang, langSuffixMap);
        return `${lbl}${val ? ` ${val}` : ''}`.trim();
      })
      .filter(Boolean)
      .join('\n');
    return { text: joined, label: '', value: joined };
  }
  if (item.role === 'EXPLANATION' || item.role === 'REGULATION_ITEM') {
    const t = getLocalizedText(item, 'text', lang, langSuffixMap) || getLocalizedText(item, 'value', lang, langSuffixMap);
    return { text: t, label: '', value: t };
  }
  const label = getLocalizedText(item, 'label', lang, langSuffixMap);
  const value = getLocalizedText(item, 'value', lang, langSuffixMap);
  return { text: `${label} ${value}`.trim(), label, value };
}

export function isMultiColDataCandidate(item, multiColRoleSet = null, lang = '', langSuffixMap = null, roleAliases = null) {
  if (!item || typeof item !== 'object') return false;
  const rawRole = String(item.role || item.roleParamsKey || '').toUpperCase();
  const canonRole = normalizeRoleKey(rawRole, rawRole, roleAliases);
  if (
    item.role === 'TABLE_HEADER' || canonRole === 'TABLE_HEADER'
    || item.role === 'SECTION_HEADER' || canonRole === 'SECTION_HEADER'
    || item.role === 'PRE_GRID_SUBHEADER' || canonRole === 'PRE_GRID_SUBHEADER'
    || item.role === 'EXPLANATION' || canonRole === 'EXPLANATION'
    || item.role === 'REGULATION_ITEM' || canonRole === 'REGULATION_ITEM'
  ) {
    return false;
  }
  if (
    item.role === 'DATA_ROW'
    || canonRole === 'DATA_ROW'
    || item.role === 'MULTI_COL_DATA'
    || multiColRoleSet?.has?.(item.role)
    || multiColRoleSet?.has?.(rawRole)
    || multiColRoleSet?.has?.(canonRole)
  ) {
    return true;
  }
  if (item.gridType === 'multi_col') return true;
  const cells = getItemCells(item, lang, langSuffixMap);
  return Array.isArray(cells) && cells.length >= 2 && item.placement?.gridType !== '2_COL_KV' && item.placement?.gridType !== '1_COL_MERGED';
}

export function getItemCells(item, lang, langSuffixMap = null) {
  const primary = getLocalizedProp(item, 'cells', lang, langSuffixMap);
  if (Array.isArray(primary)) return primary;
  if (Array.isArray(item?.cells)) return item.cells;
  for (const [k, v] of Object.entries(item || {})) {
    if (/^cells[A-Z]/.test(k) && Array.isArray(v)) return v;
  }
  for (const mapName of ['localized', 'translations']) {
    const mapObj = item?.[mapName];
    if (!mapObj || typeof mapObj !== 'object') continue;
    for (const entry of Object.values(mapObj)) {
      if (entry && typeof entry === 'object' && Array.isArray(entry.cells)) return entry.cells;
    }
  }
  return [];
}

export function hasAnyDataColumnValues(item, lang = '', langSuffixMap = null) {
  const cells = getItemCells(item, lang, langSuffixMap);
  if (Boolean(cells[1] || cells[2])) return true;
  for (const [k, v] of Object.entries(item || {})) {
    if (/^cells[A-Z]/.test(k) && Array.isArray(v) && Boolean(v[1] || v[2])) return true;
  }
  return false;
}

/**
 * 归一化模板 Schema 的 sections 为有序数组（兼容对象映射与数组两种形态，不写死 1..16）
 */
export function normalizeTemplateSections(templateSchema) {
  const raw = templateSchema?.sections;
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.filter(sec => sec && sec.found !== false && Array.isArray(sec.rows) && sec.rows.length > 0);
  }
  if (typeof raw === 'object') {
    return Object.keys(raw)
      .map(k => ({ sectionNumber: Number(k), ...(raw[k] || {}) }))
      .filter(sec => Number.isFinite(sec.sectionNumber) && Array.isArray(sec.rows) && sec.rows.length > 0)
      .sort((a, b) => a.sectionNumber - b.sectionNumber);
  }
  return [];
}

/**
 * 可选内容映射与基准数据库补齐统一入口 (默认关闭，仅在用户显式开启 enableContentMapping 时调用)
 */
export function applyOptionalContentMappingAndDbFill(context2, options = {}) {
  const cloned = JSON.parse(JSON.stringify(context2));
  const mapRules = options.contentMappingRules || {};
  const dbFill = options.dbBenchmarkFill || {};
  for (const secKey of Object.keys(cloned.sections || {})) {
    const sec = cloned.sections[secKey];
    if (!sec?.items) continue;
    for (const item of sec.items) {
      for (const k of Object.keys(item || {})) {
        if (/^(?:value|text)(?:[A-Z].*)?$/.test(k) && typeof item[k] === 'string' && mapRules[item[k]]) {
          item[k] = mapRules[item[k]];
        }
      }
      for (const byLangKey of ['valueByLang', 'textByLang']) {
        const byLangObj = item?.[byLangKey];
        if (!byLangObj || typeof byLangObj !== 'object') continue;
        for (const langKey of Object.keys(byLangObj)) {
          if (typeof byLangObj[langKey] === 'string' && mapRules[byLangObj[langKey]]) {
            byLangObj[langKey] = mapRules[byLangObj[langKey]];
          }
        }
      }
      for (const mapKey of ['localized', 'translations']) {
        const locMap = item?.[mapKey];
        if (!locMap || typeof locMap !== 'object') continue;
        for (const entry of Object.values(locMap)) {
          if (!entry || typeof entry !== 'object') continue;
          if (typeof entry.value === 'string' && mapRules[entry.value]) entry.value = mapRules[entry.value];
          if (typeof entry.text === 'string' && mapRules[entry.text]) entry.text = mapRules[entry.text];
        }
      }
    }
    const sNum = Number(secKey);
    const fillEntries = dbFill[secKey] || dbFill[sNum];
    if (Array.isArray(fillEntries)) {
      sec.items.push(...fillEntries);
    }
  }
  return cloned;
}

/**
 * 通用章节分列 vs 通栏结构仲裁器 (100% 章节无关、零业务词)
 * 依据 Context 2 内容结构特征与模板能力，决定任意章节走 MULTI_COL_GRID / FULL_WIDTH_OUTLINE / HYBRID / KV_TWO_COL / FULL_WIDTH_EXPLANATION。
 */
export function resolveSectionGridStrategy({ tplSec = {}, c2Items = [], multiColRoleSet = null, roleAliases = null, lang = '', langSuffixMap = null } = {}) {
  const items = Array.isArray(c2Items) ? c2Items : [];
  const hasMultiColData = items.some((i) =>
    isMultiColDataCandidate(i, multiColRoleSet, lang, langSuffixMap, roleAliases)
    && hasAnyDataColumnValues(i, lang, langSuffixMap)
  );
  if (hasMultiColData && tplSec.capabilities?.hasMultiColGrid) {
    return 'MULTI_COL_GRID';
  }

  const hasFwStructured = items.some(i => i.role === 'FULL_WIDTH_STRUCTURED');
  const hasStandaloneKv = items.some(i =>
    (i.role === 'SEQ_LABEL' || i.role === 'SEQUENCED_LABEL' || i.role === 'SUB_LABEL')
    && (lang
      ? Boolean(getLocalizedText(i, 'value', lang, langSuffixMap).trim() || getLocalizedText(i, 'label', lang, langSuffixMap).trim())
      : hasAnyLocalizedText(i, ['value', 'label']))
    && i.placement?.gridType !== '1_COL_MERGED'
  );
  const hasExplanation = items.some(i => i.role === 'EXPLANATION' || i.role === 'REGULATION_ITEM');

  if (hasFwStructured) {
    if (!hasStandaloneKv && !hasExplanation) {
      return 'FULL_WIDTH_OUTLINE';
    }
    return 'HYBRID';
  }

  if (tplSec.capabilities?.isFullWidthOutline || tplSec.layoutType === 'FULL_WIDTH_OUTLINE') {
    return 'FULL_WIDTH_OUTLINE';
  }
  if (hasStandaloneKv && (tplSec.capabilities?.hasTwoColKv || tplSec.layoutType === 'KV_TWO_COL' || tplSec.layoutType === 'HYBRID')) {
    return 'KV_TWO_COL';
  }
  if (hasExplanation && !hasStandaloneKv) {
    return 'FULL_WIDTH_EXPLANATION';
  }
  return tplSec.layoutType || 'KV_TWO_COL';
}

/**
 * 将 Context 2 与目标模板 Schema 编译为确定性编辑器操作序列 (operations[])
 * 默认 mode = PURE_TOPOLOGY_SOURCE_INHERITED (不做内容替换、不做数据库补齐)
 */

/**
 * 将《拓扑对齐编译计划》序列化为精简 Markdown 审阅视图
 */
export function formatTopologyPlanMarkdown(compiled) {
  const s = compiled.stats || {};
  const lines = [
    `# ${compiled.modelCode} 拓扑对齐编译计划 (${compiled.templateKey} / ${compiled.language})`,
    '',
    `> **总原语指令数**：${s.totalOps} 条（写入 ${s.writes} | 增行 ${s.inserts} | 剪枝删行 ${s.deletes} | 合并/通栏 ${s.merges}）`,
    '',
    '| 节 | 模板原行数 | C2 条目数 | 增行 | 删行(剪枝) | 合并/通栏 | 写入次数 | 匹配策略 |',
    '| :---: | :---: | :---: | :---: | :---: | :---: | :---: | :--- |'
  ];
  for (const p of compiled.sectionPlans || []) {
    lines.push(`| S${p.sectionNumber} | ${p.tplRows} | ${p.c2Items} | ${p.inserts} | ${p.deletes} | ${p.merges} | ${p.writes} | \`${p.strategy}\` |`);
  }
  return lines.join('\n');
}
