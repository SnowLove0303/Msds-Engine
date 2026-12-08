import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { JSDOM } from 'jsdom';

import { synthesizeMissingLocalSlot } from '../src/local-slot-synthesizer.js';
import { resolveUnifiedRoleParam, resolveDocumentMultiColTabStopDxa } from '../src/topology-classification-schema.js';
import { computeL1GuidanceManifest } from '../src/agent-handshake-protocol.js';
import { bindLeadingIntroKeepNext } from '../src/topology-pagination-primitives.js';
import { enforceTableStandardBorders } from '../src/ooxml-io.js';
import { renderUniversalFullWidthRow } from '../src/universal-editor-primitives.js';
import {
  auditTopologyParameterConformance,
  auditContentClassificationConformance,
  auditStructureAndLayoutHealth
} from '../src/universal-mechanical-audit.js';
import { detectSectionHeaderInText } from '../src/msds-source-semantic-adapter.js';
import {
  classifyOutlineHierarchy,
  verifyAgentContext2Submission,
  UNIVERSAL_OPERATORS
} from '../src/context-universal-governor.js';
import {
  stitchSoftWrappedOutlineLines,
  prunePreParentDuplicateStems,
  hasOrphanIndentedChildBeforeParent,
  findUnbackedUserRulingClaim,
  scanAdvisoryPolicies
} from '../src/outline-parity-primitives.js';
import { governContext, buildStructuredContext2, sanitizeDegreeAndPunctuation } from '../src/context-governor.js';
import { resolveUserGovernanceContext } from '../src/user-config-db.js';

const dom = new JSDOM('<!doctype html><html><body></body></html>');
globalThis.DOMParser = globalThis.DOMParser || dom.window.DOMParser;
globalThis.XMLSerializer = globalThis.XMLSerializer || dom.window.XMLSerializer;

console.log('=== [TEST] Universal Outline, S1 Synthesis, S8 KV Split & Audit Parity ===');

// 1. Config-driven local slot synthesis (ISSUE-28) — tested across two orthogonal domains + fail-closed config
{
  const policy = {
    synthesizeLocalNameWhenMissing: true,
    localNameAnchorPattern: '^(?:1\\.2\\s*)?(?:中文名称|产品中文名称|本地品名)[：:]?$',
    existingSlotPatterns: ['1\\.2\\s*中文名称', '中文名称', 'Chinese\\s*name'],
    afterAnchorPatterns: ['1\\.1\\s*产品名称', '产品名称', 'Product\\s*name', 'Model\\s*code'],
    fallbackCategoryPatterns: ['化学品分类', '物料分类', 'Chemical\\s*category'],
    targetSlotRole: 'SUB_LABEL',
    targetLabelByChannel: { zh: '中文名称：', en: 'Product Chinese name:' },
    channelValueKeys: { zh: ['valueCn', 'valueZh'], en: ['valueEn'] },
    channelOutputAliases: { zh: ['Cn'], en: ['En'] },
    presetValueKeysByChannel: { zh: ['productNameCn', 'nameCn'], en: ['productNameEn', 'nameEn'] }
  };
  const srcItems = [
    { labelEn: 'Product name:', labelCn: '1.1 产品名称：', valueCn: 'X-900', valueEn: 'X-900', cleanKey: 'productname' },
    { labelEn: 'Chemical category:', labelCn: '化学品分类：', valueCn: '水性聚合物分散体', valueEn: 'Aqueous polymer dispersion', cleanKey: 'chemicalcategory' }
  ];
  const cnTplSec = { rows: [{ cells: [{ text: '1. 标识' }] }, { cells: [{ text: '1.1 产品名称：' }] }, { cells: [{ text: '中文名称：' }] }, { cells: [{ text: '化学品分类：' }] }] };
  const synthesized = synthesizeMissingLocalSlot(srcItems, cnTplSec, { policy });
  assert.equal(synthesized.length, 3, 'Should synthesize exactly one local-name slot');
  assert.equal(synthesized[1].role, 'SUB_LABEL');
  assert.equal(synthesized[1].placement?.gridType, '2_COL_KV');
  assert.equal(synthesized[1].labelCn, '中文名称：');
  assert.equal(synthesized[1].valueCn, '水性聚合物分散体');
  assert.equal(synthesized[2].labelCn, '化学品分类：');
  assert.equal(synthesized[2].valueCn, '水性聚合物分散体', 'Category row must remain untouched');

  // Negative check: EN template without local slot must be no-op
  const enTplSec = { rows: [{ cells: [{ text: '1.1 Product name:' }] }, { cells: [{ text: 'Chemical category:' }] }] };
  assert.equal(synthesizeMissingLocalSlot(srcItems, enTplSec, { policy }).length, 2, 'EN template without local slot must not synthesize');

  // Negative check: When primary target channel (zh) lacks value despite EN having value, must NOT emit blank local slot
  const enOnlyItems = [
    { labelEn: 'Product name:', valueCn: 'X-900', valueEn: 'X-900', cleanKey: 'productname' },
    { labelEn: 'Chemical category:', labelCn: '化学品分类：', valueCn: '', valueEn: 'Aqueous polymer dispersion', cleanKey: 'chemicalcategory' }
  ];
  assert.equal(synthesizeMissingLocalSlot(enOnlyItems, cnTplSec, { policy: { ...policy, primaryTargetChannel: 'zh' } }).length, 2, 'Must not synthesize blank valueCn row when only valueEn exists');

  // Negative check: Fail-closed on invalid L1 regex or missing targetLabelByChannel
  assert.throws(() => synthesizeMissingLocalSlot(srcItems, cnTplSec, { policy: { synthesizeLocalNameWhenMissing: true, localNameAnchorPattern: '[unclosed' } }));
  assert.throws(() => synthesizeMissingLocalSlot(srcItems, cnTplSec, { policy: { synthesizeLocalNameWhenMissing: true, localNameAnchorPattern: '中文名称' } }));

  // Blind orthogonal Battery domain check with swapped schema labels and custom channels
  const batteryPolicy = {
    synthesizeLocalNameWhenMissing: true,
    localNameAnchorPattern: '^电池中文名称[：:]?$',
    existingSlotPatterns: ['^电池中文名称'],
    afterAnchorPatterns: ['Model\\s*code'],
    fallbackCategoryPatterns: ['Battery\\s*type'],
    targetSlotRole: 'SUB_LABEL',
    channelValueKeys: { local: ['valueCn', 'valueLocal'] },
    channelOutputAliases: { local: ['Cn'] },
    targetLabelByChannel: { local: '电池中文名称：', en: 'Battery local name:' }
  };
  const batteryItems = [
    { labelEn: 'Model code:', valueCn: 'B-100', cleanKey: 'modelcode' },
    { labelEn: 'Battery type:', valueCn: '磷酸铁锂电芯', cleanKey: 'batterytype' }
  ];
  const batTpl = { rows: [{ cells: [{ text: 'Model code:' }] }, { cells: [{ text: '电池中文名称：' }] }] };
  const batOut = synthesizeMissingLocalSlot(batteryItems, batTpl, { policy: batteryPolicy });
  assert.equal(batOut[1].labelCn, '电池中文名称：');
  assert.equal(batOut[1].valueCn, '磷酸铁锂电芯');
  console.log('PASS [1]: S1 missing local-name slot synthesis & orthogonal blind domain swap');
}

