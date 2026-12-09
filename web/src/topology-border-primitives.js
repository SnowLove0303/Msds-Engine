/**
 * Pure L2 OOXML Table Border & Single-Column Structure Primitives (Zero Hardcoding)
 *
 * Implements WordprocessingML (ECMA-376) table-style -> tblBorders -> cell tcBorders cascade:
 * explicit cell-level <w:tcBorders> (including explicit "none"/"nil" suppression) overrides
 * table-level <w:tblBorders> on interior body seams, and distinguishes bordered single-column
 * multi-row tables from borderless outline containers purely by structural OOXML geometry.
 */

export const BORDER_RESOLUTION_TAG = 'ooxml_tc_effective_v2';
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
// ECMA-376 WML unit invariant (Category 4): 4 eighths-of-a-point = 0.5pt standard grid border
const OOXML_STANDARD_BORDER_SZ_EIGHTHS = 4;

export function isExplicitVisibleBorder(border) {
  const val = String(border?.val || '').trim().toLowerCase();
  return Boolean(val && val !== 'none' && val !== 'nil');
}

function normalizeBorderNode(border) {
  if (!border || typeof border !== 'object') return null;
  const rawVal = String(border.val || '').trim().toLowerCase();
  if (!rawVal) return null;
  const val = rawVal === 'nil' ? 'none' : rawVal;
  return {
    val,
    sz: val === 'none' ? 0 : (border.sz ?? OOXML_STANDARD_BORDER_SZ_EIGHTHS),
    color: border.color || 'auto'
  };
}

function electModalBorder(samples = []) {
  const valid = samples.map(normalizeBorderNode).filter(Boolean);
  if (valid.length === 0) return null;
  const counts = new Map();
  for (const b of valid) {
    const key = `${b.val}:${b.sz ?? ''}:${b.color || 'auto'}`;
    const entry = counts.get(key) || { count: 0, border: b };
    entry.count += 1;
    counts.set(key, entry);
  }
  const ranked = Array.from(counts.values()).sort((a, b) => b.count - a.count);
  return ranked[0].border;
}

/**
 * Resolve effective interior table borders (`insideH`, `insideV`) by cascading
 * optional table-style defaults, explicit table-level `tblBorders`, and interior
 * body-row cell seams (`tcBorders`, where explicit `none`/`nil` also votes and
 * suppresses inherited table borders), excluding title-row and outer perimeters.
 */
export function resolveEffectiveTableInsideBorders(tblBorders = null, rowsTopology = [], options = {}) {
  const styleBase = options?.styleTblBorders && typeof options.styleTblBorders === 'object' ? options.styleTblBorders : {};
  const explicitTbl = tblBorders && typeof tblBorders === 'object' ? tblBorders : {};
  const base = {
    top: explicitTbl.top || styleBase.top || null,
    bottom: explicitTbl.bottom || styleBase.bottom || null,
    left: explicitTbl.left || styleBase.left || null,
    right: explicitTbl.right || styleBase.right || null,
    insideH: explicitTbl.insideH || styleBase.insideH || null,
    insideV: explicitTbl.insideV || styleBase.insideV || null
  };

  const rows = Array.isArray(rowsTopology) ? rowsTopology : [];
  const bodyStartIdx = options?.hasExternalTitle ? 0 : 1;

  const horizontalSeamSamples = [];
  for (let r = bodyStartIdx; r < rows.length - 1; r++) {
    const curCells = rows[r]?.cells || [];
    const nxtCells = rows[r + 1]?.cells || [];
    for (const c of curCells) {
      const b = c?.styleProto?.tcBorders?.bottom;
      if (b) horizontalSeamSamples.push(b);
    }
    for (const c of nxtCells) {
      const b = c?.styleProto?.tcBorders?.top;
      if (b) horizontalSeamSamples.push(b);
    }
  }

  const verticalSeamSamples = [];
  for (let r = bodyStartIdx; r < rows.length; r++) {
    const cells = rows[r]?.cells || [];
    if (cells.length < 2) continue;
    for (let c = 0; c < cells.length - 1; c++) {
      const rightB = cells[c]?.styleProto?.tcBorders?.right;
      const leftB = cells[c + 1]?.styleProto?.tcBorders?.left;
      if (rightB) verticalSeamSamples.push(rightB);
      if (leftB) verticalSeamSamples.push(leftB);
    }
  }

  const modalCellH = electModalBorder(horizontalSeamSamples);
  const modalCellV = electModalBorder(verticalSeamSamples);

  const effectiveInsideH = modalCellH || base.insideH || { val: 'none', sz: null, color: 'auto' };
  const effectiveInsideV = modalCellV || base.insideV || { val: 'none', sz: null, color: 'auto' };

  return {
    ...base,
    insideH: effectiveInsideH,
    insideV: effectiveInsideV
  };
}

