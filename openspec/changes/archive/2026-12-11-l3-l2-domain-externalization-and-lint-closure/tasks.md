## 1. `[ISSUE-01]` Externalize L3 Classifier, Recognizer & Parser Rules to L1
- [x] 1.1 Add `sourceSectionKeywords`, `sourceExtractionRules.multiLineOutlineTriggerPattern`, `sourceSemanticParserRules`, `context1MarkdownLabels`, `context2MarkdownLabels`, `handoffRules.{sectionAliasGroups,missingValuePattern,noteClassificationRules}`, `defaultFallbacks.generalStatementCnNonDangerous`, and `auditDomainTerms` into `web/src/packs/msds-chemical-domain-pack.json`.
- [x] 1.2 Refactor `web/src/governance/source-semantic-classifier.js` (`SECTION_KEYWORDS` -> L1 `sourceSectionKeywords`) and `web/src/governance/source-semantic-recognizer.js` (line 272 regex -> L1 `multiLineOutlineTriggerPattern`), preserving default IoC pack compatibility for callers without explicit overrides.
- [x] 1.3 Refactor `web/src/governance/source-semantic-parsers.js` (`parseSection2` GHS rules & `serializeFactsToMarkdown` labels -> L1 `sourceSemanticParserRules` / `context1MarkdownLabels`, with clean neutral defaults when empty rules are injected).

## 2. `[ISSUE-02]` Externalize L3 Handoff Aliases & Note-Routing Rules
- [x] 2.1 Refactor `web/src/msds-handoff.js` to load `sectionAliasGroups`, `missingValuePattern`, and `noteClassificationRules` from `getHandoffRules(overrideRules)` / `options.handoffRules` instead of inline constants or hardcoded `section === 11/12/13/15` regex branches.

## 3. `[ISSUE-03]` & `[ISSUE-04]` Purify L2 Rendering/Audit Labels & Harden Lint
- [x] 3.1 Purify `web/src/governance/section-pipeline-builders.js`, `web/src/governance/context2-markdown.js`, and `web/src/governance/content-role-policy.js` to eliminate `'非危险货物'` fallback and domain-specific display literals, reading optional L1 labels with domain-neutral defaults.
- [x] 3.2 Parameterize display terms (`CAS 编码`/`H码`/`P码` -> neutral `"强标识符"`/`"标准编码"` + optional L1 `domainTermMap`) in `web/src/audit/four-layer-content-audit.js`, `web/src/error-diagnostics.js`, and `web/src/orchestrator/stage-audit-runner.js`.
- [x] 3.3 Extend `web/scripts/lint_code_invariants.mjs` to guard L3 adapters and L2 governance/audit modules against inline domain alias tables or hardcoded section keyword dictionaries.

## 4. Blind-Domain Tests, Independent OrthoAudit & Release Closure
- [x] 4.1 Add blind non-MSDS domain tests & L1-externalization parity tests in `web/tests/test_zero_hardcoding_e2e.mjs` and `web/tests/test_l3_l1_externalization_parity_and_heterogeneous.mjs`.
- [x] 4.2 Pass independent `pro` `/ortho-audit` (`VERDICT: APPROVED`), verify `<= 51,200 B` module sizes & `0` diff on frozen monoliths/`msds_repo.db`/`benchmark_corpus.db`, run `npm run lint`, `npm run test:regression`, `npm run corpus:monitor -- --maxErrorModels 0 --maxMixedColons 0`, `npm run build`, ps-hub guards, Kit repack, Docker rebuild + live API check, update `CHANGELOG.md`, `npx openspec archive --yes` + `--strict` validate, and push dual branches.
