import assert from 'node:assert/strict';
import fs from 'node:fs';
import { runEffectiveTopologyAuditSsotTests } from './test_effective_topology_audit_ssot.mjs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import { JSDOM } from 'jsdom';

import { synthesizeMissingLocalSlot } from '../src/local-slot-synthesizer.js';
import { foldUnmatchedChildItems } from '../src/unmatched-child-folding.js';
import {
  resolveUnifiedRoleParam,
  resolveDocumentMultiColTabStopDxa,
  buildUnifiedClassificationNode
} from '../src/topology-classification-schema.js';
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
  discoverMatchingPolicies,
  normalizeOutlineLines,
  sanitizeDegreeAndPunctuation as sanitizeUniversalDegreeAndPunctuation,
  healTargetSpacing,
  UNIVERSAL_OPERATORS
} from '../src/context-universal-governor.js';
import { mergeUnitFormattingRules, resolveChannelUnitPolicy } from '../src/channel-symbol-primitives.js';
import { auditContext2 } from '../scripts/audit_context2_accuracy.mjs';
import { materializeRestructuredRowItems } from '../src/context2-row-restructure.js';
import { prunePromotedParentEmptyValues } from '../src/outline-parity-primitives.js';
import {
  resolveEffectiveTableInsideBorders,
  classifySingleColTableStructure,
  isTableExplicitlyBorderless
} from '../src/topology-border-primitives.js';
import { recognizeTemplateTopology, buildTemplateProfile } from '../src/template-topology-recognizer.js';
import { createWorkSession, saveSession, morphToFullWidth, registerL1ConfigProvider, inspectTemplateSchema } from '../src/template-editor.js';
import { shouldAllowRowRestructureOverride } from '../src/context2-row-restructure.js';
import {
  normalizeUnitGroundingStr,
  extractGhsHazardCodes,
  auditNonHazS2SourceGrounding,
  lintSourceGrounding
} from '../scripts/lint_source_grounding.mjs';
import { compileTopologyOps } from '../src/topology-matcher.js';
import {
  stitchSoftWrappedOutlineLines,
  prunePreParentDuplicateStems,
  hasOrphanIndentedChildBeforeParent,
  findUnbackedUserRulingClaim,
  scanAdvisoryPolicies,
  consolidateOutlineNoteBlocks,
  buildOutlineGroupHierarchyHints
} from '../src/outline-parity-primitives.js';
import { governContext, buildStructuredContext2, sanitizeDegreeAndPunctuation, translateChemicalTerm, translateSection3Notes, loadDomainPack } from '../src/context-governor.js';
import * as userConfigDbModule from '../src/user-config-db.js';
import { resolveUserGovernanceContext, saveUserGovernancePolicy, saveUserLabelMapping, closeUserConfigDb } from '../src/user-config-db.js';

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
  assert.equal(cnSrcRes.items[0].valueEn, 'Thickness ≥ 0.4 mm; breakthrough time ≥ 480 min');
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

// 10. Structural isolation of pre_outline rules from multi-col grids (ISSUE-37 Part A) — blind domain + MSDS S3 + S2 counter-check
{
  const policyRule = {
    id: 'generic_outline_sanitizer',
    stage: 'pre_outline',
    priority: 10,
    match: {
      excludeMultiCol: true,
      maxCellCount: 2,
      allowedSections: [2],
      textPattern: 'Precautionary\\s*statements|GHS|Classification'
    },
    op: 'text_replace_and_split',
    params: {}
  };
  // Blind orthogonal BOM 3-col table with keyword footnote -> MUST be excluded
  assert.equal(
    discoverMatchingPolicies('pre_outline', {
      text: '5. BOM Spec\nPart\nPrecautionary statements: keep dry',
      sectionNumber: 5,
      cellCount: 3,
      hasMultiCol: true
    }, [policyRule]).length,
    0,
    '3-col Section 5 BOM table with keyword note must NOT match pre_outline rule'
  );
  // 3-col Section 2 custom table -> MUST still be excluded by excludeMultiCol + maxCellCount
  assert.equal(
    discoverMatchingPolicies('pre_outline', {
      text: '2. Grid Spec\nGHS',
      sectionNumber: 2,
      cellCount: 3,
      hasMultiCol: true
    }, [policyRule]).length,
    0,
    '3-col Section 2 grid must still be excluded by excludeMultiCol/maxCellCount'
  );
  // Genuine single-column Section 2 outline -> MUST match normally
  assert.equal(
    discoverMatchingPolicies('pre_outline', {
      text: '2. Hazards Identification\nGHS classification: None',
      sectionNumber: 2,
      cellCount: 1,
      hasMultiCol: false
    }, [policyRule]).length,
    1,
    'Genuine single-col Section 2 outline MUST match pre_outline rule'
  );

  // Full buildStructuredContext2 on synthetic S3 with 3-col table + GHS footnote
  const s3WithGhsNoteC1 = {
    sourceLanguage: 'zh',
    fileName: 'synth_s3_ghs.docx',
    sections: {
      1: {
        sectionNumber: 1,
        title: '1. 标识',
        rows: [{ rowIndex: 0, cells: [{ text: '1. 标识' }] }, { rowIndex: 1, cells: [{ text: '1.1 产品名称：' }, { text: 'X-900' }] }]
      },
      3: {
        sectionNumber: 3,
        title: '3. 成分/组成资料',
        rows: [
          { rowIndex: 0, cells: [{ text: '3. 成分/组成资料' }] },
          { rowIndex: 1, cells: [{ text: '3.1 产品类型：' }, { text: '混合物' }] },
          { rowIndex: 2, cells: [{ text: '化学品名称' }, { text: 'CAS编号' }, { text: '%（w/w）' }] },
          { rowIndex: 3, cells: [{ text: '丙烯酸聚合物\n水' }, { text: '商业机密\n7732-18-5' }, { text: '>40\n>40' }] },
          { rowIndex: 4, cells: [{ text: '丙烯酸聚合物GHS危险性分类：不适用\nGHS分类：类别3' }] }
        ]
      }
    },
    components: [
      { name: '丙烯酸聚合物', cas: '商业机密', concentration: '>40' },
      { name: '水', cas: '7732-18-5', concentration: '>40' }
    ],
    componentsNotes: ['丙烯酸聚合物GHS危险性分类：不适用\nGHS分类：类别3'],
    ghs: { isHazardous: false }
  };
  const ugZh = resolveUserGovernanceContext({ targetLang: 'en' });
  const builtS3 = buildStructuredContext2(s3WithGhsNoteC1, {
    targetLang: 'en',
    targetLanguages: ['zh', 'en'],
    userGovernance: ugZh,
    userPolicy: ugZh.policy
  });
  const s3Roles = builtS3.sections['3'].items.map((it) => it.role);
  assert.ok(!s3Roles.includes('FULL_WIDTH_STRUCTURED'), 'Section 3 multi-col table must NOT collapse into FULL_WIDTH_STRUCTURED');
  assert.ok(s3Roles.includes('TABLE_HEADER') && s3Roles.includes('COMPONENT_ROW'), 'Section 3 must retain TABLE_HEADER + COMPONENT_ROW');
  assert.equal(builtS3.sections['3'].items.filter((i) => i.role === 'COMPONENT_ROW').length, 2, 'Parallel multiline rows must split into 2 COMPONENT_ROWs');

  // 10b: Fail-Closed checks on missing cellCount / hasMultiCol / null or empty sectionNumber
  assert.equal(
    discoverMatchingPolicies('pre_outline', { text: 'GHS classification', sectionNumber: 2 }, [policyRule]).length,
    0,
    'Missing geometry (cellCount & hasMultiCol) must fail closed under excludeMultiCol/maxCellCount'
  );
  assert.equal(
    discoverMatchingPolicies('pre_outline', { text: 'GHS classification', sectionNumber: 2, hasMultiCol: false, cellCount: null }, [policyRule]).length,
    0,
    'null cellCount must fail closed under maxCellCount (must not coerce to 0)'
  );
  const zeroAllowedRule = { id: 'sec0', stage: 'pre_outline', match: { allowedSections: [0], textPattern: 'foo' }, op: 'text_replace_and_split', params: {} };
  assert.equal(
    discoverMatchingPolicies('pre_outline', { text: 'foo', sectionNumber: null }, [zeroAllowedRule]).length,
    0,
    'null sectionNumber must NOT match allowedSections: [0]'
  );
  assert.equal(
    discoverMatchingPolicies('pre_outline', { text: 'foo', sectionNumber: '' }, [zeroAllowedRule]).length,
    0,
    'empty-string sectionNumber must NOT match allowedSections: [0]'
  );
  console.log('PASS [10]: Structural pre_outline isolation, Fail-Closed symmetry & blind multi-col preservation');
}

// 11. Agent explicit row-restructure override over stale FULL_WIDTH_STRUCTURED (ISSUE-37 Part B)
{
  const fwExisting = [
    { rowIndex: 0, role: 'SECTION_HEADER', textCn: '3. 成分/组成资料' },
    { rowIndex: 1, role: 'FULL_WIDTH_STRUCTURED', lines: [{ lineIndex: 1, textCn: 'flat' }] }
  ];
  // 11a: Positive override when fwSubNodes is empty and explicit restructured multi-col nodes exist
  assert.equal(
    shouldAllowRowRestructureOverride({
      hasFullWidthItem: true,
      fwSubNodes: [],
      sectionKey: '3',
      existingItems: fwExisting,
      unifiedNodes: [
        { sectionNumber: 3, rowIndex: 0, lineIndex: null, gridType: 'header', roleParamsKey: 'SECTION_HEADER', textCn: '3. 成分/组成资料' },
        { sectionNumber: 3, rowIndex: 2, lineIndex: null, gridType: 'multi_col', roleParamsKey: 'COMPONENT_ROW', cellsCn: ['水', '7732-18-5', '50%'], restructuredByAgent: true }
      ],
      activeSubmission: { restructuredSections: ['3'] }
    }),
    true,
    'Explicit restructured unifiedNodes with empty fwSubNodes MUST override stale fw'
  );
  // 11b: Negative FP guard when section still uses line-by-line fwSubNodes
  assert.equal(
    shouldAllowRowRestructureOverride({
      hasFullWidthItem: true,
      fwSubNodes: [{ lineIndex: 1, textCn: '2.1 Classification' }],
      sectionKey: '2',
      existingItems: fwExisting,
      unifiedNodes: [
        { sectionNumber: 2, rowIndex: 0, lineIndex: null, roleParamsKey: 'SECTION_HEADER', textCn: '2. Hazards' },
        { sectionNumber: 2, rowIndex: 1, lineIndex: 1, gridType: 'full_width', textCn: '2.1 Classification' }
      ],
      activeSubmission: {}
    }),
    false,
    'Normal outline section with fwSubNodes must NOT trigger row restructure override'
  );
  // 11c: Negative FP guard when Stage A fw unifiedNodes only carries lineIndex != null body nodes
  assert.equal(
    shouldAllowRowRestructureOverride({
      hasFullWidthItem: true,
      fwSubNodes: [],
      sectionKey: '2',
      existingItems: fwExisting,
      unifiedNodes: [
        { sectionNumber: 2, rowIndex: 0, lineIndex: null, roleParamsKey: 'SECTION_HEADER', textCn: '2. Hazards' },
        { sectionNumber: 2, rowIndex: 1, lineIndex: 1, gridType: 'full_width', textCn: '2.1 Classification' }
      ],
      activeSubmission: {}
    }),
    false,
    'Untouched line-indexed unifiedNodes must NOT accidentally wipe FULL_WIDTH_STRUCTURED'
  );
  // 11d: Positive hasBodyRowPayload with labelText/valueText/gridType even without explicit restructuredSections flag
  assert.equal(
    shouldAllowRowRestructureOverride({
      hasFullWidthItem: true,
      fwSubNodes: [],
      sectionKey: '11',
      existingItems: fwExisting,
      unifiedNodes: [
        { sectionNumber: 11, rowIndex: 0, lineIndex: null, gridType: 'header', roleParamsKey: 'SECTION_HEADER', textCn: '11. Toxicity' },
        { sectionNumber: 11, rowIndex: 1, lineIndex: null, gridType: 'kv', roleParamsKey: 'SEQUENCED_LABEL', labelText: '11.1 Acute toxicity:', valueText: 'LD50 > 2000 mg/kg' }
      ],
      activeSubmission: {}
    }),
    true,
    'Body row payload (labelText/valueText/gridType, lineIndex:null) without explicit flag must still authorize override'
  );
  console.log('PASS [11]: Explicit Agent row-restructure override & FP negative guards');
}

