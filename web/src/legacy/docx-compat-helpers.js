import {
  W_NS,
  applyStandardHangingIndent,
  refreshCellText,
  transferDrawingNodesToParagraph
} from '../ooxml-io.js';

/**
 * Legacy OOXML Compatibility Helpers (moved out of L2 pure ooxml-io.js per [ISSUE-12]).
 * Preserved solely for legacy/* callers and legacy standalone regression suites.
 * New core pipelines MUST use EffectiveTopology + universal-editor-primitives.js (`renderUniversalFullWidthRow`).
 */

export function suppressOversizedRowHeights(engine) {
  if (!engine?.documentXml) return;
  const szNodes = Array.from(engine.documentXml.getElementsByTagNameNS(W_NS, 'sz') || []);
  for (const node of szNodes) {
    const val = parseInt(node.getAttributeNS(W_NS, 'val') || node.getAttribute('w:val') || '0', 10);
    if (val > 28) {
      const p = node.parentNode?.parentNode;
      const tNodes = p ? Array.from(p.getElementsByTagNameNS(W_NS, 't')) : [];
      const text = tNodes.map((t) => t.textContent || '').join('').trim();
      if (!text || text.length < 30) {
        node.setAttributeNS(W_NS, 'w:val', '24');
      }
    }
  }
  const szCsNodes = Array.from(engine.documentXml.getElementsByTagNameNS(W_NS, 'szCs') || []);
  for (const node of szCsNodes) {
    const val = parseInt(node.getAttributeNS(W_NS, 'val') || node.getAttribute('w:val') || '0', 10);
    if (val > 28) {
      const p = node.parentNode?.parentNode;
      const tNodes = p ? Array.from(p.getElementsByTagNameNS(W_NS, 't')) : [];
      const text = tNodes.map((t) => t.textContent || '').join('').trim();
      if (!text || text.length < 30) {
        node.setAttributeNS(W_NS, 'w:val', '24');
      }
    }
  }
}

