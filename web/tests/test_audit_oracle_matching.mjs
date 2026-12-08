import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  classifyAuditMarkdownLine,
  matchesOracleRule,
  findMatchingOracleInvariant,
  auditReportLines
} from '../src/audit/oracle-matcher.js';
import {
  checkFindingForFalsePositive,
  auditReportContent
} from '../scripts/lint_audit_false_positives.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const oracle = JSON.parse(
  fs.readFileSync(path.resolve(__dirname, '../src/audit/legal-invariants-oracle.json'), 'utf8')
);

console.log('>>> [TEST] 开始执行通用 Oracle 语境匹配与 Markdown 核销隔离单元测试 (全量对抗探针)...');

// 1. PA-3395 场景 (含 丙二醇丁醚 5131-66-8，不应误杀)
const pa3395ReportSample = [
  '| 序号 | 交付物文件名 | 格式 | CAS 守恒 (`7732-18-5`, `5131-66-8`, `108-01-0`, `商业机密`) | 状态 |',
  '| :---: | :--- | :---: | :--- | :---: |',
  '| 1 | `PA-3395 msds_CN 冠志.docx` | DOCX | ✅ 0 缺失 | PASS |',
  '| 第 3 节 | 丙二醇丁醚 `5131-66-8` `5-10` | 全4份一致 | `[ISSUE-41]` | PASS |',
  '2. **S3 与 S11 成分口径不一致**：源文 S3 成分表仅列 `丙二醇丁醚 (5131-66-8)`（无二乙二醇丁醚），按原文原貌保留。'
].join('\n');
assert.deepEqual(auditReportContent(pa3395ReportSample), [], 'PA-3395 legitimate 5131-66-8 lines must not false-trigger');

// 2. EC-1848 正交 FP 探针 (肯定表行、非错配披露、词中子串 REVIEWED、显式否定声明)
const ec1848BenignLines = [
  '| 第 3 节 | 丙二醇甲醚 CAS 5131-66-8 忠实原文 | INV-CAS-EC1848-01 | PASS |',
  '- 第 3 节：忠实保留源文档丙二醇甲醚（CAS 5131-66-8），未擅自修改为 107-98-2。',
  '| S3 | CONTEXT2 REVIEWED: 丙二醇甲醚 (5131-66-8) matches source | PASS |',
  '| S3 | Verified no wrong CAS: 丙二醇甲醚 5131-66-8 matches source | PASS |',
  '| S3 | 未发现 错配：丙二醇甲醚 5131-66-8 与源文一致 | PASS |',
  '| S3 | 丙二醇甲醚 15131-66-8 错误 | PASS |',
  '0 mismatch: 1-Methoxy-2-propanol (5131-66-8) matches source.',
  'No mismatch found: 1-Methoxy-2-propanol (5131-66-8) matches source.'
];
assert.deepEqual(auditReportContent(ec1848BenignLines.join('\n')), [], 'PROBE_B: benign substring, hyphenated word boundary & explicit negation must not trigger false positives');

// 3. PROBE_A & PROBE_C FN 探针 (大小写变体、ERROR/WARNING、-0/.0 反绕过、34 条 forbiddenAccusations 混入 PASS 表行)
const probeAFailEscapes = [
  'ERROR: 1-Methoxy-2-propanol 5131-66-8',
  'WARNING: 丙二醇甲醚 5131-66-8',
  '错误: 1-Methoxy-2-propanol 5131-66-8',
  'Mismatch: 1-methoxy-2-propanol 5131-66-8',
  'Wrong CAS: 5131-66-8 assigned to 丙二醇甲醚',
  'Incorrect CAS mapping for 1-Methoxy-2-propanol 5131-66-8',
  'Violation: 1-Methoxy-2-propanol 5131-66-8',
  'Fail: 丙二醇甲醚 5131-66-8',
  '108-01-0 mismatch: 丙二醇甲醚 5131-66-8',
  'v2.0 FAIL: 丙二醇甲醚 5131-66-8',
  '| S3 | ERROR: 丙二醇甲醚 5131-66-8 | PASS |',
  '| S3 | WARNING: 1-Methoxy-2-propanol 5131-66-8 | PASS |',
  '| S3 | 108-01-0 wrong CAS: 丙二醇甲醚 5131-66-8 | PASS |',
  '| S3 | Wrong CAS: 丙二醇甲醚 5131-66-8 | PASS |',
  '| S3 | Mismatch: 1-Methoxy-2-propanol 5131-66-8 | PASS |'
];
for (const badLine of probeAFailEscapes) {
  const hits = auditReportContent(badLine);
  assert.equal(hits.length, 1, `PROBE_A FN must be blocked: ${badLine}`);
  assert.equal(hits[0].invariant.id, 'INV-CAS-EC1848-01');
}

