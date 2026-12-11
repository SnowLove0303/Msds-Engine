import {
  W_NS,
  refreshCellText,
  parseParagraph,
  transferDrawingNodesToParagraph
} from '../ooxml-io.js';
import {
  buildEffectiveTopology,
  resolveUnifiedRoleParam,
  computeSafeSeqTabStopDxa,
  resolveDocumentMultiColTabStopDxa
} from '../topology-classification-schema.js';
import { isEmptyHeadingParagraph } from '../topology-pagination-primitives.js';

export function renderUniversalFullWidthRow(record, rowIndex, content, options = {}) {
  const row = record?.rows?.[rowIndex];
  if (!row?.node) return false;
  const trNode = row.node;
  const doc = trNode.ownerDocument;
  const isEn = Boolean(options.isEnglish);
  const fbMap = options.typographyFallbacks || options.l1Policy?.typographyFallbacks || null;
  const langFb = fbMap?.[isEn ? 'EN' : 'CN'] || fbMap || {};

  const effectiveTopo = options.effectiveTopology || buildEffectiveTopology(options.topology, options.l1Policy);
  const outlinePolicy = { ...(effectiveTopo.effectiveOutlinePolicy || {}), ...(options.outlinePolicy || {}) };
  const roleSource = effectiveTopo.typographyProfile || effectiveTopo.typography || effectiveTopo;
  const fullWidthAlign = outlinePolicy.fullWidthAlign || null;
  const spaceBeforeDxa = outlinePolicy.spaceBeforeDxa !== undefined && outlinePolicy.spaceBeforeDxa !== null
    ? String(outlinePolicy.spaceBeforeDxa)
    : null;
  const docLineSpacing = effectiveTopo.docDefaults?.lineSpacing
    ? String(effectiveTopo.docDefaults.lineSpacing)
    : (roleSource?.roles?.VALUE?.lineSpacing ? String(roleSource.roles.VALUE.lineSpacing) : null);
  const docLineRule = effectiveTopo.docDefaults?.lineRule || roleSource?.roles?.VALUE?.lineRule || null;

  const tcs = Array.from(trNode.getElementsByTagNameNS(W_NS, 'tc'));
  if (!tcs.length) return false;
  const tcNode = tcs[0];
  for (let i = 1; i < tcs.length; i++) trNode.removeChild(tcs[i]);

  let tcPr = Array.from(tcNode.childNodes).find((n) => n.localName === 'tcPr');
  if (!tcPr) {
    tcPr = doc.createElementNS(W_NS, 'w:tcPr');
    tcNode.insertBefore(tcPr, tcNode.firstChild);
  }
  for (const vm of Array.from(tcPr.childNodes).filter((n) => n.localName === 'vMerge')) {
    tcPr.removeChild(vm);
  }
  const gridSpanVal = Number(options.gridSpan || tcs.length || 1);
  if (options.totalWidth && Number.isFinite(Number(options.totalWidth)) && Number(options.totalWidth) > 0) {
    let tcWEl = Array.from(tcPr.childNodes).find((n) => n.localName === 'tcW');
    if (!tcWEl) {
      tcWEl = doc.createElementNS(W_NS, 'w:tcW');
      tcPr.appendChild(tcWEl);
    }
    tcWEl.setAttributeNS(W_NS, 'w:w', String(options.totalWidth));
    tcWEl.setAttributeNS(W_NS, 'w:type', 'dxa');
  }
  if (gridSpanVal > 1) {
    let gs = Array.from(tcPr.childNodes).find((n) => n.localName === 'gridSpan');
    if (!gs) {
      gs = doc.createElementNS(W_NS, 'w:gridSpan');
      tcPr.appendChild(gs);
    }
    gs.setAttributeNS(W_NS, 'w:val', String(gridSpanVal));
  }
  // 通栏多段大纲格统一垂直对齐（消费 L1 outlineContainerVAlign，默认 top）
  let vAlignEl = Array.from(tcPr.childNodes).find((n) => n.localName === 'vAlign');
  if (!vAlignEl) {
    vAlignEl = doc.createElementNS(W_NS, 'w:vAlign');
    tcPr.appendChild(vAlignEl);
  }
  vAlignEl.setAttributeNS(W_NS, 'w:val', String(options.vAlign || outlinePolicy.outlineContainerVAlign || 'top'));
  if (options.cellMargins && typeof options.cellMargins === 'object') {
    const tcMarExplicit = Array.from(tcPr.childNodes).find((n) => n.localName === 'tcMar') || doc.createElementNS(W_NS, 'w:tcMar');
    if (!tcMarExplicit.parentNode) tcPr.appendChild(tcMarExplicit);
    for (const side of ['top', 'bottom', 'left', 'right']) {
      if (options.cellMargins[side] !== undefined && options.cellMargins[side] !== null) {
        let el = Array.from(tcMarExplicit.childNodes).find((n) => n.localName === side);
        if (!el) {
          el = doc.createElementNS(W_NS, `w:${side}`);
          tcMarExplicit.appendChild(el);
        }
        el.setAttributeNS(W_NS, 'w:w', String(options.cellMargins[side]));
        el.setAttributeNS(W_NS, 'w:type', 'dxa');
      }
    }
  }
  // 拆行后的无缝通栏大纲：隐藏块间横线，保留外框连续视觉
  const seamlessPos = options.seamlessOutlinePosition || null;
  const readTableBorder = (side) => {
    const tblPr = trNode?.parentNode?.getElementsByTagNameNS?.(W_NS, 'tblPr')?.[0];
    const tblBorders = tblPr?.getElementsByTagNameNS?.(W_NS, 'tblBorders')?.[0];
    const b = tblBorders?.getElementsByTagNameNS?.(W_NS, side)?.[0];
    if (!b) return null;
    const val = b.getAttributeNS(W_NS, 'val') || b.getAttribute('w:val') || null;
    const sz = b.getAttributeNS(W_NS, 'sz') || b.getAttribute('w:sz') || null;
    const color = b.getAttributeNS(W_NS, 'color') || b.getAttribute('w:color') || null;
    return val ? { val, sz, color } : null;
  };
  if (seamlessPos === 'first' || seamlessPos === 'middle' || seamlessPos === 'last') {
    const topoGeo = effectiveTopo?.geometryProfile || {};
    const tblOuterBdr = readTableBorder('top') || readTableBorder('left') || null;
    const seamlessBdr = options.seamlessBorder || topoGeo?.outerBorder || tblOuterBdr || null;
    const seamlessBdrVal = seamlessBdr?.val || null;
    const seamlessBdrSz = String(seamlessBdr?.sz ?? '4');
    const seamlessBdrColor = String(seamlessBdr?.color ?? 'auto');
    const effectiveOuterBdr = seamlessBdrVal || (options.requireOuterBorder ? 'single' : null);
    if (effectiveOuterBdr) {
      let tcBorders = Array.from(tcPr.childNodes).find((n) => n.localName === 'tcBorders');
      if (!tcBorders) {
        tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
        tcPr.appendChild(tcBorders);
      }
      const setBorderVal = (side, val) => {
        let el = Array.from(tcBorders.childNodes).find((n) => n.localName === side);
        if (!el) {
          el = doc.createElementNS(W_NS, `w:${side}`);
          tcBorders.appendChild(el);
        }
        el.setAttributeNS(W_NS, 'w:val', val);
        if (val === 'none') {
          el.setAttributeNS(W_NS, 'w:sz', '0');
          el.setAttributeNS(W_NS, 'w:space', '0');
          el.setAttributeNS(W_NS, 'w:color', 'auto');
        } else {
          el.setAttributeNS(W_NS, 'w:sz', seamlessBdrSz);
          el.setAttributeNS(W_NS, 'w:space', '0');
          el.setAttributeNS(W_NS, 'w:color', seamlessBdrColor);
        }
      };
      setBorderVal('top', seamlessPos === 'first' ? effectiveOuterBdr : 'none');
      setBorderVal('bottom', seamlessPos === 'last' ? effectiveOuterBdr : 'none');
      setBorderVal('left', effectiveOuterBdr);
      setBorderVal('right', effectiveOuterBdr);
    }
    // 无缝拆行收敛块间垂直留白：消费策略或拓扑边距，零固定 100/30 魔数硬编码
    const seamlessMar = options.seamlessMargins || effectiveTopo?.effectiveOutlinePolicy?.seamlessCellMargins || null;
    const topoMar = topoGeo?.standardCellMargins || null;
    if (seamlessMar || topoMar) {
      const firstMarTop = Number(seamlessMar?.outerTop ?? seamlessMar?.top ?? topoMar?.top ?? 0);
      const firstMarBot = Number(seamlessMar?.outerBottom ?? seamlessMar?.bottom ?? topoMar?.bottom ?? 0);
      const innerMar = Number(seamlessMar?.inner ?? Math.min(firstMarTop, firstMarBot));
      let tcMar = Array.from(tcPr.childNodes).find((n) => n.localName === 'tcMar');
      if (!tcMar) {
        tcMar = doc.createElementNS(W_NS, 'w:tcMar');
        tcPr.appendChild(tcMar);
      }
      const setMar = (side, wVal) => {
        let m = Array.from(tcMar.childNodes).find((n) => n.localName === side);
        if (!m) {
          m = doc.createElementNS(W_NS, `w:${side}`);
          tcMar.appendChild(m);
        }
        m.setAttributeNS(W_NS, 'w:w', String(wVal));
        m.setAttributeNS(W_NS, 'w:type', 'dxa');
      };
      setMar('top', seamlessPos === 'first' ? firstMarTop : innerMar);
      setMar('bottom', seamlessPos === 'last' ? firstMarBot : innerMar);
    }
  } else if (options.borders !== false && (options.borderMode || options.topBorder || options.bottomBorder || options.leftBorder || options.rightBorder)) {
    let tcBorders = Array.from(tcPr.childNodes).find((n) => n.localName === 'tcBorders');
    if (!tcBorders) {
      tcBorders = doc.createElementNS(W_NS, 'w:tcBorders');
      tcPr.appendChild(tcBorders);
    }
    const outerOnly = options.borderMode === 'outer_only';
    const topoGeo = effectiveTopo?.geometryProfile || {};
    const topoInside = topoGeo?.standardInsideBorders || {};
    const tblOuterBdr = readTableBorder('top') || readTableBorder('left') || null;
    const outerBdrObj = options.outerBorder || topoGeo?.outerBorder || tblOuterBdr || null;
    const outerVal = outerBdrObj?.val || (options.requireOuterBorder ? 'single' : 'none');
    const outerSz = String(outerBdrObj?.sz ?? '4');
    const outerColor = String(outerBdrObj?.color ?? 'auto');
    let topVal = options.topBorder || (outerOnly ? 'none' : (topoInside.insideH || 'none'));
    let bottomVal = options.bottomBorder || (outerOnly ? 'none' : (topoInside.insideH || 'none'));
    const leftVal = options.leftBorder || outerVal;
    const rightVal = options.rightBorder || outerVal;
    if (outerOnly && !options.topBorder && !options.bottomBorder) {
      const isFirstDataRow = options.hasExternalTitle ? rowIndex === 0 : rowIndex === 1;
      const isLastRow = rowIndex === (record.rows?.length || 1) - 1;
      if (isFirstDataRow) {
        topVal = outerVal;
        bottomVal = isLastRow ? outerVal : 'none';
      } else if (isLastRow) {
        topVal = 'none';
        bottomVal = outerVal;
      } else {
        topVal = 'none';
        bottomVal = 'none';
      }
    }
    for (const cb of [{ name: 'top', val: topVal }, { name: 'bottom', val: bottomVal }, { name: 'left', val: leftVal }, { name: 'right', val: rightVal }]) {
      let el = Array.from(tcBorders.childNodes).find((n) => n.localName === cb.name);
      if (!el) {
        el = doc.createElementNS(W_NS, `w:${cb.name}`);
        tcBorders.appendChild(el);
      }
      el.setAttributeNS(W_NS, 'w:val', cb.val);
      el.setAttributeNS(W_NS, 'w:sz', cb.val === 'none' ? '0' : outerSz);
      el.setAttributeNS(W_NS, 'w:space', '0');
      el.setAttributeNS(W_NS, 'w:color', cb.val === 'none' ? 'auto' : outerColor);
    }
  }

  for (const p of Array.from(tcNode.getElementsByTagNameNS(W_NS, 'p'))) {
    tcNode.removeChild(p);
  }

  const rawParagraphsInput = Array.isArray(content) ? content : String(content ?? '').split(/\r?\n/);
  const splitThreshold = Number(outlinePolicy?.splitSemicolonEnumThreshold ?? 2);
  const normLineKey = (s) => String(s || '').replace(/[\s：:]+/g, '');
  const collectMetaTexts = (m) => {
    if (!m || typeof m !== 'object') return [];
    const out = [];
    for (const k of ['text', 'labelText']) {
      if (typeof m[k] === 'string' && m[k].trim()) out.push(m[k]);
    }
    for (const [k, v] of Object.entries(m)) {
      if ((k.startsWith('text') || k.startsWith('label')) && /^[A-Z]/.test(k.slice(k.startsWith('text') ? 4 : 5)) && typeof v === 'string' && v.trim()) {
        out.push(v);
      }
    }
    if (m.textByLang && typeof m.textByLang === 'object') {
      for (const v of Object.values(m.textByLang)) {
        if (typeof v === 'string' && v.trim()) out.push(v);
      }
    }
    for (const locKey of ['localized', 'translations']) {
      const locMap = m[locKey];
      if (!locMap || typeof locMap !== 'object') continue;
      for (const entry of Object.values(locMap)) {
        if (entry && typeof entry.text === 'string' && entry.text.trim()) out.push(entry.text);
        if (entry && typeof entry.label === 'string' && entry.label.trim()) out.push(entry.label);
      }
    }
    return out;
  };
  const extractColonHead = (s) => {
    const m = String(s || '').trim().match(/^([^：:\n]+)[：:]/);
    return m ? normLineKey(m[1]) : '';
  };
  const findLineMeta = (trimmed, pIdx, totalLen) => {
    if (!Array.isArray(options.lineMetas)) return null;
    const normTrimmed = normLineKey(trimmed);
    const trimmedHead = /[：:]$/.test(trimmed) ? extractColonHead(trimmed) : '';
    return options.lineMetas.find((m) => collectMetaTexts(m).some((t) => String(t).trim() === trimmed))
      || options.lineMetas.find((m) => collectMetaTexts(m).some((t) => normLineKey(t) === normTrimmed))
      || (trimmedHead ? options.lineMetas.find((m) => collectMetaTexts(m).some((t) => extractColonHead(t) === trimmedHead)) : null)
      || (options.lineMetas.length === totalLen ? options.lineMetas[pIdx] : null);
  };
  const rawCodedPatterns = outlinePolicy?.codedStatementPatterns || options?.l1Policy?.outlinePolicyDefaults?.codedStatementPatterns || [];
  const compiledCodedPatterns = (Array.isArray(rawCodedPatterns) ? rawCodedPatterns : [])
    .filter(Boolean)
    .map((pat) => {
      if (pat instanceof RegExp) return pat;
      try {
        return new RegExp(String(pat), 'i');
      } catch (reErr) {
        throw new Error(`[INVALID_OUTLINE_PATTERN] 无效的 codedStatementPatterns 正则 "${pat}": ${reErr?.message || reErr}`);
      }
    });
  const expandedParagraphs = [];
  for (let pIdx = 0; pIdx < rawParagraphsInput.length; pIdx++) {
    const pItem = rawParagraphsInput[pIdx];
    if (pItem && typeof pItem === 'object' && pItem.isDrawing) {
      expandedParagraphs.push({ item: pItem, meta: null });
      continue;
    }
    const pText = typeof pItem === 'string' ? pItem : String(pItem?.text || '');
    const trimmed = pText.trim();
    const meta = findLineMeta(trimmed, pIdx, rawParagraphsInput.length);
    const isSeq = /^\d+(?:\.\d+)+(?:\s+|(?=[A-Za-z\u4e00-\u9fff]))/.test(trimmed);
    if (!isSeq && outlinePolicy?.breakBeforeCodedStatements && compiledCodedPatterns.length > 0) {
      const codedKv = trimmed.match(/^([^：:\n]+?)([：:])\s*(.+)$/);
      if (codedKv && !/^(?:https?|ftp|\d{1,2})$/i.test(codedKv[1].trim()) && compiledCodedPatterns.some((re) => re.test(codedKv[3].trim()))) {
        const headLine = `${codedKv[1].trim()}${codedKv[2]}`;
        const codedVal = codedKv[3].trim();
        expandedParagraphs.push({
          item: headLine,
          meta: { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, boldLabel: true, boldValue: false, text: headLine }
        });
        expandedParagraphs.push({
          item: codedVal,
          meta: { roleParamsKey: 'VALUE_LINE', hierarchyLevel: 2, boldLabel: false, boldValue: false, text: codedVal }
        });
        continue;
      }
    }
    if (!isSeq && splitThreshold >= 2) {
      const rawMultiKv = trimmed.split(/[；;]\s*(?=[^；;：:\n]+[：:])/).map((x) => x.trim()).filter(Boolean);
      const validMultiKv = rawMultiKv.length > 1 && rawMultiKv.every((part) => {
        const m = part.match(/^([^：:\n]+)[：:]/);
        return Boolean(m && !/[。！？!?]/.test(m[1]) && !/^(?:https?|ftp|\d{1,2})$/i.test(m[1].trim()));
      });
      if (validMultiKv) {
        for (const kvPart of rawMultiKv) {
          expandedParagraphs.push({ item: kvPart, meta: meta ? { ...meta, text: kvPart } : null });
        }
        continue;
      }
      const kvM = trimmed.match(/^([^：:\n]+?)([：:])\s*(.+)$/);
      if (kvM && !/[。！？!?]/.test(kvM[1]) && !/^(?:https?|ftp|\d{1,2})$/i.test(kvM[1].trim())) {
        const enumParts = kvM[3].split(/[；;]/).map((x) => x.trim()).filter(Boolean);
        if (enumParts.length >= splitThreshold) {
          const headLine = `${kvM[1].trim()}${kvM[2]}`;
          const baseLvl = Number.isFinite(Number(meta?.hierarchyLevel)) ? Number(meta.hierarchyLevel) : 1;
          expandedParagraphs.push({
            item: headLine,
            meta: meta ? { ...meta, text: headLine, hierarchyLevel: baseLvl, boldLabel: true } : { roleParamsKey: 'SUB_LABEL', hierarchyLevel: baseLvl, boldLabel: true, boldValue: false }
          });
          for (const ep of enumParts) {
            expandedParagraphs.push({
              item: ep,
              meta: { roleParamsKey: 'VALUE_LINE', hierarchyLevel: baseLvl + 1, boldLabel: false, boldValue: false, text: ep }
            });
          }
          continue;
        }
      }
    }
    expandedParagraphs.push({ item: pItem, meta });
  }

  const rawParagraphs = expandedParagraphs.map((e) => e.item);
  const hasSequencedParent = Boolean(options.sectionHasSequencedParent) || rawParagraphs.some((item) => {
    const t = (typeof item === 'string' ? item : String(item?.text || '')).trim();
    return /^\d+(?:\.\d+)+\s+/.test(t);
  });
  const fontAscii = effectiveTopo.typography?.asciiFontFamily || effectiveTopo.docDefaults?.asciiFont || effectiveTopo.docDefaults?.font || langFb?.TABLE_VALUE?.asciiFont || null;
  const fontEastAsia = effectiveTopo.typography?.fontFamily || effectiveTopo.docDefaults?.font || langFb?.TABLE_VALUE?.font || null;
  const fontSize = (effectiveTopo.typography?.valueFontSize || effectiveTopo.docDefaults?.sz || langFb?.TABLE_VALUE?.sz)
    ? String(effectiveTopo.typography?.valueFontSize || effectiveTopo.docDefaults?.sz || langFb?.TABLE_VALUE?.sz)
    : null;

  let lastLabelHierarchyLevel = 0;
  const tierFallbackDepth = effectiveTopo?.typography?.tiers?.length || outlinePolicy?.indentTiersDxa?.length || 3;
  const maxOutlineDepth = Number(outlinePolicy?.maxOutlineDepth) > 0 ? Number(outlinePolicy.maxOutlineDepth) : tierFallbackDepth;
  for (let pIdx = 0; pIdx < rawParagraphs.length; pIdx++) {
    const pItem = rawParagraphs[pIdx];
    if (pItem && typeof pItem === 'object' && pItem.isDrawing) {
      const pNode = doc.createElementNS(W_NS, 'w:p');
      const pPr = doc.createElementNS(W_NS, 'w:pPr');
      const drawLevel = Math.max(1, Math.min(maxOutlineDepth, lastLabelHierarchyLevel + 1));
      const drawRoleKey = drawLevel <= 1 ? 'SUB_LABEL' : 'VALUE_LINE';
      const drawRole = resolveUnifiedRoleParam(roleSource, drawRoleKey, {
        gridType: 'full_width',
        isOutline: true,
        hasSequencedParent,
        hierarchyLevel: drawLevel,
        tierAOverride: options.docSeqTabStopDxa || options.parentTabDxa || null
      });
      const drawAlign = drawRole.align || ((fullWidthAlign && fullWidthAlign !== 'inherit') ? fullWidthAlign : null);
      if (drawAlign && drawAlign !== 'inherit') {
        const jc = doc.createElementNS(W_NS, 'w:jc');
        jc.setAttributeNS(W_NS, 'w:val', drawAlign);
        pPr.appendChild(jc);
      }
      const resolvedDrawLeft = options.drawingIndentDxa ?? drawRole.indentDxa ?? 0;
      if (Number.isFinite(Number(resolvedDrawLeft)) && Number(resolvedDrawLeft) > 0) {
        const ind = doc.createElementNS(W_NS, 'w:ind');
        ind.setAttributeNS(W_NS, 'w:left', String(resolvedDrawLeft));
        pPr.appendChild(ind);
      }
      pNode.appendChild(pPr);
      transferDrawingNodesToParagraph(pItem.srcEngine, options.targetEngine || record.engine, pItem.drawingNodes, pNode, pItem.overrideImageBytes, pItem.overrideExt);
      tcNode.appendChild(pNode);
      continue;
    }
    const pText = typeof pItem === 'string' ? pItem : String(pItem?.text || '');
    const trimmed = pText.trim();
    const pNode = doc.createElementNS(W_NS, 'w:p');
    const pPr = doc.createElementNS(W_NS, 'w:pPr');

    const lineMeta = expandedParagraphs[pIdx]?.meta || null;

    const seqMatch = trimmed.match(/^(\d+(?:\.\d+)+)\s+(.*)$/);
    const subHeaderPat = options.subHeaderBoldPattern || outlinePolicy?.subHeaderBoldPattern || null;
    const subHeaderRe = subHeaderPat ? new RegExp(subHeaderPat, 'i') : null;
    const matchedSubHeader = Boolean(subHeaderRe && subHeaderRe.test(trimmed));
    const roleKey = lineMeta?.roleParamsKey || (seqMatch ? 'SEQUENCED_LABEL' : ((lineMeta?.boldLabel || matchedSubHeader) ? 'SUB_LABEL' : 'VALUE_LINE'));
    const unifiedRole = resolveUnifiedRoleParam(roleSource, roleKey, {
      gridType: 'full_width',
      isOutline: true,
      hasSequencedParent,
      hierarchyLevel: lineMeta?.hierarchyLevel,
      boldLabel: lineMeta?.boldLabel ?? (Boolean(options.bold) || matchedSubHeader),
      boldValue: lineMeta?.boldValue ?? Boolean(options.bold),
      tierAOverride: options.docSeqTabStopDxa || null
    });
    const isLabelRole = roleKey === 'SEQUENCED_LABEL' || roleKey === 'PARENT_LABEL' || roleKey === 'SUB_LABEL';
    if (isLabelRole) {
      const rawLvl = unifiedRole?.hierarchyLevel;
      lastLabelHierarchyLevel = (rawLvl !== null && rawLvl !== undefined && Number.isFinite(Number(rawLvl)))
        ? Number(rawLvl)
        : (roleKey === 'SEQUENCED_LABEL' || roleKey === 'PARENT_LABEL' ? 0 : 1);
    }

    // 拆行后的首段 (pIdx === 0) 禁挂 w:keepNext，防止 LibreOffice/OOXML 提升为行级联锁整表锁死
    const isDecomposedSeamlessRow = seamlessPos === 'first' || seamlessPos === 'middle' || seamlessPos === 'last';
    if (isEmptyHeadingParagraph(trimmed, roleKey, lineMeta) && pIdx < rawParagraphs.length - 1 && !(isDecomposedSeamlessRow && pIdx === 0)) {
      pPr.appendChild(doc.createElementNS(W_NS, 'w:keepNext'));
    }

    const pAlign = unifiedRole.align || fullWidthAlign;
    if (pAlign && pAlign !== 'inherit') {
      const jc = doc.createElementNS(W_NS, 'w:jc');
      jc.setAttributeNS(W_NS, 'w:val', pAlign);
      pPr.appendChild(jc);
    }

    const explicitSpaceBefore = (options.paragraphSpacingBeforeDxa && pIdx > 0) ? String(options.paragraphSpacingBeforeDxa) : null;
    const effectiveSpaceBefore = explicitSpaceBefore || spaceBeforeDxa || (unifiedRole.spaceBeforeDxa ? String(unifiedRole.spaceBeforeDxa) : null);
    const isParentBlockStart = (Boolean(explicitSpaceBefore) || unifiedRole.roleKey === 'SEQUENCED_LABEL' || unifiedRole.roleKey === 'PARENT_LABEL' || unifiedRole.hierarchyLevel === 0) && pIdx > 0;
    if (docLineSpacing || (isParentBlockStart && effectiveSpaceBefore)) {
      const spacing = doc.createElementNS(W_NS, 'w:spacing');
      if (docLineSpacing) spacing.setAttributeNS(W_NS, 'w:line', docLineSpacing);
      if (docLineRule) spacing.setAttributeNS(W_NS, 'w:lineRule', docLineRule);
      if (isParentBlockStart && effectiveSpaceBefore) {
        spacing.setAttributeNS(W_NS, 'w:before', effectiveSpaceBefore);
      }
      pPr.appendChild(spacing);
    }

    const seqTabStop = seqMatch
      ? ((Number.isFinite(Number(options.docSeqTabStopDxa)) && Number(options.docSeqTabStopDxa) > 0)
        ? Number(options.docSeqTabStopDxa)
        : computeSafeSeqTabStopDxa({
            seqText: seqMatch[1],
            tabStops: unifiedRole.tabStops,
            seqFontSize: unifiedRole.seqFontSize || unifiedRole.fontSize,
            seqFontFamily: unifiedRole.seqAsciiFontFamily || unifiedRole.seqFontFamily,
            fontMetrics: options.fontMetrics || options.l1Policy?.fontMetrics || roleSource?.fontMetrics || null,
            seqBold: unifiedRole.seqBold !== undefined ? Boolean(unifiedRole.seqBold) : true,
            fallbackIndentDxa: unifiedRole.indentDxa
          }))
      : null;
    const explicitIndent = (!lineMeta && !seqMatch && (options.leftIndentTwips || options.indentDxa))
      ? String(options.leftIndentTwips || options.indentDxa)
      : null;
    const classIndent = seqMatch ? seqTabStop : (explicitIndent ?? unifiedRole.indentDxa);
    const classHanging = seqMatch ? seqTabStop : unifiedRole.hangingDxa;
    if (seqMatch && seqTabStop && Number(seqTabStop) > 0) {
      const tabsNode = doc.createElementNS(W_NS, 'w:tabs');
      const tabNode = doc.createElementNS(W_NS, 'w:tab');
      tabNode.setAttributeNS(W_NS, 'w:val', 'left');
      tabNode.setAttributeNS(W_NS, 'w:pos', String(seqTabStop));
      tabsNode.appendChild(tabNode);
      pPr.appendChild(tabsNode);
    }
    if (classIndent !== null && classIndent !== undefined && Number.isFinite(Number(classIndent))) {
      const ind = doc.createElementNS(W_NS, 'w:ind');
      ind.setAttributeNS(W_NS, 'w:left', String(classIndent));
      if (classHanging !== null && classHanging !== undefined && Number(classHanging) > 0) {
        ind.setAttributeNS(W_NS, 'w:hanging', String(classHanging));
      }
      pPr.appendChild(ind);
    }

    pNode.appendChild(pPr);

    const effectiveFontAscii = unifiedRole.fontFamily || fontAscii;
    const effectiveFontEastAsia = unifiedRole.fontFamily || fontEastAsia;
    const effectiveFontSize = options.fontSizeTwips
      ? String(options.fontSizeTwips)
      : ((unifiedRole.fontSize || fontSize) ? String(unifiedRole.fontSize || fontSize) : null);
    const seqFontAscii = unifiedRole.seqAsciiFontFamily || effectiveFontAscii;
    const seqFontEastAsia = unifiedRole.seqFontFamily || effectiveFontEastAsia;
    const seqFontSize = options.fontSizeTwips
      ? String(options.fontSizeTwips)
      : ((unifiedRole.seqFontSize || effectiveFontSize) ? String(unifiedRole.seqFontSize || effectiveFontSize) : null);
    const hasMetaRole = Boolean(lineMeta && (lineMeta.outlineRole || lineMeta.roleParamsKey));
    const bodyText = seqMatch ? seqMatch[2] : pText;
    const kv = bodyText.match(/^([^：:\n]+[：:])(\s*)(.*)$/);
    const hasKvWithVal = Boolean(kv && kv[3] && kv[3].trim());
    const useBoldLabel = hasMetaRole
      ? (unifiedRole.boldLabel !== null ? Boolean(unifiedRole.boldLabel) : Boolean(lineMeta?.boldLabel))
      : Boolean(options.bold || matchedSubHeader || lineMeta?.boldLabel || (options.boldSubheaders && hasKvWithVal));
    const useBoldValue = hasMetaRole
      ? (unifiedRole.boldValue !== null ? Boolean(unifiedRole.boldValue) : Boolean(lineMeta?.boldValue))
      : Boolean(options.bold || matchedSubHeader || lineMeta?.boldValue);
    const useSeqBold = unifiedRole.seqBold !== undefined
      ? Boolean(unifiedRole.seqBold)
      : (hasMetaRole ? useBoldLabel : Boolean(options.bold || options.boldSubheaders || matchedSubHeader || lineMeta?.boldLabel));

    const prefixRuns = seqMatch
      ? [{ text: seqMatch[1], bold: useSeqBold, isSeq: true }, { tab: true, bold: useSeqBold, isSeq: true }]
      : [];

    let runSpecs = [];
    if (useBoldLabel && useBoldValue) {
      runSpecs = [...prefixRuns, { text: bodyText, bold: true }];
    } else if (useBoldLabel) {
      if (kv) {
        const activeOutLang = String(options.language || effectiveTopo.typography?.language || (isEn ? 'en' : 'zh')).trim().toLowerCase();
        const activeBaseOutLang = activeOutLang.split(/[-_]/)[0];
        const kvValSep = options.kvValueSeparator
          ?? outlinePolicy?.kvValueSeparatorByLang?.[activeOutLang]
          ?? outlinePolicy?.kvValueSeparatorByLang?.[activeBaseOutLang]
          ?? outlinePolicy?.kvValueSeparatorByLang?.default
          ?? outlinePolicy?.kvValueSeparator
          ?? kv[2]
          ?? '';
        runSpecs = [...prefixRuns, { text: kv[1], bold: true }];
        if (kv[3] && kv[3].trim()) {
          runSpecs.push({ text: kvValSep + kv[3].trim(), bold: false });
        }
      } else {
        runSpecs = [...prefixRuns, { text: bodyText, bold: true }];
      }
    } else {
      runSpecs = [...prefixRuns, { text: bodyText, bold: false }];
    }

    for (const rSpec of runSpecs) {
      const rNode = doc.createElementNS(W_NS, 'w:r');
      const rPr = doc.createElementNS(W_NS, 'w:rPr');
      const runAsc = rSpec.isSeq ? seqFontAscii : effectiveFontAscii;
      const runEa = rSpec.isSeq ? seqFontEastAsia : effectiveFontEastAsia;
      if (runAsc || runEa) {
        const rFonts = doc.createElementNS(W_NS, 'w:rFonts');
        if (runAsc) {
          rFonts.setAttributeNS(W_NS, 'w:ascii', runAsc);
          rFonts.setAttributeNS(W_NS, 'w:hAnsi', runAsc);
        }
        if (runEa) {
          rFonts.setAttributeNS(W_NS, 'w:eastAsia', runEa);
        }
        rPr.appendChild(rFonts);
      }

      if (rSpec.bold) {
        rPr.appendChild(doc.createElementNS(W_NS, 'w:b'));
        rPr.appendChild(doc.createElementNS(W_NS, 'w:bCs'));
      } else {
        const b0 = doc.createElementNS(W_NS, 'w:b');
        b0.setAttributeNS(W_NS, 'w:val', '0');
        rPr.appendChild(b0);
      }

      const runSz = rSpec.isSeq ? seqFontSize : effectiveFontSize;
      if (runSz) {
        const sz = doc.createElementNS(W_NS, 'w:sz');
        sz.setAttributeNS(W_NS, 'w:val', runSz);
        rPr.appendChild(sz);
        const szCs = doc.createElementNS(W_NS, 'w:szCs');
        szCs.setAttributeNS(W_NS, 'w:val', runSz);
        rPr.appendChild(szCs);
      }

      rNode.appendChild(rPr);
      if (rSpec.tab) {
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

  record.engine?.refresh?.();
  return true;
}

/**
 * 统一会话表格几何、页头分页、空白剪枝与单行行高收敛原语 (SSOT)
 * 由 template-editor.js 的 applyTopologyTypographyLock 统一委托调用，
 * 消除重复的 DOM 表格量测、`<60 chars && >450 dxa` 行高启发式及孤立大块维护成本。
 */

