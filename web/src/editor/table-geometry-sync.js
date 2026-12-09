import { W_NS } from '../ooxml-io.js';
import {
  buildEffectiveTopology,
  resolvePhysicalRowRoleKey
} from '../topology-classification-schema.js';
import {
  shouldApplyRowCantSplit,
  normalizeSingleLineBloatedRowHeight
} from '../topology-pagination-primitives.js';
import {
  electModalBodyLineSpacing,
  electModalBodyVAlign
} from '../topology-audit-primitives.js';
import {
  resolveSectionHasExternalTitle,
  setWAttr,
  setCellVerticalCenter
} from './cell-ops.js';

export function synchronizeSessionTableGeometry({
  session,
  activeTypo = null,
  langFb = {},
  paginationPolicy = null,
  activeUserPolicy = {},
  profile = {},
  deleteRowFn = null
} = {}) {
  const doc = session?.engine?.documentXml;
  if (!doc) return { outlineSectionNumbers: new Set(), nonOutlineRecords: [], stdWidthDxa: null };
  const geom = session.templateProfile?.geometryProfile || {};

  const measureWidthFromSession = () => {
    for (const r of session.engine.records || []) {
      const tbl = r.tableNode || r.node || r.rows?.[0]?.node?.parentNode;
      const w = Number(tbl?.getElementsByTagNameNS(W_NS, 'tblW')?.[0]?.getAttributeNS(W_NS, 'w') || tbl?.getElementsByTagNameNS(W_NS, 'tblW')?.[0]?.getAttribute('w:w'));
      if (Number.isFinite(w) && w > 0) return w;
    }
    return null;
  };
  const measureTwoColFromSession = () => {
    for (const r of session.engine.records || []) {
      const tbl = r.tableNode || r.node || r.rows?.[0]?.node?.parentNode;
      const gcs = Array.from(tbl?.getElementsByTagNameNS(W_NS, 'gridCol') || []);
      if (gcs.length === 2) {
        const ws = gcs.map((g) => Number(g.getAttributeNS(W_NS, 'w') || g.getAttribute('w:w'))).filter((n) => Number.isFinite(n) && n > 0);
        if (ws.length === 2) return ws;
      }
    }
    return null;
  };
  const measureRowHeightFromSession = () => {
    const valSz = Number(activeTypo?.valueFontSize || langFb?.TABLE_VALUE?.sz || session.topology?.docDefaults?.sz || 0);
    if (valSz <= 0) return 0;
    const minSane = Math.round((valSz / 2) * 20 * 0.75);
    const maxSane = Math.round((valSz / 2) * 20 * 3.0);
    const counts = new Map();
    for (const r of session.engine.records || []) {
      const startRow = resolveSectionHasExternalTitle({ record: r, session, sectionNumber: r.sectionNumber }) ? 0 : 1;
      for (let i = startRow; i < (r.rows || []).length; i++) {
        const trPr = r.rows[i]?.node?.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
        const trH = trPr?.getElementsByTagNameNS(W_NS, 'trHeight')?.[0];
        const val = Number(trH?.getAttributeNS(W_NS, 'val') || trH?.getAttribute('w:val') || 0);
        if (val >= minSane && val <= maxSane) counts.set(val, (counts.get(val) || 0) + 1);
      }
    }
    return counts.size > 0
      ? Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0] - b[0])[0][0]
      : 0;
  };
  const measureCellMarginsFromSession = () => {
    const counts = new Map();
    for (const r of session.engine.records || []) {
      const tbl = r.tableNode || r.node || r.rows?.[0]?.node?.parentNode;
      const tcm = tbl?.getElementsByTagNameNS(W_NS, 'tblPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tblCellMar')?.[0];
      if (!tcm) continue;
      const readSide = (side) => {
        const el = tcm.getElementsByTagNameNS(W_NS, side)?.[0];
        const v = Number(el?.getAttributeNS(W_NS, 'w') || el?.getAttribute('w:w'));
        return Number.isFinite(v) ? v : 0;
      };
      const cm = { top: readSide('top'), bottom: readSide('bottom'), left: readSide('left'), right: readSide('right') };
      const key = `${cm.top}:${cm.bottom}:${cm.left}:${cm.right}`;
      counts.set(key, { count: (counts.get(key)?.count || 0) + 1, cm });
    }
    return counts.size > 0 ? Array.from(counts.values()).sort((a, b) => b.count - a.count)[0].cm : null;
  };

  const stdWidthDxa = geom.standardTableWidthDxa || measureWidthFromSession() || null;
  const stdTwoColDxa = geom.standardTwoColGridDxa || measureTwoColFromSession() || null;
  const stdRowHeightDxa = Number(geom.standardRowHeightDxa || session.topology?.geometryProfile?.standardRowHeightDxa || measureRowHeightFromSession() || 0);
  const stdCellMargins = geom.standardCellMargins || session.topology?.geometryProfile?.standardCellMargins || measureCellMarginsFromSession() || null;

  for (const rec of session.engine.records || []) {
    for (const r of rec.rows || []) {
      for (const c of r.cells || []) {
        if (c?.node) c.text = (c.node.textContent || '').trim();
      }
    }
  }

  const outlineSectionNumbers = new Set();
  const nonOutlineRecords = [];
  const defaultValSz = Number(profile?.valueFontSize || langFb?.TABLE_VALUE?.sz || session.topology?.docDefaults?.sz || 0) || null;
  const activePaginationPolicy = paginationPolicy || activeUserPolicy?.paginationPolicy || null;
  session.activePaginationPolicy = activePaginationPolicy;

  const protosForElection = session.topology?.stylePrototypes || profile?.stylePrototypes || null;
  const modalSpacing = electModalBodyLineSpacing(protosForElection, session.topology?.docDefaults);
  const modalBodyVAlign = electModalBodyVAlign(protosForElection);

  for (const record of session.engine.records || []) {
    const secNum = record.sectionNumber;
    if (!Array.isArray(record.rows)) continue;
    const tblNode = record.tableNode || record.node || record.rows?.[0]?.node?.parentNode;
    const hasExtTitle = resolveSectionHasExternalTitle({ record, session, sectionNumber: secNum });
    const bodyStartIdx = hasExtTitle ? 0 : 1;

    const isMostlyTwoColKv = record.rows.filter((r) => (r.cells || []).length <= 2).length > record.rows.length / 2;
    if (session.legacyCompat !== false && isMostlyTwoColKv && tblNode) {
      const trNodes = Array.from(tblNode.getElementsByTagNameNS(W_NS, 'tr'));
      for (let rIdx = bodyStartIdx; rIdx < trNodes.length; rIdx++) {
        const tr = trNodes[rIdx];
        const tcs = Array.from(tr.childNodes).filter((n) => n.nodeType === 1 && n.localName === 'tc');
        const hasCol0VMerge = Boolean(tcs[0]?.getElementsByTagNameNS(W_NS, 'vMerge')?.length);
        if (tcs.length === 3 && !(tcs[0].textContent || '').trim() && !hasCol0VMerge) {
          tr.removeChild(tcs[0]);
          const row = record.rows[rIdx];
          if (row?.cells?.length === 3 && !(row.cells[0]?.text || '').trim()) {
            row.cells.splice(0, 1);
          }
        }
      }
    }

    if (tblNode && stdWidthDxa) {
      let tblPr = tblNode.getElementsByTagNameNS(W_NS, 'tblPr')?.[0];
      if (!tblPr) {
        tblPr = doc.createElementNS(W_NS, 'w:tblPr');
        tblNode.insertBefore(tblPr, tblNode.firstChild);
      }
      let tblW = tblPr.getElementsByTagNameNS(W_NS, 'tblW')?.[0];
      if (!tblW) {
        tblW = doc.createElementNS(W_NS, 'w:tblW');
        tblPr.appendChild(tblW);
      }
      setWAttr(tblW, 'w', stdWidthDxa);
      setWAttr(tblW, 'type', 'dxa');

      const tblGridAll = tblNode.getElementsByTagNameNS(W_NS, 'tblGrid')?.[0];
      const gcs = tblGridAll ? Array.from(tblGridAll.getElementsByTagNameNS(W_NS, 'gridCol')) : [];
      const isMultiColTplToTwoCol = gcs.length >= 3 && record.rows.length > bodyStartIdx && record.rows.slice(bodyStartIdx).every((r) => (r.cells || []).length <= 2);
      if (!isMultiColTplToTwoCol && tblGridAll) {
        const gcWidths = gcs.map((gc) => Number(gc.getAttributeNS(W_NS, 'w') || gc.getAttribute('w:w') || 0));
        const gcSum = gcWidths.reduce((a, b) => a + b, 0);
        if (gcs.length === 2 && Array.isArray(stdTwoColDxa) && stdTwoColDxa.length === 2) {
          setWAttr(gcs[0], 'w', stdTwoColDxa[0]);
          setWAttr(gcs[1], 'w', stdTwoColDxa[1]);
          for (const r of record.rows) {
            const rCells = r.cells || [];
            if (rCells.length === 2) {
              for (let ci = 0; ci < 2; ci++) {
                const tcW = rCells[ci]?.node?.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
                if (tcW) setWAttr(tcW, 'w', stdTwoColDxa[ci]);
              }
            } else if (rCells.length === 1) {
              const tcW = rCells[0]?.node?.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
              if (tcW) setWAttr(tcW, 'w', stdWidthDxa);
            }
          }
        } else if (gcs.length > 0 && gcSum > 0 && gcSum !== stdWidthDxa) {
          const diff = stdWidthDxa - gcSum;
          const lastIdx = gcs.length - 1;
          setWAttr(gcs[lastIdx], 'w', Math.max(400, gcWidths[lastIdx] + diff));
          for (const r of record.rows) {
            const rCells = r.cells || [];
            if (rCells.length === 1 && rCells[0]?.node) {
              const tcW = rCells[0].node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
              if (tcW) setWAttr(tcW, 'w', stdWidthDxa);
            } else if (rCells.length >= 2) {
              const tcWs = rCells.map((c) => Number(c?.node?.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tcW')?.[0]?.getAttributeNS(W_NS, 'w') || c?.node?.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tcW')?.[0]?.getAttribute('w:w') || 0));
              const rSum = tcWs.reduce((a, b) => a + b, 0);
              if (rSum > 0 && rSum !== stdWidthDxa) {
                const lastCellTcW = rCells[rCells.length - 1]?.node?.getElementsByTagNameNS(W_NS, 'tcPr')?.[0]?.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
                if (lastCellTcW) {
                  setWAttr(lastCellTcW, 'w', Math.max(400, tcWs[tcWs.length - 1] + (stdWidthDxa - rSum)));
                }
              }
            }
          }
        }
      }

      if (isMultiColTplToTwoCol && Array.isArray(stdTwoColDxa) && stdTwoColDxa.length === 2) {
        const tblGrid = tblNode.getElementsByTagNameNS(W_NS, 'tblGrid')?.[0];
        if (tblGrid) {
          Array.from(tblGrid.getElementsByTagNameNS(W_NS, 'gridCol')).forEach((gc) => tblGrid.removeChild(gc));
          for (const colW of stdTwoColDxa) {
            const gc = doc.createElementNS(W_NS, 'w:gridCol');
            setWAttr(gc, 'w', colW);
            tblGrid.appendChild(gc);
          }
        }
        for (const r of record.rows) {
          const rCells = r.cells || [];
          if (rCells.length === 1 && rCells[0]?.node) {
            let tcPr = rCells[0].node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
            if (!tcPr) {
              tcPr = doc.createElementNS(W_NS, 'w:tcPr');
              rCells[0].node.insertBefore(tcPr, rCells[0].node.firstChild);
            }
            let gs = tcPr.getElementsByTagNameNS(W_NS, 'gridSpan')?.[0];
            if (!gs) {
              gs = doc.createElementNS(W_NS, 'w:gridSpan');
              tcPr.appendChild(gs);
            }
            setWAttr(gs, 'val', 2);
            let tcW = tcPr.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
            if (!tcW) {
              tcW = doc.createElementNS(W_NS, 'w:tcW');
              tcPr.appendChild(tcW);
            }
            setWAttr(tcW, 'w', stdWidthDxa);
            setWAttr(tcW, 'type', 'dxa');
          } else if (rCells.length === 2) {
            rCells.forEach((c, idx) => {
              if (!c?.node) return;
              let tcPr = c.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
              if (!tcPr) {
                tcPr = doc.createElementNS(W_NS, 'w:tcPr');
                c.node.insertBefore(tcPr, c.node.firstChild);
              }
              Array.from(tcPr.getElementsByTagNameNS(W_NS, 'gridSpan')).forEach((g) => tcPr.removeChild(g));
              let tcW = tcPr.getElementsByTagNameNS(W_NS, 'tcW')?.[0];
              if (!tcW) {
                tcW = doc.createElementNS(W_NS, 'w:tcW');
                tcPr.appendChild(tcW);
              }
              setWAttr(tcW, 'w', stdTwoColDxa[idx]);
              setWAttr(tcW, 'type', 'dxa');
            });
          }
        }
      }
    }

    if (!hasExtTitle && secNum >= 1 && record.rows[0]?.cells?.length > 0) {
      for (const hCell of record.rows[0].cells) {
        const hTxt = (hCell.text || '').trim();
        const garbledPrefixRe = new RegExp(`^[a-zA-Z]{1,3}${secNum}\\s*[.．、]\\s*`);
        if (hTxt && !new RegExp(`^${secNum}\\s*[.．、]`).test(hTxt)) {
          const cleanHTxt = hTxt.replace(garbledPrefixRe, '').trim();
          const tNodes = Array.from(hCell.node?.getElementsByTagNameNS(W_NS, 't') || []);
          const firstNonEmpty = tNodes.find((tn) => (tn.textContent || '').trim().length > 0);
          if (firstNonEmpty) {
            firstNonEmpty.textContent = `${secNum}. ${firstNonEmpty.textContent.trimStart().replace(garbledPrefixRe, '').trimStart()}`;
          }
          hCell.text = `${secNum}. ${cleanHTxt}`;
        }
        for (const hp of Array.from(hCell.node?.getElementsByTagNameNS(W_NS, 'p') || [])) {
          let hpPr = hp.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
          if (!hpPr) {
            hpPr = doc.createElementNS(W_NS, 'w:pPr');
            hp.insertBefore(hpPr, hp.firstChild);
          }
          if (!hpPr.getElementsByTagNameNS(W_NS, 'keepNext')?.[0]) {
            hpPr.appendChild(doc.createElementNS(W_NS, 'w:keepNext'));
          }
        }
      }
      if (record.rows[0]?.node) {
        let hTrPr = record.rows[0].node.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
        if (!hTrPr) {
          hTrPr = doc.createElementNS(W_NS, 'w:trPr');
          record.rows[0].node.insertBefore(hTrPr, record.rows[0].node.firstChild);
        }
        if (!hTrPr.getElementsByTagNameNS(W_NS, 'tblHeader')?.[0]) {
          hTrPr.appendChild(doc.createElementNS(W_NS, 'w:tblHeader'));
        }
        if (!hTrPr.getElementsByTagNameNS(W_NS, 'cantSplit')?.[0]) {
          hTrPr.appendChild(doc.createElementNS(W_NS, 'w:cantSplit'));
        }
        const hdrSz = Number(activeTypo?.headerFontSize || langFb?.SECTION_HEADER?.sz || defaultValSz || 0);
        const hdrFloorDxa = hdrSz > 0 ? Math.round((hdrSz / 2) * 20) : 0;
        const hdrHeightDxa = Number(session.topology?.stylePrototypes?.SECTION_HEADER?.rowHeightDxa || 0)
          || (stdRowHeightDxa > 0 ? Math.max(hdrFloorDxa, stdRowHeightDxa) : 0);
        if (hdrHeightDxa > 0) {
          let hdrTrHeight = hTrPr.getElementsByTagNameNS(W_NS, 'trHeight')?.[0];
          if (!hdrTrHeight) {
            hdrTrHeight = doc.createElementNS(W_NS, 'w:trHeight');
            hTrPr.appendChild(hdrTrHeight);
          }
          setWAttr(hdrTrHeight, 'val', String(hdrHeightDxa));
          const hdrHRule = session.topology?.stylePrototypes?.SECTION_HEADER?.hRule
            || session.topology?.geometryProfile?.rowHeightRule
            || null;
          if (hdrHRule) setWAttr(hdrTrHeight, 'hRule', hdrHRule);
        }
      }
      for (const hCell of record.rows[0].cells || []) {
        if (hCell?.node) setCellVerticalCenter(hCell.node, doc);
      }
    }

    for (let bIdx = bodyStartIdx; bIdx < (record.rows || []).length; bIdx++) {
      const bTr = record.rows[bIdx]?.node;
      if (!bTr) continue;
      let bTrPr = bTr.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
      const keepRowAtomic = shouldApplyRowCantSplit(bTr, {
        rowIndex: bIdx,
        paginationPolicy: activePaginationPolicy,
        defaultFontSizeHalfPt: defaultValSz
      });
      if (!keepRowAtomic) {
        if (bTrPr) {
          Array.from(bTrPr.getElementsByTagNameNS(W_NS, 'cantSplit')).forEach((cs) => bTrPr.removeChild(cs));
        }
      } else {
        if (!bTrPr) {
          bTrPr = doc.createElementNS(W_NS, 'w:trPr');
          bTr.insertBefore(bTrPr, bTr.firstChild);
        }
        if (!bTrPr.getElementsByTagNameNS(W_NS, 'cantSplit')?.[0]) {
          bTrPr.appendChild(doc.createElementNS(W_NS, 'w:cantSplit'));
        }
      }
    }
    const tblPrNode = tblNode?.getElementsByTagNameNS(W_NS, 'tblPr')?.[0];
    if (stdCellMargins && tblPrNode) {
      let tblCellMar = tblPrNode.getElementsByTagNameNS(W_NS, 'tblCellMar')?.[0];
      if (!tblCellMar) {
        tblCellMar = doc.createElementNS(W_NS, 'w:tblCellMar');
        tblPrNode.appendChild(tblCellMar);
      }
      for (const side of ['top', 'left', 'bottom', 'right']) {
        let sideEl = tblCellMar.getElementsByTagNameNS(W_NS, side)?.[0];
        if (!sideEl) {
          sideEl = doc.createElementNS(W_NS, `w:${side}`);
          tblCellMar.appendChild(sideEl);
        }
        setWAttr(sideEl, 'w', String(stdCellMargins[side] ?? 0));
        setWAttr(sideEl, 'type', 'dxa');
      }
    }

    if (typeof deleteRowFn === 'function') {
      const minKeepRows = hasExtTitle ? 1 : 2;
      for (let rIdx = record.rows.length - 1; rIdx >= bodyStartIdx; rIdx--) {
        const rowText = (record.rows[rIdx]?.cells || []).map((c) => (c.text || '').trim()).join('');
        if (!rowText && record.rows.length > minKeepRows) {
          deleteRowFn(session.engine, record, rIdx);
        }
      }
    }

    const bodyRows = record.rows.slice(bodyStartIdx);
    const isPureFullWidthRecord = bodyRows.length > 0 && bodyRows.every((r) => (r.cells || []).length === 1);
    const isFullWidthOutlineRecord = isPureFullWidthRecord && (
      (session.context2?.sections?.[secNum]?.items || []).some((it) => it?.role === 'FULL_WIDTH_STRUCTURED')
      || (session.topology?.sections || []).some((s) => Number(s.sectionNumber) === Number(secNum) && (s.layoutType === 'FULL_WIDTH_OUTLINE' || s.capabilities?.isFullWidthOutline))
    );
    if (isFullWidthOutlineRecord) {
      outlineSectionNumbers.add(secNum);
    } else {
      nonOutlineRecords.push(record);
    }

    const seqRows = [];
    for (let rIdx = bodyStartIdx; rIdx < record.rows.length; rIdx++) {
      const c0 = record.rows[rIdx]?.cells?.[0];
      const t = (c0?.text || '').trim();
      const sm = t.match(/^(\d+)\.(\d+)/);
      if (sm && Number(sm[1]) === secNum) seqRows.push({ rIdx, c0, sub: Number(sm[2]), rawSeq: `${sm[1]}.${sm[2]}` });
    }
    const isSeqOrdered = seqRows.every((sr, idx) => sr.sub === idx + 1);
    if (!isPureFullWidthRecord && seqRows.length > 0 && !isSeqOrdered) {
      seqRows.forEach((sr, idx) => {
        const expectedSeq = `${secNum}.${idx + 1}`;
        if (sr.rawSeq !== expectedSeq && sr.c0?.node) {
          const tNodes = Array.from(sr.c0.node.getElementsByTagNameNS(W_NS, 't'));
          for (const tn of tNodes) {
            if (tn.textContent && tn.textContent.includes(sr.rawSeq)) {
              tn.textContent = tn.textContent.replace(sr.rawSeq, expectedSeq);
              sr.c0.text = sr.c0.text.replace(sr.rawSeq, expectedSeq);
              break;
            }
          }
        }
      });
    }

    const firstMultiColRowIdx = record.rows.findIndex((r, idx) =>
      idx >= bodyStartIdx && (r.cells || []).length >= 3 && (r.cells || []).filter((c) => (c.text || '').trim()).length >= 2
    );
    for (let rIdx = bodyStartIdx; rIdx < record.rows.length; rIdx++) {
      const row = record.rows[rIdx];
      const cells = row.cells || [];
      const rowC0Trim = (cells[0]?.text || '').trim();
      const isRowMultiColHeader = (firstMultiColRowIdx >= bodyStartIdx && rIdx === firstMultiColRowIdx && cells.length >= 3);
      const isRowMultiColData = (cells.length >= 3 && !isRowMultiColHeader && !/^\d+(?:\.\d+)+/.test(rowC0Trim));
      const rowRoleKey = resolvePhysicalRowRoleKey({
        cells,
        isMultiColHeader: isRowMultiColHeader,
        isMultiColData: isRowMultiColData,
        firstCellText: rowC0Trim
      });
      const roleRowHeightDxa = Number(
        session.topology?.stylePrototypes?.[rowRoleKey]?.rowHeightDxa
        || profile?.stylePrototypes?.[rowRoleKey]?.rowHeightDxa
        || stdRowHeightDxa
        || 0
      );
      if (roleRowHeightDxa > 0 && row.node) {
        let trPr = row.node.getElementsByTagNameNS(W_NS, 'trPr')?.[0];
        if (!trPr) {
          trPr = doc.createElementNS(W_NS, 'w:trPr');
          row.node.insertBefore(trPr, row.node.firstChild);
        }
        let trHeight = trPr.getElementsByTagNameNS(W_NS, 'trHeight')?.[0];
        if (!trHeight) {
          trHeight = doc.createElementNS(W_NS, 'w:trHeight');
          trPr.appendChild(trHeight);
        }
        setWAttr(trHeight, 'val', String(roleRowHeightDxa));
        const roleHRule = session.topology?.stylePrototypes?.[rowRoleKey]?.hRule
          || session.topology?.geometryProfile?.rowHeightRule
          || null;
        if (roleHRule) setWAttr(trHeight, 'hRule', roleHRule);
      } else if (row.node) {
        normalizeSingleLineBloatedRowHeight(row.node, {
          stdRowHeightDxa,
          defaultColWidthDxa: Number(stdTwoColDxa?.[1] || stdWidthDxa || 0),
          defaultFontSizeHalfPt: defaultValSz
        });
      }
      const roleLineSp = Number(session.topology?.stylePrototypes?.[rowRoleKey]?.lineSpacing || 0);
      const effSpacing = Number(
        profile?.lineSpacing
        || roleLineSp
        || modalSpacing.lineSpacing
        || session.topology?.docDefaults?.lineSpacing
        || 0
      );
      const effLineRule = profile?.lineRule
        || session.topology?.stylePrototypes?.[rowRoleKey]?.lineRule
        || modalSpacing.lineRule
        || session.topology?.docDefaults?.lineRule
        || 'auto';
      const baseLineSpacing = effSpacing > 0 ? String(effSpacing) : '';
      const kvRule = activeUserPolicy?.roleAuditRules?.[rowRoleKey] || activeUserPolicy?.roleAuditRules?.VALUE || null;
      for (const cell of cells) {
        if (!cell?.node) continue;
        const cellPCount = cell.node.getElementsByTagNameNS(W_NS, 'p').length;
        const isOutlineCell = cells.length === 1 && (cellPCount > 1 || isFullWidthOutlineRecord);
        if (stdCellMargins && !isOutlineCell) {
          const tcPrEl = cell.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
          const oldTcMar = tcPrEl?.getElementsByTagNameNS(W_NS, 'tcMar')?.[0];
          if (oldTcMar) tcPrEl.removeChild(oldTcMar);
        }
        if (cells.length === 2) {
          const roleProtoVAlign = session.topology?.stylePrototypes?.[rowRoleKey]?.vAlign;
          const promotedModalVAlign = (roleProtoVAlign === 'top' && kvRule?.kvVAlignToCenter && modalBodyVAlign === 'center')
            ? 'center'
            : null;
          const targetKvVAlign = promotedModalVAlign
            || roleProtoVAlign
            || profile?.stylePrototypes?.VALUE?.vAlign
            || modalBodyVAlign
            || null;
          if (targetKvVAlign) {
            let tcPr = cell.node.getElementsByTagNameNS(W_NS, 'tcPr')?.[0];
            if (!tcPr) {
              tcPr = doc.createElementNS(W_NS, 'w:tcPr');
              cell.node.insertBefore(tcPr, cell.node.firstChild);
            }
            let vAlignEl = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')?.[0];
            if (!vAlignEl) {
              vAlignEl = doc.createElementNS(W_NS, 'w:vAlign');
              tcPr.appendChild(vAlignEl);
            }
            vAlignEl.setAttributeNS(W_NS, 'w:val', targetKvVAlign);
          }
        }
        for (const pEl of Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'))) {
          let pPrEl = pEl.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
          if (!pPrEl) {
            pPrEl = doc.createElementNS(W_NS, 'w:pPr');
            pEl.insertBefore(pPrEl, pEl.firstChild);
          }
          let spEl = pPrEl.getElementsByTagNameNS(W_NS, 'spacing')?.[0];
          if (!spEl) {
            if (baseLineSpacing) {
              spEl = doc.createElementNS(W_NS, 'w:spacing');
              pPrEl.appendChild(spEl);
              setWAttr(spEl, 'line', baseLineSpacing);
              setWAttr(spEl, 'lineRule', effLineRule);
            }
          } else if (baseLineSpacing) {
            const curLine = Number(spEl.getAttributeNS(W_NS, 'line') || spEl.getAttribute('w:line') || 0);
            const curLineCount = modalSpacing.counts?.get?.(curLine)?.count || 0;
            const shouldUpgradeByModal = Boolean(
              modalSpacing.lineSpacing
              && modalSpacing.lineSpacing === modalSpacing.valueRoleLs
              && modalSpacing.winnerCount > curLineCount
              && Number.isFinite(curLine)
              && curLine > 0
              && curLine < modalSpacing.lineSpacing
            );
            if (!curLine || profile?.lineSpacing || shouldUpgradeByModal) {
              const nextLs = profile?.lineSpacing ? String(profile.lineSpacing) : String(modalSpacing.lineSpacing || baseLineSpacing);
              setWAttr(spEl, 'line', nextLs);
              setWAttr(spEl, 'lineRule', effLineRule);
            }
          }
        }
      }
    }
    session.modifiedSections?.add(secNum);
  }

  return { outlineSectionNumbers, nonOutlineRecords, stdWidthDxa, stdTwoColDxa, stdRowHeightDxa, stdCellMargins };
}