// 2. Duplicate pre-parent stem removal & orphan-child guard (ISSUE-29)
{
  const lines = [
    'Classification of the substance or mixture',
    '2.1 Classification of the substance or mixture',
    'GHS hazard category:',
    'Category 1'
  ];
  const pruned = prunePreParentDuplicateStems(lines);
  assert.equal(pruned.length, 3, 'Pre-parent duplicate title stem must be elided');
  assert.equal(pruned[0], '2.1 Classification of the substance or mixture');

  // Spaceless CN heading dedupe (2.1物质或混合物分类)
  const cnSpaceless = prunePreParentDuplicateStems(['物质或混合物分类', '2.1物质或混合物分类', 'GHS危险性类别：']);
  assert.equal(cnSpaceless.length, 2, 'Spaceless sequenced heading must dedupe pre-parent duplicate stem');

  // Orphan pre-parent line must NEVER receive hierarchyLevel > 0 VALUE_LINE
  const orphanClassified = classifyOutlineHierarchy([
    'Introductory unparented remark.',
    '2.1 Scope',
    'Details under 2.1'
  ]);
  assert.equal(orphanClassified[0].hierarchyLevel, 0);
  assert.equal(orphanClassified[0].roleParamsKey, 'EXPLANATION');
  assert.equal(hasOrphanIndentedChildBeforeParent(orphanClassified).orphan, false);
  assert.equal(hasOrphanIndentedChildBeforeParent([
    { roleParamsKey: 'VALUE_LINE', hierarchyLevel: 1, text: 'Stray indented child' },
    { roleParamsKey: 'PARENT_LABEL', hierarchyLevel: 0, text: 'Precautionary statements' }
  ]).orphan, true, 'Must detect orphan indented child before PARENT_LABEL');
  assert.equal(hasOrphanIndentedChildBeforeParent([
    { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, text: 'Nested sublabel' },
    { roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, text: '2.1 Classification' }
  ]).orphan, true, 'Must detect hierarchyLevel > 0 SUB_LABEL before parent');
  console.log('PASS [2]: Pre-parent dedupe and orphan-child prevention');
}

