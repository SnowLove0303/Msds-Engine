# Tasks: 2026-12-07-topology-pagination-s11-seq-and-value-breaks

## [ISSUE-01] Topology-Layer Anti-Blank Pagination (L2)
- [x] **T-01**: Create cohesive L2 module `web/src/topology-pagination-primitives.js` (`splitOutlineLinesIntoTopLevelBlocks`, `estimateRowVisualLines`, `shouldApplyRowCantSplit`, `isEmptyHeadingParagraph`) and wire into `web/src/topology-matcher.js` (`FULL_WIDTH_OUTLINE` seamless top-level row decomposition), `web/src/universal-editor-primitives.js` (empty-heading-only `keepNext`, `vAlign="top"`, seamless borders), and `web/src/template-editor.js` (replace forbidden `rowPCount >= 10` heuristic with L1 visual-line policy).

## [ISSUE-03] True Paragraph Value Line-Breaks (L2)
- [x] **T-02**: Upgrade `web/src/ooxml-io.js` (`replaceCellValueContent`) so multiline `\n` / `\n\n` cell values emit true `<w:p>` paragraphs (cloning paragraph/run formatting and preserving blank substance-separator paragraphs).

## [ISSUE-01] & [ISSUE-02] & [ISSUE-03] Stage 06 Anti-Recurrence Gates (L2)
- [x] **T-03**: Update `web/src/universal-mechanical-audit.js` to support multi-row decomposed `FULL_WIDTH_OUTLINE` auditing and add three permanent Stage 06 gates: `PDF_HALF_PAGE_BLANK_RISK`, `SEQUENCED_SECTION_MISSING_NUMBERS`, and `VALUE_CELL_MULTI_KV_UNBROKEN` (plus export `countStructuredKvColonBoundaries` from `context-universal-governor.js`).

## L1 Policy, Gold-Standard Examples & SOP Hardening (L1 / L4)
- [x] **T-04**: Seed `web/data/user_config.db` with `paginationPolicy` (`maxCantSplitVisualLines: 4`, `minNonFinalPageFillRatio: 0.50`, `decomposeFullWidthOutlineByTopLevelSeq: true`), update `ex_s11_multi_substance_unified_kv` to include `11.1..11.N` continuous numbering + multi-paragraph per-attribute line breaks (`\n`) + substance blank line (`\n\n`), and update `msds-production-sop/SKILL.md` + `MSDS_Agent_Issues_And_Mistakes_Log.md`.

## Verification, OrthoAudit, Docker Sync & Full Physical Re-Production
- [x] **T-05**: Run `npm run lint`, `npm run test:smoke --prefix web`, unit tests covering pagination/line-breaks/3 new audit gates, independent `/ortho-audit` (`APPROVED`), and rebuild Docker `msds-engine` (`HTTP:200`).
- [x] **T-06**: Re-govern `PA-4821A` Context 2 S11 (`11.1`–`11.17` continuous sequence numbers + gold-standard per-attribute `<w:p>` line breaks + substance blank-line separators), re-run `PA-4821A` and `PU-218A`, physically inspect ALL pages' PDF fill ratios & PNG screenshots (especially Page 1 and ALL S11 pages) + XML, unlock `--verifyAuditReports`, re-archive all 8 `PA-4821A` deliverables with SHA-256 parity, archive OpenSpec, and commit/push.