/**
 * Inspect live DOM `<w:tcBorders>` on multi-row single-column body rows to detect
 * runtime seamless outline decomposition (`bottom="none"` / `top="none"` between blocks).
 */
export function hasExplicitBorderlessDomBodySeams(bodyRows = []) {
  const rows = Array.isArray(bodyRows) ? bodyRows : [];
  if (rows.length < 2 || !rows.every((r) => (r?.cells || []).length === 1)) return false;
  const seamVals = [];
  for (let i = 0; i < rows.length - 1; i++) {
    const curTc = rows[i]?.cells?.[0]?.node;
    const nxtTc = rows[i + 1]?.cells?.[0]?.node;
    const curBot = curTc?.getElementsByTagNameNS?.(W_NS, 'tcBorders')?.[0]?.getElementsByTagNameNS?.(W_NS, 'bottom')?.[0];
    const nxtTop = nxtTc?.getElementsByTagNameNS?.(W_NS, 'tcBorders')?.[0]?.getElementsByTagNameNS?.(W_NS, 'top')?.[0];
    for (const el of [curBot, nxtTop]) {
      if (!el) continue;
      const val = (el.getAttributeNS?.(W_NS, 'val') || el.getAttribute?.('w:val') || '').trim().toLowerCase();
      if (val) seamVals.push({ val });
    }
  }
  const elected = electModalBorder(seamVals);
  return Boolean(elected && elected.val === 'none');
}

/**
 * Classify a single-column body table strictly from physical geometry & effective borders:
 * multi-row (`bodyRows.length >= 2`) tables with explicit horizontal dividers represent
 * row-delimited tabular content (`FULL_WIDTH_EXPLANATION`), whereas borderless or
 * single-container outline sections represent `FULL_WIDTH_OUTLINE`.
 */
export function classifySingleColTableStructure({ bodyRows = [], effectiveBorders = null } = {}) {
  const rows = Array.isArray(bodyRows) ? bodyRows : [];
  const hasExplicitInnerRowBorders = rows.length >= 2 && isExplicitVisibleBorder(effectiveBorders?.insideH);
  if (hasExplicitInnerRowBorders) {
    return {
      layoutType: 'FULL_WIDTH_EXPLANATION',
      isFullWidthOutline: false,
      hasExplicitInnerRowBorders: true
    };
  }
  return {
    layoutType: 'FULL_WIDTH_OUTLINE',
    isFullWidthOutline: true,
    hasExplicitInnerRowBorders: false
  };
}

/**
 * Single SSOT predicate shared by template-editor saveSession and parameter audit
 * to decide whether a table is borderless inside (either runtime outline-morphed,
 * non-row-bordered FULL_WIDTH_OUTLINE, 1x1 zero-seam container, or explicit none).
 */
export function isTableExplicitlyBorderless({ tplSec = null, bodyRows = [], isOutlineContext = false } = {}) {
  const rows = Array.isArray(bodyRows) ? bodyRows : [];
  const isAllSingleColBody = rows.length > 0 && rows.every((r) => (r.cells || []).length === 1);

  if (isOutlineContext && isAllSingleColBody) {
    return true;
  }

  if (tplSec?.capabilities?.hasExplicitInnerRowBorders) {
    return false;
  }

  if (tplSec?.layoutType === 'FULL_WIDTH_OUTLINE' || tplSec?.capabilities?.isFullWidthOutline) {
    return true;
  }

  if (rows.length === 1 && (rows[0]?.cells || []).length === 1) {
    return true;
  }

  if (isExplicitVisibleBorder(tplSec?.borders?.insideH)) {
    return false;
  }

  const insideHVal = tplSec?.borders?.insideH?.val;
  const insideVVal = tplSec?.borders?.insideV?.val;
  return Boolean(insideHVal === 'none' && insideVVal === 'none' && isAllSingleColBody);
}