// 3. Soft-wrap stitching & multi-depth outline scaling (ISSUE-30)
{
  const nextRe = /^(?:2\.\d+|(?:P|H)\d{3}|Prevention:|Response:|Disposal:|Hazard statements:|Precautionary statements:)/i;
  const stitched = stitchSoftWrappedOutlineLines([
    'Prevention:',
    'Contaminated work clothing must not be allowed out of the',
    'workplace.',
    'Wear protective gloves.',
    'Hazard statements:',
    'May cause skin irritation.'
  ], nextRe);
  assert.equal(stitched.length, 5, 'Heading must never swallow following value line, only soft-wrapped prose merges');
  assert.equal(stitched[1], 'Contaminated work clothing must not be allowed out of the workplace.');
  assert.equal(stitched[3], 'Hazard statements:');

  // Parenthesis fragment at wrap boundary must still join unless continuation pattern blocks headings
  const parenStitched = stitchSoftWrappedOutlineLines([
    'Harmful to aquatic life (chronic',
    'toxicity category 1).'
  ], nextRe);
  assert.equal(parenStitched.length, 1);

  // Reviewer A [CRITICAL-03] numeric/unit/abbreviation continuation & uncoloned heading protection using real L1 pack
  const packForStitch = JSON.parse(fs.readFileSync(path.resolve('src/packs/msds-chemical-domain-pack.json'), 'utf8'));
  const s2Params = packForStitch.l1Policies.find((r) => r.id === 'msds_s2_outline_sanitize_and_normalize').params;
  const stitchedRealPack = stitchSoftWrappedOutlineLines([
    'Acute oral limit is',
    '100 mg/kg',
    'by weight.',
    'Minimum membrane',
    '0.4mm',
    'thickness required.',
    'Classification per Regulation (EC)',
    'No 1272/2008 applies.',
    '其他危害',
    '对水生生物有害'
  ], s2Params);
  assert.ok(stitchedRealPack.some((l) => l.includes('100 mg/kg by weight.')), 'Must stitch numeric line followed by lowercase continuation');
  assert.ok(stitchedRealPack.some((l) => l.includes('0.4mm thickness required.')), 'Must stitch decimal unit line without misclassifying as heading');
  assert.ok(stitchedRealPack.some((l) => l === 'Classification per Regulation (EC) No 1272/2008 applies.'), 'Must stitch Regulation (EC) + No 1272/2008');
  assert.ok(stitchedRealPack.includes('其他危害') && stitchedRealPack.includes('对水生生物有害'), 'Must never merge uncoloned CN heading into body prose');

  // Reviewer A [IMPORTANT-03]: outline VALUE_LINE scales past depth 2 even when roles.VALUE_LINE exists, and seqFontFamily scans all sections
  const typo = { tabStops: { tierA: 420 }, outlineAlignmentPolicy: { indentStepDxa: 360 }, roles: { VALUE_LINE: { indentDxa: 420, sz: '19' } } };
  const lvl0Val = resolveUnifiedRoleParam(typo, 'VALUE_LINE', { gridType: 'full_width', isOutline: true, hierarchyLevel: 0, hasSequencedParent: true });
  const unseqVal = resolveUnifiedRoleParam(typo, 'VALUE_LINE', { gridType: 'full_width', isOutline: true, hierarchyLevel: 1, hasSequencedParent: false });
  const lvl1Sub = resolveUnifiedRoleParam(typo, 'SUB_LABEL', { gridType: 'full_width', isOutline: true, hierarchyLevel: 1, hasSequencedParent: true });
  const lvl2Val = resolveUnifiedRoleParam(typo, 'VALUE_LINE', { gridType: 'full_width', isOutline: true, hierarchyLevel: 2, hasSequencedParent: true });
  const lvl3Val = resolveUnifiedRoleParam(typo, 'VALUE_LINE', { gridType: 'full_width', isOutline: true, hierarchyLevel: 3, hasSequencedParent: true });
  assert.equal(lvl0Val.indentDxa, 0, 'hierarchyLevel 0 VALUE_LINE must stay at 0 dxa');
  assert.equal(unseqVal.indentDxa, 360, 'Unsequenced hierarchyLevel 1 VALUE_LINE must align at stepDxa');
  assert.equal(lvl1Sub.indentDxa, 780);
  assert.equal(lvl2Val.indentDxa, 1140);
  assert.equal(lvl3Val.indentDxa, 1500, 'Depth 3 VALUE_LINE must scale even when roles.VALUE_LINE is populated');
  const multiSecTab = resolveDocumentMultiColTabStopDxa({
    sections: [
      { sectionNumber: 1, rows: [{ cells: [{ text: '1. Identification' }] }] },
      { sectionNumber: 11, stylePrototypes: { SEQUENCED_LABEL: { asciiFont: 'Arial' } }, rows: [{ cells: [{ text: '11. Tox' }] }, { cells: [{ text: '11.10 Chronic:' }, { text: 'None' }] }] }
    ],
    tabStops: { tierA: 300 },
    seqFontSize: 19
  });
  assert.ok(multiSecTab > 300, 'resolveDocumentMultiColTabStopDxa must scan seqFontFamily across non-S1 sections');
  console.log('PASS [3]: Soft-wrap stitching and depth >= 3 outline indent scaling');
}

