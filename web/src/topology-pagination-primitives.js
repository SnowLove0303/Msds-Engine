/**
 * L2 纯通用拓扑分页与通栏块拆解原语 (topology-pagination-primitives.js)
 *
 * 职责：
 * 1. splitOutlineLinesIntoTopLevelBlocks: 将任意含 >=2 个顶级编号分组的通栏大纲内容
 *    拆分为独立表格行块（无缝内横线 insideH="none"），从拓扑层根治首页大半页空白；
 * 2. estimateRowVisualLines / shouldApplyRowCantSplit: 基于格宽 (tcW)、字阶、段落数、
 *    软回车与字符视觉宽度的纯几何视觉行数模型 + L1 paginationPolicy 阈值控制 w:cantSplit，
 *    彻底替代违规的 rowPCount >= 10 启发式硬判；
 * 3. isEmptyHeadingParagraph: 精确识别无行内值的纯题头/空值子标签，确保 w:keepNext 仅绑定
 *    “题头 -> 首条子项”，绝不将带行内值的条目连锁锁死为跨组巨块。
 *
 * 零业务字面量、零章节号硬编码、零 DB/FS 直连。
 */

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const TOP_LEVEL_SEQ_RE = /^\d+(?:\.\d+)+(?:\s+|(?=[A-Za-z\u4e00-\u9fff]))/;
const HEADING_ROLES = new Set(['SEQUENCED_LABEL', 'SEQ_LABEL', 'PARENT_LABEL', 'PARENT_HEADER', 'SUB_LABEL']);

/**
 * 计算单段文本的视觉半角宽度（CJK 计 1 单位，ASCII/拉丁计 0.5 单位）
 */
export function computeVisualCharWidth(str) {
  let width = 0;
  for (const ch of String(str || '')) {
    width += ch.charCodeAt(0) > 0x7f ? 1 : 0.5;
  }
  return width;
}

/**
 * 纯结构判定某大纲段落是否为“无行内值的空题头/空子标签”，
 * 仅此类段落应附带 <w:keepNext/> 防止题头孤立在页底；
 * 已有行内值的条目（如 `Label: Value`）不附带 keepNext，避免多分组串联成不可拆巨块。
 */
function collectMetaStringValues(m, prefixes = ['text']) {
  if (!m || typeof m !== 'object') return [];
  const out = [];
  for (const pref of prefixes) {
    if (typeof m[pref] === 'string' && m[pref].trim()) out.push(m[pref]);
    const capKey = `${pref}Text`;
    if (typeof m[capKey] === 'string' && m[capKey].trim()) out.push(m[capKey]);
    for (const [k, v] of Object.entries(m)) {
      if (k.startsWith(pref) && k.length > pref.length && /^[A-Z]/.test(k.slice(pref.length)) && typeof v === 'string' && v.trim()) {
        out.push(v);
      }
    }
    const byLang = m[`${pref}ByLang`];
    if (byLang && typeof byLang === 'object') {
      for (const v of Object.values(byLang)) {
        if (typeof v === 'string' && v.trim()) out.push(v);
      }
    }
  }
  for (const mapName of ['localized', 'translations']) {
    const locMap = m[mapName];
    if (!locMap || typeof locMap !== 'object') continue;
    for (const entry of Object.values(locMap)) {
      if (!entry || typeof entry !== 'object') continue;
      for (const pref of prefixes) {
        if (typeof entry[pref] === 'string' && entry[pref].trim()) out.push(entry[pref]);
      }
    }
  }
  return out;
}

