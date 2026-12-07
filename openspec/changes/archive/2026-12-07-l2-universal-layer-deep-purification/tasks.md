# Tasks: L2 Universal Layer Deep Purification

- [x] **T-01**: Add migrated declarative L1 rule sections (`anchorSynonyms`, `ooxmlDomainRules`, `unitFormattingRules`, `emptyValueMarkers`, `termPatternRules`, `parentChildConceptRules`, `defaultComponentTableHeadersEn`, `hazardClassificationRules`, `prosePeriodClosingSections`) into `web/src/packs/msds-chemical-domain-pack.json`.
- [x] **T-02**: Purify P0 L2 core modules (`web/src/source-language-primitives.js`, `web/src/ooxml-io.js`, `web/src/topology-matcher.js`, `web/src/context-universal-governor.js`, `web/src/pdf-converter.js`, `web/src/annotation-engine.js`) and pass L1 rules via IoC where needed.
- [x] **T-03**: Purify P1 hotspots (`web/src/context-governor.js` magic `420` / `[4,5,6,7,10,12,13]` / literal section numbers / inline chemical regexes; `web/src/msds-api-controller.js` hardcoded brand defaults).
- [x] **T-04**: Upgrade `web/scripts/lint_code_invariants.mjs` to cover all purified L2 modules and block ternary magic layout numbers, section arrays, brand defaults, and banned domain literals.
- [x] **T-05**: Run full 12-suite `npm run test:regression`, re-run full hardcoding scanner to confirm P0/P1 clearance, run independent `/ortho-audit`, rebuild Docker `msds-engine` & verify `HTTP 200`, archive OpenSpec change, and push to `msds-engine-v3.0` + `main`.