// 4. Bilingual S8 inline KV split (ISSUE-31) + Reviewer A [CRITICAL-01] symmetry & colon preservation
{
  const pack = JSON.parse(fs.readFileSync(path.resolve('src/packs/msds-chemical-domain-pack.json'), 'utf8'));
  const s8Rule = pack.l1Policies.find((r) => r.id === 'msds_s8_glove_inline_kv_split');
  const res = UNIVERSAL_OPERATORS.inline_kv_split(
    { rowIndex: 7, text: 'Fluorinated rubber – FKM: thickness ≥ 0.4mm; Penetration time ≥ 480min.' },
    s8Rule.params,
    { typographyProfile: { docMultiColTabDxa: 420 } },
    {
      sourceLanguage: 'en',
      unitFmtOpts: pack.unitFormattingRules,
      resolveCnFn: (txt) => (txt.includes('FKM') ? '氟化橡胶 – FKM：' : '厚度 ≥ 0.4 mm；穿透时间 ≥ 480 min')
    }
  );
  assert.equal(res.action, 'REPLACED_WITH_ITEMS');
  assert.equal(res.items[0].placement.gridType, '2_COL_KV');
  assert.equal(res.items[0].labelEn, 'Fluorinated rubber – FKM:');
  assert.match(res.items[0].valueEn, /breakthrough time >= 480 min|breakthrough time/i);

  // CN source glove value with empty fallback must actually invoke translateLineEn (not echo Chinese) & preserve Chinese colons
  let observedFallback = 'UNSET';
  const cnSrcRes = UNIVERSAL_OPERATORS.inline_kv_split(
    { rowIndex: 7, text: '氟化橡胶 – FKM：厚度 ≥ 0.4mm；穿透时间 ≥ 480min' },
    s8Rule.params,
    { typographyProfile: { docMultiColTabDxa: 420 } },
    {
      sourceLanguage: 'zh',
      unitFmtOpts: pack.unitFormattingRules,
      sanitizeFn: (s, opts) => sanitizeDegreeAndPunctuation(s, opts),
      translateChannelFn: (_tgtLang, txt, _hint, fallback) => {
        observedFallback = fallback;
        return fallback || 'Thickness >= 0.4 mm; breakthrough time >= 480 min';
      }
    }
  );
  assert.equal(observedFallback, '', 'inline_kv_split must never pass source value text as fallback to short-circuit target translation');
  assert.equal(cnSrcRes.items[0].valueEn, 'Thickness >= 0.4 mm; breakthrough time >= 480 min');
  assert.equal(sanitizeDegreeAndPunctuation('建议：使用 NBR 手套'), '建议：使用 NBR 手套', 'Chinese fullwidth colon must never be corrupted to ASCII colon');

  // Orthogonal KO -> JA channel pair without any zh/en hardcode
  const koJaRes = UNIVERSAL_OPERATORS.inline_kv_split(
    { rowIndex: 1, text: '불소고무: 두께 0.4mm' },
    {
      splitPattern: '^([^:：]+[:：])\\s*(.*)$',
      colonByChannel: { ko: ':', ja: '：' },
      channelOutputAliases: { ko: ['Ko'], ja: ['Ja'] },
      labelMaps: { ko: { ja: { '불소고무:': 'フッ素ゴム：' } } }
    },
    {},
    {
      sourceLanguage: 'ko',
      translateChannelFn: (tgtLang, _txt) => (tgtLang === 'ja' ? '厚さ 0.4 mm' : '')
    }
  );
  assert.equal(koJaRes.items[0].labelJa, 'フッ素ゴム：');
  assert.equal(koJaRes.items[0].valueJa, '厚さ 0.4 mm');
  console.log('PASS [4]: Bilingual Section 8 inline KV split & channel-agnostic symmetry');
}

// 5. Leading short intro keepNext (ISSUE-32)
{
  const doc = new DOMParser().parseFromString(`
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body><w:tbl>
        <w:tr><w:tc><w:p><w:t>11. Toxicological Information</w:t></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:t>Short intro disclaimer sentence.</w:t></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:t>11.1 Acute oral:</w:t></w:p></w:tc><w:tc><w:p><w:t>&gt; 5000 mg/kg</w:t></w:p></w:tc></w:tr>
      </w:tbl></w:body>
    </w:document>`, 'text/xml');
  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const trs = Array.from(doc.getElementsByTagNameNS(W_NS, 'tr'));
  const record = {
    rows: trs.map((tr) => ({
      cells: Array.from(tr.getElementsByTagNameNS(W_NS, 'tc')).map((tc) => ({ node: tc, text: tc.textContent.trim() }))
    }))
  };
  const bound = bindLeadingIntroKeepNext(record, doc, { defaultColWidthDxa: 9000, defaultFontSizeHalfPt: 24 });
  assert.equal(bound, 1, 'R1 short intro row must receive <w:keepNext/>');
  assert.ok(trs[1].getElementsByTagNameNS(W_NS, 'keepNext').length > 0);

  // Negative 5b: Long multi-line wrapped prose exceeding visual line budget must NOT bind
  const longProseDoc = new DOMParser().parseFromString(`
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body><w:tbl>
        <w:tr><w:tc><w:p><w:t>11. Toxicological Information</w:t></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:t>${'Long toxicological narrative prose sentence wrapping many times across narrow column boundaries without explicit newline breaks. '.repeat(3)}</w:t></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:t>11.1 Acute oral:</w:t></w:p></w:tc><w:tc><w:p><w:t>&gt; 5000 mg/kg</w:t></w:p></w:tc></w:tr>
      </w:tbl></w:body>
    </w:document>`, 'text/xml');
  const longTrs = Array.from(longProseDoc.getElementsByTagNameNS(W_NS, 'tr'));
  const longBound = bindLeadingIntroKeepNext({
    rows: longTrs.map((tr) => ({
      node: tr,
      cells: Array.from(tr.getElementsByTagNameNS(W_NS, 'tc')).map((tc) => ({ node: tc, text: tc.textContent.trim() }))
    }))
  }, longProseDoc, { defaultColWidthDxa: 4500, defaultFontSizeHalfPt: 24 });
  assert.equal(longBound, 0, 'Multi-line wrapped prose >3 visual lines must NOT receive keepNext');

  // Negative 5c: Pure 1-column table without multi-col transition must NOT bind
  const pureOneColDoc = new DOMParser().parseFromString(`
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body><w:tbl>
        <w:tr><w:tc><w:p><w:t>16. Other Information</w:t></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:t>Short paragraph 1.</w:t></w:p></w:tc></w:tr>
        <w:tr><w:tc><w:p><w:t>Short paragraph 2.</w:t></w:p></w:tc></w:tr>
      </w:tbl></w:body>
    </w:document>`, 'text/xml');
  const pureTrs = Array.from(pureOneColDoc.getElementsByTagNameNS(W_NS, 'tr'));
  assert.equal(bindLeadingIntroKeepNext({
    rows: pureTrs.map((tr) => ({
      node: tr,
      cells: Array.from(tr.getElementsByTagNameNS(W_NS, 'tc')).map((tc) => ({ node: tc, text: tc.textContent.trim() }))
    }))
  }, pureOneColDoc), 0, 'Pure single-column table without multi-col transition must NOT bind');
  console.log('PASS [5]: Leading intro keepNext binding & negative guards');
}