/**
 * Resolve runtime border mode and effective interior borders for table/row writes,
 * ensuring semantic/runtime outline decomposition overrides template row dividers while
 * preventing stray DOM cell seams from stripping explicit template row borders.
 */
export function resolveRuntimeTableBorderPolicy({
  tplSec = null,
  bodyRows = [],
  hasSemanticOutline = false,
  standardInsideBorders = null
} = {}) {
  const rows = Array.isArray(bodyRows) ? bodyRows : [];
  const isOutlineContext = Boolean(
    hasSemanticOutline
    || (!tplSec?.capabilities?.hasExplicitInnerRowBorders && hasExplicitBorderlessDomBodySeams(rows))
  );
  const borderlessInnerCols = isTableExplicitlyBorderless({ tplSec, bodyRows: rows, isOutlineContext });
  const hasVisibleTplInsideH = isExplicitVisibleBorder(tplSec?.borders?.insideH);
  const hasVisibleTplInsideV = isExplicitVisibleBorder(tplSec?.borders?.insideV);
  const innerHVal = hasVisibleTplInsideH
    ? tplSec.borders.insideH.val
    : (standardInsideBorders?.insideH || 'single');
  const sectionInsideBorders = (!borderlessInnerCols && (hasVisibleTplInsideH || hasVisibleTplInsideV))
    ? {
        ...(standardInsideBorders || {}),
        ...(hasVisibleTplInsideH ? {
          insideH: tplSec.borders.insideH.val,
          insideHSz: tplSec.borders.insideH.sz ?? standardInsideBorders?.insideHSz ?? OOXML_STANDARD_BORDER_SZ_EIGHTHS
        } : {}),
        ...(hasVisibleTplInsideV ? {
          insideV: tplSec.borders.insideV.val,
          insideVSz: tplSec.borders.insideV.sz ?? standardInsideBorders?.insideVSz ?? OOXML_STANDARD_BORDER_SZ_EIGHTHS
        } : {})
      }
    : standardInsideBorders;

  return {
    isOutlineContext,
    borderlessInnerCols,
    borderMode: borderlessInnerCols ? 'outer_only' : 'all',
    innerHVal,
    sectionInsideBorders
  };
}

/**
 * Compute per-row full-width cell border options (`borderMode`, `topBorder`, `bottomBorder`)
 * shared identically by `writeFullWidthSection` and `morphToFullWidth`.
 */
export function resolveFullWidthRowBorderOptions({
  tplSec = null,
  bodyRows = [],
  rowIndex = 1,
  totalRows = 1,
  hasExternalTitle = null,
  outerBorderVal = 'single',
  hasRuntimeOutline = false,
  isExplicitOutlineOp = false,
  standardInsideBorders = null
} = {}) {
  const { borderlessInnerCols, borderMode, innerHVal } = resolveRuntimeTableBorderPolicy({
    tplSec,
    bodyRows,
    hasSemanticOutline: Boolean(hasRuntimeOutline || isExplicitOutlineOp),
    standardInsideBorders
  });
  const extTitle = hasExternalTitle !== null && hasExternalTitle !== undefined
    ? Boolean(hasExternalTitle)
    : Boolean(tplSec?.hasExternalTitle);
  const bodyStartIdx = extTitle ? 0 : 1;
  const isFirstBodyRow = rowIndex === bodyStartIdx;
  const isLastRow = rowIndex === Math.max(0, totalRows - 1);
  return {
    borderMode,
    ...(!borderlessInnerCols ? {
      topBorder: isFirstBodyRow ? outerBorderVal : innerHVal,
      bottomBorder: isLastRow ? outerBorderVal : innerHVal
    } : {})
  };
}
