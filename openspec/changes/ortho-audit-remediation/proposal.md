# Change: OrthoAudit Remediation (Eliminate Critical Hardcoding & Fixed-Section Loops)

## Why
The adversarial `/ortho-audit` identified two Critical blockers and two Important/Minor generality gaps:
1. **Critical (`web/src/template-editor.js`)**: `inspectTemplateSchema` and `createWorkSession` still default to `'CN_Guanzhi'`, `applyCompanyPreset` still contains `guanzhi`/`guocai` hardcoded branches, and `applyTopologyTypographyLock` checks `secNum === 11` by section number rather than structural row geometry.
2. **Critical (`web/src/context-governor.js`)**: `buildStructuredContext2` loops over a hardcoded `for (let s = 1; s <= 16; s++)` range, breaking heterogeneous non-16-section documents.
3. **Important (`web/src/context-universal-governor.js`)**: Physical unit spacing normalization in `sanitizeDegreeAndPunctuation` / `healTargetSpacing` should accept extensible `unitTokens` (covering `kPa`, `ppm`, etc.) rather than a closed 6-unit regex.
4. **Minor (`web/src/production-orchestrator.js`)**: Template resolution should check `getDefaultUserTemplate(lang)` from `user-config-db.js` before `resolveDefaultTemplate(lang)`.

## What Changes
- Remove `'CN_Guanzhi'` defaults, `guanzhi`/`guocai` branches, and `secNum === 11` check in `web/src/template-editor.js` (resolving defaults via `getDefaultUserTemplate()` from `user-config-db.js`).
- Replace `for (let s = 1; s <= 16; s++)` in `web/src/context-governor.js` with dynamic traversal of `Object.keys(context1.sections)`.
- Parameterize `unitTokens` in `web/src/context-universal-governor.js`.
- Prefer `getDefaultUserTemplate(lang)` in `web/src/production-orchestrator.js`.
- Add heterogeneous 3-section Zero-Source-Diff probe test in `web/tests/test_context2_governance_layer.mjs`.

## Impact
- Affected specs: `ortho-audit-remediation`
- Affected code: `web/src/template-editor.js`, `web/src/context-governor.js`, `web/src/context-universal-governor.js`, `web/src/production-orchestrator.js`, `web/tests/test_context2_governance_layer.mjs`