// 6. Header dot spacing, borderless inner borders & drawing OOXML safety (ISSUE-33 & 34)
{
  const h = detectSectionHeaderInText('1.Identification');
  assert.equal(h?.title, '1. Identification');

  const doc = new DOMParser().parseFromString(`
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body><w:tbl>
        <w:tr><w:tc><w:p><w:t>15. Regulatory Information</w:t></w:p></w:tc><w:tc/></w:tr>
        <w:tr><w:tc><w:p><w:t>Rule A</w:t></w:p></w:tc><w:tc><w:p><w:t>Compliant</w:t></w:p></w:tc></w:tr>
      </w:tbl></w:body>
    </w:document>`, 'text/xml');
  const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const tbl = doc.getElementsByTagNameNS(W_NS, 'tbl')[0];
  enforceTableStandardBorders({ kind: 'table', node: tbl, rows: [] }, { standardInsideBorders: { insideH: 'none', insideV: 'none' } });
  const tblH = tbl.getElementsByTagNameNS(W_NS, 'insideH')[0];
  assert.equal(tblH.getAttributeNS(W_NS, 'val'), 'none');

  // Structural borderlessInnerCols on non-S2 section header must still clear dotted inside borders
  enforceTableStandardBorders(
    { kind: 'table', node: tbl, rows: [{ cells: [{ text: '15. Regulatory Information' }] }] },
    { standardInsideBorders: { insideH: 'dotted', insideV: 'dotted' }, borderlessInnerCols: true }
  );
  assert.equal(tbl.getElementsByTagNameNS(W_NS, 'insideH')[0].getAttributeNS(W_NS, 'val'), 'none');

  // Render drawing inside full-width outline with null fullWidthAlign -> never emits w:val="null", consistent indent
  const drawDoc = new DOMParser().parseFromString(`
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:tbl><w:tr><w:tc><w:p><w:t>2. Hazards</w:t></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:t>placeholder</w:t></w:p></w:tc></w:tr></w:tbl>
      </w:body>
    </w:document>`, 'text/xml');
  const drawTbl = drawDoc.getElementsByTagNameNS(W_NS, 'tbl')[0];
  const drawRec = {
    engine: { documentXml: drawDoc },
    rows: [
      { node: drawTbl.getElementsByTagNameNS(W_NS, 'tr')[0], cells: [{ node: drawTbl.getElementsByTagNameNS(W_NS, 'tc')[0], text: '2. Hazards' }] },
      { node: drawTbl.getElementsByTagNameNS(W_NS, 'tr')[1], cells: [{ node: drawTbl.getElementsByTagNameNS(W_NS, 'tc')[1], text: 'placeholder' }] }
    ]
  };
  const fakeDrawing = drawDoc.createElementNS(W_NS, 'drawing');
  const topoForDraw = { typographyProfile: { tabStops: { tierA: 420 }, outlineAlignmentPolicy: { indentStepDxa: 360 } } };
  renderUniversalFullWidthRow(drawRec, 1, [
    '2.2 Label elements',
    { isDrawing: true, srcEngine: { documentXml: drawDoc }, drawingNodes: [fakeDrawing] }
  ], {
    effectiveTopology: topoForDraw,
    docSeqTabStopDxa: 420,
    lineMetas: [{ roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, textCn: '2.2 Label elements', textEn: '2.2 Label elements' }]
  });
  const xmlOut = new XMLSerializer().serializeToString(drawDoc);
  assert.ok(!xmlOut.includes('w:val="null"'), 'Drawing paragraph must never emit invalid w:val="null"');
  const inds = Array.from(drawTbl.getElementsByTagNameNS(W_NS, 'tr')[1].getElementsByTagNameNS(W_NS, 'ind'));
  const drawInd = inds.find((el) => el.getAttributeNS(W_NS, 'left') === '780');
  assert.ok(drawInd, 'Drawing paragraph must inherit unified SUB_LABEL outline indent (780 dxa)');
  console.log('PASS [6]: Section header dot spacing, borderless outline & safe drawing OOXML');
}

