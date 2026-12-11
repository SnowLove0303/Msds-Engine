import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { detectSectionHeaderUniversal } from '../recognition-engine.js';

const __adapterFilename = fileURLToPath(import.meta.url);
const __adapterDirname = path.dirname(__adapterFilename);
let _cachedExtractionRules = null;
let _cachedOoxmlDomainRules = null;
let _cachedSectionKeywords = null;
export function loadAdapterDomainPack() {
  try {
    const packPath = path.join(__adapterDirname, '..', 'packs', 'msds-chemical-domain-pack.json');
    if (fs.existsSync(packPath)) {
      return JSON.parse(fs.readFileSync(packPath, 'utf8'));
    }
  } catch (err) {
    console.warn('[msds-source-semantic-adapter] failed to load L1 domain pack:', err?.message || err);
  }
  return {};
}
export function getSourceSectionKeywords(overrideKeywords = null) {
  if (overrideKeywords && typeof overrideKeywords === 'object') return overrideKeywords;
  if (_cachedSectionKeywords) return _cachedSectionKeywords;
  const pack = loadAdapterDomainPack();
  _cachedSectionKeywords = pack.sourceSectionKeywords || {};
  return _cachedSectionKeywords;
}
function compileL1Regex(pattern, flags = 'i', label = 'rule') {
  if (!pattern) return null;
  if (pattern instanceof RegExp) return pattern;
  try {
    return new RegExp(String(pattern), flags);
  } catch (err) {
    throw new Error(`[L1_RULE_CONFIG_ERROR] Invalid regex for ${label}: ${err?.message || err}`);
  }
}
export function getSourceExtractionRules(overrideRules = null) {
  if (overrideRules && typeof overrideRules === 'object') return overrideRules;
  if (_cachedExtractionRules) return _cachedExtractionRules;
  const pack = loadAdapterDomainPack();
  _cachedExtractionRules = pack.sourceExtractionRules || {};
  if (!_cachedOoxmlDomainRules) _cachedOoxmlDomainRules = pack.ooxmlDomainRules || {};
  return _cachedExtractionRules;
}
export function getSourceOoxmlDomainRules(overrideRules = null) {
  if (overrideRules && typeof overrideRules === 'object') return overrideRules;
  if (_cachedOoxmlDomainRules) return _cachedOoxmlDomainRules;
  const pack = loadAdapterDomainPack();
  _cachedOoxmlDomainRules = pack.ooxmlDomainRules || {};
  if (!_cachedExtractionRules) _cachedExtractionRules = pack.sourceExtractionRules || {};
  return _cachedOoxmlDomainRules;
}


