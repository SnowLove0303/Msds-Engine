import {
  W_NS,
  writeCellValue,
  updateHeaderFooterData,
  refreshCellText
} from '../ooxml-io.js';
import {
  buildEffectiveTopology,
  resolveUnifiedRoleParam,
  computeSafeSeqTabStopDxa,
  resolveDocumentMultiColTabStopDxa,
  resolvePhysicalRowRoleKey
} from '../topology-classification-schema.js';
import {
  isEmptyHeadingParagraph,
  shouldApplyRowCantSplit,
  normalizeSingleLineBloatedRowHeight,
  bindLeadingIntroKeepNext
} from '../topology-pagination-primitives.js';
import { electModalBodyLineSpacing, electModalBodyVAlign } from '../topology-audit-primitives.js';
import { canonicalizeLocaleCode } from '../channel-symbol-primitives.js';
import {
  resolveSectionHasExternalTitle,
  setWAttr,
  clearParagraphIndent,
  zeroParagraphIndent,
  setCellVerticalCenter,
  setRunStyleNodes,
  setParagraphMarkStyleNodes,
  formatSequencedLabelParagraph,
  inferDomTypographyFallback,
  formatRunsWithSuperSubRules,
  applyHeaderFooterLayoutPolicies
} from './cell-ops.js';

