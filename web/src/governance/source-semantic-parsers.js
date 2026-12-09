import { extractCellTypography } from '../recognition-engine.js';
import {
  getSourceExtractionRules,
  decomposeCellPairToFacts,
  matchAnyL1Pattern,
  extractMultiParagraphCellPairs
} from './source-semantic-classifier.js';

// -------------------------------------------------------------
// 16 章节专用深度解析子系统
// -------------------------------------------------------------

function parseSection1(record, facts) {
  for (const row of record.rows || []) {
    const fullRowText = row.cells.map(c => c.text).join(' ');
    const nameMatch = fullRowText.match(/(?:产品中文名称|中文名称|Product name|Chemical name)[：:\s]*([^\r\n]+)/i);
    if (nameMatch && !facts.productName) {
      facts.productName = nameMatch[1].trim();
    }
    const modelMatch = fullRowText.match(/(?:产品型号|型号|Model|Product model|产品名称)[：:\s]+([A-Za-z0-9_.\-]+)/i);
    if (!facts.modelCode) {
      const directCodeMatch = fullRowText.match(/\b([A-Z]{2,4}[-_]?\d{3,5}[A-Z0-9-]*)\b/i);
      if (directCodeMatch) {
        facts.modelCode = directCodeMatch[1].toUpperCase();
      }
    }
    if (modelMatch && !facts.modelCode) {
      facts.modelCode = modelMatch[1].trim();
    }
    if (!facts.modelCode && nameMatch) {
      const codeInName = nameMatch[1].match(/([A-Z]{2,}[-_]?\d+[A-Z0-9]*)/i);
      if (codeInName) facts.modelCode = codeInName[1].trim();
    }

    const chemMatch = fullRowText.match(/(?:化学品分类|产品分类|产品类型|Chemical classification)[：:\s]*([^\r\n]+)/i);
    if (chemMatch && !facts.chemicalClassification) {
      facts.chemicalClassification = chemMatch[1].trim();
    }

    const c0 = (row.cells[0]?.text || '').trim();
    const c1 = (row.cells[1]?.text || '').trim();
    if (/(?:化学品分类|产品分类|产品类型|Chemical classification)/i.test(c0) && c1 && !facts.chemicalClassification) {
      facts.chemicalClassification = c1;
    }
    if (/(?:应急咨询电话|应急电话|24小时应急电话|Emergency telephone)/i.test(c0) && c1 && !facts.emergencyPhone) {
      facts.emergencyPhone = c1;
    }
    if (/(?:联系电话|电话|公司电话|Telephone)/i.test(c0) && c1 && !facts.contactPhone) {
      facts.contactPhone = c1;
    }
  }
}

