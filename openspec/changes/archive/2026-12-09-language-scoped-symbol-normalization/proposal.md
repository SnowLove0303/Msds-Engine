# Change: Language-Scoped Physical Unit & Symbol Normalization

## Why
Deliverable audit on `PA-3395` (comparing source DOCX, official CN/EN templates, `PA-3395` TDS, and settled baseline `PA-4821A`) confirmed three systematic symbol defects affecting produced DOCX/PDF outputs:
1. **`[ISSUE-01]` Chinese Celsius split (`℃` -> `° C`) and intra-document inconsistency**: Unconditional `℃ -> $1 °C` rewrites ran against Chinese slots (`9.4`, `9.5`, `9.16`, `14.4`), leaving Section `2.4` as `5-35℃` while Sections `9` and `14` turned into `°` (`U+00B0`) + space + `C`, which renders torn apart (`100 °  C`, `95 °  C`, `25 °  C`) under Chinese `SimSun` in LibreOffice PDFs (and similarly affected `PA-4300F` CN).
2. **`[ISSUE-02]` Chinese viscosity middle-dot rendering defect (`mPa.s` -> `mPa·s` / `•`)**: Unscoped `unitNormalizations` forced `mPa.s` into `mPa·s` (`U+00B7`) on Chinese text as well as English, causing LibreOffice `SimSun` to render a large full-width bullet (`mPa • s`) in CN PDFs instead of clean `mPa.s` (whereas EN `Arial` renders `mPa·s` crisply).
3. **`[ISSUE-03]` Bilingual comparison/sign operator inconsistency**: EN Section `8.1` (`>=`) diverged from EN Section `2.1` (`≥ 5%`) and baseline EN templates (`≥`); additionally CN Section `14.4` mixes half-width `+50` with source-inherited full-width `－5`, while CN Section `3.2`/`11` retain source-inherited full-width `＞`.

## What Changes
- **Atomic `[ISSUE-01]` Fix (Language-Scoped Degree Symbol Pipeline)**:
  - Add pure L2 channel-scoped policy resolution (`web/src/channel-symbol-primitives.js`) consumed by `context-universal-governor.js` and L3 `context-governor.js`, preserving backward compatibility when no channel policy is supplied.
  - Declare L1 channel unit policies (`unitFormattingRules.channels.zh` vs `channels.en`) in `web/src/packs/msds-chemical-domain-pack.json` (mergeable with `user_governance_policies`): `zh` normalizes `[°º]\s*C` -> `℃` (tight after digits), `en` normalizes `℃` -> `°C` (`$1 °C` after digits).
  - Make `web/scripts/audit_context2_accuracy.mjs` (`C2-P02`) variant/channel-aware (`en` forbids `℃`; `zh` forbids split `[°º]\s*C`).
- **Atomic `[ISSUE-02]` Fix (Channel-Scoped Viscosity & Physical Units)**:
  - Scope `mPa.s` (for `zh`, matching CN source/`PA-4821A` baseline and eliminating SimSun `•`) vs `mPa·s` (for `en`) declaratively inside L1 `unitFormattingRules.channels.{zh,en}`, preserving `g/cm³` in both channels.
- **Atomic `[ISSUE-03]` Fix (Comparison Operators & Sign Symmetry Boundary)**:
  - Normalize numeric `>=` / `<=` (and `≧` / `≦`) to `≥` / `≤` via L1 channel rules (`en` & `zh`), update `PA-3395_context2_translations.json` (`>=` -> `≥` and canonical `zh` keys), keep CN source `＞` and template `–FKM`/`– NBR` spacing intact, and confirm with user at Gate 2 whether to normalize numeric-prefix full-width `－` -> `-` (`-5℃`) and whether to also re-produce `PA-4300F`.

## Impact
- Affected specs: `language-scoped-symbol-normalization` (`ADDED`)
- Affected code: `web/src/channel-symbol-primitives.js` (new cohesive L2 module), `web/src/context-universal-governor.js` (wiring), `web/src/context-governor.js` (CN/EN channel routing), `web/src/packs/msds-chemical-domain-pack.json` (`L1` channel unit schema), `web/scripts/audit_context2_accuracy.mjs` (`L4` C2-P02 variant awareness), `web/tests/test_universal_outline_s1_s8_parity.mjs` + `PA-3395` deliverables & archives (`PA-4300F` subject to Gate 2 confirmation).
- Unaffected (frozen): all 6 DOCX writer/topology-audit monoliths (`template-editor.js`, `ooxml-io.js`, `universal-editor-primitives.js`, `topology-matcher.js`, `topology-audit-primitives.js`, `universal-mechanical-audit.js`), `production-orchestrator.js`, `PA-3395 *tds*` 13 files, `web/data/msds_repo.db`, and `PA-4821A` / `PA-4902`.
