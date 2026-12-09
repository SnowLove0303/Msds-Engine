import { W_NS, getAttr, extractParagraphStyle } from './style-defaults-reader.js';

export function discoverBodyFlow(doc, docDefaults, options = {}) {
  const body = doc.getElementsByTagNameNS(W_NS, 'body')?.[0];
  if (!body) return { preambleBlocks: [], trailingBlocks: [], sectionGroups: [], pageBreakBetweenTablesCount: 0 };

  const children = Array.from(body.childNodes).filter(
    n => n.nodeType === 1 && n.namespaceURI === W_NS && (n.localName === 'p' || n.localName === 'tbl')
  );

  const l1HeadingStyleRe = options?.headingStylePattern ? new RegExp(String(options.headingStylePattern), 'i') : null;
  const l1HeadingTextRe = Array.isArray(options?.sectionHeadingPatterns) && options.sectionHeadingPatterns.length > 0
    ? new RegExp(options.sectionHeadingPatterns.join('|'), 'i')
    : null;
  const defaultBodySz = Number(docDefaults?.sz || 0);

  const isHeadingParagraph = (pNode) => {
    const text = (pNode.textContent || '').replace(/\s+/g, ' ').trim();
    if (!text) return false;
    const pPr = pNode.getElementsByTagNameNS(W_NS, 'pPr')?.[0];
    const hasOutlineLvl = Boolean(pPr?.getElementsByTagNameNS(W_NS, 'outlineLvl')?.[0]);
    const pStyle = getAttr(pPr?.getElementsByTagNameNS(W_NS, 'pStyle')?.[0], 'val') || '';
    const styleDef = pStyle ? docDefaults?.stylesMap?.[pStyle] : null;
    const styleHasOutlineLvl = styleDef?.outlineLvl !== undefined && styleDef?.outlineLvl !== null;
    const hasHeadingStyle = styleHasOutlineLvl
      || /^(?:heading|toc\s*\d)/i.test(pStyle)
      || Boolean(l1HeadingStyleRe && l1HeadingStyleRe.test(pStyle));
    const hasSeqHeading = /^\s*(?:\d+(?:\.\d+)*(?:[.、:：\s\-\)]|$)|[IVXLCDM]+\.)/.test(text)
      || Boolean(l1HeadingTextRe && l1HeadingTextRe.test(text));
    const firstRun = pNode.getElementsByTagNameNS(W_NS, 'r')?.[0];
    const firstRPr = firstRun?.getElementsByTagNameNS(W_NS, 'rPr')?.[0];
    const firstB = firstRun?.getElementsByTagNameNS(W_NS, 'b')?.[0] || pPr?.getElementsByTagNameNS(W_NS, 'rPr')?.[0]?.getElementsByTagNameNS(W_NS, 'b')?.[0];
    const firstRunBold = Boolean(firstB) && getAttr(firstB, 'val') !== '0' && getAttr(firstB, 'val') !== 'false';
    const firstSzEl = firstRPr?.getElementsByTagNameNS(W_NS, 'sz')?.[0] || firstRun?.getElementsByTagNameNS(W_NS, 'sz')?.[0];
    const firstRunSz = Number(getAttr(firstSzEl, 'val') || styleDef?.sz || 0);
    const hasLargerFont = defaultBodySz > 0 && firstRunSz > defaultBodySz;
    return hasOutlineLvl || hasHeadingStyle || (hasSeqHeading && (firstRunBold || hasLargerFont));
  };

  const firstTblIdx = children.findIndex(n => n.localName === 'tbl');
  const lastTblIdx = children.map(n => n.localName).lastIndexOf('tbl');

  const preambleBlocks = [];
  const trailingBlocks = [];
  const sectionGroups = [];
  let pendingHeading = null;
  let globalTblIdx = 0;
  let pageBreakBetweenTablesCount = 0;

  children.forEach((node, idx) => {
    if (node.localName === 'p') {
      const hasPageBreak = Array.from(node.getElementsByTagNameNS(W_NS, 'br')).some(b => getAttr(b, 'type') === 'page');
      if (hasPageBreak && firstTblIdx !== -1 && idx > firstTblIdx && idx < lastTblIdx) {
        pageBreakBetweenTablesCount += 1;
      }
      const text = (node.textContent || '').replace(/\s+/g, ' ').trim();
      const pStyle = extractParagraphStyle(node, docDefaults);

      if (firstTblIdx === -1 || idx < firstTblIdx) {
        if (text && !isHeadingParagraph(node)) {
          preambleBlocks.push({ blockIndex: idx, ...pStyle });
          return;
        }
      } else if (idx > lastTblIdx) {
        if (text) trailingBlocks.push({ blockIndex: idx, ...pStyle });
        return;
      }

      if (isHeadingParagraph(node)) {
        pendingHeading = { text, node, style: pStyle };
      }
      return;
    }

    if (node.localName === 'tbl') {
      const trs = Array.from(node.getElementsByTagNameNS(W_NS, 'tr'));
      if (trs.length === 0) {
        globalTblIdx++;
        return;
      }
      if (pendingHeading) {
        sectionGroups.push({
          externalHeading: pendingHeading.text,
          externalHeadingStyle: pendingHeading.style,
          hasExternalTitle: true,
          tables: [{ tblNode: node, tableIndex: globalTblIdx }]
        });
        pendingHeading = null;
      } else {
        sectionGroups.push({
          externalHeading: null,
          externalHeadingStyle: null,
          hasExternalTitle: false,
          tables: [{ tblNode: node, tableIndex: globalTblIdx }]
        });
      }
      globalTblIdx++;
    }
  });

  return { preambleBlocks, trailingBlocks, sectionGroups, pageBreakBetweenTablesCount };
}

/**
 * Layer 9: 依据 9 大层面清单核查构建后的拓扑完整性
 */