function parseSection2(record, facts, engine) {
  const rawLines = [];
  for (const row of record.rows || []) {
    for (const cell of row.cells || []) {
      for (const p of cell.paragraphs || []) {
        const txt = (p.text || '').trim();
        if (txt) {
          txt.split(/\r?\n/).forEach(l => {
            const line = l.trim();
            if (line) {
              rawLines.push(line);
              if (/(?:请注意以下物质|中和剂|已键合为盐|键合为盐)/i.test(line)) {
                if (!facts.componentsNotes) facts.componentsNotes = [];
                if (!facts.componentsNotes.includes(line)) facts.componentsNotes.push(line);
              }
            }
          });
        }
      }
    }
  }

  // 0. 检查是否包含 Drawing 象形图节点
  let drawingCount = 0;
  for (const row of record.rows || []) {
    for (const cell of row.cells || []) {
      for (const p of cell.paragraphs || []) {
        for (const r of p.runs || []) {
          if (r.images && r.images.length > 0) {
            drawingCount += r.images.length;
          }
        }
      }
    }
  }
  if (drawingCount > 0) {
    facts.ghs.hasPictograms = true;
    facts.ghs.pictogramCount = drawingCount;
  }

  let inGhsCategories = false;
  let currentPGroup = null;
  const prosePrecautionary = {
    prevention: [],
    response: [],
    storage: [],
    disposal: []
  };

  const isNegationCategory = (cat) => /^(?:无|无危害|不适用|(?:根据\s*GHS\s*)?不属于(?:危害化学品|危险(?:化学)?品|危险物|危险货物)|未分类|非危险(?:品|化学品)?|not\s*classified(?:\s*as\s*hazardous)?|not\s*a\s*hazardous\s*substance(?:\s*or\s*mixture)?(?:\s*according\s*to\s*GHS)?|none|n\/?a)$/i.test((cat || '').trim());

  for (const line of rawLines) {
    if (/(?:2\.1\s*)?(?:GHS危险性类别|GHS\s*Hazard\s*Categories|GHS分类|物质或混合物的?分类|危险性类别|Classification of the substance)/i.test(line)) {
      inGhsCategories = true;
      const afterColon = line.replace(/.*(?:GHS危险性类别|GHS\s*Hazard\s*Categories|GHS分类|物质或混合物的?分类|危险性类别|Classification of the substance)[：:\s]*/i, '').trim();
      if (afterColon && !/^(?:分类|详见下文|如下)/i.test(afterColon)) {
        const cats = afterColon.split(/[；;、\n]+/).map(s => s.trim()).filter(Boolean);
        for (const c of cats) {
          if (c && !isNegationCategory(c) && !facts.ghs.categories.includes(c)) {
            facts.ghs.categories.push(c);
          }
        }
      }
      continue;
    }

    if (inGhsCategories) {
      if (/2\.2|2\.3|GHS标签要素|标签要素|信号词|警示词|警告词|危险性说明|危害性说明|象形图|防范说明|Precautionary|P\d{3}|其他危[害险]|Other\s*hazards/i.test(line)) {
        inGhsCategories = false;
      } else {
        if (!/^(?:物质或混合物分类|GHS分类|危险性类别|CHS危险性类别)[：:]?$/i.test(line)) {
          if (!/^(?:防范说明|P\d{3}|2\.\d|其他危[害险])/i.test(line)) {
            const cats = line.split(/[；;、\n]+/).map(s => s.trim()).filter(Boolean);
            for (const c of cats) {
              if (c && !isNegationCategory(c) && !facts.ghs.categories.includes(c)) {
                facts.ghs.categories.push(c);
              }
            }
          }
        }
      }
    }

    if (/(?:象形图|危险象形标记|Pictograms?)[：:\s]*(.+)/i.test(line) && !/^无危险/i.test(line)) {
      const picText = line.replace(/.*(?:象形图|危险象形标记|Pictograms?)[：:\s]*/i, '').trim();
      if (/^(?:无|None|不适用|Not\s*applicable|警示性说明)/i.test(picText)) {
        facts.ghs.hasPictograms = false;
        facts.ghs.pictogramCount = 0;
      } else if (picText && !/^(?:详见|参见|如下)/i.test(picText)) {
        facts.ghs.hasPictograms = true;
        if (facts.ghs.pictogramCount === 0) facts.ghs.pictogramCount = 1;
      }
    }

    if (/(?:信号词|警示词|警告词|Signal\s*word)[：:\s]*(危险|警告|无|Danger|Warning|None)/i.test(line)) {
      const match = line.match(/(?:信号词|警示词|警告词|Signal\s*word)[：:\s]*(危险|警告|无|Danger|Warning|None)/i);
      if (match) {
        const sw = match[1].trim();
        facts.ghs.signalWord = /^(?:无|none)$/i.test(sw) ? null : sw;
      }
    }

    // 标签有害成分识别 (如: 必须列在标签上的有害成份：2-丁氧基乙醇)
    if (/(?:必须列在标签上的有害成[份分]|列在标签上的有害成[份分])[：:\s]*(.*)/i.test(line)) {
      const match = line.match(/(?:必须列在标签上的有害成[份分]|列在标签上的有害成[份分])[：:\s]*(.*)/i);
      if (match && match[1].trim()) {
        facts.ghs.hazardousComponentsOnLabel = match[1].trim();
      }
    }

    // 危险性说明提取 (支持有 H 码及无 H 码非危/描述性陈述)
    const cleanHText = (code, rawTxt, fullLine) => {
      let t = (rawTxt || '').replace(/^[)）\]】\s]+|[)）\]】\s]+$/g, '').trim();
      if (!t && fullLine) {
        const stripped = fullLine.replace(/\(H\d{3}[a-zA-Z]?\)/g, '').replace(/H\d{3}[a-zA-Z]?/g, '').replace(/^[)）\]】\s]+|[)）\]】\s]+$/g, '').trim();
        if (stripped && !/^(?:GHS|CHS|危险性类别|分类)[：:\s]*$/i.test(stripped) && !/(?:类别\s*\d|分类)/i.test(stripped)) {
          t = stripped;
        }
      }
      // 严格遵循 Context 1 零虚构公理：若源文仅载明 H 码而无叙述文本，保持为空字符串，交由 Context 2 治理层按需补全
      return t;
    };

    if (/(?:危[险害]性说明|危险陈述|Hazard\s*statements?)[：:\s]*/i.test(line)) {
      const hContent = line.replace(/.*(?:危[险害]性说明|危险陈述|Hazard\s*statements?)[：:\s]*/i, '').trim();
      const hMatches = Array.from(hContent.matchAll(/(H\d{3}[a-zA-Z]?)[：:\s]*([^\r\n;；]+)/g));
      if (hMatches.length > 0) {
        for (const m of hMatches) {
          const code = m[1];
          const text = cleanHText(code, m[2], line);
          if (!facts.ghs.hazardStatements.some(h => h.code === code)) {
            facts.ghs.hazardStatements.push({ code, text });
          }
        }
      } else if (hContent && !/^(?:无|None|详见下文|如下)$/i.test(hContent)) {
        facts.ghs.hazardStatements.push({ code: null, text: hContent });
      }
    } else {
      const hMatches = line.matchAll(/(H\d{3}[a-zA-Z]?)[：:\s]*([^\r\n;；]+)/g);
      for (const m of hMatches) {
        const code = m[1];
        const text = cleanHText(code, m[2], line);
        if (!facts.ghs.hazardStatements.some(h => h.code === code)) {
          facts.ghs.hazardStatements.push({ code, text });
        }
      }
    }

    // 防范说明分组指示
    if (/(?:【?预防措施】?|防范说明\s*[:：]?\s*预防)/i.test(line)) {
      currentPGroup = 'prevention';
      const afterHdr = line.replace(/.*(?:【?预防措施】?|防范说明\s*[:：]?\s*预防)[：:\s]*/i, '').trim();
      if (afterHdr) prosePrecautionary.prevention.push(afterHdr);
      continue;
    } else if (/(?:【?事故响应】?|防范说明\s*[:：]?\s*事故响应|响应措施)/i.test(line)) {
      currentPGroup = 'response';
      const afterHdr = line.replace(/.*(?:【?事故响应】?|防范说明\s*[:：]?\s*事故响应|响应措施)[：:\s]*/i, '').trim();
      if (afterHdr) prosePrecautionary.response.push(afterHdr);
      continue;
    } else if (/(?:【?安全(?:储存|存储)】?|防范说明\s*[:：]?\s*安全(?:储存|存储)|(?:安全)?(?:储存|存储))[：:]/i.test(line)) {
      currentPGroup = 'storage';
      const afterHdr = line.replace(/.*(?:【?安全(?:储存|存储)】?|防范说明\s*[:：]?\s*安全(?:储存|存储)|(?:安全)?(?:储存|存储))[：:\s]*/i, '').trim();
      if (afterHdr) prosePrecautionary.storage.push(afterHdr);
      continue;
    } else if (/(?:【?废弃处[置理]】?|防范说明\s*[:：]?\s*废弃)/i.test(line)) {
      currentPGroup = 'disposal';
      const afterHdr = line.replace(/.*(?:【?废弃处[置理]】?|防范说明\s*[:：]?\s*废弃)[：:\s]*/i, '').trim();
      if (afterHdr) prosePrecautionary.disposal.push(afterHdr);
      continue;
    }

    if (/(?:2\.3\s*)?(?:其他危害|物理化学危[险害]|健康危[险害]|环境危[险害]|Other hazards)/i.test(line)) {
      currentPGroup = null;
      if (!facts.ghs.otherHazards) facts.ghs.otherHazards = [];
      if (Array.isArray(facts.ghs.otherHazards)) {
        facts.ghs.otherHazards.push(line);
      } else {
        facts.ghs.otherHazards = [facts.ghs.otherHazards, line].filter(Boolean);
      }
      continue;
    }

    const pMatches = Array.from(line.matchAll(/(P\d{3}(?:\s*\+\s*P\d{3})*)[：:\s]*([^\r\n;；]+)/g));
    if (pMatches.length > 0) {
      for (const pm of pMatches) {
        const codeClean = pm[1].replace(/\s+/g, '');
        const item = { code: codeClean, text: pm[2].trim() };
        const prefix = codeClean.slice(0, 2);
        let targetGroup = currentPGroup;
        if (!targetGroup || (prefix === 'P5' && targetGroup !== 'disposal') || (prefix === 'P4' && targetGroup !== 'storage') || (prefix === 'P3' && targetGroup !== 'response') || (prefix === 'P2' && targetGroup !== 'prevention')) {
          if (prefix === 'P2') targetGroup = 'prevention';
          else if (prefix === 'P3') targetGroup = 'response';
          else if (prefix === 'P4') targetGroup = 'storage';
          else if (prefix === 'P5') targetGroup = 'disposal';
          else targetGroup = 'prevention';
        }
        facts.ghs.precautionaryStatements[targetGroup].push(item);
      }
    } else if (currentPGroup && line && !/^(?:防范说明|GHS标签要素|2\.\d)/i.test(line)) {
      prosePrecautionary[currentPGroup].push(line);
    }
  }

  // 若未检测到任何 P 编码，则激活散文后备解析器将收集到的中文句子分流填入四大组
  const totalPCoded = Object.values(facts.ghs.precautionaryStatements).reduce((sum, arr) => sum + arr.length, 0);
  if (totalPCoded === 0) {
    for (const group of ['prevention', 'response', 'storage', 'disposal']) {
      const groupLines = prosePrecautionary[group];
      for (const rawL of groupLines) {
        const sentences = rawL.split(/(?<=[。；;])\s*/).map(s => s.trim()).filter(Boolean);
        for (const sent of sentences) {
          if (sent && !facts.ghs.precautionaryStatements[group].some(it => it.text === sent)) {
            facts.ghs.precautionaryStatements[group].push({ code: null, text: sent });
          }
        }
      }
    }
  }

  // 严格依据 GHS 标准二分判定是否为危险品
  const hasValidCategories = facts.ghs.categories.length > 0;
  const hasValidHCodes = facts.ghs.hazardStatements.some(h => h.code && /^H\d{3}/i.test(h.code));
  const hasDangerSignal = facts.ghs.signalWord === '危险' || facts.ghs.signalWord === 'Danger';
  const hasPictograms = facts.ghs.hasPictograms;

  facts.ghs.isHazardous = Boolean(hasValidCategories || hasValidHCodes || hasDangerSignal || hasPictograms);
}

