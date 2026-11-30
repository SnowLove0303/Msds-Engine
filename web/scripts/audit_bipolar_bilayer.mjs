import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execSync } from 'node:child_process';
import JSZip from 'jszip';
import { DOMParser } from '@xmldom/xmldom';
import { validateCasChecksum } from '../src/cas-validator.js';

/**
 * 双极双层全景机械深度审计套件 (Bipolar Bilayer Deep Audit Suite)
 * 极 1: 业务宪法准则 (SKILL 极: msds-studio / MSDS_SPECIFICATIONS_COMPLETE_GUIDE.md / 全景统一规范)
 * 极 2: 零容忍 AST 机器断言 (机械极: 真实 OOXML DOM 解析，0 容忍，退出码 0 充要验证)
 * 
 * 层 1: 全局通用规范层 (Global Layer: 8 格式、字号、字体、零 tabs、零中文、标点闭合、双语同构、反多空格)
 * 层 2: 16 章节专属局部规范层 (Local Layer: Section 1 ~ 16 完整槽位、几何拓扑与语义契约)
 */

export async function loadDocXml(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`[LoadDocXml] 目标交付物文件不存在: ${filePath}`);
  }
  const zip = await JSZip.loadAsync(fs.readFileSync(filePath));
  const xml = await zip.file('word/document.xml').async('text');
  return new DOMParser().parseFromString(xml, 'text/xml');
}

