import {
  W_NS,
  firstChild,
  parseXml,
  serializer
} from './xml-dom-utils.js';
import {
  cellText,
  extractProductModelFromEngine,
  extractModelFromText
} from './docx-parser.js';

export function extractHeaderFooterData(engine, options = {}) {
  if (!engine) return null;
  const domainRules = options?.ooxmlDomainRules || engine?.ooxmlDomainRules || {};
  const hfSchema = options?.headerFooterSchema || domainRules.headerFooterSchema || {};
  const slots = hfSchema.slots || {};
  const dateSlot = hfSchema.dateSlot || {};
  const enTitleRes = Array.isArray(hfSchema.enTitlePatterns) ? hfSchema.enTitlePatterns.map((p) => new RegExp(p, 'i')) : [];
  const docCodeRe = hfSchema.docCodePattern ? new RegExp(hfSchema.docCodePattern, 'i') : null;
  const docCodeSuffix = String(hfSchema.docCodeSuffix || '');
  const companyRes = Array.isArray(hfSchema.companyPatterns) ? hfSchema.companyPatterns.map((p) => new RegExp(p, 'i')) : [];
  const dateLabelRe = Array.isArray(dateSlot.labelPatterns) && dateSlot.labelPatterns.length > 0
    ? new RegExp(`(?:${dateSlot.labelPatterns.join('|')})`, 'i')
    : null;
  const dateExtractRe = dateSlot.dateExtractPattern
    ? new RegExp(dateSlot.dateExtractPattern)
    : /(\d{4}[-\/.\s]\d{1,2}[-\/.\s]\d{1,2})/;
  const versionPrefix = String(hfSchema.versionPrefix || 'Version').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const versionRe = new RegExp(`${versionPrefix}[：:\\s]*(V?[\\d.]+)`, 'i');

  const data = {
    title: '',
    version: hfSchema.defaultVersion ?? '',
    model: '',
    company: '',
    docCode: '',
    revisionDate: '',
    language: hfSchema.defaultLanguage ?? '',
    entity: '',
  };

  const titleParIdx = Number.isInteger(slots.headerTitleParagraphIndex) ? slots.headerTitleParagraphIndex : 0;
  const versionParIdx = Number.isInteger(slots.headerVersionParagraphIndex) ? slots.headerVersionParagraphIndex : 1;
  const hasExplicitModelTblSlot = Number.isInteger(slots.headerModelTableIndex);
  const modelTblIdx = hasExplicitModelTblSlot ? slots.headerModelTableIndex : 0;

  // 1. Scan supportingXml headers and footers using L1 schema slots
  for (const [partName, xmlText] of Object.entries(engine.supportingXml || {})) {
    if (!/^word\/(?:header|footer)\d+\.xml$/.test(partName) || !xmlText) continue;
    try {
      const doc = parseXml(xmlText, partName);
      if (/header/i.test(partName)) {
        const pars = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));
        if (pars[titleParIdx]) {
          const t = pars[titleParIdx].textContent?.trim();
          if (t) {
            data.title = t;
            if (enTitleRes.some((re) => re.test(t))) {
              data.language = 'EN';
            }
          }
        }
        if (pars[versionParIdx]) {
          const t = pars[versionParIdx].textContent?.trim() || '';
          const vm = t.match(versionRe);
          if (vm) data.version = vm[1].startsWith('V') ? vm[1] : `V${vm[1]}`;
        }
        const tbls = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
        const tbl = tbls[modelTblIdx] || null;
        if (tbl && (hasExplicitModelTblSlot || tbl.getElementsByTagNameNS(W_NS, 'tc').length === 1)) {
          const m = tbl.textContent?.trim();
          if (m) data.model = m;
        }
      } else if (/footer/i.test(partName)) {
        const tbl = doc.getElementsByTagNameNS(W_NS, 'tbl')[0];
        if (tbl) {
          const rows = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
          for (const row of rows) {
            const cells = Array.from(row.getElementsByTagNameNS(W_NS, 'tc'));
            for (const cell of cells) {
              const cText = cell.textContent?.trim() || '';
              if (!data.docCode && docCodeRe) {
                const codeM = cText.match(docCodeRe);
                if (codeM) {
                  data.docCode = codeM[0];
                  if (!data.model && codeM[1]) data.model = codeM[1];
                }
              }
              if (!data.companyExplicit && companyRes.some((re) => re.test(cText))) {
                const stripCodeRe = docCodeSuffix
                  ? new RegExp(`\\s+[A-Za-z0-9_-]+${docCodeSuffix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b.*$`, 'i')
                  : null;
                const cleanedCompany = (stripCodeRe ? cText.replace(stripCodeRe, '') : cText).trim();
                if (cleanedCompany) {
                  data.company = cleanedCompany;
                  data.companyExplicit = true;
                }
              }
              const dm = cText.match(dateExtractRe);
              if (!data.revisionDate && dm) {
                data.revisionDate = dm[1].trim();
              }
            }
          }
        }
      }
    } catch (e) {
      console.warn('[ooxml-io] Failed to parse header/footer part:', partName, e?.message || e);
    }
  }

  // 2. Fallback model extraction ONLY when explicitly opted-in via L1 schema
  const firstTable = engine.records?.find((r) => r.kind === 'table' && r.rows);
  if (firstTable && !data.model && hfSchema.enableHeuristicModelFallback === true) {
    data.model = extractProductModelFromEngine(engine);
  }
  if (!data.model && engine.sourceName && hfSchema.enableHeuristicModelFallback === true) {
    data.model = extractModelFromText(engine.sourceName);
  }

  if (data.model && !data.docCode && docCodeSuffix) {
    data.docCode = `${data.model}${docCodeSuffix}`;
  }

  if (!data.revisionDate && hfSchema.fallbackTodayDate === true) {
    const d = new Date();
    const yyyy = String(d.getFullYear());
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const tpl = data.language === 'EN'
      ? (dateSlot.fallbackDateTemplateEn || '{YYYY}-{MM}-{DD}')
      : (dateSlot.fallbackDateTemplateZh || '{YYYY}-{MM}-{DD}');
    data.revisionDate = tpl.replace('{YYYY}', yyyy).replace('{MM}', mm).replace('{DD}', dd);
  }

  return data;
}