export function decomposeCellPairToFacts(c0, c1) {
  const splitLines = (cell) => String(cell?.text || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
  const c0Lines = splitLines(c0);
  const c1Lines = splitLines(c1);
  if (c0Lines.length === 0 && c1Lines.length === 0) return [];
  if (c0Lines.length > 1 && c0Lines.length === c1Lines.length) {
    return c0Lines.map((lbl, idx) => ({ label: lbl, value: c1Lines[idx] }));
  }
  if (c0Lines.length === 1 && c1Lines.length >= 1) {
    return [{ label: c0Lines[0], value: c1Lines.join('\n') }];
  }
  if (c0Lines.length > 1 && c1Lines.length === 0) {
    return c0Lines.map((line) => {
      const m = line.match(/^([^：:]{1,40}[：:])\s*(.*)$/);
      return m ? { label: m[1].trim(), value: m[2].trim() || '—' } : { label: '', value: line };
    });
  }
  return [{ label: c0Lines.join('\n'), value: c1Lines.join('\n') }];
}

export function matchAnyL1Pattern(text, patterns) {
  if (!text || !Array.isArray(patterns) || patterns.length === 0) return false;
  return patterns.some((pat) => {
    try {
      return new RegExp(pat, 'i').test(text);
    } catch (err) {
      throw new Error(`[INVALID_L1_ADAPTER_REGEX] 无效的 adapter regex "${pat}": ${err?.message || err}`);
    }
  });
}

/**
 * 通用多段落单元格键值对解析包装器 (Universal Multi-Paragraph Cell-Pair Wrapper)
 */
export function extractMultiParagraphCellPairs(row) {
  if (!row || !row.cells) return [];
  return decomposeCellPairToFacts(row.cells[0], row.cells[1], row);
}

/**
 * MSDS-Engine 全景标准化识别系统 (Panoramic Recognition Engine)
 * 纯事实感知与全量无损提取中枢：
 * 1. 覆盖 16 个章节全部段落与表格，无任何遗漏（支持单表格内多章节合并自动拆分）；
 * 2. 精准识别结构形态：TWO_COLUMN (标准两列), EXPLANATION_ROW (说明行), FULL_WIDTH (通栏跨列), MULTI_COLUMN (三列及以上);
 * 3. 深入抽取字体与排版样式：字号 (pt), 字体族 (fontFamily), 粗体 (isBold), 对齐 (alignment), 缩进 (indent);
 * 4. 提取 16 章节全部专有语义字段与测试数据；
 * 5. 输出 100% 纯净 JSON 可序列化事实，彻底杜绝 DOM 循环引用。
 */


export const SEMANTIC_TYPES = Object.freeze({
  SECTION_HEADER: '章节标题',
  SEQ_LABEL: '序号标签',
  PARENT_LABEL: '父级标签',
  CHILD_LABEL: '子标签',
  LABEL: '子标签', // 兼容引用
  VALUE: '数据值',
  EXPLANATION: '说明行',
  TABLE_HEADER: '表头',
  COMPONENT_DATA: '组分数据'
});

/**
 * 多维特征行语义分类器 (Multidimensional Row Semantic Classifier)
 * 依据加粗、冒号、序号模式、列数与句式多维特征精准判别行属性，杜绝将说明行或值误判为标签
 */
export function classifyRowSemanticType(row, secNum, rowIndex = 0, l1Policy = null, options = {}) {
  const cells = row.cells || [];
  const cellCount = cells.length;
  const c0Text = (cells[0]?.text || '').trim();
  const c1Text = (cells[1]?.text || '').trim();
  const fullText = cells.map(c => (c.text || '').trim()).join(' ');
  const adapterRules = l1Policy?.sourceAdapterRules || {};

  // 1. 章节大标题 (支持容差前缀 v1. 匹配；rowIndex === 0 带章节序号时一律识别为章节标题)
  const headerMatch = detectSectionHeaderInRow(row, options);
  if (headerMatch) {
    return {
      rowType: SEMANTIC_TYPES.SECTION_HEADER,
      label: headerMatch.title,
      value: '—'
    };
  }
  if (rowIndex === 0 && /^\d{1,2}\s*[.．、]/.test(c0Text || fullText)) {
    return {
      rowType: SEMANTIC_TYPES.SECTION_HEADER,
      label: c0Text || fullText,
      value: '—'
    };
  }

  // 2. 表头行 (消费 L1 sourceExtractionRules.multiColTableHeaderPattern，零内置业务词)
  const extRules = getSourceExtractionRules(options?.extractionRules || l1Policy?.sourceExtractionRules || null);
  const multiHdrRe = compileL1Regex(extRules.multiColTableHeaderPattern, 'i', 'multiColTableHeaderPattern');
  if (cellCount >= 3 && multiHdrRe && multiHdrRe.test(fullText)) {
    return {
      rowType: SEMANTIC_TYPES.TABLE_HEADER,
      label: cells.map(c => (c.text || '').trim()).join(' | '),
      value: '—'
    };
  }

  // 3. 多列数据行 (三列及以上非表头数据行，零章节号特判)
  if (cellCount >= 3 && rowIndex >= 2) {
    return {
      rowType: SEMANTIC_TYPES.COMPONENT_DATA,
      label: c0Text || '未命名组分',
      value: cells.slice(1).map((c) => (c.text || '').trim() || '—').join(' | ')
    };
  }

  // 4. 左列为空、右列有内容的行
  if (!c0Text && c1Text) {
    return {
      rowType: SEMANTIC_TYPES.EXPLANATION,
      label: '—',
      value: c1Text
    };
  }

  // 5. 单列行 / 通栏行
  if (cellCount === 1 || (cellCount === 2 && !c1Text)) {
    // 引导语：优先由 L1 user_config.db (sourceAdapterRules.preamblePatterns) 声明
    if (matchAnyL1Pattern(c0Text, adapterRules.preamblePatterns)) {
      return {
        rowType: SEMANTIC_TYPES.EXPLANATION,
        label: '—',
        value: c0Text
      };
    }

    // 检查是否为带序号的子题头 (如 8.1控制参数, 8.2暴露控制)
    const mSeqHeader = c0Text.match(/^(\d+\.\d+)\s*(.*)$/);
    if (mSeqHeader) {
      const rest = mSeqHeader[2].trim();
      if (/[:：]/.test(rest)) {
        const [lblPart, ...valParts] = rest.split(/[:：]/);
        return {
          rowType: SEMANTIC_TYPES.SEQ_LABEL,
          label: `${mSeqHeader[1]} ${lblPart}：`.trim(),
          value: valParts.join('：').trim() || '—'
        };
      }
      return {
        rowType: SEMANTIC_TYPES.SEQ_LABEL,
        label: c0Text,
        value: '—'
      };
    }

    // 父级标签：由 L1 user_config.db (parentHeaderPatterns) 或源单元格物理加粗样式判定
    const isParentHeader = matchAnyL1Pattern(c0Text, adapterRules.parentHeaderPatterns)
      || (cells[0]?.typography?.isBold === true && !c1Text && c0Text.length <= 45);
    if (isParentHeader) {
      return {
        rowType: SEMANTIC_TYPES.PARENT_LABEL,
        label: c0Text,
        value: '—'
      };
    }

    // 检查是否为冒号拆分单行 (如 4.1.一般措施：立即脱掉... 或英文较长子标签 Complies with...:)
    const colonMatch = !c0Text.includes('。') ? c0Text.match(/^([^：:]{2,65}[：:])\s*(.*)$/) : null;
    if (colonMatch) {
      const lbl = colonMatch[1].trim();
      const val = colonMatch[2].trim();
      const isSeq = /^\d+\./.test(lbl);
      const isParent = matchAnyL1Pattern(lbl, adapterRules.parentHeaderPatterns);
      return {
        rowType: isSeq ? SEMANTIC_TYPES.SEQ_LABEL : (isParent ? SEMANTIC_TYPES.PARENT_LABEL : SEMANTIC_TYPES.CHILD_LABEL),
        label: lbl,
        value: val || '—'
      };
    }

    // 独立条目值：由 L1 user_config.db (valuePatterns) 声明
    if (matchAnyL1Pattern(c0Text, adapterRules.valuePatterns)) {
      return {
        rowType: SEMANTIC_TYPES.VALUE,
        label: '—',
        value: c0Text
      };
    }

    // 默认单列说明行
    return {
      rowType: SEMANTIC_TYPES.EXPLANATION,
      label: '—',
      value: c0Text || fullText
    };
  }

  // 6. 双列标准行 (cells.length === 2 且 c0Text, c1Text 均有值)
  if (cellCount === 2) {
    // 左侧为长句说明且无冒号、无加粗，或命中 L1 narrativePatterns
    const isLeftLongNarrative = (c0Text.length > 15 && !/[:：]$/.test(c0Text) && !cells[0]?.typography?.isBold)
      || matchAnyL1Pattern(c0Text, adapterRules.narrativePatterns);
    if (isLeftLongNarrative) {
      return {
        rowType: SEMANTIC_TYPES.EXPLANATION,
        label: '—',
        value: c1Text ? `${c0Text} ${c1Text}`.trim() : c0Text
      };
    }

    // 左侧为引导语（由 L1 preamblePatterns 声明）
    if (matchAnyL1Pattern(c0Text, adapterRules.preamblePatterns)) {
      return {
        rowType: SEMANTIC_TYPES.EXPLANATION,
        label: '—',
        value: c1Text ? `${c0Text} ${c1Text}`.trim() : c0Text
      };
    }

    // 带分级序号的标签 (如 1.1产品名称：, 9.1外观：, 10.1化学稳定性：)
    if (/^\d+\.\d+/.test(c0Text)) {
      return {
        rowType: SEMANTIC_TYPES.SEQ_LABEL,
        label: c0Text,
        value: c1Text || '—'
      };
    }

    // 父级分类题头：由 L1 parentHeaderPatterns 声明
    const isParentHeader = matchAnyL1Pattern(c0Text, adapterRules.parentHeaderPatterns);

    // 普通标签（依据源细胞物理加粗样式、冒号或短标签结构）
    const isLabel = c0Text.length > 0 && (/[:：]$/.test(c0Text) || cells[0]?.typography?.isBold || c0Text.length <= 15);
    if (isLabel) {
      return {
        rowType: isParentHeader ? SEMANTIC_TYPES.PARENT_LABEL : SEMANTIC_TYPES.CHILD_LABEL,
        label: c0Text,
        value: c1Text || '—'
      };
    }

    // 兜底为说明行
    return {
      rowType: SEMANTIC_TYPES.EXPLANATION,
      label: '—',
      value: c0Text ? `${c0Text} ${c1Text}`.trim() : c1Text
    };
  }

  // 7. 其他多列网格
  return {
    rowType: SEMANTIC_TYPES.VALUE,
    label: c0Text || '—',
    value: cells.slice(1).map(c => (c.text || '').trim()).join(' | ') || '—'
  };
}

/**
 * 判定一段文本是否为一级章节大标题 (如 "1. 化学品及企业标识" 或 "1. Identification")
 */
export function detectSectionHeaderInText(text, options = {}) {
  if (options?.universal) {
    return detectSectionHeaderUniversal(text);
  }
  if (!text || typeof text !== 'string') return null;
  const clean = text.trim();
  // 若包含点分二级及以上小节序号 (如 4.1, 5.1., 8.2)，绝非一级章节大标题！
  if (/^\s*(?:[vV])?\s*\d{1,2}\.\d+/i.test(clean)) return null;

  // 兼容历史杂质前缀 (如 'v1.', 'V1.', '  1.')
  const match = clean.match(/^\s*(?:[vV])?\s*(\d{1,2})[\.、\s]+(.*)$/);
  if (!match) return null;

  const kwMap = getSourceSectionKeywords(options?.sectionKeywords);
  const maxSection = Number(options?.maxSections || 0)
    || Object.keys(kwMap).reduce((m, k) => Math.max(m, Number(k) || 0), 0)
    || 16;
  const secNum = Number(match[1]);
  if (secNum < 1 || secNum > maxSection) return null;

  const titlePart = match[2].trim();
  const rawKw = kwMap[secNum] ?? kwMap[String(secNum)] ?? null;
  const kw = compileL1Regex(rawKw, 'i', `sourceSectionKeywords[${secNum}]`);
  if (kw && kw.test(titlePart)) {
    const cleanTitle = `${secNum}. ${titlePart}`;
    return { sectionNumber: secNum, title: cleanTitle };
  }
  return null;
}

/**
 * 判定某一行是否为内嵌在表格中的新章节标题行
 */
export function detectSectionHeaderInRow(row, options = {}) {
  if (!row.cells || row.cells.length === 0) return null;
  const firstCellText = (row.cells[0]?.text || '').trim();
  return detectSectionHeaderInText(firstCellText, options);
}

