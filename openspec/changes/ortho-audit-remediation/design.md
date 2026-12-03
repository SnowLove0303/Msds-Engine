# Design: OrthoAudit Remediation

## Decisions
1. **Zero Company/Template Defaults in `template-editor.js`**:
   - Default `templateKey` parameters become `null`, resolved at runtime via `getDefaultUserTemplate()?.id` (from `user_config.db`) or `Object.keys(TEMPLATE_LIBRARY)[0]` when legacy fallback is needed.
   - Remove `cleanKey.includes('guanzhi')` / `cleanKey.includes('guocai')` / `COMPANY_PRESETS` lookup in `applyCompanyPreset`.
   - Replace `secNum === 11` in `applyTopologyTypographyLock` with structural detection: a table whose majority of rows are 2-cell KV / merged rows but has a stray 3-cell row with empty cell[0].
2. **Dynamic Section Traversal in `context-governor.js`**:
   - `const sectionNumbers = Object.keys(context1.sections || {}).map(Number).filter(Number.isFinite).sort((a, b) => a - b);`
   - Iterate `for (const s of sectionNumbers)` instead of `for (let s = 1; s <= 16; s++)`, and compute `coveredSections` dynamically from `sectionNumbers.length`.
3. **Extensible Unit Normalization (`context-universal-governor.js`)**:
   - Accept optional `{ unitTokens }` in `sanitizeDegreeAndPunctuation` and `healTargetSpacing`, defaulting to a broad protocol SI/chemical unit set (`mm|cm|m|min|h|s|mg\/kg|g\/kg|mPa·s|kPa|MPa|ppm|ppb|g\/cm³|g\/cm3`).