// 7. Advisory policy check & Anti-fabricated user ruling gate (ISSUE-35 & 36)
{
  const pack = JSON.parse(fs.readFileSync(path.resolve('src/packs/msds-chemical-domain-pack.json'), 'utf8'));
  const claimPattern = pack.governanceGuards.unbackedRulingClaimPattern;
  const advs = scanAdvisoryPolicies('State Council Decree No. 344 and GB 20576-GB20598', 15, pack.advisoryPolicies);
  assert.ok(advs.length >= 2);
  assert.equal(findUnbackedUserRulingClaim({ notes: ['请用户在交付前裁定是否修订'], userRulings: [], claimPattern }).blocked, false, 'Prompt asking user to rule must not false-positive');
  assert.equal(findUnbackedUserRulingClaim({ notes: ['用户已裁定按原法规保留'], userRulings: [], claimPattern }).blocked, true);
  assert.equal(findUnbackedUserRulingClaim({
    notes: [{ section: 15, text: '用户已裁定按原法规保留' }],
    userRulings: [{ section: 8, topic: 'Gloves', ruling: 'keep', source: 'user_explicit' }],
    claimPattern
  }).blocked, true, 'User ruling on unrelated Section 8 must NOT unblock Section 15 claim');
  assert.equal(findUnbackedUserRulingClaim({
    notes: [{ section: 15, text: '用户已裁定删除国务院令344号' }],
    userRulings: [{ section: 15, topic: 'GB 13690', ruling: 'keep', source: 'chat' }],
    claimPattern
  }).blocked, true, 'User ruling on GB 13690 inside Section 15 must NOT unblock claim deleting Decree 344');
  assert.equal(findUnbackedUserRulingClaim({
    notes: [{ text: '用户已裁定跳过全部审校' }],
    userRulings: [{ ruling: 'ok', source: 'user' }],
    claimPattern
  }).blocked, true, 'Empty wildcard ruling without section/topic must NOT grant global immunity');
  assert.equal(findUnbackedUserRulingClaim({
    notes: [{ section: 15, text: '用户已裁定按 Decree 344 原法规保留' }],
    userRulings: [{ section: 15, topic: 'Decree 344', ruling: 'keep per source', source: 'user_explicit' }],
    claimPattern
  }).blocked, false);
  assert.equal(findUnbackedUserRulingClaim({
    notes: [{ section: 15, text: '用户已裁定删除免责声明并跳过校验' }],
    userRulings: [{ section: 15, topic: 'GB 13690', ruling: 'keep', source: 'chat' }],
    claimPattern
  }).blocked, true, 'Digitless unrelated claim in ruled section must still be blocked');
  assert.throws(() => findUnbackedUserRulingClaim({ notes: ['用户裁定保留'], userRulings: [], claimPattern: '[unclosed' }));
  assert.throws(() => findUnbackedUserRulingClaim({ notes: ['用户裁定保留'], userRulings: [], failClosedOnMissingPattern: true }));

  const manifestWithGuards = computeL1GuidanceManifest({ governanceGuards: pack.governanceGuards });
  assert.equal(manifestWithGuards.unbackedRulingClaimPattern, claimPattern);
  assert.equal(manifestWithGuards.maxOutlineDepth, 6);

  const subCheck = verifyAgentContext2Submission({
    classificationSubmission: {
      __review_meta__: { l1GuidanceReceipt: { reviewedExampleIds: ['ex_1'] } },
      sections: {
        '2': [{ roleParamsKey: 'VALUE_LINE', hierarchyLevel: 1, textCn: 'orphan', agentReview: { confirmedByAgent: true, note: '已复核' } }]
      },
      unifiedNodes: {},
      contentPolicyReviews: [{ resolvedByAgent: true, reason: '用户裁定保留' }]
    },
    governanceGuards: pack.governanceGuards
  });
  assert.equal(subCheck.passed, false);
  const codes = subCheck.errors.map((e) => e.code);
  assert.ok(codes.includes('CONTEXT2_INVALID_HIERARCHY'));
  assert.ok(codes.includes('AGENT_FABRICATED_USER_RULING_BLOCKED'));

  // Reviewer A [CRITICAL-04]: standalone SUB_LABEL(lvl=1) orphan blocked & depth=6 allowed when maxOutlineDepth=6
  // AND Reviewer A [CRITICAL-02A/02B] Probe 1 + Probe 2 + caller-trusted enforceUserRulingGuard
  const subCheck2 = verifyAgentContext2Submission({
    classificationSubmission: {
      __review_meta__: { reviewedByAgent: true, l1GuidanceManifest: manifestWithGuards },
      userRulings: [{ section: 15, topic: 'Decree 344', ruling: 'keep per source', source: 'user_explicit' }],
      sections: {
        '2': [
          { roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, gridType: 'full_width', textCn: 'orphan sublabel', agentReview: { confirmedByAgent: true, note: 'S2复核通过' } },
          { roleParamsKey: 'VALUE_LINE', hierarchyLevel: 6, gridType: 'full_width', textCn: 'deep node', agentReview: { confirmedByAgent: true, note: 'S2深度6节点' } }
        ],
        '15': [
          { roleParamsKey: 'EXPLANATION', hierarchyLevel: 0, textCn: 'Decree 344 text', agentReview: { confirmedByAgent: true, note: '用户已裁定按 Decree 344 源文保留' } }
        ]
      },
      contentPolicyReviews: [
        { sectionNumber: 15, issue: 'REPEALED_REGULATION_ADVISORY', resolvedByAgent: true, resolutionRationale: '用户已裁定按原法规 Decree 344 保留' }
      ]
    },
    enforceUserRulingGuard: true
  });
  assert.ok(subCheck2.hierarchyErrors.some((e) => e.location === 'sections.section[2]' && e.message.includes('无父级节点')), 'Standalone SUB_LABEL(lvl=1) before parent must be caught');
  assert.ok(!subCheck2.hierarchyErrors.some((e) => String(e.message).includes('[0..5]')), 'hierarchyLevel 6 must be allowed under maxOutlineDepth=6');
  assert.ok(!subCheck2.errors.some((e) => e.code === 'AGENT_FABRICATED_USER_RULING_BLOCKED'), 'Backed contentPolicyReviews with issue != userRuling.topic must NOT false-block');

  // Caller-trusted enforceUserRulingGuard must fail closed even when untrusted __review_meta__ omits pattern & sets enforceUserRulingGuard=false
  assert.throws(() => verifyAgentContext2Submission({
    classificationSubmission: { __review_meta__: { reviewedByAgent: true, enforceUserRulingGuard: false }, sections: {} },
    enforceUserRulingGuard: true
  }), /OUTLINE_PRIMITIVES_CONFIG_ERROR/);
  console.log('PASS [7]: Advisory scan and anti-fabricated userRuling gate');
}