export function isEmptyHeadingParagraph(trimmedText = '', roleKey = '', lineMeta = null) {
  const txt = String(trimmedText || '').trim();
  if (!txt) return false;
  const normRole = String(roleKey || lineMeta?.roleParamsKey || lineMeta?.role || '').toUpperCase();
  if (!HEADING_ROLES.has(normRole)) return false;

  if (lineMeta?.hasSplitParts && collectMetaStringValues(lineMeta, ['value']).some((v) => String(v).trim())) {
    return false;
  }

  // 带有效冒号且冒号后紧跟非空行内值（排除 URL 与时间/比例）-> 非空题头
  const kvMatch = txt.match(/^([^：:]{1,60}?)([：:])\s*(.*)$/);
  if (kvMatch && !/^(?:https?|ftp|\d{1,2})$/i.test(kvMatch[1].trim())) {
    const afterColon = String(kvMatch[3] || '').trim();
    return afterColon.length === 0;
  }

  // 无冒号的顶级编号标题（如 `2.1 物质或混合物的分类`）或无值父标题 -> 属于空题头
  return normRole === 'SEQUENCED_LABEL'
    || normRole === 'SEQ_LABEL'
    || normRole === 'PARENT_LABEL'
    || normRole === 'PARENT_HEADER';
}

/**
 * 将通栏大纲按顶级编号分组（hierarchyLevel === 0 或 `\d+\.\d+` 开头）拆分为独立行块。
 * 当分组数 < 2 时返回单个块，保持原样不变。
 */
export function splitOutlineLinesIntoTopLevelBlocks(content, lineMetas = []) {
  const rawLines = Array.isArray(content)
    ? content
    : String(content ?? '').split(/\r?\n/);
  const metas = Array.isArray(lineMetas) ? lineMetas : [];
  if (rawLines.length < 2) {
    return [{ lines: rawLines, lineMetas: metas, position: 'single' }];
  }

  const normKey = (s) => String(s || '').replace(/[\s：:]+/g, '');
  const findMeta = (lineItem, idx) => {
    const txt = typeof lineItem === 'string' ? lineItem.trim() : String(lineItem?.text || '').trim();
    if (!txt || metas.length === 0) return null;
    const nk = normKey(txt);
    return metas.find((m) => collectMetaStringValues(m, ['text']).some((t) => String(t).trim() === txt))
      || metas.find((m) => collectMetaStringValues(m, ['text']).some((t) => normKey(t) === nk))
      || (metas.length === rawLines.length ? metas[idx] : null);
  };

  const blocks = [];
  let current = null;
  for (let i = 0; i < rawLines.length; i++) {
    const lineItem = rawLines[i];
    const txt = typeof lineItem === 'string' ? lineItem.trim() : String(lineItem?.text || '').trim();
    if (!txt && !(lineItem && typeof lineItem === 'object' && lineItem.isDrawing)) continue;
    const meta = findMeta(lineItem, i);
    const isTopLevelStart = Boolean(
      TOP_LEVEL_SEQ_RE.test(txt)
      || (meta && Number(meta.hierarchyLevel) === 0 && (meta.roleParamsKey === 'SEQUENCED_LABEL' || meta.roleParamsKey === 'PARENT_LABEL'))
    );
    if (isTopLevelStart && current && current.lines.length > 0) {
      blocks.push(current);
      current = { lines: [lineItem], lineMetas: meta ? [meta] : [] };
    } else {
      if (!current) current = { lines: [], lineMetas: [] };
      current.lines.push(lineItem);
      if (meta) current.lineMetas.push(meta);
    }
  }
  if (current && current.lines.length > 0) blocks.push(current);

  if (blocks.length < 2) {
    return [{ lines: rawLines, lineMetas: metas, position: 'single' }];
  }

  return blocks.map((blk, idx) => ({
    ...blk,
    content: blk.lines.every((l) => typeof l === 'string') ? blk.lines.join('\n') : blk.lines,
    position: idx === 0 ? 'first' : (idx === blocks.length - 1 ? 'last' : 'middle')
  }));
}

/**
 * 纯几何估算 OOXML 表格行 `<w:tr>` 的最大视觉行数：
 * 综合各单元格的实际宽度 (`tcW`)、字阶 (`w:sz`)、真段落 (`<w:p>`)、软回车 (`<w:br/>`) 与自动折行。
 */