export function formatSection9LabelCell(cell, numberStr, labelText, isEnglish = false, options = {}) {
  if (!cell?.node) return;
  applyStandardHangingIndent(cell, '420', '420');
  const ps = Array.from(cell.node.getElementsByTagNameNS(W_NS, 'p'));
  if (ps.length === 0) return;
  const p = ps[0];
  const pNumPrs = Array.from(p.getElementsByTagNameNS(W_NS, 'numPr'));
  pNumPrs.forEach((n) => n.parentNode?.removeChild(n));
  for (let i = 1; i < ps.length; i++) {
    ps[i].parentNode?.removeChild(ps[i]);
  }
  const existingRuns = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
  existingRuns.forEach((r) => p.removeChild(r));
  const localRuns = Array.from(p.getElementsByTagName('r'));
  localRuns.forEach((r) => p.removeChild(r));

  if (isEnglish) {
    let cleanLabel = String(labelText || '').replace(/：/g, ':').trim();
    const canonicalRules = Array.isArray(options?.enLabelCanonicalRules) ? options.enLabelCanonicalRules : [];
    let matchedCanonical = false;
    for (const rule of canonicalRules) {
      if (!rule?.pattern || !rule?.replacement) continue;
      if (new RegExp(rule.pattern, rule.flags || 'i').test(cleanLabel)) {
        cleanLabel = (rule.tempUnitReplacement && /\/[℃°]C?/i.test(cleanLabel))
          ? rule.tempUnitReplacement
          : rule.replacement;
        matchedCanonical = true;
        break;
      }
    }
    if (!matchedCanonical && !cleanLabel.endsWith(':')) {
      cleanLabel += ':';
    }

    const r1 = p.ownerDocument.createElementNS(W_NS, 'w:r');
    const rPr1 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
    const rFonts1 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
    rFonts1.setAttributeNS(W_NS, 'w:ascii', 'Arial');
    rFonts1.setAttributeNS(W_NS, 'w:hAnsi', 'Arial');
    rFonts1.setAttributeNS(W_NS, 'w:eastAsia', 'Arial');
    rFonts1.setAttributeNS(W_NS, 'w:cs', 'Arial');
    rPr1.appendChild(rFonts1);
    rPr1.appendChild(p.ownerDocument.createElementNS(W_NS, 'w:b'));
    const sz1 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
    sz1.setAttributeNS(W_NS, 'w:val', '19');
    rPr1.appendChild(sz1);
    const szCs1 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
    szCs1.setAttributeNS(W_NS, 'w:val', '19');
    rPr1.appendChild(szCs1);
    r1.appendChild(rPr1);

    const t1 = p.ownerDocument.createElementNS(W_NS, 'w:t');
    t1.textContent = numberStr;
    r1.appendChild(t1);
    r1.appendChild(p.ownerDocument.createElementNS(W_NS, 'w:tab'));
    p.appendChild(r1);

    const r2 = p.ownerDocument.createElementNS(W_NS, 'w:r');
    const rPr2 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
    const rFonts2 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
    rFonts2.setAttributeNS(W_NS, 'w:ascii', 'Arial');
    rFonts2.setAttributeNS(W_NS, 'w:hAnsi', 'Arial');
    rFonts2.setAttributeNS(W_NS, 'w:eastAsia', 'Arial');
    rFonts2.setAttributeNS(W_NS, 'w:cs', 'Arial');
    rPr2.appendChild(rFonts2);
    rPr2.appendChild(p.ownerDocument.createElementNS(W_NS, 'w:b'));
    const sz2 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
    sz2.setAttributeNS(W_NS, 'w:val', '19');
    rPr2.appendChild(sz2);
    const szCs2 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
    szCs2.setAttributeNS(W_NS, 'w:val', '19');
    rPr2.appendChild(szCs2);
    r2.appendChild(rPr2);

    const t2 = p.ownerDocument.createElementNS(W_NS, 'w:t');
    t2.textContent = cleanLabel;
    r2.appendChild(t2);
    p.appendChild(r2);

    refreshCellText(cell);
    return;
  }

  const r1 = p.ownerDocument.createElementNS(W_NS, 'w:r');
  const rPr1 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
  const rFonts1 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
  rFonts1.setAttributeNS(W_NS, 'w:hint', 'eastAsia');
  rFonts1.setAttributeNS(W_NS, 'w:ascii', 'Times New Roman');
  rFonts1.setAttributeNS(W_NS, 'w:hAnsi', 'Times New Roman');
  rFonts1.setAttributeNS(W_NS, 'w:eastAsia', '宋体');
  rFonts1.setAttributeNS(W_NS, 'w:cs', 'Times New Roman');
  rPr1.appendChild(rFonts1);
  rPr1.appendChild(p.ownerDocument.createElementNS(W_NS, 'w:b'));
  const sz1 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
  sz1.setAttributeNS(W_NS, 'w:val', '21');
  rPr1.appendChild(sz1);
  const szCs1 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
  szCs1.setAttributeNS(W_NS, 'w:val', '21');
  rPr1.appendChild(szCs1);
  r1.appendChild(rPr1);

  const t1 = p.ownerDocument.createElementNS(W_NS, 'w:t');
  t1.textContent = numberStr;
  r1.appendChild(t1);
  r1.appendChild(p.ownerDocument.createElementNS(W_NS, 'w:tab'));
  p.appendChild(r1);

  const r2 = p.ownerDocument.createElementNS(W_NS, 'w:r');
  const rPr2 = p.ownerDocument.createElementNS(W_NS, 'w:rPr');
  const rFonts2 = p.ownerDocument.createElementNS(W_NS, 'w:rFonts');
  rFonts2.setAttributeNS(W_NS, 'w:hint', 'eastAsia');
  rFonts2.setAttributeNS(W_NS, 'w:ascii', 'Times New Roman');
  rFonts2.setAttributeNS(W_NS, 'w:hAnsi', 'Times New Roman');
  rFonts2.setAttributeNS(W_NS, 'w:eastAsia', '宋体');
  rFonts2.setAttributeNS(W_NS, 'w:cs', 'Times New Roman');
  rPr2.appendChild(rFonts2);
  rPr2.appendChild(p.ownerDocument.createElementNS(W_NS, 'w:b'));
  const sz2 = p.ownerDocument.createElementNS(W_NS, 'w:sz');
  sz2.setAttributeNS(W_NS, 'w:val', '24');
  rPr2.appendChild(sz2);
  const szCs2 = p.ownerDocument.createElementNS(W_NS, 'w:szCs');
  szCs2.setAttributeNS(W_NS, 'w:val', '24');
  rPr2.appendChild(szCs2);
  r2.appendChild(rPr2);

  let cleanLabel = String(labelText || '').trim();
  const skipColon = Array.isArray(options?.noTrailingColonExceptions)
    ? options.noTrailingColonExceptions.some((ex) => ex && cleanLabel.includes(ex))
    : cleanLabel.includes('其他信息');
  if (!/[：:]$/.test(cleanLabel) && !skipColon) {
    cleanLabel += '：';
  }
  const t2 = p.ownerDocument.createElementNS(W_NS, 'w:t');
  t2.textContent = cleanLabel;
  r2.appendChild(t2);
  p.appendChild(r2);

  refreshCellText(cell);
}

