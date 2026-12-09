import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  recognizeDocumentUniversal,
  verifyContext1Markdown,
  extractExplicitNumberingPrefix
} from '../src/recognition-engine.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function main() {
  // 1. 测试序号前缀提取
  assert.equal(extractExplicitNumberingPrefix('1.1 产品名称：测试品'), '1.1');
  assert.equal(extractExplicitNumberingPrefix('（1）危险性说明'), '（1）');
  assert.equal(extractExplicitNumberingPrefix('2026-11-30'), null);

  // 2. 测试真实文档识别的 runs.bold / indent / numbering 参数保留
  const sampleDocx = path.resolve(__dirname, '../public/templates/正式模板_MSDS_CN_冠志(1).docx');
  const universal = await recognizeDocumentUniversal(sampleDocx, { sourceName: 'template_cn.docx', io: fs });
  assert.ok(universal.tables.length > 0, '应识别出表格');
  const firstCellPara = universal.tables[0].rows[0].cells[0].paragraphs[0];
  assert.ok(Array.isArray(firstCellPara.runs), '单元格段落应包含 runs 数组');
  assert.ok(firstCellPara.indent && typeof firstCellPara.indent === 'object', '单元格段落应包含 indent 对象');
  assert.ok(firstCellPara.numbering && typeof firstCellPara.numbering === 'object', '单元格段落应包含 numbering 对象');

  // 3. 构造合成 universal fixture 测试 verifyContext1Markdown 正负向门禁
  const fixture = {
    bodyParagraphs: [
      {
        index: 0,
        text: '1. 产品说明文档',
        isBold: true,
        runs: [{ text: '1. 产品说明文档', bold: true }],
        numbering: { explicitPrefix: '1.' }
      }
    ],
    tables: [
      {
        tableIndex: 0,
        rows: [
          {
            rowIndex: 0,
            cells: [
              {
                col: 0,
                text: '1.1 化学品中文名称：丙烯酸树脂',
                paragraphs: [
                  {
                    index: 0,
                    text: '1.1 化学品中文名称：丙烯酸树脂',
                    isBold: true,
                    runs: [
                      { text: '1.1 化学品中文名称：', bold: true },
                      { text: '丙烯酸树脂', bold: false }
                    ],
                    numbering: { explicitPrefix: '1.1' }
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  };

  // 3a. 正向：Agent 产出保留加粗、序号与表格结构 -> PASS
  const goodMd = [
    '# **1. 产品说明文档**',
    '',
    '<table>',
    '  <tr>',
    '    <td>**1.1 化学品中文名称：**丙烯酸树脂</td>',
    '  </tr>',
    '</table>'
  ].join('\n');
  const passRes = verifyContext1Markdown(fixture, goodMd);
  assert.equal(passRes.passed, true, `预期通过，实际失败: ${JSON.stringify(passRes)}`);
  assert.equal(passRes.coverageRate, 1);

  // 3b. 负向 1：漏掉正文段落 -> FAIL (missingItems)
  const missingParaMd = [
    '<table>',
    '  <tr><td>**1.1 化学品中文名称：**丙烯酸树脂</td></tr>',
    '</table>'
  ].join('\n');
  const failMissing = verifyContext1Markdown(fixture, missingParaMd);
  assert.equal(failMissing.passed, false);
  assert.ok(failMissing.missingItems.length > 0, '漏段必须被拦截');

  // 3c. 负向 2：丢失加粗标记 -> FAIL (boldMismatches)
  const missingBoldMd = [
    '# **1. 产品说明文档**',
    '',
    '<table>',
    '  <tr><td>1.1 化学品中文名称：丙烯酸树脂</td></tr>',
    '</table>'
  ].join('\n');
  const failBold = verifyContext1Markdown(fixture, missingBoldMd);
  assert.equal(failBold.passed, false);
  assert.ok(failBold.boldMismatches.length > 0, '加粗丢失必须被拦截');

  // 3d. 负向 3：丢失序号前缀 -> FAIL (numberingMismatches)
  const missingNumMd = [
    '# **1. 产品说明文档**',
    '',
    '<table>',
    '  <tr><td>**化学品中文名称：**丙烯酸树脂</td></tr>',
    '</table>'
  ].join('\n');
  const failNum = verifyContext1Markdown(fixture, missingNumMd);
  assert.equal(failNum.passed, false);
  assert.ok(failNum.numberingMismatches.length > 0, '序号丢失必须被拦截');

  console.log('✅ test_context1_md_gate.mjs 全部正负向断言通过！');
}

main().catch((err) => {
  console.error('❌ test_context1_md_gate.mjs 失败:', err);
  process.exit(1);
});
