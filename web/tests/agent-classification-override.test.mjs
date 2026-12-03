import assert from 'node:assert/strict';
import { test } from 'node:test';
import { classifyOutlineHierarchy } from '../src/context-universal-governor.js';
import { buildStructuredContext2 } from '../src/context-governor.js';

test('classifyOutlineHierarchy indents KV_INLINE inside hanging GROUP_HEADER to currentGroupLevel + 1', () => {
  const lines = [
    '2.4\tPrecautionary statements',
    'Response:',
    'Inhalation: If inhaled, seek medical attention.',
    'Ingestion: Rinse mouth immediately.'
  ];
  const res = classifyOutlineHierarchy(lines);
  assert.equal(res[0].hierarchyLevel, 0);
  assert.equal(res[1].hierarchyLevel, 1);
  assert.equal(res[2].hierarchyLevel, 2);
  assert.equal(res[3].hierarchyLevel, 2);
});

test('buildStructuredContext2 directly honors Agent-reviewed classification overrides without heuristic overwriting', () => {
  const mockCtx1 = {
    modelCode: 'TEST-CLS',
    sections: {
      2: {
        title: '2. 危险性概述',
        rows: [
          { rowIndex: 0, cells: [{ text: '2. 危险性概述' }] },
          { rowIndex: 1, cells: [{ text: '标签：值' }] }
        ]
      }
    }
  };
  const agentClassification = {
    2: [
      { textCn: '2.1\t自定义父级', roleParamsKey: 'SEQUENCED_LABEL', hierarchyLevel: 0, boldLabel: true, boldValue: true },
      { textCn: '自定义子标签：自定义值', roleParamsKey: 'SUB_LABEL', hierarchyLevel: 2, boldLabel: true, boldValue: false }
    ]
  };
  const ctx2 = buildStructuredContext2(mockCtx1, { classification: agentClassification });
  const fwLines = ctx2.sections[2].items.find(i => i.role === 'FULL_WIDTH_STRUCTURED').lines;
  assert.equal(fwLines.length, 2);
  assert.equal(fwLines[0].hierarchyLevel, 0);
  assert.equal(fwLines[1].hierarchyLevel, 2);
  assert.equal(fwLines[1].roleParamsKey, 'SUB_LABEL');
});