export function renderFullWidthRow(record, rowIndex, content, options = {}) {
  if (!record || record.kind !== 'table') return;
  const row = record.rows[rowIndex];
  if (!row?.node) return;

  const doc = row.node.ownerDocument;
  const totalCols = (record.structure?.gridWidthsTwips?.length) || record.columns || 2;
  const totalWidth = options.totalWidth || (record.structure?.gridWidthsTwips || []).reduce((sum, w) => sum + (Number(w) || 0), 0) || null;

  const existingTcs = Array.from(row.node.getElementsByTagNameNS(W_NS, 'tc'));
  existingTcs.forEach((tc) => row.node.removeChild(tc));

  const tcNode = doc.createElementNS(W_NS, 'w:tc');
  row.node.appendChild(tcNode);

  const tcPr = doc.createElementNS(W_NS, 'w:tcPr');
  tcNode.appendChild(tcPr);

  if (totalWidth) {
    const tcW = doc.createElementNS(W_NS, 'w:tcW');
    tcW.setAttributeNS(W_NS, 'w:w', String(totalWidth));
    tcW.setAttributeNS(W_NS, 'w:type', 'dxa');
    tcPr.appendChild(tcW);
  }

  const spanVal = options.gridSpan || totalCols;
  if (spanVal > 1) {
    const gridSpan = doc.createElementNS(W_NS, 'w:gridSpan');
    gridSpan.setAttributeNS(W_NS, 'w:val', String(spanVal));
    tcPr.appendChild(gridSpan);
  }

  const vAlign = doc.createElementNS(W_NS, 'w:vAlign');
  vAlign.setAttributeNS(W_NS, 'w:val', 'center');
  tcPr.appendChild(vAlign);

  if (options.cellMargins && typeof options.cellMargins === 'object') {
    const tcMar = doc.createElementNS(W_NS, 'w:tcMar');
    for (const side of ['top', 'bottom', 'left', 'right']) {
      if (options.cellMargins[side] !== undefined && options.cellMargins[side] !== null) {
        const el = doc.createElementNS(W_NS, `w:${side}`);
        el.setAttributeNS(W_NS, 'w:w', String(options.cellMargins[side]));
        el.setAttributeNS(W_NS, 'w:type', 'dxa');
        tcMar.appendChild(el);
      }
    }
    tcPr.appendChild(tcMar);
  }

  if (options.borders !== false) {
    const tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
    tcPr.appendChild(tcBorders);
    const outerOnly = options.borderMode === 'outer_only';
    let topVal = options.topBorder || (outerOnly ? 'none' : 'dotted');
    let bottomVal = options.bottomBorder || (outerOnly ? 'none' : 'dotted');
    const leftVal = options.leftBorder || 'single';
    const rightVal = options.rightBorder || 'single';

    if (outerOnly) {
      const isFirstDataRow = (rowIndex === 1);
      const isLastRow = (rowIndex === (record.rows?.length || 1) - 1);
      if (isFirstDataRow) {
        topVal = 'single';
        bottomVal = isLastRow ? 'single' : 'none';
      } else if (isLastRow) {
        topVal = 'none';
        bottomVal = 'single';
      } else {
        topVal = 'none';
        bottomVal = 'none';
      }
    }

    const cellBorders = [
      { name: 'top', val: topVal },
      { name: 'bottom', val: bottomVal },
      { name: 'left', val: leftVal },
      { name: 'right', val: rightVal }
    ];

    for (const cb of cellBorders) {
      const el = doc.createElementNS(W_NS, `w:${cb.name}`);
      el.setAttributeNS(W_NS, 'w:val', cb.val);
      el.setAttributeNS(W_NS, 'w:color', 'auto');
      el.setAttributeNS(W_NS, 'w:sz', cb.val === 'none' ? '0' : '4');
      el.setAttributeNS(W_NS, 'w:space', '0');
      tcBorders.appendChild(el);
    }
  }

  if (content !== undefined && content !== null) {
    const rawParagraphs = Array.isArray(content) ? content : String(content).split(/\r?\n/);
    const outlinePolicy = options.outlinePolicy || {};
    const alignMode = outlinePolicy.alignMode || 'hang_with_parent_prefix';
    const fullWidthAlign = outlinePolicy.fullWidthAlign || 'left';
    const indentStepDxa = Number(outlinePolicy.indentStepDxa || 360);
    const spaceBeforeDxa = String(outlinePolicy.spaceBeforeDxa ?? 160);

    const s2BaseIndent = options.isEnglish ? '317' : '480';
    const resolvePolicyIndent = (level) => {
      if (alignMode === 'flat' || level <= 0) return null;
      const topoTiers = Array.isArray(outlinePolicy.indentTiersDxa) && outlinePolicy.indentTiersDxa.length > 0
        ? outlinePolicy.indentTiersDxa.map(Number).filter((n) => Number.isFinite(n) && n >= 0)
        : null;
      if (alignMode === 'topology_tiers' && topoTiers && topoTiers.length > 1) {
        return String(topoTiers[Math.min(level, topoTiers.length - 1)]);
      }
      const tier1 = (topoTiers && topoTiers[1] > 0) ? topoTiers[1] : Number(s2BaseIndent);
      return String(tier1 + (level - 1) * indentStepDxa);
    };

    for (let pIdx = 0; pIdx < rawParagraphs.length; pIdx++) {
      const pItem = rawParagraphs[pIdx];
      if (pItem && typeof pItem === 'object' && pItem.isDrawing) {
        const pNode = doc.createElementNS(W_NS, 'w:p');
        const pPr = doc.createElementNS(W_NS, 'w:pPr');
        const jc = doc.createElementNS(W_NS, 'w:jc');
        jc.setAttributeNS(W_NS, 'w:val', fullWidthAlign === 'inherit' ? 'left' : fullWidthAlign);
        pPr.appendChild(jc);
        if (options.drawingIndentDxa || outlinePolicy.indentStepDxa) {
          const ind = doc.createElementNS(W_NS, 'w:ind');
          ind.setAttributeNS(W_NS, 'w:left', String(options.drawingIndentDxa || resolvePolicyIndent(2) || 0));
          pPr.appendChild(ind);
        }
        pNode.appendChild(pPr);
        transferDrawingNodesToParagraph(pItem.srcEngine, options.targetEngine || record.engine, pItem.drawingNodes, pNode, pItem.overrideImageBytes, pItem.overrideExt);
        tcNode.appendChild(pNode);
        continue;
      }
      const pText = typeof pItem === 'string' ? pItem : String(pItem?.text || '');
      const pNode = doc.createElementNS(W_NS, 'w:p');
      const pPr = doc.createElementNS(W_NS, 'w:pPr');
      const trimmed = pText.trim();

      if (fullWidthAlign !== 'inherit') {
        const jc = doc.createElementNS(W_NS, 'w:jc');
        jc.setAttributeNS(W_NS, 'w:val', fullWidthAlign);
        pPr.appendChild(jc);
      }

      const lineMeta = (Array.isArray(options.lineMetas))
        ? options.lineMetas.find((m) => String(m.textCn || '').trim() === trimmed || String(m.textEn || '').trim() === trimmed)
        : null;

      const spacing = doc.createElementNS(W_NS, 'w:spacing');
      spacing.setAttributeNS(W_NS, 'w:line', String(outlinePolicy.lineSpacing || 300));
      spacing.setAttributeNS(W_NS, 'w:lineRule', outlinePolicy.lineRule || 'auto');
      if (options.paragraphSpacingBeforeDxa && pIdx > 0) {
        spacing.setAttributeNS(W_NS, 'w:before', String(options.paragraphSpacingBeforeDxa));
      } else if (lineMeta?.hierarchyLevel === 0 && pIdx > 0) {
        spacing.setAttributeNS(W_NS, 'w:before', spaceBeforeDxa);
      }
      pPr.appendChild(spacing);

      const seqPrefixMatch = (lineMeta && lineMeta.hierarchyLevel === 0)
        ? trimmed.match(/^(\d+(?:\.\d+)+)\s+(.*)$/)
        : null;
      if (lineMeta && lineMeta.hierarchyLevel !== undefined) {
        if (seqPrefixMatch) {
          const tier1 = String(resolvePolicyIndent(1) || s2BaseIndent);
          const ind = doc.createElementNS(W_NS, 'w:ind');
          ind.setAttributeNS(W_NS, 'w:left', tier1);
          ind.setAttributeNS(W_NS, 'w:hanging', tier1);
          pPr.appendChild(ind);
        } else {
          const topoIndent = lineMeta.roleParam?.indentDxa;
          const targetInd = (Number.isFinite(Number(topoIndent)) && Number(topoIndent) >= 240)
            ? String(topoIndent)
            : resolvePolicyIndent(lineMeta.hierarchyLevel);
          if (targetInd && targetInd !== '0') {
            const ind = doc.createElementNS(W_NS, 'w:ind');
            ind.setAttributeNS(W_NS, 'w:left', targetInd);
            pPr.appendChild(ind);
          }
        }
      } else if (options.leftIndentTwips || options.indentDxa) {
        const ind = doc.createElementNS(W_NS, 'w:ind');
        ind.setAttributeNS(W_NS, 'w:left', String(options.leftIndentTwips || options.indentDxa));
        pPr.appendChild(ind);
      }

      pNode.appendChild(pPr);

      let runSpecs = [];
      if (lineMeta && lineMeta.outlineRole) {
        const prefixRuns = seqPrefixMatch
          ? [{ text: seqPrefixMatch[1], bold: Boolean(lineMeta.boldLabel) }, { tab: true, bold: Boolean(lineMeta.boldLabel) }]
          : [];
        const bodyText = seqPrefixMatch ? seqPrefixMatch[2] : pText;
        if (lineMeta.boldLabel && lineMeta.boldValue) {
          runSpecs = [...prefixRuns, { text: bodyText, bold: true }];
        } else if (lineMeta.boldLabel && !lineMeta.boldValue) {
          const kv = bodyText.match(/^([^：:]+[：:])\s*(.*)$/);
          if (kv) {
            runSpecs = [...prefixRuns, { text: kv[1], bold: true }];
            if (kv[2] && kv[2].trim()) {
              const separator = options.isEnglish ? ' ' : '';
              runSpecs.push({ text: separator + kv[2].trim(), bold: false });
            }
          } else {
            runSpecs = [...prefixRuns, { text: bodyText, bold: true }];
          }
        } else {
          runSpecs = [...prefixRuns, { text: bodyText, bold: false }];
        }
      } else {
        const genKvMatch = pText.match(/^([^：:\n]+[：:])\s*(.*)$/);
        if (options.boldSubheaders && genKvMatch) {
          const sep = options.isEnglish ? ' ' : '';
          runSpecs = [{ text: genKvMatch[1], bold: true }];
          if (genKvMatch[2]) {
            runSpecs.push({ text: sep + genKvMatch[2], bold: false });
          }
        } else if (options.bold) {
          runSpecs = [{ text: pText, bold: true }];
        } else {
          const customSubRe = options.subHeaderBoldPattern
            ? new RegExp(options.subHeaderBoldPattern, 'i')
            : null;
          const isBold = customSubRe
            ? customSubRe.test(trimmed)
            : (/^\d+\.\d+/.test(trimmed) || /^[^：:\n]{1,36}[：:]\s*$/.test(trimmed));
          runSpecs = [{ text: pText, bold: Boolean(options.boldSubheaders && isBold) }];
        }
      }

      for (const rSpec of runSpecs) {
        const rNode = doc.createElementNS(W_NS, 'w:r');
        const rPr = doc.createElementNS(W_NS, 'w:rPr');
        const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
        const fontAscii = options.isEnglish ? 'Arial' : (options.isSection11 ? '宋体' : 'Times New Roman');
        const fontEastAsia = options.isEnglish ? 'Arial' : '宋体';
        if (options.isEnglish) {
          rFonts.setAttributeNS(W_NS, 'w:ascii', 'Arial');
          rFonts.setAttributeNS(W_NS, 'w:hAnsi', 'Arial');
          rFonts.setAttributeNS(W_NS, 'w:eastAsia', 'Arial');
          rFonts.setAttributeNS(W_NS, 'w:cs', 'Arial');
        } else {
          rFonts.setAttributeNS(W_NS, 'w:hint', 'eastAsia');
          rFonts.setAttributeNS(W_NS, 'w:ascii', fontAscii);
          rFonts.setAttributeNS(W_NS, 'w:hAnsi', fontAscii);
          rFonts.setAttributeNS(W_NS, 'w:eastAsia', fontEastAsia);
          rFonts.setAttributeNS(W_NS, 'w:cs', fontAscii);
        }
        rPr.appendChild(rFonts);

        const defaultTwips = options.isEnglish ? '19' : '24';
        const finalTwips = options.fontSizeTwips ? String(options.fontSizeTwips) : defaultTwips;

        const sz = doc.createElementNS(W_NS, 'w:sz');
        sz.setAttributeNS(W_NS, 'w:val', finalTwips);
        rPr.appendChild(sz);

        const szCs = doc.createElementNS(W_NS, 'w:szCs');
        szCs.setAttributeNS(W_NS, 'w:val', finalTwips);
        rPr.appendChild(szCs);

        if (rSpec.bold) {
          rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
          rPr.appendChild(doc.createElementNS(W_NS, 'w:bCs'));
        }

        rNode.appendChild(rPr);

        if (rSpec.br) {
          const br = doc.createElementNS(W_NS, 'w:br');
          br.setAttributeNS(W_NS, 'w:type', 'textWrapping');
          rNode.appendChild(br);
        } else if (rSpec.tab) {
          rNode.appendChild(doc.createElementNS(W_NS, 'w:tab'));
        } else {
          const t = doc.createElementNS(W_NS, 'w:t');
          t.setAttribute('xml:space', 'preserve');
          t.textContent = rSpec.text;
          rNode.appendChild(t);
        }
        pNode.appendChild(rNode);
      }

      tcNode.appendChild(pNode);
    }
  }

  row.cells = [{
    node: tcNode,
    text: Array.isArray(content) ? content.join('\n') : (content || ''),
    editable: true,
    kind: 'value',
    rowIndex,
    cellIndex: 0
  }];
}