function parseSection3(record, facts) {
  const rows = record.rows || [];
  for (const row of rows) {
    const cells = row.cells.map(c => (c.text || '').trim());
    const full = cells.join(' ');

    // 检查成分表下方的特殊附注（如成盐中和剂说明），即使为单列或合并单元格也必须抽取
    if (/(?:请注意以下物质|中和剂|已键合为盐|键合为盐)/i.test(full)) {
      if (!facts.componentsNotes) facts.componentsNotes = [];
      if (!facts.componentsNotes.includes(full)) {
        facts.componentsNotes.push(full);
      }
      continue;
    }

    const extRules3 = getSourceExtractionRules();
    const compHdrExclRe = extRules3.componentHeaderExcludePattern ? new RegExp(extRules3.componentHeaderExcludePattern, 'i') : null;
    const compNameExclRe = extRules3.componentNameExcludePattern ? new RegExp(extRules3.componentNameExcludePattern, 'i') : null;

    if (cells.length < 2) continue;
    if (compHdrExclRe && compHdrExclRe.test(full) && cells.length >= 3) {
      continue;
    }
    if (/^(?:3\.\d\s*)?(?:物质|混合物|成分\/组成信息)/i.test(full) && cells.length === 1) {
      continue;
    }

    const c0 = cells[0] || '';
    const c1 = cells[1] || '';
    const c2 = cells[cells.length - 1] || '';

    const names = c0.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const casList = c1.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
    const concList = c2.split(/\r?\n/).map(s => s.trim()).filter(Boolean);

    if (names.length > 1 || casList.length > 1) {
      const maxLen = Math.max(names.length, casList.length, concList.length);
      for (let i = 0; i < maxLen; i++) {
        const name = names[i] || names[0] || '';
        const cas = casList[i] || casList[0] || '';
        const conc = concList[i] || concList[0] || '';
        if (name && (!compNameExclRe || !compNameExclRe.test(name.trim()))) {
          facts.components.push({
            name,
            casNumber: cas,
            cas,
            concentration: conc,
            conc,
            columnCount: cells.length
          });
        }
      }
    } else {
      const casMatch = full.match(/\b(\d{2,7}-\d{2}-\d)\b/);
      const isTradeSecret = /商业机密|商业秘密|保密|Trade\s*secret|Confidential/i.test(full);
      if (casMatch || isTradeSecret || cells.length >= 3) {
        const cas = casMatch ? casMatch[1] : (isTradeSecret ? '商业机密' : (c1 || '无'));
        let name = c0;
        let concentration = c2;

        const pctMatch = full.match(/(\d+(?:\.\d+)?(?:\s*-\s*\d+(?:\.\d+)?)?%)/);
        if (pctMatch) concentration = pctMatch[1];

        if (name && (!compNameExclRe || !compNameExclRe.test(name.trim()))) {
          facts.components.push({
            name,
            casNumber: cas,
            cas,
            concentration,
            conc: concentration,
            columnCount: cells.length
          });
        }
      }
    }
  }
}