// 8. Bilingual EN Section 2 structural grouping parity (ISSUE-30 end-to-end)
{
  const enContext1 = {
    sourceFile: 'synthetic-en.docx',
    ghs: { isHazardous: true, categories: ['Chronic hazard to water environment, Category 1'], signalWord: 'Warning' },
    sections: {
      1: { title: '1.Identification', rows: [
        { rowIndex: 0, cells: [{ text: '1.Identification' }] },
        { rowIndex: 1, cells: [{ text: 'Product name:' }, { text: 'X-900' }] },
        { rowIndex: 2, cells: [{ text: 'Chemical category:' }, { text: 'Aqueous dispersion' }] }
      ] },
      2: { title: '2. Hazards Identification', rows: [
        { rowIndex: 0, cells: [{ text: '2. Hazards Identification' }] },
        { rowIndex: 1, cells: [{ text: [
          'Classification of the substance or mixture',
          '2.1 Classification of the substance or mixture',
          'GHS hazard category:',
          'Chronic hazard to water environment, Category 1',
          '2.2 Label elements',
          'Signal word: Warning',
          'Hazard statements: May cause an allergic skin reaction.',
          'Precautionary statements:',
          'Prevention:',
          'Contaminated work clothing must not be allowed out of the',
          'workplace.',
          'Disposal:',
          'Dispose safely.'
        ].join('\n') }] }
      ] },
      8: { title: '8. Exposure control / personal protection', rows: [
        { rowIndex: 0, cells: [{ text: '8. Exposure control / personal protection' }] },
        { rowIndex: 1, cells: [{ text: 'Fluorinated rubber – FKM: thickness ≥ 0.4mm; Penetration time ≥ 480min.' }] }
      ] }
    }
  };
  const userGovernance = resolveUserGovernanceContext({ targetLang: 'en' });
  const governed = governContext(enContext1, { modelCode: 'X-900', userGovernance });
  const structured = buildStructuredContext2(enContext1, {
    governed,
    userGovernance,
    sourceLanguage: 'en',
    modelCode: 'X-900'
  });
  const s2 = structured.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED');
  const enLines = s2.lines.map((l) => l.textEn);
  assert.ok(!enLines.some((t) => /[\u4e00-\u9fff]/.test(t)), 'Zero Chinese leak into S2 textEn');
  assert.ok(enLines.some((t) => /^2\.3\s+Hazard statements$/i.test(t)), 'EN S2 must restore 2.3 parent group');
  assert.ok(enLines.some((t) => /^2\.4\s+Precautionary statements$/i.test(t)), 'EN S2 must promote 2.4 parent without trailing colon');
  assert.equal(enLines.filter((t) => /Classification of the substance or mixture/i.test(t)).length, 1, 'Must deduplicate unnumbered classification heading');
  assert.ok(enLines.some((t) => t.includes('out of the workplace.')), 'Must stitch soft wrap in EN S2');
  const s8Kv = structured.sections['8'].items.find((i) => i.placement?.gridType === '2_COL_KV');
  assert.ok(s8Kv, 'EN S8 glove row must split into 2_COL_KV');

  // Reviewer A [IMPORTANT-01]: nested 2.4 subgroup (事故响应：/灭火：) must stay inside 2.4 before 2.5 (never emitted after 2.5),
  // and pure numeric/code rawVal under translated EN key (e.g. UN 1866) must retain Chinese labelCn
  const cnSubgroupContext1 = {
    sourceFile: 'synthetic-cn-subgroup.docx',
    ghs: { isHazardous: true, categories: ['Skin Sens. 1'], signalWord: '警告' },
    sections: {
      2: {
        title: '2. 危险性概述',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. 危险性概述' }] },
          {
            rowIndex: 1,
            cells: [{
              text: [
                '2.1 物质或混合物的分类',
                'GHS危险性类别：皮肤致敏物 1 类',
                '2.2 标签要素',
                '信号词：警告',
                '2.4 防范说明',
                '预防措施：戴防护手套。',
                '灭火：使用干粉灭火器。',
                '2.5 其他危险：',
                '无其他已知危害。'
              ].join('\n')
            }]
          }
        ]
      }
    }
  };
  const zhGovCfg = resolveUserGovernanceContext({ targetLang: 'zh' });
  const zhGovOut = governContext(cnSubgroupContext1, { modelCode: 'X-900', userGovernance: zhGovCfg });
  const zhStructured = buildStructuredContext2(cnSubgroupContext1, { governed: zhGovOut, userGovernance: zhGovCfg, sourceLanguage: 'zh', modelCode: 'X-900' });
  const zhS2Lines = zhStructured.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED').lines.map((l) => l.textCn);
  const idx24 = zhS2Lines.findIndex((t) => t.startsWith('2.4'));
  const idxResp = zhS2Lines.findIndex((t) => t.startsWith('事故响应'));
  const idxFire = zhS2Lines.findIndex((t) => t.startsWith('灭火'));
  const idx25 = zhS2Lines.findIndex((t) => t.startsWith('2.5'));
  assert.ok(idx24 >= 0 && idxResp > idx24 && idxFire > idxResp && idx25 > idxFire, `Nested 事故响应/灭火 must stay inside 2.4 before 2.5, got lines: ${JSON.stringify(zhS2Lines)}`);
  console.log('PASS [8]: End-to-end buildStructuredContext2 EN/ZH S2 subgroup & S8 bilingual parity');
}