// 12. Idempotent single-parent emission in grouped outline buckets (ISSUE-38)
{
  const ug = resolveUserGovernanceContext({ targetLang: 'en' });
  const interleavedS2 = {
    sourceLanguage: 'zh',
    fileName: 'interleaved_s2.docx',
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. 危险性概述',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. 危险性概述' }] },
          {
            rowIndex: 1,
            cells: [{
              text: [
                'GHS危险性类别: 无',
                '危害性说明: 无严重危险。',
                '防范说明:',
                '预防措施：穿戴手套。',
                '事故响应：吸入：一旦吸入就医。',
                '安全存储：阴凉存放。',
                '物理化学危险：无。',
                '健康危害：无。'
              ].join('\n')
            }]
          }
        ]
      }
    },
    ghs: { isHazardous: false }
  };
  const built = buildStructuredContext2(interleavedS2, {
    targetLang: 'en',
    targetLanguages: ['zh', 'en'],
    userGovernance: ug,
    userPolicy: ug.policy
  });
  const s2Lines = built.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines || [];
  const p23Count = s2Lines.filter((l) => /^2\.3\s+危险性说明/.test(l.textCn)).length;
  const p24Count = s2Lines.filter((l) => /^2\.4\s+防范说明/.test(l.textCn)).length;
  assert.equal(p23Count, 1, `Expected 2.3 危险性说明 once, got ${p23Count}`);
  assert.equal(p24Count, 1, `Expected 2.4 防范说明 once, got ${p24Count}`);
  assert.ok(s2Lines.some((l) => /吸入/.test(l.textCn)), 'Accident response sub-item must remain inside 2.4 bucket');

  // 12b: Inline-valued Chinese parent headings must preserve colon & NEVER duplicate empty heading
  const zhInlineBuilt = buildStructuredContext2({
    sourceLanguage: 'zh',
    fileName: 'zh_inline_parent.docx',
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. 危险性概述',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. 危险性概述' }] },
          { rowIndex: 1, cells: [{ text: 'GHS危险性类别：根据GHS不属于危险化学品。\n标签要素：无\n其他危险： 无其他已知危害。' }] }
        ]
      }
    },
    ghs: { isHazardous: false }
  }, { targetLang: 'en', targetLanguages: ['zh', 'en'], userGovernance: ug, userPolicy: ug.policy });
  const zhInLines = zhInlineBuilt.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines || [];
  assert.equal(zhInLines.filter((l) => /^2\.2\b/.test(l.textCn)).length, 1, '2.2 inline-valued heading must appear once');
  assert.ok(zhInLines.some((l) => l.textCn === '2.2 标签要素：无'), `Expected colon-preserved 2.2 标签要素：无, got ${JSON.stringify(zhInLines.map(x => x.textCn))}`);
  assert.equal(zhInLines.filter((l) => /^2\.5\b/.test(l.textCn)).length, 1, '2.5 inline-valued heading must appear once');
  assert.ok(zhInLines.some((l) => /2\.5\s*其他危险：\s*无其他已知危害/.test(l.textCn)), '2.5 must retain inline value cleanly');

  // 12c: Inline-valued English parent headings (2.1 Classification: Non-hazardous) must NOT duplicate empty parent heading
  const enInlineBuilt = buildStructuredContext2({
    sourceLanguage: 'en',
    fileName: 'en_inline_parent.docx',
    sections: {
      2: {
        sectionNumber: 2,
        title: '2. Hazards Identification',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. Hazards Identification' }] },
          { rowIndex: 1, cells: [{ text: '2.1 Classification of the substance or mixture: Non-hazardous\n2.5 Other hazards: None' }] }
        ]
      }
    },
    ghs: { isHazardous: false }
  }, { targetLang: 'en', targetLanguages: ['zh', 'en'], userGovernance: ug, userPolicy: ug.policy });
  const enInLines = enInlineBuilt.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines || [];
  assert.equal(enInLines.filter((l) => /^2\.1\b/.test(l.textEn)).length, 1, `EN 2.1 inline heading must appear once, got ${JSON.stringify(enInLines.map(x => x.textEn))}`);
  assert.equal(enInLines.filter((l) => /^2\.5\b/.test(l.textEn)).length, 1, `EN 2.5 inline heading must appear once, got ${JSON.stringify(enInLines.map(x => x.textEn))}`);
  console.log('PASS [12]: Idempotent single-parent bucket emission for interleaved & inline-valued outlines');
}