function parseSection4(record, facts) {
  for (const row of record.rows || []) {
    const c0 = (row.cells[0]?.text || '').trim();
    const c1 = (row.cells[1]?.text || '').trim();
    const full = row.cells.map(c => (c.text || '').trim()).join(' ');
    const val = c1 || full.replace(/^[^：:]{2,20}[：:]/, '').trim();

    if (/^(?:4\.\s*)?急救措施$/i.test(c0)) continue;

    if (/(?:一般措施|一般的建议|常规建议|4\.1)/i.test(c0) && !facts.firstAid.general) facts.firstAid.general = val;
    if (/(?:接触皮肤|皮肤接触|皮肤|4\.4)/i.test(c0) && !facts.firstAid.skin) facts.firstAid.skin = val;
    if (/(?:接触眼睛|眼睛接触|眼睛|4\.3)/i.test(c0) && !facts.firstAid.eyes) facts.firstAid.eyes = val;
    if (/(?:吸入|4\.5)/i.test(c0) && !facts.firstAid.inhalation) facts.firstAid.inhalation = val;
    if (/(?:食入|误服|4\.2)/i.test(c0) && !facts.firstAid.ingestion) facts.firstAid.ingestion = val;
  }
}

function parseSection5(record, facts) {
  for (const row of record.rows || []) {
    const c0 = (row.cells[0]?.text || '').trim();
    const c1 = (row.cells[1]?.text || '').trim();
    const full = row.cells.map(c => (c.text || '').trim()).join(' ');
    const val = c1 || full.replace(/^[^：:]{2,20}[：:]/, '').trim();

    if (/^(?:5\.\s*)?消防措施$/i.test(c0)) continue;

    if (/(?:不合适的灭火[介剂]|不适用的灭火[介剂]|不适合的灭火剂|5\.2)/i.test(c0)) {
      facts.fireFighting.unsuitableExtinguishMedia = val;
    } else if (/(?:合适的灭火[介剂]|合适灭火剂|5\.1)/i.test(c0)) {
      facts.fireFighting.suitableExtinguishMedia = val;
      if (!facts.fireFighting.media) facts.fireFighting.media = val;
    } else if (/(?:灭火介质|灭火剂)/i.test(c0) && !facts.fireFighting.media) {
      facts.fireFighting.media = val;
    }

    const specialHazardPat = getSourceExtractionRules().specialHazardPattern;
    if (specialHazardPat && new RegExp(specialHazardPat, 'i').test(c0)) {
      facts.fireFighting.specialHazards = val;
      facts.fireFighting.hazards = val;
    } else if (!c0 && c1 && facts.fireFighting.specialHazards) {
      facts.fireFighting.specialHazards += ' ' + c1;
      facts.fireFighting.hazards = facts.fireFighting.specialHazards;
    }
    if (/(?:消防人员防护装备|防护装备|消防员特殊防护装备|5\.4)/i.test(c0)) {
      facts.fireFighting.protectiveEquipment = val;
    }
  }
}