export function applyUnifiedTypographyProjection(engineOrSession, options = {}) {
  const session = engineOrSession?.engine ? engineOrSession : null;
  const engine = session ? session.engine : engineOrSession;
  if (!engine?.documentXml) return { success: false };
  const doc = engine.documentXml;

  const typographyProfile = options.typographyProfile ?? session?.templateProfile?.typographyProfile ?? null;
  const docDefaults = options.docDefaults ?? session?.topology?.docDefaults ?? null;
  const l1Policy = options.l1Policy ?? session?.userPolicy ?? null;
  const isEnglish = Boolean(options.isEnglish ?? typographyProfile?.isEnglish ?? session?.isEnglish);

  const domFallback = inferDomTypographyFallback(engine, docDefaults);
  const fbMap = options.typographyFallbacks || l1Policy?.typographyFallbacks || null;
  const langFb = fbMap?.[isEnglish ? 'EN' : 'CN'] || fbMap || {};
  const profileRoles = typographyProfile?.roles || {};
  const defaultFont = typographyProfile?.fontFamily || docDefaults?.font || docDefaults?.theme?.minorFont || langFb?.TABLE_VALUE?.font || domFallback.fontFamily || null;
  const defaultAscii = typographyProfile?.asciiFontFamily || docDefaults?.asciiFont || defaultFont || langFb?.TABLE_VALUE?.asciiFont || domFallback.asciiFontFamily || null;
  const defaultSz = typographyProfile?.valueFontSize || docDefaults?.sz || langFb?.TABLE_VALUE?.sz || domFallback.valueFontSize || null;
  const defaultSeqFont = typographyProfile?.seqAsciiFontFamily || typographyProfile?.seqFontFamily || langFb?.LABEL_SEQ?.asciiFont || domFallback.seqFontFamily || defaultAscii || defaultFont || null;
  const defaultSeqEa = typographyProfile?.seqFontFamily || defaultFont || langFb?.LABEL_SEQ?.font || domFallback.fontFamily || null;
  const defaultSeqSz = typographyProfile?.seqFontSize || typographyProfile?.labelFontSize || langFb?.LABEL_SEQ?.sz || domFallback.seqFontSize || defaultSz || null;
  const defaultHdrSz = typographyProfile?.headerFontSize || langFb?.SECTION_HEADER?.sz || domFallback.headerFontSize || defaultSz || null;
  const defaultLblSz = typographyProfile?.labelFontSize || langFb?.LABEL_BOLD?.sz || domFallback.labelFontSize || defaultSz || null;

  const normalizeToken = (roleToken, roleName, defaultBold, preferredSz, preferredFont, preferredAscii) => {
    const fbRole = langFb?.[roleName] || {};
    const szVal = roleToken?.sz || preferredSz || fbRole.sz || defaultSz || null;
    const eaVal = roleToken?.font || preferredFont || fbRole.font || defaultFont || null;
    const ascVal = roleToken?.asciiFont || roleToken?.font || preferredAscii || fbRole.asciiFont || defaultAscii || eaVal || null;
    return {
      font: eaVal,
      asciiFont: ascVal,
      sz: szVal ? String(szVal) : null,
      szCs: (roleToken?.szCs || szVal) ? String(roleToken?.szCs || szVal) : null,
      bold: roleToken?.bold !== undefined ? roleToken.bold : (fbRole.bold !== undefined ? fbRole.bold : defaultBold)
    };
  };
  const tokens = {
    SECTION_HEADER: normalizeToken(profileRoles.SECTION_HEADER, 'SECTION_HEADER', true, defaultHdrSz, typographyProfile?.headerFontFamily || defaultFont, typographyProfile?.headerAsciiFontFamily || defaultAscii),
    SUBHEADER: normalizeToken(profileRoles.PARENT_LABEL, 'SUBHEADER', true, defaultLblSz, defaultFont, defaultAscii),
    LABEL_BOLD: normalizeToken(profileRoles.CHILD_LABEL, 'LABEL_BOLD', true, defaultLblSz, defaultFont, defaultAscii),
    LABEL_SEQ: normalizeToken(profileRoles.CHILD_LABEL, 'LABEL_SEQ', true, defaultSeqSz, defaultSeqEa, defaultSeqFont),
    LABEL_SEQ_TIER_B: normalizeToken(profileRoles.CHILD_LABEL, 'LABEL_SEQ_TIER_B', true, defaultSeqSz || defaultSz, defaultSeqEa, defaultSeqFont),
    TABLE_VALUE: normalizeToken(profileRoles.VALUE, 'TABLE_VALUE', false, defaultSz, defaultFont, defaultAscii),
    TABLE_HEADER: normalizeToken(profileRoles.TABLE_HEADER || profileRoles.SECTION_HEADER, 'TABLE_HEADER', true, defaultLblSz, defaultFont, defaultAscii),
    PREAMBLE: normalizeToken(profileRoles.EXPLANATION, 'PREAMBLE', false, defaultSz, defaultFont, defaultAscii)
  };
  const twoCharFallback = defaultSz ? Math.round(Number(defaultSz) * 10 * 2) : null;
  const baseTabDxa = docDefaults?.settings?.defaultTabStopDxa || domFallback?.tabStops?.tierA || twoCharFallback || 0;
  const rawTierA = typographyProfile?.tabStops?.tierA ?? typographyProfile?.tiers?.[0] ?? domFallback?.tabStops?.tierA ?? baseTabDxa;
  const tierA = (rawTierA && rawTierA >= 240) ? rawTierA : baseTabDxa;
  const seqSzForEnvelope = typographyProfile?.seqFontSize || typographyProfile?.labelFontSize || defaultSeqSz || defaultSz;
  const seqFamilyForEnvelope = typographyProfile?.seqAsciiFontFamily || typographyProfile?.seqFontFamily || defaultSeqFont || defaultAscii || defaultFont || null;
  const fontMetrics = l1Policy?.fontMetrics || typographyProfile?.fontMetrics || typographyProfile?.tabStops?.fontMetrics || null;
  const rawTierB = typographyProfile?.tabStops?.tier3
    ?? typographyProfile?.tabStops?.tierB
    ?? domFallback?.tabStops?.tier3
    ?? domFallback?.tabStops?.tierB
    ?? null;
  const seqBoldFlag = tokens.LABEL_SEQ?.bold !== false;
  const safeTierBFloor = computeSafeSeqTabStopDxa({
    seqText: '00.0',
    tabStops: null,
    seqFontSize: seqSzForEnvelope,
    seqFontFamily: seqFamilyForEnvelope,
    fontMetrics,
    seqBold: seqBoldFlag,
    fallbackIndentDxa: tierA
  });
  const computedTierB = (Number.isFinite(Number(rawTierB)) && Number(rawTierB) > 0)
    ? Math.max(Number(rawTierB), Number(safeTierBFloor || 0))
    : safeTierBFloor;
  const tierB = computedTierB || tierA;
  const ruler = { tierA, tierB };
  const targetFont = tokens.TABLE_VALUE.font;
  const targetSz = tokens.TABLE_VALUE.sz;
  const targetAscii = tokens.TABLE_VALUE.asciiFont || targetFont;
  const formulaSuperSubRules = options.formulaSuperSubRules ?? l1Policy?.formulaSuperSubRules ?? [];
  const hfLayoutPolicy = options.headerFooterLayoutPolicy ?? l1Policy?.headerFooterLayoutPolicy ?? null;
  const outlineSectionSet = options.outlineSectionNumbers instanceof Set
    ? options.outlineSectionNumbers
    : new Set(Array.isArray(options.outlineSectionNumbers) ? options.outlineSectionNumbers : []);
  const preserveMultiColCenter = Boolean(options.preserveMultiColCenter);
  const useGlobalMultiColTabStop = Boolean(options.useGlobalMultiColTabStop);

  // 1. 页眉页脚样式基座默认只读；若 L1 显式声明 headerFooterLayoutPolicy 则执行策略驱动列宽与字号投影
  applyHeaderFooterLayoutPolicies(engine.supportingXml, hfLayoutPolicy, isEnglish);

  // 可选同步 word/styles.xml 与页眉部件默认字体
  if (options.syncSupportingXmlFontFamily && (targetFont || targetAscii) && engine?.supportingXml) {
    const syncEa = targetFont || targetAscii;
    const syncAsc = targetAscii || targetFont;
    for (const partName of Object.keys(engine.supportingXml)) {
      if (partName !== 'word/styles.xml' && !/^word\/header\d*\.xml$/i.test(partName)) continue;
      const xmlStr = engine.supportingXml[partName];
      if (!xmlStr) continue;
      engine.supportingXml[partName] = xmlStr.replace(
        /<w:rFonts\b([^>]*?)\/>/g,
        (full, attrs) => {
          if (!/ascii|hAnsi|eastAsia|cs/.test(attrs)) return full;
          return `<w:rFonts w:ascii="${syncAsc}" w:hAnsi="${syncAsc}" w:eastAsia="${syncEa}" w:cs="${syncAsc}"/>`;
        }
      );
    }
  }

  const tables = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
  const globalMultiColTabDxa = useGlobalMultiColTabStop
    ? resolveDocumentMultiColTabStopDxa({
        sections: (session?.engine?.records || tables.map((tbl, idx) => ({
          sectionNumber: idx + 1,
          rows: Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr')).map((tr) => ({
            cells: Array.from(tr.getElementsByTagNameNS(W_NS, 'tc')).map((tc) => ({ text: (tc.textContent || '').trim() }))
          }))
        }))),
        tabStops: typographyProfile?.tabStops || domFallback?.tabStops || ruler,
        seqFontSize: seqSzForEnvelope,
        seqFontFamily: seqFamilyForEnvelope,
        fontMetrics,
        seqBold: seqBoldFlag,
        fallbackIndentDxa: ruler.tierA || 0
      })
    : null;

  // 2. 全篇章节表格底层拓扑投影 (SSOT)
  for (let tIdx = 0; tIdx < tables.length; tIdx++) {
    const tbl = tables[tIdx];
    const rows = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
    if (rows.length === 0) continue;

    const matchedRec = (session?.engine?.records || []).find(
      (r) => r.tableNode === tbl || r.node === tbl || r.rows?.[0]?.node?.parentNode === tbl
    ) || null;
    let sectionNumber = matchedRec?.sectionNumber ?? (tIdx + 1);
    if (!matchedRec) {
      const r0Text = (rows[0]?.textContent || '').trim();
      const secMatch = r0Text.match(/^(\d+)\./);
      if (secMatch) sectionNumber = parseInt(secMatch[1], 10);
    }
    const hasExtTitle = resolveSectionHasExternalTitle({ record: matchedRec, session, sectionNumber });
    const bodyStartIdx = hasExtTitle ? 0 : 1;

    let maxSeqDigitCount = 0;
    let maxSeqStr = '';
    for (let sIdx = bodyStartIdx; sIdx < rows.length; sIdx++) {
      const c0 = rows[sIdx].getElementsByTagNameNS(W_NS, 'tc')[0];
      if (!c0) continue;
      const ps = Array.from(c0.getElementsByTagNameNS(W_NS, 'p'));
      for (const p of ps) {
        const pText = (p.textContent || '').trim();
        const mSeq = pText.match(/^(\d+(?:\.\d+)+)/);
        if (mSeq) {
          const digitsOnly = mSeq[1].replace(/\D/g, '');
          if (digitsOnly.length > maxSeqDigitCount) {
            maxSeqDigitCount = digitsOnly.length;
          }
          if (mSeq[1].length > maxSeqStr.length) {
            maxSeqStr = mSeq[1];
          }
        }
      }
    }
    const isTierB = (maxSeqDigitCount >= 4);
    const bodyRowsSlice = rows.slice(bodyStartIdx);
    const isPureFullWidthRecord = bodyRowsSlice.length > 0 && bodyRowsSlice.every((r) => Array.from(r.getElementsByTagNameNS(W_NS, 'tc')).length === 1);
    const hasSeqLabelsInRecord = bodyRowsSlice.some((r) => {
      const tc0 = r.getElementsByTagNameNS(W_NS, 'tc')[0];
      return /^\d+\.\d+/.test((tc0?.textContent || '').trim());
    });
    const isMultiColRecord = bodyRowsSlice.some((r) => Array.from(r.getElementsByTagNameNS(W_NS, 'tc')).length >= 2);
    const isOutlineSection = outlineSectionSet.has(sectionNumber) || (
      isPureFullWidthRecord
      && (
        session?.context2?.sections?.[sectionNumber]?.items?.some((it) => it?.role === 'FULL_WIDTH_STRUCTURED')
        || session?.topology?.sections?.some((s) => Number(s.sectionNumber) === Number(sectionNumber) && (s.layoutType === 'FULL_WIDTH_OUTLINE' || s.capabilities?.isFullWidthOutline))
      )
    );
    const tableTabDxa = (isPureFullWidthRecord && !hasSeqLabelsInRecord)
      ? 0
      : (useGlobalMultiColTabStop && isMultiColRecord && globalMultiColTabDxa
        ? globalMultiColTabDxa
        : (useGlobalMultiColTabStop && maxSeqStr
          ? (computeSafeSeqTabStopDxa({
              seqText: maxSeqStr,
              tabStops: typographyProfile?.tabStops || domFallback?.tabStops || ruler,
              seqFontSize: seqSzForEnvelope,
              seqFontFamily: seqFamilyForEnvelope,
              fontMetrics,
              seqBold: seqBoldFlag,
              fallbackIndentDxa: ruler.tierA
            }) || ruler.tierA)
          : (isTierB ? ruler.tierB : ruler.tierA)));
    const targetIndent = String(tableTabDxa || 0);

    const firstMultiColRowIdx = rows.findIndex((r, idx) => {
      if (idx < bodyStartIdx) return false;
      const tcs = Array.from(r.getElementsByTagNameNS(W_NS, 'tc'));
      return tcs.length >= 3 && tcs.filter((c) => (c.textContent || '').trim()).length >= 2;
    });

    for (let rIdx = 0; rIdx < rows.length; rIdx++) {
      const row = rows[rIdx];
      const cells = Array.from(row.getElementsByTagNameNS(W_NS, 'tc'));
      if (cells.length === 0) continue;

      // 2.1 Row 0 (仅当表内嵌章节标题行时锁为 SECTION_HEADER；外置标题表从 Row 0 起即正文)
      if (!hasExtTitle && rIdx === 0) {
        const secHeaderToken = tokens.SECTION_HEADER;
        for (const cell of cells) {
          const ps = Array.from(cell.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of ps) {
            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText) {
                run.parentNode?.removeChild(run);
                continue;
              }
              setRunStyleNodes(doc, run, {
                fontFamily: secHeaderToken.font,
                asciiFontFamily: secHeaderToken.asciiFont,
                fontSize: secHeaderToken.sz,
                bold: secHeaderToken.bold !== false
              });
            }
          }
        }
        continue;
      }

      const c0TextTrim = (cells[0]?.textContent || '').trim();
      const c0HasSeq = /^(\d+(?:\.\d+)+)/.test(c0TextTrim);
      const isMultiColGroupRow = cells.length >= 3 && cells.slice(1).every((c) => !(c.textContent || '').trim());
      const isPreGridExplanationRow = (firstMultiColRowIdx > bodyStartIdx && rIdx === firstMultiColRowIdx - 1 && cells.length === 1 && !/^\d+\.\d+/.test(c0TextTrim) && !/[：:]$/.test(c0TextTrim));

      // 2.2 多列表格列标题行 (严格依据 OOXML <w:tblHeader/> 或首个非数值多列标题行判定，零长度猜测)
      const trHasTblHeader = row.getElementsByTagNameNS(W_NS, 'tblHeader').length > 0;
      const hasNumericMultiColCell = cells.slice(1).some((c) =>
        /^\s*(?:[<>≤≥~～±]?\s*\d+(?:[.,\-–—]\d+)*\s*%?)\s*$/.test((c.textContent || '').trim())
      );
      const isStructuredMultiColHeader = Boolean(
        cells.length >= 3
        && rIdx >= bodyStartIdx
        && (
          trHasTblHeader
          || (
            firstMultiColRowIdx >= bodyStartIdx
            && rIdx === firstMultiColRowIdx
            && !hasNumericMultiColCell
            && (
              preserveMultiColCenter
              || cells.every((c) => (c.textContent || '').trim().length > 0 && c.getElementsByTagNameNS(W_NS, 'b').length > 0)
            )
          )
        )
      );
      const resolvedTableHeaderAlign = l1Policy?.roleAlignDefaults?.TABLE_HEADER
        ?? (l1Policy?.roleAuditRules?.TABLE_HEADER?.lockGridCenter ? 'center' : null)
        ?? profileRoles?.TABLE_HEADER?.align
        ?? (preserveMultiColCenter ? 'center' : null);
      const shouldCenterHeaderRow = resolvedTableHeaderAlign === 'center';
      if (isStructuredMultiColHeader) {
        const tblHeaderToken = tokens.TABLE_HEADER;
        for (const cell of cells) {
          if (shouldCenterHeaderRow || profileRoles?.TABLE_HEADER?.vAlign === 'center') setCellVerticalCenter(cell, doc);
          const ps = Array.from(cell.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of ps) {
            if (resolvedTableHeaderAlign) {
              let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || doc.createElementNS(W_NS, 'w:pPr');
              if (!pPr.parentNode) p.insertBefore(pPr, p.firstChild);
              clearParagraphIndent(pPr);
              let jcEl = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
              if (!jcEl) {
                jcEl = doc.createElementNS(W_NS, 'w:jc');
                pPr.appendChild(jcEl);
              }
              setWAttr(jcEl, 'val', resolvedTableHeaderAlign);
            }
            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length) {
                run.parentNode?.removeChild(run);
                continue;
              }
              setRunStyleNodes(doc, run, {
                fontFamily: tblHeaderToken.font,
                asciiFontFamily: tblHeaderToken.asciiFont,
                fontSize: tblHeaderToken.sz,
                bold: true
              });
            }
            setParagraphMarkStyleNodes(doc, p, {
              fontFamily: tblHeaderToken.font,
              asciiFontFamily: tblHeaderToken.asciiFont,
              fontSize: tblHeaderToken.sz,
              bold: true,
              ensureCreate: true
            });
          }
        }
        continue;
      }

      // 2.3 多列数据网格行 (cells.length >= 3)
      if (cells.length >= 3 && !c0HasSeq && (!preserveMultiColCenter || !isMultiColGroupRow)) {
        const targetJc = l1Policy?.roleAlignDefaults?.DATA_ROW
          ?? (l1Policy?.roleAuditRules?.DATA_ROW?.lockGridCenter ? 'center' : null)
          ?? profileRoles?.DATA_ROW?.align
          ?? (preserveMultiColCenter ? 'center' : null);
        const shouldCenterDataCell = targetJc === 'center' || profileRoles?.DATA_ROW?.vAlign === 'center';
        for (const cell of cells) {
          if (shouldCenterDataCell) setCellVerticalCenter(cell, doc);
          const ps = Array.from(cell.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of ps) {
            const numPrs = Array.from(p.getElementsByTagNameNS(W_NS, 'numPr'));
            numPrs.forEach(n => n.parentNode?.removeChild(n));

            const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || doc.createElementNS(W_NS, 'w:pPr');
            if (!pPr.parentNode) p.insertBefore(pPr, p.firstChild);

            clearParagraphIndent(pPr);
            const pPrNumPrs = Array.from(pPr.getElementsByTagNameNS(W_NS, 'numPr'));
            pPrNumPrs.forEach(n => pPr.removeChild(n));
            const tabsInPPr = Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs'));
            tabsInPPr.forEach(n => pPr.removeChild(n));

            if (targetJc) {
              let jcEl = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
              if (!jcEl) {
                jcEl = doc.createElementNS(W_NS, 'w:jc');
                pPr.appendChild(jcEl);
              }
              setWAttr(jcEl, 'val', targetJc);
            }

            const isEmptyValCell = !(p.textContent || '').trim();
            setParagraphMarkStyleNodes(doc, pPr, {
              fontFamily: targetFont,
              asciiFontFamily: targetAscii,
              fontSize: targetSz,
              bold: (!isMultiColGroupRow && isEmptyValCell) ? false : undefined,
              ensureCreate: isEmptyValCell
            });

            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length) {
                run.parentNode?.removeChild(run);
                continue;
              }
              setRunStyleNodes(doc, run, {
                fontFamily: targetFont,
                asciiFontFamily: targetAscii,
                fontSize: targetSz,
                bold: false
              });
            }
            formatRunsWithSuperSubRules(doc, p, formulaSuperSubRules, () => ({
              fontFamily: targetFont,
              asciiFontFamily: targetAscii,
              fontSize: targetSz,
              bold: false
            }));
          }
        }
        continue;
      }

      const rowRoleInfo = typeof options.resolveRowRole === 'function'
        ? options.resolveRowRole({ sectionNumber, rowIndex: rIdx, cells, rawCellText: c0TextTrim, isPreGridExplanationRow, isOutlineSection })
        : null;
      const rowIsExplicitExplanation = Boolean(rowRoleInfo?.isExplicitExplanation);

      // 2.4 多列表格行 (cells.length > 1)
      if (cells.length > 1) {
        const labelCell = cells[0];
        const targetLblSz = tokens.LABEL_BOLD.sz;
        const targetLblFont = tokens.LABEL_BOLD.font;
        const targetLblAscii = tokens.LABEL_BOLD.asciiFont;
        const targetSeqSz = typographyProfile?.seqFontSize
          ? String(typographyProfile.seqFontSize)
          : (isTierB ? tokens.LABEL_SEQ_TIER_B.sz : tokens.LABEL_SEQ.sz);
        const targetSeqFont = tokens.LABEL_SEQ.asciiFont || tokens.LABEL_SEQ.font;
        const labelText = (labelCell.textContent || '').trim();
        if (!labelText) {
          for (const p of Array.from(labelCell.getElementsByTagNameNS(W_NS, 'p'))) {
            Array.from(p.getElementsByTagNameNS(W_NS, 'r')).forEach((run) => {
              if (!(run.textContent || '').trim() && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length) {
                run.parentNode?.removeChild(run);
              }
            });
            setParagraphMarkStyleNodes(doc, p, {
              fontFamily: targetLblFont,
              asciiFontFamily: targetLblAscii,
              fontSize: targetLblSz,
              ensureCreate: true
            });
          }
        }
        if (labelText) {
          const ps = Array.from(labelCell.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of ps) {
            const numPrs = Array.from(p.getElementsByTagNameNS(W_NS, 'numPr'));
            numPrs.forEach(n => n.parentNode?.removeChild(n));

            const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || doc.createElementNS(W_NS, 'w:pPr');
            if (!pPr.parentNode) p.insertBefore(pPr, p.firstChild);

            Array.from(pPr.getElementsByTagNameNS(W_NS, 'numPr')).forEach(n => pPr.removeChild(n));

            let jcLbl = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
            const pText = (p.textContent || '').trim();
            const mSeq = pText.match(/^(\d+(?:\.\d+)+)\s*(.*)$/);
            const hasSeq = Boolean(mSeq);
            const col0RoleKey = hasSeq ? 'SEQUENCED_LABEL' : (isMultiColGroupRow ? 'PARENT_LABEL' : 'CHILD_LABEL');
            const resolvedLblAlign = profileRoles?.[col0RoleKey]?.align || l1Policy?.roleAlignDefaults?.[col0RoleKey] || 'left';
            if (preserveMultiColCenter) {
              const curJcLbl = jcLbl ? (jcLbl.getAttributeNS(W_NS, 'val') || jcLbl.getAttribute('w:val')) : null;
              const shouldNormalizeJc = !jcLbl || curJcLbl === 'both' || curJcLbl === 'distribute' || (resolvedLblAlign === 'left' && curJcLbl === 'center');
              if (shouldNormalizeJc) {
                if (!jcLbl) {
                  jcLbl = doc.createElementNS(W_NS, 'w:jc');
                  pPr.appendChild(jcLbl);
                }
                setWAttr(jcLbl, 'val', resolvedLblAlign);
              }
            }

            setParagraphMarkStyleNodes(doc, pPr, {
              fontFamily: targetLblFont,
              asciiFontFamily: targetLblAscii,
              fontSize: targetLblSz,
              ensureCreate: !(p.textContent || '').trim()
            });

            if (hasSeq) {
              const seqStr = mSeq[1];
              const rowIndentDxa = useGlobalMultiColTabStop
                ? (Number(targetIndent) || computeSafeSeqTabStopDxa({
                    seqText: seqStr,
                    tabStops: typographyProfile?.tabStops || domFallback?.tabStops || ruler,
                    seqFontSize: seqSzForEnvelope,
                    seqFontFamily: seqFamilyForEnvelope,
                    fontMetrics,
                    seqBold: seqBoldFlag
                  }) || 0)
                : targetIndent;
              formatSequencedLabelParagraph({
                doc,
                p,
                pPr,
                seqStr,
                rawLabelPart: mSeq[2] || '',
                rowIndentDxa,
                seqStyle: {
                  fontFamily: targetFont || targetSeqFont,
                  asciiFontFamily: targetSeqFont,
                  fontSize: targetSeqSz,
                  bold: true
                },
                labelStyle: {
                  fontFamily: targetLblFont,
                  asciiFontFamily: targetLblAscii,
                  fontSize: targetLblSz,
                  bold: !rowIsExplicitExplanation
                },
                emitExplicitTabStop: options.emitExplicitTabStop
              });
            } else {
              if (rowIsExplicitExplanation) {
                clearParagraphIndent(pPr);
              } else {
                let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')[0] || doc.createElementNS(W_NS, 'w:ind');
                setWAttr(ind, 'left', targetIndent);
                ['hanging', 'hangingChars', 'firstLine', 'firstLineChars', 'leftChars'].forEach((a) => {
                  ind.removeAttribute(`w:${a}`);
                  ind.removeAttributeNS(W_NS, a);
                });
                ind.setAttributeNS(W_NS, 'w:leftChars', '0');
                if (!ind.parentNode) pPr.appendChild(ind);
              }
              Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs')).forEach(n => pPr.removeChild(n));
            }

            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length && !run.getElementsByTagNameNS(W_NS, 'tab').length) {
                run.parentNode?.removeChild(run);
                continue;
              }
              const isSeqRun = run.getElementsByTagNameNS(W_NS, 'tab').length > 0 || /^(\d+(?:\.\d+)+)\s*$/.test(runText);
              setRunStyleNodes(doc, run, {
                fontFamily: isSeqRun ? (targetFont || targetSeqFont) : targetLblFont,
                asciiFontFamily: isSeqRun ? targetSeqFont : targetLblAscii,
                fontSize: isSeqRun ? targetSeqSz : targetLblSz,
                bold: isSeqRun ? true : !rowIsExplicitExplanation
              });
            }
          }
        }

        for (let cIdx = 1; cIdx < cells.length; cIdx++) {
          const cell = cells[cIdx];
          const ps = Array.from(cell.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of ps) {
            Array.from(p.getElementsByTagNameNS(W_NS, 'numPr')).forEach(n => n.parentNode?.removeChild(n));

            const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || doc.createElementNS(W_NS, 'w:pPr');
            if (!pPr.parentNode) p.insertBefore(pPr, p.firstChild);

            clearParagraphIndent(pPr);
            Array.from(pPr.getElementsByTagNameNS(W_NS, 'numPr')).forEach(n => pPr.removeChild(n));
            Array.from(pPr.getElementsByTagNameNS(W_NS, 'tabs')).forEach(n => pPr.removeChild(n));

            let jc = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
            if (!jc) {
              jc = doc.createElementNS(W_NS, 'w:jc');
              pPr.appendChild(jc);
            }
            setWAttr(jc, 'val', 'left');

            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length) {
                run.parentNode?.removeChild(run);
                continue;
              }
              const isSubLabel = !preserveMultiColCenter && (/[：:]$/.test(runText) || /^[：:]$/.test(runText));
              setRunStyleNodes(doc, run, {
                fontFamily: targetFont,
                asciiFontFamily: targetAscii,
                fontSize: targetSz,
                bold: isSubLabel ? undefined : false
              });
            }
            const isEmptyValCell = !(p.textContent || '').trim();
            setParagraphMarkStyleNodes(doc, pPr, {
              fontFamily: targetFont,
              asciiFontFamily: targetAscii,
              fontSize: targetSz,
              bold: (!isMultiColGroupRow && isEmptyValCell) ? false : undefined,
              ensureCreate: isEmptyValCell
            });
            formatRunsWithSuperSubRules(doc, p, formulaSuperSubRules, ({ originalBold }) => ({
              fontFamily: targetFont,
              asciiFontFamily: targetAscii,
              fontSize: targetSz,
              bold: preserveMultiColCenter ? false : originalBold
            }));
          }
        }
      } else {
        // 2.5 单列表格行 (cells.length === 1)
        const cell = cells[0];
        const ps = Array.from(cell.getElementsByTagNameNS(W_NS, 'p'));
        const isStructuralOutlineCell = isOutlineSection || (
          ps.length > 1 && ps.some((p) => {
            const ind = p.getElementsByTagNameNS(W_NS, 'ind')?.[0];
            return Boolean(ind?.getAttributeNS(W_NS, 'hanging') || ind?.getAttribute('w:hanging') || p.getElementsByTagNameNS(W_NS, 'tab').length);
          })
        );
        const mustBoldSingleCol = rowRoleInfo?.mustBoldSingleCol !== undefined
          ? Boolean(rowRoleInfo.mustBoldSingleCol)
          : false;

        const targetSingleLblSz = tokens.LABEL_BOLD.sz;
        const targetSingleLblFont = tokens.LABEL_BOLD.font;
        const targetSingleLblAscii = tokens.LABEL_BOLD.asciiFont;
        const targetSingleSeqSz = typographyProfile?.seqFontSize
          ? String(typographyProfile.seqFontSize)
          : (isTierB ? tokens.LABEL_SEQ_TIER_B.sz : tokens.LABEL_SEQ.sz);
        const targetSingleSeqFont = tokens.LABEL_SEQ.asciiFont || tokens.LABEL_SEQ.font;

        for (const p of ps) {
          Array.from(p.getElementsByTagNameNS(W_NS, 'numPr')).forEach(n => n.parentNode?.removeChild(n));

          const pText = (p.textContent || '').trim();
          if (!pText) {
            Array.from(p.getElementsByTagNameNS(W_NS, 'r')).forEach((run) => {
              if (!(run.textContent || '').trim() && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length) {
                run.parentNode?.removeChild(run);
              }
            });
            setParagraphMarkStyleNodes(doc, p, {
              fontFamily: mustBoldSingleCol ? targetSingleLblFont : targetFont,
              asciiFontFamily: mustBoldSingleCol ? targetSingleLblAscii : targetAscii,
              fontSize: mustBoldSingleCol ? targetSingleLblSz : targetSz,
              bold: mustBoldSingleCol ? true : false,
              ensureCreate: true
            });
            continue;
          }

          if (isStructuralOutlineCell) {
            const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
            if (pPr) {
              let jcOut = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
              const curJcOut = jcOut ? (jcOut.getAttributeNS(W_NS, 'val') || jcOut.getAttribute('w:val')) : null;
              if (!jcOut || curJcOut === 'both' || curJcOut === 'distribute') {
                if (!jcOut) {
                  jcOut = doc.createElementNS(W_NS, 'w:jc');
                  pPr.appendChild(jcOut);
                }
                setWAttr(jcOut, 'val', 'left');
              }
              setParagraphMarkStyleNodes(doc, pPr, {
                fontFamily: targetFont,
                asciiFontFamily: targetAscii,
                fontSize: targetSz
              });
            }
            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const rTxt = (run.textContent || '').trim();
              const isOutlineSeqRun = run.getElementsByTagNameNS(W_NS, 'tab').length > 0 || /^\d+(?:\.\d+)+$/.test(rTxt);
              setRunStyleNodes(doc, run, {
                fontFamily: isOutlineSeqRun ? (tokens.LABEL_SEQ.font || targetFont) : targetFont,
                asciiFontFamily: isOutlineSeqRun ? tokens.LABEL_SEQ.asciiFont : targetAscii,
                fontSize: isOutlineSeqRun ? tokens.LABEL_SEQ.sz : targetSz
              });
            }
            formatRunsWithSuperSubRules(doc, p, formulaSuperSubRules, ({ originalBold }) => ({
              fontFamily: targetFont,
              asciiFontFamily: targetAscii,
              fontSize: targetSz,
              bold: originalBold
            }));
            continue;
          }

          const singleMSeq = (preserveMultiColCenter && !isPreGridExplanationRow && !rowIsExplicitExplanation) ? pText.match(/^(\d+(?:\.\d+)+)\s*(.*)$/) : null;
          if (singleMSeq) {
            const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || doc.createElementNS(W_NS, 'w:pPr');
            if (!pPr.parentNode) p.insertBefore(pPr, p.firstChild);
            let jcSingleSeq = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
            const curJcSingleSeq = jcSingleSeq ? (jcSingleSeq.getAttributeNS(W_NS, 'val') || jcSingleSeq.getAttribute('w:val')) : null;
            if (!jcSingleSeq || curJcSingleSeq === 'both' || curJcSingleSeq === 'distribute') {
              if (!jcSingleSeq) {
                jcSingleSeq = doc.createElementNS(W_NS, 'w:jc');
                pPr.appendChild(jcSingleSeq);
              }
              setWAttr(jcSingleSeq, 'val', 'left');
            }
            setParagraphMarkStyleNodes(doc, pPr, {
              fontFamily: targetSingleLblFont,
              asciiFontFamily: targetSingleLblAscii,
              fontSize: targetSingleLblSz
            });
            const seqStr = singleMSeq[1];
            const rowIndentDxa = useGlobalMultiColTabStop
              ? (Number(targetIndent) || computeSafeSeqTabStopDxa({
                  seqText: seqStr,
                  tabStops: typographyProfile?.tabStops || domFallback?.tabStops || ruler,
                  seqFontSize: seqSzForEnvelope,
                  seqFontFamily: seqFamilyForEnvelope,
                  fontMetrics,
                  seqBold: seqBoldFlag
                }) || 0)
              : targetIndent;
            formatSequencedLabelParagraph({
              doc,
              p,
              pPr,
              seqStr,
              rawLabelPart: singleMSeq[2] || '',
              rowIndentDxa,
              seqStyle: {
                fontFamily: targetFont || targetSingleSeqFont,
                asciiFontFamily: targetSingleSeqFont,
                fontSize: targetSingleSeqSz,
                bold: true
              },
              labelStyle: {
                fontFamily: targetSingleLblFont,
                asciiFontFamily: targetSingleLblAscii,
                fontSize: targetSingleLblSz,
                bold: true
              },
              emitExplicitTabStop: options.emitExplicitTabStop
            });
            continue;
          }

          if (preserveMultiColCenter) {
            const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0] || doc.createElementNS(W_NS, 'w:pPr');
            if (!pPr.parentNode) p.insertBefore(pPr, p.firstChild);
            let jcSingle = pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
            const curJcSingle = jcSingle ? (jcSingle.getAttributeNS(W_NS, 'val') || jcSingle.getAttribute('w:val')) : null;
            if (mustBoldSingleCol || !curJcSingle || curJcSingle === 'both' || curJcSingle === 'distribute') {
              if (!jcSingle) {
                jcSingle = doc.createElementNS(W_NS, 'w:jc');
                pPr.appendChild(jcSingle);
              }
              setWAttr(jcSingle, 'val', 'left');
            }
            if (mustBoldSingleCol && !/^\d+(?:\.\d+)+(?:\s|$)/.test(pText) && Number(targetIndent) > 0) {
              let ind = pPr.getElementsByTagNameNS(W_NS, 'ind')[0] || doc.createElementNS(W_NS, 'w:ind');
              setWAttr(ind, 'left', targetIndent);
              ['hanging', 'firstLine', 'leftChars', 'hangingChars', 'firstLineChars'].forEach((a) => {
                ind.removeAttribute(`w:${a}`);
                ind.removeAttributeNS(W_NS, a);
              });
              if (!ind.parentNode) pPr.appendChild(ind);
            } else if (!mustBoldSingleCol && (rowIsExplicitExplanation || !/^\d+(?:\.\d+)+(?:\s|$)/.test(pText))) {
              const pRoleInfo = typeof options.resolveRowRole === 'function'
                ? options.resolveRowRole({ sectionNumber, rowIndex: rIdx, cells, rawCellText: pText, isPreGridExplanationRow, isOutlineSection })
                : rowRoleInfo;
              if (pRoleInfo?.isExplicitExplanation || pRoleInfo?.roleKey !== 'VALUE_LINE') {
                zeroParagraphIndent(doc, pPr);
              }
            }
            setParagraphMarkStyleNodes(doc, pPr, {
              fontFamily: mustBoldSingleCol ? targetSingleLblFont : targetFont,
              asciiFontFamily: mustBoldSingleCol ? targetSingleLblAscii : targetAscii,
              fontSize: mustBoldSingleCol ? targetSingleLblSz : targetSz
            });
          }

          const hasExistingBold = p.getElementsByTagNameNS(W_NS, 'b').length > 0;
          const kvMatch = (!preserveMultiColCenter && hasExistingBold) ? pText.match(/^(\s*[^：:\n]+?)([:：])\s*(.+)$/) : null;

          if (kvMatch && !/^(?:https?|ftp|\d{1,2})$/i.test(kvMatch[1].trim())) {
            const valText = kvMatch[3]?.trim() || '';
            const normDocLang = canonicalizeLocaleCode(
              options.language || typographyProfile?.language || (isEnglish ? 'en' : 'zh'),
              typographyProfile?.languageChannelAliases || l1Policy?.languageChannelAliases || null
            );
            const kvColon = options?.kvColon
              ?? l1Policy?.outlinePolicyDefaults?.kvColonByLang?.[normDocLang]
              ?? l1Policy?.outlinePolicyDefaults?.kvColonByLang?.default
              ?? kvMatch[2];
            const kvSep = options?.kvValueSeparator
              ?? l1Policy?.outlinePolicyDefaults?.kvValueSeparatorByLang?.[normDocLang]
              ?? l1Policy?.outlinePolicyDefaults?.kvValueSeparatorByLang?.default
              ?? '';
            let labelText = (kvMatch[1].replace(/[:：\s.]+$/, '') + kvColon).trim();
            if (kvSep && valText) labelText += kvSep;

            Array.from(p.getElementsByTagNameNS(W_NS, 'r')).forEach(r => p.removeChild(r));

            const r1 = doc.createElementNS(W_NS, 'w:r');
            const t1 = doc.createElementNS(W_NS, 'w:t');
            t1.setAttribute('xml:space', 'preserve');
            t1.textContent = labelText;
            r1.appendChild(t1);
            setRunStyleNodes(doc, r1, { fontFamily: targetFont, asciiFontFamily: targetAscii, fontSize: targetSz, bold: true });
            p.appendChild(r1);

            if (valText) {
              const r2 = doc.createElementNS(W_NS, 'w:r');
              const t2 = doc.createElementNS(W_NS, 'w:t');
              t2.setAttribute('xml:space', 'preserve');
              t2.textContent = valText;
              r2.appendChild(t2);
              setRunStyleNodes(doc, r2, { fontFamily: targetFont, asciiFontFamily: targetAscii, fontSize: targetSz, bold: false });
              p.appendChild(r2);
            }
          } else {
            const rowRoleKeyUpper = String(rowRoleInfo?.roleKey || '').toUpperCase();
            const isExplicitLabelRole = rowRoleKeyUpper === 'CHILD_LABEL'
              || rowRoleKeyUpper === 'PARENT_LABEL'
              || rowRoleKeyUpper === 'SUB_LABEL'
              || rowRoleKeyUpper === 'SEQUENCED_LABEL';
            const isPureLabel = mustBoldSingleCol || (!rowIsExplicitExplanation && (isExplicitLabelRole || hasExistingBold));
            const explicitBold = rowIsExplicitExplanation ? false : (mustBoldSingleCol ? true : (isPureLabel ? true : (preserveMultiColCenter ? false : undefined)));
            const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
            for (const run of runs) {
              const runText = (run.textContent || '').trim();
              if (!runText && !run.getElementsByTagNameNS(W_NS, 'drawing').length && !run.getElementsByTagNameNS(W_NS, 'br').length) {
                run.parentNode?.removeChild(run);
                continue;
              }
              setRunStyleNodes(doc, run, {
                fontFamily: targetFont,
                asciiFontFamily: targetAscii,
                fontSize: targetSz,
                bold: explicitBold
              });
            }
          }
          formatRunsWithSuperSubRules(doc, p, formulaSuperSubRules, ({ originalBold }) => ({
            fontFamily: targetFont,
            asciiFontFamily: targetAscii,
            fontSize: targetSz,
            bold: rowIsExplicitExplanation ? false : (mustBoldSingleCol ? true : originalBold)
          }));
        }
      }
    }
  }

  return { success: true, ruler, tokens };
}