export function estimateRowVisualLines(trNode, { defaultColWidthDxa = 5500, defaultFontSizeHalfPt = 24 } = {}) {
  if (!trNode || typeof trNode.getElementsByTagNameNS !== 'function') return 1;
  const tcs = Array.from(trNode.getElementsByTagNameNS(W_NS, 'tc'));
  if (tcs.length === 0) return 1;

  let maxCellVisualLines = 1;
  for (const tc of tcs) {
    const tcPr = Array.from(tc.childNodes || []).find((n) => n.localName === 'tcPr');
    const tcWNode = tcPr ? Array.from(tcPr.childNodes || []).find((n) => n.localName === 'tcW') : null;
    const rawW = Number(tcWNode?.getAttributeNS?.(W_NS, 'w') || tcWNode?.getAttribute?.('w:w') || 0);
    const cellWidthDxa = rawW > 400 ? rawW : defaultColWidthDxa;

    const ps = Array.from(tc.getElementsByTagNameNS(W_NS, 'p'));
    if (ps.length === 0) continue;

    let cellLines = 0;
    for (const p of ps) {
      const szNode = p.getElementsByTagNameNS(W_NS, 'sz')?.[0];
      const rawSz = Number(szNode?.getAttributeNS?.(W_NS, 'val') || szNode?.getAttribute?.('w:val') || 0);
      const fontSizeHalfPt = rawSz >= 12 ? rawSz : defaultFontSizeHalfPt;
      // 1 CJK em ≈ fontSizeHalfPt * 10 dxa；扣除左右 cell padding ~216 dxa
      const usableDxa = Math.max(1200, cellWidthDxa - 216);
      const charsPerLine = Math.max(10, Math.floor(usableDxa / (fontSizeHalfPt * 10)));

      // 将段落内的 <w:t> 与 <w:br/> 拆成独立物理子行再按行宽估算折行（兼容无 <w:r> 直挂 <w:t> 或纯文本段落）
      let subLineSegments = [''];
      const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
      if (runs.length > 0) {
        for (const r of runs) {
          for (const ch of Array.from(r.childNodes || [])) {
            if (ch.localName === 'br') {
              subLineSegments.push('');
            } else if (ch.localName === 't' && ch.textContent) {
              subLineSegments[subLineSegments.length - 1] += ch.textContent;
            }
          }
        }
      } else {
        const directText = String(p.textContent || '');
        if (directText) subLineSegments = directText.split(/\r?\n/);
      }
      for (const seg of subLineSegments) {
        const w = computeVisualCharWidth(seg.trim());
        cellLines += Math.max(1, Math.ceil(w / charsPerLine));
      }
    }
    if (cellLines > maxCellVisualLines) maxCellVisualLines = cellLines;
  }
  return maxCellVisualLines;
}

/**
 * 基于已解析拓扑行对象估算最大视觉行数（供审计侧与 `shouldApplyRowCantSplit` 共用统一阈值，零 `paragraphsCount < 10` 启发式）。
 */
export function estimateTopologyRowVisualLines(row, {
  defaultColWidthDxa = 5500,
  defaultFontSizeHalfPt = 24,
  sectionColWidthsDxa = null
} = {}) {
  const cells = Array.isArray(row?.cells) ? row.cells : [];
  if (cells.length === 0) return 1;
  let maxCellVisualLines = 1;
  for (let ci = 0; ci < cells.length; ci += 1) {
    const cell = cells[ci];
    const rawW = Number(cell?.widthTwips ?? cell?.styleProto?.widthTwips ?? cell?.widthDxa ?? cell?.tcW ?? 0);
    const indexedSecW = (cells.length > 1 && Array.isArray(sectionColWidthsDxa) && Number(sectionColWidthsDxa[ci]) > 400)
      ? Number(sectionColWidthsDxa[ci])
      : 0;
    const cellWidthDxa = rawW > 400 ? rawW : (indexedSecW > 400 ? indexedSecW : defaultColWidthDxa);
    const paras = Array.isArray(cell?.styleProto?.paragraphs) && cell.styleProto.paragraphs.length > 0
      ? cell.styleProto.paragraphs
      : String(cell?.text || '').split(/\r?\n/).map((text) => ({ text, sz: cell?.styleProto?.sz }));
    if (paras.length === 0) continue;
    let cellLines = 0;
    for (const p of paras) {
      const rawSz = Number(p?.sz || cell?.styleProto?.sz || 0);
      const fontSizeHalfPt = rawSz >= 12 ? rawSz : defaultFontSizeHalfPt;
      const usableDxa = Math.max(1200, cellWidthDxa - 216);
      const charsPerLine = Math.max(10, Math.floor(usableDxa / (fontSizeHalfPt * 10)));
      const segs = String(p?.text || '').split(/\r?\n/);
      for (const seg of segs) {
        const w = computeVisualCharWidth(seg.trim());
        cellLines += Math.max(1, Math.ceil(w / charsPerLine));
      }
    }
    if (cellLines > maxCellVisualLines) maxCellVisualLines = cellLines;
  }
  return maxCellVisualLines;
}