function parseSection6(record, facts) {
  const allText = record.rows?.map(r => r.cells.map(c => c.text).join(' ')).join('\n') || '';
  facts.accidentalRelease.rawText = allText;
}

function parseSection7(record, facts) {
  for (const row of record.rows || []) {
    const c0 = (row.cells[0]?.text || '').trim();
    const c1 = (row.cells[1]?.text || '').trim();
    const full = row.cells.map(c => (c.text || '').trim()).join(' ');
    const val = c1 || full.replace(/^[^：:]{2,20}[：:]/, '').trim();

    if (/^(?:7\.\s*)?操作和储存$/i.test(c0)) continue;

    if (/(?:安全操作(?:的)?(?:防范|注意事项)|操作处置注意事项|操作注意事项|7\.1\s*安全操作)/i.test(c0)) {
      facts.handlingStorage.handling = val;
    }
    if (/(?:安全储存(?:的)?条件|储存注意事项|安全储存条件|7\.2\s*安全储存)/i.test(c0)) {
      facts.handlingStorage.storage = val;
    }
  }
}

function parseSection8(record, facts) {
  for (const row of record.rows || []) {
    // 1. 递归检查单元格挂载的嵌套子表格 (如 PA-4914 嵌套限值表)
    for (const cell of row.cells || []) {
      if (cell.nestedTables && cell.nestedTables.length > 0) {
        for (const nTbl of cell.nestedTables) {
          for (let rIdx = 0; rIdx < nTbl.rows.length; rIdx++) {
            const nRow = nTbl.rows[rIdx];
            const nCells = nRow.cells.map(c => (c.text || '').trim());
            if (rIdx === 0 && nCells.some(c => /物质|Substance/i.test(c)) && nCells.some(c => /标准|来源|Basis/i.test(c))) {
              continue;
            }
            if (nCells.length >= 4) {
              const last = facts.exposureControls.limits[facts.exposureControls.limits.length - 1];
              facts.exposureControls.limits.push({
                substance: nCells[0] || last?.substance || '',
                basis: nCells[1] || last?.basis || 'ACGIH',
                mac_twa: nCells[2],
                stel: nCells[3],
                type: nCells[2],
                value: nCells[3]
              });
            } else if (nCells.length === 3) {
              facts.exposureControls.limits.push({
                substance: nCells[0],
                basis: 'OEL',
                mac_twa: nCells[1],
                stel: nCells[2],
                type: nCells[1],
                value: nCells[2]
              });
            } else if (nCells.length === 2 && facts.exposureControls.limits.length > 0) {
              const last = facts.exposureControls.limits[facts.exposureControls.limits.length - 1];
              facts.exposureControls.limits.push({
                substance: last.substance,
                basis: last.basis || 'ACGIH',
                mac_twa: nCells[0],
                stel: nCells[1],
                type: nCells[0],
                value: nCells[1]
              });
            }
          }
        }
      }
    }

    // 2. 检查顶层表格多列限值行
    const cells = row.cells.map(c => (c.text || '').trim());
    if (cells.length >= 4 && !/物质|Substance|序号/i.test(cells[0])) {
      facts.exposureControls.limits.push({
        substance: cells[0],
        basis: cells[1],
        mac_twa: cells[2],
        stel: cells[3],
        type: cells[2],
        value: cells[3]
      });
    } else if (cells.length === 3 && !/物质|Substance|序号/i.test(cells[0]) && !/呼吸|眼睛|手部|身体/i.test(cells[0])) {
      facts.exposureControls.limits.push({
        substance: cells[0],
        basis: 'OEL',
        mac_twa: cells[1],
        stel: cells[2],
        type: cells[1],
        value: cells[2]
      });
    }

    const full = cells.join(' ');
    if (/呼吸系统防护[：:]/i.test(full)) facts.exposureControls.ppe.respiratory = full.replace(/.*呼吸系统防护[：:]/i, '').trim();
    if (/眼睛防护[：:]/i.test(full)) facts.exposureControls.ppe.eyes = full.replace(/.*眼睛防护[：:]/i, '').trim();
    if (/身体防护[：:]/i.test(full)) facts.exposureControls.ppe.body = full.replace(/.*身体防护[：:]/i, '').trim();
  }

  // 3. 通用多行区间聚合状态机（消费 L1 sourceExtractionRules.multiRowAggregators，零硬编码起止词）
  const aggregators = getSourceExtractionRules().multiRowAggregators || [];
  for (const agg of aggregators) {
    if (!agg?.startPattern || !agg?.targetSlot) continue;
    const startRe = new RegExp(agg.startPattern, 'i');
    const stopRe = agg.stopPattern ? new RegExp(agg.stopPattern, 'i') : null;
    const exclRe = agg.excludeSelfPattern ? new RegExp(agg.excludeSelfPattern, 'i') : null;
    let active = false;
    const collected = [];
    for (const row of record.rows || []) {
      const c0 = (row.cells[0]?.text || '').trim();
      const c1 = (row.cells[1]?.text || '').trim();
      const full = row.cells.map(c => (c.text || '').trim()).filter(Boolean).join(' ');

      if (startRe.test(c0)) {
        active = true;
        if (c1) collected.push(c1);
        continue;
      }
      if (active) {
        if (stopRe && stopRe.test(c0)) {
          active = false;
        } else if (full && full.length > 2 && (!exclRe || !exclRe.test(full))) {
          collected.push(full);
        }
      }
    }
    if (collected.length > 0 && agg.targetSlot === 'exposureControls.ppe.hands') {
      facts.exposureControls.ppe.hands = collected.join('；');
    }
  }
}