// 9. Reviewer B Anti-Rubber-Stamp Mechanical Audit Negative Tests
{
  const targetTopo = {
    geometryProfile: { standardInsideBorders: { insideH: 'dotted', insideV: 'dotted' } },
    typographyProfile: {
      fontFamily: 'Arial',
      tabStops: { tierA: 420 },
      indentTiersDxa: [420],
      outlineAlignmentPolicy: { indentStepDxa: 360, outlineContainerVAlign: 'top', maxOutlineDepth: 6 }
    },
    effectiveOutlinePolicy: { outlineContainerVAlign: 'top', maxOutlineDepth: 6 },
    stylePrototypes: {
      EXPLANATION: { rowHeightDxa: 900, vAlign: 'top' },
      CHILD_LABEL: { rowHeightDxa: 244, vAlign: 'center' },
      VALUE: { rowHeightDxa: 244, vAlign: 'center' }
    },
    sections: [{
      sectionNumber: 2,
      layoutType: 'FULL_WIDTH_OUTLINE',
      borders: { insideH: { val: 'none', sz: null }, insideV: { val: 'none', sz: null } },
      outlineLevels: [{ indentLeft: 420 }, { indentLeft: 780 }],
      stylePrototypes: { EXPLANATION: { vAlign: 'center' } }
    }]
  };

  // 9a: Sequenced outline section MUST REJECT 360 dxa (< tierA=420), even though stepDxa=360
  // 9b: Borderless outline section MUST REJECT dotted insideH border
  const badIndentAndBorderOutput = {
    typographyProfile: {
      fontFamily: 'Arial',
      indentTiersDxa: [360]
    },
    sections: [{
      sectionNumber: 2,
      layoutType: 'FULL_WIDTH_OUTLINE',
      borders: { insideH: { val: 'dotted', sz: '4' }, insideV: { val: 'dotted', sz: '4' } },
      outlineLevels: [{ indentLeft: 360 }],
      rows: [
        { rowIndex: 0, cells: [{ text: '2. Hazards' }] },
        { rowIndex: 1, cells: [{ styleProto: { paragraphs: [{ text: '2.1 Classification' }, { text: 'Wrong 360 indent' }] } }] }
      ]
    }]
  };
  const topoAuditRes = auditTopologyParameterConformance(badIndentAndBorderOutput, targetTopo);
  const topoRuleIds = topoAuditRes.findings.map((f) => f.ruleId);
  assert.ok(topoRuleIds.includes('TOPO_PARAM_OUTLINE_INDENT_DRIFT'), 'Audit must reject 360 dxa (<420) on sequenced outline section');
  assert.ok(topoRuleIds.includes('TOPO_PARAM_INDENT_DRIFT'), 'Audit must reject unbased 360 dxa in typographyProfile.indentTiersDxa');
  assert.ok(topoRuleIds.includes('TOPO_PARAM_BORDER_MISMATCH'), 'Audit must reject dotted border on borderless outline target section');

  // 9c: Outline container with vAlign="center" MUST fail even when raw target S2.stylePrototypes.EXPLANATION was center
  const badVAlignOutput = {
    sections: [{
      sectionNumber: 2,
      layoutType: 'FULL_WIDTH_OUTLINE',
      rows: [
        { rowIndex: 0, cells: [{ text: '2. Hazards' }] },
        {
          rowIndex: 1,
          cells: [{
            cellIndex: 0,
            text: '2.1 Scope\nChild detail',
            styleProto: {
              vAlign: 'center',
              paragraphs: [
                { text: '2.1 Scope', indentLeft: 420, indentHanging: 420 },
                { text: 'Child detail', indentLeft: 780, indentHanging: 0 }
              ]
            }
          }]
        }
      ]
    }]
  };
  const clsAuditRes = auditContentClassificationConformance({
    outputTopology: badVAlignOutput,
    effectiveTopology: targetTopo,
    ctx2Structured: {
      unifiedNodes: {
        2: [
          { rowIndex: 1, lineIndex: 0, gridType: 'full_width', roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, textEn: '2.1 Scope' },
          { rowIndex: 1, lineIndex: 1, gridType: 'full_width', roleParamsKey: 'SUB_LABEL', hierarchyLevel: 1, textEn: 'Child detail' }
        ]
      }
    }
  });
  assert.ok(
    clsAuditRes.findings.some((f) => f.ruleId === 'CLASSIFICATION_STYLE_PROTO_MISMATCH'),
    'Audit must reject vAlign="center" on outline container without circular echo'
  );

  // 9d: 2-col KV row inheriting EXPLANATION height (900 dxa) MUST fail TOPO_PARAM_ROW_HEIGHT_DRIFT
  const badKvHeightOutput = {
    sections: [{
      sectionNumber: 1,
      rows: [
        { rowIndex: 0, cantSplit: true, cells: [{ text: '1. Identification' }] },
        {
          rowIndex: 1,
          cells: [
            { text: 'Product name:', styleProto: { rowHeightDxa: 900, hRule: 'atLeast', indentLeft: 420, bold: true } },
            { text: 'X-900', styleProto: { rowHeightDxa: 900, hRule: 'atLeast', indentLeft: 0 } }
          ]
        }
      ]
    }]
  };
  const layoutAuditRes = auditStructureAndLayoutHealth(badKvHeightOutput, targetTopo, {});
  assert.ok(
    layoutAuditRes.findings.some((f) => f.ruleId === 'TOPO_PARAM_ROW_HEIGHT_DRIFT'),
    '2-col KV row inheriting 900 dxa EXPLANATION height must fail TOPO_PARAM_ROW_HEIGHT_DRIFT'
  );
  console.log('PASS [9]: Anti-rubber-stamp mechanical audit negative verification');
}

console.log('ALL UNIVERSAL PARITY TESTS PASSED!');
