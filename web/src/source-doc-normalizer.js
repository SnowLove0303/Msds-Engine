import { execFile } from 'node:child_process';
import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { pathToFileURL } from 'node:url';
import JSZip from 'jszip';
import {
  getPdfCapability,
  isWindowsComAvailable,
  resolveLibreOfficeExecutable,
  resolveProfileDir
} from './pdf-converter.js';

const execFileAsync = promisify(execFile);

function isZipMagic(buf) {
  return Boolean(buf && buf.length >= 4 && buf[0] === 0x50 && buf[1] === 0x4B && buf[2] === 0x03 && buf[3] === 0x04);
}

function isOle2Magic(buf) {
  return Boolean(buf && buf.length >= 8 && buf[0] === 0xD0 && buf[1] === 0xCF && buf[2] === 0x11 && buf[3] === 0xE0);
}

function isPdfMagic(buf) {
  return Boolean(buf && buf.length >= 5 && buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 && buf[4] === 0x2D);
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

function compileRegex(pattern, flags, contextLabel) {
  try {
    return pattern instanceof RegExp ? pattern : new RegExp(pattern, flags);
  } catch (err) {
    throw new Error(`[INVALID_NORMALIZATION_REGEX] ${contextLabel} "${pattern}": ${err?.message || err}`);
  }
}

function compilePatternList(list, flags = 'i', contextLabel = 'pattern') {
  if (!Array.isArray(list)) return [];
  const res = [];
  for (const item of list) {
    if (!item) continue;
    res.push(compileRegex(item, flags, contextLabel));
  }
  return res;
}

function compileNormalizationRules(rawRules = null) {
  const r = (rawRules && typeof rawRules === 'object') ? rawRules : {};
  const trailingPat = r.trailingPunctuationBreakPattern || '[。；;！!？?]$';
  const closingPat = r.closingBracketKeepPattern || '^[）)】\\]」』]';
  const trailingBreakRe = compileRegex(trailingPat, '', 'trailingPunctuationBreakPattern');
  const closingKeepRe = compileRegex(closingPat, '', 'closingBracketKeepPattern');
  const nonContRe = r.nonContinuationPrefixPattern
    ? compileRegex(r.nonContinuationPrefixPattern, 'i', 'nonContinuationPrefixPattern')
    : null;

  return {
    codedLineRegexes: compilePatternList(r.codedLinePatterns, 'i', 'codedLinePatterns'),
    strongIdentifierRegexes: compilePatternList(r.strongIdentifierPatterns, '', 'strongIdentifierPatterns'),
    columnSplitRegexes: compilePatternList(r.columnSplitPatterns, '', 'columnSplitPatterns'),
    nonContinuationPrefixRegex: nonContRe,
    trailingBreakRe,
    closingKeepRe,
    columnHeaderPattern: r.columnHeaderPattern || null,
    splitInlineKeyValueInTable: r.splitInlineKeyValueInTable === true
  };
}

function isNewLogicalTableLine(line, prevText, rules) {
  const t = String(line || '').trim();
  if (!t) return false;
  if (/^([^：:\n]{1,40}[：:])\s*(.*)$/.test(t)) return true;
  if (/^(?:\d+\.\d+|\d+\.)[\s\t]+/.test(t)) return true;
  if (rules.codedLineRegexes.some((re) => re.test(t))) return true;
  if (rules.strongIdentifierRegexes.some((re) => re.test(t))) return true;
  if (/^(?:[（(][^）)]{1,20}[）)][：:]?)$/.test(t)) return false;
  const p = String(prevText || '').trim();
  if (!p) return true;
  if (/^\d+\.\d+/.test(p) && !/[：:]$/.test(p) && /[。.!]$/.test(t)) return true;
  if (rules.trailingBreakRe.test(p) && !rules.closingKeepRe.test(t)) return true;
  return false;
}