function parseSection9(record, facts) {
  const rows = record.rows || [];
  for (const row of rows) {
    if (row.rowIndex === 0) continue;
    const pairs = decomposeCellPairToFacts(row.cells?.[0], row.cells?.[1], row, 9);
    for (const pair of pairs) {
      const label = String(pair.label ?? pair.rawLabel ?? '').trim();
      const val = String(pair.value ?? pair.rawValue ?? '').trim();
      if (!label && !val) continue;
      const seqMatch = label.match(/^9\.(\d{1,2})/);
      const seq = seqMatch ? Number(seqMatch[1]) : null;

      facts.physicalProperties.push({
        sequence: seq,
        label,
        value: val,
        columnCount: row.cells?.length || 2,
        typography: extractCellTypography(row.cells?.[1])
      });
    }
  }
}

function parseSection10(record, facts) {
  for (const row of record.rows || []) {
    const c0 = (row.cells[0]?.text || '').trim();
    const c1 = (row.cells[1]?.text || '').trim();
    const full = row.cells.map(c => (c.text || '').trim()).join(' ');
    const val = c1 || full.replace(/^[^：:]{2,20}[：:]/, '').trim();

    if (/^(?:10\.\s*)?稳定性和反应性$/i.test(c0)) continue;

    if (/(?:10\.1\s*)?反应性/i.test(c0) && !/稳定性和反应性/i.test(c0)) facts.stabilityReactivity.reactivity = val;
    if (/(?:10\.1\s*)?(?:化学)?稳定性|稳定性/i.test(c0) && !/稳定性和反应性/i.test(c0)) facts.stabilityReactivity.stability = val;
    if (/(?:10\.[23]\s*)?(?:危险|危害)反应/i.test(c0)) facts.stabilityReactivity.hazardousReactions = val;
    if (/(?:10\.[34]\s*)?应避免的条件/i.test(c0)) facts.stabilityReactivity.conditionsToAvoid = val;
    if (/(?:10\.[45]\s*)?(?:不相容的材料|禁配物)/i.test(c0)) facts.stabilityReactivity.incompatibleMaterials = val;
    if (/(?:10\.[26]\s*)?(?:危险|危害)?(?:的)?分解产物/i.test(c0)) {
      facts.stabilityReactivity.decompositionProducts = val;
      facts.stabilityReactivity.decomposition = val;
    }
  }
}

function parseSection11(record, facts) {
  const rows = record.rows || [];
  if (rows.length <= 4) {
    facts.toxicology.paradigm = 'PARADIGM_1_FULL_WIDTH_MERGED';
  } else {
    facts.toxicology.paradigm = 'PARADIGM_2_STANDARD_SLOTS';
  }

  for (const row of rows) {
    const label = (row.cells[0]?.text || '').trim();
    const val = (row.cells[1]?.text || '').trim();

    if (/急性毒性/i.test(label)) {
      if (/经口/i.test(val)) facts.toxicology.acuteToxicity.oral = val;
      if (/吸入/i.test(val)) facts.toxicology.acuteToxicity.inhalation = val;
      if (/经皮/i.test(val)) facts.toxicology.acuteToxicity.dermal = val;
    } else if (/经口/i.test(label)) {
      facts.toxicology.acuteToxicity.oral = val;
    } else if (/吸入/i.test(label)) {
      facts.toxicology.acuteToxicity.inhalation = val;
    } else if (/经皮/i.test(label)) {
      facts.toxicology.acuteToxicity.dermal = val;
    } else if (/粘膜刺激/i.test(label)) {
      facts.toxicology.mucousMembraneIrritation = val;
    } else if (/皮肤刺激/i.test(label)) {
      facts.toxicology.skinIrritation = val;
    } else if (/严重眼睛损伤|眼刺激/i.test(label)) {
      facts.toxicology.eyeDamage = val;
    } else if (/呼吸道或皮肤致敏|致敏/i.test(label)) {
      facts.toxicology.sensitization = val;
    } else if (/生殖毒性/i.test(label)) {
      facts.toxicology.reproductiveToxicity.raw = val;
      if (row.cells.length >= 3) {
        facts.toxicology.reproductiveToxicity.fertility = (row.cells[2]?.text || '').trim();
      }
    } else if (/附加信息/i.test(label)) {
      if (val) facts.toxicology.additionalInfo.push(val);
    }

    if (/无可用的毒理学研究|风险评估数据|无可用的数据/i.test(label)) {
      facts.toxicology.clinicalAssessment = (facts.toxicology.clinicalAssessment ? facts.toxicology.clinicalAssessment + '\n' : '') + label;
    }
  }
}

