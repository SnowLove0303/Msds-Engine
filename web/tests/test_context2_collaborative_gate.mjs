import assert from 'node:assert/strict';
import {
  buildMechanicalClassificationProposal,
  verifyAgentContext2Submission,
  computeClassificationStructureDigest,
  detectUniversalSectionAnomalies
} from '../src/context-universal-governor.js';
import { loadDomainPack } from '../src/context-governor.js';

const { governanceGuards } = loadDomainPack();

function main() {
  // 1. 机械协同分类提案（L2 通用规则 + 冲突提示）
  const cleanProp = buildMechanicalClassificationProposal(
    { textCn: '产品名称：丙烯酸树脂', roleParamsKey: 'LEAF_KV', hierarchyLevel: 1 },
    { l1Applied: true }
  );
  assert.equal(cleanProp.confidence, 0.92);
  assert.equal(cleanProp.conflictFlags.length, 0);
  assert.equal(cleanProp.l1Applied, true);

  const mixedProp = buildMechanicalClassificationProposal(
    { textCn: '闪点；闭杯大于60摄氏度', roleParamsKey: 'LEAF_KV', hierarchyLevel: 1 }
  );
  assert.ok(mixedProp.conflictFlags.length > 0, '分号拼接多字段应触发冲突标记');
  assert.equal(mixedProp.confidence, 0.65);

  // 2. 负向 1：机械预处理包严禁直接流入编辑器
  const rawPreprocess = {
    __review_meta__: {
      isMechanicalPreprocessingOnly: true,
      forbiddenForDirectEditorInput: true,
      reviewedByAgent: false
    },
    sections: {
      1: [
        {
          textCn: '产品名称：测试品',
          hierarchyLevel: 0,
          agentReview: { status: 'PENDING_AGENT_CONFIRM', confirmedByAgent: false }
        }
      ]
    }
  };
  const failPre = verifyAgentContext2Submission({ classificationSubmission: rawPreprocess });
  assert.equal(failPre.passed, false);
  assert.ok(failPre.errors.some((e) => e.code === 'MECHANICAL_PREPROCESSING_FORBIDDEN'));
  assert.equal(failPre.unconfirmedItems.length, 1);

  // 3. 负向 2：仅改全局 reviewedByAgent=true 但存在未逐项确认条目 -> 拦截
  const partialConfirm = {
    __review_meta__: { reviewedByAgent: true },
    sections: {
      1: [
        { textCn: 'A', hierarchyLevel: 0, agentReview: { status: 'CONFIRMED', confirmedByAgent: true } },
        { textCn: 'B', hierarchyLevel: 1, agentReview: { status: 'PENDING_AGENT_CONFIRM', confirmedByAgent: false } }
      ]
    }
  };
  const failPartial = verifyAgentContext2Submission({ classificationSubmission: partialConfirm });
  assert.equal(failPartial.passed, false);
  assert.ok(failPartial.errors.some((e) => e.code === 'CONTEXT2_PER_ITEM_CONFIRMATION_REQUIRED'));
  assert.equal(failPartial.confirmedCount, 1);
  assert.equal(failPartial.totalItems, 2);

  // 4. 正向形态 B：Agent 修改并提交正式 Context2 JSON（逐项确认）-> PASS
  const formalJson = {
    __review_meta__: { reviewedByAgent: true },
    sections: {
      2: [
        { textCn: 'GHS 危险性类别', roleParamsKey: 'SUB_LABEL', hierarchyLevel: 0, agentReview: { status: 'CONFIRMED', confirmedByAgent: true } },
        { textCn: '非危险化学品', roleParamsKey: 'VALUE_LINE', hierarchyLevel: 1, agentReview: { status: 'MODIFIED', confirmedByAgent: true } }
      ]
    }
  };
  const passJson = verifyAgentContext2Submission({ classificationSubmission: formalJson, governanceGuards });
  assert.equal(passJson.passed, true);
  assert.equal(passJson.submissionMode, 'FORMAL_CONTEXT2_JSON');
  assert.equal(passJson.confirmedCount, 2);

  // 5. 正向形态 A：Agent 回传 Context2.md + 确认参数 -> PASS
  const context2Md = [
    '# PA-4902 Context 2 Agent 正式确认版',
    '',
    '- [x] S2.0 GHS 危险性类别 (L0)',
    '- [x] S2.1 非危险化学品 (L1)',
    '',
    '<!-- CONTEXT2_PARAMS: ' + JSON.stringify(formalJson) + ' -->'
  ].join('\n');
  const passMd = verifyAgentContext2Submission({ context2MdText: context2Md, governanceGuards });
  assert.equal(passMd.passed, true);
  assert.equal(passMd.submissionMode, 'CONTEXT2_MD_AND_PARAMS');
  assert.equal(passMd.confirmedCount, 2);

  // 6. 负向 3：存在未消解的 contentPolicyReviews -> 拦截
  const unresolvedPolicy = {
    __review_meta__: { reviewedByAgent: true },
    sections: {
      2: [{ textCn: 'GHS 危险性类别', hierarchyLevel: 0, agentReview: { status: 'CONFIRMED', confirmedByAgent: true } }]
    },
    contentPolicyReviews: [{ sectionNumber: 2, issue: 'MISSING_PARENT', resolvedByAgent: false }]
  };
  const failPolicy = verifyAgentContext2Submission({ classificationSubmission: unresolvedPolicy });
  assert.equal(failPolicy.passed, false);
  assert.ok(failPolicy.errors.some((e) => e.code === 'CONTENT_POLICY_REVIEWS_UNRESOLVED'));

  // 7. 负向 4：存在冲突但原样照抄机械预处理盖章 -> 拦截 CONTEXT2_RUBBER_STAMP_DETECTED
  const mechSec = {
    2: [{ textCn: '闪点；闭杯大于60摄氏度', roleParamsKey: 'LEAF_KV', hierarchyLevel: 1, boldLabel: true, boldValue: false, agentReview: { status: 'CONFIRMED', confirmedByAgent: true } }]
  };
  const rubberStamp = {
    __review_meta__: {
      reviewedByAgent: true,
      hasMechanicalConflicts: true,
      mechanicalDigest: computeClassificationStructureDigest(mechSec, {})
    },
    sections: mechSec,
    unifiedNodes: {},
    contentPolicyReviews: [{ sectionNumber: 2, issue: 'PUNCTUATION', resolvedByAgent: true }]
  };
  const failRubber = verifyAgentContext2Submission({ classificationSubmission: rubberStamp });
  assert.equal(failRubber.passed, false);
  assert.ok(failRubber.errors.some((e) => e.code === 'CONTEXT2_RUBBER_STAMP_DETECTED'));

  // 8. 通用数字序列断层检测（零硬编码：任意 X.1 -> X.3 均触发 RED_WARNING）
  const seqAnomalies = detectUniversalSectionAnomalies(['2.1 第一项', '2.3 第三项'], 2);
  assert.equal(seqAnomalies.length, 1);
  assert.equal(seqAnomalies[0].severity, 'RED_WARNING');
  assert.equal(seqAnomalies[0].issue, 'SEQUENCE_GAP_DETECTED');

  // 9. 负向 5：存在 RED_WARNING 的节仅改状态标记、未做实质结构修正 -> 拦截 CONTEXT2_RED_WARNING_NO_STRUCTURAL_ACTION
  const s2Orig = [{ textCn: '2.1 第一项', roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, boldLabel: true, boldValue: false, agentReview: { status: 'CONFIRMED', confirmedByAgent: true } }];
  const s8Modified = [{ textCn: '8.1 修改项', roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, boldLabel: true, boldValue: false, agentReview: { status: 'MODIFIED', confirmedByAgent: true } }];
  const noRedAction = {
    __review_meta__: {
      reviewedByAgent: true,
      hasMechanicalConflicts: true,
      mechanicalDigest: 'different-global-digest',
      sectionDigests: {
        2: computeClassificationStructureDigest({ 2: s2Orig }, {})
      }
    },
    sections: { 2: s2Orig, 8: s8Modified },
    unifiedNodes: {},
    contentPolicyReviews: [{ sectionNumber: 2, severity: 'RED_WARNING', issue: 'SEQUENCE_GAP_DETECTED', resolvedByAgent: true }]
  };
  const failRedAction = verifyAgentContext2Submission({ classificationSubmission: noRedAction });
  assert.equal(failRedAction.passed, false);
  assert.ok(failRedAction.errors.some((e) => e.code === 'CONTEXT2_RED_WARNING_NO_STRUCTURAL_ACTION'));

  console.log('✅ test_context2_collaborative_gate.mjs 全部正负向断言通过！');
}

main();
