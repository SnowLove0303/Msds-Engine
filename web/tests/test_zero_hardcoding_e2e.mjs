import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { JSDOM } from 'jsdom';
import { recognizeTemplateTopology, buildTemplateProfile } from '../src/template-topology-recognizer.js';
import { compileTopologyOps } from '../src/topology-matcher.js';
import { createWorkSession, saveSession, applyAdaptiveRuler, writeCellValueToSession, applyRoleStylePrototype, inspectTemplateSchema, registerL1ConfigProvider } from '../src/template-editor.js';
import { applyGlobalTypographyProjection } from '../src/universal-editor-primitives.js';
import { auditSourceContextCoverage, auditDocxFilesWithTopology, auditTopologyParameterConformance } from '../src/universal-mechanical-audit.js';
import { SYSTEM_VISION_CORE } from '../src/system-vision.js';

registerL1ConfigProvider({ getValidTempTopologyCache: () => null, saveTempTopologyCache: () => {} });

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.DOMParser = dom.window.DOMParser;
globalThis.XMLSerializer = dom.window.XMLSerializer;

async function buildCustom6SectionTemplateDocx(filePath) {
  const zip = new JSZip();
  const makeCell = (text, w = 4500, indentDxa = 360) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr><w:p><w:pPr><w:ind w:left="${indentDxa}" w:hanging="${indentDxa}"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Calibri"/><w:sz w:val="20"/></w:rPr><w:t>${text}</w:t></w:r></w:p></w:tc>`;
  const makeRow = (cells) => `<w:tr>${cells.join('')}</w:tr>`;
  const makeTbl = (rows) => `<w:tbl><w:tblPr><w:tblBorders><w:top w:val="single"/><w:bottom w:val="single"/></w:tblBorders></w:tblPr>${rows.join('')}</w:tbl>`;

  const tbl1 = makeTbl([makeRow([makeCell('1. Product Info', 9000, 0)]), makeRow([makeCell('1.1 Product name:', 4500, 360), makeCell('', 4500, 0)])]);
  const tbl2 = makeTbl([makeRow([makeCell('2. Composition', 9000, 0)]), makeRow([makeCell('Component', 3000, 0), makeCell('CAS', 3000, 0), makeCell('%', 3000, 0)]), makeRow([makeCell('', 3000, 0), makeCell('', 3000, 0), makeCell('', 3000, 0)])]);
  const tbl3 = makeTbl([makeRow([makeCell('3. First Aid', 9000, 0)]), makeRow([makeCell('3.1.1.1 Inhalation:', 4500, 720), makeCell('', 4500, 0)])]);
  const tbl4 = makeTbl([makeRow([makeCell('4. Custom Outline Section', 9000, 0)]), makeRow([makeCell('Placeholder outline', 9000, 360)])]);
  const tbl5 = makeTbl([makeRow([makeCell('5. Storage', 9000, 0)]), makeRow([makeCell('5.1 Conditions:', 4500, 360), makeCell('', 4500, 0)])]);
  const tbl6 = makeTbl([makeRow([makeCell('6. Other', 9000, 0)]), makeRow([makeCell('6.1 Note:', 4500, 360), makeCell('', 4500, 0)])]);

  const docXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    ${tbl1}${tbl2}${tbl3}${tbl4}${tbl5}${tbl6}
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:bottom="1440" w:left="1440" w:right="1440"/></w:sectPr>
  </w:body>
</w:document>`;
  zip.file('word/document.xml', docXml);
  const buf = await zip.generateAsync({ type: 'nodebuffer' });
  fs.writeFileSync(filePath, buf);
  return buf;
}

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-zero-hc-'));
try {
  // 1. 验证愿景核心文案包含“拓扑即参数”，且 template-topology-recognizer.js 零内容硬编码
  assert.ok(SYSTEM_VISION_CORE.universalityPrinciples.some(p => p.includes('拓扑即参数')));
  const recognizerSrc = fs.readFileSync(new URL('../src/template-topology-recognizer.js', import.meta.url), 'utf8');
  assert.ok(!recognizerSrc.includes('SEMANTIC_KEY_MAP'), '拓扑识别层严禁包含模板内容词典 SEMANTIC_KEY_MAP');
  assert.ok(!recognizerSrc.includes('STANDARD_TEMPLATES'), '拓扑识别层严禁写死 STANDARD_TEMPLATES');
  assert.ok(!/冠志|国彩/.test(recognizerSrc), '拓扑识别层严禁包含任何特定企业用户数据');

  // 2. 构建完全异构的 6 章节模板 (Calibri 10pt, 360/720 dxa, 第 4 节为通栏大纲)
  const tplPath = path.join(tmpDir, 'custom_6sec_EN.docx');
  await buildCustom6SectionTemplateDocx(tplPath);

  const blueprint = await recognizeTemplateTopology(tplPath, { templateKey: 'CUSTOM_6' });
  const profile = buildTemplateProfile(blueprint);
  assert.equal(profile.sectionsCount, 6);
  assert.equal(profile.sections[3].layoutType, 'FULL_WIDTH_OUTLINE', '第 4 节应被动态识别为通栏大纲');
  assert.equal(profile.typographyProfile.fontFamily, 'Calibri');
  assert.equal(profile.typographyProfile.valueFontSize, '20');
  assert.equal(profile.typographyProfile.tabStops.tierA, 360);
  assert.equal(profile.typographyProfile.tabStops.tier2, 360);
  assert.equal(profile.typographyProfile.tabStops.tier4, 720);
  console.log('✅ PASS: 拓扑识别成功从异构模板提取 6 章节、Calibri 10pt 与 360/720 dxa 参数');

  // 3. 参数化编辑器按提取出的 profile 与 stylePrototypes 复用渲染
  const session = await createWorkSession({ templateKey: tplPath, workingDir: tmpDir, modelCode: 'ACME-6' });
  session.templateProfile = {
    ...session.templateProfile,
    typographyProfile: profile.typographyProfile,
    stylePrototypes: profile.stylePrototypes
  };
  writeCellValueToSession(session, { sectionNumber: 1, rowIndex: 1, cellIndex: 1, text: 'ACME-6' });
  const protoApplied = applyRoleStylePrototype(session, { sectionNumber: 1, rowIndex: 1, cellIndex: 1, role: 'VALUE' });
  assert.equal(protoApplied.applied, true, '编辑器应成功复用模板提取的 VALUE 样式原型');
  applyAdaptiveRuler(session, 1);
  applyAdaptiveRuler(session, 3);
  applyGlobalTypographyProjection(session.engine, true, profile.typographyProfile);

  const outFile = 'ACME-6 msds_EN Acme.docx';
  const outPath = path.join(tmpDir, outFile);
  await saveSession(session, outPath);

  // 验证标尺确实使用了模板提取的 360 / 720 dxa，而非写死的 420 / 560 dxa
  const outZip = await JSZip.loadAsync(fs.readFileSync(outPath));
  const outXml = await outZip.file('word/document.xml').async('string');
  assert.ok(outXml.includes('w:left="360"'), '应继承模板 360 dxa');
  assert.ok(outXml.includes('w:left="720"'), '多位数序号应升级为模板 720 dxa');
  assert.ok(!outXml.includes('w:left="420"'), '严禁强行注入硬编码的 420 dxa');
  console.log('✅ PASS: 编辑器完全按 Template Profile (360/720 dxa) 参数化渲染');

  // 4. 参数化审计：6 章节 + 单份自定义 DOCX 交付物 -> 全部通过，不锁死 8 格式或 16 节
  const mockCtx1 = { sections: { 1: {}, 2: {}, 3: {}, 4: {}, 5: {}, 6: {} } };
  const p1 = auditSourceContextCoverage({ sourcePath: tplPath, context1: mockCtx1, templateProfile: profile });
  assert.equal(p1.ok, true, `Source/Context1 覆盖审计应通过: ${JSON.stringify(p1.findings)}`);

  const p5 = await auditDocxFilesWithTopology({
    docxPaths: [outPath],
    targetTopology: profile
  });
  assert.equal(p5.length, 1);
  assert.equal(p5[0].topologySections, 6);
  const missingSec = p5[0].findings.filter(f => f.ruleId === 'TOPO_SECTION_MISSING' || f.ruleId === 'DOCX_FILE_MISSING');
  assert.equal(missingSec.length, 0, '自定义单交付物不应触发 8 格式或 16 节缺失报错');
  console.log('✅ PASS: 参数化机械审计支持 6 章节与自定义单交付物');
  // 5. 不标准/混杂模板测试：styles.xml docDefaults + 外部段落标题 + 4列交错KV + 众数选举 + 页眉页脚纯结构插槽
  {
    const messyZip = new JSZip();
    messyZip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Georgia" w:eastAsia="Georgia"/><w:sz w:val="22"/></w:rPr></w:rPrDefault></w:docDefaults>
</w:styles>`);
    messyZip.file('word/header1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:t>Acme Header</w:t></w:r></w:p></w:hdr>`);
    messyZip.file('word/footer1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:fldSimple w:instr="PAGE"/></w:p></w:ftr>`);
    const mkTc = (txt, bold, sz, ind) => `<w:tc><w:tcPr><w:tcW w:w="2250" w:type="dxa"/></w:tcPr><w:p><w:pPr>${ind ? `<w:ind w:left="${ind}" w:hanging="${ind}"/>` : ''}</w:pPr><w:r><w:rPr>${bold ? '<w:b/>' : ''}${sz ? `<w:sz w:val="${sz}"/>` : ''}</w:rPr><w:t>${txt}</w:t></w:r></w:p></w:tc>`;
    messyZip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:rPr><w:b/></w:rPr><w:t>1. External Heading</w:t></w:r></w:p>
    <w:tbl>
      <w:tr>${mkTc('A:', true, null, 300)}${mkTc('v1', false, null, 0)}${mkTc('B:', true, null, 300)}${mkTc('v2', false, null, 0)}</w:tr>
      <w:tr>${mkTc('C:', true, null, 300)}${mkTc('v3', false, '28', 0)}${mkTc('D:', true, null, 600)}${mkTc('v4', false, null, 0)}</w:tr>
    </w:tbl>
    <w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>
  </w:body>
</w:document>`);
    const messyBuf = await messyZip.generateAsync({ type: 'nodebuffer' });
    const messyBp = await recognizeTemplateTopology(messyBuf, { templateKey: 'MESSY_TPL' });
    assert.equal(messyBp.sectionsCount, 1);
    assert.equal(messyBp.sections[0].hasExternalTitle, true, '应识别表外段落标题');
    assert.equal(messyBp.docDefaults.font, 'Georgia', '应从 styles.xml 读取 docDefaults 字体');
    assert.equal(messyBp.stylePrototypes.VALUE.sz, '22', '不标准模板 VALUE 字号应按众数选举为 22 (3次 vs 1次 28)');
    assert.deepEqual(messyBp.typographyProfile.tiers, [300, 600], '应按实测缩进提取 tiers=[300, 600]');
    assert.equal(messyBp.headerFooterTopology.headers[0].slots[0].align, 'right');
    assert.equal(messyBp.headerFooterTopology.footers[0].slots[0].slotRole, 'PAGE_NUMBER_FIELD');
    assert.equal('templateText' in messyBp.headerFooterTopology.headers[0].slots[0], false, '页眉页脚槽位严禁泄漏模板文本');
    console.log('✅ PASS: 不标准模板众数选举、表外标题、4列交错KV与纯结构页眉页脚通过');
  }

  // 6. 能力驱动 compileTopologyOps 对 6 节异构模板（第4节通栏）编译通过
  {
    const mockCtx2 = {
      modelCode: 'ACME-6',
      validation: { isValid: true },
      sections: {
        1: { items: [{ role: 'SEQ_LABEL', seq: '1.1', labelEn: 'Product name:', valueEn: 'ACME-6', placement: { gridType: '2_COL_KV' } }] },
        2: { items: [{ role: 'COMPONENT_ROW', cellsEn: ['Water', '7732-18-5', '100%'] }] },
        3: { items: [{ role: 'SEQ_LABEL', seq: '3.1.1.1', labelEn: 'Inhalation:', valueEn: 'Fresh air.', placement: { gridType: '2_COL_KV' } }] },
        4: { items: [{ role: 'FULL_WIDTH_STRUCTURED', lines: [{ textEn: 'Outline text in S4' }] }] },
        5: { items: [{ role: 'SEQ_LABEL', seq: '5.1', labelEn: 'Conditions:', valueEn: 'Cool place.', placement: { gridType: '2_COL_KV' } }] },
        6: { items: [{ role: 'SEQ_LABEL', seq: '6.1', labelEn: 'Note:', valueEn: 'None.', placement: { gridType: '2_COL_KV' } }] }
      }
    };
    const compiled = compileTopologyOps(mockCtx2, blueprint, { language: 'en' });
    assert.equal(compiled.stats.sectionsMatched, 6);
    assert.equal(compiled.sectionPlans.find(p => p.sectionNumber === 4)?.strategy, 'FULL_WIDTH_OUTLINE');
    console.log('✅ PASS: 能力驱动 compileTopologyOps 成功编译 6 节异构模板');
  }
  // 7. 全维度 9 层级深度参数覆盖测试：theme1.xml + basedOn继承 + settings.xml + numbering.xml + drawing媒体 + vMergeGroups + cantSplit/tblHeader + pPr/tabs + 富文本/混排Run
  {
    const richZip = new JSZip();
    richZip.file('word/theme/theme1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:themeElements><a:clrScheme name="Custom"><a:accent1><a:srgbClr val="1F4E79"/></a:accent1></a:clrScheme><a:fontScheme name="Custom"><a:majorFont><a:latin typeface="Cambria"/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/></a:minorFont></a:fontScheme></a:themeElements></a:theme>`);
    richZip.file('word/settings.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:settings xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:evenAndOddHeaders/><w:defaultTabStop w:val="420"/></w:settings>`);
    richZip.file('word/numbering.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:numbering xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:abstractNum w:abstractNumId="1"><w:lvl w:ilvl="0"><w:numFmt w:val="bullet"/><w:lvlText w:val="•"/><w:pPr><w:ind w:left="360" w:hanging="180"/></w:pPr></w:lvl></w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="1"/></w:num></w:numbering>`);
    richZip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:styles xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:style w:type="paragraph" w:styleId="BaseText"><w:rPr><w:rFonts w:ascii="Verdana" w:eastAsia="微软雅黑"/><w:sz w:val="20"/></w:rPr></w:style>
  <w:style w:type="paragraph" w:styleId="ChildText"><w:basedOn w:val="BaseText"/><w:pPr><w:jc w:val="left"/></w:pPr></w:style>
</w:styles>`);
    richZip.file('word/_rels/header1.xml.rels', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rIdImg1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/logo.png"/></Relationships>`);
    richZip.file('word/header1.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:hdr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main">
  <w:p><w:pPr><w:tabs><w:tab w:val="right" w:pos="9000"/></w:tabs></w:pPr><w:r><w:drawing><wp:inline><wp:extent cx="1000" cy="500"/><a:graphic><a:graphicData><a:blip r:embed="rIdImg1"/></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>
</w:hdr>`);
    richZip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>Document Main Title</w:t></w:r></w:p>
    <w:tbl>
      <w:tblPr><w:tblLayout w:type="fixed"/><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
      <w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="6000"/></w:tblGrid>
      <w:tr><w:trPr><w:cantSplit/><w:tblHeader/><w:trHeight w:val="400" w:hRule="exact"/></w:trPr><w:tc><w:tcPr><w:gridSpan w:val="2"/><w:shd w:fill="EEEEEE"/></w:tcPr><w:p><w:r><w:t>1. Header</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:tcPr><w:vMerge w:val="restart"/></w:tcPr><w:p><w:pPr><w:pStyle w:val="ChildText"/><w:tabs><w:tab w:val="left" w:pos="400"/></w:tabs></w:pPr><w:r><w:rPr><w:b/><w:szCs w:val="20"/></w:rPr><w:t>1.1</w:t></w:r><w:r><w:rPr><w:vertAlign w:val="subscript"/></w:rPr><w:t>2</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Val 1</w:t></w:r></w:p></w:tc></w:tr>
      <w:tr><w:tc><w:tcPr><w:vMerge/></w:tcPr><w:p><w:r><w:t></w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Val 2</w:t></w:r></w:p></w:tc></w:tr>
    </w:tbl>
    <w:p><w:r><w:t>Trailing Footer Note</w:t></w:r></w:p>
    <w:sectPr><w:titlePg/><w:pgSz w:w="11906" w:h="16838"/></w:sectPr>
  </w:body>
</w:document>`);
    const richBuf = await richZip.generateAsync({ type: 'nodebuffer' });
    const richBp = await recognizeTemplateTopology(richBuf, { templateKey: 'RICH_9_LAYERS' });
    assert.equal(richBp.completenessCheck.ok, true);
    assert.equal(richBp.completenessCheck.passedCount, 9);
    assert.equal(richBp.docDefaults.theme.colors.accent1, '1F4E79');
    assert.equal(richBp.docDefaults.settings.evenAndOddHeaders, true);
    assert.equal(richBp.docDefaults.stylesMap.ChildText.font, '微软雅黑', 'basedOn 样式继承链应生效');
    assert.equal(richBp.docDefaults.numbering['1']['0'].numFmt, 'bullet');
    assert.equal(richBp.pageFormat.titlePg, true);
    assert.equal(richBp.headerFooterTopology.headers[0].slots[0].drawings[0].mediaTarget, 'media/logo.png');
    assert.equal(richBp.headerFooterTopology.headers[0].slots[0].tabs[0].pos, 9000);
    assert.equal(richBp.bodyFlow.preambleBlocksCount, 1);
    assert.equal(richBp.bodyFlow.trailingBlocksCount, 1);
    assert.equal(richBp.sections[0].vMergeGroups.length, 1);
    assert.equal(richBp.sections[0].rows[0].cantSplit, true);
    assert.equal(richBp.sections[0].rows[0].tblHeader, true);
    assert.equal(richBp.sections[0].slots[1].styleProto.hasMixedRuns, true);
    console.log('✅ PASS: 全维度 9 层级深度拓扑参数（theme/basedOn/settings/numbering/drawing/vMerge/tabs/混排Run）全部精确提取');
  }
  // 8. 异构多行单列表 vs 通栏大纲 & Word/WPS 单元格级 tcBorders 虚线解析端到端测试 ([ISSUE-44])
  {
    const tcZip = new JSZip();
    const borderTblRow = (cellsXml) => `<w:tr>${cellsXml}</w:tr>`;
    const cellWithBorder = (txt, w, top, bottom, left, right) => {
      const bXml = [
        top ? `<w:top w:val="${top}" w:sz="4" w:space="0" w:color="auto"/>` : '',
        bottom ? `<w:bottom w:val="${bottom}" w:sz="4" w:space="0" w:color="auto"/>` : '',
        left ? `<w:left w:val="${left}" w:sz="4" w:space="0" w:color="auto"/>` : '',
        right ? `<w:right w:val="${right}" w:sz="4" w:space="0" w:color="auto"/>` : ''
      ].join('');
      return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:tcBorders>${bXml}</w:tcBorders></w:tcPr><w:p><w:r><w:t>${txt}</w:t></w:r></w:p></w:tc>`;
    };
    const cellBordersTbl = (rows) => `<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4"/><w:left w:val="single" w:sz="4"/><w:bottom w:val="single" w:sz="4"/><w:right w:val="single" w:sz="4"/><w:insideH w:val="none" w:sz="0"/><w:insideV w:val="none" w:sz="0"/></w:tblBorders></w:tblPr>${rows.join('')}</w:tbl>`;

    // T1: 2-col KV table whose dotted grid lives ONLY in tcBorders (tblBorders insideH/V = none)
    const tblKv = cellBordersTbl([
      borderTblRow(`<w:tc><w:tcPr><w:gridSpan w:val="2"/><w:tcW w:w="9000" w:type="dxa"/><w:tcBorders><w:bottom w:val="single" w:sz="4"/></w:tcBorders></w:tcPr><w:p><w:r><w:t>1. General</w:t></w:r></w:p></w:tc>`),
      borderTblRow(cellWithBorder('1.1 Key:', 3000, 'single', 'dotted', null, 'dotted') + cellWithBorder('Val', 6000, 'single', 'dotted', 'dotted', null)),
      borderTblRow(cellWithBorder('1.2 Next:', 3000, 'dotted', 'single', null, 'dotted') + cellWithBorder('Val2', 6000, 'dotted', 'single', 'dotted', null))
    ]);
    // T2: 1-col borderless outline (1 body row, no cell inner borders)
    const tblOutline = cellBordersTbl([
      borderTblRow(cellWithBorder('2. Outline', 9000, 'single', 'single', 'single', 'single')),
      borderTblRow(cellWithBorder('2.1 Item', 9000, 'single', 'single', 'single', 'single'))
    ]);
    // T3: 1-col multi-row checklist table whose horizontal dotted borders live in tcBorders only
    const tblChecklist = cellBordersTbl([
      borderTblRow(cellWithBorder('3. Checklist', 9000, 'single', 'single', 'single', 'single')),
      borderTblRow(cellWithBorder('Intro', 9000, 'single', 'dotted', null, null)),
      borderTblRow(cellWithBorder('Item A', 9000, 'dotted', 'dotted', null, null)),
      borderTblRow(cellWithBorder('Item B', 9000, 'dotted', 'single', null, null))
    ]);
    tcZip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${tblKv}${tblOutline}${tblChecklist}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`);
    const tcTplPath = path.join(tmpDir, 'cell_borders_3sec.docx');
    fs.writeFileSync(tcTplPath, await tcZip.generateAsync({ type: 'nodebuffer' }));

    const tcBp = await recognizeTemplateTopology(tcTplPath, { templateKey: 'CELL_BORDERS_3SEC' });
    const tcProf = buildTemplateProfile(tcBp);
    assert.deepEqual(tcProf.geometryProfile.standardInsideBorders, { insideH: 'dotted', insideV: 'dotted' }, 'Must elect dotted/dotted from cell tcBorders');
    assert.equal(tcProf.sections[1].layoutType, 'FULL_WIDTH_OUTLINE', 'Borderless 1-col outline remains FULL_WIDTH_OUTLINE');
    assert.equal(tcProf.sections[2].layoutType, 'FULL_WIDTH_EXPLANATION', 'Bordered 1-col checklist classifies as FULL_WIDTH_EXPLANATION');
    assert.equal(tcProf.sections[2].borders.insideH.val, 'dotted', '1-col checklist resolves insideH=dotted');

    const tcSession = await createWorkSession({ templateKey: tcTplPath, workingDir: tmpDir, modelCode: 'CHK-1' });
    const tcOutPath = path.join(tmpDir, 'chk_out.docx');
    await saveSession(tcSession, tcOutPath);
    const tcOutBp = await recognizeTemplateTopology(tcOutPath, { templateKey: 'CHK_OUT' });
    assert.equal(tcOutBp.sections[0].borders.insideH.val, 'dotted', '2-col KV table preserves dotted grid after saveSession');
    assert.equal(tcOutBp.sections[1].borders.insideH.val, 'none', 'Borderless outline keeps insideH=none');
    assert.equal(tcOutBp.sections[2].borders.insideH.val, 'dotted', 'Bordered 1-col checklist preserves horizontal dotted dividers after saveSession');
    const tcOutAudit = auditTopologyParameterConformance(tcOutBp, tcProf);
    assert.equal(tcOutAudit.findings.some((f) => f.ruleId === 'TOPO_PARAM_BORDER_MISMATCH'), false, 'Saved output matches template borders without mismatch');
    console.log('✅ PASS: 单元格级 tcBorders 虚线解析、单列多行有框表区隔与 saveSession 保真端到端通过 ([ISSUE-44])');
  }
  // 9. 盲换完全无关非 MSDS 领域（电池 BOM 规格表）通过 L1 unmatchedChildFoldRules 零改码折叠
  {
    const batZip = new JSZip();
    const makeBatCell = (t, w = 4500) => `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>${t}</w:t></w:r></w:p></w:tc>`;
    const batTbl = `<w:tbl><w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/><w:tcW w:w="9000" w:type="dxa"/></w:tcPr><w:p><w:r><w:t>1. Battery BOM Spec</w:t></w:r></w:p></w:tc></w:tr><w:tr>${makeBatCell('1.1 Model code:')}${makeBatCell('')}</w:tr><w:tr>${makeBatCell('1.2 Nominal voltage:')}${makeBatCell('')}</w:tr></w:tbl>`;
    batZip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${batTbl}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/></w:sectPr></w:body></w:document>`);
    const batTplPath = path.join(tmpDir, 'battery_bom_en.docx');
    fs.writeFileSync(batTplPath, await batZip.generateAsync({ type: 'nodebuffer' }));
    const batSchema = await inspectTemplateSchema(batTplPath);
    const batPolicy = {
      unmatchedChildFoldRules: [{
        id: 'fold_native_designation_into_model_code',
        enabled: true,
        parentAnchorPatterns: ['^1\\.1\\s*Model\\s*code[：:]?$'],
        childAnchorPatterns: ['^Native\\s*designation[：:]?$'],
        replaceableParentValuePatterns: ['^[A-Z]{2,}-\\d+[A-Z0-9]*$'],
        emptyValuePatterns: ['^(?:N/A|None|-+)$'],
        composeOrder: 'child_then_parent',
        separator: ' ',
        dedupeContainedToken: true
      }]
    };
    const batCtx2 = {
      modelCode: 'LFP-280K',
      validation: { isValid: true },
      sections: {
        1: {
          items: [
            { role: 'SEQ_LABEL', seq: '1.1', labelEn: '1.1 Model code:', valueEn: 'LFP-280K', placement: { gridType: '2_COL_KV' } },
            { role: 'SUB_LABEL', labelEn: 'Native designation:', valueEn: 'Prismatic LFP Cell', placement: { gridType: '2_COL_KV' } },
            { role: 'SEQ_LABEL', seq: '1.2', labelEn: '1.2 Nominal voltage:', valueEn: '3.2 V', placement: { gridType: '2_COL_KV' } }
          ]
        }
      }
    };
    const batCompiled = compileTopologyOps(batCtx2, batSchema, { language: 'en', userPolicy: batPolicy });
    assert.equal(batCompiled.sectionPlans[0].inserts, 0, 'Battery BOM template must not insert unmatched Native designation row');
    assert.equal(
      batCompiled.operations.some((op) => op.op === 'writeCell' && op.sectionNumber === 1 && op.rowIndex === 1 && op.cellIndex === 1 && op.text === 'Prismatic LFP Cell LFP-280K'),
      true,
      'Non-MSDS orthogonal L1 fold rule must compose Prismatic LFP Cell LFP-280K'
    );
    console.log('✅ PASS: 非 MSDS 电池 BOM 盲换 L1 unmatchedChildFoldRules 零改码折叠通过');
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}