function trySplitBorderlessColumns(line, rules, columnHeaderPattern = null) {
  const t = String(line || '').trim();
  if (!t) return null;
  for (const re of rules.columnSplitRegexes) {
    const m = t.match(re);
    if (m && m.length >= 3) {
      return m.slice(1).map((col) => String(col || '').trim()).filter((col, idx) => idx < 3 || col !== '');
    }
  }
  const hdrPat = columnHeaderPattern || rules.columnHeaderPattern;
  if (hdrPat) {
    const hdrMatch = t.match(compileRegex(hdrPat, 'i', 'columnHeaderPattern'));
    if (hdrMatch && hdrMatch.length >= 4) return [hdrMatch[1].trim(), hdrMatch[2].trim(), hdrMatch[3].trim()];
  }
  return null;
}

function healAndExpandTableRows(cleanedRows, options = {}) {
  const rules = options.compiledRules || compileNormalizationRules(options.sourcePdfNormalizationRules);
  const tableHasMultiCols = cleanedRows.some((r) => r.length >= 2);
  const allowInlineKvSplit = tableHasMultiCols || rules.splitInlineKeyValueInTable === true || options.enableKvColumnSplit === true;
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
        const multiCols = trySplitBorderlessColumns(line, rules, options.columnHeaderPattern);
        if (multiCols) {
          rawUnits.push({ cells: multiCols, isSingle: false, x0: lineX0 });
        } else {
          const kv = allowInlineKvSplit ? line.match(/^([^：:\n]{1,40}[：:])\s*(.*)$/) : null;
          if (kv) {
            rawUnits.push({ cells: [kv[1], kv[2]], isSingle: false, x0: lineX0 });
          } else {
            rawUnits.push({ cells: [line], isSingle: true, x0: lineX0 });
          }
        }
      }
    } else if (rIdx > 0 && nonEmpty.length === 1) {
      const lineX0 = consumeLineX0(nonEmpty[0]);
      const multiCols = trySplitBorderlessColumns(nonEmpty[0], rules, options.columnHeaderPattern);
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
      const blockedByNonCont = rules.nonContinuationPrefixRegex && rules.nonContinuationPrefixRegex.test(line);
      if (isParentheticalLabelSuffix) {
        prevRow[0] = joinWrappedLine(prevText.replace(/[：:]$/, ''), line);
      } else if (isRightColAligned || !blockedByNonCont) {
        prevRow[1] = line;
      } else {
        expandedRows.push([line]);
      }
      continue;
    }

    const startsNewPrefix = /^(?:\d+\.\d+|\d+\.)[\s\t]*|^([^：:\n]{1,40}[：:])/.test(line)
      || rules.codedLineRegexes.some((re) => re.test(line))
      || rules.strongIdentifierRegexes.some((re) => re.test(line));
    if (isRightColAligned && !startsNewPrefix && prevRow.length >= 2 && prevNonEmptyIdx >= 0) {
      if (rules.trailingBreakRe.test(prevText)) {
        prevRow[prevNonEmptyIdx] = `${prevText}\n${line}`;
      } else {
        prevRow[prevNonEmptyIdx] = joinWrappedLine(prevText, line);
      }
      continue;
    }

    if (prevNonEmptyIdx >= 0 && !isNewLogicalTableLine(line, prevText, rules)) {
      prevRow[prevNonEmptyIdx] = joinWrappedLine(prevText, line);
    } else {
      expandedRows.push([line]);
    }
  }

  const finalMaxCols = expandedRows.reduce((m, r) => Math.max(m, r.length), 1);
  return { expandedRows, maxCols: finalMaxCols };
}

function distributeColumnWidths(totalWidthDxa, colCount) {
  const safeCols = Math.max(1, Number(colCount) || 1);
  const total = Math.max(safeCols, Number(totalWidthDxa) || 9000);
  const base = Math.floor(total / safeCols);
  const widths = Array.from({ length: safeCols }, () => base);
  widths[safeCols - 1] += total - base * safeCols;
  return widths;
}