// @ANTIGRAVITY_INVARIANT_LOCK_START: APPLY_GLOBAL_TYPOGRAPHY_PROJECTION_IMMUTABLE
/**
 * 编辑器底层法定投影：全文档跨章节终审排版投影引擎 (Global Typography Projection Engine)
 * 物理杜绝跨章节字阶脱节、局部 Agent 私自篡改或审计误导修改。
 * 遍历全文档所有 16 个表格的所有行、列、单元格、段落与 Run，以及页眉页脚底层 XML，统一单向强制投影为标准 Design Tokens！
 * 彻底废除任何针对字符长度局部缩小英文序号至 18 或 15 的非标准逻辑！
 * 包含：页眉页脚 XML 投影、全章节大标题 Row 0 投影、第 0 列序号/标签投影、填写值顶格左对齐常规体投影、复合通栏行原生解耦。
 */
export function applyGlobalTypographyProjection(engineOrSession, isEnglish = false, typographyProfile = null, docDefaults = null, options = {}) {
  return applyUnifiedTypographyProjection(engineOrSession, {
    ...options,
    isEnglish,
    typographyProfile,
    docDefaults
  });
}
// @ANTIGRAVITY_INVARIANT_LOCK_END

/**
 * 通用企业主体预设插槽绑定原语 (Generic Entity Preset Slot Binding)
 * 彻底解耦企业个体信息与系统底层拓扑，将法人元数据纯净注入 Section 1、Section 16 与页眉页脚
 *
 * @param {Object} engineOrSession - docxEngine 实例或工作会话
 * @param {Object} preset - 标准企业预设对象 (CompanyPreset)
 * @param {Object} [options={}] - 配置项 (isEnglish, modelCode, revisionDate 等)
 * @returns {Object} { success: boolean, appliedSlots: Array, companyName: string }
 */