// 13. Source grounding unit-symbol equivalence & numeric drift check (ISSUE-39)
{
  assert.equal(normalizeUnitGroundingStr('65℃'), normalizeUnitGroundingStr('65 °C'));
  assert.equal(normalizeUnitGroundingStr('50-4000 mPa.s（25℃）'), normalizeUnitGroundingStr('50-4000mPa·s（25 °C）'));
  assert.equal(normalizeUnitGroundingStr('1.06g/cm3'), normalizeUnitGroundingStr('1.06 g/cm³'));
  assert.notEqual(normalizeUnitGroundingStr('65℃'), normalizeUnitGroundingStr('70 °C'));

  // 13b: End-to-end temp DOCX verification through lintSourceGrounding
  const makeMiniDocx = async (sec9FlashVal, isEn = false) => {
    const zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    const s9Hdr = isEn ? '9. Physical and Chemical Properties' : '9. 物理和化学特性';
    const s9Lbl = isEn ? '9.5 Flash point:' : '9.5 闪点：';
    zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl><w:tr><w:tc><w:gridSpan w:val="2"/><w:p><w:r><w:t>${s9Hdr}</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>${s9Lbl}</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>${sec9FlashVal}</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`);
    return zip.generateAsync({ type: 'nodebuffer' });
  };
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-lint-s9-'));
  try {
    const srcP = path.join(tmpDir, 'src.docx');
    const cnPassP = path.join(tmpDir, 'cn_pass.docx');
    const cnFailP = path.join(tmpDir, 'cn_fail.docx');
    const enP = path.join(tmpDir, 'en.docx');
    fs.writeFileSync(srcP, await makeMiniDocx('65℃', false));
    fs.writeFileSync(cnPassP, await makeMiniDocx('65 °C', false));
    fs.writeFileSync(cnFailP, await makeMiniDocx('70 °C', false));
    fs.writeFileSync(enP, await makeMiniDocx('65 °C', true));
    assert.equal(await lintSourceGrounding(srcP, cnPassP, enP), true, '65℃ source vs 65 °C CN DOCX must pass lintSourceGrounding');
    assert.equal(await lintSourceGrounding(srcP, cnFailP, enP), false, '65℃ source vs 70 °C CN DOCX must FAIL lintSourceGrounding');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
  console.log('PASS [13]: Grounding unit-symbol equivalence & numeric drift sensitivity');
}

// 14. Symmetrical Non-Haz S2 Grounding (ISSUE-40) & Schema/PreGrid Sequence Preservation (ISSUE-41)
{
  // 14a-1 (FP elimination): Non-haz source S3 component note cites < 2.0% and H226/H332/H314
  const srcWithNote = [
    '2.1 Classification: Non-hazardous',
    'Please note component X < 2.0% GHS classification: Flammable 3 H226; Acute tox 4 H332; Skin corr 1B H314'
  ].join('\n');
  const enPassNote = [
    '2.1 Classification of the substance or mixture',
    'GHS hazard category: None',
    'Polymer GHS hazard classification: Not applicable',
    'Please note the following substance: Component X < 2.0%',
    'GHS Classification:',
    'Flammable liquid 3 H226',
    'Acute toxicity 4 H332',
    'Skin corrosion 1B H314',
    '2.2 Label elements',
    'Hazard pictogram: None',
    'Signal word: Warning'
  ].join('\n');
  const cnPassNote = [
    '2.1 物质或混合物的分类',
    'GHS危险性类别：无',
    '请注意以下物质：组分X < 2.0%',
    'GHS分类：易燃液体3 H226；急性毒性4 H332；皮肤腐蚀1B H314',
    '2.2 标签要素'
  ].join('\n');
  assert.deepEqual(
    auditNonHazS2SourceGrounding({ srcS2S3Text: srcWithNote, cnS2Text: cnPassNote, enS2Text: enPassNote }),
    [],
    'Legitimate S3-inherited component H-codes alongside < 2.0% must NOT trigger LINT-S2-01/02'
  );

  // 14a-2 (FN closure): Clean source with zero H-codes vs spoofed note containing H412
  const cleanSrc = '2.1 Classification: Non-hazardous\nGHS hazard category: None';
  const spoofedEn = '2.1 Classification\nGHS hazard category: None\nPlease note the following substance: H412';
  const spoofRes = auditNonHazS2SourceGrounding({ srcS2S3Text: cleanSrc, cnS2Text: '2.1 物质分类\nGHS危险性类别：无', enS2Text: spoofedEn });
  assert.equal(spoofRes.some((f) => f.ruleId === 'LINT-S2-01'), true, 'Spoofed H412 inside note phrasing must fail LINT-S2-01');

  // 14a-3 (FN closure): Partial match {H332} + hallucinated H317 must fail LINT-S2-01
  const partialSrc = 'Component A: H332';
  const extraEn = 'GHS hazard category: None\nPlease note: Component A H332; H317 Category 1';
  const extraRes = auditNonHazS2SourceGrounding({ srcS2S3Text: partialSrc, cnS2Text: 'GHS危险性类别：无\nH332', enS2Text: extraEn });
  assert.equal(extraRes.some((f) => f.ruleId === 'LINT-S2-01'), true, 'Ungrounded extra H317 must fail LINT-S2-01');

  // 14a-4 (FN closure): Positive product-level GHS hazard category, mixed 2.1, GHS分类：类别 3, & dangling next-line value
  const prodCatEnRes = auditNonHazS2SourceGrounding({ srcS2S3Text: partialSrc, cnS2Text: 'GHS危险性类别：无', enS2Text: 'GHS hazard category: Category 3\nH332' });
  assert.equal(prodCatEnRes.some((f) => f.ruleId === 'LINT-S2-01'), true, 'Positive product-level EN category must fail LINT-S2-01');
  const prodCatCnRes = auditNonHazS2SourceGrounding({ srcS2S3Text: cleanSrc, cnS2Text: 'GHS危险性类别：类别 3', enS2Text: 'GHS hazard category: None' });
  assert.equal(prodCatCnRes.some((f) => f.ruleId === 'LINT-S2-02'), true, 'Positive CN category must fail LINT-S2-02');
  const danglingFnRes = auditNonHazS2SourceGrounding({
    srcS2S3Text: 'Component X: H226, H332',
    cnS2Text: '2.1 物质或混合物的分类：类别 3\nGHS分类：类别 3',
    enS2Text: '2.1 Classification of the substance or mixture: Category 3\nGHS hazard category:\nFlammable liquid Category 3\nPlease note: H226, H332'
  });
  assert.equal(danglingFnRes.some((f) => f.ruleId === 'LINT-S2-01'), true, 'Mixed 2.1 / dangling GHS hazard category must fail LINT-S2-01');
  assert.equal(danglingFnRes.some((f) => f.ruleId === 'LINT-S2-02'), true, 'Mixed 2.1 CN / GHS分类：类别 3 must fail LINT-S2-02');

  // 14a-5 (FP elimination): Standard non-hazardous phrasings & composite H-codes (H301+H311+H331)
  assert.deepEqual(
    auditNonHazS2SourceGrounding({
      srcS2S3Text: '2.1 物质或混合物的分类\nGHS危险性类别：根据GHS不属于危险化学品。',
      cnS2Text: '2.1 物质或混合物的分类\nGHS危险性类别：根据GHS不属于危险化学品。',
      enS2Text: '2.1 Classification of the substance or mixture\nGHS hazard category: Not classified as a hazardous chemical according to GHS.'
    }),
    [],
    'Standard L1 non-hazardous negative phrases must NOT trigger LINT-S2-01/02'
  );
  assert.deepEqual(
    auditNonHazS2SourceGrounding({
      srcS2S3Text: 'Component X: H301+H311+H331',
      cnS2Text: 'GHS危险性类别：未分类\nH301+H311+H331',
      enS2Text: 'GHS hazard category: Not classified\nComponent X: Oral Category 3; Dermal Category 3; Inhalation Category 3; H301 and H311 and H331'
    }),
    [],
    'Composite H301+H311+H331 must decompose into 3 atomic endpoints without false Category or missing-code alerts'
  );
  assert.equal(extractGhsHazardCodes('H226 EUH208 H301+H311 P280').size, 4);

  // 14b (E2E DOCX lintSourceGrounding): Non-haz source + 2.0% + H332 passes end-to-end while H412 leak fails
  const makeNonHazS2S3Docx = async ({ s2Text, s3Text, isEn = false }) => {
    const zip = new JSZip();
    zip.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>');
    zip.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>');
    const s2H = isEn ? '2. Hazards Identification' : '2. 危险性概述';
    const s3H = isEn ? '3. Composition/Information on Ingredients' : '3. 成分/组成资料';
    zip.file('word/document.xml', `<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:tbl><w:tr><w:tc><w:p><w:r><w:t>${s2H}</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>${s2Text}</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:tbl><w:tr><w:tc><w:p><w:r><w:t>${s3H}</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>${s3Text}</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>`);
    return zip.generateAsync({ type: 'nodebuffer' });
  };
  const tmpS2Dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-lint-s2-'));
  try {
    const srcP = path.join(tmpS2Dir, 'src.docx');
    const cnP = path.join(tmpS2Dir, 'cn.docx');
    const enPassP = path.join(tmpS2Dir, 'en_pass.docx');
    const enFailP = path.join(tmpS2Dir, 'en_fail.docx');
    fs.writeFileSync(srcP, await makeNonHazS2S3Docx({
      s2Text: 'GHS危险性类别：无\n警告词：无',
      s3Text: '请注意以下物质：&lt; 2.0%，急性毒性4 H332'
    }));
    fs.writeFileSync(cnP, await makeNonHazS2S3Docx({
      s2Text: 'GHS危险性类别：无\n请注意以下物质：&lt; 2.0%，急性毒性4 H332',
      s3Text: '3.1 产品类型：混合物'
    }));
    fs.writeFileSync(enPassP, await makeNonHazS2S3Docx({
      s2Text: '2.1 Classification\nGHS hazard category: None\nPlease note the following substance: &lt; 2.0% Acute toxicity 4 H332\n2.2 Label elements\nSignal word: None',
      s3Text: '3.1 Product type: Mixture',
      isEn: true
    }));
    fs.writeFileSync(enFailP, await makeNonHazS2S3Docx({
      s2Text: '2.1 Classification\nGHS hazard category: None\nPlease note: H332; H412 Category 3',
      s3Text: '3.1 Product type: Mixture',
      isEn: true
    }));
    assert.equal(await lintSourceGrounding(srcP, cnP, enPassP), true, 'End-to-end 2.0% + H332 inherited disclosure must pass');
    assert.equal(await lintSourceGrounding(srcP, cnP, enFailP), false, 'End-to-end invented H412 must fail');
  } finally {
    fs.rmSync(tmpS2Dir, { recursive: true, force: true });
  }

  // 14c: Schema & preGridHeaderItem seq preservation (orthogonal BOM Section 5)
  const bomNode = buildUnifiedClassificationNode({
    sectionNumber: 5,
    rowIndex: 1,
    seq: '5.1',
    roleParamsKey: 'SEQUENCED_LABEL',
    textCn: 'Scope: Unit A'
  });
  assert.equal(bomNode.seq, '5.1', 'buildUnifiedClassificationNode must preserve explicit seq');
  const migNode = buildUnifiedClassificationNode({
    sectionNumber: 5,
    rowIndex: 4,
    roleParamsKey: 'MIGRATED_TO_S2',
    text: 'Migrated regulatory note'
  }, {
    roleAliases: { MIGRATED_TO_S2: 'MIGRATED' }
  });
  assert.equal(migNode.roleParamsKey, 'MIGRATED', 'Aliased MIGRATED_TO_S2 role must resolve to MIGRATED and NOT be downgraded to VALUE_LINE');
  assert.equal(migNode.gridType, 'migrated', 'MIGRATED alias must retain gridType migrated');
  const bareMigNode = buildUnifiedClassificationNode({
    sectionNumber: 5,
    rowIndex: 5,
    roleParamsKey: 'MIGRATED',
    text: 'Pure structural migrated note'
  });
  assert.equal(bareMigNode.roleParamsKey, 'MIGRATED', 'Pure structural MIGRATED must work without L1 roleAliases');
  assert.equal(bareMigNode.gridType, 'migrated', 'Pure structural MIGRATED must retain gridType migrated');

  const compiledPre = compileTopologyOps({
    modelCode: 'BOM-PRE',
    validation: { isValid: true },
    sections: {
      5: {
        sectionNumber: 5,
        items: [
          { role: 'SECTION_HEADER', rowIndex: 0, textCn: '5. Bill of Materials', textEn: '5. Bill of Materials' },
          { role: 'PRE_GRID_SUBHEADER', rowIndex: 1, seq: '5.2', labelCn: 'Parts list:', labelEn: 'Parts list:', valueCn: '', valueEn: '' },
          { role: 'TABLE_HEADER', rowIndex: 2, cellsCn: ['Part', 'Code', 'Qty'], cellsEn: ['Part', 'Code', 'Qty'] },
          { role: 'MULTI_COL_DATA', rowIndex: 3, cellsCn: ['Frame', '100-01-1', '1'], cellsEn: ['Frame', '100-01-1', '1'] }
        ]
      }
    }
  }, {
    language: 'en',
    sections: {
      5: {
        sectionNumber: 5,
        rows: [
          { rowIndex: 0, cellsCount: 1, cells: [{ text: '5. Bill of Materials' }] },
          { rowIndex: 1, cellsCount: 3, isMultiCol: true, cells: [{ text: '5.2 Parts list:' }, { text: '' }, { text: '' }] },
          { rowIndex: 2, cellsCount: 3, isMultiCol: true, isHeader: true, cells: [{ text: 'Part' }, { text: 'Code' }, { text: 'Qty' }] },
          { rowIndex: 3, cellsCount: 3, isMultiCol: true, cells: [{ text: 'X' }, { text: '1' }, { text: '1' }] }
        ]
      }
    }
  }, { language: 'en' });
  const preWriteOp = compiledPre.operations.find((op) => op.op === 'writeCell' && op.sectionNumber === 5 && op.rowIndex === 1 && op.cellIndex === 0);
  assert.equal(preWriteOp?.text, '5.2\tParts list:', `Expected 5.2 prefix on preGridHeaderItem, got: ${preWriteOp?.text}`);

  // 14d (Runtime SEQUENCED_LABEL without r.isHeader & keyword overlap + template without tplPreHdrs)
  const runtimeSeqPre = compileTopologyOps({
    modelCode: 'BOM-RUNTIME-SEQ',
    validation: { isValid: true },
    sections: {
      5: {
        sectionNumber: 5,
        items: [
          { role: 'SECTION_HEADER', rowIndex: 0, textCn: '5. BOM', textEn: '5. BOM' },
          { role: 'SEQUENCED_LABEL', rowIndex: 1, seq: '5.1', cleanKey: 'Scope', labelCn: 'Scope:', labelEn: 'Scope:', valueCn: 'A', valueEn: 'A', placement: { gridType: '2_COL_KV' } },
          { role: 'SEQUENCED_LABEL', rowIndex: 2, seq: '5.2', cleanKey: 'Parts list', labelCn: 'Parts list:', labelEn: 'Parts list:', valueCn: '', valueEn: '', placement: { gridType: '2_COL_KV' } },
          { role: 'TABLE_HEADER', rowIndex: 3, cellsCn: ['Parts', 'Code', 'Qty'], cellsEn: ['Parts', 'Code', 'Qty'], placement: { gridType: '3_COL_TABLE' } },
          { role: 'MULTI_COL_DATA', rowIndex: 4, cellsCn: ['Frame', '100-01-1', '1'], cellsEn: ['Frame', '100-01-1', '1'], placement: { gridType: '3_COL_TABLE' } }
        ]
      }
    }
  }, {
    language: 'en',
    sections: {
      5: {
        sectionNumber: 5,
        rows: [
          { rowIndex: 0, cellsCount: 1, cells: [{ text: '5. BOM' }] },
          { rowIndex: 1, cellsCount: 2, cells: [{ text: '5.1 Scope:' }, { text: 'Old' }] },
          { rowIndex: 2, cellsCount: 3, isMultiCol: true, cells: [{ text: '5.2\tParts list:' }, { text: '' }, { text: '' }] },
          { rowIndex: 3, cellsCount: 3, isMultiCol: true, cells: [{ text: 'Parts' }, { text: 'Code' }, { text: 'Qty' }] },
          { rowIndex: 4, cellsCount: 3, isMultiCol: true, cells: [{ text: 'X' }, { text: '1' }, { text: '1' }] }
        ]
      }
    }
  }, { language: 'en' });
  const seqPreWrite = runtimeSeqPre.operations.find((op) => op.op === 'writeCell' && op.sectionNumber === 5 && op.rowIndex === 2 && op.cellIndex === 0);
  assert.equal(seqPreWrite?.text, '5.2\tParts list:', `Expected runtime SEQUENCED_LABEL on template R2 without spurious clone, got: ${seqPreWrite?.text}`);
  const seqPreClones = runtimeSeqPre.operations.filter((op) => op.op === 'insertRowAfter' && op.sectionNumber === 5);
  assert.equal(seqPreClones.length, 0, `Expected 0 insertRowAfter ops when template already has R2/R4, got: ${JSON.stringify(seqPreClones)}`);
  const seqPrePrunes = runtimeSeqPre.operations.flatMap((op) => (op.op === 'pruneSafely' && op.sectionNumber === 5 ? op.rowIndices : []));
  assert.equal(seqPrePrunes.includes(2), false, `Must NOT prune template R2 preGrid row: ${JSON.stringify(seqPrePrunes)}`);

  // Negative template fallback: template lacks tplPreHdrs -> empty SEQUENCED_LABEL must stay in regularItems and not vanish
  const noPreHdrTpl = compileTopologyOps({
    modelCode: 'BOM-NO-PREHDR',
    validation: { isValid: true },
    sections: {
      5: {
        sectionNumber: 5,
        items: [
          { role: 'SECTION_HEADER', rowIndex: 0, textCn: '5. BOM', textEn: '5. BOM' },
          { role: 'SEQUENCED_LABEL', rowIndex: 1, seq: '5.1', cleanKey: 'Scope', labelCn: 'Scope:', labelEn: 'Scope:', valueCn: 'A', valueEn: 'A', placement: { gridType: '2_COL_KV' } },
          { role: 'SEQUENCED_LABEL', rowIndex: 2, seq: '5.2', cleanKey: 'Parts list', labelCn: 'Parts list:', labelEn: 'Parts list:', valueCn: '', valueEn: '', placement: { gridType: '2_COL_KV' } },
          { role: 'TABLE_HEADER', rowIndex: 3, cellsCn: ['Parts', 'Code', 'Qty'], cellsEn: ['Parts', 'Code', 'Qty'], placement: { gridType: '3_COL_TABLE' } },
          { role: 'MULTI_COL_DATA', rowIndex: 4, cellsCn: ['Frame', '100-01-1', '1'], cellsEn: ['Frame', '100-01-1', '1'], placement: { gridType: '3_COL_TABLE' } }
        ]
      }
    }
  }, {
    language: 'en',
    sections: {
      5: {
        sectionNumber: 5,
        rows: [
          { rowIndex: 0, cellsCount: 1, cells: [{ text: '5. BOM' }] },
          { rowIndex: 1, cellsCount: 2, cells: [{ text: '5.1 Scope:' }, { text: 'Old' }] },
          { rowIndex: 2, cellsCount: 3, isMultiCol: true, cells: [{ text: 'Parts' }, { text: 'Code' }, { text: 'Qty' }] },
          { rowIndex: 3, cellsCount: 3, isMultiCol: true, cells: [{ text: 'X' }, { text: '1' }, { text: '1' }] }
        ]
      }
    }
  }, { language: 'en' });
  assert.equal(
    noPreHdrTpl.operations.some((op) => op.op === 'writeCell' && op.sectionNumber === 5 && String(op.text || '').includes('Parts list:')),
    true,
    'Empty SEQUENCED_LABEL must NOT be dropped when template lacks tplPreHdrs'
  );

  console.log('PASS [14]: Symmetrical S2 Grounding Parity & Schema/PreGrid Sequence Preservation');
}

// 15. L1 Dispersion Product Name vs Acrylic Polymer Constituent Translation Separation
{
  assert.equal(translateChemicalTerm('羟基丙烯酸分散体'), 'Hydroxy acrylic dispersion');
  assert.equal(translateChemicalTerm('水性羟基丙烯酸分散体'), 'Waterborne hydroxy acrylic dispersion');
  assert.equal(translateChemicalTerm('改性羟基丙烯酸分散体'), 'Hydroxy acrylic dispersion');
  assert.equal(translateChemicalTerm('羟基丙烯酸酯聚合物'), 'Hydroxy acrylic polymer');
  assert.equal(translateChemicalTerm('环氧改性丙烯酸聚合物'), 'Epoxy modified acrylic polymer');
  console.log('PASS [15]: L1 Dispersion vs Polymer Constituent Translation Separation');
}

// 16. Promoted Parent Empty Placeholder Conditional Suppression ([ISSUE-43]: Positive + Blind EN + FP/FN Probes)
{
  const pack = JSON.parse(fs.readFileSync(new URL('../src/packs/msds-chemical-domain-pack.json', import.meta.url), 'utf8'));
  const markers = pack.emptyValueMarkers;
  assert.ok(markers.includes('无具体说明'), 'L1 pack must include 无具体说明');
  assert.ok(markers.includes('No specific instructions'), 'L1 pack must include No specific instructions');

  // 16a: Child-owning promoted parent suppresses inline & orphan placeholder, preserves leaf KV "无"
  const preSplitCn = ['2.1 物质分类', 'GHS危险性类别: 无', '2.2 标签要素', '无', '危险象形标记: 无', '警告词: 警告'];
  const prunedSplit = prunePromotedParentEmptyValues(preSplitCn, { emptyValueMarkers: markers });
  assert.deepEqual(prunedSplit, ['2.1 物质分类', 'GHS危险性类别: 无', '2.2 标签要素', '危险象形标记: 无', '警告词: 警告']);

  // 16b: Non-S2 heterogeneous EN inline placeholder + child
  const inlineEn = normalizeOutlineLines(
    ['4.2 Ingestion: No specific instructions', 'Immediate action: Do not induce vomiting.', 'Health hazards: None'],
    { emptyValueMarkers: markers }
  );
  assert.deepEqual(inlineEn, ['4.2 Ingestion', 'Immediate action: Do not induce vomiting.', 'Health hazards: None']);

  // 16c: FP Guard — childless parent MUST retain its value; leaf KV and substantive summary MUST stay intact
  const childlessAndSubstantive = prunePromotedParentEmptyValues(
    ['2.2 标签要素：GHS07', '警告词: 警告', '2.5 其他危险：无', '2.6 附加条款', '无'],
    { emptyValueMarkers: markers }
  );
  assert.deepEqual(
    childlessAndSubstantive,
    ['2.2 标签要素：GHS07', '警告词: 警告', '2.5 其他危险：无', '2.6 附加条款', '无'],
    'Childless parents and substantive inline values MUST NOT be stripped'
  );

  // 16d (Probe A3): Deeper child sequence 2.2.1 belongs to 2.2 scope -> must still strip redundant placeholder on 2.2
  const nestedSubSeq = prunePromotedParentEmptyValues(
    ['2.2 标签要素：无', '2.2.1 象形图: GHS07'],
    { emptyValueMarkers: markers }
  );
  assert.deepEqual(nestedSubSeq, ['2.2 标签要素', '2.2.1 象形图: GHS07']);

  // 16e (Probe A4): Unsequenced promoted parent preserves colon so classifyOutlineHierarchy keeps GROUP_HEADER/PARENT_LABEL & indents children
  const unseqPruned = prunePromotedParentEmptyValues(
    ['Label elements: None', 'Signal word: Warning'],
    { emptyValueMarkers: markers, isParentPredicate: (l) => /^Label elements\b/i.test(l) }
  );
  assert.deepEqual(unseqPruned, ['Label elements:', 'Signal word: Warning']);
  const unseqCls = classifyOutlineHierarchy(unseqPruned);
  assert.equal(unseqCls[0].roleParamsKey, 'PARENT_LABEL');
  assert.equal(unseqCls[0].boldLabel, true);
  assert.equal(unseqCls[1].hierarchyLevel, 1);
  console.log('PASS [16]: Promoted Parent Empty Placeholder Conditional Pruning & Probes A1-A4 ([ISSUE-43])');
}

// 17. OOXML Cell-Seam Border Cascade, Modal Suppression & Writer-Auditor Parity ([ISSUE-44])
{
  // 17a: tblBorders none + cell dotted body seams => effective dotted + FULL_WIDTH_EXPLANATION
  const borderedSingleCol = resolveEffectiveTableInsideBorders(
    { top: { val: 'single', sz: 4 }, bottom: { val: 'single', sz: 4 }, insideH: { val: 'none', sz: null }, insideV: { val: 'none', sz: null } },
    [
      { rowIndex: 0, cells: [{ styleProto: { tcBorders: { bottom: { val: 'single', sz: 4 } } } }] },
      { rowIndex: 1, cells: [{ styleProto: { tcBorders: { top: { val: 'single', sz: 4 }, bottom: { val: 'dotted', sz: 4 } } } }] },
      { rowIndex: 2, cells: [{ styleProto: { tcBorders: { top: { val: 'dotted', sz: 4 }, bottom: { val: 'dotted', sz: 4 } } } }] },
      { rowIndex: 3, cells: [{ styleProto: { tcBorders: { top: { val: 'dotted', sz: 4 }, bottom: { val: 'single', sz: 4 } } } }] }
    ],
    { hasExternalTitle: false }
  );
  assert.equal(borderedSingleCol.insideH.val, 'dotted', 'Body cell dotted seam must promote into insideH');
  assert.equal(borderedSingleCol.insideV.val, 'none', '1-col table has no interior vertical seams');
  const cls15Like = classifySingleColTableStructure({
    bodyRows: [{ cellsCount: 1 }, { cellsCount: 1 }, { cellsCount: 1 }],
    effectiveBorders: borderedSingleCol
  });
  assert.equal(cls15Like.layoutType, 'FULL_WIDTH_EXPLANATION');
  assert.equal(cls15Like.isFullWidthOutline, false);
  assert.equal(cls15Like.hasExplicitInnerRowBorders, true);

  // 17b (Probe B1 & B2): Explicit tcBorders none overrides tblBorders/styleTblBorders dotted; majority none beats 1 dirty dotted seam
  const suppressedByCellNone = resolveEffectiveTableInsideBorders(
    { insideH: { val: 'dotted', sz: 4 }, insideV: { val: 'dotted', sz: 4 } },
    [
      { rowIndex: 0, cells: [{ styleProto: { tcBorders: { bottom: { val: 'single', sz: 4 } } } }] },
      { rowIndex: 1, cells: [{ styleProto: { tcBorders: { top: { val: 'single', sz: 4 }, bottom: { val: 'none', sz: 0 } } } }] },
      { rowIndex: 2, cells: [{ styleProto: { tcBorders: { top: { val: 'none', sz: 0 }, bottom: { val: 'single', sz: 4 } } } }] }
    ],
    { styleTblBorders: { insideH: { val: 'dotted', sz: 4 } } }
  );
  assert.equal(suppressedByCellNone.insideH.val, 'none', 'Explicit cell none must override tblBorders & styleTblBorders');

  const majorityRows = [{ rowIndex: 0, cells: [{ styleProto: { tcBorders: { bottom: { val: 'single', sz: 4 } } } }] }];
  for (let r = 1; r <= 19; r++) {
    const seamVal = r === 5 ? 'dotted' : 'none';
    majorityRows.push({ rowIndex: r, cells: [{ styleProto: { tcBorders: { top: { val: seamVal }, bottom: { val: r === 19 ? 'single' : 'none' } } } }] });
  }
  const modalNone = resolveEffectiveTableInsideBorders(null, majorityRows);
  assert.equal(modalNone.insideH.val, 'none', 'Majority explicit none (19 vs 1) must defeat single dirty dotted seam');

  // 17c (Probe B5 & B6): Runtime isOutlineContext wins over hasExplicitInnerRowBorders; 1x1 zero-seam null-tplSec is borderless
  assert.equal(
    isTableExplicitlyBorderless({
      tplSec: { layoutType: 'FULL_WIDTH_EXPLANATION', capabilities: { hasExplicitInnerRowBorders: true }, borders: { insideH: { val: 'dotted', sz: 4 } } },
      bodyRows: [{ cells: [{ text: '2.1 A' }] }, { cells: [{ text: '2.2 B' }] }],
      isOutlineContext: true
    }),
    true,
    'Runtime outline decomposition must win over legacy template row borders'
  );
  assert.equal(
    isTableExplicitlyBorderless({
      tplSec: null,
      bodyRows: [{ cells: [{ paragraphs: [{ text: 'Single cell single para' }] }] }]
    }),
    true,
    '1x1 body table physically has zero interior seams regardless of paragraph count'
  );
  assert.equal(
    isTableExplicitlyBorderless({
      tplSec: { layoutType: 'FULL_WIDTH_EXPLANATION', capabilities: { hasExplicitInnerRowBorders: true }, borders: { insideH: { val: 'dotted', sz: 4 } } },
      bodyRows: [{ cells: [{ text: 'Rule 1' }] }, { cells: [{ text: 'Rule 2' }] }],
      isOutlineContext: false
    }),
    false,
    'Bordered multi-row single-col section must NOT be treated as borderless'
  );

  // 17d (Probe B3/B4 real custom template S16 parity): pu202c S16 (1x1 with legacy tblBorders dotted) must have zero border mismatch
  const pu202cPath = path.resolve(process.cwd(), 'public/templates/custom/pu202c_en_gc_PU-202C_EN_Guocai.docx');
  if (fs.existsSync(pu202cPath)) {
    const tmpPuDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-pu202c-s16-'));
    try {
      registerL1ConfigProvider({
        getValidTempTopologyCache: () => null,
        saveTempTopologyCache: () => {}
      });
      const puProf = buildTemplateProfile(await recognizeTemplateTopology(pu202cPath, { templateKey: 'PU202C_TEST' }));
      const puSess = await createWorkSession({ templateKey: pu202cPath, workingDir: tmpPuDir, modelCode: 'PU202C-T', topologyBundle: puProf });
      // 17e: Calling morphToFullWidth row-by-row on bordered multi-row 1-col Section 15 (FULL_WIDTH_EXPLANATION) must preserve horizontal dotted row dividers
      const s15Rec = puSess.engine.records.find((r) => r.sectionNumber === 15);
      if (s15Rec && s15Rec.rows.length >= 3) {
        for (let r = 1; r < s15Rec.rows.length; r++) {
          await morphToFullWidth(puSess, 15, r, `Clause line ${r}`);
        }
      }
      const puOut = path.join(tmpPuDir, 'pu202c_out.docx');
      await saveSession(puSess, puOut);
      const outBp = await recognizeTemplateTopology(puOut, { templateKey: 'PU202C_OUT' });
      const puAudit = auditTopologyParameterConformance(outBp, puProf);
      const s16BorderWarnings = puAudit.findings.filter((f) => f.sectionNumber === 16 && f.ruleId === 'TOPO_PARAM_BORDER_MISMATCH');
      assert.equal(s16BorderWarnings.length, 0, `Expected 0 S16 border mismatches on pu202c, got: ${JSON.stringify(s16BorderWarnings)}`);
      const outS15 = outBp.sections.find((s) => s.sectionNumber === 15);
      assert.equal(outS15?.borders?.insideH?.val, 'dotted', `Expected S15 insideH=dotted after morphToFullWidth + saveSession, got: ${JSON.stringify(outS15?.borders)}`);
      assert.equal(outS15?.layoutType, 'FULL_WIDTH_EXPLANATION', 'Expected S15 to remain FULL_WIDTH_EXPLANATION after morphToFullWidth');

      // 17f: Counter-probe — explicit isFullWidthOutline morphToFullWidth MUST still suppress interior seams
      const s2OutSess = await createWorkSession({ templateKey: pu202cPath, workingDir: tmpPuDir, modelCode: 'PU202C-O', topologyBundle: puProf });
      await morphToFullWidth(s2OutSess, 15, 1, 'Outline A', { isFullWidthOutline: true });
      await morphToFullWidth(s2OutSess, 15, 2, 'Outline B', { isFullWidthOutline: true });
      const puOutOutline = path.join(tmpPuDir, 'pu202c_outline.docx');
      await saveSession(s2OutSess, puOutOutline);
      const outOutlineBp = await recognizeTemplateTopology(puOutOutline, { templateKey: 'PU202C_OUTLINE' });
      const outOutlineS15 = outOutlineBp.sections.find((s) => s.sectionNumber === 15);
      assert.equal(outOutlineS15?.borders?.insideH?.val, 'none', 'Explicit isFullWidthOutline morph MUST suppress interior row borders');

      // 17g: Heterogeneous mixed-border Writer-Auditor parity (global dotted + S15 single horizontal dividers)
      const mixedProf = structuredClone(puProf);
      mixedProf.geometryProfile.standardInsideBorders = { insideH: 'dotted', insideV: 'dotted' };
      const mixedS15 = mixedProf.sections.find((s) => s.sectionNumber === 15);
      mixedS15.borders = {
        ...mixedS15.borders,
        insideH: { val: 'single', sz: 4, color: 'auto' }
      };
      mixedS15.capabilities = { ...(mixedS15.capabilities || {}), hasExplicitInnerRowBorders: true };
      const mixedSess = await createWorkSession({ templateKey: pu202cPath, workingDir: tmpPuDir, modelCode: 'PU202C-MIX', topologyBundle: mixedProf });
      const mixedRec15 = mixedSess.engine.records.find((r) => r.sectionNumber === 15);
      for (let r = 1; r < (mixedRec15?.rows?.length || 0); r++) {
        await morphToFullWidth(mixedSess, 15, r, `Mixed single border clause ${r}`);
      }
      const mixedOut = path.join(tmpPuDir, 'pu202c_mixed_single.docx');
      await saveSession(mixedSess, mixedOut);
      const mixedOutBp = await recognizeTemplateTopology(mixedOut, { templateKey: 'PU202C_MIX_OUT' });
      const mixedOutS15 = mixedOutBp.sections.find((s) => s.sectionNumber === 15);
      assert.equal(mixedOutS15?.borders?.insideH?.val, 'single', 'Mixed single-bordered 1-col section MUST keep insideH=single despite global dotted stdInsideBorders');
      const mixedAudit = auditTopologyParameterConformance(mixedOutBp, mixedProf);
      const mixedS15Mismatches = mixedAudit.findings.filter((f) => f.sectionNumber === 15 && f.ruleId === 'TOPO_PARAM_BORDER_MISMATCH');
      assert.equal(mixedS15Mismatches.length, 0, `Expected 0 S15 border mismatches in mixed single/dotted template, got: ${JSON.stringify(mixedS15Mismatches)}`);
    } finally {
      registerL1ConfigProvider(null);
      fs.rmSync(tmpPuDir, { recursive: true, force: true });
    }
  }
  console.log('PASS [17]: OOXML Cell-Seam Border Cascade, morphToFullWidth Parity & pu202c S15/S16 Tests ([ISSUE-44])');
}

// =========================================================================
// [18] L1 策略驱动 EN 子标识折叠（Model + 名称合入 1.1 / 去重 / 占位拒并 / 显式让行 / 抗误吞）
// =========================================================================
{
  const enPolicy = resolveUserGovernanceContext({ targetLang: 'en' }).policy;
  assert.ok(Array.isArray(enPolicy?.unmatchedChildFoldRules) && enPolicy.unmatchedChildFoldRules.length >= 1, 'EN policy must seed unmatchedChildFoldRules');

  const enTplRows = [
    { rowIndex: 1, cellsCount: 2, cells: [{ text: '1.1 Product name:' }, { text: 'Sample Resin X-1' }] },
    { rowIndex: 2, cellsCount: 2, cells: [{ text: 'Chemical category:' }, { text: 'Sample' }] },
    { rowIndex: 3, cellsCount: 2, cells: [{ text: '1.2 Recommended use & restrictions:' }, { text: 'Coatings' }] }
  ];
  const blankSampleEnTplRows = [
    { rowIndex: 1, cellsCount: 2, cells: [{ text: '1.1 Product name:' }, { text: '' }] },
    { rowIndex: 2, cellsCount: 2, cells: [{ text: 'Chemical category:' }, { text: '' }] }
  ];
  const cnTplRows = [
    { rowIndex: 1, cellsCount: 2, cells: [{ text: '1.1 产品名称：' }, { text: '' }] },
    { rowIndex: 2, cellsCount: 2, cells: [{ text: '中文名称：' }, { text: '' }] },
    { rowIndex: 3, cellsCount: 2, cells: [{ text: '化学品分类：' }, { text: '' }] }
  ];

  // [18a] 正例：PA-3395（1.1 为纯型号 + 子行为英文品名）在 EN 模板与无样本空白 EN 模板上均合并为 "[Name] [Model]"
  const paItems = [
    { seq: '1.1', role: 'SEQUENCED_LABEL', labelText: '产品名称：', labelEn: '1.1 Product name:', valueCn: 'PA-3395', valueEn: 'PA-3395' },
    { role: 'SUB_LABEL', labelText: '中文名称：', labelEn: 'Product Chinese name:', valueCn: '羟基丙烯酸分散体', valueEn: 'Hydroxy acrylic dispersion' },
    { role: 'SUB_LABEL', labelText: '化学品分类：', labelEn: 'Chemical category:', valueCn: '丙烯酸聚合物分散体', valueEn: 'Acrylic polymer dispersion' }
  ];
  const normA = (t) => String(t || '').replace(/^\s*\d+(?:\.\d+)*\.?\s*/, '').replace(/[：:\s\-_–—()（）/]/g, '').toLowerCase();
  const extSeq = (t) => (String(t || '').trim().match(/^(\d+\.\d+)/) || [])[1] || null;
  const getTxt = (it, l) => ({
    label: l === 'en' ? (it.labelEn || '') : (it.labelCn || it.labelText || ''),
    value: l === 'en' ? (it.valueEn || '') : (it.valueCn || '')
  });

  const foldedEn = foldUnmatchedChildItems(paItems, { lang: 'en', tplRegularRows: enTplRows, userPolicy: enPolicy, normAnchorFn: normA, extractSeqFn: extSeq, getItemTextsFn: getTxt });
  assert.equal(foldedEn.items.length, 2, 'EN template without Product Chinese name slot folds into 2 remaining items');
  assert.equal(foldedEn.items[0].valueEn, 'Hydroxy acrylic dispersion PA-3395');
  assert.equal(foldedEn.items[1].labelEn, 'Chemical category:', 'Chemical category remains independent');

  const foldedBlankEn = foldUnmatchedChildItems(paItems, { lang: 'en', tplRegularRows: blankSampleEnTplRows, userPolicy: enPolicy, normAnchorFn: normA, extractSeqFn: extSeq, getItemTextsFn: getTxt });
  assert.equal(foldedBlankEn.items.length, 2, 'Clean sample-free blank EN template must also fold cleanly (FN guard)');
  assert.equal(foldedBlankEn.items[0].valueEn, 'Hydroxy acrylic dispersion PA-3395');

  // [18b] 反例 FP 防护：
  // 1) CN 模板存在中文名称槽位 -> 即使传入规则也必须让行
  const cnYielded = foldUnmatchedChildItems(paItems, { lang: 'zh', tplRegularRows: cnTplRows, userPolicy: enPolicy, normAnchorFn: normA, extractSeqFn: extSeq, getItemTextsFn: getTxt });
  assert.equal(cnYielded.items.length, 3, 'Template containing child slot MUST yield without folding');

  // 2) 子行已含型号 -> 去重不拼接双型号
  const dupItems = [
    { seq: '1.1', role: 'SEQUENCED_LABEL', labelEn: '1.1 Product name:', valueEn: 'PA-3395' },
    { role: 'SUB_LABEL', labelEn: 'Product Chinese name:', valueEn: 'Hydroxy acrylic dispersion PA-3395' }
  ];
  const dupFolded = foldUnmatchedChildItems(dupItems, { lang: 'en', tplRegularRows: enTplRows, userPolicy: enPolicy, normAnchorFn: normA, extractSeqFn: extSeq, getItemTextsFn: getTxt });
  assert.equal(dupFolded.items[0].valueEn, 'Hydroxy acrylic dispersion PA-3395', 'Must NOT duplicate contained model token');

  // 3) 子行为空占位 (None / 无 / -) -> 保留型号，不拼接 None PA-3395
  const placeholderItems = [
    { seq: '1.1', role: 'SEQUENCED_LABEL', labelEn: '1.1 Product name:', valueEn: 'PA-3395' },
    { role: 'SUB_LABEL', labelEn: 'Product Chinese name:', valueEn: 'None' }
  ];
  const phFolded = foldUnmatchedChildItems(placeholderItems, { lang: 'en', tplRegularRows: enTplRows, userPolicy: enPolicy, normAnchorFn: normA, extractSeqFn: extSeq, getItemTextsFn: getTxt });
  assert.equal(phFolded.items.length, 1);
  assert.equal(phFolded.items[0].valueEn, 'PA-3395', 'Empty placeholder child must not pollute 1.1');

  // 4) 1.1 已是完整长品名 -> 保留长品名不截断
  const fullParentItems = [
    { seq: '1.1', role: 'SEQUENCED_LABEL', labelEn: '1.1 Product name:', valueEn: 'Waterborne Acrylic Polymer Blend PA-3395' },
    { role: 'SUB_LABEL', labelEn: 'Product Chinese name:', valueEn: 'Acrylic polymer' }
  ];
  const fullFolded = foldUnmatchedChildItems(fullParentItems, { lang: 'en', tplRegularRows: enTplRows, userPolicy: enPolicy, normAnchorFn: normA, extractSeqFn: extSeq, getItemTextsFn: getTxt });
  assert.equal(fullFolded.items[0].valueEn, 'Waterborne Acrylic Polymer Blend PA-3395', 'Fuller 1.1 description must not be truncated');

  // 5) [FIX-02] S11 EXPLANATION 严禁被空序号父行吞并
  const s11Fix02Items = [
    { seq: '11.1', role: 'SEQUENCED_LABEL', labelEn: '11.1 Acute toxicity:', valueEn: '' },
    { role: 'EXPLANATION', textEn: 'Polyacrylate dispersion' }
  ];
  const s11Tpl = [{ rowIndex: 1, cellsCount: 2, cells: [{ text: '11.1 Acute toxicity:' }, { text: 'Sample value' }] }];
  const s11Out = foldUnmatchedChildItems(s11Fix02Items, { lang: 'en', tplRegularRows: s11Tpl, userPolicy: enPolicy, normAnchorFn: normA, extractSeqFn: extSeq, getItemTextsFn: getTxt });
  assert.equal(s11Out.items.length, 2, '[FIX-02] EXPLANATION row after empty sequenced parent must NEVER be swallowed');

  // [18c] 真实正式模板端到端 compileTopologyOps (EN Guanzhi + EN Guocai 9 行，CN 10 行)
  registerL1ConfigProvider(userConfigDbModule);
  const makeS1Ctx2 = (items) => ({
    modelCode: 'PA-3395',
    validation: { isValid: true },
    sections: { 1: { sectionNumber: 1, titleCn: '1. 物料及供应商标识', titleEn: '1. Identification', items } }
  });
  const gzEnSchema = await inspectTemplateSchema('tpl_guanzhi_en_formal');
  const gcEnSchema = await inspectTemplateSchema('tpl_guocai_en_formal');
  const gzCnSchema = await inspectTemplateSchema('tpl_guanzhi_cn_formal');
  {
    const s1ItemsFull = [
      { seq: '1.1', role: 'SEQUENCED_LABEL', labelCn: '产品名称：', labelText: '产品名称：', labelEn: '1.1 Product name:', valueCn: 'PA-3395', valueEn: 'PA-3395' },
      { role: 'SUB_LABEL', labelCn: '中文名称：', labelText: '中文名称：', labelEn: 'Product Chinese name:', valueCn: '羟基丙烯酸分散体', valueEn: 'Hydroxy acrylic dispersion' },
      { role: 'SUB_LABEL', labelCn: '化学品分类：', labelText: '化学品分类：', labelEn: 'Chemical category:', valueCn: '丙烯酸聚合物分散体', valueEn: 'Acrylic polymer dispersion' },
      { seq: '1.2', role: 'SEQUENCED_LABEL', labelCn: '产品使用建议和使用限制：', labelEn: '1.2 Recommended use & restrictions:', valueCn: '涂料', valueEn: 'Coatings' },
      { seq: '1.3', role: 'SEQUENCED_LABEL', labelCn: '供应商信息：', labelEn: '1.3 Supplier information:', valueCn: '', valueEn: '' },
      { role: 'SUB_LABEL', labelCn: '供应商名称：', labelEn: 'Name of supplier:', valueCn: 'A', valueEn: 'A' },
      { role: 'SUB_LABEL', labelCn: '供应商地址：', labelEn: 'Supplier address:', valueCn: 'B', valueEn: 'B' },
      { role: 'SUB_LABEL', labelCn: '电话：', labelEn: 'Tel:', valueCn: '1', valueEn: '1' },
      { role: 'SUB_LABEL', labelCn: '传真：', labelEn: 'Fax:', valueCn: '2', valueEn: '2' }
    ];
    for (const [label, schema] of [['EN Guanzhi', gzEnSchema], ['EN Guocai', gcEnSchema]]) {
      const compiled = compileTopologyOps(makeS1Ctx2(s1ItemsFull), schema, { language: 'en', userPolicy: enPolicy });
      const s1Plan = compiled.sectionPlans.find((p) => p.sectionNumber === 1);
      assert.equal(s1Plan?.inserts, 0, `${label} S1 must have 0 extra row insertions`);
      assert.equal(
        compiled.operations.some((op) => op.op === 'writeCell' && op.sectionNumber === 1 && op.rowIndex === 1 && op.cellIndex === 1 && op.text === 'Hydroxy acrylic dispersion PA-3395'),
        true,
        `${label} S1 row 1 col 1 must compose Hydroxy acrylic dispersion PA-3395`
      );
      assert.equal(
        compiled.operations.some((op) => op.op === 'writeCell' && op.sectionNumber === 1 && /Product Chinese name/i.test(op.text || '')),
        false,
        `${label} S1 must NOT write Product Chinese name`
      );
    }
    const zhPolicy = resolveUserGovernanceContext({ targetLang: 'zh' }).policy;
    const compiledCn = compileTopologyOps(makeS1Ctx2(s1ItemsFull), gzCnSchema, { language: 'zh', userPolicy: zhPolicy });
    assert.equal(
      compiledCn.operations.some((op) => op.op === 'writeCell' && op.sectionNumber === 1 && op.rowIndex === 2 && op.cellIndex === 1 && op.text === '羟基丙烯酸分散体'),
      true,
      'CN formal template must keep row 2 中文名称 independent without EN folding'
    );
  }

  // [18d] 隔离临时库验证 unmatchedChildFoldRules 多作用域按 id 覆盖与清空禁用
  const tmpPolicyDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-ugp-fold-'));
  const tmpDbPath = path.join(tmpPolicyDir, 'user_config.db');
  try {
    const baseCtx = resolveUserGovernanceContext({ targetLang: 'en' }, tmpDbPath);
    assert.equal(baseCtx.policy.unmatchedChildFoldRules[0].enabled, true);
    saveUserGovernancePolicy({
      id: 'ugp_tpl_disable_fold_test',
      scopeType: 'template',
      scopeId: 'tpl_override_test',
      policy: { unmatchedChildFoldRules: [{ id: 'fold_local_name_into_product_name', enabled: false }] }
    }, tmpDbPath);
    const disabledByIdCtx = resolveUserGovernanceContext({ templateId: 'tpl_override_test', targetLang: 'en' }, tmpDbPath);
    assert.equal(disabledByIdCtx.policy.unmatchedChildFoldRules[0].enabled, false, 'Higher scope rule id override disables rule cleanly');
    saveUserGovernancePolicy({
      id: 'ugp_preset_clear_fold_test',
      scopeType: 'preset',
      scopeId: 'preset_clear_test',
      policy: { unmatchedChildFoldRules: [] }
    }, tmpDbPath);
    const clearedCtx = resolveUserGovernanceContext({ presetId: 'preset_clear_test', templateId: 'tpl_override_test', targetLang: 'en' }, tmpDbPath);
    assert.deepEqual(clearedCtx.policy.unmatchedChildFoldRules, [], 'Explicit empty array clears unmatchedChildFoldRules');
  } finally {
    closeUserConfigDb(tmpDbPath);
    fs.rmSync(tmpPolicyDir, { recursive: true, force: true });
  }

  console.log('✅ PASS [18]: L1 unmatchedChildFoldRules EN 子标识折叠（模型合入/去重/占位拒并/CN让行/EXPLANATION防吞/多域覆盖）全面通过');
}

await runEffectiveTopologyAuditSsotTests();

await runEffectiveTopologyAuditSsotTests();

// 19. [2026-12-09] Outline Container Nesting (L1 -> L2 + L2 -> L3) & L1-Driven Note Consolidation
{
  const domainPack = JSON.parse(
    fs.readFileSync(new URL('../src/packs/msds-chemical-domain-pack.json', import.meta.url), 'utf8')
  );
  const noteRules = domainPack.noteConsolidationRules || [];
  assert.ok(noteRules.length >= 2, 'Domain pack must define CN and EN noteConsolidationRules');

  // 19a. consolidateOutlineNoteBlocks CN & EN + idempotency + boundary guard
  const cnRawBlock = [
    '请注意以下物质：',
    'N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于2.0%',
    'GHS分类：依然液体3 H226；急性毒性4 吸入性 H332；急性毒性4 经皮H312；皮肤腐蚀1B H314；特异性靶器官系统毒性（一次接触）3 H335',
    '特定阈值浓度≥5%',
    '特异性靶器官系统毒性（一次接触）3 H335'
  ];
  const cnConsolidated = consolidateOutlineNoteBlocks(cnRawBlock, noteRules);
  assert.deepEqual(cnConsolidated, [
    '请注意以下物质：',
    'N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于2.0%，特定阈值浓度≥5%；',
    'GHS分类：依然液体3 H226；急性毒性4 吸入性 H332；急性毒性4 经皮H312；皮肤腐蚀1B H314；特异性靶器官系统毒性（一次接触）3 H335'
  ], 'CN consolidated note must merge threshold onto substance line before GHS分类 and drop trailing H335 duplicate');
  assert.deepEqual(consolidateOutlineNoteBlocks(cnConsolidated, noteRules), cnConsolidated, 'consolidateOutlineNoteBlocks must be idempotent (CN)');

  const enRawBlock = [
    'Please note the following substance:',
    'N,N-Dimethylethanolamine, neutralizing agent, chemically bound as a salt, mass concentration < 2.0%',
    'GHS Classification: Flammable liquid 3 H226; Acute toxicity 4 (inhalation) H332; Acute toxicity 4 (dermal) H312; Skin corrosion 1B H314; Specific target organ toxicity (single exposure) 3 H335',
    'Specific concentration limit ≥ 5%',
    'Specific target organ toxicity (single exposure) 3 H335'
  ];
  const enConsolidated = consolidateOutlineNoteBlocks(enRawBlock, noteRules);
  assert.deepEqual(enConsolidated, [
    'Please note the following substance:',
    'N,N-Dimethylethanolamine, neutralizing agent, chemically bound as a salt, mass concentration < 2.0%, specific concentration limit ≥ 5%;',
    'GHS Classification: Flammable liquid 3 H226; Acute toxicity 4 (inhalation) H332; Acute toxicity 4 (dermal) H312; Skin corrosion 1B H314; Specific target organ toxicity (single exposure) 3 H335'
  ], 'EN consolidated note must lowercase appended threshold after comma and suppress duplicate H335');
  assert.deepEqual(consolidateOutlineNoteBlocks(enConsolidated, noteRules), enConsolidated, 'consolidateOutlineNoteBlocks must be idempotent (EN)');

  // Boundary guard: simple single-line note without threshold or child group stays untouched
  const simpleNote = ['请注意以下物质：', '组件X < 2.0%'];
  assert.deepEqual(consolidateOutlineNoteBlocks(simpleNote, noteRules), simpleNote, 'Simple single-line note without threshold/child group must remain untouched');

  // 19b. buildOutlineGroupHierarchyHints + classifyOutlineHierarchy nesting + sibling pop + 2.4 FP guard
  const govLive = resolveUserGovernanceContext({ targetLang: 'en' });
  const liveS2Mappings = (govLive.labelMappings || []).filter((m) => String(m.sectionHint || '') === '2');
  const hints = buildOutlineGroupHierarchyHints(liveS2Mappings, noteRules);
  const stackInput = [
    '2.1 物质或混合物的分类',
    '请注意以下物质：',
    'N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于2.0%，特定阈值浓度≥5%；',
    'GHS分类：',
    '依然液体3 H226',
    '急性毒性4 吸入性 H332',
    '急性毒性4 经皮H312',
    '皮肤腐蚀1B H314',
    '特异性靶器官系统毒性（一次接触）3 H335',
    '其他说明：保留在L1',
    '2.4 防范说明',
    '预防措施：',
    '戴防护手套。',
    '事故响应：',
    '灭火：干粉灭火。'
  ];
  const classified = classifyOutlineHierarchy(stackInput, {
    nestedGroupParents: hints.nestedGroupParents,
    nestedChildParentPairs: hints.nestedChildParentPairs
  });
  const lvlOf = (prefix) => classified.find((n) => String(n.text || '').startsWith(prefix))?.hierarchyLevel;
  assert.equal(lvlOf('2.1 '), 0);
  assert.equal(lvlOf('请注意以下物质'), 1, 'Container header stays L1');
  assert.equal(lvlOf('N,N-二甲基乙醇胺'), 2, 'Container description sits at L2');
  assert.equal(lvlOf('GHS分类'), 2, 'Nested child subgroup header sits at L2');
  assert.equal(lvlOf('依然液体3 H226'), 3, 'Nested child values sit at L3');
  assert.equal(lvlOf('特异性靶器官系统毒性'), 3, 'Last nested child value sits at L3');
  assert.equal(lvlOf('其他说明'), 1, 'Unrelated GROUP_HEADER after L3 pops back to L1');
  assert.equal(lvlOf('2.4 '), 0);
  assert.equal(lvlOf('预防措施'), 1);
  assert.equal(lvlOf('事故响应'), 1, 'FP Guard: un-nested 2.4 sibling header must stay L1');
  assert.equal(lvlOf('灭火'), 2);

  // 19c. Full buildStructuredContext2 parity on PA-3395 S3->S2 migrated notes + unseen EN translator fallback + FN/FP guards
  const paNoteText = cnRawBlock.join('\n');
  const paLikeC1 = {
    modelCode: 'PA-3395-PARITY',
    sections: {
      1: { sectionNumber: 1, title: '1. 标识', rows: [{ rowIndex: 0, cells: [{ text: '1. 标识' }] }, { rowIndex: 1, cells: [{ text: '1.1 产品名称：' }, { text: 'PA-3395-PARITY' }] }] },
      2: {
        sectionNumber: 2,
        title: '2. 危险性概述',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. 危险性概述' }] },
          { rowIndex: 1, cells: [{ text: '2.1 物质或混合物的分类\nGHS危险性类别：无\n2.4 防范说明\n预防措施：穿戴手套。\n事故响应：\n吸入：移至空气新鲜处。' }] }
        ]
      },
      3: {
        sectionNumber: 3,
        title: '3. 成分/组成信息',
        rows: [
          { rowIndex: 0, cells: [{ text: '3. 成分/组成信息' }] },
          { rowIndex: 1, cells: [{ text: '组分' }, { text: 'CAS' }, { text: '%' }] },
          { rowIndex: 2, cells: [{ text: '聚合物' }, { text: '保留' }, { text: '50' }] },
          { rowIndex: 3, cells: [{ text: paNoteText }] }
        ]
      }
    },
    components: [{ name: '聚合物', cas: '保留', concentration: '50' }],
    componentsNotes: [paNoteText],
    ghs: { isHazardous: false }
  };
  const builtPa = buildStructuredContext2(paLikeC1, {
    targetLang: 'en',
    targetLanguages: ['zh', 'en'],
    userGovernance: govLive,
    userPolicy: govLive.policy
  });
  const fwPa = builtPa.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines || [];
  const noteHdrIdx = fwPa.findIndex((l) => /^请注意以下物质/.test(l.textCn));
  assert.ok(noteHdrIdx >= 0, 'PA-3395 parity must include 请注意以下物质');
  const subSlice = fwPa.slice(noteHdrIdx, noteHdrIdx + 8);
  assert.equal(subSlice[0].hierarchyLevel, 1);
  assert.equal(subSlice[1].hierarchyLevel, 2);
  assert.match(subSlice[1].textCn, /质量浓度小于2\.0%，特定阈值浓度≥5%；$/);
  assert.match(subSlice[1].textEn, /^N,N-Dimethylethanolamine.*mass concentration < 2\.0%, specific concentration limit ≥ 5%;$/);
  assert.equal(/[\u4e00-\u9fff]/.test(subSlice[1].textEn), false, 'EN substance description must have 0 CJK chars');
  assert.equal(subSlice[2].hierarchyLevel, 2);
  assert.match(subSlice[2].textCn, /^GHS分类[:：]/);
  assert.equal(subSlice[2].textEn, 'GHS Classification:');
  for (let k = 3; k <= 7; k++) {
    assert.equal(subSlice[k].hierarchyLevel, 3, `GHS item #${k - 2} must be L3`);
  }
  assert.equal(fwPa.filter((l) => /H335/.test(l.textCn)).length, 1, 'FN Guard: H335 must appear once (no trailing duplicate)');
  assert.equal(fwPa.filter((l) => /特定阈值浓度/.test(l.textCn) && l.hierarchyLevel === 3).length, 0, 'FN Guard: threshold must NOT sit at L3');
  const accidentRespLine = fwPa.find((l) => /^事故响应/.test(l.textCn));
  assert.equal(accidentRespLine?.hierarchyLevel, 1, 'FP Guard: 2.4 事故响应 must stay L1 after nested L3 in 2.1');
  const unseenFallback = translateSection3Notes('N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度大于1.5%，特定阈值浓度≥3%；');
  assert.equal(/[\u4e00-\u9fff]/.test(unseenFallback), false, 'General section3NotesRules comparator fallback must leave 0 CJK chars');
  assert.match(unseenFallback, /mass concentration > 1\.5%, specific concentration limit ≥3%;/);

  // FP Guard #2: Standalone GHS分类 without 请注意以下物质 must never synthesize exogenous 请注意以下物质
  const standaloneGhsCtx2 = buildStructuredContext2({
    modelCode: 'STANDALONE-GHS',
    sections: {
      1: { sectionNumber: 1, title: '1. 标识', rows: [{ rowIndex: 0, cells: [{ text: '1. 标识' }] }, { rowIndex: 1, cells: [{ text: '1.1 产品名称：' }, { text: 'STANDALONE-GHS' }] }] },
      2: { sectionNumber: 2, title: '2. 危险性概述', rows: [{ rowIndex: 0, cells: [{ text: '2. 危险性概述' }] }, { rowIndex: 1, cells: [{ text: '2.1 物质或混合物的分类\nGHS分类：\n依然液体3 H226' }] }] }
    },
    ghs: { isHazardous: true }
  }, { targetLang: 'en', targetLanguages: ['zh', 'en'], userGovernance: govLive, userPolicy: govLive.policy });
  const standaloneFw = standaloneGhsCtx2.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines || [];
  assert.equal(standaloneFw.some((l) => /请注意以下物质|following substance/i.test(`${l.textCn} ${l.textEn}`)), false, 'FP Guard: standalone GHS分类 must never fabricate 请注意以下物质');
  assert.equal(standaloneFw.find((l) => /^GHS分类/.test(l.textCn))?.hierarchyLevel, 1, 'Standalone GHS分类 stays L1');

  // 19d. Blind Non-MSDS Domain Test (Electronics BOM / RoHS Compliance Notice) — 0 L2 code edits!
  const blindBomDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-blind-bom-'));
  const blindBomDb = path.join(blindBomDir, 'bom_config.db');
  try {
    saveUserLabelMapping({
      id: 'bom_ulm_notice',
      sectionHint: '2',
      sourceLabel: 'Restriction Notice',
      targetLabel: 'Restriction Notice:',
      parentGroup: '2.1 Compliance',
      targetRole: 'SUB_LABEL',
      hierarchyLevel: 1
    }, blindBomDb);
    saveUserLabelMapping({
      id: 'bom_ulm_endpoints',
      sectionHint: '2',
      sourceLabel: 'Hazard Endpoints',
      targetLabel: 'Hazard Endpoints:',
      parentGroup: 'Restriction Notice:',
      targetRole: 'SUB_LABEL',
      hierarchyLevel: 2
    }, blindBomDb);
    const bomDomainPack = {
      packId: 'electronics-bom-test',
      standardSectionTitlesEn: { '2. RoHS Compliance': '2. RoHS Compliance' },
      l1Policies: [
        {
          id: 'bom_outline_policy',
          stage: 'pre_outline',
          priority: 10,
          match: { excludeMultiCol: true, maxCellCount: 2, allowedSections: [2], textPattern: 'Restriction Notice|Hazard Endpoints|Disposal' },
          op: 'text_replace_and_split',
          params: { unwrapSoftWraps: true },
          noteConsolidationRules: [
            {
              id: 'bom_restriction_note',
              enabled: true,
              anchorPattern: '^Restriction\\s+Notice[：:]?$',
              anchorFlags: 'i',
              blockBoundaryPattern: '^(?:\\d+\\.\\d+|Restriction\\s+Notice|Disposal)',
              appendToDescPatterns: ['^Exemption\\s+threshold\\b'],
              joinSeparator: ', ',
              joinedSuffix: ';',
              lowercaseAppendedAsciiStart: true,
              childGroupHeaderPatterns: ['^Hazard\\s+Endpoints\\s*:'],
              dedupeTrailingWithinBlock: true
            }
          ]
        }
      ],
      noteConsolidationRules: [
        {
          id: 'bom_restriction_note',
          enabled: true,
          anchorPattern: '^Restriction\\s+Notice[：:]?$',
          anchorFlags: 'i',
          blockBoundaryPattern: '^(?:\\d+\\.\\d+|Restriction\\s+Notice|Disposal)',
          appendToDescPatterns: ['^Exemption\\s+threshold\\b'],
          joinSeparator: ', ',
          joinedSuffix: ';',
          lowercaseAppendedAsciiStart: true,
          childGroupHeaderPatterns: ['^Hazard\\s+Endpoints\\s*:'],
          dedupeTrailingWithinBlock: true
        }
      ]
    };
    const bomGov = {
      ...resolveUserGovernanceContext({ targetLang: 'en' }, blindBomDb),
      policy: {
        section2OutlinePolicy: {
          useLabelMappingsGrouping: false,
          parentOrder: ['2.1 Compliance', '2.2 End-of-Life']
        },
        outlineAlignment: { unwrapMultiLineValues: true, colWidthDxa: 9579, indentStepChars: 1.5 }
      }
    };
    const bomHints = buildOutlineGroupHierarchyHints(bomGov.labelMappings, bomDomainPack.noteConsolidationRules);
    const bomConsolidated = consolidateOutlineNoteBlocks([
      '2.1 Compliance',
      'Restriction Notice:',
      'DEHP plasticizer, mass concentration < 0.08%',
      'Hazard Endpoints: RoHS-1 H401; RoHS-2 H360; RoHS-3 H373',
      'Exemption threshold >= 0.1%',
      'RoHS-3 H373',
      'Disposal:',
      'Recycle as e-waste per Directive 2012/19/EU.'
    ], bomDomainPack.noteConsolidationRules);
    const bomNorm = normalizeOutlineLines(bomConsolidated, {
      unwrapMultiLineValues: true,
      colWidthDxa: 9579,
      preserveHangingLabelPattern: bomHints.preserveHangingPattern
    });
    const bomTree = classifyOutlineHierarchy(Array.isArray(bomNorm) ? bomNorm : bomNorm.lines, {
      nestedGroupParents: bomHints.nestedGroupParents,
      nestedChildParentPairs: bomHints.nestedChildParentPairs
    });
    const bomLvl = (p) => bomTree.find((n) => String(n.text || '').startsWith(p))?.hierarchyLevel;
    assert.equal(bomLvl('2.1 Compliance'), 0);
    assert.equal(bomLvl('Restriction Notice:'), 1, 'Blind BOM container stays L1');
    assert.equal(bomLvl('DEHP plasticizer'), 2, 'Blind BOM description stays L2 with merged threshold');
    assert.match(bomTree.find((n) => String(n.text || '').startsWith('DEHP plasticizer'))?.text || '', /mass concentration < 0\.08%, exemption threshold >= 0\.1%;$/);
    assert.equal(bomLvl('Hazard Endpoints:'), 2, 'Blind BOM subgroup header nests at L2');
    assert.equal(bomLvl('RoHS-1 H401'), 3, 'Blind BOM endpoint 1 nests at L3');
    assert.equal(bomLvl('RoHS-3 H373'), 3, 'Blind BOM endpoint 3 nests at L3');
    assert.equal(bomTree.filter((n) => /RoHS-3 H373/.test(String(n.text || ''))).length, 1, 'Blind BOM suppresses duplicate RoHS-3 once');
    assert.equal(bomLvl('Disposal: Recycle as e-waste per Directive 2012/19/EU.'), 1, 'Blind BOM sibling Disposal pops back to L1 and folds single short value cleanly');
  } finally {
    closeUserConfigDb(blindBomDb);
    fs.rmSync(blindBomDir, { recursive: true, force: true });
  }

  // 19e. OrthoAudit P1-P9 Adversarial Regression Suite (no numeric collision, presplit dedupe, trailing KV order, consecutive inline anchors, inline GHS sibling, EN 2.4 L2 parity, blind DB TM isolation)
  {
    const pHintsEmpty = buildOutlineGroupHierarchyHints([], []);
    const en24Lines = [
      '2.4 Precautionary statements',
      'Response:',
      'Inhalation:',
      'Move to fresh air immediately.',
      'Call a poison center if unwell.',
      'Ingestion: Rinse mouth.'
    ];
    // P1_EMPTY + P2_EN24_LIVE: both empty hints and live hints must keep Ingestion: at L2 under Response:
    const en24EmptyCls = classifyOutlineHierarchy(en24Lines, {
      nestedGroupParents: pHintsEmpty.nestedGroupParents,
      nestedChildParentPairs: pHintsEmpty.nestedChildParentPairs
    });
    assert.equal(en24EmptyCls.find((n) => /^Ingestion:/.test(n.text))?.hierarchyLevel, 2, 'P1_EMPTY: empty hints must not pop EN 2.4 Ingestion out of L2');
    const en24LiveCls = classifyOutlineHierarchy(en24Lines, {
      nestedGroupParents: hints.nestedGroupParents,
      nestedChildParentPairs: hints.nestedChildParentPairs
    });
    assert.equal(en24LiveCls.find((n) => /^Ingestion:/.test(n.text))?.hierarchyLevel, 2, 'P2_EN24_LIVE: live hints must not pop undeclared EN 2.4 Ingestion out of L2');

    // P8_CTX2_EN24_2LINE: End-to-end EN buildStructuredContext2 on 2.4 Response -> Inhalation -> 2 lines -> Ingestion
    const p8Ctx2 = buildStructuredContext2({
      modelCode: 'EN-24-PARITY',
      sections: {
        1: { sectionNumber: 1, title: '1. Identification', rows: [{ rowIndex: 0, cells: [{ text: '1. Identification' }] }, { rowIndex: 1, cells: [{ text: '1.1 Product name:' }, { text: 'EN-24-PARITY' }] }] },
        2: { sectionNumber: 2, title: '2. Hazards Identification', rows: [{ rowIndex: 0, cells: [{ text: '2. Hazards Identification' }] }, { rowIndex: 1, cells: [{ text: en24Lines.join('\n') }] }] }
      },
      ghs: { isHazardous: false }
    }, { targetLang: 'en', sourceLanguage: 'en', userGovernance: govLive, userPolicy: govLive.policy });
    const p8Fw = p8Ctx2.sections['2'].items.find((i) => i.role === 'FULL_WIDTH_STRUCTURED')?.lines || [];
    assert.equal(p8Fw.find((l) => /Ingestion:/i.test(l.textEn))?.hierarchyLevel, 2, 'P8_CTX2_EN24_2LINE: end-to-end EN 2.4 Ingestion must remain L2');

    // P3_PRESPLIT + P4_TRAIL_KV: pre-split child group dedupes intra-block duplicate AND post-child KV stays after child group
    const p34 = consolidateOutlineNoteBlocks([
      '请注意以下物质：',
      'N,N-二甲基乙醇胺，中和剂',
      'GHS分类：',
      '依然液体3 H226',
      '特异性靶器官系统毒性（一次接触）3 H335',
      '特定阈值浓度≥5%',
      '特异性靶器官系统毒性（一次接触）3 H335',
      '备注：仅供工业使用'
    ], noteRules);
    assert.deepEqual(p34, [
      '请注意以下物质：',
      'N,N-二甲基乙醇胺，中和剂，特定阈值浓度≥5%；',
      'GHS分类：',
      '依然液体3 H226',
      '特异性靶器官系统毒性（一次接触）3 H335',
      '备注：仅供工业使用'
    ], 'P3_PRESPLIT + P4_TRAIL_KV: pre-split child group deduplicates H335 cleanly and preserves post-child KV order');

    // P5_NUM: numeric quantities must never collide under normalizeHeadingStem/content key
    const p5Rules = [{
      id: 'p5_num_rule',
      enabled: true,
      anchorPattern: '^Restriction\\s+Notice[：:]?$',
      appendToDescPatterns: ['^Threshold\\b'],
      childGroupHeaderPatterns: ['^Endpoints\\s*:'],
      dedupeTrailingWithinBlock: true
    }];
    const p5 = consolidateOutlineNoteBlocks([
      'Restriction Notice:',
      'Compound A < 0.1%',
      'Endpoints: 100 mg/kg; 200 mg/kg',
      '200 mg/kg'
    ], p5Rules);
    assert.deepEqual(p5, [
      'Restriction Notice:',
      'Compound A < 0.1%',
      'Endpoints: 100 mg/kg; 200 mg/kg'
    ], 'P5_NUM: inline endpoints preserve distinct 100 mg/kg vs 200 mg/kg while deduping exact 200 mg/kg duplicate');
    const p5PreSplit = consolidateOutlineNoteBlocks([
      'Restriction Notice:',
      'Compound A < 0.1%',
      'Endpoints:',
      '100 mg/kg',
      '200 mg/kg'
    ], p5Rules);
    assert.deepEqual(p5PreSplit, [
      'Restriction Notice:',
      'Compound A < 0.1%',
      'Endpoints:',
      '100 mg/kg',
      '200 mg/kg'
    ], 'P5_NUM: distinct numeric quantities 100 mg/kg and 200 mg/kg must never collapse');

    // P6_CONSEC_INLINE: consecutive inline anchors split cleanly without merging across blocks
    const p6Rules = [{
      id: 'p6_inline_rule',
      enabled: true,
      anchorPattern: '^Note[：:]?$',
      appendToDescPatterns: ['^Limit[：:]'],
      childGroupHeaderPatterns: ['^GHS[：:]'],
      joinSeparator: ', ',
      joinedSuffix: ';',
      lowercaseAppendedAsciiStart: true
    }];
    const p6 = consolidateOutlineNoteBlocks([
      'Note: Substance A',
      'GHS: H226',
      'Note: Substance B',
      'Limit: >= 5%'
    ], p6Rules);
    assert.deepEqual(p6, [
      'Note:',
      'Substance A',
      'GHS: H226',
      'Note:',
      'Substance B, limit: >= 5%;'
    ], 'P6_CONSEC_INLINE: adjacent inline anchor must break previous block and keep Block A & B independent');

    // P7_INLINE_GHS: inline declared child KV inside container must not trap next unrelated KV at L2
    const p7Cls = classifyOutlineHierarchy([
      '2.1 物质或混合物的分类',
      '请注意以下物质：',
      'N,N-二甲基乙醇胺；',
      'GHS分类：依然液体3 H226',
      '其他说明：保留在L1'
    ], {
      nestedGroupParents: hints.nestedGroupParents,
      nestedChildParentPairs: hints.nestedChildParentPairs
    });
    assert.equal(p7Cls.find((n) => /^GHS分类/.test(n.text))?.hierarchyLevel, 2, 'P7_INLINE_GHS: inline declared child sits at L2');
    assert.equal(p7Cls.find((n) => /^其他说明/.test(n.text))?.hierarchyLevel, 1, 'P7_INLINE_GHS: subsequent unrelated KV sits at L1');

    // P9_BLIND_DB_TM_KEYS: fresh sandbox DB must not pre-seed MSDS S2/PA-3395 sample TM strings, and listUserLabelMappings respects sectionHint filter
    const p9Dir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-p9-blind-'));
    const p9Db = path.join(p9Dir, 'blind_clean.db');
    try {
      const p9Gov = resolveUserGovernanceContext({ targetLang: 'en' }, p9Db);
      assert.equal(p9Gov.tmMap['依然液体3 H226'], undefined, 'P9_BLIND_DB_TM_KEYS: fresh DB must not contain PA-3395 sample typo TM');
      assert.equal(p9Gov.tmMap['请注意以下物质：'], undefined, 'P9_BLIND_DB_TM_KEYS: fresh DB must not pre-seed MSDS S2 note TM without explicit seeding');
      saveUserLabelMapping({ id: 'p9_s1', sectionHint: '1', sourceLabel: 'A', targetLabel: 'A:' }, p9Db);
      saveUserLabelMapping({ id: 'p9_s2', sectionHint: '2', sourceLabel: 'B', targetLabel: 'B:' }, p9Db);
      const sec2Rows = userConfigDbModule.listUserLabelMappings({ sectionHint: '2' }, p9Db);
      assert.equal(sec2Rows.length, 1, 'listUserLabelMappings({ sectionHint }) must filter in SQL');
      assert.equal(sec2Rows[0].id, 'p9_s2');
    } finally {
      closeUserConfigDb(p9Db);
      fs.rmSync(p9Dir, { recursive: true, force: true });
    }
  }

  console.log('✅ PASS [19]: L1/L2 容器嵌套栈 (L1->L2+L2->L3)、块内归并去重、2.4兄弟隔离、无锚防幻觉及 Blind Electronics BOM 验证全部通过');
}

