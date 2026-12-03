import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import {
  updateHeaderFooterData,
  extractProductModelFromEngine,
  W_NS
} from '../src/ooxml-io.js';
import { planAuditTargets, verifyAuditContract } from '../src/audit-planner.js';
import {
  registerOrchestratorL1Provider,
  registerDomainAuditors,
  validateWorkflowRequirements
} from '../src/production-orchestrator.js';

function makeMockEngine(bodyText, cellLabel, cellValue) {
  const doc = new DOMParser().parseFromString(
    `<w:document xmlns:w="${W_NS}"><w:body><w:p><w:r><w:t>${bodyText}</w:t></w:r></w:p></w:body></w:document>`,
    'text/xml'
  );
  return {
    documentXml: doc,
    supportingXml: {},
    headerFooterData: { model: bodyText, company: 'Test Co' },
    records: [
      {
        kind: 'table',
        sectionNumber: 1,
        rows: [
          {
            cells: [
              {
                text: `${cellLabel}：${cellValue}`,
                labelText: cellLabel,
                valueText: cellValue,
                labelNodes: [{}],
                valueNodes: [{}],
                paragraphs: [
                  {
                    runs: [
                      { bold: true, text: `${cellLabel}：`, textNodes: [] },
                      { bold: false, text: cellValue, textNodes: [] }
                    ]
                  }
                ]
              }
            ]
          }
        ]
      }
    ]
  };
}

async function run() {
  // 1. Parity: standard MSDS placeholder replacement & injected slotMatchers
  const stdEngine = makeMockEngine('PEA-4139', '产品名称', 'EC-1804');
  updateHeaderFooterData(stdEngine, { model: 'EC-1804' }, { placeholderTokens: ['PEA-4139'] });
  const stdBodyText = stdEngine.documentXml.getElementsByTagNameNS(W_NS, 't')[0].textContent;
  assert.equal(stdBodyText, 'EC-1804', 'Parity: placeholderTokens should replace PEA-4139 in documentXml');

  const stdModel = extractProductModelFromEngine(stdEngine, {
    slotMatchers: [{ labelPattern: '产品名称|Product name', maxLength: 30 }]
  });
  assert.equal(stdModel, 'EC-1804', 'Parity: injected slotMatchers should extract product model');

  // 2. Heterogeneous non-MSDS template: DEMO-001 placeholder & custom Document Code label (L2 git diff == 0)
  const hetEngine = makeMockEngine('DEMO-001', 'Document Code', 'TDS-900');
  updateHeaderFooterData(hetEngine, { model: 'TDS-900' }, { placeholderTokens: ['DEMO-001'] });
  const hetBodyText = hetEngine.documentXml.getElementsByTagNameNS(W_NS, 't')[0].textContent;
  assert.equal(hetBodyText, 'TDS-900', 'Heterogeneous: arbitrary placeholder DEMO-001 should be replaced');

  const hetModel = extractProductModelFromEngine(hetEngine, {
    slotMatchers: [{ labelPattern: 'Document Code', maxLength: 30 }]
  });
  assert.equal(hetModel, 'TDS-900', 'Heterogeneous: custom slotMatchers should extract TDS-900');

  // 3. Audit planner: zero hardcoded 80.28 / 23 / 15 / '危险' & IoC bilingual auditor
  const contract = planAuditTargets('TDS-900', {}, {
    effectiveTopology: { geometryProfile: { standardTableWidthDxa: 9200 } },
    l1Policy: {
      auditExpectations: {
        maxTimestampDifferenceSeconds: 120,
        sections: { 8: { expectedRowsCount: 6 } }
      }
    }
  });
  assert.equal(contract.targets.global.section9LaserAlignX0Pt, undefined, 'No hardcoded 80.28pt in global targets');
  assert.equal(contract.targets.section2, undefined, 'No hardcoded section2 geometry in L2 audit contract');
  assert.equal(contract.targets.sections[8].expectedRowsCount, 6, 'Dynamic L1 section expectations preserved');

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'msds-l2-parity-'));
  const cnDocx = path.join(tmpDir, 'TDS-900_CN.docx');
  const enDocx = path.join(tmpDir, 'TDS-900_EN.docx');
  fs.writeFileSync(cnDocx, 'dummy-cn');
  fs.writeFileSync(enDocx, 'dummy-en');
  contract.targets.global.cnDocxPath = cnDocx;
  contract.targets.global.enDocxPath = enDocx;

  let auditorCalled = false;
  const verifyRes = await verifyAuditContract(tmpDir, contract, {
    bilingualFidelityAuditor: async () => {
      auditorCalled = true;
      return { success: true, passes: 5, totalAssertions: 5, failures: [] };
    }
  });
  assert.equal(auditorCalled, true, 'IoC bilingualFidelityAuditor must be invoked');
  assert.equal(verifyRes.success, true, 'verifyAuditContract should pass with IoC auditor');
  fs.rmSync(tmpDir, { recursive: true, force: true });

  // 4. Production orchestrator IoC registration works without static DB import
  registerOrchestratorL1Provider({ listUserPresets: () => [{ id: 'custom', name: 'Custom' }] });
  registerDomainAuditors({ runMasterMsdsAudit: async () => ({ success: true, failCount: 0 }) });
  const reqCheck = validateWorkflowRequirements({
    confirmRequirements: true,
    presets: ['custom'],
    formats: ['docx'],
    languages: ['zh']
  });
  assert.deepEqual(reqCheck.presets, ['custom']);

  console.log('✅ [TEST PASSED] L2 Purification Parity & Heterogeneous Verification 100% passed!');
}

run().catch((err) => {
  console.error('❌ [TEST FAILED]', err?.stack || err?.message || JSON.stringify(err));
  process.exit(1);
});
