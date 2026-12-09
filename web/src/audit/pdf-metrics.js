import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';

/**
 * Shared L2 PDF physical rendering metrics & text-layout inspection primitives (SSOT).
 * Consumed by four-layer-content-audit, nine-layer-topology-audit, and universal-mechanical-audit.
 */

export function inspectPdfRenderingMetrics(pdfPath) {
  if (!pdfPath || !fs.existsSync(pdfPath)) {
    return {
      available: false,
      file: path.basename(pdfPath || 'unknown.pdf'),
      pageCount: null,
      totalChars: 0,
      lastPageChars: 0,
      emptyLastPage: null,
      pages: [],
      pageChars: [],
      errors: ['PDF_FILE_MISSING']
    };
  }

  const errors = [];
  let pageCount = null;
  const infoRes = spawnSync('pdfinfo', [pdfPath], { encoding: 'utf8' });
  if ((infoRes.status ?? 1) === 0 && infoRes.stdout) {
    const m = infoRes.stdout.match(/Pages:\s*(\d+)/i);
    if (m) pageCount = Number(m[1]);
  } else if (infoRes.error) {
    errors.push(`pdfinfo:${infoRes.error.code || infoRes.error.message}`);
  }

  const txtRes = spawnSync('pdftotext', ['-layout', pdfPath, '-'], {
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024
  });
  if ((txtRes.status ?? 1) === 0) {
    const rawPages = String(txtRes.stdout || '').split('\f');
    const pages = (rawPages.length > 1 && rawPages[rawPages.length - 1].trim() === '')
      ? rawPages.slice(0, -1)
      : rawPages;
    const pageChars = pages.map((p) => p.replace(/\s+/g, '').length);
    const lastPageChars = pageChars.length > 0 ? pageChars[pageChars.length - 1] : 0;
    return {
      available: true,
      file: path.basename(pdfPath),
      pageCount: pageCount ?? pages.length,
      totalChars: pageChars.reduce((a, b) => a + b, 0),
      lastPageChars,
      emptyLastPage: pages.length > 0 && lastPageChars === 0,
      text: pages.join('\n\f'),
      pages,
      pageChars,
      errors
    };
  }
  errors.push(`pdftotext:${txtRes.error?.code || txtRes.stderr?.trim() || `exit_${txtRes.status}`}`);

  // Fallback to Python PyMuPDF when poppler pdftotext is absent on host
  try {
    const pyScript = [
      'import sys, json, pymupdf',
      'doc = pymupdf.open(sys.argv[1])',
      'pages = [pg.get_text("text") or "" for pg in doc]',
      'print(json.dumps({"pageCount": len(doc), "pages": pages}))'
    ].join('\n');
    const raw = execFileSync('python', ['-c', pyScript, pdfPath], {
      encoding: 'utf8',
      timeout: 15000,
      maxBuffer: 20 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe']
    }).trim();
    const parsed = JSON.parse(raw);
    const pages = Array.isArray(parsed?.pages) ? parsed.pages : [];
    const pageChars = pages.map((p) => String(p || '').replace(/\s+/g, '').length);
    const lastPageChars = pageChars.length > 0 ? pageChars[pageChars.length - 1] : 0;
    return {
      available: true,
      file: path.basename(pdfPath),
      pageCount: Number(parsed?.pageCount ?? pages.length),
      totalChars: pageChars.reduce((a, b) => a + b, 0),
      lastPageChars,
      emptyLastPage: pages.length > 0 && lastPageChars === 0,
      text: pages.join('\n'),
      pages,
      pageChars,
      errors
    };
  } catch (pyErr) {
    errors.push(`pymupdf:${pyErr?.code || pyErr?.message || 'unavailable'}`);
  }

  return {
    available: false,
    file: path.basename(pdfPath),
    pageCount,
    totalChars: 0,
    lastPageChars: 0,
    emptyLastPage: null,
    text: '',
    pages: [],
    pageChars: [],
    errors
  };
}

export function inspectPdfPageFillRatios(pdfPath, { topMarginRatio = 0.12, bottomLimitRatio = 0.90 } = {}) {
  const probeErrors = [];
  if (!Number.isFinite(topMarginRatio) || !Number.isFinite(bottomLimitRatio) || topMarginRatio < 0 || topMarginRatio >= bottomLimitRatio || bottomLimitRatio > 1) {
    return { available: false, pageFills: null, errors: ['INVALID_PAGE_FILL_MARGIN_BOUNDS'] };
  }
  if (!pdfPath || !fs.existsSync(pdfPath)) {
    return { available: false, pageFills: null, errors: ['PDF_FILE_MISSING'] };
  }

  try {
    const xml = execFileSync('pdftotext', ['-bbox', pdfPath, '-'], {
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'pipe']
    });
    const pageMatches = [...xml.matchAll(/<page\s+width="([\d.]+)"\s+height="([\d.]+)">([\s\S]*?)<\/page>/g)];
    if (pageMatches.length > 0) {
      const pageFills = pageMatches.map((pm, idx) => {
        const h = Number(pm[2]) || 842;
        const topMargin = h * topMarginRatio;
        const bottomLimit = h * bottomLimitRatio;
        const bodyH = Math.max(1, bottomLimit - topMargin);
        let maxY = topMargin;
        for (const wm of pm[3].matchAll(/<word\s+xMin="[\d.]+"\s+yMin="([\d.]+)"\s+xMax="[\d.]+"\s+yMax="([\d.]+)">/g)) {
          const y1 = Number(wm[1]);
          const y2 = Number(wm[2]);
          if (y1 >= topMargin && y2 <= bottomLimit && y2 > maxY) maxY = y2;
        }
        return { page: idx + 1, fillRatio: Number(((maxY - topMargin) / bodyH).toFixed(3)) };
      });
      return { available: true, pageFills, errors: probeErrors };
    }
    probeErrors.push('pdftotext:empty_bbox_pages');
  } catch (err) {
    probeErrors.push(`pdftotext:${err?.code || err?.message || 'unavailable'}`);
  }

  try {
    const pyScript = [
      'import sys, json, pymupdf',
      'doc = pymupdf.open(sys.argv[1])',
      'top_r, bot_r = float(sys.argv[2]), float(sys.argv[3])',
      'out = []',
      'for i, pg in enumerate(doc):',
      '    h = pg.rect.height or 842.0',
      '    top_m, bot_l = h * top_r, h * bot_r',
      '    body_h = max(1.0, bot_l - top_m)',
      '    bs = [b for b in pg.get_text("blocks") if b[1] >= top_m and b[3] <= bot_l and str(b[4]).strip()]',
      '    max_y = max((b[3] for b in bs), default=top_m)',
      '    out.append({"page": i + 1, "fillRatio": round((max_y - top_m) / body_h, 3)})',
      'print(json.dumps(out))'
    ].join('\n');
    const raw = execFileSync('python', ['-c', pyScript, pdfPath, String(topMarginRatio), String(bottomLimitRatio)], {
      encoding: 'utf8',
      timeout: 15000,
      stdio: ['ignore', 'pipe', 'pipe']
    }).trim();
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return { available: true, pageFills: parsed, errors: probeErrors };
    }
    probeErrors.push('pymupdf:empty_pages');
  } catch (err) {
    probeErrors.push(`pymupdf:${err?.code || err?.message || 'unavailable'}`);
  }

  return { available: false, pageFills: null, errors: probeErrors };
}
