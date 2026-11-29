## 1. Remediate Critical OrthoAudit Blockers
- [x] 1.1 Remove `'CN_Guanzhi'` defaults, `guanzhi`/`guocai` branches, and `secNum === 11` check in `web/src/template-editor.js`.
- [x] 1.2 Replace hardcoded `1..16` section loop in `web/src/context-governor.js` with dynamic traversal of `context1.sections`.

## 2. Remediate Important/Minor Findings
- [x] 2.1 Parameterize `unitTokens` in `web/src/context-universal-governor.js`.
- [x] 2.2 Prefer `getDefaultUserTemplate(lang)` in `web/src/production-orchestrator.js`.

## 3. Heterogeneous Probe & Verification
- [x] 3.1 Add 3-section heterogeneous probe test in `web/tests/test_context2_governance_layer.mjs`, run full tests, `npm run lint --prefix web`, and `openspec validate ortho-audit-remediation --strict`.
