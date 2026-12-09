import assert from 'assert';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { fileURLToPath } from 'url';
import {
  createWorkSession,
  getSectionTopology,
  peekRow,
  peekCell,
  reshapeTableRows,
  morphToFullWidth,
  morphToMultiColumn,
  insertRowAfter,
  deleteRow,
  mergeCells,
  applyAdaptiveRuler,
  enforceFlushLeftValues,
  validateTopologicalInvariants,
  applyTopologyTypographyLock,
  checkpoint,
  rollback,
  saveSession,
  resolveDefaultTemplate,
  registerL1ConfigProvider
} from '../src/template-editor.js';
import { healAllTableTopologies, W_NS } from '../src/ooxml-io.js';
import * as userConfigDb from '../src/user-config-db.js';

registerL1ConfigProvider(userConfigDb);

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, '../..');

async function runTopologicalPrimitivesTest() {
  console.log('=== [TEST] 拓扑级编辑器变异与内省原语单元测试 (v9.0) ===\n');

  const tmpDir = path.join(os.tmpdir(), `topo_primitives_test_${Date.now()}`);
  fs.mkdirSync(tmpDir, { recursive: true });

  const session = await createWorkSession(resolveDefaultTemplate('zh'), tmpDir);
  console.log('✅ 1. 成功创建工作会话:', session.sessionId);

  // 1. 测试 getSectionTopology
  console.log('\n--- 测试 1: getSectionTopology ---');
  const s1Topo = getSectionTopology(session, 1);
  console.log(`    • Section 1 行数: ${s1Topo.rowCount}, 列数: ${s1Topo.columnCount}`);
  assert.ok(s1Topo.rowCount > 0, 'Section 1 应有行');
  assert.strictEqual(s1Topo.columnCount, 2, 'Section 1 应为标准 2 列');
  assert.strictEqual(s1Topo.rows[0].type, 'FULL_WIDTH', 'Section 1 标题行应为 FULL_WIDTH');

  const s3Topo = getSectionTopology(session, 3);
  console.log(`    • Section 3 行数: ${s3Topo.rowCount}, 列数: ${s3Topo.columnCount}`);
  assert.ok(s3Topo.rowCount >= 3, 'Section 3 应有基础行数');

  // 2. 测试 peekRow 与 peekCell 重载
  console.log('\n--- 测试 2: peekRow & peekCell ---');
  const rowPeek = peekRow(session, 1, 1);
  console.log(`    • peekRow(1, 1) cellCount: ${rowPeek.cellsCount}, text: ${rowPeek.cellsText[0]}`);
  assert.strictEqual(rowPeek.cellsCount, 2);

  const cellPeek = peekCell(session, 1, 1, 0);
  console.log(`    • peekCell(1, 1, 0) text: ${cellPeek.text}, bold: ${cellPeek.bold}`);
  assert.ok(cellPeek.bold, 'Section 1 Row 1 Cell 0 应当加粗');

  // 3. 测试 checkpoint & rollback
  console.log('\n--- 测试 3: checkpoint & rollback ---');
  await checkpoint(session, 'before_reshape');
  console.log('    • 检查点 before_reshape 创建成功');

  // 4. 测试 reshapeTableRows (增行与减行)
  console.log('\n--- 测试 4: reshapeTableRows ---');
  const origS3Rows = s3Topo.rowCount;
  const targetS3Rows = origS3Rows + 3;
  const reshapeRes = reshapeTableRows(session, 3, targetS3Rows);
  console.log(`    • Section 3 扩充至 ${targetS3Rows} 行:`, reshapeRes);
  const postReshapeTopo = getSectionTopology(session, 3);
  assert.strictEqual(postReshapeTopo.rowCount, targetS3Rows, '行数应精确等于 targetRowCount');

  // 回滚验证
  await rollback(session, 'before_reshape');
  const rolledBackTopo = getSectionTopology(session, 3);
  console.log(`    • 回滚后 Section 3 行数恢复至: ${rolledBackTopo.rowCount}`);
  assert.strictEqual(rolledBackTopo.rowCount, origS3Rows, '回滚后行数应完全恢复');

  // 5. 测试 morphToFullWidth
  console.log('\n--- 测试 5: morphToFullWidth ---');
  const morphRes = morphToFullWidth(session, 3, 2, '商业机密已豁免声明');
  console.log(`    • morphToFullWidth(3, 2) 结果:`, morphRes);
  const s3Row2Topo = getSectionTopology(session, 3).rows[2];
  assert.strictEqual(s3Row2Topo.type, 'FULL_WIDTH', '变形后第 2 行应为 FULL_WIDTH');
  assert.strictEqual(s3Row2Topo.cells[0].text, '商业机密已豁免声明');

  // 6. 测试 morphToMultiColumn
  console.log('\n--- 测试 6: morphToMultiColumn ---');
  const multiColRes = morphToMultiColumn(session, 3, 2, [3000, 3000, 3781]);
  console.log(`    • morphToMultiColumn(3, 2) 结果:`, multiColRes);
  const s3Row2MultiTopo = getSectionTopology(session, 3).rows[2];
  assert.strictEqual(s3Row2MultiTopo.cellCount, 3, '重构后应为 3 列');

  // 7. 测试 insertRowAfter & deleteRow
  console.log('\n--- 测试 7: insertRowAfter & deleteRow ---');
  const insRes = insertRowAfter(session, 1, 1);
  console.log(`    • insertRowAfter(1, 1) 结果:`, insRes);
  assert.strictEqual(getSectionTopology(session, 1).rowCount, s1Topo.rowCount + 1);

  const delRes = deleteRow(session, 1, insRes.insertedRowIndex);
  console.log(`    • deleteRow(1, ${insRes.insertedRowIndex}) 结果:`, delRes);
  assert.strictEqual(getSectionTopology(session, 1).rowCount, s1Topo.rowCount);

  // 8. 测试 applyAdaptiveRuler & enforceFlushLeftValues
  console.log('\n--- 测试 8: applyAdaptiveRuler & enforceFlushLeftValues ---');
  const rulerRes = applyAdaptiveRuler(session, 9);
  console.log(`    • applyAdaptiveRuler(9) 结果:`, rulerRes);
  assert.ok(rulerRes.success);

  const flushRes = enforceFlushLeftValues(session, 9);
  console.log(`    • enforceFlushLeftValues(9) 结果:`, flushRes);
  assert.ok(flushRes.success);

  // 9. 测试 validateTopologicalInvariants
  console.log('\n--- 测试 9: validateTopologicalInvariants ---');
  const validRes = validateTopologicalInvariants(session, 9);
  console.log(`    • validateTopologicalInvariants(9): valid = ${validRes.valid}, violations = ${validRes.violationCount}`);
  assert.strictEqual(validRes.valid, true, 'Section 9 拓扑不变量应完全合规');

  // 10. 测试 saveSession
  console.log('\n--- 测试 10: saveSession ---');
  const outDocx = path.join(tmpDir, 'test_output_topo.docx');
  const saveRes = await saveSession(session, outDocx);
  console.log(`    • saveSession 结果:`, saveRes);
  assert.ok(fs.existsSync(outDocx), '保存的文件应当存在');

  // 11. 测试 <w:tabs> 一致性 (applyTopologyTypographyLock 之后 validateTopologicalInvariants 必须合规，漂移 tab 必须拦截)
  console.log('\n--- 测试 11: <w:tabs> SSOT 一致性与漂移负向拦截 ([ISSUE-13]) ---');
  applyTopologyTypographyLock(session);
  const postLockValid = validateTopologicalInvariants(session, 9);
  assert.strictEqual(postLockValid.valid, true, `applyTopologyTypographyLock 后 Section 9 <w:tabs> 应完全合规: ${JSON.stringify(postLockValid.violations)}`);
  const s9Rec = session.engine.records.find((r) => r.sectionNumber === 9);
  const valCellP = s9Rec.rows[1].cells[1].node.getElementsByTagNameNS(W_NS, 'p')[0];
  let valPPr = valCellP.getElementsByTagNameNS(W_NS, 'pPr')[0];
  if (!valPPr) {
    valPPr = session.engine.documentXml.createElementNS(W_NS, 'w:pPr');
    valCellP.insertBefore(valPPr, valCellP.firstChild);
  }
  const strayTabs = session.engine.documentXml.createElementNS(W_NS, 'w:tabs');
  const strayTab = session.engine.documentXml.createElementNS(W_NS, 'w:tab');
  strayTab.setAttributeNS(W_NS, 'w:val', 'left');
  strayTab.setAttributeNS(W_NS, 'w:pos', '3451');
  strayTabs.appendChild(strayTab);
  valPPr.appendChild(strayTabs);
  const driftRes = validateTopologicalInvariants(session, 9);
  assert.strictEqual(driftRes.valid, false, '值格残留漂移 <w:tabs> 必须被 validateTopologicalInvariants 拦截');
  assert.ok(driftRes.violations.some((v) => v.code === 'EXPLICIT_TABS_TAG_DETECTED'));
  valPPr.removeChild(strayTabs);

  // 12. 测试 3 列 w:vMerge 继续格保护与 logical gridCol 自愈 ([ISSUE-13])
  console.log('\n--- 测试 12: 3-col w:vMerge 继续格保留与 logical gridCol 自愈 ([ISSUE-13]) ---');
  const vMergeSession = await createWorkSession('CN_Guanzhi', tmpDir);
  const s11Rec = vMergeSession.engine.records.find((r) => r.sectionNumber === 11);
  assert.ok(s11Rec, 'Section 11 必须存在');
  const before3ColVMergeCount = s11Rec.rows.filter((r) =>
    r.cells.length === 3 && r.cells[0]?.node?.getElementsByTagNameNS(W_NS, 'vMerge')?.length > 0
  ).length;
  assert.ok(before3ColVMergeCount >= 2, `期望 CN_Guanzhi Section 11 含 >= 2 个 3-col vMerge 行，实际: ${before3ColVMergeCount}`);
  vMergeSession.legacyCompat = true;
  applyTopologyTypographyLock(vMergeSession);
  healAllTableTopologies(vMergeSession.engine.documentXml);
  const after3ColVMergeCount = s11Rec.rows.filter((r) =>
    r.cells.length === 3 && r.cells[0]?.node?.getElementsByTagNameNS(W_NS, 'vMerge')?.length > 0
  ).length;
  assert.strictEqual(after3ColVMergeCount, before3ColVMergeCount, '3-col w:vMerge 继续格绝不能被误删');

  // 合成异构表 (3个2列KV行 + 2个3列w:vMerge合并行 + 1个真正冗余空首格3列占位行 + gridSpan 错位vMerge + 孤立restart)
  const doc = vMergeSession.engine.documentXml;
  const mockTbl = doc.createElementNS(W_NS, 'w:tbl');
  const grid = doc.createElementNS(W_NS, 'w:tblGrid');
  for (const w of [2000, 2000, 2000]) {
    const gc = doc.createElementNS(W_NS, 'w:gridCol');
    gc.setAttributeNS(W_NS, 'w:w', String(w));
    grid.appendChild(gc);
  }
  mockTbl.appendChild(grid);
  const mkCell = (text, span, vmVal) => {
    const tc = doc.createElementNS(W_NS, 'w:tc');
    const tcPr = doc.createElementNS(W_NS, 'w:tcPr');
    const tcW = doc.createElementNS(W_NS, 'w:tcW');
    tcW.setAttributeNS(W_NS, 'w:w', String(2000 * span));
    tcW.setAttributeNS(W_NS, 'w:type', 'dxa');
    tcPr.appendChild(tcW);
    if (span > 1) {
      const gs = doc.createElementNS(W_NS, 'w:gridSpan');
      gs.setAttributeNS(W_NS, 'w:val', String(span));
      tcPr.appendChild(gs);
    }
    if (vmVal !== null) {
      const vm = doc.createElementNS(W_NS, 'w:vMerge');
      if (vmVal) vm.setAttributeNS(W_NS, 'w:val', vmVal);
      tcPr.appendChild(vm);
    }
    tc.appendChild(tcPr);
    const p = doc.createElementNS(W_NS, 'w:p');
    const r = doc.createElementNS(W_NS, 'w:r');
    const t = doc.createElementNS(W_NS, 'w:t');
    t.textContent = text;
    r.appendChild(t);
    p.appendChild(r);
    tc.appendChild(p);
    return tc;
  };
  const rHdr = doc.createElementNS(W_NS, 'w:tr');
  rHdr.appendChild(mkCell('99. Synthetic Section', 3, null));
  const mkKvRow = (k, v) => {
    const tr = doc.createElementNS(W_NS, 'w:tr');
    tr.appendChild(mkCell(k, 1, null));
    tr.appendChild(mkCell(v, 2, null));
    return tr;
  };
  const rA = doc.createElementNS(W_NS, 'w:tr');
  rA.appendChild(mkCell('A1', 1, 'restart'));
  rA.appendChild(mkCell('OrphanRestart', 1, 'restart'));
  rA.appendChild(mkCell('C1', 1, 'restart'));
  const rB = doc.createElementNS(W_NS, 'w:tr');
  rB.appendChild(mkCell('', 1, '')); // 空首格 3-col w:vMerge 继续格！绝不可被删
  rB.appendChild(mkCell('B2', 1, null));
  rB.appendChild(mkCell('C2', 1, '')); // 逻辑 col 2 继续格
  const rC = doc.createElementNS(W_NS, 'w:tr');
  rC.appendChild(mkCell('A3', 1, null));
  rC.appendChild(mkCell('OrphanContinue', 1, '')); // 上行 col 1 无 vMerge，真正的孤立 continue
  rC.appendChild(mkCell('C3', 1, null));
  const rGap = doc.createElementNS(W_NS, 'w:tr');
  rGap.appendChild(mkCell('', 1, null)); // 无 vMerge 的空首格 3 列占位行
  rGap.appendChild(mkCell('KeyX', 1, null));
  rGap.appendChild(mkCell('ValX', 1, null));
  const rGridShift = doc.createElementNS(W_NS, 'w:tr');
  rGridShift.appendChild(mkCell('GS1', 1, 'restart'));
  rGridShift.appendChild(mkCell('Mid', 1, null));
  rGridShift.appendChild(mkCell('Col2Restart', 1, 'restart'));
  const rGridShift2 = doc.createElementNS(W_NS, 'w:tr');
  rGridShift2.appendChild(mkCell('GS2_Span', 2, '')); // cIdx=0 span=2
  rGridShift2.appendChild(mkCell('', 1, '')); // cIdx=1 对应逻辑 col 2
  mockTbl.appendChild(rHdr);
  mockTbl.appendChild(mkKvRow('99.1 Item A:', 'V1'));
  mockTbl.appendChild(mkKvRow('99.2 Item B:', 'V2'));
  mockTbl.appendChild(mkKvRow('99.3 Item C:', 'V3'));
  mockTbl.appendChild(mkKvRow('99.4 Item D:', 'V4'));
  mockTbl.appendChild(mkKvRow('99.5 Item E:', 'V5'));
  mockTbl.appendChild(rA);
  mockTbl.appendChild(rB);
  mockTbl.appendChild(rC);
  mockTbl.appendChild(rGap);
  mockTbl.appendChild(rGridShift);
  mockTbl.appendChild(rGridShift2);
  doc.documentElement.appendChild(mockTbl);
  const mkRec = {
    sectionNumber: 99,
    kind: 'table',
    tableNode: mockTbl,
    rows: Array.from(mockTbl.getElementsByTagNameNS(W_NS, 'tr')).map((tr, ri) => ({
      index: ri,
      node: tr,
      cells: Array.from(tr.getElementsByTagNameNS(W_NS, 'tc')).map((tc) => ({ node: tc, text: (tc.textContent || '').trim() }))
    }))
  };
  vMergeSession.engine.records.push(mkRec);
  applyTopologyTypographyLock(vMergeSession);
  healAllTableTopologies(doc);
  assert.strictEqual(rB.getElementsByTagNameNS(W_NS, 'tc').length, 3, '3-col w:vMerge 空首格继续格不得被删');
  assert.strictEqual(rB.getElementsByTagNameNS(W_NS, 'tc')[0].getElementsByTagNameNS(W_NS, 'vMerge').length, 1, '3-col w:vMerge 继续属性应完整保留');
  assert.strictEqual(rGap.getElementsByTagNameNS(W_NS, 'tc').length, 2, '非 vMerge 空首格冗余 3 列占位仍应清理为 2 列');
  assert.strictEqual(rA.getElementsByTagNameNS(W_NS, 'tc')[1].getElementsByTagNameNS(W_NS, 'vMerge').length, 0, '孤立 restart 必须被剥除');
  assert.strictEqual(rC.getElementsByTagNameNS(W_NS, 'tc')[1].getElementsByTagNameNS(W_NS, 'vMerge').length, 0, '孤立 continue 必须被剥除');
  assert.strictEqual(rGridShift.getElementsByTagNameNS(W_NS, 'tc')[2].getElementsByTagNameNS(W_NS, 'vMerge').length, 1, '逻辑 col 2 跨 span 配对的 vMerge 必须完整保留');
  vMergeSession.engine.records.pop();
  doc.documentElement.removeChild(mockTbl);

  console.log('\n🎉 所有 12 项拓扑变异与内省原语单元测试全部通过！');
}

runTopologicalPrimitivesTest().catch(err => {
  console.error('\n❌ 单元测试失败:', err);
  process.exit(1);
});