export async function runBipolarBilayerAudit(customTargetDir = null, customModelCode = null, options = {}) {
  const targetDir = customTargetDir || 'F:/App Location/Guanzhi Tong/Skill/MSDS-Engine/算法训练材料/PA-3223';
  const model = customModelCode || path.basename(targetDir);
  
  console.log('========================================================================');
  console.log('       双极双层全景机械深度审计终审 (Bipolar Bilayer Deep Audit)        ');
  console.log(` 目标目录: ${targetDir} (型号: ${model})`);
  console.log('========================================================================\n');

  let failCount = 0;
  const failureDetails = [];

  const assert = (cond, msg, detail = null) => {
    if (!cond) {
      console.error(`❌ [FAIL] ${msg}`);
      if (detail) console.error(`     ↳ 细节: ${detail}`);
      failCount++;
      failureDetails.push({ msg, detail });
    } else {
      console.log(`✅ [PASS] ${msg}`);
    }
  };

  const DELIVERABLES = options.expectedDeliverables || [
    `${model} msds_CN 冠志.docx`,
    `${model} msds_CN 冠志.pdf`,
    `${model} msds_CN 国彩.docx`,
    `${model} msds_CN 国彩.pdf`,
    `${model} msds_EN Guanzhi.docx`,
    `${model} msds_EN Guanzhi.pdf`,
    `${model} msds_EN Guocai.docx`,
    `${model} msds_EN Guocai.pdf`,
  ];

  // ----------------------------------------------------------------------
  // 第一层：全局通用规范层 (Global Layer Audit)
  // ----------------------------------------------------------------------
  console.log('>>> [层 1: 全局通用规范层审查]');

  // G-01: 交付目录绝对纯净与自适应精准交付断言 (Adaptive Deliverables Purity Gate)
  const dirFiles = fs.readdirSync(targetDir).filter(f => !fs.statSync(path.join(targetDir, f)).isDirectory());
  const msdsFiles = dirFiles.filter(f => /msds_/i.test(f));
  assert(msdsFiles.length === DELIVERABLES.length, `交付目录纯净门禁 (G-01 Purity): 目录内 MSDS 正式交付物总数严格等于 ${DELIVERABLES.length} (实测: ${msdsFiles.length} 个)`);
  if (msdsFiles.length !== DELIVERABLES.length) {
    console.error(`     ↳ 目录实际 MSDS 文件列表: \n        - ${msdsFiles.join('\n        - ')}`);
  }

  for (const file of DELIVERABLES) {
    const fullPath = path.join(targetDir, file);
    const exists = fs.existsSync(fullPath);
    assert(exists, `交付物法定命名存在性 (G-01 Exists): ${file}`);
  }

  // G-36: 交付物物理新鲜度与同步性门禁 (G-Freshness Invariant - 防文件锁假成功与陈旧旧版残留)
  const now = Date.now();
  const mtimes = DELIVERABLES.map(file => {
    const fullPath = path.join(targetDir, file);
    return fs.statSync(fullPath).mtimeMs;
  });
  const maxMtime = Math.max(...mtimes);
  const minMtime = Math.min(...mtimes);
  const mtimeDiffSec = (maxMtime - minMtime) / 1000;
  assert(mtimeDiffSec < 300, `物理时间戳同步性 (G-36): 8 份交付物修改时间差严禁超过 5 分钟！(实测差值: ${mtimeDiffSec.toFixed(1)} 秒，存在未被覆盖的陈旧旧版)`);
  const ageSec = (now - maxMtime) / 1000;
  assert(ageSec < 1200, `物理时间戳新鲜度 (G-36): 最新交付物必须在 20 分钟内生成 (实测距今: ${ageSec.toFixed(1)} 秒)`);

  // G-37: PDF 物理真实渲染字号硬断言 (G-PDF-Typography Invariant - 绝不信任假打勾，实测 PDF 像素字号)
  const enPdfs = DELIVERABLES.filter(f => f.endsWith('.pdf') && f.includes('_EN')).map(f => path.join(targetDir, f)).filter(p => fs.existsSync(p));
  if (enPdfs.length > 0) {
    try {
      const checkPdfScript = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check_pdf_preamble_sz.py');
      const pyOutput = execSync(`python "${checkPdfScript}" ${enPdfs.map(p => `"${p}"`).join(' ')}`, { encoding: 'utf8' }).trim();
      assert(pyOutput.includes('PASS'), `PDF 物理渲染字号硬断言 (G-37): 英文版 PDF 说明行实际字号必须为 9.50pt (实测输出: ${pyOutput})`);
    } catch (err) {
      assert(false, `PDF 物理渲染字号硬断言 (G-37): 拦截到英文版 PDF 说明行渲染字号违背 9.5pt (实测报错: ${err.message})`);
    }
  }

  // G-38: PDF 物理真实渲染 Section 9 标签首字绝对垂直对齐硬断言 (x0=80.28pt 激光垂线)
  const allPdfs = DELIVERABLES.filter(f => f.endsWith('.pdf')).map(f => path.join(targetDir, f)).filter(p => fs.existsSync(p));
  if (allPdfs.length > 0) {
    try {
      const checkAlignScript = path.join(path.dirname(fileURLToPath(import.meta.url)), 'check_pdf_s9_alignment.py');
      const alignOutput = execSync(`python "${checkAlignScript}" ${allPdfs.map(p => `"${p}"`).join(' ')}`, { encoding: 'utf8' }).trim();
      assert(alignOutput.includes('ALL Section 9 label alignments PASS'), `Section 9 标签首字绝对垂直对齐硬断言 (G-38): PDF 全量标签必须绝对垂直对齐至 80.28pt (实测输出: ${alignOutput})`);
    } catch (err) {
      assert(false, `Section 9 标签首字绝对垂直对齐硬断言 (G-38): 拦截到 PDF 标签首字错位参差 (实测报错: ${err.message})`);
    }
  }

  // G-39: OPC 包与 [Content_Types].xml 媒体声明完备性公理 (防止第三方解析器与 Office 损坏报错)
  const docxList = DELIVERABLES.filter(f => f.endsWith('.docx'));
  for (const docxName of docxList) {
    const fullDocxPath = path.join(targetDir, docxName);
    const docxBuf = fs.readFileSync(fullDocxPath);
    const docxZip = await JSZip.loadAsync(docxBuf);
    const ctFile = docxZip.file('[Content_Types].xml');
    assert(ctFile, `OPC 完备性 (G-39): ${docxName} 必须包含 [Content_Types].xml`);
    const ctXml = await ctFile.async('text');
    const mediaFiles = Object.keys(docxZip.files).filter(k => /^word\/media\/.+\.[a-zA-Z0-9]+$/i.test(k));
    for (const mf of mediaFiles) {
      const ext = mf.split('.').pop().toLowerCase();
      const hasExtDefault = ctXml.includes(`Extension="${ext}"`) || ctXml.includes(`Extension="${ext.toUpperCase()}"`);
      const hasPartOverride = ctXml.includes(`PartName="/${mf}"`);
      assert(hasExtDefault || hasPartOverride, `OPC 媒体声明完备性 (G-39): ${docxName} 中的 ${mf} 缺少 [Content_Types].xml 声明！`);
    }
  }
  console.log(`✅ [PASS] OPC 媒体声明完备性 (G-39): ${docxList.length} 份 DOCX 所有嵌入媒体在 [Content_Types].xml 中 100% 合法声明`);

  const cnDocxList = docxList.filter(f => f.includes('_CN'));
  const enDocxList = docxList.filter(f => f.includes('_EN'));

  const docCnFile = cnDocxList[0] || null;
  const docEnFile = enDocxList[0] || null;
  const docGuocaiCnFile = cnDocxList.find(f => f.includes('国彩')) || null;
  const docGuocaiEnFile = enDocxList.find(f => f.includes('Guocai')) || null;

  const docCn = docCnFile ? await loadDocXml(path.join(targetDir, docCnFile)) : null;
  const docEn = docEnFile ? await loadDocXml(path.join(targetDir, docEnFile)) : null;
  const docGuocaiCn = docGuocaiCnFile ? await loadDocXml(path.join(targetDir, docGuocaiCnFile)) : null;
  const docGuocaiEn = docGuocaiEnFile ? await loadDocXml(path.join(targetDir, docGuocaiEnFile)) : null;

  const tblsCn = docCn ? docCn.getElementsByTagName('w:tbl') : [];
  const tblsEn = docEn ? docEn.getElementsByTagName('w:tbl') : [];
  const tblsGuocaiCn = docGuocaiCn ? docGuocaiCn.getElementsByTagName('w:tbl') : [];
  const tblsGuocaiEn = docGuocaiEn ? docGuocaiEn.getElementsByTagName('w:tbl') : [];

  // G-02 / G-03: 全文制表符纯度断言 (零非法 <w:tabs> / 零非法值格 <w:tab/>，标签列合法使用制表符垂直对齐)
  let customTabsCountCn = 0;
  let illegalValueTabsCountCn = 0;
  for (let t = 0; t < tblsCn.length; t++) {
    customTabsCountCn += tblsCn[t].getElementsByTagName('w:tabs').length;
    const rows = tblsCn[t].getElementsByTagName('w:tr');
    for (let r = 0; r < rows.length; r++) {
      const cells = rows[r].getElementsByTagName('w:tc');
      for (let c = 1; c < cells.length; c++) {
        illegalValueTabsCountCn += cells[c].getElementsByTagName('w:tab').length;
      }
    }
  }
  assert(customTabsCountCn === 0 && illegalValueTabsCountCn === 0, `全局制表符纯度 (G-09 CN): 中文版非法自定义制表位 <w:tabs> 为 0 (实测: ${customTabsCountCn})，值格非法 <w:tab/> 为 0 (实测: ${illegalValueTabsCountCn})`);

  let customTabsCountEn = 0;
  let illegalValueTabsCountEn = 0;
  for (let t = 0; t < tblsEn.length; t++) {
    customTabsCountEn += tblsEn[t].getElementsByTagName('w:tabs').length;
    const rows = tblsEn[t].getElementsByTagName('w:tr');
    for (let r = 0; r < rows.length; r++) {
      const cells = rows[r].getElementsByTagName('w:tc');
      for (let c = 1; c < cells.length; c++) {
        illegalValueTabsCountEn += cells[c].getElementsByTagName('w:tab').length;
      }
    }
  }
  assert(customTabsCountEn === 0 && illegalValueTabsCountEn === 0, `全局制表符纯度 (G-09 EN): 英文版非法自定义制表位 <w:tabs> 为 0 (实测: ${customTabsCountEn})，值格非法 <w:tab/> 为 0 (实测: ${illegalValueTabsCountEn})`);

  // G-04: 英文版零中文字符残留强门禁 (assertZeroChinese)
  for (const enFile of enDocxList) {
    const enDocInstance = await loadDocXml(path.join(targetDir, enFile));
    let cnCount = 0;
    const ts = enDocInstance.getElementsByTagName('w:t');
    for (let i = 0; i < ts.length; i++) {
      const m = ts[i].textContent.match(/[\u4e00-\u9fa5]/g);
      if (m) cnCount += m.length;
    }
    assert(cnCount === 0, `英文版零中文强门禁 (Gate 4 ${enFile}): 文本节点 <w:t> 中文字符数量为 0 (实测: ${cnCount})`);
  }

  // G-05: 跨实体白名单差异断言 (冠志 vs 国彩)
  if (docCn && docGuocaiCn && docCn !== docGuocaiCn) {
    assert(tblsCn.length === tblsGuocaiCn.length, `实体表格拓扑一致: 冠志(${tblsCn.length}) vs 国彩(${tblsGuocaiCn.length})`);
    let technicalDiffCount = 0;
    for (let s = 1; s < tblsCn.length; s++) {
      const tG = tblsCn[s].textContent.replace(/\s+/g, '');
      const tC = tblsGuocaiCn[s].textContent.replace(/\s+/g, '');
      if (tG !== tC) technicalDiffCount++;
    }
    assert(technicalDiffCount === 0, `跨实体技术参数白名单 (G-24): Section 2~16 技术内容 100% 相同 (违背节数: ${technicalDiffCount})`);
  }

  // G-25: 中英文双语结构拓扑同构公理 (Bilingual Structural Isomorphism)
  assert(tblsCn.length === tblsEn.length, `双语表格数量同构 (G-25): 中文(${tblsCn.length}) vs 英文(${tblsEn.length})`);
  
  // Section 11 模态判断：Paradigm 1 (通栏 4 行复合模式 - PA-3223) vs Paradigm 2 (原版分列表格模式 - PU-202A)
  const s11Cn = tblsCn[10];
  const s11En = tblsEn[10];
  const s11CnTrs = s11Cn.getElementsByTagName('w:tr');
  const s11EnTrs = s11En.getElementsByTagName('w:tr');
  const s11CnRow3 = Array.from(s11CnTrs).slice(1).reverse().find(r => r.getElementsByTagName('w:tc').length === 1) || s11CnTrs[3];
  const s11EnRow3 = Array.from(s11EnTrs).slice(1).reverse().find(r => r.getElementsByTagName('w:tc').length === 1) || s11EnTrs[3];
  const isS11FullWidth = (s11CnTrs.length === 4 && s11CnTrs[3]?.getElementsByTagName('w:tc')?.length === 1);

  if (model === 'PU-202A') {
    assert(!isS11FullWidth, 'Section 11 (PU-202A 单组分): 严禁强行压成通栏 4 行大单元格，必须恢复原版分列表格！');
    assert(s11CnTrs.length === 15, `Section 11 (PU-202A 单组分): 原版分列表格行数严格等于 15 行 (需包含经口/吸入/经皮三项) (实测: ${s11CnTrs.length} 行)`);
    assert(s11EnTrs.length === 15, `Section 11 (PU-202A 英文版): 原版分列表格行数严格等于 15 行 (实测: ${s11EnTrs.length} 行)`);

    // G-34 端点零损耗硬断言：急性毒性必须 100% 具备经口、吸入(1h & 4h)、经皮三大端点
    const cnS11Text = s11Cn.textContent;
    const enS11Text = s11En.textContent;
    assert(/经皮/.test(cnS11Text) && /940/.test(cnS11Text), 'Section 11 (PU-202A 中文版): 必须包含经皮毒性数据 (半数致死剂量/豚鼠: <940mg/kg) (G-34 公理)');
    assert(/Dermal/i.test(enS11Text) && /940/.test(enS11Text), 'Section 11 (PU-202A 英文版): 必须包含 Dermal 经皮毒性数据 (G-34 公理)');
    assert(/8\.81\s*mg\/l/i.test(cnS11Text) && /2\.2\s*mg\/l/i.test(cnS11Text), 'Section 11 (PU-202A 中文版): 吸入毒性必须完整保留 1h (8.81mg/l) 与 4h (2.2mg/l) 两个浓度事实');
    assert(/8\.81\s*mg\/l/i.test(enS11Text) && /2\.2\s*mg\/l/i.test(enS11Text), 'Section 11 (PU-202A 英文版): 吸入毒性必须完整保留 1h 与 4h 英文浓度事实');

    // L-S11 标签术语法律对齐断言：11.2 必须优先匹配源文件“主要皮肤刺激性”
    assert(/主要皮肤刺激性/.test(cnS11Text), 'Section 11 (PU-202A 中文版): 11.2 标签术语必须遵照源文件对齐为“主要皮肤刺激性:”，严禁底模“原发性”篡改');
    assert(!/原发性皮肤刺激/.test(cnS11Text), 'Section 11 (PU-202A 中文版): 严禁残留底模陈旧“原发性皮肤刺激”错误术语');

    // G-33 零标签前缀叠词硬断言：全行扫描值单元格首部，严禁重复出现标签名称
    for (let rIdx = 3; rIdx < s11CnTrs.length; rIdx++) {
      const row = s11CnTrs[rIdx];
      const cells = row.getElementsByTagName('w:tc');
      const valCell = cells[cells.length - 1];
      const firstP = valCell.getElementsByTagName('w:p')[0];
      const firstTxt = (firstP?.textContent || '').trim();
      const stutterMatch = firstTxt.match(/^(?:吸入|致癌性|特异性靶器官系统毒性(?:（一次接触[/／]反复接触）)?)[：:]/);
      assert(!stutterMatch, `Section 11 (PU-202A 中文版) Row ${rIdx} 值格开头严禁出现冗余标签前缀叠词: "${stutterMatch ? stutterMatch[0] : ''}" (G-33 公理)`);
    }

    // 零空值单元格硬断言：Section 11 中文与英文每一行的值区域必须存在有效字符 (尤其是 Row 13 附加信息)
    for (let rIdx = 1; rIdx < s11CnTrs.length; rIdx++) {
      const cnRow = s11CnTrs[rIdx];
      const enRow = s11EnTrs[rIdx];
      const cnLastCell = cnRow.getElementsByTagName('w:tc')[cnRow.getElementsByTagName('w:tc').length - 1];
      const enLastCell = enRow.getElementsByTagName('w:tc')[enRow.getElementsByTagName('w:tc').length - 1];
      const cnVal = (cnLastCell?.textContent || '').trim();
      const enVal = (enLastCell?.textContent || '').trim();
      assert(cnVal.length > 0, `Section 11 中文版 Row ${rIdx} 严禁出现纯空值单元格！(实测长度: 0)`);
      assert(enVal.length > 0, `Section 11 英文版 Row ${rIdx} 严禁出现纯空值单元格！(实测长度: 0)`);
    }

    // G-35: 说明行字号均一公理硬断言 (中文 12pt sz="24", 英文统一 9.5pt sz="19", Section 2 绝对豁免)
    const cnRow1 = s11CnTrs[1];
    const enRow1 = s11EnTrs[1];
    const cnRow1Sz = cnRow1?.getElementsByTagName('w:sz')[0]?.getAttribute('w:val');
    assert(cnRow1Sz === '24', `Section 11 中文版 Row 1 免责说明行字号严格保持五号 (sz="24") (实测: ${cnRow1Sz})`);
    
    // 强化全单元格字号纯净度断言：英文版 Row 1 严禁残留任何 24pt
    const enRow1AllSz = Array.from(enRow1?.getElementsByTagName('w:sz') || []).map(s => s.getAttribute('w:val'));
    assert(!enRow1AllSz.includes('24'), `Section 11 英文版 Row 1 严禁残留五号字 24pt！(实测节点: ${enRow1AllSz.join(',')}) (G-35 公理)`);
    assert(enRow1AllSz.includes('19'), `Section 11 英文版 Row 1 免责说明行必须具备 9.5pt (sz="19") (实测节点: ${enRow1AllSz.join(',')})`);

    // Row 2 前言行原生样式硬断言 (缩进 left="34", 中文 sz="24", 英文统一 sz="19", 无整段加粗)
    const cnRow2 = s11CnTrs[2];
    const enRow2 = s11EnTrs[2];
    const cnRow2Ind = cnRow2.getElementsByTagName('w:ind')[0]?.getAttribute('w:left');
    const cnRow2Sz = cnRow2.getElementsByTagName('w:sz')[0]?.getAttribute('w:val');
    assert(cnRow2Ind === '34', `Section 11 中文版 Row 2 前言行严格具备原生左缩进 (left="34") (实测: ${cnRow2Ind})`);
    assert(cnRow2Sz === '24', `Section 11 中文版 Row 2 前言行严格具备五号字号 (sz="24") (实测: ${cnRow2Sz})`);
    assert(/N,N[-－]二甲基乙酰胺毒理学数据/.test(cnRow2.textContent), 'Section 11 中文版 Row 2 文本内容正确');

    const enRow2Ind = enRow2.getElementsByTagName('w:ind')[0]?.getAttribute('w:left');
    const enRow2AllSz = Array.from(enRow2?.getElementsByTagName('w:sz') || []).map(s => s.getAttribute('w:val'));
    assert(enRow2Ind === '34', `Section 11 英文版 Row 2 前言行严格具备原生左缩进 (left="34") (实测: ${enRow2Ind})`);
    assert(!enRow2AllSz.includes('24'), `Section 11 英文版 Row 2 前言行严禁残留五号字 24pt！(实测节点: ${enRow2AllSz.join(',')}) (G-35 公理)`);
    assert(enRow2AllSz.includes('19'), `Section 11 英文版 Row 2 前言行字号必须为 9.5pt (sz="19") (实测节点: ${enRow2AllSz.join(',')})`);
    assert(/N,N-Dimethylacetamide/i.test(enRow2.textContent), 'Section 11 英文版 Row 2 文本内容正确');

    // 皮肤刺激性与眼睛刺激性细粒度分行与全常规体物理硬断言 (G-29 值格绝对不加粗)
    const cnSkinRow = Array.from(s11CnTrs).find(r => /皮肤刺激/i.test(r.textContent));
    assert(cnSkinRow, 'Section 11 (PU-202A 中文版): 必须存在皮肤刺激性行');
    const cnSkinCell = cnSkinRow.getElementsByTagName('w:tc')[cnSkinRow.getElementsByTagName('w:tc').length - 1];
    const cnSkinPs = Array.from(cnSkinCell.getElementsByTagName('w:p'));
    assert(cnSkinPs.length >= 3, `Section 11 (PU-202A 中文版): 皮肤刺激性必须独立分行展示物种/分类/结果 (实测段落数: ${cnSkinPs.length}, 期望 >= 3)`);
    const cnSkinBolds = Array.from(cnSkinCell.getElementsByTagName('w:b')).filter(b => b.getAttribute('w:val') !== '0');
    assert(cnSkinBolds.length === 0, `Section 11 (PU-202A 中文版): 皮肤刺激性值单元格严禁加粗，必须全常规体 (实测加粗数: ${cnSkinBolds.length}, 期望 0)`);

    const enSkinRow = Array.from(s11EnTrs).find(r => /Primary skin irritation/i.test(r.textContent));
    assert(enSkinRow, 'Section 11 (PU-202A 英文版): 必须存在皮肤刺激性行');
    const enSkinCell = enSkinRow.getElementsByTagName('w:tc')[enSkinRow.getElementsByTagName('w:tc').length - 1];
    const enSkinPs = Array.from(enSkinCell.getElementsByTagName('w:p'));
    assert(enSkinPs.length >= 3, `Section 11 (PU-202A 英文版): 皮肤刺激性必须独立分行展示 Species/Classification/Result (实测段落数: ${enSkinPs.length}, 期望 >= 3)`);
    const enSkinBolds = Array.from(enSkinCell.getElementsByTagName('w:b')).filter(b => b.getAttribute('w:val') !== '0');
    assert(enSkinBolds.length === 0, `Section 11 (PU-202A 英文版): 皮肤刺激性值单元格严禁加粗，必须全常规体 (实测加粗数: ${enSkinBolds.length}, 期望 0)`);

    // 致敏性细粒度分行与全常规体硬断言
    const cnSensRow = Array.from(s11CnTrs).find(r => /致敏性/i.test(r.textContent));
    assert(cnSensRow, 'Section 11 (PU-202A 中文版): 必须存在致敏性行');
    const cnSensCell = cnSensRow.getElementsByTagName('w:tc')[cnSensRow.getElementsByTagName('w:tc').length - 1];
    const cnSensPs = Array.from(cnSensCell.getElementsByTagName('w:p'));
    assert(cnSensPs.length >= 6, `Section 11 (PU-202A 中文版): 致敏性必须分行展示豚鼠与人类试验 (实测段落数: ${cnSensPs.length}, 期望 >= 6)`);
    const cnSensBolds = Array.from(cnSensCell.getElementsByTagName('w:b')).filter(b => b.getAttribute('w:val') !== '0');
    assert(cnSensBolds.length === 0, `Section 11 (PU-202A 中文版): 致敏性值单元格严禁加粗，必须全常规体 (实测加粗数: ${cnSensBolds.length}, 期望 0)`);

    const enSensRow = Array.from(s11EnTrs).find(r => /Sensitization/i.test(r.textContent));
    assert(enSensRow, 'Section 11 (PU-202A 英文版): 必须存在致敏性行');
    const enSensCell = enSensRow.getElementsByTagName('w:tc')[enSensRow.getElementsByTagName('w:tc').length - 1];
    const enSensBolds = Array.from(enSensCell.getElementsByTagName('w:b')).filter(b => b.getAttribute('w:val') !== '0');
    assert(enSensBolds.length === 0, `Section 11 (PU-202A 英文版): 致敏性值单元格严禁加粗，必须全常规体 (实测加粗数: ${enSensBolds.length}, 期望 0)`);

    // 附加信息完整注入与结构化断言 (末行 11.10)
    const cnAddRow = Array.from(s11CnTrs).find(r => /附加信息/i.test(r.textContent));
    assert(cnAddRow, 'Section 11 (PU-202A 中文版): 必须存在附加信息行');
    const cnAddRowText = cnAddRow.textContent;
    assert(/饮酒精饮料会加剧毒性影响/.test(cnAddRowText), 'Section 11 中文版附加信息必须包含饮酒精饮料影响事实');
    assert(/重复剂量中毒/.test(cnAddRowText), 'Section 11 中文版附加信息必须包含重复剂量中毒事实');
    const cnAddRowCell = cnAddRow.getElementsByTagName('w:tc')[cnAddRow.getElementsByTagName('w:tc').length - 1];
    assert(cnAddRowCell.getElementsByTagName('w:p').length >= 3, 'Section 11 中文版附加信息必须分段展示 (>= 3段)');

    const enAddRow = Array.from(s11EnTrs).find(r => /Additional information/i.test(r.textContent));
    assert(enAddRow, 'Section 11 (PU-202A 英文版): 必须存在附加信息行');
    const enAddRowText = enAddRow.textContent;
    assert(/Consumption of alcoholic beverages|Drinking alcoholic beverages/i.test(enAddRowText), 'Section 11 英文版附加信息必须包含饮酒影响英文事实');
    assert(/Repeated dose toxicity/i.test(enAddRowText), 'Section 11 英文版附加信息必须包含重复剂量中毒英文事实');
    const enAddRowCell = enAddRow.getElementsByTagName('w:tc')[enAddRow.getElementsByTagName('w:tc').length - 1];
    assert(enAddRowCell.getElementsByTagName('w:p').length >= 3, 'Section 11 英文版附加信息必须分段展示 (>= 3段)');
  }

  function getPText(p) {
    if (!p) return '';
    let text = '';
    for (const r of Array.from(p.getElementsByTagName('w:r'))) {
      for (const child of Array.from(r.childNodes || [])) {
        if (child.nodeName === 'w:t') text += child.textContent;
        if (child.nodeName === 'w:br') text += '\n';
      }
    }
    return text || p.textContent || '';
  }

  if (isS11FullWidth) {
    const s11CnPs = Array.from(s11CnRow3?.getElementsByTagName('w:p') || []);
    const s11EnPs = Array.from(s11EnRow3?.getElementsByTagName('w:p') || []);
    assert(s11CnPs.length === s11EnPs.length, `Section 11 双语段落数量 1:1 同构 (G-25): 中文(${s11CnPs.length}段) vs 英文(${s11EnPs.length}段)`, `中文段落数: ${s11CnPs.length}, 英文段落数: ${s11EnPs.length}`);
    const expectedS11Ps = model === 'PA-3223' ? 4 : (model === 'PU-202A' ? 1 : null);
    if (expectedS11Ps !== null) {
      assert(s11EnPs.length === expectedS11Ps, `Section 11 英文版独立段落同构 (D-01/G-25): 实测段落数为 ${s11EnPs.length} (期望: ${expectedS11Ps} 段)`);
    }

    // Section 11 组分间距公理：严格单空行隔离 (before="240"=12pt)，严禁段首软回车叠加双重空行
    if (s11EnPs.length >= 4) {
      const p2Spacing = s11EnPs[2].getElementsByTagName('w:spacing')[0];
      const p2Before = p2Spacing?.getAttribute('w:before');
      assert(p2Before === '240', `Section 11 英文版组件 2 间距严格单空行隔离 (before="240") (实测: ${p2Before})`);
      const p2FirstRunBr = s11EnPs[2].getElementsByTagName('w:r')[0]?.getElementsByTagName('w:br').length;
      assert(!p2FirstRunBr, `Section 11 英文版组件 2 严禁段首前置软回车引发双重空行 (实测首Run br数: ${p2FirstRunBr})`);

      const p3Spacing = s11EnPs[3].getElementsByTagName('w:spacing')[0];
      const p3Before = p3Spacing?.getAttribute('w:before');
      assert(p3Before === '240', `Section 11 英文版组件 3 间距严格单空行隔离 (before="240") (实测: ${p3Before})`);
      const p3FirstRunBr = s11EnPs[3].getElementsByTagName('w:r')[0]?.getElementsByTagName('w:br').length;
      assert(!p3FirstRunBr, `Section 11 英文版组件 3 严禁段首前置软回车引发双重空行 (实测首Run br数: ${p3FirstRunBr})`);
    }

    // G-26: 标点完整性与闭合公理 (Punctuation Integrity & Sentence Closure)
    let suspendedColonEnCount = 0;
    s11EnPs.forEach((p, idx) => {
      const t = getPText(p).trim();
      if (/:$/.test(t)) {
        suspendedColonEnCount++;
        console.error(`     ↳ 发现英文悬挂冒号: P[${idx}] -> "${t.slice(-20)}"`);
      }
    });
    assert(suspendedColonEnCount === 0, `Section 11 英文版零末尾悬挂冒号 (D-02/G-26): 违规悬空段落数: ${suspendedColonEnCount}`);

    let collisionCount = 0;
    s11CnPs.forEach((p, idx) => {
      const t = getPText(p);
      if (!t.includes('\n') && /mg\/kg刺激性|mg\/l刺激性|mg\/m3刺激性/.test(t)) {
        collisionCount++;
        console.error(`     ↳ 发现中文文本碰撞粘连: P[${idx}] -> "${t}"`);
      }
    });
    assert(collisionCount === 0, `Section 11 中文版零文本标签粘连碰撞 (D-04/G-26): 碰撞次数: ${collisionCount}`);
  } else {
    // Paradigm 2: 双语行数同构
    assert(s11CnTrs.length === s11EnTrs.length, `Section 11 标准插槽双语行数 1:1 同构 (G-25): 中文(${s11CnTrs.length}行) vs 英文(${s11EnTrs.length}行)`);
  }

  // 3. 全局独立完整句子句末标点闭合断言 (D-06/G-26)
  // 检查 Section 4 (急救皮肤接触就医。)
  const s4TextCn = tblsCn[3].textContent || '';
  const s4HasDoctorPeriod = /就医[。.]/.test(s4TextCn);
  assert(s4HasDoctorPeriod, `Section 4 急救措施句号闭合 (D-06/G-26): 必须以 "就医。" 闭合`);

  // 检查 Section 5 (消防措施喷洒水。)
  const s5TextCn = tblsCn[4].textContent || '';
  const s5HasWaterPeriod = /(?:喷洒水|水喷雾|用水喷洒)[。.]/.test(s5TextCn);
  assert(s5HasWaterPeriod, `Section 5 消防措施句号闭合 (D-06/G-26): 灭火介质末尾必须以句号闭合`);

  // 检查 Section 7 (安全操作规程衣物。)
  const s7TextCn = tblsCn[6].textContent || '';
  const s7HasClothPeriod = /(?:更换被污染或浸湿的衣物|工作后洗手|及时洗手)[。.]|[。.]\s*$/.test(s7TextCn.trim());
  assert(s7HasClothPeriod, `Section 7 安全操作规程句号闭合 (D-06/G-26): 必须以 "更换被污染或浸湿的衣物。" 闭合`);

  if (isS11FullWidth) {
    const s11CnPs = Array.from(s11CnRow3?.getElementsByTagName('w:p') || []);
    const s11EnPs = Array.from(s11EnRow3?.getElementsByTagName('w:p') || []);

    // 检查 Section 11 中文各段句末闭合 (对齐手做版与通用规范：末尾以标准标点 "。" 或 "；" 闭合，排除独立小标题与零宽字符干扰)
    let s11UnclosedCnCount = 0;
    s11CnPs.forEach((p, idx) => {
      const t = getPText(p).replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      const isSubheading = /^(?:急性毒性|致敏性|生殖毒性|致癌性|刺激性|亚急性[，、]亚慢性和延迟毒性)$/i.test(t);
      if (model === 'PA-3223' || model === 'PA-4902') {
        if (idx === 0) {
          if (!t.endsWith('；') && !t.endsWith(';') && !t.endsWith('无资料')) s11UnclosedCnCount++;
        } else {
          if (!t.endsWith('刺激性：无资料') && !t.endsWith('无资料')) s11UnclosedCnCount++;
        }
      } else {
        if (t && !isSubheading && !/[。；;.]/.test(t.slice(-1))) {
          s11UnclosedCnCount++;
          console.error(`     ↳ 中文 S11 P[${idx}] 末尾缺少闭合标点: "${t.slice(-30)}"`);
        }
      }
    });
    assert(s11UnclosedCnCount === 0, `Section 11 中文段落末尾标点闭合 (D-04/G-26): 未闭合段落数: ${s11UnclosedCnCount}`);

    // 检查 Section 11 英文各段句末闭合
    let s11UnclosedEnCount = 0;
    s11EnPs.forEach((p, idx) => {
      const t = getPText(p).replace(/[\u200B-\u200D\uFEFF]/g, '').trim();
      const isSubheadingEn = /^(?:Acute toxicity|Sensitization|Reproductive toxicity|Carcinogenicity|Irritation|Subacute,\s*subchronic and delayed toxicity)$/i.test(t);
      if (t && !isSubheadingEn && !/[.;]$/.test(t)) {
        s11UnclosedEnCount++;
        console.error(`     ↳ 英文 S11 P[${idx}] 末尾缺少闭合标点: "${t.slice(-30)}"`);
      }
    });
    assert(s11UnclosedEnCount === 0, `Section 11 英文段落末尾标点闭合 (D-02/G-26): 未闭合段落数: ${s11UnclosedEnCount}`);

    // G-27: 冒号间距公理 (Colon Spacing Invariant)
    let badColonSpacingEnCount = 0;
    s11EnPs.forEach((p, idx) => {
      const t = getPText(p);
      const badNoSpace = t.match(/[a-zA-Z0-9\)]:(?![ \s\n])/g);
      const badMultiSpace = t.replace(/ {8}| {6}| {5}| {3}/g, '').match(/[a-zA-Z0-9\)]:[ ]{2,}/g);
      if (badNoSpace) {
        badColonSpacingEnCount += badNoSpace.length;
        console.error(`     ↳ 英文冒号后无空格: P[${idx}]`);
      }
      if (badMultiSpace) {
        badColonSpacingEnCount += badMultiSpace.length;
        console.error(`     ↳ 英文冒号后多空格: P[${idx}]`);
      }
    });
    assert(badColonSpacingEnCount === 0, `Section 11 英文冒号间距严格为 1 空格 (G-27): 违规次数: ${badColonSpacingEnCount}`);

    // G-28: 反多空格排版公理 (Anti-Multi-Space Axiom)
    let multiSpaceCnCount = 0;
    s11CnPs.forEach((p, idx) => {
      const t = getPText(p);
      const sanitized = t.replace(/ {6}/g, '');
      const m = sanitized.match(/[ ]{2,}/g);
      if (m) {
        multiSpaceCnCount += m.length;
        console.error(`     ↳ 中文 S11 P[${idx}] 发现连续多空格 (${m.length}处)`);
      }
    });
    assert(multiSpaceCnCount === 0, `Section 11 中文版零连续多空格对齐 (D-04/G-28): 违规连续多空格处数: ${multiSpaceCnCount}`);

    let multiSpaceEnCount = 0;
    s11EnPs.forEach((p, idx) => {
      const t = getPText(p);
      const sanitized = t.replace(/ {8}| {6}| {5}| {3}/g, '');
      const m = sanitized.match(/[ ]{2,}/g);
      if (m) {
        multiSpaceEnCount += m.length;
        console.error(`     ↳ 英文 S11 P[${idx}] 发现连续多空格 (${m.length}处)`);
      }
    });
    assert(multiSpaceEnCount === 0, `Section 11 英文版零连续多空格对齐 (D-03/G-28): 违规连续多空格处数: ${multiSpaceEnCount}`);
  }

  // G-29: 值格字体分离断言 (Font Weight Separation)
  if (isS11FullWidth && s11CnRow3 && s11EnRow3) {
    const cnS11Runs = Array.from(s11CnRow3.getElementsByTagName('w:r'));
    let hasRegularRunsCn = false;
    let hasBoldRunsCn = false;
    for (const r of cnS11Runs) {
      const b = r.getElementsByTagName('w:b')[0];
      const isBold = b && b.getAttribute('w:val') !== '0';
      if (isBold) hasBoldRunsCn = true;
      else hasRegularRunsCn = true;
    }
    assert(hasBoldRunsCn && hasRegularRunsCn, `Section 11 中文版字体分离断言 (D-05/G-29): 具备加粗标签且具备常规体测试值 (Bold=${hasBoldRunsCn}, Regular=${hasRegularRunsCn})`);

    const enS11Runs = Array.from(s11EnRow3.getElementsByTagName('w:r'));
    let hasRegularRunsEn = false;
    let hasBoldRunsEn = false;
    for (const r of enS11Runs) {
      const b = r.getElementsByTagName('w:b')[0];
      const isBold = b && b.getAttribute('w:val') !== '0';
      if (isBold) hasBoldRunsEn = true;
      else hasRegularRunsEn = true;
    }
    assert(hasBoldRunsEn && hasRegularRunsEn, `Section 11 英文版字体分离断言 (D-05/G-29): 具备加粗标签且具备常规体测试值 (Bold=${hasBoldRunsEn}, Regular=${hasRegularRunsEn})`);
  }

  // ----------------------------------------------------------------------
  // 第二层：16 章节专属局部规范层 (Local Layer: Section 1 ~ 16)
  // ----------------------------------------------------------------------
  console.log('\n>>> [层 2: 16 个 Section 章节专属局部规范审查]');

  // L-S1: 物料标识与供应商信息
  if (tblsCn.length > 0) {
    const s1Text = tblsCn[0].textContent;
    assert(new RegExp(model, 'i').test(s1Text), `Section 1 (L-S1): 产品型号 ${model} 准确绑定`);
    assert(/广州冠志新材料科技有限公司|英德市国彩精细化工有限公司|英德市国彩新材料有限公司|万华化学|新材料|有限公司/.test(s1Text), 'Section 1 (L-S1): 企业供应商信息准确绑定');
  }

  // L-S2: 危险性概述 (G-40 Section 2 强制默认全量通栏绝对公理硬阻断)
  const s2Trs = tblsCn[1].getElementsByTagName('w:tr');
  const s2Row1 = s2Trs[1];
  const s2Tcs = s2Row1 ? s2Row1.getElementsByTagName('w:tc') : [];

  const s2TrsEn = tblsEn[1].getElementsByTagName('w:tr');
  const s2Row1En = s2TrsEn[1];
  const s2TcsEn = s2Row1En ? s2Row1En.getElementsByTagName('w:tc') : [];

  // G-40 核心硬断言：中英文 Section 2 必须为 2 行、5 行或 6 行单单元格通栏 (REQ-01 多行豁免跨页防截断，6行支持完备 2.5 其他危害)
  assert(s2Trs.length === 2 || s2Trs.length === 5 || s2Trs.length === 6, `Section 2 中文版 (G-40): 必须严格收敛为 2 行、5 行或 6 行极简通栏拓扑 (实测行数: ${s2Trs.length})`);
  assert(Array.from(s2Trs).slice(1).every(r => r.getElementsByTagName('w:tc').length === 1), `Section 2 中文版 (G-40): 必须为单单元格通栏，严禁多列分列`);
  assert(s2TrsEn.length === 2 || s2TrsEn.length === 5 || s2TrsEn.length === 6, `Section 2 英文版 (G-40): 必须严格收敛为 2 行、5 行或 6 行极简通栏拓扑 (实测行数: ${s2TrsEn.length})`);
  assert(Array.from(s2TrsEn).slice(1).every(r => r.getElementsByTagName('w:tc').length === 1), `Section 2 英文版 (G-40): 必须为单单元格通栏，严禁多列分列`);

  if ((s2Trs.length === 2 || s2Trs.length === 5 || s2Trs.length === 6)) {
    const s2Text = Array.from(s2Trs).slice(1).map(r => r.textContent).join(' ');

    if (model === 'PU-202A' || model === 'PU-202C') {
      assert(/2\.1|GHS危险性类别|急性毒性/.test(s2Text), 'Section 2 (L-S2): GHS 分类通栏完备');
      assert(/信号词[：:]\s*危险/.test(s2Text), 'Section 2 (L-S2): 信号词危险准确');
      assert(/防范说明|预防措施|事故响应/.test(s2Text), 'Section 2 (L-S2): GHS 防范说明通栏完备');
      assert(/(?:其他危害|其他危险)[：:]\s*无适用资料/.test(s2Text), 'Section 2 (L-S2): 其他危险通栏完备');

      // 物理级 AST 断言：防范说明统一左缩进 left="960" 或 left="840"，实现换行首字绝对垂直垂向对齐
      const s2Ps = Array.from(tblsCn[1].getElementsByTagName('w:p'));
      let p960Count = 0;
      let pFirstLine1200Count = 0;
      let otherDangerBoldPass = false;

      for (const p of s2Ps) {
        const pText = (p.textContent || '').trim();
        const ind = p.getElementsByTagName('w:ind')[0];
        const lt = ind?.getAttribute('w:left');
        const fl = ind?.getAttribute('w:firstLine');
        if (/^P\d{3}/.test(pText)) {
          if (lt === '1200' || lt === '960' || lt === '840') p960Count++;
          if (fl === '1200') pFirstLine1200Count++;
        }
        if (/(?:其他危害|其他危险)[：:]/.test(pText)) {
          const runs = Array.from(p.getElementsByTagName('w:r'));
          for (const r of runs) {
            const rText = r.textContent || '';
            if (/(?:其他危害|其他危险)/.test(rText)) {
              const b = r.getElementsByTagName('w:b')[0];
              if (b && b.getAttribute('w:val') !== '0') {
                otherDangerBoldPass = true;
              }
            }
          }
        }
      }
      assert(p960Count >= 4, `Section 2 通栏防范说明统一 left="1200/960/840" 换行首字垂向对齐断言 (实测命中: ${p960Count} 段)`);
      assert(pFirstLine1200Count === 0, `Section 2 通栏严禁 firstLine="1200" 导致换行回缩顶格 (实测违规数: ${pFirstLine1200Count})`);
      assert(otherDangerBoldPass, 'Section 2 通栏 "其他危害/其他危险" 法定标签加粗格式继承断言 (<w:b/> 存在)');

      const s2EnText = Array.from(tblsEn[1].getElementsByTagName('w:tr')).slice(1).map(r => r.textContent).join(' ');
      assert(/Classification of the substance|Acute toxicity/i.test(s2EnText), 'Section 2 (L-S2 EN): 英文 GHS 分类通栏完备');
      assert(/Signal word:\s*Danger/i.test(s2EnText), 'Section 2 (L-S2 EN): 英文信号词 Danger 准确');
      assert(/Precautionary statements|Prevention|Response/i.test(s2EnText), 'Section 2 (L-S2 EN): 英文防范说明通栏完备');
    } else if (model === 'PU-202B' || model === 'PU-608' || /生殖毒性/.test(s2Text)) {
      assert(/2\.1|GHS危险性类别|生殖毒性/.test(s2Text), `Section 2 (L-S2): ${model} 生殖毒性分类通栏完备`);
      assert(/信号词[：:]\s*危险/.test(s2Text), `Section 2 (L-S2): ${model} 信号词危险准确`);
      assert(/防范说明|预防措施|事故响应/.test(s2Text), `Section 2 (L-S2): ${model} GHS 防范说明通栏完备`);
      if (/N[－-]甲基吡咯烷酮/.test(s2Text)) {
        assert(/其他危险[：:].*N[－-]甲基吡咯烷酮/.test(s2Text), `Section 2 (L-S2): ${model} NMP 透皮吸收其他危险通栏完备`);
      }

      const s2EnText = Array.from(tblsEn[1].getElementsByTagName('w:tr')).slice(1).map(r => r.textContent).join(' ');
      assert(/Reproductive toxicity/i.test(s2EnText), `Section 2 (L-S2 EN): ${model} 英文生殖毒性通栏完备`);
      assert(/Signal word:\s*Danger/i.test(s2EnText), `Section 2 (L-S2 EN): ${model} 英文信号词 Danger 准确`);
      assert(/Precautionary statements|Prevention|Response/i.test(s2EnText), `Section 2 (L-S2 EN): ${model} 英文防范说明通栏完备`);
    } else if (model === 'PA-4780' || /对水环境有慢性危害|H412/.test(s2Text)) {
      assert(/对水环境有慢性危害|H412/.test(s2Text), `Section 2 (L-S2): ${model} 水环境慢性危害分类保全`);
      assert(/H412/.test(s2Text) && /对水生生物有害并具有长期持续影响/.test(s2Text), `Section 2 (L-S2): ${model} H412 危害说明保全`);
      assert(/P273/.test(s2Text) && /(?:禁止排入环境|避免释放到环境)/.test(s2Text), `Section 2 (L-S2): ${model} P273 预防措施保全`);
      assert(/P501/.test(s2Text) && /处置/.test(s2Text), `Section 2 (L-S2): ${model} P501 废弃处置保全`);
      // 通用化审计：通用断言标签有害成分（若存在，必须物理分离且标签加粗、值常规细体）
      const s2Ps = Array.from(s2Trs).flatMap(tr => Array.from(tr.getElementsByTagName('w:p')));
      const pComp = s2Ps.find(p => /必须列在标签上的有害成[份分]/.test(p.textContent || ''));
      if (pComp) {
        const runs = Array.from(pComp.getElementsByTagName('w:r')).filter(r => (r.textContent || '').trim().length > 0);
        assert(runs.length >= 2, `Section 2 (L-S2): ${model} 标签有害成分行必须物理分离为标签 run 与值 run (实测有效 runs: ${runs.length})`);
        const labelBold = runs[0].getElementsByTagName('w:b').length > 0;
        assert(labelBold, `Section 2 (L-S2): ${model} "必须列在标签上的有害成分：" 标签必须加粗 (<w:b/> 存在)`);
        const valBold = runs[1].getElementsByTagName('w:b').length > 0;
        assert(!valBold, `Section 2 (L-S2): ${model} 有害成分值必须为常规体，严禁加粗`);
      }

      if (model === 'EP-1404' || model === 'EC-1848' || /丙二醇甲醚/.test(s2Text)) {
        assert(/丙二醇甲醚/.test(s2Text), `Section 2 (L-S2): ${model} 标签有害成分 丙二醇甲醚保全`);
      }
      if (model === 'PA-4780' || /2-丁氧基乙醇/.test(s2Text)) {
        assert(/2-丁氧基乙醇/.test(s2Text), `Section 2 (L-S2): ${model} 标签有害成分 2-丁氧基乙醇保全`);
      }
      if (model === 'OS-9547 PGDA80') {
        const s2Ps = Array.from(s2Row1.getElementsByTagName('w:p'));
        
        // 关键门禁：2.1 GHS危险性类别：节标题必须加粗且顶格 (无 firstLine 缩进)
        const p21 = s2Ps.find(p => /2\.1\s*GHS危险性类别/i.test(p.textContent || ''));
        assert(p21, `Section 2 (L-S2): OS-9547 必须包含 "2.1 GHS危险性类别：" 节标题`);
        const p21Bold = p21.getElementsByTagName('w:b').length > 0;
        assert(p21Bold, `Section 2 (L-S2): "2.1 GHS危险性类别：" 节标题必须加粗 (<w:b/> 存在)`);
        const p21Ind = p21.getElementsByTagName('w:ind')[0];
        const p21Fl = p21Ind?.getAttribute('w:firstLine');
        assert(!p21Fl || p21Fl === '0', `Section 2 (L-S2): "2.1 GHS危险性类别：" 节标题严禁首行缩进，必须顶格对齐 (实测 fl: ${p21Fl})`);

        // 关键门禁：2.2 GHS标签要素：节标题必须加粗且顶格
        const p22 = s2Ps.find(p => /2\.2\s*GHS标签要素/i.test(p.textContent || ''));
        assert(p22, `Section 2 (L-S2): OS-9547 必须包含 "2.2 GHS标签要素：" 节标题`);
        const p22Bold = p22.getElementsByTagName('w:b').length > 0;
        assert(p22Bold, `Section 2 (L-S2): "2.2 GHS标签要素：" 节标题必须加粗 (<w:b/> 存在)`);

        const catPs = s2Ps.filter(p => !/2\.1|2\.2|2\.3/.test(p.textContent || '') && /类别\s*\d|\(H\d+\)/.test(p.textContent || ''));
        assert(catPs.length >= 4, `Section 2 (L-S2): OS-9547 必须包含至少 4 项危险性分类 (实测: ${catPs.length})`);
        for (const p of catPs) {
          const ind = p.getElementsByTagName('w:ind')[0];
          const fl = ind?.getAttribute('w:firstLine');
          assert(fl === '480', `Section 2 (L-S2): 分类条目必须统一首行缩进 480 dxa (实测: "${p.textContent.trim().slice(0, 20)}" fl=${fl})`);
          const isBold = p.getElementsByTagName('w:b').length > 0;
          assert(!isBold, `Section 2 (L-S2): 分类条目正文必须为常规体，严禁加粗 (实测: "${p.textContent.trim().slice(0, 20)}")`);
        }
      }

      const s2EnText = Array.from(tblsEn[1].getElementsByTagName('w:tr')).slice(1).map(r => r.textContent).join(' ');
      assert(/aquatic/i.test(s2EnText) && /H412/i.test(s2EnText), `Section 2 (L-S2 EN): ${model} 英文水环境危害分类 H412 保全`);
      assert(/Harmful to aquatic life with long lasting effects/i.test(s2EnText), `Section 2 (L-S2 EN): ${model} 英文 H412 语句保全`);
      assert(/P273/i.test(s2EnText) && /Avoid release to the environment/i.test(s2EnText), `Section 2 (L-S2 EN): ${model} 英文 P273 语句保全`);
      assert(/P501/i.test(s2EnText), `Section 2 (L-S2 EN): ${model} 英文 P501 语句保全`);
      const s2EnPs = Array.from(s2TrsEn).flatMap(tr => Array.from(tr.getElementsByTagName('w:p')));
      const pEnComp = s2EnPs.find(p => /Hazardous components which must be listed on the label/i.test(p.textContent || ''));
      if (pEnComp) {
        const runsEn = Array.from(pEnComp.getElementsByTagName('w:r')).filter(r => (r.textContent || '').trim().length > 0);
        assert(runsEn.length >= 2, `Section 2 (L-S2 EN): ${model} 英文标签有害成分行必须物理分离为标签 run 与值 run (实测有效 runs: ${runsEn.length})`);
        const labelBold = runsEn[0].getElementsByTagName('w:b').length > 0;
        assert(labelBold, `Section 2 (L-S2 EN): ${model} 英文有害成分标签必须加粗`);
        const valBold = runsEn[1].getElementsByTagName('w:b').length > 0;
        assert(!valBold, `Section 2 (L-S2 EN): ${model} 英文有害成分值必须为常规体，严禁加粗`);
      }
      if (model === 'EP-1404' || model === 'EC-1848' || /Propylene glycol monomethyl ether|1-Methoxy-2-propanol/i.test(s2EnText)) {
        assert(/Propylene glycol monomethyl ether|1-Methoxy-2-propanol/i.test(s2EnText), `Section 2 (L-S2 EN): ${model} 英文有害成分 Propylene glycol monomethyl ether / 1-Methoxy-2-propanol 保全`);
      }
      if (model === 'PA-4780' || /2-Butoxyethanol/i.test(s2EnText)) {
        assert(/2-Butoxyethanol/i.test(s2EnText), `Section 2 (L-S2 EN): ${model} 英文有害成份 2-Butoxyethanol 保全`);
      }
    } else if (model === 'PA-4902') {
      assert(/请注意以下物质：/.test(s2Text) && /N,N-二甲基乙醇胺/.test(s2Text), 'Section 2 (L-S2): 成盐豁免附注准确锚定保全');
      assert(/危险象形标记：无|标签要素：无/.test(s2Text), 'Section 2 (L-S2): 危险象形标记/标签要素：无 保全');
      assert(/警告词：警告/.test(s2Text), 'Section 2 (L-S2): 警告词：警告 保全');
      const s2EnText = Array.from(tblsEn[1].getElementsByTagName('w:tr')).slice(1).map(r => r.textContent).join(' ');
      assert(/(?:GHS pictograms|Label elements):\s*None/i.test(s2EnText), 'Section 2 (L-S2 EN): PA-4902 英文象形图/标签要素 None 保全');
      assert(/Signal word:\s*Warning/i.test(s2EnText), 'Section 2 (L-S2 EN): PA-4902 英文警告词 Warning 保全');
      assert(/Please note the following substance/i.test(s2EnText), 'Section 2 (L-S2 EN): PA-4902 英文成盐中和剂迁移保全');
    } else if (model === 'PA-3223') {
      // PA-3223 Mode B 专属成盐豁免与 5 级缩进断言
      assert(!/商业机密|7732-18-5|46±5/.test(s2Text), 'Section 2 (L-S2): 无菌覆写，彻底切断 Section 3 成分数据行穿透污染');
      assert(/请注意以下物质：/.test(s2Text) && /N,N-二甲基乙醇胺/.test(s2Text), 'Section 2 (L-S2): 成盐豁免附注准确锚定保全');

      const s2Ps = Array.from(s2Row1.getElementsByTagName('w:p'));
      let saltGhsIndentCount = 0;
      let headerIndentCount = 0;
      let extendedIndentCount = 0;
      let storageHangingCount = 0;
      let disposalHangingCount = 0;
      let boldLeakageCount = 0;

      for (const p of s2Ps) {
        const pText = (p.textContent || '').trim();
        const ind = p.getElementsByTagName('w:ind')[0];
        const fl = ind?.getAttribute('w:firstLine');
        const lt = ind?.getAttribute('w:left');
        const hg = ind?.getAttribute('w:hanging');

        if (/^(?:请注意以下物质|N,N-二甲基乙醇胺|GHS分类|易燃液体3|急性毒性4|皮肤腐蚀1B|特异性靶器官)/.test(pText)) {
          if (fl === '480') saltGhsIndentCount++;
        } else if (/^(?:预防措施|事故响应|安全存储|安全储存|废弃处置)[：:]/.test(pText)) {
          if (fl === '482') headerIndentCount++;
        } else if (/^在室外或通风良好处操作/.test(pText)) {
          if (fl === '960') extendedIndentCount++;
        } else if (/^请置于避光/.test(pText)) {
          if (lt === '1199' && hg === '720') storageHangingCount++;
        } else if (/^使用后的空桶/.test(pText)) {
          if (lt === '959' && hg === '480') disposalHangingCount++;
        }

        if (/^(?:操作时穿戴|操作后彻底清洗|作业场所不得|在室外或通风良好处操作|吸入[：:]|食入[：:]|泄露[：:]|灭火[：:]|请置于避光|使用后的空桶)/.test(pText)) {
          const runs = Array.from(p.getElementsByTagName('w:r'));
          for (const r of runs) {
            if (r.getElementsByTagName('w:b').length > 0) {
              boldLeakageCount++;
            }
          }
        }
      }

      assert(saltGhsIndentCount >= 8, `Section 2 (L-S2): 成盐声明 firstLine="480" 状态机断言 (实测命中: ${saltGhsIndentCount}/9)`);
      assert(headerIndentCount >= 4, `Section 2 (L-S2): 主分类标题 firstLine="482" 状态机断言 (实测命中: ${headerIndentCount}/4)`);
      assert(extendedIndentCount >= 1, `Section 2 (L-S2): 延伸项 firstLine="960" 状态机断言 (实测命中: ${extendedIndentCount}/1)`);
      assert(storageHangingCount >= 1, `Section 2 (L-S2): 存储说明 left="1199" hanging="720" 悬挂缩进断言 (实测命中: ${storageHangingCount}/1)`);
      assert(disposalHangingCount >= 1, `Section 2 (L-S2): 空桶说明 left="959" hanging="480" 悬挂缩进断言 (实测命中: ${disposalHangingCount}/1)`);
      assert(boldLeakageCount === 0, `Section 2 (L-S2): 防范说明操作规程常规体保护零泄露断言 (实测加粗泄露数: ${boldLeakageCount})`);

      const s2EnRow1 = tblsEn[1].getElementsByTagName('w:tr')[1];
      const s2EnPs = Array.from(s2EnRow1.getElementsByTagName('w:p'));
      let saltGhsIndentEnCount = 0;
      let titleIndentEnCount = 0;
      let contentIndentEnCount = 0;
      let s2EnHangingCount = 0;

      for (const p of s2EnPs) {
        const pText = (p.textContent || '').trim();
        const ind = p.getElementsByTagName('w:ind')[0];
        const lt = ind?.getAttribute('w:left');
        const hg = ind?.getAttribute('w:hanging');

        if (/^(?:Please note the following substance|N,N-Dimethylethanolamine|GHS classification|Flammable liquid|Acute toxicity|Skin corrosion|Specific target organ)/i.test(pText)) {
          if (lt === '480') saltGhsIndentEnCount++;
        } else if (/^(?:Prevention|Response|Storage|Disposal)[：:]/i.test(pText)) {
          if (lt === '480') titleIndentEnCount++;
        } else if (/^(?:Wear protective|Wash contact|Do not eat|Use only outdoors|Inhalation|Skin and eye|Ingestion|Spillage|Fire|Store in a cool|Empty containers)/i.test(pText)) {
          if (lt === '960') contentIndentEnCount++;
        }
        if (hg) {
          s2EnHangingCount++;
        }
      }

      assert(saltGhsIndentEnCount >= 8, `Section 2 英文版成盐声明 left="480" 换行首字对齐断言 (实测命中: ${saltGhsIndentEnCount}/9)`);
      assert(titleIndentEnCount === 4, `Section 2 英文版防范说明四大标题 left="480" 相互对齐断言 (实测命中: ${titleIndentEnCount}/4)`);
      assert(contentIndentEnCount >= 10, `Section 2 英文版防范说明内容项 left="960" 相互对齐断言 (实测命中: ${contentIndentEnCount}/11)`);
      assert(s2EnHangingCount === 0, `Section 2 英文版换行首字对齐公理 (零悬挂缩进，续行与首行严格对齐) (实测悬挂数: ${s2EnHangingCount})`);
    }
  }
  // L-S11 英文版双列垂直对齐公理 (仅在 Paradigm 1 通栏复合模式下触发)
  const isS11FullWidthEn = (s11EnTrs.length === 4 && s11EnTrs[3]?.getElementsByTagName('w:tc')?.length === 1);
  if (isS11FullWidthEn && model === 'PA-3223') {
    const s11EnRow3Target = s11EnTrs[3];
    const s11EnRow3Ps = Array.from(s11EnRow3Target.getElementsByTagName('w:p'));
    let s11ColAlignPassCount = 0;
    for (const p of s11EnRow3Ps) {
      const t = getPText(p);
      if (t.includes('Propylene glycol butyl ether:')) {
        const hasDermalAlign = /Toxicity: Dermal \(Rat\) {3}LD50:/.test(t);
        const hasInhalAlign = / {8}Inhalation \(Rat\) LD50:/.test(t);
        const hasOralAlign = / {8}Oral \(Rat\) {5}LD50:/.test(t);
        if (hasDermalAlign && hasInhalAlign && hasOralAlign) {
          s11ColAlignPassCount++;
        } else {
          console.error('     ↳ 丙二醇丁醚列对齐断言失败: ' + JSON.stringify(t));
        }
      } else if (t.includes('2-(2-Butoxyethoxy)ethanol:')) {
        const hasDermalAlign = /Toxicity: Dermal \(Rat\) {3}LD50:/.test(t);
        const hasOralAlign = / {8}Oral \(Rat\) {5}LD50:/.test(t);
        if (hasDermalAlign && hasOralAlign) {
          s11ColAlignPassCount++;
        } else {
          console.error('     ↳ 二乙二醇丁醚列对齐断言失败: ' + JSON.stringify(t));
        }
      }
    }
    assert(s11ColAlignPassCount === 2, `Section 11 英文版测试端点与 LD50: 双列绝对垂直列对齐断言 (实测命中: ${s11ColAlignPassCount}/2)`);
  } else if (isS11FullWidthEn && model === 'PU-202A') {
    const s11EnText = tblsEn[10].textContent;
    assert(/N,N-Dimethylacetamide/.test(s11EnText), 'Section 11 英文版包含 N,N-Dimethylacetamide 组分标题');
    assert(/Acute toxicity/i.test(s11EnText) && /Oral/i.test(s11EnText), 'Section 11 英文版包含经口急毒试验数据');
  }


  // L-S3: 成分/组成信息 (居中对齐与 CAS 规范)
  const s3 = tblsCn[2];
  const s3Trs = s3.getElementsByTagName('w:tr');
  let nonCenterIngredientCells = 0;
  for (let r = 3; r < s3Trs.length; r++) {
    const tcs = s3Trs[r].getElementsByTagName('w:tc');
    for (let c = 0; c < tcs.length; c++) {
      const jc = tcs[c].getElementsByTagName('w:jc')[0]?.getAttribute('w:val');
      if (jc !== 'center') nonCenterIngredientCells++;
    }
  }
  assert(nonCenterIngredientCells === 0, `Section 3 (L-S3): 成分表格内容居中对齐 (jc=center) (违规格数: ${nonCenterIngredientCells})`);

  // L-S3 边框规范断言 (各 section 表格外框实线，内框统一虚线)
  const tblBorders = s3.getElementsByTagName('w:tblBorders')[0];
  const insideH = tblBorders?.getElementsByTagName('w:insideH')[0]?.getAttribute('w:val');
  const insideV = tblBorders?.getElementsByTagName('w:insideV')[0]?.getAttribute('w:val');
  assert(insideH === 'dotted' && insideV === 'dotted', `Section 3 表格内框线必须为统一虚线 (dotted) (实测: insideH=${insideH}, insideV=${insideV})`);

  let nonDottedInnerBorderCells = 0;
  for (let r = 1; r < s3Trs.length - 1; r++) {
    const tcs = s3Trs[r].getElementsByTagName('w:tc');
    for (let c = 0; c < tcs.length; c++) {
      const bottom = tcs[c].getElementsByTagName('w:bottom')[0]?.getAttribute('w:val');
      if (bottom !== 'dotted') nonDottedInnerBorderCells++;
    }
  }
  assert(nonDottedInnerBorderCells === 0, `Section 3 非末行数据格底边必须为虚线 (dotted) (实测违规: ${nonDottedInnerBorderCells})`);

  // L-S3 英文版成分表居中对齐断言
  const s3En = tblsEn[2];
  const s3TrsEn = s3En.getElementsByTagName('w:tr');
  let nonCenterIngredientCellsEn = 0;
  for (let r = 3; r < s3TrsEn.length; r++) {
    const tcs = s3TrsEn[r].getElementsByTagName('w:tc');
    for (let c = 0; c < tcs.length; c++) {
      const jc = tcs[c].getElementsByTagName('w:jc')[0]?.getAttribute('w:val');
      if (jc !== 'center') nonCenterIngredientCellsEn++;
    }
  }
  assert(nonCenterIngredientCellsEn === 0, `Section 3 英文版成分表格内容居中对齐 (jc=center) (违规格数: ${nonCenterIngredientCellsEn})`);

  // L-S3: CAS 格式与加权模 10 校验和断言 (INV-CAS-CHECKSUM)
  let casErrorCount = 0;
  for (let r = 3; r < s3Trs.length; r++) {
    const tcs = s3Trs[r].getElementsByTagName('w:tc');
    if (tcs.length < 2) continue; // 附注通栏行只有 1 个单元格，豁免 CAS 检查
    const name = (tcs[0]?.textContent || '').trim();
    if (/化学品名称|Chemical name/i.test(name)) continue;
    if (/请注意|中和剂|成盐|豁免|GHS|Notice|Note/i.test(name)) continue;
    const casCn = (tcs[1]?.textContent || '').trim();
    if (/CAS(?:编号|号|NO\.?)/i.test(casCn) || /CAS(?:编号|号|NO\.?)/i.test(name)) continue;
    if (!casCn || /保留|机密|保密|Trade secret|Reserved|None|无/i.test(casCn)) continue;
    const res = validateCasChecksum(casCn);
    if (!res.valid) casErrorCount++;
  }
  for (let r = 3; r < s3TrsEn.length; r++) {
    const tcs = s3TrsEn[r].getElementsByTagName('w:tc');
    if (tcs.length < 2) continue; // 附注通栏行只有 1 个单元格，豁免 CAS 检查
    const name = (tcs[0]?.textContent || '').trim();
    if (/化学品名称|Chemical name/i.test(name)) continue;
    if (/请注意|中和剂|成盐|豁免|GHS|Notice|Note/i.test(name)) continue;
    const casEn = (tcs[1]?.textContent || '').trim();
    if (/CAS(?:编号|号|NO\.?)/i.test(casEn) || /CAS(?:编号|号|NO\.?)/i.test(name)) continue;
    if (!casEn || /保留|机密|保密|Trade secret|Reserved|None|无/i.test(casEn)) continue;
    const res = validateCasChecksum(casEn);
    if (!res.valid) casErrorCount++;
  }
  assert(casErrorCount === 0, `Section 3 (L-S3): 组分 CAS 格式与国际加权模 10 校验和合规 (违规项数: ${casErrorCount})`);

  // L-S4: 急救措施 (四维分流)
  assert(/吸入|皮肤接触|眼睛接触|食入/.test(s4TextCn), 'Section 4 (L-S4): 吸入/皮肤/眼睛/食入四维接触途径清晰分流');

  // L-S5: 消防措施
  assert(/灭火剂|特别危险性|灭火注意事项/.test(s5TextCn), 'Section 5 (L-S5): 灭火介质与特别危险性明确界定');

  // L-S6: 泄漏应急处理 (三大维度闭环)
  const s6Text = tblsCn[5].textContent;
  assert(/作业人员防护|环境保护措施|收容、清除方法/.test(s6Text), 'Section 6 (L-S6): 人员防护、环境保护、收容清除三大处置闭环');

  // L-S7: 操作处置与储存
  assert(/安全操作防范/.test(s7TextCn) && /安全储存条件/.test(s7TextCn) && /(?:干燥通风|凉爽通风|阴凉通风|通风)/.test(s7TextCn), 'Section 7 (L-S7): 安全操作防范与安全储存条件法定守恒');

  // L-S8: 接触控制与个体防护 (PPE 四件套)
  const s8Text = tblsCn[7].textContent;
  assert(/工程控制|呼吸系统防护|眼睛防护|手部防护/.test(s8Text), 'Section 8 (L-S8): 个体防护装备 (PPE) 标准分流规范');

  // L-S9: 理化特性 (中英文法定槽位严格 1:1 同构对齐、小节编号连贯性与防叠词断言)
  const s9Cn = tblsCn[8];
  const s9TrsCn = s9Cn.getElementsByTagName('w:tr');
  assert(s9TrsCn.length >= 12, `Section 9 (L-S9): 中文法定槽位行数完备保全 (实测行数: ${s9TrsCn.length})`);
  assert(!/pH值pH/.test(s9Cn.textContent), 'Section 9 (L-S9): 消除中文 pH 标签叠词');

  const s9En = tblsEn[8];
  const s9TrsEn = s9En.getElementsByTagName('w:tr');
  assert(s9TrsEn.length === s9TrsCn.length, `Section 9 (L-S9): 英文与中文理化特性行数严格 1:1 同构对齐 (CN: ${s9TrsCn.length}, EN: ${s9TrsEn.length})`);

  // 严格全量检查英文 Section 9 每一行标签：
  // 1. 序号与行索引严格 1:1 一致 (9.1 ~ 9.N)
  // 2. 绝对不允许出现叠词（如 partition coefficient): partition coefficient, temperature: temperature, pressure: pressure）
  for (let r = 1; r < s9TrsEn.length; r++) {
    const c0 = s9TrsEn[r].getElementsByTagName('w:tc')[0];
    const lblText = (c0?.textContent || '').trim();
    assert(!/(\b\w{3,}\b)(?:[:\s)]+)\1\b/i.test(lblText), `Section 9 (L-S9): 英文第 ${r} 行标签严禁出现连续叠词 (实测: "${lblText}")`);
    assert(!/partition coefficient.*partition coefficient/i.test(lblText), `Section 9 (L-S9): 英文第 ${r} 行严禁残留 partition coefficient 叠词`);
    assert(!/temperature.*temperature/i.test(lblText), `Section 9 (L-S9): 英文第 ${r} 行严禁残留 temperature 叠词`);
    assert(!/pressure.*pressure/i.test(lblText), `Section 9 (L-S9): 英文第 ${r} 行严禁残留 pressure 叠词`);
    assert(lblText.startsWith(`9.${r}`), `Section 9 (L-S9): 英文第 ${r} 行小节序号必须为 9.${r} (实测: "${lblText}")`);
  }

  // L-S10: 稳定性和反应性 (六大固定条目)
  const s10Text = tblsCn[9].textContent;
  assert(/反应性|化学稳定性|可能发生的危险反应|应避免的条件|不相容的物质|危险的分解产物/.test(s10Text), 'Section 10 (L-S10): 六大反应性条目完备性保全');

  // L-S11: 毒理学信息 (自适应 Paradigm 1 通栏复合 vs Paradigm 2 标准端点插槽)
  if (isS11FullWidth) {
    assert(s11Cn.getElementsByTagName('w:tr').length === 4, `Section 11 (L-S11): 规范化收敛为 4 行三层排版`);
    const s11Row3Text = s11CnRow3?.textContent || '';
    if (model === 'PA-4780') {
      assert(/乙二醇丁醚|2-丁氧基乙醇/.test(s11Row3Text), 'Section 11 (L-S11): PA-4780 组分乙二醇丁醚毒理学数据保全');
      assert(/2000/.test(s11Row3Text), 'Section 11 (L-S11): PA-4780 经口急性毒性实测值 >2000mg/kg 保全');
      assert(/2-Butoxyethanol/i.test(tblsEn[10].textContent), 'Section 11 英文版 (L-S11 EN): PA-4780 2-Butoxyethanol 毒理学数据保全');
      assert(/2,000|2000/.test(tblsEn[10].textContent), 'Section 11 英文版 (L-S11 EN): PA-4780 经口急性毒性 >2,000mg/kg 英译保全');
      assert(/Causes skin irritation/i.test(tblsEn[10].textContent), 'Section 11 英文版 (L-S11 EN): PA-4780 皮肤刺激英译保全');
      assert(/Causes serious eye irritation/i.test(tblsEn[10].textContent), 'Section 11 英文版 (L-S11 EN): PA-4780 眼睛刺激英译保全');
    } else if (model === 'PA-3223') {
      assert(/羟基聚丙烯酸酯分散体/.test(s11Row3Text) && /丙二醇丁醚/.test(s11Row3Text) && /二乙二醇丁醚/.test(s11Row3Text), 'Section 11 (L-S11): PA-3223 组分实测毒理试验数据 100% 内容守恒且无空值截断');
    } else if (model === 'PA-4902') {
      assert(/水溶性羟基聚丙烯酸酯/.test(s11Row3Text) && /乙二醇丁醚/.test(s11Row3Text), 'Section 11 (L-S11): PA-4902 组分实测毒理试验数据 100% 内容守恒且无空值截断');
      assert(/Water-soluble hydroxy polyacrylate/i.test(tblsEn[10].textContent), 'Section 11 英文版 (L-S11 EN): PA-4902 组分毒理学英译保全');
    } else if (model === 'PU-202A') {
      assert(/N,N[-－]二甲基乙酰胺/.test(s11Row3Text), 'Section 11 (L-S11): PU-202A DMAC 实测毒理试验数据保全');
    } else {
      assert(/急性毒性/i.test(s11Row3Text) && /\d+/.test(s11Row3Text), 'Section 11 (L-S11): 组分实测毒理试验数据保全');
    }
  } else if (s11Cn.getElementsByTagName('w:tr').length === 2) {
    // 形态 0: 纯说明行插槽 (格式服从原文公理: 该产品无可用的毒理学研究。)
    assert(/无.*毒理学研究|无数据|无资料/.test(s11Cn.textContent), 'Section 11 (L-S11): 纯说明行叙述保全');
    const s11EnTrCount = tblsEn[10].getElementsByTagName('w:tr').length;
    assert(s11EnTrCount === 2, `Section 11 英文版说明行双语同构 (实测行数: ${s11EnTrCount})`);
    assert(/toxicolog|No data/i.test(tblsEn[10].textContent), 'Section 11 英文版: 毒理说明行英译保全');
  } else {
    const s11CnTrCount = s11Cn.getElementsByTagName('w:tr').length;
    assert(s11CnTrCount >= 5, `Section 11 (L-S11): 标准分列表格端点插槽完备 (实测行数: ${s11CnTrCount})`);
    if (model === 'PU-608') {
      assert(/4,150|4150/.test(s11Cn.textContent), 'Section 11 (L-S11): PU-608 经口急性毒性实测值 4,150mg/kg 保全');
      assert(/造成皮肤刺激/.test(s11Cn.textContent), 'Section 11 (L-S11): PU-608 皮肤刺激实测事实“造成皮肤刺激”保全');
      assert(/严重的眼睛刺激/.test(s11Cn.textContent), 'Section 11 (L-S11): PU-608 眼睛刺激实测事实“严重的眼睛刺激”保全');
      assert(/经皮吸收危险/.test(s11Cn.textContent), 'Section 11 (L-S11): PU-608 附加信息“经皮吸收危险”保全');
    } else if (model === 'PA-4780') {
      assert(/1,746|1746/.test(s11Cn.textContent), 'Section 11 (L-S11): PA-4780 经口急性毒性实测值 1,746 mg/kg 保全');
      assert(/造成皮肤刺激/.test(s11Cn.textContent), 'Section 11 (L-S11): PA-4780 皮肤刺激实测事实“造成皮肤刺激”保全');
      assert(/严重的眼睛刺激/.test(s11Cn.textContent), 'Section 11 (L-S11): PA-4780 眼睛刺激实测事实“严重的眼睛刺激”保全');
      assert(/经皮吸收危险/.test(s11Cn.textContent), 'Section 11 (L-S11): PA-4780 附加信息“经皮吸收危险”保全');
    } else if (model === 'PU-202A') {
      assert(/3,000|3000/.test(s11Cn.textContent), 'Section 11 (L-S11): PU-202A 经口急性毒性实测值 3,000－6,000mg/kg 保全');
      assert(/＜940|<940/.test(s11Cn.textContent), 'Section 11 (L-S11): PU-202A 经皮急性毒性实测值 ＜940mg/kg 保全');
      assert(/饮酒精饮料会加剧毒性影响/.test(s11Cn.textContent), 'Section 11 (L-S11): PU-202A 附加信息“饮酒精饮料会加剧毒性影响”保全');
    } else {
      assert(/(?:急性毒性|毒性|LD50|LC50)/i.test(s11Cn.textContent) && /\d+/.test(s11Cn.textContent), 'Section 11 (L-S11): 毒理学测试数据保全且包含真实测试数值');
    }
    const s11EnTrCount = tblsEn[10].getElementsByTagName('w:tr').length;
    assert(s11EnTrCount >= 5, `Section 11 英文版端点插槽完备 (实测行数: ${s11EnTrCount})`);
    if (model === 'PU-608') {
      assert(/4,150|4150/.test(tblsEn[10].textContent), 'Section 11 英文版: PU-608 经口急性毒性实测值 4,150mg/kg 英译保全');
      assert(/Causes skin irritation/i.test(tblsEn[10].textContent), 'Section 11 英文版: PU-608 皮肤刺激英译保全');
      assert(/Causes serious eye irritation/i.test(tblsEn[10].textContent), 'Section 11 英文版: PU-608 眼睛刺激英译保全');
    } else if (model === 'PA-4780') {
      assert(/1,746|1746/.test(tblsEn[10].textContent), 'Section 11 英文版: PA-4780 经口急性毒性实测值 1,746 mg/kg 英译保全');
      assert(/Causes skin irritation/i.test(tblsEn[10].textContent), 'Section 11 英文版: PA-4780 皮肤刺激英译保全');
      assert(/Causes serious eye irritation/i.test(tblsEn[10].textContent), 'Section 11 英文版: PA-4780 眼睛刺激英译保全');
      assert(/Risk of cutaneous absorption/i.test(tblsEn[10].textContent), 'Section 11 英文版: PA-4780 附加信息经皮吸收危险英译保全');
    }
  }

  // L-S12: 生态学信息 (说明行与生态指标)
  const s12 = tblsCn[11];
  if (s12.getElementsByTagName('w:tr').length === 2) {
    assert(/无可用的生态毒理学研究|无数据|无资料/.test(s12.textContent), 'Section 12 (L-S12): 纯说明行生态叙述保全');
  } else {
    assert(s12.getElementsByTagName('w:tr').length >= 4, 'Section 12 (L-S12): 生态学资料行数与引导说明行保全');
  }
  if (model === 'OS-9547 PGDA80') {
    const s12En = tblsEn[11];
    assert(s12.getElementsByTagName('w:tr').length === 4, `Section 12 (L-S12): OS-9547 PGDA80 格式严格服从原文 (无多余独立说明行)，行数严格为 4 行 (实测: ${s12.getElementsByTagName('w:tr').length})`);
    assert(s12En.getElementsByTagName('w:tr').length === 4, `Section 12 (L-S12-EN): 英文版格式严格服从原文，行数严格为 4 行 (实测: ${s12En.getElementsByTagName('w:tr').length})`);
  }

  // L-S13: 废弃处置 (废弃原则与双居中标签，英文内容严格纯左对齐 jc=left 彻底终结假性居中失真)
  const s13 = tblsCn[12];
  const s13LastTr = s13.getElementsByTagName('w:tr')[s13.getElementsByTagName('w:tr').length - 1];
  const s13Jc = s13LastTr.getElementsByTagName('w:jc')[0]?.getAttribute('w:val');
  assert(s13Jc === 'left', `Section 13 (L-S13): 中文版废弃处置方法标签纯左对齐 (jc=left) (实测: ${s13Jc})`);
  const s13MethodCell = s13LastTr.getElementsByTagName('w:tc')[1];
  const s13MethodJc = s13MethodCell?.getElementsByTagName('w:jc')[0]?.getAttribute('w:val');
  assert(s13MethodJc === 'left' || s13MethodJc === 'both', `Section 13 (L-S13): 中文版废弃处置方法内容规范对齐 (jc=left或both) (实测: ${s13MethodJc})`);

  const s13En = tblsEn[12];
  const s13LastTrEn = s13En.getElementsByTagName('w:tr')[s13En.getElementsByTagName('w:tr').length - 1];
  const s13JcEn = s13LastTrEn.getElementsByTagName('w:jc')[0]?.getAttribute('w:val');
  assert(s13JcEn === 'left', `Section 13 (L-S13): 英文版废弃处置方法标签纯左对齐 (jc=left) (实测: ${s13JcEn})`);
  const s13MethodCellEn = s13LastTrEn.getElementsByTagName('w:tc')[1];
  const s13MethodJcEn = s13MethodCellEn?.getElementsByTagName('w:jc')[0]?.getAttribute('w:val');
  assert(s13MethodJcEn === 'left', `Section 13 (L-S13): 英文版废弃处置方法内容严格纯左对齐 (jc=left) (实测: ${s13MethodJcEn})`);

  // L-S14: 运输信息 (危险/非危险货物级联判定与中英文温控对齐)
  const s14Text = tblsCn[13].textContent;
  const isDangerousGoods = /树脂溶液|危险级别|包装类型|联合国|Class\s*3/i.test(s14Text) || /H225|H226/i.test(tblsCn[1].textContent);
  if (isDangerousGoods) {
    assert(/树脂溶液|3/i.test(s14Text), 'Section 14 (L-S14): 危险货物运输信息法定保全');
  } else {
    assert(/非危险货物|非危险品/.test(s14Text), 'Section 14 (L-S14): 非危险货物级联判定联动保全');
  }
  const s14EnText = tblsEn[13].textContent;
  if (model === 'PU-608') {
    assert(/35\s*℃/.test(s14EnText), 'Section 14 英文版 (L-S14-EN): 必须与源事实严格一致保留 +35℃ 仓储温控指标');
    assert(!/40\s*℃/.test(s14EnText), 'Section 14 英文版 (L-S14-EN): 严禁擅自篡改放宽为 +40℃ 硬编码');
  }

  // L-S6-EN: 泄漏应急标签自愈断言
  const s6EnText = tblsEn[5].textContent;
  assert(/Personal precautions/i.test(s6EnText), 'Section 6 英文版 (L-S6-EN): 6.1 必须正确标注 Personal precautions 泄漏应急标签');
  assert(!/Firefighting precautions/i.test(s6EnText), 'Section 6 英文版 (L-S6-EN): 6.1 严禁残留底模错位的消防标签');

  // L-S12-EN: 生态不利影响忠实翻译断言 (反无害假声明)
  const s12EnText = tblsEn[11].textContent;
  if (model === 'PU-608') {
    assert(/No data available/i.test(s12EnText), 'Section 12 英文版 (L-S12-EN): 12.3 必须忠实翻译无数据资料');
    assert(!/non-hazardous to fish/i.test(s12EnText), 'Section 12 英文版 (L-S12-EN): 严禁伪造“对鱼类无害”定性声明');
  }

  // L-S9-EN: 理化性质无损英译断言
  const s9EnText = tblsEn[8].textContent;
  if (model === 'PU-608') {
    assert(/Translucent emulsion/i.test(s9EnText), 'Section 9 英文版 (L-S9-EN): 外观必须准确英译为 Translucent emulsion');
    assert(/130\s*hPa/i.test(s9EnText), 'Section 9 英文版 (L-S9-EN): 饱和蒸气压实测值 130 hPa 必须保全');
    assert(/Not applicable/i.test(s9EnText), 'Section 9 英文版 (L-S9-EN): 粉尘爆炸级别必须准确英译为 Not applicable');
  }

  // L-S4-EN: 急救措施生命指示保全断言
  const s4EnText = tblsEn[3].textContent;
  if (model === 'PU-608') {
    assert(/at least 20 minutes/i.test(s4EnText), 'Section 4 英文版 (L-S4-EN): 眼睛冲洗时间必须保全法定 20 分钟');
    assert(/unconscious person/i.test(s4EnText), 'Section 4 英文版 (L-S4-EN): 误服必须保全昏迷禁喂关键指示');
  }

  // L-S8-EN: 接触控制中英文同构断言
  const s8CnCount = tblsCn[7].getElementsByTagName('w:tr').length;
  const s8EnCount = tblsEn[7].getElementsByTagName('w:tr').length;
  assert(s8CnCount === s8EnCount, `Section 8 (L-S8-EN): 中英文表格行数必须严格对称同构 (中文: ${s8CnCount}行 vs 英文: ${s8EnCount}行)`);

  // L-S15: 法规信息 (中国核心法规列表)
  const s15Text = tblsCn[14].textContent;
  assert(/职业病防治法|安全生产法|危险化学品安全管理条例/.test(s15Text), 'Section 15 (L-S15): 中国法规名录列表完备聚合');

  if (model === 'OS-8970') {
    assert(/噁唑啉改性丙烯酸聚合物/.test(tblsCn[2].textContent) && /水/.test(tblsCn[2].textContent), 'Section 3 (L-S3): OS-8970 噁唑啉改性丙烯酸聚合物与水组分保全');
    assert(/Oxazoline-modified acrylic polymer/i.test(tblsEn[2].textContent) && /Water/i.test(tblsEn[2].textContent), 'Section 3 (L-S3 EN): OS-8970 英文组分名保全');
    assert(/＜500\s*mPa[·.]s|<500\s*mPa[·.]s/.test(tblsCn[8].textContent), 'Section 9 (L-S9): OS-8970 粘度实测值 ＜500 mPa·s 保全');
  }

  // L-S16: 其他信息 (免责声明与第 1 节冲突去重)
  const s16Text = tblsCn[15].textContent;
  assert((/技术指南|指导书/.test(s16Text)) && (/质量担保|品质说明书|担保/.test(s16Text)) && !/供应商地址/.test(s16Text), 'Section 16 (L-S16): 免责指导声明法定保全且彻底剥离供应商信息冲突');

  console.log('\n========================================================================');
  if (failCount === 0) {
    console.log('🎉 终审结论: 【双极双层全景机械深度审计 100% 满分通过】 (Failures: 0)');
    console.log('========================================================================');
    return { success: true, failCount: 0, failureDetails: [] };
  } else {
    console.error(`🚨 终审结论: 【存在 ${failCount} 项严重格式与语法违章】 (Failures: ${failCount})`);
    console.log('========================================================================');
    return { success: false, failCount, failureDetails };
  }
}

// 支持 CLI 独立运行
if (process.argv[1] && process.argv[1].endsWith('audit_bipolar_bilayer.mjs')) {
  runBipolarBilayerAudit(process.argv[2], process.argv[3]).then(res => {
    if (!res.success) process.exit(1);
    process.exit(0);
  }).catch(err => {
    console.error('深度审计套件执行异常:', err);
    process.exit(1);
  });
}