/**
 * 结构化安全更新页眉与页脚，并持久化到 supportingXml 与内存模型
 */


export function normalizeDateString(raw, options = {}) {
  if (!raw) return '';
  const dateSlot = options?.dateSlot
    || options?.headerFooterSchema?.dateSlot
    || options?.ooxmlDomainRules?.headerFooterSchema?.dateSlot
    || {};
  let cleaned = String(raw).trim();
  if (dateSlot.cjkDateDelimiterPattern) {
    cleaned = cleaned.replace(new RegExp(dateSlot.cjkDateDelimiterPattern, 'g'), '-');
  }
  if (dateSlot.cjkDateSuffixPattern) {
    cleaned = cleaned.replace(new RegExp(dateSlot.cjkDateSuffixPattern, 'g'), '');
  }
  const m = cleaned.match(/(\d{4})\s*[\/\-\.]\s*(\d{1,2})\s*[\/\-\.]?\s*(\d{1,2})?/);
  if (!m) return String(raw).trim();
  const y = m[1];
  const mon = m[2].padStart(2, '0');
  const d = (m[3] || '01').padStart(2, '0');
  const sep = options?.separator ?? dateSlot?.normalizedSeparator ?? '-';
  return `${y}${sep}${mon}${sep}${d}`;
}


export function extractAdaptiveRevisionDate(engine, options = {}) {
  if (!engine) return '';
  const dateSlot = options?.headerFooterSchema?.dateSlot
    || options?.ooxmlDomainRules?.headerFooterSchema?.dateSlot
    || engine?.ooxmlDomainRules?.headerFooterSchema?.dateSlot
    || {};
  const labelPatterns = Array.isArray(dateSlot.labelPatterns) ? dateSlot.labelPatterns.filter(Boolean) : [];
  const innerDatePat = dateSlot.dateExtractPattern || '(\\d{4}\\s*[\\/\\-.]\\s*\\d{1,2}\\s*[\\/\\-.]\\s*\\d{1,2})';
  const labelRe = labelPatterns.length > 0
    ? new RegExp(`(?:${labelPatterns.join('|')})[^0-9]{0,30}?${innerDatePat}`, 'i')
    : null;
  const fallbackDateRe = new RegExp(innerDatePat);

  for (const [partName, xmlText] of Object.entries(engine.supportingXml || {})) {
    if (!/footer/i.test(partName) || !xmlText) continue;
    const plainText = xmlText.replace(/<[^>]+>/g, ' ');
    const m = (labelRe ? plainText.match(labelRe) : null) || plainText.match(fallbackDateRe);
    if (m && m[1]) {
      const norm = normalizeDateString(m[1], { dateSlot });
      if (norm) return norm;
    }
  }
  for (const [partName, xmlText] of Object.entries(engine.supportingXml || {})) {
    if (!/header/i.test(partName) || !xmlText) continue;
    const plainText = xmlText.replace(/<[^>]+>/g, ' ');
    const m = (labelRe ? plainText.match(labelRe) : null) || plainText.match(fallbackDateRe);
    if (m && m[1]) {
      const norm = normalizeDateString(m[1], { dateSlot });
      if (norm) return norm;
    }
  }
  return '';
}


