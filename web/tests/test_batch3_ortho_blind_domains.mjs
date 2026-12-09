import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import {
  recognizeTemplateTopology,
  buildTemplateProfile
} from '../src/template-topology-recognizer.js';
import {
  buildEffectiveTopology,
  computeSafeSeqTabStopDxa
} from '../src/topology-classification-schema.js';
import {
  detectSectionHeaderUniversal,
  recognizeDocumentUniversal
} from '../src/recognition-engine.js';
import {
  detectDocumentSourceLanguage,
  isTranslatableProseForReverseZh
} from '../src/source-language-primitives.js';
import {
  resolveEffectiveTableInsideBorders,
  resolveRuntimeTableBorderPolicy
} from '../src/topology-border-primitives.js';
import { createTopologyPluginSlot } from '../src/topology-plugin-slot.js';
import { compileTopologyOps } from '../src/topology-matcher.js';
import {
  applyTopologyTypographyLock,
  createWorkSession,
  executeFiveStepEditorPipeline,
  inspectTemplateSchema,
  registerL1ConfigProvider,
  resolveDefaultTemplate
} from '../src/template-editor.js';
import { auditTopologyParameterConformance } from '../src/universal-mechanical-audit.js';
import {
  materializeRestructuredRowItems,
  refreshValidationAfterRestructure
} from '../src/context2-row-restructure.js';
import { enforceTableStandardBorders, loadDocx, writeCellLabel } from '../src/ooxml-io.js';
import { normalizeSingleLineBloatedRowHeight } from '../src/topology-pagination-primitives.js';
import {
  projectAuditRolePrototypes,
  resolveAuditSectionExpectation
} from '../src/topology-audit-primitives.js';

const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';

