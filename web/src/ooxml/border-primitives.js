import { W_NS, firstChild } from './xml-dom-utils.js';

function electExistingTableBorder(tblNode, sideNames = ['insideH', 'top']) {
  if (!tblNode) return null;
  const tblBorders = firstChild(firstChild(tblNode, 'tblPr'), 'tblBorders');
  if (tblBorders) {
    for (const side of sideNames) {
      const el = firstChild(tblBorders, side);
      const v = el?.getAttributeNS?.(W_NS, 'val') || el?.getAttribute?.(`w:${side}`) || el?.getAttribute?.('w:val');
      if (v && v !== 'none' && v !== 'nil' && v !== 'auto') {
        const rawSz = el.getAttributeNS(W_NS, 'sz') || el.getAttribute('w:sz');
        const sz = (rawSz && Number(rawSz) > 0) ? String(rawSz) : null;
        return { val: v, sz };
      }
    }
  }
  return null;
}

export function enforceTableStandardBorders(record, options = {}) {
  if (!record || record.kind !== 'table') return;
  const tblNode = record.node || record.rows?.[0]?.node?.parentNode;
  if (!tblNode) return;
  const doc = tblNode.ownerDocument;
  if (!doc) return;

  const isBorderlessInnerCols = Boolean(options?.borderlessInnerCols);
  const stdInside = options?.standardInsideBorders || null;
  const outerBorder = options?.outerBorder || {};
  const domOuter = electExistingTableBorder(tblNode, ['top', 'left', 'bottom', 'right']);
  const domInsideH = electExistingTableBorder(tblNode, ['insideH']);
  const domInsideV = electExistingTableBorder(tblNode, ['insideV']);
  const outerVal = outerBorder.val || domOuter?.val || 'single';
  const outerSz = String(outerBorder.sz ?? domOuter?.sz ?? '4');
  const insideHVal = isBorderlessInnerCols ? 'none' : (stdInside?.insideH || domInsideH?.val || outerVal);
  const insideVVal = isBorderlessInnerCols ? 'none' : (stdInside?.insideV || domInsideV?.val || outerVal);
  const hasExternalTitle = Boolean(options?.hasExternalTitle ?? record?.hasExternalTitle);
  const insideSz = (v, fallbackSz = outerSz) => {
    if (v === 'none' || v === 'nil') return '0';
    const num = Number(fallbackSz);
    return (Number.isFinite(num) && num > 0) ? String(fallbackSz) : outerSz;
  };

  // 1. Set table-level tblBorders
  let tblPr = firstChild(tblNode, 'tblPr');
  if (!tblPr) {
    tblPr = doc.createElementNS(W_NS, 'w:tblPr');
    tblNode.insertBefore(tblPr, tblNode.firstChild);
  }
  let tblBorders = firstChild(tblPr, 'tblBorders');
  if (!tblBorders) {
    tblBorders = doc.createElementNS(W_NS, 'w:tblBorders');
    tblPr.appendChild(tblBorders);
  } else {
    while (tblBorders.firstChild) tblBorders.removeChild(tblBorders.firstChild);
  }
  const borderDefs = [
    { name: 'top', val: outerVal, sz: insideSz(outerVal, outerSz) },
    { name: 'left', val: outerVal, sz: insideSz(outerVal, outerSz) },
    { name: 'bottom', val: outerVal, sz: insideSz(outerVal, outerSz) },
    { name: 'right', val: outerVal, sz: insideSz(outerVal, outerSz) },
    { name: 'insideH', val: insideHVal, sz: insideSz(insideHVal, stdInside?.insideHSz ?? stdInside?.sz ?? domInsideH?.sz) },
    { name: 'insideV', val: insideVVal, sz: insideSz(insideVVal, stdInside?.insideVSz ?? stdInside?.sz ?? domInsideV?.sz) }
  ];
  for (const b of borderDefs) {
    const el = doc.createElementNS(W_NS, `w:${b.name}`);
    el.setAttributeNS(W_NS, 'w:val', b.val);
    el.setAttributeNS(W_NS, 'w:sz', b.sz);
    el.setAttributeNS(W_NS, 'w:space', '0');
    el.setAttributeNS(W_NS, 'w:color', 'auto');
    tblBorders.appendChild(el);
  }

  // 2. Per-cell tcBorders across physical DOM tr/tc nodes
  const trNodes = Array.from(tblNode.getElementsByTagNameNS(W_NS, 'tr'));
  const numRows = trNodes.length;
  for (let rIdx = 0; rIdx < numRows; rIdx++) {
    const trNode = trNodes[rIdx];
    const isTitleRow = (!hasExternalTitle && rIdx === 0);
    const isFirstDataRow = hasExternalTitle ? (rIdx === 0) : (rIdx === 1);
    const isLastRow = (rIdx === numRows - 1);

    if (insideHVal === 'none' || insideVVal === 'none' || insideHVal === 'nil' || insideVVal === 'nil') {
      const tblPrEx = firstChild(trNode, 'tblPrEx');
      if (tblPrEx) {
        const b = firstChild(tblPrEx, 'tblBorders');
        if (b) tblPrEx.removeChild(b);
      }
    }

    const tcNodes = Array.from(trNode.getElementsByTagNameNS(W_NS, 'tc'));
    const numCells = tcNodes.length;
    for (let cIdx = 0; cIdx < numCells; cIdx++) {
      const cellNode = tcNodes[cIdx];
      if (!cellNode) continue;

      let tcPr = firstChild(cellNode, 'tcPr');
      if (!tcPr) {
        tcPr = doc.createElementNS(W_NS, 'w:tcPr');
        cellNode.insertBefore(tcPr, cellNode.firstChild);
      }
      let tcBorders = firstChild(tcPr, 'tcBorders');
      if (!tcBorders) {
        tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
        tcPr.appendChild(tcBorders);
      } else {
        while (tcBorders.firstChild) tcBorders.removeChild(tcBorders.firstChild);
      }

      let topVal = insideHVal;
      let bottomVal = insideHVal;
      if (isTitleRow) {
        topVal = outerVal;
        bottomVal = outerVal;
      } else if (isFirstDataRow) {
        topVal = outerVal;
        bottomVal = isLastRow ? outerVal : insideHVal;
      } else if (isLastRow) {
        topVal = insideHVal;
        bottomVal = outerVal;
      }

      const isLeft = (cIdx === 0);
      const isRight = (cIdx === numCells - 1);
      const leftVal = isLeft ? outerVal : insideVVal;
      const rightVal = isRight ? outerVal : insideVVal;

      const cellBorders = [
        { name: 'top', val: topVal, sz: isTitleRow || isFirstDataRow ? outerSz : (stdInside?.insideHSz ?? stdInside?.sz ?? domInsideH?.sz) },
        { name: 'bottom', val: bottomVal, sz: isTitleRow || isLastRow ? outerSz : (stdInside?.insideHSz ?? stdInside?.sz ?? domInsideH?.sz) },
        { name: 'left', val: leftVal, sz: isLeft ? outerSz : (stdInside?.insideVSz ?? stdInside?.sz ?? domInsideV?.sz) },
        { name: 'right', val: rightVal, sz: isRight ? outerSz : (stdInside?.insideVSz ?? stdInside?.sz ?? domInsideV?.sz) }
      ];

      for (const cb of cellBorders) {
        const el = doc.createElementNS(W_NS, `w:${cb.name}`);
        el.setAttributeNS(W_NS, 'w:val', cb.val);
        el.setAttributeNS(W_NS, 'w:sz', insideSz(cb.val, cb.sz));
        el.setAttributeNS(W_NS, 'w:space', '0');
        el.setAttributeNS(W_NS, 'w:color', 'auto');
        tcBorders.appendChild(el);
      }
    }
  }
}