export function updateHeaderFooterData(engine, patch = {}, options = {}) {
  if (!engine) return null;
  const domainRules = options?.ooxmlDomainRules || engine?.ooxmlDomainRules || {};
  const hfSchema = options?.headerFooterSchema || domainRules.headerFooterSchema || {};
  const slots = hfSchema.slots || {};
  const dateSlot = hfSchema.dateSlot || {};
  const current = extractHeaderFooterData(engine, options) || {};
  const next = { ...current, ...patch };

  const targetModel = String(next.model || '').trim();
  const placeholderTokens = Array.from(new Set(
    (Array.isArray(options.placeholderTokens)
      ? options.placeholderTokens
      : (Array.isArray(patch.placeholderTokens)
          ? patch.placeholderTokens
          : (Array.isArray(engine?.headerFooterData?.placeholderTokens)
              ? engine.headerFooterData.placeholderTokens
              : (hfSchema.autoReplaceHeaderModelAsPlaceholder === true && current.model && targetModel && current.model !== targetModel ? [current.model] : []))))
      .map((t) => String(t || '').trim())
      .filter((t) => t && t !== targetModel)
  ));
  const placeholderRegexes = placeholderTokens.map((tok) => {
    const escaped = tok.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/-/g, '\\s*-\\s*');
    return new RegExp(escaped, 'gi');
  });
  const targetCompany = String(next.company || '').trim();
  const targetDate = String(next.revisionDate || '').trim();
  const targetVersion = String(next.version || '').trim();
  const targetTitle = String(next.title || '').trim();

  const enFilenameRe = hfSchema.enFilenamePattern ? new RegExp(hfSchema.enFilenamePattern, 'i') : null;
  const isGlobalEn = Boolean(options?.isEnglish)
    || /^en$/i.test(next.language || '')
    || /^en$/i.test(engine?.headerFooterData?.language || '')
    || (enFilenameRe ? enFilenameRe.test(engine?.filename || '') : false);

  const noisePrefixRe = dateSlot.noisePrefixPattern ? new RegExp(dateSlot.noisePrefixPattern, 'i') : null;
  const prefixStripRe = dateSlot.prefixStripPattern ? new RegExp(dateSlot.prefixStripPattern, 'i') : null;
  const docCodeSuffix = String(hfSchema.docCodeSuffix || '');
  const docCodeRe = hfSchema.docCodePattern ? new RegExp(hfSchema.docCodePattern, 'i') : null;
  const companyRes = Array.isArray(hfSchema.companyPatterns) ? hfSchema.companyPatterns.map((p) => new RegExp(p, 'i')) : [];
  const dateLabelRe = Array.isArray(dateSlot.labelPatterns) && dateSlot.labelPatterns.length > 0
    ? new RegExp(`(?:${dateSlot.labelPatterns.join('|')})`, 'i')
    : null;
  const titleMatchRe = hfSchema.titleMatchPattern ? new RegExp(hfSchema.titleMatchPattern, 'i') : null;
  const versionPrefix = String(hfSchema.versionPrefix || 'Version');
  const versionStripRe = new RegExp(`^${versionPrefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[：:\\s]*`, 'i');

  const dateExtractRe = dateSlot.dateExtractPattern
    ? new RegExp(dateSlot.dateExtractPattern)
    : /(\d{4}[-\/.\s]\d{1,2}[-\/.\s]\d{1,2})/;
  const delimNormalizeRe = dateSlot.cjkDateDelimiterPattern
    ? new RegExp(dateSlot.cjkDateDelimiterPattern, 'g')
    : null;
  const suffixNormalizeRe = dateSlot.cjkDateSuffixPattern
    ? new RegExp(dateSlot.cjkDateSuffixPattern, 'g')
    : null;
  const normalizeFooterLayout = hfSchema.normalizeFooterCellLayout === true;

  const formatRevisionDate = (rawDate, forEn) => {
    let cleaned = String(rawDate || '');
    if (noisePrefixRe) cleaned = cleaned.replace(noisePrefixRe, '');
    cleaned = cleaned.replace(/[\u2000-\u200B\u202F\u205F\u3000]/g, ' ').trim();
    if (!cleaned) return '';
    const pureDateRaw = prefixStripRe ? cleaned.replace(prefixStripRe, '').trim() : cleaned;
    if (forEn) {
      let pureDate = pureDateRaw;
      if (delimNormalizeRe) pureDate = pureDate.replace(delimNormalizeRe, '-');
      if (suffixNormalizeRe) pureDate = pureDate.replace(suffixNormalizeRe, '');
      pureDate = pureDate.trim();
      const prefix = dateSlot.formattedPrefixEn ?? '';
      return prefix ? `${prefix}${pureDate}` : pureDate;
    }
    const prefix = dateSlot.formattedPrefixZh ?? '';
    return prefix ? `${prefix}${pureDateRaw}` : pureDateRaw;
  };
  const formattedDate = formatRevisionDate(targetDate, isGlobalEn);

  function setRunProps(doc, rNode, { fontSize = null, bold = null, color = null, fontFamily = null }) {
    if (!rNode) return;
    let rPr = rNode.getElementsByTagNameNS(W_NS, 'rPr')[0];
    if (!rPr) {
      rPr = doc.createElementNS(W_NS, 'w:rPr');
      rNode.insertBefore(rPr, rNode.firstChild);
    }
    // 默认继承母版原生运行属性 (REQ-TOPO-HF-INHERIT-01)：
    // 若母版节点已定义对应属性，则 100% 保留母版原生字号、粗细、字体与颜色；若母版未定义，才注入默认保底值。
    if (fontSize !== null) {
      let sz = rPr.getElementsByTagNameNS(W_NS, 'sz')[0];
      if (!sz) {
        sz = doc.createElementNS(W_NS, 'w:sz');
        sz.setAttributeNS(W_NS, 'w:val', String(fontSize));
        rPr.appendChild(sz);
      }
      let szCs = rPr.getElementsByTagNameNS(W_NS, 'szCs')[0];
      if (!szCs) {
        szCs = doc.createElementNS(W_NS, 'w:szCs');
        szCs.setAttributeNS(W_NS, 'w:val', String(fontSize));
        rPr.appendChild(szCs);
      }
    }
    if (bold !== null) {
      const existingB = rPr.getElementsByTagNameNS(W_NS, 'b')[0];
      if (!existingB && bold) {
        const bNode = doc.createElementNS(W_NS, 'w:b');
        rPr.appendChild(bNode);
      }
    }
    if (color !== null) {
      let colorNode = rPr.getElementsByTagNameNS(W_NS, 'color')[0];
      if (!colorNode) {
        colorNode = doc.createElementNS(W_NS, 'w:color');
        colorNode.setAttributeNS(W_NS, 'w:val', color);
        rPr.appendChild(colorNode);
      }
    }
    if (fontFamily) {
      let fontNode = rPr.getElementsByTagNameNS(W_NS, 'rFonts')[0];
      if (!fontNode) {
        fontNode = doc.createElementNS(W_NS, 'w:rFonts');
        fontNode.setAttributeNS(W_NS, 'w:ascii', fontFamily);
        fontNode.setAttributeNS(W_NS, 'w:eastAsia', fontFamily);
        fontNode.setAttributeNS(W_NS, 'w:hAnsi', fontFamily);
        fontNode.setAttributeNS(W_NS, 'w:cs', fontFamily);
        rPr.appendChild(fontNode);
      }
    }
  }

  for (const [partName, xmlText] of Object.entries(engine.supportingXml || {})) {
    if (!/^word\/(?:header|footer)\d+\.xml$/.test(partName) || !xmlText) continue;
    try {
      const doc = parseXml(xmlText, partName);
      let modified = false;

      const isEnDoc = isGlobalEn;
      const typo = options?.typographyProfile || (isEnDoc ? hfSchema.typography?.en : hfSchema.typography?.zh) || null;
      const partFormattedDate = formatRevisionDate(targetDate, isEnDoc) || formattedDate;
      const titleParIdx = Number.isInteger(slots.headerTitleParagraphIndex) ? slots.headerTitleParagraphIndex : 0;
      const versionParIdx = Number.isInteger(slots.headerVersionParagraphIndex) ? slots.headerVersionParagraphIndex : 1;
      const hasExplicitModelTblSlot = Number.isInteger(slots.headerModelTableIndex);
      const modelTblIdx = hasExplicitModelTblSlot ? slots.headerModelTableIndex : 0;
      const hasExplicitFooterEntitySlot = Number.isInteger(slots.footerEntityRowIndex) && Number.isInteger(slots.footerEntityColIndex);
      const hasExplicitFooterDateSlot = Number.isInteger(slots.footerDateRowIndex) && Number.isInteger(slots.footerDateColIndex);
      const hasExplicitFooterPageSlot = Number.isInteger(slots.footerPageRowIndex) && Number.isInteger(slots.footerPageColIndex);

      if (/header/i.test(partName)) {
        const pars = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));
        const effectiveTitle = targetTitle || (isEnDoc ? hfSchema.defaultTitles?.en : hfSchema.defaultTitles?.zh) || '';
        if (effectiveTitle && pars[titleParIdx]) {
          const p = pars[titleParIdx];
          let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
          if (!pPr) {
            pPr = doc.createElementNS(W_NS, 'w:pPr');
            p.insertBefore(pPr, p.firstChild);
          }
          let jc = firstChild(pPr, 'jc') || pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
          if (!jc) {
            jc = doc.createElementNS(W_NS, 'w:jc');
            pPr.appendChild(jc);
          }
          jc.setAttributeNS(W_NS, 'w:val', 'center');

          const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
          if (runs.length > 0) {
            const titleSzStr = typo?.titleSize != null ? String(typo.titleSize) : null;
            const targetRun = (titleMatchRe ? runs.find((r) => titleMatchRe.test(r.textContent || '')) : null)
              || (titleSzStr ? runs.find((r) => {
                const sz = r.getElementsByTagNameNS(W_NS, 'sz')[0];
                const v = sz?.getAttribute('w:val') || sz?.getAttributeNS(W_NS, 'val');
                return v === titleSzStr;
              }) : null)
              || runs[runs.length - 1];

            let t = targetRun.getElementsByTagNameNS(W_NS, 't')[0];
            if (!t) {
              t = doc.createElementNS(W_NS, 'w:t');
              targetRun.appendChild(t);
            }
            const leadingPad = String(hfSchema.titleLeadingPadding || '');
            t.textContent = (!leadingPad || effectiveTitle.startsWith(' ')) ? effectiveTitle : `${leadingPad}${effectiveTitle}`;
            setRunProps(doc, targetRun, {
              fontSize: typo?.titleSize ?? null,
              bold: typo ? true : null,
              fontFamily: typo?.fontFamily ?? null
            });
            for (const r of runs) {
              if (r !== targetRun) p.removeChild(r);
            }
            modified = true;
          }
        }

        const effectiveVersion = targetVersion || hfSchema.defaultVersion || '';
        if (effectiveVersion && pars[versionParIdx]) {
          const p = pars[versionParIdx];
          let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
          if (!pPr) {
            pPr = doc.createElementNS(W_NS, 'w:pPr');
            p.insertBefore(pPr, p.firstChild);
          }
          let jc = firstChild(pPr, 'jc') || pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
          if (!jc) {
            jc = doc.createElementNS(W_NS, 'w:jc');
            pPr.appendChild(jc);
          }
          jc.setAttributeNS(W_NS, 'w:val', 'right');

          const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
          if (runs.length > 0) {
            let t = runs[0].getElementsByTagNameNS(W_NS, 't')[0];
            if (!t) {
              t = doc.createElementNS(W_NS, 'w:t');
              runs[0].appendChild(t);
            }
            const cleanV = effectiveVersion.replace(versionStripRe, '');
            const sep = isEnDoc ? (hfSchema.versionSeparatorEn ?? ': ') : (hfSchema.versionSeparatorZh ?? ': ');
            t.textContent = `${versionPrefix}${sep}${cleanV}`;
            setRunProps(doc, runs[0], {
              fontSize: typo?.versionSize ?? null,
              bold: typo ? false : null,
              fontFamily: typo?.fontFamily ?? null
            });
            for (let i = 1; i < runs.length; i++) p.removeChild(runs[i]);
            modified = true;
          }
        }

        if (targetModel) {
          const tbls = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
          const tbl = tbls[modelTblIdx] || null;
          if (tbl && (hasExplicitModelTblSlot || tbl.getElementsByTagNameNS(W_NS, 'tc').length === 1)) {
            const tc = tbl.getElementsByTagNameNS(W_NS, 'tc')[0];
            const p = tc?.getElementsByTagNameNS(W_NS, 'p')[0];
            if (p) {
              let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
              if (!pPr) {
                pPr = doc.createElementNS(W_NS, 'w:pPr');
                p.insertBefore(pPr, p.firstChild);
              }
              let jc = firstChild(pPr, 'jc') || pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
              if (!jc) {
                jc = doc.createElementNS(W_NS, 'w:jc');
                pPr.appendChild(jc);
              }
              jc.setAttributeNS(W_NS, 'w:val', 'center');

              const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
              if (runs.length > 0) {
                let t = runs[0].getElementsByTagNameNS(W_NS, 't')[0];
                if (!t) {
                  t = doc.createElementNS(W_NS, 'w:t');
                  runs[0].appendChild(t);
                }
                t.textContent = targetModel;
                setRunProps(doc, runs[0], {
                  fontSize: typo?.modelSize ?? null,
                  bold: typo ? true : null,
                  fontFamily: typo?.fontFamily ?? null
                });
                for (let i = 1; i < runs.length; i++) p.removeChild(runs[i]);
                modified = true;
              }
            }
          }
        }
      } else if (/footer/i.test(partName)) {
        const tblNodes = Array.from(doc.getElementsByTagNameNS(W_NS, 'tbl'));
        let dateUpdated = false;
        let entityUpdated = false;

        if (tblNodes.length > 0) {
          for (let tIdx = 0; tIdx < tblNodes.length; tIdx++) {
            const tbl = tblNodes[tIdx];
            const rows = Array.from(tbl.getElementsByTagNameNS(W_NS, 'tr'));
            for (let rIdx = 0; rIdx < rows.length; rIdx++) {
              const cells = Array.from(rows[rIdx].getElementsByTagNameNS(W_NS, 'tc'));
              for (let cIdx = 0; cIdx < cells.length; cIdx++) {
                const cell = cells[cIdx];
                const p = cell.getElementsByTagNameNS(W_NS, 'p')[0];
                if (!p) continue;
                const cellText = (p.textContent || '').trim();

                const isDateSlotPos = hasExplicitFooterDateSlot && rIdx === slots.footerDateRowIndex && cIdx === slots.footerDateColIndex;
                const isDateCell = (dateLabelRe ? dateLabelRe.test(cellText) : false)
                  || dateExtractRe.test(cellText)
                  || isDateSlotPos;
                if (!dateUpdated && partFormattedDate && isDateCell) {
                  if (normalizeFooterLayout) {
                    let tcPr = cell.getElementsByTagNameNS(W_NS, 'tcPr')[0];
                    if (!tcPr) {
                      tcPr = doc.createElementNS(W_NS, 'w:tcPr');
                      cell.insertBefore(tcPr, cell.firstChild);
                    }
                    let vAlign = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')[0];
                    if (!vAlign) {
                      vAlign = doc.createElementNS(W_NS, 'w:vAlign');
                      tcPr.appendChild(vAlign);
                    }
                    vAlign.setAttributeNS(W_NS, 'w:val', 'center');

                    let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
                    if (!pPr) {
                      pPr = doc.createElementNS(W_NS, 'w:pPr');
                      p.insertBefore(pPr, p.firstChild);
                    }
                    const oldInd = pPr.getElementsByTagNameNS(W_NS, 'ind')[0];
                    if (oldInd) {
                      pPr.removeChild(oldInd);
                      modified = true;
                    }

                    let spacing = pPr.getElementsByTagNameNS(W_NS, 'spacing')[0];
                    if (!spacing) {
                      spacing = doc.createElementNS(W_NS, 'w:spacing');
                      pPr.appendChild(spacing);
                    }
                    spacing.setAttributeNS(W_NS, 'w:line', '0');
                    spacing.setAttributeNS(W_NS, 'w:lineRule', 'atLeast');
                    spacing.removeAttributeNS(W_NS, 'before');
                    spacing.removeAttributeNS(W_NS, 'after');

                    let jc = firstChild(pPr, 'jc') || pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
                    if (!jc) {
                      jc = doc.createElementNS(W_NS, 'w:jc');
                      pPr.appendChild(jc);
                    }
                    jc.setAttributeNS(W_NS, 'w:val', 'right');
                  }

                  const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
                  if (runs.length > 0) {
                    let t = runs[0].getElementsByTagNameNS(W_NS, 't')[0];
                    if (!t) {
                      t = doc.createElementNS(W_NS, 'w:t');
                      runs[0].appendChild(t);
                    }
                    t.textContent = partFormattedDate;
                    setRunProps(doc, runs[0], {
                      fontSize: typo?.footerMetaSize ?? null,
                      bold: typo ? false : null,
                      color: typo?.footerMetaColor ?? null,
                      fontFamily: typo?.fontFamily ?? null
                    });
                    for (let i = 1; i < runs.length; i++) p.removeChild(runs[i]);
                    dateUpdated = true;
                    modified = true;
                  }
                }

                const isEntitySlotPos = hasExplicitFooterEntitySlot && rIdx === slots.footerEntityRowIndex && cIdx === slots.footerEntityColIndex;
                const matchesExistingEntity = Boolean(current.company && cellText.includes(current.company));
                const isEntityCell = (docCodeRe ? docCodeRe.test(cellText) : false)
                  || companyRes.some((re) => re.test(cellText))
                  || matchesExistingEntity
                  || isEntitySlotPos;
                if (!entityUpdated && (targetCompany || targetModel) && isEntityCell) {
                  if (normalizeFooterLayout) {
                    let tcPr = cell.getElementsByTagNameNS(W_NS, 'tcPr')[0];
                    if (!tcPr) {
                      tcPr = doc.createElementNS(W_NS, 'w:tcPr');
                      cell.insertBefore(tcPr, cell.firstChild);
                    }
                    let vAlign = tcPr.getElementsByTagNameNS(W_NS, 'vAlign')[0];
                    if (!vAlign) {
                      vAlign = doc.createElementNS(W_NS, 'w:vAlign');
                      tcPr.appendChild(vAlign);
                    }
                    vAlign.setAttributeNS(W_NS, 'w:val', 'center');

                    let pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
                    if (!pPr) {
                      pPr = doc.createElementNS(W_NS, 'w:pPr');
                      p.insertBefore(pPr, p.firstChild);
                    }
                    let spacing = pPr.getElementsByTagNameNS(W_NS, 'spacing')[0];
                    if (!spacing) {
                      spacing = doc.createElementNS(W_NS, 'w:spacing');
                      pPr.appendChild(spacing);
                    }
                    spacing.setAttributeNS(W_NS, 'w:line', '0');
                    spacing.setAttributeNS(W_NS, 'w:lineRule', 'atLeast');
                    spacing.removeAttributeNS(W_NS, 'before');
                    spacing.removeAttributeNS(W_NS, 'after');

                    let jc = firstChild(pPr, 'jc') || pPr.getElementsByTagNameNS(W_NS, 'jc')[0];
                    if (!jc) {
                      jc = doc.createElementNS(W_NS, 'w:jc');
                      pPr.appendChild(jc);
                    }
                    jc.setAttributeNS(W_NS, 'w:val', 'left');
                  }

                  const comp = targetCompany || current.company || '';
                  const mod = targetModel || current.model || '';
                  const codePart = mod ? `${mod}${docCodeSuffix}` : '';

                  const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
                  if (runs.length > 0) {
                    let t = runs[0].getElementsByTagNameNS(W_NS, 't')[0];
                    if (!t) {
                      t = doc.createElementNS(W_NS, 'w:t');
                      runs[0].appendChild(t);
                    }
                    t.textContent = codePart ? (comp ? `${comp} ${codePart}` : codePart) : comp;
                    setRunProps(doc, runs[0], {
                      fontSize: typo?.companySize ?? null,
                      bold: typo ? false : null,
                      fontFamily: typo?.companyFontFamily ?? typo?.fontFamily ?? null
                    });
                    for (let i = 1; i < runs.length; i++) p.removeChild(runs[i]);
                    entityUpdated = true;
                    modified = true;
                  }
                }

                const fldSimples = Array.from(p.getElementsByTagNameNS(W_NS, 'fldSimple'));
                const instrTextStr = Array.from(p.getElementsByTagNameNS(W_NS, 'instrText')).map(it => it.textContent || '').join(' ');
                const isPageSlotPos = hasExplicitFooterPageSlot && rIdx === slots.footerPageRowIndex && cIdx === slots.footerPageColIndex;
                if (fldSimples.some(fs => /PAGE/i.test(fs.getAttributeNS(W_NS, 'instr') || '')) || /PAGE/i.test(instrTextStr) || isPageSlotPos) {
                  const metaSz = typo?.footerMetaSize ?? null;
                  if (metaSz != null) {
                    const pPr = p.getElementsByTagNameNS(W_NS, 'pPr')[0];
                    if (pPr) {
                      const pRPr = pPr.getElementsByTagNameNS(W_NS, 'rPr')[0];
                      if (pRPr) {
                        const sz = pRPr.getElementsByTagNameNS(W_NS, 'sz')[0];
                        if (sz) sz.setAttributeNS(W_NS, 'w:val', String(metaSz));
                        const szCs = pRPr.getElementsByTagNameNS(W_NS, 'szCs')[0];
                        if (szCs) szCs.setAttributeNS(W_NS, 'w:val', String(metaSz));
                      }
                    }
                  }
                  const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
                  for (const r of runs) {
                    setRunProps(doc, r, {
                      fontSize: metaSz,
                      bold: typo ? false : null,
                      fontFamily: typo?.fontFamily ?? null
                    });
                  }
                  if (metaSz != null || typo?.fontFamily) modified = true;
                }
              }
            }
          }
        } else {
          const rootPs = Array.from(doc.getElementsByTagNameNS(W_NS, 'p'));
          for (const p of rootPs) {
            const pText = (p.textContent || '').trim();
            const isDatePara = (dateLabelRe ? dateLabelRe.test(pText) : false)
              || dateExtractRe.test(pText);
            if (!dateUpdated && partFormattedDate && isDatePara) {
              const runs = Array.from(p.getElementsByTagNameNS(W_NS, 'r'));
              if (runs.length > 0) {
                let t = runs[0].getElementsByTagNameNS(W_NS, 't')[0];
                if (!t) {
                  t = doc.createElementNS(W_NS, 'w:t');
                  runs[0].appendChild(t);
                }
                t.textContent = partFormattedDate;
                setRunProps(doc, runs[0], {
                  fontSize: typo?.footerMetaSize ?? null,
                  bold: typo ? false : null,
                  color: typo?.footerMetaColor ?? null,
                  fontFamily: typo?.fontFamily ?? null
                });
                dateUpdated = true;
                modified = true;
              }
            }
          }
        }
      }
      if (modified) {
        let serialized = serializer().serializeToString(doc);
        if (targetModel && placeholderRegexes.length > 0) {
          for (const re of placeholderRegexes) {
            serialized = serialized.replace(re, targetModel);
          }
        }
        engine.supportingXml[partName] = serialized;
      }
    } catch (e) {
      console.warn('Failed to update header/footer part', partName, e);
    }
  }

  // 同步正文 documentXml 中的模板占位型号 (由外部或拓扑识别传入 placeholderTokens，零型号字面量)
  if (targetModel && placeholderRegexes.length > 0) {
    try {
      const tNodes = Array.from(engine.documentXml.getElementsByTagNameNS(W_NS, 't'));
      for (const t of tNodes) {
        let txt = t.textContent || '';
        let changed = false;
        for (const re of placeholderRegexes) {
          if (re.test(txt)) {
            re.lastIndex = 0;
            txt = txt.replace(re, targetModel);
            changed = true;
          }
        }
        if (changed) t.textContent = txt;
      }
    } catch (e) {
      console.warn('[ooxml-io] Failed to update documentXml placeholder tokens:', e?.message || e);
    }
  }

  // Refresh in-memory Header/Footer table cell snapshots honoring declared schema slots
  engine.headerFooterData = next;
  const fEntR = Number.isInteger(slots.footerEntityRowIndex) ? slots.footerEntityRowIndex : null;
  const fEntC = Number.isInteger(slots.footerEntityColIndex) ? slots.footerEntityColIndex : null;
  const fDateR = Number.isInteger(slots.footerDateRowIndex) ? slots.footerDateRowIndex : null;
  const fDateC = Number.isInteger(slots.footerDateColIndex) ? slots.footerDateColIndex : null;
  for (const record of (engine.records || [])) {
    if (record.part && /header/i.test(record.part)) {
      if (record.kind === 'table' && record.rows?.[0]?.cells?.[0] && targetModel && (Number.isInteger(slots.headerModelTableIndex) || record.rows.length === 1 && record.rows[0].cells.length === 1)) {
        record.rows[0].cells[0].text = targetModel;
      }
    } else if (record.part && /footer/i.test(record.part)) {
      if (record.kind === 'table' && Array.isArray(record.rows)) {
        for (let rIdx = 0; rIdx < record.rows.length; rIdx += 1) {
          const cells = record.rows[rIdx]?.cells || [];
          for (let cIdx = 0; cIdx < cells.length; cIdx += 1) {
            const cell = cells[cIdx];
            const txt = String(cell.text || '').trim();
            const hitEntity = (fEntR !== null && fEntC !== null && rIdx === fEntR && cIdx === fEntC)
              || (docCodeRe ? docCodeRe.test(txt) : false)
              || companyRes.some((re) => re.test(txt))
              || Boolean(current.company && txt.includes(current.company));
            if (hitEntity && (targetCompany || targetModel)) {
              const comp = targetCompany || current.company || '';
              const mod = targetModel || current.model || '';
              const codePart = mod ? `${mod}${docCodeSuffix}` : '';
              cell.text = codePart ? (comp ? `${comp} ${codePart}` : codePart) : comp;
            }
            const hitDate = (fDateR !== null && fDateC !== null && rIdx === fDateR && cIdx === fDateC)
              || (dateLabelRe ? dateLabelRe.test(txt) : false)
              || dateExtractRe.test(txt);
            if (hitDate && formattedDate) {
              cell.text = formattedDate;
            }
          }
        }
      }
    }
  }

  return next;
}


export function stampDocumentIdentity(engine, info = {}, options = {}) {
  if (!engine) return;
  const patch = typeof info === 'string' ? { model: info } : { ...info };
  if (patch.date && !patch.revisionDate) patch.revisionDate = patch.date;
  if (!patch.company && patch.companyName) patch.company = patch.companyName;
  return updateHeaderFooterData(engine, patch, options);
}



