import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  applyContentReclassificationStrategy,
  normalizeOutlineLines,
  classifyOutlineHierarchy
} from '../src/context-universal-governor.js';

test('normalizeOutlineLines folds redundant child label, folds single short value, and splits semicolon enums', () => {
  const input = [
    '2.2\t标签要素',
    '标签要素：无',
    '请注意以下物质：',
    '物质A，质量浓度小于1.0%',
    '分类明细：条目1；条目2；条目3',
    '补充阈值≥5%'
  ];
  const out = normalizeOutlineLines(input);
  assert.deepEqual(out, [
    '2.2\t标签要素：无',
    '请注意以下物质：物质A，质量浓度小于1.0%',
    '分类明细：',
    '条目1',
    '条目2',
    '条目3',
    '补充阈值≥5%'
  ]);

  const classified = classifyOutlineHierarchy(out);
  assert.equal(classified[0].hierarchyLevel, 0);
  assert.equal(classified[0].boldLabel, true);
  assert.equal(classified[0].boldValue, false);
  // 条目1, 条目2, 条目3, 补充阈值≥5% 全部处于同一值层级 (level 2)
  assert.equal(classified[3].hierarchyLevel, 2);
  assert.equal(classified[4].hierarchyLevel, 2);
  assert.equal(classified[5].hierarchyLevel, 2);
  assert.equal(classified[6].hierarchyLevel, 2);
});

test('applyContentReclassificationStrategy preserves nested KV items inside active bucket', () => {
  const lines = ['组A：', '子项1：值1', '子项2：值2', '组B：', '值B'];
  const strategy = {
    enabled: true,
    groups: [
      { seq: '2.1', titleCn: '第一组', matchPatterns: ['^组A'] },
      { seq: '2.2', titleCn: '第二组', matchPatterns: ['^组B'] }
    ]
  };
  const out = applyContentReclassificationStrategy(lines, strategy);
  assert.deepEqual(out, [
    '2.1\t第一组',
    '组A：',
    '子项1：值1',
    '子项2：值2',
    '2.2\t第二组',
    '组B：',
    '值B'
  ]);
});