async function convertPdfToDocxViaPyMuPdf(inputPath, expectedDocxPath, options = {}) {
  const timeoutMs = Number(options.timeoutMs) || 60000;
  const tableWidthDxa = Number(options.tableWidthDxa) || 9000;
  const compiledRules = options.compiledRules || compileNormalizationRules(options.sourcePdfNormalizationRules);
  const allowCrossPageContinuation = options.crossPageTableContinuation !== false ? '1' : '0';
  const jsonOutPath = `${inputPath}.layout.json`;
  const pyCode = [
    'import json, sys, statistics, pymupdf as fitz',
    'from collections import Counter',
    'doc = fitz.open(sys.argv[1])',
    'allow_cross_page = sys.argv[3] == "1"',
    'num_pages = len(doc)',
    'pages_items = []',
    'band_counts = Counter()',
    'all_line_heights = []',
    'for page_idx, page in enumerate(doc):',
    '    h = page.rect.height or 842.0',
    '    w = page.rect.width or 595.0',
    '    page_lines = []',
    '    for b in page.get_text("dict").get("blocks", []):',
    '        for l in b.get("lines", []):',
    '            lt = "".join(s.get("text", "") for s in l.get("spans", [])).strip()',
    '            if lt:',
    '                lh = round(l["bbox"][3] - l["bbox"][1], 2)',
    '                if 6.0 <= lh <= 30.0:',
    '                    all_line_heights.append(lh)',
    '                page_lines.append((l["bbox"][0], l["bbox"][1], l["bbox"][2], l["bbox"][3], "".join(lt.split())))',
    '    page_h_segments = []',
    '    def is_non_white(col):',
    '        if not col: return False',
    '        return not (len(col) >= 3 and col[0] >= 0.98 and col[1] >= 0.98 and col[2] >= 0.98)',
    '    for d in page.get_drawings():',
    '        has_stroke = is_non_white(d.get("color")) and float(d.get("stroke_opacity") if d.get("stroke_opacity") is not None else 1.0) > 0',
    '        has_fill = is_non_white(d.get("fill")) and float(d.get("fill_opacity") if d.get("fill_opacity") is not None else 1.0) > 0',
    '        if not has_stroke and not has_fill:',
    '            continue',
    '        for d_it in d.get("items", []):',
    '            op_kind = d_it[0] if d_it else None',
    '            if op_kind == "l" and has_stroke and len(d_it) >= 3:',
    '                p0, p1 = d_it[1], d_it[2]',
    '                if abs(p0.y - p1.y) <= 2.5 and abs(p0.x - p1.x) >= 6.0:',
    '                    page_h_segments.append(((p0.y + p1.y) / 2.0, min(p0.x, p1.x), max(p0.x, p1.x)))',
    '            elif op_kind == "re" and len(d_it) >= 2:',
    '                rr = d_it[1]',
    '                if (rr.x1 - rr.x0) >= 6.0:',
    '                    if has_stroke:',
    '                        page_h_segments.append((rr.y1, rr.x0, rr.x1))',
    '                    elif has_fill and (rr.y1 - rr.y0) <= 3.5:',
    '                        page_h_segments.append((rr.y1, rr.x0, rr.x1))',
    '    def has_closed_bottom_border(tb_box):',
    '        bx0, _, bx1, by1 = tb_box',
    '        bw = max(1.0, bx1 - bx0)',
    '        segs = []',
    '        for sy, sx0, sx1 in page_h_segments:',
    '            if abs(sy - by1) <= 3.5:',
    '                cx0, cx1 = max(bx0, sx0 - 1.0), min(bx1, sx1 + 1.0)',
    '                if cx1 > cx0:',
    '                    segs.append((cx0, cx1))',
    '        if not segs:',
    '            return False',
    '        segs.sort()',
    '        merged_w = 0.0',
    '        cur_s, cur_e = segs[0]',
    '        for s, e in segs[1:]:',
    '            if s <= cur_e + 1.0:',
    '                cur_e = max(cur_e, e)',
    '            else:',
    '                merged_w += cur_e - cur_s',
    '                cur_s, cur_e = s, e',
    '        merged_w += cur_e - cur_s',
    '        return (merged_w / bw) >= 0.85',
    '    items = []',
    '    tab_boxes = []',
    '    for t in page.find_tables().tables:',
    '        bbox = list(t.bbox)',
    '        tab_boxes.append(bbox)',
    '        rows = [[(c or "").strip() for c in r] for r in t.extract()]',
    '        inner_col_x0 = None',
    '        try:',
    '            cols_obj = getattr(t, "columns", None) or []',
    '            if len(cols_obj) >= 2:',
    '                c1 = cols_obj[1]',
    '                if hasattr(c1, "bbox") and c1.bbox:',
    '                    inner_col_x0 = round(float(c1.bbox[0]), 2)',
    '        except Exception:',
    '            inner_col_x0 = None',
    '        closed_bot = has_closed_bottom_border(bbox)',
    '        line_x0s = [[ln[4], round(ln[0], 1)] for ln in page_lines if (ln[0] + ln[2]) / 2.0 >= bbox[0] - 2 and (ln[0] + ln[2]) / 2.0 <= bbox[2] + 2 and (ln[1] + ln[3]) / 2.0 >= bbox[1] - 2 and (ln[1] + ln[3]) / 2.0 <= bbox[3] + 2]',
    '        y0r, y1r = round(bbox[1] / h, 2), round(bbox[3] / h, 2)',
    '        if y1r <= 0.15 or y0r >= 0.88:',
    '            band_counts[("t", y0r, y1r)] += 1',
    '        items.append({"type": "table", "pageIdx": page_idx, "pageH": h, "bbox": [round(v, 2) for v in bbox], "y": bbox[1], "y1": bbox[3], "y0r": y0r, "y1r": y1r, "innerColX0": inner_col_x0, "hasBottomBorder": closed_bot, "lastPageIdx": page_idx, "lastY1": bbox[3], "lastY1r": y1r, "continuedFromSplit": False, "rows": rows, "lineX0s": line_x0s, "pageWidth": round(w, 1)})',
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
    '            items.append({"type": "para", "pageIdx": page_idx, "pageH": h, "bbox": [round(bx0, 2), round(by0, 2), round(bx1, 2), round(by1, 2)], "y": by0, "y1": by1, "y0r": y0r, "y1r": y1r, "text": txt, "lineX0s": p_line_x0s})',
    '    items.sort(key=lambda x: x["y"])',
    '    pages_items.append(items)',
    'median_lh = round(max(8.0, min(24.0, statistics.median(all_line_heights) if all_line_heights else 12.0)), 2)',
    'min_repeat = max(2, num_pages // 2) if num_pages >= 2 else 999',
    'body_items = []',
    'headers = []',
    'footers = []',
    'header_bottoms = []',
    'footer_tops = []',
    'page_first_tops = []',
    'body_bottoms = []',
    'def item_lines(it):',
    '    if it["type"] == "para": return [l.strip() for l in it["text"].splitlines() if l.strip()]',
    '    return [" | ".join(c for c in r if c) for r in it["rows"] if any(r)]',
    'for p_idx, items in enumerate(pages_items):',
    '    page_body = []',
    '    for it in items:',
    '        kind = "t" if it["type"] == "table" else "p"',
    '        if (it["y1r"] <= 0.15 or it["y0r"] >= 0.88) and band_counts[(kind, it["y0r"], it["y1r"])] >= min_repeat:',
    '            target = headers if it["y1r"] <= 0.15 else footers',
    '            if it["y1r"] <= 0.15:',
    '                header_bottoms.append(it["y1"])',
    '            else:',
    '                footer_tops.append(it["y"])',
    '            for ln in item_lines(it):',
    '                if ln and ln not in target: target.append(ln)',
    '            continue',
    '        body_bottoms.append(it["y1"])',
    '        page_body.append(it)',
    '    if page_body:',
    '        page_first_tops.append(page_body[0]["y"])',
    '    body_items.append((p_idx, page_body))',
    'first_page_h = pages_items[0][0]["pageH"] if (pages_items and pages_items[0]) else 842.0',
    'top_candidates = [y for y in page_first_tops if y <= 0.35 * first_page_h]',
    'body_top_ref = max(header_bottoms) if header_bottoms else (statistics.median(top_candidates) if top_candidates else (min(page_first_tops) if page_first_tops else median_lh * 4))',
    'body_bottom_ref = min(footer_tops) if footer_tops else max([first_page_h - body_top_ref] + [b for b in body_bottoms])',
    'out = []',
    'def has_strict_horizontal_fit(pb, tb):',
    '    overlap_x = min(pb[2], tb[2]) - max(pb[0], tb[0])',
    '    para_w = max(1.0, pb[2] - pb[0])',
    '    return overlap_x > 0 and (overlap_x / para_w) >= 0.6 and pb[0] >= tb[0] - 4 and pb[2] <= tb[2] + 4',
    'def should_attach_para_to_table(para_it, tbl_it, is_first_on_page):',
    '    pb = para_it["bbox"]',
    '    tb = tbl_it["bbox"]',
    '    if not has_strict_horizontal_fit(pb, tb):',
    '        return False',
    '    if para_it["pageIdx"] == tbl_it["lastPageIdx"]:',
    '        para_h = max(1.0, pb[3] - pb[1])',
    '        para_cy = (pb[1] + pb[3]) / 2.0',
    '        ov_h = min(pb[3], tbl_it["lastY1"]) - max(pb[1], tb[1])',
    '        if para_it["pageIdx"] == tbl_it["pageIdx"] and (para_cy < tb[3] or ov_h >= 0.35 * para_h):',
    '            return True',
    '        if tbl_it.get("continuedFromSplit") and not tbl_it.get("hasBottomBorder") and para_it["pageIdx"] > tbl_it["pageIdx"]:',
    '            if (pb[1] - tbl_it["lastY1"]) <= 1.25 * median_lh:',
    '                return True',
    '        return False',
    '    if not allow_cross_page or tbl_it.get("hasBottomBorder"):',
    '        return False',
    '    if para_it["pageIdx"] == tbl_it["lastPageIdx"] + 1 and is_first_on_page:',
    '        near_body_top = pb[1] <= body_top_ref + 2.5 * median_lh',
    '        if not near_body_top:',
    '            return False',
    '        near_page_bottom = (body_bottom_ref - tbl_it["lastY1"]) <= 4.0 * median_lh',
    '        return near_page_bottom',
    '    return False',
    'for p_idx, page_body in body_items:',
    '    for idx_in_page, it in enumerate(page_body):',
    '        if it["type"] == "para" and out and out[-1]["type"] == "table" and should_attach_para_to_table(it, out[-1], idx_in_page == 0):',
    '            prev_tbl = out[-1]',
    '            last_row = prev_tbl["rows"][-1]',
    '            last_idx = next((i for i in range(len(last_row) - 1, -1, -1) if last_row[i]), 0)',
    '            last_row[last_idx] = (last_row[last_idx] + "\\n" + it["text"]).strip()',
    '            prev_tbl.setdefault("lineX0s", []).extend(it.get("lineX0s", []))',
    '            prev_tbl["lastPageIdx"] = it["pageIdx"]',
    '            prev_tbl["lastY1"] = it["bbox"][3]',
    '            prev_tbl["lastY1r"] = it["y1r"]',
    '            if it["pageIdx"] > prev_tbl["pageIdx"]:',
    '                prev_tbl["continuedFromSplit"] = True',
    '            continue',
    '        out.append(it)',
    'with open(sys.argv[2], "w", encoding="utf-8") as f:',
    '    json.dump({"elements": out, "headers": headers, "footers": footers}, f, ensure_ascii=False)'
  ].join('\n');

  await execFileAsync('python', ['-c', pyCode, inputPath, jsonOutPath, allowCrossPageContinuation], {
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
        pageWidth: el.pageWidth,
        compiledRules
      });
      const colWidths = distributeColumnWidths(tableWidthDxa, maxCols);
      const tblGridXml = `<w:tblGrid>${colWidths.map((w) => `<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>`;
      const trs = expandedRows.map((row) => {
        if (row.length === 1 && maxCols > 1) {
          return `<w:tr><w:tc><w:tcPr><w:tcW w:w="${tableWidthDxa}" w:type="dxa"/><w:gridSpan w:val="${maxCols}"/></w:tcPr>${buildParagraphXml(row[0])}</w:tc></w:tr>`;
        }
        const rowCells = row.slice(0, maxCols);
        const tcs = rowCells.map((cellText, cIdx) => {
          const isLastPresent = cIdx === rowCells.length - 1;
          const spanCols = (isLastPresent && rowCells.length < maxCols) ? (maxCols - rowCells.length + 1) : 1;
          let cellW = colWidths[cIdx] ?? colWidths[colWidths.length - 1];
          if (spanCols > 1) {
            cellW = colWidths.slice(cIdx).reduce((sum, w) => sum + w, 0);
          }
          const spanAttr = spanCols > 1 ? `<w:gridSpan w:val="${spanCols}"/>` : '';
          return `<w:tc><w:tcPr><w:tcW w:w="${cellW}" w:type="dxa"/>${spanAttr}</w:tcPr>${buildParagraphXml(cellText)}</w:tc>`;
        }).join('');
        return `<w:tr>${tcs}</w:tr>`;
      }).join('');
      bodyParts.push(`<w:tbl><w:tblPr><w:tblW w:w="${tableWidthDxa}" w:type="dxa"/></w:tblPr>${tblGridXml}${trs}</w:tbl>`);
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

/**
 * L3 边界文档格式归一化入口 (.doc / .docx / .pdf -> 纯 OOXML .docx Buffer)
 * 严禁渗入 L2 内核；非 ZIP 且非可转换 .doc/.pdf 时 Fail-Closed 抛错。
 */
export async function normalizeWordBufferToDocx(inputBuffer, fileName = 'document.docx', options = {}) {
  const buf = Buffer.isBuffer(inputBuffer) ? inputBuffer : Buffer.from(inputBuffer || []);
  if (buf.length === 0) {
    throw new Error(`[UNSUPPORTED_OR_CORRUPT_SOURCE_DOC] 源文档为空: ${fileName}`);
  }
  const compiledRules = compileNormalizationRules(options.sourcePdfNormalizationRules);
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
        await convertPdfToDocxViaPyMuPdf(inputPath, expectedDocxPath, { ...options, compiledRules, timeoutMs });
        converted = fsSync.existsSync(expectedDocxPath);
      } catch (fitzErr) {
        if (/INVALID_NORMALIZATION_REGEX/.test(String(fitzErr?.message || ''))) throw fitzErr;
        console.warn('[source-doc-normalizer] PyMuPDF pdf2docx primary failed, falling back:', fitzErr?.message || fitzErr);
      }
    }

    const loFallbackExec = capability.executable || capability.fallbackExecutable || resolveLibreOfficeExecutable();
    if (!converted && capability.available && loFallbackExec) {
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
        await execFileAsync(loFallbackExec, loArgs, { timeout: timeoutMs, windowsHide: true });
        converted = fsSync.existsSync(expectedDocxPath);
      } catch (err) {
        console.warn('[source-doc-normalizer] LibreOffice source->docx fallback failed:', err?.message || err);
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
        console.warn(`[source-doc-normalizer] COM ${isPdf ? 'pdf2docx' : 'doc2docx'} 转换失败:`, comErr?.message || comErr);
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
        console.warn('[source-doc-normalizer] python pdf2docx unavailable, falling back to PyMuPDF OOXML builder:', pyErr?.message || pyErr);
      }
    }

    if (!converted && isPdf && !usePyMuPdfFirst) {
      try {
        await convertPdfToDocxViaPyMuPdf(inputPath, expectedDocxPath, { ...options, compiledRules, timeoutMs });
        converted = fsSync.existsSync(expectedDocxPath);
      } catch (fitzErr) {
        if (/INVALID_NORMALIZATION_REGEX/.test(String(fitzErr?.message || ''))) throw fitzErr;
        console.warn('[source-doc-normalizer] PyMuPDF pdf2docx fallback failed:', fitzErr?.message || fitzErr);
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
      console.warn('[source-doc-normalizer] src2docx temp dir cleanup warning:', cleanupErr?.message || cleanupErr);
    }
  }
}