function xmlCell(text, { w = 4500, bold = false, shaded = false, align = 'left', gridSpan = 1, borderVal = 'single' } = {}) {
  const bXml = borderVal
    ? `<w:tcBorders><w:top w:val="${borderVal}" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="${borderVal}" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="${borderVal}" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="${borderVal}" w:sz="4" w:space="0" w:color="auto"/></w:tcBorders>`
    : '';
  const shdXml = shaded ? '<w:shd w:val="clear" w:color="auto" w:fill="E8EEF5"/>' : '';
  const spanXml = gridSpan > 1 ? `<w:gridSpan w:val="${gridSpan}"/>` : '';
  const bTag = bold ? '<w:b/><w:bCs/>' : '';
  const jcTag = align ? `<w:jc w:val="${align}"/>` : '';
  const esc = String(text ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return `<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/>${spanXml}${shdXml}${bXml}</w:tcPr><w:p><w:pPr>${jcTag}</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Yu Gothic" w:hAnsi="Calibri" w:cs="Calibri"/>${bTag}<w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t xml:space="preserve">${esc}</w:t></w:r></w:p></w:tc>`;
}

async function buildSyntheticDocx(bodyInnerXml) {
  const zip = new JSZip();
  zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>');
  zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
  zip.file('word/_rels/document.xml.rels', '<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"></Relationships>');
  zip.file('word/styles.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles xmlns:w="${W_NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Yu Gothic"/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:styleId="Heading1"><w:pPr><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="24"/></w:rPr></w:style></w:styles>`);
  zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="${W_NS}"><w:body>${bodyInnerXml}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>`);
  return zip.generateAsync({ type: 'nodebuffer' });
}

async function run() {
  console.log('=== [BATCH 3 GATE] Blind Heterogeneous Domain Verification (Zero L2 Mutations) ===');
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-b3-blind-'));

  const neutralL1Provider = {
    listUserTemplates: () => [],
    listUserPresets: () => [],
    listUserFieldMappings: () => [],
    listUserLabelMappings: () => [],
    listUserTranslationMemory: () => [],
    listUserGovernancePolicies: () => [],
    resolveUserGovernanceContext: () => ({ policy: {}, tmMap: {}, fieldMappings: [], labelMappings: [] })
  };
  registerL1ConfigProvider(neutralL1Provider);

  try {
    // -------------------------------------------------------------------------
    // 1. Japanese Medical Device IFU (添付文書) - Zero L2 Code Changes
    // -------------------------------------------------------------------------
    {
      const jaXml = `
        <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>1. 医療機器概要</w:t></w:r></w:p>
        <w:tbl>
          <w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr>
          <w:tr>${xmlCell('1.1 販売名：', { w: 3000, bold: true })}${xmlCell('', { w: 6000 })}</w:tr>
          <w:tr>${xmlCell('1.2 承認番号：', { w: 3000, bold: true })}${xmlCell('', { w: 6000 })}</w:tr>
        </w:tbl>
        <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>2. 構成品一覧</w:t></w:r></w:p>
        <w:tbl>
          <w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr>
          <w:tr><w:trPr><w:tblHeader/></w:trPr>${xmlCell('型式', { w: 3000, bold: true, shaded: true })}${xmlCell('数量', { w: 3000, bold: true, shaded: true })}${xmlCell('材質', { w: 3000, bold: true, shaded: true })}</w:tr>
          <w:tr>${xmlCell('M3 bolt', { w: 3000 })}${xmlCell('4', { w: 3000 })}${xmlCell('チタン合金', { w: 3000 })}</w:tr>
        </w:tbl>
      `;
      const jaBuf = await buildSyntheticDocx(jaXml);
      const jaTplPath = path.join(tmpDir, 'medical_ifu_ja.docx');
      fs.writeFileSync(jaTplPath, jaBuf);

      const detectedLang = detectDocumentSourceLanguage({
        sections: {
          1: { title: '1. 医療機器概要', rows: [{ cells: [{ text: '販売名：人工関節インプラント' }] }] }
        }
      });
      assert.equal(detectedLang, 'ja', 'Japanese medical IFU with kana+kanji must auto-detect ja');

      const jaPolicy = {
        languageFieldSuffixes: { ja: 'Ja' },
        scriptConstraints: { ja: {} },
        foldEmptySeqParentWithUnmatchedChild: true,
        unmatchedChildFoldRules: [{
          id: 'fold_ja_generic_name',
          enabled: true,
          parentAnchorPatterns: ['^1\\.1\\s*販売名[：:]?$'],
          childAnchorPatterns: ['^一般的名称[：:]?$'],
          replaceableParentValuePatterns: ['^MD-\\d+$'],
          emptyValuePatterns: ['^(?:該当なし|-)$'],
          composeOrder: 'child_then_parent',
          separator: ' '
        }],
        outlineAlignment: { fontFamily: 'Yu Gothic', fontSize: 20 }
      };

      const jaSchema = await inspectTemplateSchema(jaTplPath);
      assert.equal(jaSchema.topology.sections[0].hasExternalTitle, true, 'Heading1 outlineLvl must attach external title for Japanese IFU');
      const jaCompiled = compileTopologyOps({
        modelCode: 'MD-900',
        validation: { isValid: true },
        sections: {
          1: {
            items: [
              { role: 'SEQ_LABEL', seq: '1.1', labelJa: '1.1 販売名：', valueJa: 'MD-900', placement: { gridType: '2_COL_KV' } },
              { role: 'SUB_LABEL', labelJa: '一般的名称：', valueJa: '人工股関節ステム', placement: { gridType: '2_COL_KV' } },
              { role: 'SEQ_LABEL', seq: '1.2', labelJa: '1.2 承認番号：', valueJa: '22900BZX00123000', placement: { gridType: '2_COL_KV' } }
            ]
          },
          2: {
            items: [
              { role: 'DATA_ROW', cellsJa: ['M3 bolt', '4', 'チタン合金'], placement: { gridType: 'MULTI_COL_TABLE' } }
            ]
          }
        }
      }, jaSchema, { language: 'ja', userPolicy: jaPolicy });

      const s1Write = jaCompiled.operations.find((op) => op.op === 'writeCell' && op.sectionNumber === 1 && op.rowIndex === 0 && op.cellIndex === 1);
      assert.equal(s1Write?.text, '人工股関節ステム MD-900', 'External-title rowIndex=0 KV + L1 Japanese fold must compose cleanly');
      const s2Write = jaCompiled.operations.find((op) => op.op === 'writeCell' && op.sectionNumber === 2 && op.rowIndex === 1 && op.cellIndex === 2);
      assert.equal(s2Write?.text, 'チタン合金', 'Japanese multi-col DATA_ROW cell must preserve ja script untouched');
      console.log('  PASS [1]: Japanese Medical Device IFU (ja script, Heading1 external title, L1 fold, 3-col data) 100% passed');
    }

    // -------------------------------------------------------------------------
    // 2. European ISO 9001 QMS Procedure (de / fr, left-aligned grid, single borders, >160 char heading)
    // -------------------------------------------------------------------------
    {
      const longIsoHeading = '1. Qualitätsmanagementsystem — Prozesslenkung, Dokumentierte Informationen, Überwachung, Messung, Analyse und fortlaufende Verbesserung gemäß DIN EN ISO 9001:2015 Abschnitt 4 bis 10 (Europäische Standardausgabe für Fertigungsstandorte)';
      assert.ok(longIsoHeading.length > 160);
      const parsedLongHdr = detectSectionHeaderUniversal(longIsoHeading);
      assert.equal(parsedLongHdr?.sectionNumber, 1, 'detectSectionHeaderUniversal must NOT truncate valid >160 char headings');

      const isoXml = `
        <w:tbl>
          <w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideV w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr>
          <w:tr><w:trPr><w:tblHeader/><w:cantSplit/></w:trPr><w:tc><w:tcPr><w:tcW w:w="9000" w:type="dxa"/><w:gridSpan w:val="3"/><w:shd w:val="clear" w:color="auto" w:fill="E8EEF5"/><w:tcBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tcBorders></w:tcPr><w:p><w:pPr><w:jc w:val="left"/><w:keepNext/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="Calibri" w:eastAsia="Calibri" w:hAnsi="Calibri" w:cs="Calibri"/><w:b/><w:bCs/><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr><w:t xml:space="preserve">${longIsoHeading}</w:t></w:r></w:p></w:tc></w:tr>
          <w:tr><w:trPr><w:tblHeader/></w:trPr>${xmlCell('Teil / Item', { w: 3000, bold: true, align: 'left' })}${xmlCell('Menge / Qty', { w: 3000, bold: true, align: 'left' })}${xmlCell('Norm / Reference', { w: 3000, bold: true, align: 'left' })}</w:tr>
          <w:tr>${xmlCell('M3 bolt', { w: 3000, bold: false, align: 'left' })}${xmlCell('100 pcs', { w: 3000, bold: false, align: 'left' })}${xmlCell('DIN 912 A2', { w: 3000, bold: false, align: 'left' })}</w:tr>
        </w:tbl>
      `;
      const isoBuf = await buildSyntheticDocx(isoXml);
      const isoTopo = await recognizeTemplateTopology(isoBuf, { templateName: 'iso9001_de' });
      const s1 = isoTopo.sections[0];
      assert.equal(s1.rows[1].cells[0].role, 'TABLE_HEADER');
      assert.equal(s1.rows[2].cells[0].role, 'DATA_ROW', 'Non-chemical hardware BOM row "M3 bolt | 100 pcs | DIN 912 A2" must classify as DATA_ROW');
      assert.equal(isoTopo.stylePrototypes.DATA_ROW.align, 'left');

      const isoPolicy = {
        outlineAlignment: { fontFamily: 'Calibri', fontSize: 20, preserveFontSizeRoles: ['SECTION_HEADER'] },
        roleAlignDefaults: { TABLE_HEADER: 'left', DATA_ROW: 'left' }
      };
      const isoEff = buildEffectiveTopology(isoTopo, isoPolicy);
      const isoSess = await createWorkSession({
        docxBuffer: isoBuf,
        templateName: 'iso9001_de',
        workingDir: tmpDir,
        userPolicy: isoPolicy
      });
      const isoOutPath = path.join(tmpDir, 'iso9001_out.docx');
      await executeFiveStepEditorPipeline(isoSess, {
        operations: [
          { op: 'writeCell', sectionNumber: 1, rowIndex: 2, cellIndex: 0, text: 'M3 bolt', roleParamsKey: 'DATA_ROW' },
          { op: 'writeCell', sectionNumber: 1, rowIndex: 2, cellIndex: 1, text: '100 pcs', roleParamsKey: 'DATA_ROW' },
          { op: 'writeCell', sectionNumber: 1, rowIndex: 2, cellIndex: 2, text: 'Prüfanweisung ISO-42', roleParamsKey: 'DATA_ROW' }
        ],
        typographyProfile: isoEff.typographyProfile,
        l1Policy: isoPolicy,
        outputPath: isoOutPath,
        autoClear: false,
        autoProject: true
      });
      const isoOutTopo = await recognizeTemplateTopology(fs.readFileSync(isoOutPath), { templateName: 'iso9001_out' });
      const isoAudit = auditTopologyParameterConformance(isoOutTopo, isoEff, { userPolicy: isoPolicy });
      assert.equal(
        isoAudit.findings.filter((f) => f.ruleId === 'TOPO_PARAM_ROLE_STYLE_MISMATCH').length,
        0,
        `Left-aligned European ISO 9001 table must have 0 centering false positives: ${JSON.stringify(isoAudit.findings)}`
      );

      const defaultBorderPolicy = resolveRuntimeTableBorderPolicy({
        tplSec: { layoutType: 'FULL_WIDTH_EXPLANATION', capabilities: { hasExplicitInnerRowBorders: true }, borders: {} },
        bodyRows: [{ cells: [{}] }, { cells: [{}] }]
      });
      assert.equal(defaultBorderPolicy.innerHVal, 'single', 'Bordered single-col table without dotted config must default neutral single instead of hardcoded dotted');
      const isoEffBorders = resolveEffectiveTableInsideBorders(null, []);
      assert.equal(isoEffBorders.insideH.val, 'none');

      const matMulti = materializeRestructuredRowItems({
        existingItems: [],
        submittedNodes: [{ rowIndex: 1, gridType: 'multi_col', roleParamsKey: 'DATA_ROW', cellsEn: ['Sample', '100-20-1', '10%'] }]
      });
      assert.equal(matMulti[0].role, 'DATA_ROW', 'Without L1 chemical CAS classifier, L2 materializer must resolve DATA_ROW cleanly');
      console.log('  PASS [2]: European ISO 9001 QMS Procedure (left-align, single borders, >160 chars, non-CAS classification) 100% passed');
    }

    // -------------------------------------------------------------------------
    // 3. Structural Contract / External-Title 1-Row Outline + IoC Topology Slot + Compute Metrics
    // -------------------------------------------------------------------------
    {
      const extXml = `
        <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>1. Contract Scope</w:t></w:r></w:p>
        <w:tbl>
          <w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:bottom w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:left w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:right w:val="single" w:sz="4" w:space="0" w:color="auto"/><w:insideH w:val="none" w:sz="0" w:space="0" w:color="auto"/><w:insideV w:val="none" w:sz="0" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr>
          <w:tr>${xmlCell('1.1 Initial outline item', { w: 9000, borderVal: 'none' })}</w:tr>
        </w:tbl>
      `;
      const extBuf = await buildSyntheticDocx(extXml);
      const extPath = path.join(tmpDir, 'contract_ext.docx');
      fs.writeFileSync(extPath, extBuf);
      const extSchema = await inspectTemplateSchema(extPath);
      const extCompile = compileTopologyOps({
        validation: { isValid: true },
        sections: {
          1: { items: [{ role: 'FULL_WIDTH_STRUCTURED', lines: [{ textEn: '1.1 Scope clause\nObligation details' }] }] }
        }
      }, extSchema, { language: 'en' });
      assert.ok(extCompile.operations.some((op) => op.op === 'morphToFullWidth' && op.rowIndex === 0), 'External-title 1-row table must compile FULL_WIDTH_STRUCTURED into rowIndex=0 without blocking');

      // IoC slot must reject direct path without { io }, accept Buffer or { io: fs }
      const pureSlot = createTopologyPluginSlot();
      await assert.rejects(() => pureSlot.mountTemplate(extPath), /TOPOLOGY_SLOT_IO_REQUIRED/);
      await pureSlot.mountTemplate(extBuf);
      assert.equal(pureSlot.getStatus().sectionsCount, 1);
      assert.throws(() => pureSlot.exportTopologyBundle(path.join(tmpDir, 'out.json')), /TOPOLOGY_SLOT_IO_REQUIRED/);

      const ioSlot = createTopologyPluginSlot({ io: fs });
      await ioSlot.mountTemplate(extPath);
      const bundlePath = path.join(tmpDir, 'topo_bundle.json');
      ioSlot.exportTopologyBundle(bundlePath);
      assert.equal(fs.existsSync(bundlePath), true);

      // Zero sz<=20 guessing + explicit sans-serif pattern
      assert.equal(computeSafeSeqTabStopDxa({ seqText: '10.1', tabStops: { tier2: 360 }, seqFontSize: '18', seqFontFamily: 'CustomFont' }), 360);
      assert.equal(computeSafeSeqTabStopDxa({ seqText: '10.1', tabStops: { tier2: 360 }, seqFontSize: '18', seqFontFamily: 'CustomFont', isSans: true }), 380);
      assert.equal(isTranslatableProseForReverseZh('WARNING'), true);
      assert.equal(isTranslatableProseForReverseZh('30 days'), true);
      console.log('  PASS [3]: External-title 1-row outline, topology-plugin-slot IoC, and metric/prose bounds verified');
    }

    // -------------------------------------------------------------------------
    // 4. Reviewer Adversarial FP/FN Probes (Orthogonal Edge-Case Matrix)
    // -------------------------------------------------------------------------
    {
      // 4a. German non-ASCII label cross-locale retention + de language hint + recognition-engine IoC
      const detectedDe = detectDocumentSourceLanguage({
        sections: { 1: { title: '1. Sicherheitsdatenblatt', rows: [{ cells: [{ text: 'Prüfgröße für Gefährdung' }] }] } }
      }, {
        languageDetectionPolicy: { scriptLanguageHints: [{ lang: 'de', pattern: '[äöüßÄÖÜ]', minMatches: 2 }] }
      });
      assert.equal(detectedDe, 'de', 'German text with L1 scriptLanguageHints must resolve de rather than blind en');

      const deTplXml = `
        <w:tbl>
          <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
          <w:tr><w:tc><w:tcPr><w:gridSpan w:val="2"/></w:tcPr><w:p><w:r><w:t>1. Technische Daten</w:t></w:r></w:p></w:tc></w:tr>
          <w:tr>${xmlCell('Prüfgröße (—):', { w: 3000, bold: true })}${xmlCell('Muster', { w: 6000 })}</w:tr>
        </w:tbl>
      `;
      const deBuf = await buildSyntheticDocx(deTplXml);
      const dePath = path.join(tmpDir, 'de_nonascii_tpl.docx');
      fs.writeFileSync(dePath, deBuf);
      await assert.rejects(() => recognizeDocumentUniversal(dePath), /IOC_REQUIRED/);
      const deUni = await recognizeDocumentUniversal(dePath, { sourceName: 'de_nonascii_tpl.docx', io: fs });
      assert.equal(deUni.tables.length, 1);

      const deSchema = await inspectTemplateSchema(dePath);
      deSchema.language = 'de';
      const frOps = compileTopologyOps({
        validation: { isValid: true },
        sections: {
          1: {
            items: [{
              role: 'SUB_LABEL',
              localized: { fr: { label: 'Grandeur d’essai :', value: '12 mm' } },
              placement: { gridType: '2_COL_KV' }
            }]
          }
        }
      }, deSchema, {
        language: 'fr',
        userPolicy: {
          titleStrategy: { preserveTemplateMatchedLabels: true },
          anchorSynonyms: [
            { pattern: 'prüfgröße', replacement: 'testsize' },
            { pattern: 'grandeurd’essai', replacement: 'testsize' }
          ],
          scriptConstraints: { fr: { disallowedCharsPattern: '[\\u4e00-\\u9fff]' } }
        }
      });
      const lblOp = frOps.operations.find((op) => op.op === 'writeCell' && op.cellIndex === 0);
      const valOp = frOps.operations.find((op) => op.op === 'writeCell' && op.cellIndex === 1);
      assert.equal(lblOp, undefined, 'Cross-locale Latin non-ASCII template label must be preserved in-place without overwrite');
      assert.equal(valOp?.text, '12 mm', 'French value must write cleanly alongside German non-ASCII template label');

      // 4b. Bold non-numeric 3-col data row vs uniform bold header + bold 1-col disclaimer
      const advRoleXml = `
        <w:tbl>
          <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
          <w:tr><w:tc><w:tcPr><w:gridSpan w:val="3"/></w:tcPr><w:p><w:r><w:t>1. Parts &amp; Notice</w:t></w:r></w:p></w:tc></w:tr>
          <w:tr>${xmlCell('Item', { w: 3000, bold: true })}${xmlCell('Material', { w: 3000, bold: true })}${xmlCell('Standard', { w: 3000, bold: true })}</w:tr>
          <w:tr>${xmlCell('M3 screw', { w: 3000, bold: true })}${xmlCell('Stainless', { w: 3000, bold: false })}${xmlCell('DIN 912', { w: 3000, bold: false })}</w:tr>
          <w:tr><w:tc><w:tcPr><w:gridSpan w:val="3"/></w:tcPr><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>General Regulatory Disclaimer — Handle with care</w:t></w:r></w:p></w:tc></w:tr>
        </w:tbl>
      `;
      const advTopo = await recognizeTemplateTopology(await buildSyntheticDocx(advRoleXml), { templateName: 'adv_roles' });
      const advRows = advTopo.sections[0].rows;
      assert.equal(advRows[1].cells[0].role, 'TABLE_HEADER', 'Uniform bold 3-col row must remain TABLE_HEADER');
      assert.equal(advRows[2].cells[0].role, 'DATA_ROW', 'Lead-col bold 3-col non-numeric row "<b>M3 screw</b> | Stainless | DIN 912" must classify as DATA_ROW');
      assert.equal(advRows[3].cells[0].role, 'EXPLANATION', 'Bold 1-col uncolonized prose disclaimer must classify as EXPLANATION');

      // 4c. Translatable prose vs code regex boundary
      assert.equal(isTranslatableProseForReverseZh('CLASS 3'), true, '"CLASS 3" must remain translatable');
      assert.equal(isTranslatableProseForReverseZh('PART 2'), true, '"PART 2" must remain translatable');
      assert.equal(isTranslatableProseForReverseZh('SECTION 2'), true, '"SECTION 2" must remain translatable');
      assert.equal(isTranslatableProseForReverseZh('PA-4300F'), false, 'Catalog code PA-4300F must stay non-translatable');
      assert.equal(isTranslatableProseForReverseZh('EN 374-3'), false, 'Standard EN 374-3 must stay non-translatable');
      assert.throws(() => isTranslatableProseForReverseZh('abc', { nonTranslatablePatterns: ['[invalid'] }), /INVALID_LANGUAGE_PATTERN/);

      // 4d. External-title bordered table (hasExternalTitle=true rowIndex=0..1)
      const extBorderBuf = await buildSyntheticDocx(`
        <w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>1. External Bordered Section</w:t></w:r></w:p>
        <w:tbl>
          <w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="double" w:sz="6" w:space="0" w:color="auto"/><w:bottom w:val="double" w:sz="6" w:space="0" w:color="auto"/><w:insideH w:val="single" w:sz="4" w:space="0" w:color="auto"/></w:tblBorders></w:tblPr>
          <w:tr>${xmlCell('Field A', { w: 3000 })}${xmlCell('Val A', { w: 6000 })}</w:tr>
          <w:tr>${xmlCell('Field B', { w: 3000 })}${xmlCell('Val B', { w: 6000 })}</w:tr>
        </w:tbl>
      `);
      const extEng = await loadDocx(extBorderBuf, 'ext_border.docx');
      const extTblRec = extEng.records.find((r) => r.kind === 'table');
      enforceTableStandardBorders(extTblRec, {
        hasExternalTitle: true,
        outerBorder: { val: 'double', sz: '6' },
        standardInsideBorders: { insideH: 'single', insideV: 'single', sz: '4' }
      });
      const r0Bottom = extTblRec.rows[0].node.getElementsByTagNameNS(W_NS, 'tc')[0].getElementsByTagNameNS(W_NS, 'bottom')[0].getAttributeNS(W_NS, 'val');
      const r1Top = extTblRec.rows[1].node.getElementsByTagNameNS(W_NS, 'tc')[0].getElementsByTagNameNS(W_NS, 'top')[0].getAttributeNS(W_NS, 'val');
      assert.equal(r0Bottom, 'single', 'External-title row 0 bottom must use insideH rather than heavy outer border');
      assert.equal(r1Top, 'single', 'External-title row 1 top must use insideH rather than heavy outer border');

      // 4e. Geometric single-line row height vs 16pt retention + 65-char bloat removal
      const rhXml = `
        <w:tbl>
          <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
          <w:tr><w:trPr><w:trHeight w:val="500" w:hRule="atLeast"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="9000" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:sz w:val="32"/></w:rPr><w:t>16pt Normal Heading</w:t></w:r></w:p></w:tc></w:tr>
          <w:tr><w:trPr><w:trHeight w:val="900" w:hRule="atLeast"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="9000" w:type="dxa"/></w:tcPr><w:p><w:r><w:rPr><w:sz w:val="20"/></w:rPr><w:t>${'A'.repeat(65)}</w:t></w:r></w:p></w:tc></w:tr>
        </w:tbl>
      `;
      const rhEng = await loadDocx(await buildSyntheticDocx(rhXml), 'row_height.docx');
      assert.equal(normalizeSingleLineBloatedRowHeight(rhEng.records[0].rows[0].node), false, '16pt row at 500 dxa MUST be preserved');
      assert.equal(normalizeSingleLineBloatedRowHeight(rhEng.records[0].rows[1].node), true, '65-char wide single-line row at bloated 900 dxa MUST be stripped');

      // 4f. Explicit roleAuditRules must NOT leak fallback ROLE_PROTOTYPE_RULES
      const customProj = projectAuditRolePrototypes({
        stylePrototypes: {
          TABLE_HEADER: { align: 'left', vAlign: 'top' },
          EXPLANATION: { align: 'both' }
        }
      }, {
        roleAuditRules: { SECTION_HEADER: { isBannerHeader: true } }
      });
      assert.equal(customProj.TABLE_HEADER.align, 'left', 'Custom explicit roleAuditRules must NOT fall back to hardcoded TABLE_HEADER lockGridCenter');
      assert.equal(customProj.EXPLANATION.align, 'both', 'Unspecified fullWidthAlign in blind test must NOT coerce justify to left');

      // 4g. CE-1: EN->ZH channel directionality must keep EN in *En slots and resolve ZH into *Cn slots
      const enToZhItems = materializeRestructuredRowItems({
        existingItems: [
          { rowIndex: 0, role: 'SECTION_HEADER', textEn: '9. Physical properties', textCn: '9. 理化特性' }
        ],
        submittedNodes: [
          { role: 'SECTION_HEADER', textEn: '9. Physical properties', textCn: '9. 理化特性' },
          { role: 'SEQ_LABEL', seq: '9.1', labelEn: 'Boiling Point', valueEn: '100 °C', gridType: '2_COL_KV' },
          { role: 'DATA_ROW', cellsEn: ['Component A', '123-45-6', '50%'], cellsCn: ['组分A', '123-45-6', '50%'] }
        ],
        sourceLanguage: 'en',
        targetLang: 'zh',
        runtimeTranslations: { 'Boiling Point': '沸点', '100 °C': '100 ℃' },
        userPolicy: { languageFieldSuffixes: { en: 'En', zh: 'Cn' } }
      });
      assert.equal(enToZhItems[0].textEn, '9. Physical properties', 'CE-1 SECTION_HEADER textEn preserved');
      assert.equal(enToZhItems[0].textCn, '9. 理化特性', 'CE-1 SECTION_HEADER textCn preserved');
      assert.equal(enToZhItems[1].labelEn, 'Boiling Point', 'CE-1 2_COL_KV labelEn MUST remain English');
      assert.equal(enToZhItems[1].labelCn, '沸点', 'CE-1 2_COL_KV labelCn MUST receive Chinese translation');
      assert.equal(enToZhItems[1].valueEn, '100 °C', 'CE-1 2_COL_KV valueEn MUST remain English');
      assert.ok(enToZhItems[1].valueCn.includes('100'), 'CE-1 2_COL_KV valueCn MUST receive target value');
      assert.deepEqual(enToZhItems[2].cellsEn, ['Component A', '123-45-6', '50%'], 'CE-1 MULTI_COL cellsEn MUST keep English');
      assert.deepEqual(enToZhItems[2].cellsCn, ['组分A', '123-45-6', '50%'], 'CE-1 MULTI_COL cellsCn MUST keep Chinese');
      const enToZhCtx2 = {
        sourceLanguage: 'en',
        targetLang: 'zh',
        sections: { 9: { items: enToZhItems } },
        validation: { requiresTranslation: true, emptySectionsCount: 0, totalItems: enToZhItems.length, factFingerprintOk: true }
      };
      refreshValidationAfterRestructure(enToZhCtx2, null, ['9'], { userPolicy: { languageFieldSuffixes: { en: 'En', zh: 'Cn' } } });
      assert.equal(enToZhCtx2.validation.untranslatedCount, 0, 'CE-1 EN->ZH translated pairs must have 0 untranslated warnings');

      // 4h. CE-2: Non-EN/ZH (zh->ja) multiline Kanji preserved and not flagged as untranslated
      const jaItems = materializeRestructuredRowItems({
        existingItems: [],
        submittedNodes: [
          { role: 'EXPLANATION', textCn: '成分说明\n有害概述', textJa: '成分表\n有害成分', gridType: 'full_width' }
        ],
        sourceLanguage: 'zh',
        targetLang: 'ja',
        userPolicy: { languageFieldSuffixes: { zh: 'Cn', ja: 'Ja' } }
      });
      assert.equal(jaItems[0].textJa, '成分表\n有害成分', 'CE-2 zh->ja multiline Kanji MUST be preserved verbatim');
      const jaCtx2 = {
        sourceLanguage: 'zh',
        targetLang: 'ja',
        sections: { 2: { items: jaItems } },
        validation: { requiresTranslation: true, emptySectionsCount: 0, totalItems: 1, factFingerprintOk: true }
      };
      refreshValidationAfterRestructure(jaCtx2, null, ['2'], { userPolicy: { languageFieldSuffixes: { zh: 'Cn', ja: 'Ja' } } });
      assert.equal(jaCtx2.validation.untranslatedCount, 0, 'CE-2 zh->ja multiline Kanji MUST NOT trigger English-only hasCjk untranslated alert');

      // 4i. CE-3: Tight single-line (line=240) + vAlign='top' + hasExternalTitle=true preservation
      {
        const ce3Xml = `
          <w:tbl>
            <w:tblPr><w:tblW w:w="9000" w:type="dxa"/></w:tblPr>
            <w:tblGrid><w:gridCol w:w="3000"/><w:gridCol w:w="6000"/></w:tblGrid>
            <w:tr>
              <w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr><w:p><w:pPr><w:spacing w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:t>1.1 Product name</w:t></w:r></w:p></w:tc>
              <w:tc><w:tcPr><w:tcW w:w="6000" w:type="dxa"/><w:vAlign w:val="top"/></w:tcPr><w:p><w:pPr><w:spacing w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:t>Resin A</w:t></w:r></w:p></w:tc>
            </w:tr>
          </w:tbl>
        `;
        const ce3Eng = await loadDocx(await buildSyntheticDocx(ce3Xml), 'ext_title_tight.docx');
        ce3Eng.records[0].sectionNumber = 1;
        ce3Eng.records[0].hasExternalTitle = true;
        const ce3Session = {
          engine: ce3Eng,
          isEnglish: true,
          topology: {
            language: 'en',
            docDefaults: { sz: '20', font: 'Arial', asciiFont: 'Arial', lineSpacing: 240, lineRule: 'auto' },
            sections: [{ sectionNumber: 1, hasExternalTitle: true, layoutType: 'KV_TWO_COL', columnCount: 2, columnWidths: [3000, 6000] }],
            typographyProfile: { isEnglish: true, fontFamily: 'Arial', asciiFontFamily: 'Arial', valueFontSize: '20', labelFontSize: '20', headerFontSize: '24' },
            stylePrototypes: {
              SEQUENCED_LABEL: { font: 'Arial', sz: '20', bold: true, lineSpacing: 240, lineRule: 'auto', vAlign: 'top' },
              VALUE: { font: 'Arial', sz: '20', bold: false, lineSpacing: 240, lineRule: 'auto', vAlign: 'top' }
            }
          },
          templateProfile: {
            geometryProfile: { standardTableWidthDxa: 9000, standardTwoColGridDxa: [3000, 6000] },
            sections: [{ sectionNumber: 1, hasExternalTitle: true }]
          },
          userPolicy: {},
          modifiedSections: new Set()
        };
        applyTopologyTypographyLock(ce3Session, { language: 'en' });
        const row0 = ce3Session.engine.records[0].rows[0];
        assert.equal(row0.cells[0].text.startsWith('1.1'), true, 'CE-3 hasExternalTitle Row 0 MUST NOT receive "1. " section prefix');
        assert.equal(row0.node.getElementsByTagName('w:tblHeader').length, 0, 'CE-3 hasExternalTitle Row 0 MUST NOT force tblHeader');
        const spNodeVal = row0.cells[1].node.getElementsByTagName('w:spacing')[0]?.getAttribute('w:line');
        assert.equal(spNodeVal, '240', 'CE-3 tight lineSpacing=240 MUST be preserved (no hardcoded 260/300 upgrade)');
        const vaNodeVal = row0.cells[1].node.getElementsByTagName('w:vAlign')[0]?.getAttribute('w:val');
        assert.equal(vaNodeVal, 'top', 'CE-3 vAlign="top" MUST be preserved (no hardcoded center coercion)');
      }

      // 4j. CE-4: Custom alias BOM_ITEM -> DATA_ROW + cellsCn in resolveAuditSectionExpectation
      const ce4Exp = resolveAuditSectionExpectation({
        targetSec: { sectionNumber: 3, layoutType: 'MULTI_COL_GRID', capabilities: { hasMultiColGrid: true } },
        outputSec: { sectionNumber: 3, layoutType: 'MULTI_COL_GRID', columnCount: 3 },
        ctx2Structured: {
          targetLang: 'zh',
          sections: {
            3: {
              items: [{ role: 'BOM_ITEM', cellsCn: ['Polymer', '9000-01-0', '60%'] }]
            }
          }
        },
        userPolicy: { roleAliases: { BOM_ITEM: 'DATA_ROW' } }
      });
      assert.equal(ce4Exp.expectedLayoutType, 'MULTI_COL_GRID', 'CE-4 custom roleAliases BOM_ITEM->DATA_ROW + cellsCn MUST resolve MULTI_COL_GRID');

      // 4k. Locale preservation: resolveDefaultTemplate('ja') & writeCellLabel non-CN colon
      const localeDir = fs.mkdtempSync(path.join(tmpDir, 'locale-tpl-'));
      fs.writeFileSync(path.join(localeDir, 'Base_CN_v1.docx'), 'dummy');
      fs.writeFileSync(path.join(localeDir, 'Base_JA_v1.docx'), 'dummy');
      assert.equal(path.basename(resolveDefaultTemplate('ja', localeDir)), 'Base_JA_v1.docx', 'resolveDefaultTemplate("ja") must match JA template instead of coercing to zh');
      const noJaDir = fs.mkdtempSync(path.join(tmpDir, 'no-ja-tpl-'));
      fs.writeFileSync(path.join(noJaDir, 'Base_CN_v1.docx'), 'dummy');
      assert.equal(resolveDefaultTemplate('ja', noJaDir), null, 'resolveDefaultTemplate("ja") must return null when no JA template exists');
      {
        const lblXml = `
          <w:tbl>
            <w:tr><w:tc><w:p><w:r><w:t>9. Section</w:t></w:r></w:p></w:tc><w:tc/></w:tr>
            <w:tr><w:tc><w:p><w:r><w:rPr><w:b/></w:rPr><w:t>9.1 Initial</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>val</w:t></w:r></w:p></w:tc></w:tr>
          </w:tbl>
        `;
        const lblEng = await loadDocx(await buildSyntheticDocx(lblXml), 'lbl_locale.docx');
        const lblCell = lblEng.records[0].rows[1].cells[0];
        lblCell.labelNodes = lblCell.labelNodes.length ? lblCell.labelNodes : Array.from(lblCell.node.getElementsByTagName('w:t'));
        writeCellLabel(lblCell, '9.1 Appearance', true);
        assert.equal(lblCell.text, '9.1 Appearance', 'writeCellLabel must NOT append Chinese fullwidth colon onto non-CN labels');
      }
      console.log('  PASS [4]: All 11 Reviewer FP/FN & CE-1..CE-4 adversarial edge-case probes passed');
    }

    console.log('ALL BATCH 3 BLIND HETEROGENEOUS TESTS PASSED!');
  } finally {
    registerL1ConfigProvider(null);
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

run().catch((err) => {
  console.error('TEST_BATCH3_ORTHO_BLIND_FAIL:', err);
  process.exit(1);
});
