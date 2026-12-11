# Tasks: L1-Driven Structural-Shape Branching

- [x] 1.1 Implement `UNIVERSAL_OPERATORS.branch_kv_sequence_by_shape` in `web/src/governance/governance-policy-engine.js` (zero hardcoded section IDs or domain literals).
- [x] 1.2 Update `web/src/governance/structured-context-rows.js` to pass `sectionNumber: Number(s)` to `post_section_items` operators and allow `formatLaserTabs` when `hasPostSectionUpdate` is true.
- [x] 1.3 Declare `msds_s13_structural_shape_branching` in `web/src/packs/msds-chemical-domain-pack.json` under `l1Policies`.
- [x] 1.4 Add regression tests covering Shape A, Shape B, Shape C, and already-sequenced items, and run `npm run test:regression`.
- [x] 1.5 Run independent `/ortho-audit` on all modified files.
- [x] 1.6 Re-run `PU-8112` production (`Stage B` + `--verifyAuditReports`), inspect physical DOCX/PDF Section 13, and archive deliverables + OpenSpec change.