// 20. Language-Scoped Physical Unit & Symbol Normalization + FP/FN + Blind ja/de Channels ([ISSUE-01]/[ISSUE-02]/[ISSUE-03])
{
  const domainPack = loadDomainPack();
  const unitFmtRules = domainPack.unitFormattingRules;
  const zhOpts = { channel: 'zh', unitFormattingRules: unitFmtRules };
  const enOpts = { channel: 'en', unitFormattingRules: unitFmtRules };

  // 20.1 End-to-end buildStructuredContext2 (zh source -> CN/EN channel symmetry)
  const sampleCtx1 = {
    modelCode: 'PA-3395',
    sections: {
      1: {
        title: '第1部分 化学品及企业标识',
        rows: [
          { rowIndex: 1, cells: [{ text: '1.1 产品名称：' }, { text: '水性羟基丙烯酸分散体 Model A100C / PU-202C' }] }
        ]
      },
      2: {
        title: '第2部分 危险性概述',
        rows: [
          { rowIndex: 1, cells: [{ text: '2.4 其它危险性：\n温度范围 5-35℃，无其他已知危险。' }] }
        ]
      },
      8: {
        title: '第8部分 接触控制和个体防护',
        rows: [
          { rowIndex: 1, cells: [{ text: '8.1 接触控制：\n手套材料厚度 >= 0.4 mm；突破时间 >= 480 min。' }] }
        ]
      },
      9: {
        title: '第9部分 理化特性',
        rows: [
          { rowIndex: 1, cells: [{ text: '9.4 沸点、初沸点和沸程：' }, { text: '约100℃' }] },
          { rowIndex: 2, cells: [{ text: '9.5 闪点：' }, { text: '95 ° C' }] },
          { rowIndex: 3, cells: [{ text: '9.11 密度和/或相对密度：' }, { text: '1.05g/cm3（25℃）' }] },
          { rowIndex: 4, cells: [{ text: '9.16 运动黏度：' }, { text: '50-4000 mPa·s（25 ° C）' }] }
        ]
      },
      14: {
        title: '第14部分 运输信息',
        rows: [
          { rowIndex: 1, cells: [{ text: '14.4 包装类别：\n温度不可高于+50 ° C，温度不可低于－5℃。' }] }
        ]
      }
    }
  };
  const c2 = buildStructuredContext2(sampleCtx1, {
    domainPack,
    userGovernance: { tmMap: {}, fieldMappings: [], policy: {} },
    translations: {
      '水性羟基丙烯酸分散体 Model A100C / PU-202C': 'Waterborne hydroxy acrylic dispersion Model A100C / PU-202C',
      '温度范围 5-35℃，无其他已知危险。': 'Temperature range 5-35℃, no other known hazards.',
      '手套材料厚度 >= 0.4 mm；突破时间 >= 480 min。': 'Glove material thickness >= 0.4 mm; breakthrough time >= 480 min.',
      '约100℃': 'Approx. 100 °C',
      '95℃': '95 °C',
      '1.05 g/cm³（25℃）': '1.05 g/cm³ (25 °C)',
      '50-4000 mPa.s（25℃）': '50-4000 mPa·s (25 °C)',
      '温度不可高于+50℃，温度不可低于－5℃。': 'Temperature must not exceed +50°C and must not fall below -5°C.'
    }
  });
  const s1Cn = JSON.stringify(c2.sections['1'].items.map((i) => i.valueCn || i.textCn || ''));
  const s1En = JSON.stringify(c2.sections['1'].items.map((i) => i.valueEn || i.textEn || ''));
  assert.ok(s1Cn.includes('PU-202C') && s1Cn.includes('Model A100C'), 'FP guard: CN preserves PU-202C and Model A100C');
  assert.ok(s1En.includes('PU-202C') && s1En.includes('Model A100C'), 'FP guard: EN preserves PU-202C and Model A100C');

  const s9Cn = c2.sections['9'].items.map((i) => i.valueCn || '').join(' | ');
  const s9En = c2.sections['9'].items.map((i) => i.valueEn || '').join(' | ');
  assert.ok(s9Cn.includes('约100℃') && s9Cn.includes('95℃'), `CN S9 uses tight ℃, got: ${s9Cn}`);
  assert.ok(!/(?<![A-Za-z0-9_])[°º]\s*C(?![A-Za-z0-9_])/.test(s9Cn), `CN S9 must contain zero °C/° C, got: ${s9Cn}`);
  assert.ok(s9Cn.includes('50-4000 mPa.s（25℃）'), `CN S9 viscosity must use mPa.s + 25℃, got: ${s9Cn}`);
  assert.ok(s9Cn.includes('1.05 g/cm³（25℃）'), `CN S9 density must normalize g/cm3 -> g/cm³ + 25℃, got: ${s9Cn}`);
  assert.ok(s9En.includes('Approx. 100 °C') && s9En.includes('95 °C'), `EN S9 uses $1 °C, got: ${s9En}`);
  assert.ok(!/\u2103/.test(s9En), `EN S9 must contain zero ℃, got: ${s9En}`);
  assert.ok(s9En.includes('50-4000 mPa·s (25 °C)'), `EN S9 viscosity uses middle dot mPa·s (25 °C), got: ${s9En}`);

  const s8Cn = c2.sections['8'].items.map((i) => i.valueCn || i.textCn || '').join(' ');
  const s8En = c2.sections['8'].items.map((i) => i.valueEn || i.textEn || '').join(' ');
  assert.ok(s8Cn.includes('≥ 0.4 mm') && s8Cn.includes('≥ 480 min'), `CN S8 normalizes >= -> ≥, got: ${s8Cn}`);
  assert.ok(s8En.includes('≥ 0.4 mm') && s8En.includes('≥ 480 min'), `EN S8 normalizes >= -> ≥, got: ${s8En}`);

  const s14Cn = c2.sections['14'].items.map((i) => i.valueCn || i.textCn || '').join(' ');
  const s14En = c2.sections['14'].items.map((i) => i.valueEn || i.textEn || '').join(' ');
  assert.ok(s14Cn.includes('+50℃') && s14Cn.includes('－5℃'), `CN S14 normalizes +50 ° C -> +50℃ while preserving fullwidth minus －5℃, got: ${s14Cn}`);
  assert.ok(s14En.includes('+50 °C') && s14En.includes('-5 °C'), `EN S14 produces +50 °C and -5 °C, got: ${s14En}`);

  // 20.2 Reverse EN -> CN symmetry (dirty reverse Chinese output normalized cleanly to zh channel)
  const enSourceCtx1 = {
    modelCode: 'REV-3395',
    sections: {
      9: {
        title: 'SECTION 9: Physical and chemical properties',
        rows: [
          { rowIndex: 1, cells: [{ text: '9.5 Flash point:' }, { text: '95 °C' }] },
          { rowIndex: 2, cells: [{ text: '9.16 Kinematic viscosity:' }, { text: '50-4000 mPa·s (25 °C)' }] }
        ]
      }
    }
  };
  const revC2 = buildStructuredContext2(enSourceCtx1, {
    domainPack,
    userGovernance: { tmMap: {}, fieldMappings: [], policy: {} },
    sourceLanguage: 'en',
    targetLanguages: ['en', 'zh'],
    translations: {
      '95 °C': '95 ° C',
      '50-4000 mPa·s (25 °C)': '50-4000 mPa·s（25 ° C）'
    }
  });
  const revCnText = revC2.sections['9'].items.map((i) => i.valueCn || '').join(' | ');
  const revEnText = revC2.sections['9'].items.map((i) => i.valueEn || '').join(' | ');
  assert.ok(revCnText.includes('95℃') && revCnText.includes('50-4000 mPa.s（25℃）'), `Reverse CN normalizes ° C/mPa·s -> ℃/mPa.s, got: ${revCnText}`);
  assert.ok(revEnText.includes('95 °C') && revEnText.includes('50-4000 mPa·s (25 °C)'), `Reverse EN keeps °C/mPa·s, got: ${revEnText}`);

  // 20.3 Direct FP / FN boundary probes & preserveFullwidthPunctuation
  assert.equal(sanitizeDegreeAndPunctuation('PU-202C / Model A100C / Vitamin C', zhOpts), 'PU-202C / Model A100C / Vitamin C', 'FP: zh preserves C codes');
  assert.equal(sanitizeDegreeAndPunctuation('PU-202C / Model A100C / Vitamin C', enOpts), 'PU-202C / Model A100C / Vitamin C', 'FP: en preserves C codes');
  assert.equal(sanitizeDegreeAndPunctuation('a >= b; <tag x=">=5">xml</tag>; ＞40; －5', zhOpts), 'a >= b; <tag x=">=5">xml</tag>; ＞40; －5', 'FP: zh preserves non-numeric >= and fullwidth ＞/－');
  assert.equal(sanitizeDegreeAndPunctuation('pH：', zhOpts), 'pH：', 'FP: zh preserves trailing fullwidth colon on non-CJK label');
  assert.equal(sanitizeDegreeAndPunctuation('9.5 Flash point:', enOpts), '9.5 Flash point:', 'P6: en preserves trailing colon on Flash point label');
  assert.equal(sanitizeDegreeAndPunctuation('3M tape 5mm', enOpts), '3M tape 5 mm', 'P11: case-sensitive unitTokens preserve 3M while spacing 5 mm');
  assert.equal(sanitizeUniversalDegreeAndPunctuation('95 ℃; 温度 >= -5 ℃', zhOpts), '95℃; 温度 ≥ -5℃', 'P7/P8: zh compacts 95 ℃ and handles signed >= -5');
  assert.equal(sanitizeUniversalDegreeAndPunctuation('Temp >= -5 ℃', enOpts), 'Temp ≥ -5 °C', 'P8: en normalizes signed >= -5 and °C');
  assert.equal(healTargetSpacing('50-4000 mPa.s'), '50-4000 mPa.s', 'P3: channel-less healTargetSpacing must not split lowercase mPa.s');
  assert.equal(sanitizeUniversalDegreeAndPunctuation('4000mPa·s（25 ° C）\n厚度 >= 0.4 mm', { ...zhOpts, structuralCleanup: false }), '4000 mPa.s（25℃）\n厚度 ≥ 0.4 mm', 'FN: zh compacts ° C, preserves newline, mPa·s->mPa.s, >= -> ≥');
  assert.equal(healTargetSpacing('Temperature must not exceed +50°C and must not fall below -5°C; >= 0.4mm; 5-35℃', enOpts), 'Temperature must not exceed +50 °C and must not fall below -5 °C; ≥ 0.4 mm; 5-35 °C', 'FN: en expands °C/℃ -> $1 °C, spaces mm, normalizes >= -> ≥');

  // 20.3b governContext EN physicalProperties + materializeRestructuredRowItems channel forwarding (P4a, P5)
  const govRes = governContext(
    { modelCode: 'PA-3395', sections: { 2: '无危' }, physicalProperties: [{ label: '9.16 动力粘度：', value: '50-4000 mPa·s（25 ° C）' }] },
    { domainPack, userGovernance: { tmMap: { '50-4000 mPa.s（25℃）': '50-4000 mPa.s（25℃）' }, fieldMappings: [], policy: {} } }
  );
  assert.equal(govRes.cn.physicalProperties[0].value, '50-4000 mPa.s（25℃）', 'P4a: governContext cn property stays zh channel');
  assert.equal(govRes.en.physicalProperties[0].value, '50-4000 mPa·s（25 °C）', 'P4a: governContext en property uses en channel, not leaked cn ℃/mPa.s');

  const matItems = materializeRestructuredRowItems({
    existingItems: [{ rowIndex: 0, role: 'SECTION_HEADER', textCn: '9. 理化特性', textEn: '9. Physical' }],
    submittedNodes: [{ sectionNumber: 9, rowIndex: 1, lineIndex: null, gridType: 'kv', roleParamsKey: 'SEQUENCED_LABEL', labelText: '9.16 动力粘度：', valueText: '50-4000 mPa·s（25 ° C）', valueEn: '50-4000 mPa.s (25°C)' }],
    unitFormattingRules: unitFmtRules,
    userGovernance: null
  });
  assert.equal(matItems[1].valueCn, '50-4000 mPa.s（25℃）', 'P5: materialized Cn normalizes via zh channel');
  assert.equal(matItems[1].valueEn, '50-4000 mPa·s (25 °C)', 'P5: materialized En normalizes via en channel');

  // 20.4 Standalone UNIVERSAL_OPERATORS.inline_kv_split target-channel sanitization symmetry
  const splitRes = UNIVERSAL_OPERATORS.inline_kv_split(
    { rowIndex: 1, text: '闪点：95 ° C，厚度 >= 0.4 mm' },
    { splitPattern: '^([^：:]+)[：:]\\s*(.+)$', colonByChannel: { zh: '：', en: ':' }, channelOutputAliases: { zh: ['Cn'], en: ['En'] }, targetChannelsBySource: { zh: ['en'] } },
    null,
    {
      sourceLanguage: 'zh',
      unitFmtOpts: unitFmtRules,
      sanitizeFn: sanitizeDegreeAndPunctuation,
      translateChannelFn: (_ch, txt) => txt.replace('厚度 ≥ 0.4 mm', 'thickness >= 0.4 mm')
    }
  );
  assert.equal(splitRes.items[0].valueCn, '95℃，厚度 ≥ 0.4 mm', 'inline_kv_split source zh channel uses ℃ and ≥');
  assert.equal(splitRes.items[0].valueEn, '95 °C，thickness ≥ 0.4 mm', 'inline_kv_split target en channel uses °C and ≥');

  // 20.5 Variant-aware auditContext2 (C2-P02 CN vs EN vs blind ja symmetry)
  const makeAuditPayload = (variant, val) => ({
    modelCode: 'PA-3395',
    variant,
    isNonHazardous: false,
    stage: 'STAGE_2_AGENT_SPECIFICATION_REFINED',
    editorOps: Array.from({ length: 16 }, (_, idx) => ({ op: 'preClear', sectionNumber: idx + 1 })),
    sections: Array.from({ length: 16 }, (_, idx) => ({
      sectionNumber: idx + 1,
      slots: idx + 1 === 9 ? [{ slotKey: 'S9:R2:V', label: '闪点', value: val, semanticType: 'VALUE', sourceOrigin: 'S9:R2' }] : []
    }))
  });
  assert.equal(auditContext2(makeAuditPayload('CN', '95℃，PU-202C')).issues.length, 0, 'C2-P02 CN clean ℃ + PU-202C passes');
  assert.ok(auditContext2(makeAuditPayload('CN', '95 ° C')).issues.some((i) => i.code === 'C2-P02_CHINESE_SPLIT_DEGREE_SYMBOL'), 'C2-P02 catches split ° C in CN');
  assert.ok(auditContext2(makeAuditPayload('CN', '95 ℃')).issues.some((i) => i.code === 'C2-P02_CHINESE_SPACED_DEGREE_SYMBOL'), 'P10b: C2-P02 catches spaced 95 ℃ in CN');
  assert.equal(auditContext2(makeAuditPayload('EN', '95 °C')).issues.length, 0, 'C2-P02 EN clean °C passes');
  assert.ok(auditContext2(makeAuditPayload('EN', '95℃')).issues.some((i) => i.code === 'C2-P02_CHINESE_DEGREE_SYMBOL'), 'C2-P02 catches ℃ in EN');
  assert.ok(auditContext2(makeAuditPayload('EN', '95°C')).issues.some((i) => i.code === 'C2-P02_MISSING_DEGREE_SPACE'), 'P10: C2-P02 catches tight 95°C missing space in EN');
  assert.ok(auditContext2(makeAuditPayload('EN', '95 ° C')).issues.some((i) => i.code === 'C2-P02_SPLIT_DEGREE_SYMBOL'), 'C2-P02 catches split ° C in EN');
  assert.equal(auditContext2(makeAuditPayload('ja', '25℃')).issues.length, 0, 'P9: C2-P02 must not falsely flag unknown blind ja channel ℃ as EN');

  // 20.6 Blind non-MSDS orthogonal channel pair (ja / de) driven 100% by L1 schema with L2 diff = 0
  const blindChannels = {
    ja: {
      sentenceSpacing: false,
      structuralCleanup: false,
      unitTokens: ['L/min', 'kW'],
      unitNormalizations: [
        { pattern: '(\\d+(?:\\.\\d+)?)\\s*degC\\b', flags: 'gi', replacement: '$1℃' },
        { pattern: '=>', flags: 'g', replacement: '⇒' }
      ]
    },
    de: {
      sentenceSpacing: true,
      structuralCleanup: true,
      unitTokens: ['bar', 'kW'],
      unitNormalizations: [
        { pattern: '(\\d+(?:\\.\\d+)?)\\s*℃', flags: 'g', replacement: '$1 °C' },
        { pattern: '=>', flags: 'g', replacement: '→' }
      ]
    }
  };
  const blindMerged = mergeUnitFormattingRules(
    { channels: { JA: blindChannels.ja, DE: blindChannels.de } },
    { channels: { ja: { unitNormalizations: [{ pattern: '<=', flags: 'g', replacement: '≦' }] } } }
  );
  assert.deepEqual(blindMerged.channels.ja.unitTokens, ['L/min', 'kW'], 'P1: case-insensitive JA+ja channel merge preserves base unitTokens');
  assert.equal(resolveChannelUnitPolicy({ channel: 'JA', unitFormattingRules: blindMerged }).channel, 'ja', 'normalizeChannelKey folds JA -> ja');
  assert.equal(
    sanitizeUniversalDegreeAndPunctuation('定格 25 degC => 12L/min <= 30kW', { channel: 'ja', unitFormattingRules: blindMerged }),
    '定格 25℃ ⇒ 12 L/min ≦ 30 kW',
    'Blind non-MSDS ja channel resolves 100% from injected L1 schema'
  );
  assert.equal(
    healTargetSpacing('Nenndruck 2.5bar=>85℃', { channel: 'de', channels: blindChannels }),
    'Nenndruck 2.5 bar→85 °C',
    'Blind non-MSDS de channel resolves 100% from injected L1 schema'
  );
  assert.equal(
    healTargetSpacing('2.1Überblick', { channel: 'de', channels: blindChannels }),
    '2.1 Überblick',
    'P2: healTargetSpacing preserves Unicode letter spacing for German umlauts'
  );

  console.log('✅ PASS [20]: 通道级符号/单位治理 (CN/EN 对称、FP/FN 防线、P1-P11 修复、C2-P02 与 Blind ja/de) 全部通过');
}

console.log('ALL UNIVERSAL PARITY TESTS PASSED!');