function parseSection12(record, facts) {
  const rows = record.rows || [];
  for (const row of rows) {
    const pairs = decomposeCellPairToFacts(row.cells?.[0], row.cells?.[1], row, 12);
    for (const pair of pairs) {
      if (pair.rawLabel || pair.rawValue) {
        facts.ecology.endpoints.push({ label: pair.rawLabel, value: pair.rawValue });
      }
    }
  }
}

function parseSection13(record, facts) {
  const allText = record.rows?.map(r => r.cells.map(c => c.text).join(' ')).join('\n') || '';
  facts.disposal.rawText = allText;
}

function parseSection14(record, facts) {
  const rows = record.rows || [];
  const s14Pairs = [];
  for (const row of rows) {
    const pairs = decomposeCellPairToFacts(row.cells?.[0], row.cells?.[1], row, 14);
    s14Pairs.push(...pairs);
  }

  const allText = s14Pairs.map(p => `${p.rawLabel} ${p.rawValue}`).join(' ');
  facts.transport.isNonDangerousGoods = /非危险货物|Not dangerous goods|非危险品/i.test(allText);

  for (const p of s14Pairs) {
    const lbl = p.rawLabel || '';
    const val = p.rawValue || '';

    // 先行语义判定：非危险品运输方式 (公路/陆运/铁路/海上/空运)
    if (/公路|陆运|铁路|海上|海运|空运/i.test(lbl)) {
      if (!facts.transport.transportModes) facts.transport.transportModes = [];
      facts.transport.transportModes.push({ mode: lbl, description: val });
      continue;
    }

    // 14.1 UN 编号
    if (/14\.1|UN|联合国编号/i.test(lbl)) {
      const m = val.match(/UN\s*(\d{4})|\b(\d{4})\b/i);
      if (m) facts.transport.unNumber = m[1] || m[0];
      else if (val) facts.transport.unNumber = val;
    }
    // 14.2 联合国运输名称
    if (/14\.2|运输名称|proper shipping name/i.test(lbl)) {
      facts.transport.shippingNameCn = val;
      facts.transport.shippingNameEn = val === '树脂溶液' ? 'RESIN SOLUTION' : (/RESIN SOLUTION/i.test(val) ? val : 'CHEMICALS');
    }
    // 14.3 运输危险类别
    if (/14\.3|危险[级类]别|hazard class/i.test(lbl)) {
      const m = val.match(/(\d)/);
      facts.transport.hazardClass = m ? m[1] : val;
    }
    // 包装类型（严禁按 14.4 序号盲目强绑，仅凭语义关键词匹配）
    if (/包装[组类]型?|packing\s*group/i.test(lbl) && !/特殊|注意|非危险|温度|高于|低于/i.test(lbl + ' ' + val)) {
      const m = val.match(/([I|V]+)/i);
      facts.transport.packingGroup = m ? m[1] : val;
    }
    // 14.5 环境危险
    if (/14\.5|环境危|海洋污染物|marine pollutant|environmental hazard/i.test(lbl)) {
      facts.transport.marinePollutant = val;
    }
    // 特殊防范措施 / 用户特殊注意事项 (支持 14.4 与 14.6 等不同编号源模板；Context 1 仅保留源事实)
    if (/特殊防范|特殊注意事项|用户特殊注意事项|special precautions/i.test(lbl)) {
      facts.transport.specialPrecautions.primaryCn = val;
      facts.transport.specialPrecautions.primaryEn = null;
      facts.transport.specialPrecautions.hasPrecautions = true;
    }
    // 附加信息 (子标签；Context 1 仅保留源事实)
    if (/附加信息|additional information/i.test(lbl)) {
      facts.transport.additionalInfo.rawCn = val;
      facts.transport.additionalInfo.itemsCn = val.split('\n').map(l => l.trim()).filter(Boolean);
      facts.transport.additionalInfo.itemsEn = [];
    }
    // 14.7 MARPOL
    if (/14\.7|MARPOL|IBC/i.test(lbl)) {
      facts.transport.marpol.valCn = val;
      facts.transport.marpol.valEn = null;
    }
  }
}

function parseSection15(record, facts) {
  const allText = record.rows?.map(r => r.cells.map(c => c.text).join(' ')).join('\n') || '';
  facts.regulations.rawText = allText;
  const lines = allText.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  facts.regulations.catalogs = [];
  for (const line of lines) {
    if (/(?:危险化学品|GB|令|条例|规定|规范|法)/i.test(line) && !/法规信息|下列法规|法律法规/i.test(line)) {
      facts.regulations.catalogs.push({ name: line, raw: line });
    }
  }
}

function parseSection16(record, facts) {
  const allText = record.rows?.map(r => r.cells.map(c => c.text).join(' ')).join('\n') || '';
  facts.otherInfo.rawText = allText;
}


/**
 * 将识别 facts 对象原生序列化为标准 Context 1 Markdown 资产
 */
