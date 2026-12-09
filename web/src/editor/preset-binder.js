import {
  W_NS,
  DocxEngineError,
  writeCellValue,
  updateHeaderFooterData
} from '../ooxml-io.js';
import { formatDateBySchema } from './cell-ops.js';

export function bindEntityPresetToDocument(engineOrSession, preset, options = {}) {
  const engine = engineOrSession.engine || engineOrSession;
  if (!engine || !engine.records) {
    throw new DocxEngineError('无效的文档引擎实例', 'INVALID_ENGINE');
  }

  const isEn = options.isEnglish ?? (options.lang === 'en' || engine.language === 'en' || engineOrSession.isEnglish);
  const entityData = preset.entityData || (typeof preset.entity === 'object' && preset.entity !== null ? preset.entity : preset);
  const fo = preset.fieldOverrides || {};
  const hf = preset.headerFooter || {};

  const companyName = isEn 
    ? (fo.supplier_name || hf.company || entityData.name_en || preset.name_en || preset.companyName || preset.name)
    : (fo.supplier_name || hf.company || entityData.name_zh || preset.name_zh || preset.companyName || preset.name);

  const shortName = isEn
    ? (entityData.shortName_en || preset.shortName_en || entityData.shortName || preset.shortName || (typeof preset.entity === 'string' ? preset.entity : '') || companyName)
    : (entityData.shortName_zh || preset.shortName_zh || entityData.shortName || preset.shortName || (typeof preset.entity === 'string' ? preset.entity : '') || companyName);

  const address = isEn
    ? (fo.supplier_address || entityData.address_en || preset.address_en || entityData.address || preset.address || '')
    : (fo.supplier_address || entityData.address_zh || preset.address_zh || entityData.address || preset.address || '');

  const tel = fo.phone || entityData.tel || preset.tel || '';
  const fax = fo.fax || entityData.fax || preset.fax || '';
  const emergencyPhone = isEn
    ? (fo.emergency_phone || entityData.emergencyTel_en || preset.emergencyTel_en || entityData.emergencyPhone || preset.emergencyPhone || tel)
    : (fo.emergency_phone || entityData.emergencyTel_zh || preset.emergencyTel_zh || entityData.emergencyPhone || preset.emergencyPhone || tel);

  const appliedSlots = [];
  const lockedAnchors = new Set();

  const setVal = (cell, text, slot, labelText = '') => {
    if (!cell || text === undefined || text === null || String(text).trim() === '') return;
    cell.text = text;
    if (cell.node) {
      if (!cell.editable) cell.editable = true;
      try {
        writeCellValue(cell, text);
      } catch (e) {
        console.warn('[universal-editor-primitives] setVal writeCellValue failed:', e?.message || e);
        return;
      }
    }
    if (labelText) {
      const norm = String(labelText).replace(/[\s\t:：.．、()（）]/g, '').toLowerCase();
      if (norm) lockedAnchors.add(norm);
    }
    appliedSlots.push({ slot, value: text });
  };

  // 1. 注入首节实体元数据表 (动态定位正文首个含 >=2 列的表格，排除页眉页脚，零 sectionNumber===1 硬编码)
  const bodyTables = (engine.records || []).filter(r => r.kind === 'table' && (!r.part || /document\.xml/i.test(r.part)));
  const slotMatchers = Array.isArray(options.slotMatchers)
    ? options.slotMatchers
    : (Array.isArray(preset?.slotMatchers) ? preset.slotMatchers : []);
  const fieldValues = { companyName, address, emergencyPhone, tel, fax };
  const s1 = options.entityRecord || bodyTables.find(r => r.rows?.some(row => row.cells?.length >= 2));
  const rawTransform = options.identityTransformPolicy || null;
  const docLangNorm = String(options.language || engine.language || (isEn ? 'en' : 'zh')).trim().toLowerCase();
  const docBaseLang = docLangNorm.split(/[-_]/)[0];
  const targetLangs = Array.isArray(rawTransform?.targetLanguages)
    ? rawTransform.targetLanguages.map((l) => String(l).trim().toLowerCase())
    : null;
  const langAllowsTransform = targetLangs
    ? (targetLangs.includes(docLangNorm) || targetLangs.includes(docBaseLang))
    : Boolean(rawTransform?.applyToAllLanguages);
  const slotTransformPolicy = (options.modelCode && rawTransform && langAllowsTransform) ? rawTransform : null;
  if (s1 && Array.isArray(s1.rows) && (slotMatchers.length > 0 || slotTransformPolicy)) {
    const matchesAny = (text, patterns) => Array.isArray(patterns) && patterns.some((pat) => {
      try {
        return new RegExp(pat, 'i').test(text);
      } catch (patErr) {
        console.warn('[universal-editor-primitives] invalid identityTransformPolicy regex pattern:', pat, patErr?.message || patErr);
        return false;
      }
    });
    for (const row of s1.rows) {
      const labelCell = row.cells?.[0];
      const valCell = row.cells?.[1];
      if (!valCell) continue;

      const lbl = (labelCell?.text || labelCell?.labelText || '').trim();
      if (slotTransformPolicy) {
        const clearPats = slotTransformPolicy.clearSourcePatterns || slotTransformPolicy.clearTargetPatterns || [];
        if ((slotTransformPolicy.clearSourceSlot ?? slotTransformPolicy.clearTargetRow) && matchesAny(lbl, clearPats)) {
          valCell.text = '';
          if (valCell.node) {
            if (!valCell.editable) valCell.editable = true;
            writeCellValue(valCell, '');
          }
          lockedAnchors.add(lbl.replace(/[\s\t:：.．、()（）]/g, '').toLowerCase());
          continue;
        }
        const appendPats = slotTransformPolicy.targetSlotPatterns || [];
        if ((slotTransformPolicy.appendModelToTargetSlot ?? slotTransformPolicy.appendModelToTarget) && matchesAny(lbl, appendPats)) {
          const curVal = String(valCell.text || '').trim();
          if (curVal && !curVal.includes(options.modelCode)) {
            setVal(valCell, `${curVal} ${options.modelCode}`, slotTransformPolicy.slotId || 'LOCAL_NAME_WITH_MODEL', lbl);
          }
          continue;
        }
      }
      for (const matcher of slotMatchers) {
        const pats = Array.isArray(matcher?.patterns) ? matcher.patterns : [];
        const hit = pats.some((pat) => {
          try {
            return new RegExp(pat, 'i').test(lbl);
          } catch (patErr) {
            console.warn('[universal-editor-primitives] invalid slotMatcher regex pattern:', pat, patErr?.message || patErr);
            return false;
          }
        });
        if (hit) {
          setVal(valCell, fieldValues[matcher.field] ?? matcher.value, matcher.slot, lbl);
          break;
        }
      }
    }
  }

  // 2. 注入末节免责声明落款 (动态取正文末个表格，零 sectionNumber===16 与企业正则硬编码)
  const s16 = options.disclaimerRecord || bodyTables[bodyTables.length - 1];
  if (s16 && Array.isArray(s16.rows) && companyName) {
    const customPattern = preset?.replaceCompanyPattern ? new RegExp(preset.replaceCompanyPattern, 'g') : null;
    for (const row of s16.rows) {
      for (const cell of row.cells || []) {
        if (!cell.text) continue;
        if (customPattern && customPattern.test(cell.text)) {
          setVal(cell, cell.text.replace(customPattern, companyName), 'DISCLAIMER_SIGNATURE');
        } else if (Array.isArray(preset?.previousCompanyNames) && preset.previousCompanyNames.length > 0) {
          let updated = cell.text;
          for (const prev of preset.previousCompanyNames) {
            if (prev) updated = updated.split(prev).join(companyName);
          }
          if (updated !== cell.text) setVal(cell, updated, 'DISCLAIMER_SIGNATURE');
        }
      }
    }
  }

  // 3. 更新页脚与页眉元数据（默认自动注入当天修订日期，避免沿用模板历史日期）
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const resolvedHfSchema = options.headerFooterSchema || preset?.headerFooterSchema || engine?.ooxmlDomainRules?.headerFooterSchema || null;
  const effectiveRevisionDate = options.revisionDate || formatDateBySchema({
    dateFormat: options.dateFormat,
    headerFooterSchema: resolvedHfSchema,
    lang: docLangNorm,
    date: now
  });
  try {
    updateHeaderFooterData(engine, {
      model: options.modelCode,
      company: companyName,
      title: options.docTitle || hf.title || undefined,
      version: options.docVersion || hf.version || 'V1.0',
      docCode: options.docCode || options.modelCode || undefined,
      revisionDate: effectiveRevisionDate,
      language: isEn ? 'EN' : 'CN',
      entity: shortName,
      shortName
    }, {
      headerFooterSchema: options.headerFooterSchema || preset?.headerFooterSchema || engine?.ooxmlDomainRules?.headerFooterSchema || null,
      placeholderTokens: options.placeholderTokens || null,
      typographyProfile: options.typographyProfile || null
    });
  } catch (err) {
    console.warn('[bindEntityPresetToDocument] updateHeaderFooterData failed:', err?.message || err);
  }

  if (engine.headerFooterData || engine.updateHeaderFooterData) {
    const hfUpdates = {
      company: companyName,
      shortName,
      entity: shortName,
      revisionDate: effectiveRevisionDate
    };
    if (options.modelCode) hfUpdates.model = options.modelCode;
    if (typeof engine.updateHeaderFooterData === 'function') {
      engine.updateHeaderFooterData(hfUpdates);
    } else if (engine.headerFooterData) {
      Object.assign(engine.headerFooterData, hfUpdates);
    }
  }

  return {
    success: true,
    companyName,
    shortName,
    appliedSlotsCount: appliedSlots.length,
    appliedSlots,
    lockedAnchors: Array.from(lockedAnchors)
  };
}

/**
 * 纯净 v2.0 通用通栏渲染原语 (Zero-Hardcoding, EffectiveTopology-Driven)
 * 严禁包含任何章节特判或业务关键词正则，100% 消费 EffectiveTopology 与 Context 2 lineMetas。
 */

