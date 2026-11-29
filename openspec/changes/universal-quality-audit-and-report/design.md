# Design: Universal L3 Quality Audit & Delivery Report

## Decisions
1. **Topology Parameter $X$ Conformance (`auditTopologyParameterConformance`)**:
   - Reads `targetTopology` (`sections`, `geometryProfile.standardTableWidthDxa`, `typographyProfile.roleStyles` / `fontSizesPt` / `indentTiersDxa`).
   - Checks every section/table in `outputTopology` against the corresponding parameter $X$ in `targetTopology`:
     - Table width matches `targetTopology.geometryProfile.standardTableWidthDxa` (within tolerance)
     - Section column count & alignmentPolicy match `targetTopology.sections[i]`
     - Role-level style tokens (e.g., label fontSize/bold/indent) match `targetTopology.typographyProfile`
   - Zero hardcoded constants (`9781`, `80.28pt`, `420dxa`, `16 sections`, etc.) in `universal-mechanical-audit.js`.
2. **Stage Compliance & Fingerprint Conservation**:
   - `auditWorkflowStageCompliance` checks stage completion flags (`stage0`, `stage1`, `stage2`, `stage3`, `stage45`).
   - `auditDeliverableFingerprintsAndRoles` extracts plain text from the output DOCX using `recognizeDocumentUniversal` and runs `verifyFactFingerprints(context2, outputText)`.
3. **Purifying `staged-mechanical-audit.js`**:
   - `loadCompanyPresetsRegistry` queries `listUserPresets()` from `user-config-db.js` first.
   - `auditPhase5DocxFiles` & `auditPhase6PdfFiles` discover `.docx`/`.pdf` dynamically from `expectedDeliverables` or `fs.readdirSync(targetDir)` instead of hardcoded 8-format arrays, and run `universal-mechanical-audit.js` checks cleanly.
4. **Delivery Report Output**:
   - `generateUniversalAuditReport` produces `{ ok, generatedAt, modelCode, summary, stageAudit, docxAudits, pdfAudits, markdown }` and writes `<modelCode>_universal_audit_report.json` + `<modelCode>_universal_audit_report.md` when `outputDir` is provided.