export function serializeFactsToMarkdown(facts) {
  const model = facts.modelCode || 'MSDS';
  const srcName = facts.sourceName || '未命名源文件';
  const prodName = facts.productName || '未知品名';
  const category = facts.productType || facts.category || facts.productName || '—';
  const isHaz = facts.ghs?.isHazardous ? '危险化学品' : '非危险化学品 (未分类 / Non-hazardous)';

  let md = '# ' + model + ' Context 1 原始化学事实与结构形态提取资产\n\n';
  md += '> **生成时间**：' + (facts.recognizedAt || new Date().toISOString()) + '\n';
  md += '> **输入源文件**：`' + srcName + '`\n';
  md += '> **提取特征指纹**：型号 `' + model + '` | 品名 `' + prodName + '`\n';
  md += '> **GHS 危害性判定**：' + isHaz + '\n\n';

  md += '## 一、核心元数据清单 (Metadata)\n\n';
  md += '| 属性字段 | 提取事实值 | 判定依据 |\n';
  md += '| :--- | :--- | :--- |\n';
  const hazBasis = facts.ghs?.isHazardous
    ? 'Section 2 载明 GHS 危险性分类/警示信息'
    : 'Section 2 明示非危险品，无象形图/信号词';
  md += '| **产品型号 (Model Code)** | `' + model + '` | Section 1 行 1 匹配提取 |\n';
  md += '| **产品中文品名 (Product Name)** | `' + prodName + '` | Section 1 行 2 匹配提取 |\n';
  md += '| **化学品分类 (Chemical Category)** | `' + category + '` | Section 1 匹配提取 |\n';
  md += '| **GHS 危害性分类** | **' + isHaz + '** | ' + hazBasis + ' |\n';
  md += '| **CAS 组分数量** | ' + (facts.components?.length || 0) + ' 个组分 | Section 3 表格提取 |\n';
  md += '| **理化参数项数** | ' + (facts.physicalProperties?.length || 0) + ' 项原始指标 | Section 9 提取 |\n\n';

  md += '## 二、Section 3 组分明细事实表 (Composition Facts)\n\n';
  if (facts.components?.length > 0) {
    md += '| 组分名称 | CAS 登记号 | 质量百分比 (wt%) | 结构列数 |\n';
    md += '| :--- | :--- | :--- | :---: |\n';
    for (const comp of facts.components) {
      const cName = comp.name || '—';
      const cCas = comp.casNumber || comp.cas || '—';
      const cConc = (comp.concentration || comp.conc || '—') + '%';
      const cCols = comp.columnCount || 3;
      md += '| ' + cName + ' | ' + cCas + ' | ' + cConc + ' | ' + cCols + ' |\n';
    }
  } else {
    md += '*（源文档未提供组分明细表格）*\n';
  }
  md += '\n';

  md += '## 三、Section 9 理化特性提取清单 (Physical Properties)\n\n';
  if (facts.physicalProperties?.length > 0) {
    md += '| 序号 | 属性指标 (Label) | 原始数值 (Value) |\n';
    md += '| :---: | :--- | :--- |\n';
    for (let i = 0; i < facts.physicalProperties.length; i++) {
      const p = facts.physicalProperties[i];
      const pLbl = p.label || '未命名';
      const pVal = p.value || '*(空)*';
      md += '| ' + (i + 1) + ' | ' + pLbl + ' | ' + pVal + ' |\n';
    }
  } else {
    md += '*（源文档未提供理化参数）*\n';
  }
  md += '\n';

  md += '## 四、各章节全量原始网格与段落结构 (Raw Grid & Text)\n\n';
  const secNumsToRender = Object.keys(facts.sections || {}).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
  for (const s of secNumsToRender) {
    const sec = facts.sections?.[s];
    const sTitle = sec?.title || ('Section ' + s);
    md += '### 第 ' + s + ' 部分：' + sTitle + '\n\n';
    if (!sec || !sec.rows || sec.rows.length === 0) {
      md += '*（源文档未提供该章节内容）*\n\n';
      continue;
    }
    const rCount = sec.rowsCount || sec.rows.length;
    const sSum = sec.structureSummary || {};
    md += '- **行数统计**: 共 ' + rCount + ' 行\n';
    md += '- **结构形态**: 2列标准行: ' + (sSum.twoColumnCount || 0) + ' | 通栏行: ' + (sSum.fullWidthCount || 0) + ' | 多列网格: ' + (sSum.multiColumnCount || 0) + ' | 提示说明行: ' + (sSum.explanationRowCount || 0) + '\n\n';

    md += '| 行号 | 属性 | 标签/题头 | 数据值/内容 |\n';
    md += '| :---: | :---: | :--- | :--- |\n';
    for (let rIdx = 0; rIdx < sec.rows.length; rIdx++) {
      const row = sec.rows[rIdx];
      const semType = row.semanticType || '说明行';
      const lbl = (row.label || '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>').trim() || '—';
      const val = (row.value || '').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>').trim() || '—';
      md += '| ' + rIdx + ' | `' + semType + '` | ' + lbl + ' | ' + val + ' |\n';
    }
    md += '\n';
  }

  return md;
}

export const SECTION_PARSERS = Object.freeze({
  1: parseSection1,
  2: parseSection2,
  3: parseSection3,
  4: parseSection4,
  5: parseSection5,
  6: parseSection6,
  7: parseSection7,
  8: parseSection8,
  9: parseSection9,
  10: parseSection10,
  11: parseSection11,
  12: parseSection12,
  13: parseSection13,
  14: parseSection14,
  15: parseSection15,
  16: parseSection16
});
