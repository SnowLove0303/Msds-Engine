import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyContentReclassificationStrategy, classifyOutlineHierarchy } from '../src/context-universal-governor.js';
import { extractTypographyProfileFromPrototypes } from '../src/template-topology-recognizer.js';

test('without reclassification strategy, unnumbered source keeps top-level labels at level 0', () => {
  const pa4902Lines = [
    'GHS危险性类别: 无',
    '警告词：警告',
    '防范说明:',
    '预防措施：',
    '操作时穿戴必要的防护用品。',
    '物理化学危险：对水体可造成污染。'
  ];
  const untouched = applyContentReclassificationStrategy(pa4902Lines, null);
  assert.deepEqual(untouched, pa4902Lines);

  const classified = classifyOutlineHierarchy(untouched);
  assert.equal(classified[0].hierarchyLevel, 0);
  assert.equal(classified[0].roleParamsKey, 'PARENT_LABEL');
  assert.equal(classified[1].hierarchyLevel, 0);
  assert.equal(classified[2].hierarchyLevel, 0);
  assert.equal(classified[3].hierarchyLevel, 1);
  assert.equal(classified[3].roleParamsKey, 'SUB_LABEL');
  assert.equal(classified[4].hierarchyLevel, 2);
  assert.equal(classified[5].hierarchyLevel, 0);
});

test('with L1 pluggable reclassification strategy, unnumbered lines regroup under sequenced labels', () => {
  const lines = [
    'GHS危险性类别: 无',
    '警告词：警告',
    '防范说明:',
    '预防措施：',
    '操作时穿戴必要的防护用品。'
  ];
  const strategy = {
    enabled: true,
    groups: [
      { seq: '2.1', titleCn: '物质或混合物的分类', matchPatterns: ['^GHS危险性类别'] },
      { seq: '2.2', titleCn: '标签要素', matchPatterns: ['^警告词'] },
      { seq: '2.3', titleCn: '防范说明', matchPatterns: ['^防范说明', '^预防措施'] }
    ]
  };
  const regrouped = applyContentReclassificationStrategy(lines, strategy);
  const classified = classifyOutlineHierarchy(regrouped);
  assert.equal(classified[0].roleParamsKey, 'SEQUENCED_LABEL');
  assert.equal(classified[0].hierarchyLevel, 0);
  assert.equal(classified[1].roleParamsKey, 'SUB_LABEL');
  assert.equal(classified[1].hierarchyLevel, 1);
});

test('extractTypographyProfileFromPrototypes synthesizes topology alignment fallback when template lacks tiers', () => {
  const profile = extractTypographyProfileFromPrototypes(
    { CHILD_LABEL: { font: 'SimSun', sz: 21 } },
    [],
    { font: 'SimSun', sz: 21 }
  );
  assert.equal(profile.outlineAlignmentPolicy.source, 'topology_fallback');
  assert.equal(profile.outlineAlignmentPolicy.seqSeparator, '\t');
  assert.equal(profile.outlineAlignmentPolicy.subLabelAlignWithParentTextStart, true);
  assert.ok(profile.outlineAlignmentPolicy.indentTiersDxa.length >= 3);
  assert.ok(profile.outlineAlignmentPolicy.roleMappings.SEQUENCED_LABEL);
});