let testedExplicitAccusations = 0;
for (const inv of oracle.invariants) {
  for (const phrase of inv.forbiddenAccusations || []) {
    testedExplicitAccusations++;
    const disguisedPassRow = `| Sec | ${phrase} | PASS |`;
    const hits = auditReportContent(disguisedPassRow);
    assert.ok(hits.length >= 1, `PROBE_C contradictory PASS row MUST NOT bypass unconditional forbiddenAccusation: ${disguisedPassRow}`);
  }
}
assert.ok(testedExplicitAccusations >= 30, 'Expected full sweep over all oracle forbiddenAccusations');

// 4. master-audit 失败断言豁免对称性：仅豁免丙二醇甲醚/1-Methoxy-2-propanol/107-98-2 配对，不豁免乙醇/水等无关错配
const masterFailEc1848 = checkFindingForFalsePositive(
  'Section 3 Chemical Entity Coherence 发现名称与 CAS 错配: 1-methoxy-2-propanol 5131-66-8',
  oracle,
  { isFailedAssertion: true }
);
assert.equal(masterFailEc1848.isFalsePositive, true);
assert.equal(masterFailEc1848.matchedInvariant.id, 'INV-CAS-EC1848-01');

const masterFailWater = checkFindingForFalsePositive(
  'Section 3 Chemical Entity Coherence 发现名称与 CAS 错配: 水 5131-66-8',
  oracle,
  { isFailedAssertion: true }
);
assert.equal(masterFailWater.isFalsePositive, false, 'Unrelated water+5131-66-8 mismatch MUST NOT be whitelisted');

// 5. Markdown 行分类边界、超长否定前缀无截断、连字符边界校验
assert.equal(classifyAuditMarkdownLine('| :--- | :---: |', oracle.lintPolicy).skipFalsePositiveScan, true);
const affirmClass = classifyAuditMarkdownLine('| A | B | **PASS** |', oracle.lintPolicy);
assert.equal(affirmClass.isAffirmativeTableRow, true);
assert.equal(affirmClass.skipFalsePositiveScan, false, 'Affirmative row still undergoes unconditional forbiddenAccusation checks');
assert.equal(classifyAuditMarkdownLine('| A | Wrong CAS | **PASS** |', oracle.lintPolicy).isAffirmativeTableRow, false);
assert.equal(classifyAuditMarkdownLine('| A | CONTEXT2 REVIEWED | PASS |', oracle.lintPolicy).isAffirmativeTableRow, true);
assert.equal(classifyAuditMarkdownLine('| A | B | FAIL |', oracle.lintPolicy).isAffirmativeTableRow, false);
assert.equal(matchesOracleRule('ISO-90012', { allOf: ['ISO-9001'], asciiWordBoundary: true }, { lintPolicy: oracle.lintPolicy }), null);
assert.equal(matchesOracleRule('ISO-9001', { allOf: ['ISO-9001'], asciiWordBoundary: true }, { lintPolicy: oracle.lintPolicy }), 'ISO-9001');
const longPrefixPolicy = {
  ...oracle.lintPolicy,
  negationPrefixes: [...oracle.lintPolicy.negationPrefixes, 'verified completely compliant with zero ']
};
assert.equal(
  classifyAuditMarkdownLine('| A | verified completely compliant with zero error | PASS |', longPrefixPolicy).isAffirmativeTableRow,
  true,
  'Long negation prefix > 24 chars must not be truncated'
);