/**
 * 拓扑分页决策：决定某表格行是否应持有 `<w:cantSplit/>`（零 `rowPCount >= 10` 启发式）。
 * - 章节表头行 (`rowIndex === 0`) 恒定 `true`；
 * - 正文行当估算视觉行数 <= L1 `paginationPolicy.maxCantSplitVisualLines`（默认 4）时保持 `true` 防止短行撕裂；
 * - 超出阈值的长内容/多物质正文行豁免 `cantSplit` (`false`)，允许在段落边界自然跨页，杜绝大半页空白。
 */
export function shouldApplyRowCantSplit(trNode, {
  rowIndex = 1,
  paginationPolicy = null,
  defaultColWidthDxa = 5500,
  defaultFontSizeHalfPt = 24
} = {}) {
  if (Number(rowIndex) === 0) return true;
  const maxVisualLines = Number(paginationPolicy?.maxCantSplitVisualLines ?? 4);
  if (!Number.isFinite(maxVisualLines) || maxVisualLines <= 0) return false;
  const visualLines = estimateRowVisualLines(trNode, { defaultColWidthDxa, defaultFontSizeHalfPt });
  return visualLines <= maxVisualLines;
}


/**
 * Bind leading short 1-column intro rows (e.g., short disclaimers immediately after R0)
 * to the following structured multi-column data row via OOXML <w:keepNext/> so pagination
 * never orphans R0+R1 at the bottom of a page.
 *
 * Pure L2 geometric & structural mechanism: reuses SSOT estimateRowVisualLines + L1 paginationPolicy;
 * zero domain strings, zero character/newline heuristics, zero full-width outline interference.
 */
export function bindLeadingIntroKeepNext(record, doc, options = {}) {
  const rows = Array.isArray(record?.rows) ? record.rows : [];
  if (!doc || rows.length < 3 || options?.isFullWidthOutline) return 0;

  const pol = options?.paginationPolicy || {};
  const maxPrefixRows = Number(options.maxPrefixRows ?? pol.maxLeadingIntroPrefixRows ?? 3);
  const maxVisualLines = Number(options.maxVisualLines ?? pol.maxLeadingIntroVisualLines ?? 3);
  const defaultColWidthDxa = Number(options.defaultColWidthDxa ?? pol.colWidthDxa ?? 9000);
  const defaultFontSizeHalfPt = Number(options.defaultFontSizeHalfPt ?? pol.fontSize ?? 24);
  const rowRolesByIndex = options.rowRolesByIndex || null;

  // Require an upcoming transition to a multi-column structured row right after the intro prefix
  // so uniform single-column content tables never get chained together.
  const limit = Math.min(rows.length - 1, maxPrefixRows);
  let transitionIdx = -1;
  for (let rIdx = 1; rIdx <= limit; rIdx++) {
    const cells = Array.isArray(rows[rIdx]?.cells) ? rows[rIdx].cells : [];
    if (cells.length > 1) {
      transitionIdx = rIdx;
      break;
    }
  }
  if (transitionIdx <= 1) return 0;

  let boundCount = 0;
  for (let rIdx = 1; rIdx < transitionIdx; rIdx++) {
    const row = rows[rIdx];
    const cells = Array.isArray(row?.cells) ? row.cells : [];
    if (cells.length !== 1) break;
    const rowRole = rowRolesByIndex ? String(rowRolesByIndex[rIdx] || '').toUpperCase() : null;
    if (rowRole && rowRole !== 'EXPLANATION') break;

    const cellText = String(cells[0]?.text || '').trim();
    const rowTr = row?.node || cells[0]?.node?.parentNode || null;
    const rowVisualLines = rowTr
      ? estimateRowVisualLines(rowTr, { defaultColWidthDxa, defaultFontSizeHalfPt })
      : 1;
    if (cellText && rowVisualLines > maxVisualLines) break;

    const cellNode = cells[0]?.node;
    if (cellNode) {
      for (const p of Array.from(cellNode.getElementsByTagNameNS(W_NS, 'p'))) {
        let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
        if (!pPr) {
          pPr = doc.createElementNS(W_NS, 'w:pPr');
          p.insertBefore(pPr, p.firstChild);
        }
        if (!pPr.getElementsByTagNameNS(W_NS, 'keepNext')?.[0]) {
          pPr.appendChild(doc.createElementNS(W_NS, 'w:keepNext'));
          boundCount++;
        }
      }
    }
  }
  return boundCount;
}

