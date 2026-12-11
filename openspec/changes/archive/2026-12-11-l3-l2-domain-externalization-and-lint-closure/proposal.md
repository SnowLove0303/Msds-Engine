## Why
An empirical static scan of 82 modules in `web/src/` confirmed **0** instance-specific literals (`PA-*`, `PU-*`, `OS-*`, `EC1848`, `Guanzhi`, `Guocai`), and 72/82 core L2 modules are already domain-free. However, 10 modules still embed MSDS domain dictionaries/regexes or Chinese domain labels:
1. L3 adapters (`source-semantic-parsers.js`, `msds-handoff.js`, `source-semantic-classifier.js`, `source-semantic-recognizer.js`) retain 72 inline MSDS section keywords, slot alias groups, note-routing rules, and GHS regexes.
2. L2 governance/rendering/audit modules (`section-pipeline-builders.js`, `context2-markdown.js`, `content-role-policy.js`, `four-layer-content-audit.js`, `error-diagnostics.js`, `stage-audit-runner.js`) retain 14 hardcoded domain fallback strings or `"CAS"` / `"GHS"` display labels.
Externalizing these to L1 (`msds-chemical-domain-pack.json`) enables zero-code blind-domain switching while preserving 100% behavioral parity for all 62 accepted MSDS models and legacy callers via IoC default pack loading.

## What Changes
- **[ISSUE-01] Externalize L3 Semantic Classifier, Recognizer & Parser Rules**: Move `SECTION_KEYWORDS` (`source-semantic-classifier.js`), `multiLineOutlineTriggerPattern` (`source-semantic-recognizer.js`), and `parseSection2` GHS rules + `serializeFactsToMarkdown` labels (`source-semantic-parsers.js`) into L1 `msds-chemical-domain-pack.json`, injecting via options with IoC default pack fallback for legacy callers and domain-neutral behavior when empty `{}` rules are injected.
- **[ISSUE-02] Externalize L3 Handoff Alias & Note-Routing Rules (`msds-handoff.js`)**: Move `SECTION_ALIAS_GROUPS`, `MISSING_VALUE`, and `classifyNote` rules into L1 `domainPack.handoffRules` (`sectionAliasGroups`, `missingValuePattern`, `noteClassificationRules`), parameterized via `overrideRules` / `options.handoffRules`.
- **[ISSUE-03] Purify L2 Governance & Markdown Rendering Fallbacks**: Remove `'非危险货物'` fallback in `section-pipeline-builders.js` (read from L1 `defaultFallbacks`), parameterize `context2-markdown.js` & `section-pipeline-builders.js` Markdown headers with domain-neutral defaults (`options.markdownLabels` / `ctx2.markdownLabels`), and replace domain-bound display strings in `content-role-policy.js` (`INV-ZERO-EXOGENOUS`, `OVER_TRANSLATION_EXOGENOUS`, `UNIVERSAL_ROLE_DISPLAY_ZH.REGULATION_ITEM`) with neutral structural wording overridable by L1.
- **[ISSUE-04] Parameterize L2 Audit/Diagnostic Term Labels & Harden Static Lint**: Abstract `"CAS"`/`"H码"`/`"P码"` display labels in `four-layer-content-audit.js`, `error-diagnostics.js`, and `stage-audit-runner.js` to neutral `"强标识符"`/`"标准编码"` with L1 `domainTermMap` override, and extend `web/scripts/lint_code_invariants.mjs` to guard L3 adapters against regressing inline alias tables or section keyword dictionaries.

## Impact
- Affected specs: `context2-governance`
- Affected files:
  - L1 Schema: `web/src/packs/msds-chemical-domain-pack.json`
  - L3 Adapters: `web/src/governance/source-semantic-classifier.js`, `web/src/governance/source-semantic-recognizer.js`, `web/src/governance/source-semantic-parsers.js`, `web/src/msds-handoff.js`
  - L2 Governance/Audit: `web/src/governance/section-pipeline-builders.js`, `web/src/governance/context2-markdown.js`, `web/src/governance/content-role-policy.js`, `web/src/audit/four-layer-content-audit.js`, `web/src/error-diagnostics.js`, `web/src/orchestrator/stage-audit-runner.js`
  - Lint & Tests: `web/scripts/lint_code_invariants.mjs`, `web/tests/test_zero_hardcoding_e2e.mjs`, `web/tests/test_l3_l1_externalization_parity_and_heterogeneous.mjs`
- Kept untouched: all frozen monoliths (`template-editor.js`, `ooxml-io.js`, `template-topology-recognizer.js`, `topology-matcher.js`, `universal-mechanical-audit.js`, `production-orchestrator.js`), `web/data/msds_repo.db`, `web/data/benchmark_corpus.db`, `web/data/user_config.db`.