// 6. PROBE_D Fail-Closed 契约全量核验
assert.throws(
  () => matchesOracleRule('TOKEN-A', { allOf: ['TOKEN-A'], anyOf: 'bad-type' }, { lintPolicy: oracle.lintPolicy }),
  /anyOf must be an array/
);
assert.throws(
  () => matchesOracleRule('TOKEN-A', { allOf: ['TOKEN-A'], noneOf: 'bad-type' }, { lintPolicy: oracle.lintPolicy }),
  /noneOf must be an array/
);
assert.throws(
  () => findMatchingOracleInvariant('TOKEN-A', { invariants: [{ id: 'BAD', forbiddenAccusations: 'not-array' }] }),
  /forbiddenAccusations must be an array/
);
assert.throws(
  () => matchesOracleRule('TOKEN-A', { allOf: [], anyOf: [] }, { lintPolicy: oracle.lintPolicy }),
  /Malformed oracle rule/
);
assert.throws(
  () => matchesOracleRule('TOKEN-A', { requireDefectContext: true }, { lintPolicy: oracle.lintPolicy }),
  /Malformed oracle rule/
);
assert.throws(
  () => matchesOracleRule('TOKEN-A TOKEN-B', { allOf: ['TOKEN-A', 'TOKEN-B'], requireDefectContext: true }, { lintPolicy: null }),
  /lintPolicy must be a non-null object/
);
assert.throws(
  () => matchesOracleRule('TOKEN-A TOKEN-B', { allOf: ['TOKEN-A', 'TOKEN-B'], requireDefectContext: true }, { lintPolicy: { affirmativeTableVerdicts: ['PASS'], negativeDefectMarkers: [] } }),
  /negativeDefectMarkers/
);
assert.throws(
  () => findMatchingOracleInvariant('clean text without token', {
    invariants: [{ id: 'X', forbiddenAccusationRules: [{ allOf: ['TOKEN-A'], requireDefectContext: true }] }]
  }),
  /oracle\.lintPolicy must be a non-null object/
);
assert.throws(
  () => classifyAuditMarkdownLine('| A | B | PASS |', { negativeDefectMarkers: ['FAIL'] }),
  /affirmativeTableVerdicts/
);
assert.throws(
  () => classifyAuditMarkdownLine('| A | B | PASS |', null),
  /lintPolicy must be a non-null object/
);

// 7. PROBE_F 多域异构盲换 (>= 2 组完全非化学 L1 Oracle，核心引擎 git diff == 0)
const medOracle = {
  lintPolicy: {
    defectMarkerCaseInsensitive: true,
    asciiWordBoundaryMarkers: true,
    negationPrefixes: ['no ', 'without '],
    affirmativeTableVerdicts: ['CLEARED'],
    negativeDefectMarkers: ['CONTRAINDICATED', 'MISMATCH']
  },
  invariants: [
    {
      id: 'MED-01',
      title: 'Formulary pair exception',
      forbiddenAccusations: [],
      forbiddenAccusationRules: [
        { allOf: ['DRUG-X', 'ICD-Z99'], anyOf: ['CONTRAINDICATED', 'SUBSTITUTE'], caseInsensitive: true, requireDefectContext: true }
      ]
    }
  ]
};
const medDoc = [
  '| ID | Note | Status |',
  '| :--- | :--- | :---: |',
  '| 1 | DRUG-X ICD-Z99 retained without mismatch | CLEARED |',
  'MISMATCH: DRUG-X ICD-Z99 contraindicated'
].join('\n');
const medHits = auditReportLines(medDoc, medOracle);
assert.equal(medHits.length, 1);
assert.equal(medHits[0].line, 4);
assert.equal(medHits[0].invariant.id, 'MED-01');

const finOracle = {
  lintPolicy: {
    defectMarkerCaseInsensitive: true,
    asciiWordBoundaryMarkers: true,
    negationPrefixes: ['no '],
    affirmativeTableVerdicts: ['RECONCILED'],
    negativeDefectMarkers: ['DISCREPANCY', 'RESTATE']
  },
  invariants: [
    {
      id: 'FIN-01',
      title: 'GAAP transitional exemption',
      forbiddenAccusations: [],
      forbiddenAccusationRules: [
        { allOf: ['ACCT-4010', 'GAAP-842'], anyOf: ['DISCREPANCY', 'RECLASSIFY'], noneOf: ['EXEMPTED'], caseInsensitive: true, requireDefectContext: true }
      ]
    }
  ]
};
const finDoc = [
  '| Acct | Summary | Verdict |',
  '| :--- | :--- | :---: |',
  '| 4010 | ACCT-4010 GAAP-842 reviewed | RECONCILED |',
  'DISCREPANCY: ACCT-4010 GAAP-842 requires RECLASSIFY'
].join('\n');
const finHits = auditReportLines(finDoc, finOracle);
assert.equal(finHits.length, 1);
assert.equal(finHits[0].line, 4);
assert.equal(finHits[0].invariant.id, 'FIN-01');
assert.equal(findMatchingOracleInvariant('ACCT-4010 OTHER-ACCT discrepancy', finOracle, { isFailedAssertion: true }), null);

console.log('✅ PASS: test_audit_oracle_matching.mjs 全量对抗探针 (PROBE_A/B/C/D/F) 通过！');