/**
 * 纯几何行高瘦身原语（SSOT）：移除单行单元格上遗留的膨胀 `<w:trHeight>`（零 `<60 chars` / `>450 dxa` 启发式）。
 * - 含绘图/象形图 (`w:drawing`/`w:pict`) 的行豁免保留原行高；
 * - 调用 SSOT `estimateRowVisualLines` 判定是否仅占 1 视觉行；若跨 2+ 行则返回 false 交由表格自然撑高或另行处理；
 * - 基线单行阈值 = `max(stdRowHeightDxa * 1.35, maxFontHalfPt * 10 * 1.85)`，仅当现有 `trHeight` 超出基线时移除。
 */
export function normalizeSingleLineBloatedRowHeight(trNode, {
  stdRowHeightDxa = 0,
  defaultColWidthDxa = 5500,
  defaultFontSizeHalfPt = 24
} = {}) {
  if (!trNode || typeof trNode.getElementsByTagNameNS !== 'function') return false;
  if (
    trNode.getElementsByTagNameNS(W_NS, 'drawing').length > 0
    || trNode.getElementsByTagNameNS(W_NS, 'pict').length > 0
  ) {
    return false;
  }
  const trPr = trNode.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
  if (!trPr) return false;
  const trHeight = trPr.getElementsByTagNameNS(W_NS, 'trHeight')?.[0];
  if (!trHeight) return false;
  const heightVal = Number(trHeight.getAttributeNS(W_NS, 'val') || trHeight.getAttribute('w:val') || 0);
  if (!Number.isFinite(heightVal) || heightVal <= 0) return false;

  const visualLines = estimateRowVisualLines(trNode, { defaultColWidthDxa, defaultFontSizeHalfPt });
  if (visualLines > 1) return false;

  let maxFontHalfPt = Number(defaultFontSizeHalfPt) >= 12 ? Number(defaultFontSizeHalfPt) : 24;
  for (const szNode of Array.from(trNode.getElementsByTagNameNS(W_NS, 'sz'))) {
    const rawSz = Number(szNode?.getAttributeNS?.(W_NS, 'val') || szNode?.getAttribute?.('w:val') || 0);
    if (Number.isFinite(rawSz) && rawSz >= 12 && rawSz > maxFontHalfPt) {
      maxFontHalfPt = rawSz;
    }
  }
  const fontBoundDxa = Math.round(maxFontHalfPt * 10 * 1.85);
  const stdBoundDxa = Number(stdRowHeightDxa) > 0 ? Math.round(Number(stdRowHeightDxa) * 1.35) : 0;
  const maxSingleLineHeightDxa = Math.max(fontBoundDxa, stdBoundDxa);
  if (heightVal > maxSingleLineHeightDxa) {
    trPr.removeChild(trHeight);
    return true;
  }
  return false;
}
