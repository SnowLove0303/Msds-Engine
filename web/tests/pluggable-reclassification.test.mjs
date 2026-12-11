import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyContentReclassificationStrategy, classifyOutlineHierarchy, UNIVERSAL_OPERATORS } from '../src/context-universal-governor.js';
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

test('branch_kv_sequence_by_shape handles Shape A (preamble + single KV), Shape B (parallel KVs), Shape C (prose only), and already-sequenced items', () => {
  const op = UNIVERSAL_OPERATORS.branch_kv_sequence_by_shape;
  const params = { maxLeadingExplanations: 0, minParallelKvItems: 2, targetRole: 'SEQ_LABEL', preserveExistingSeq: true };
  const topo = { typographyProfile: { docMultiColTabDxa: 500 } };

  // Shape A: leading EXPLANATION + single 2_COL_KV -> NOOP
  const shapeAItems = [
    { role: 'SECTION_HEADER', textCn: '13 废弃处置' },
    { role: 'EXPLANATION', textCn: '化学废物性质说明。', placement: { gridType: '1_COL_MERGED' } },
    { role: 'SUB_LABEL', labelCn: '处理方法：', labelEn: 'Disposal method:', valueCn: '焚烧', placement: { gridType: '2_COL_KV' } }
  ];
  const resA = op({ items: shapeAItems, sectionNumber: 13 }, params, topo);
  assert.equal(resA.action, 'NOOP');
  assert.equal(resA.items[2].role, 'SUB_LABEL');
  assert.equal(resA.items[2].labelCn, '处理方法：');

  // Shape B: 0 leading EXPLANATION + 2 parallel 2_COL_KV -> promote to SEQ_LABEL 13.1 / 13.2
  const shapeBItems = [
    { role: 'SECTION_HEADER', textCn: '13 废弃处置' },
    { role: 'SUB_LABEL', labelCn: '废弃处置方法：', labelEn: 'Waste Disposal Method:', valueCn: '按法规处置。', placement: { gridType: '2_COL_KV' } },
    { role: 'SUB_LABEL', labelCn: '空容器注意事项：', labelEn: 'Empty Container Precautions:', valueCn: '交专业回收。', placement: { gridType: '2_COL_KV' } }
  ];
  const resB = op({ items: shapeBItems, sectionNumber: 13 }, params, topo);
  assert.equal(resB.action, 'UPDATED');
  assert.equal(resB.branchedShape, 'PARALLEL_KV_AUTO_SEQ');
  assert.equal(resB.items[1].role, 'SEQ_LABEL');
  assert.equal(resB.items[1].seq, '13.1');
  assert.equal(resB.items[1].labelCn, '13.1 废弃处置方法：');
  assert.equal(resB.items[1].labelEn, '13.1 Waste Disposal Method:');
  assert.equal(resB.items[1].indentDxa, 500);
  assert.equal(resB.items[2].role, 'SEQ_LABEL');
  assert.equal(resB.items[2].seq, '13.2');
  assert.equal(resB.items[2].labelCn, '13.2 空容器注意事项：');

  // Shape C: pure EXPLANATION prose -> NOOP (no fabricated labels)
  const shapeCItems = [
    { role: 'SECTION_HEADER', textCn: '13 废弃处置' },
    { role: 'EXPLANATION', textCn: '按当地法规处置。', placement: { gridType: '1_COL_MERGED' } }
  ];
  const resC = op({ items: shapeCItems, sectionNumber: 13 }, params, topo);
  assert.equal(resC.action, 'NOOP');

  // Already-sequenced probe: preserves existing seq without double prefixing
  const alreadySeqItems = [
    { role: 'SECTION_HEADER', textCn: '13 废弃处置' },
    { role: 'SEQ_LABEL', seq: '13.1', labelCn: '13.1 废弃处置方法：', labelEn: '13.1 Waste Disposal Method:', placement: { gridType: '2_COL_KV' } },
    { role: 'SEQ_LABEL', seq: '13.2', labelCn: '13.2 空容器注意事项：', labelEn: '13.2 Empty Container Precautions:', placement: { gridType: '2_COL_KV' } }
  ];
  const resSeq = op({ items: alreadySeqItems, sectionNumber: 13 }, params, topo);
  assert.equal(resSeq.action, 'UPDATED');
  assert.equal(resSeq.items[1].labelCn, '13.1 废弃处置方法：');
  assert.equal(resSeq.items[2].labelEn, '13.2 Empty Container Precautions:');
});
