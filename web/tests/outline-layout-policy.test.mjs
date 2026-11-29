import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyOutlineHierarchy } from '../src/context-universal-governor.js';

test('classifyOutlineHierarchy derives tree levels and bold flags purely from formal signals without domain keywords', () => {
  const lines = [
    '2.1 General Overview',
    'Category: Unclassified',
    '2.2 Statements',
    'Group Alpha:',
    'Subgroup Beta:',
    'Detail item one without colon',
    'Inline Key: Inline Value'
  ];
  const res = classifyOutlineHierarchy(lines);
  assert.equal(res[0].hierarchyLevel, 0);
  assert.equal(res[0].outlineRole, 'PARENT_HEADER');
  assert.equal(res[0].boldLabel, true);

  assert.equal(res[1].hierarchyLevel, 1);
  assert.equal(res[1].outlineRole, 'KV_INLINE');
  assert.equal(res[1].boldLabel, true);
  assert.equal(res[1].boldValue, false);

  assert.equal(res[2].hierarchyLevel, 0);
  assert.equal(res[2].outlineRole, 'PARENT_HEADER');

  assert.equal(res[3].hierarchyLevel, 1);
  assert.equal(res[3].outlineRole, 'GROUP_HEADER');

  assert.equal(res[4].hierarchyLevel, 2);
  assert.equal(res[4].outlineRole, 'GROUP_HEADER');

  assert.equal(res[5].hierarchyLevel, 3);
  assert.equal(res[5].outlineRole, 'VALUE_LINE');
  assert.equal(res[5].boldLabel, false);

  assert.equal(res[6].hierarchyLevel, 2);
  assert.equal(res[6].outlineRole, 'KV_INLINE');
});
