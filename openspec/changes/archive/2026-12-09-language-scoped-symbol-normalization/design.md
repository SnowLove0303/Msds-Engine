# Design: Language-Scoped Physical Unit & Symbol Normalization

## 1. Tri-Partite Allocation (`Engine Primitives` / `Pluggable Schema` / `Sample Fixtures`)

| Category | Layer | Paths | Responsibility & Strict Boundary |
| :--- | :--- | :--- | :--- |
| **Engine Primitives** | `L2` Core | `web/src/channel-symbol-primitives.js` (new cohesive module), `web/src/context-universal-governor.js` (delegation wiring) | Zero language names (`zh`/`en`), zero business literals (`mPa`, `℃`). Resolves `unitFormattingRules.channels[channel]` merged with optional user policy rules, executes declarative pattern normalizations & spacing tokens, preserves legacy channel-less fallback. |
| **ACL Boundary** | `L3` ACL | `web/src/context-governor.js` | Passes channel-resolved opts (`'zh'` for CN slots & `normalizeCnText`, `'en'` for EN slots, `healEnSpacing` & `normalizeEnText`, `blueprint.variant` for `refineContext2WithSpecifications`) and executes CN normalization prior to `translateChemicalTerm` without corrupting TM keys. |
| **Pluggable Schema & User Data** | `L1` Data/Policy | `web/src/packs/msds-chemical-domain-pack.json`, `PA-3395_context2_translations.json` | Declares `unitFormattingRules.channels.zh` (`[°º]\s*C -> ℃`, `mPa[·.]\s*s -> mPa.s`, `>=/<= -> ≥/≤`, `g/cm3 -> g/cm³`) and `channels.en` (`℃ -> °C`, `mPa[·.]\s*s -> mPa·s`, `>=/<= -> ≥/≤`); updates `PA-3395` S8 `>= -> ≥` & S9/S14 keys. |
| **Tools, Audits & Fixtures** | `L4` / Tests / Deliverables | `web/scripts/audit_context2_accuracy.mjs`, `web/tests/test_universal_outline_s1_s8_parity.mjs`, `PA-3395` outputs & archives | Variant-aware `C2-P02` symbol rule, CN/EN symbol parity + FP/FN + blind `ja`/`de` tests, Kit ZIP/Docker sync, `PA-3395` 8-file rebuild + 3-task audit + PNG inspection (`PA-4300F` optional per Gate 2 ruling). |

## 2. Class A–D Classification & Monolith Prevention
- **Class B (Language/Formatting Policy)**: Whether Chinese documents use `℃` & `mPa.s` while English uses `°C` & `mPa·s`, and whether `>=` normalizes to `≥`, are presentation/localization rules -> **declared strictly in L1 `unitFormattingRules.channels`**.
- **Class D (Missing Universal Mechanism in L2)**: `sanitizeDegreeAndPunctuation` and `healTargetSpacing` hardcoded `.replace(/℃/g, '°C')` unconditionally and `applyUnitNormalizations` had no channel-lookup mechanism -> **add channel-keyed policy resolution primitive in L2**.
- **No Monolith Stacking (`AGENTS.md §4`)**: `context-universal-governor.js` (99 KB) and `context-governor.js` (130 KB) are >50 KB monoliths; pure resolution/execution primitives live in the new small `web/src/channel-symbol-primitives.js` module, with minimal wiring in `context-universal-governor.js` / `context-governor.js`. All 6 DOCX writer/auditor monoliths and `production-orchestrator.js` stay **`git diff == 0`**.

## 3. Axiom 85 4-Dimensional Universality Justification
1. **Context Stripping**: `channel-symbol-primitives.js` contains zero language identifiers (`'zh'`, `'en'`), zero chemical/MSDS domain terms, and zero hardcoded regexes for `℃`/`°C`/`mPa`/`≥`. All channel keys and patterns are injected from L1.
2. **Why Not Solvable Exclusively in L1**: Existing L2 code ran hardcoded `out.replace(/℃/g, '°C')` before L1 `unitNormalizations`, overriding any L1 rule; adding channel-aware policy lookup inside L2 unlocks pure L1 control per language/domain channel.
3. **Universal Invariant**: Given any channel string `c` and declarative map `channels[c]`, `L2` executes only the declared rules/tokens for `c`, never cross-contaminating channels; when no matching `channels[c]` policy is supplied, backward-compatible defaults apply.
4. **>= 2 Orthogonal Scenarios + Bidirectional Adversarial Probes (FP & FN)**:
   - Scenario 1 (`PA-3395` CN & EN): `zh` emits `5-35℃`, `约100℃`, `95℃`, `50-4000 mPa.s（25℃）`, `+50℃` / `－5℃` (or `-5℃` per ruling); `en` emits `5-35 °C`, `Approx. 100 °C`, `50-4000 mPa·s (25 °C)`, `Thickness ≥ 0.4 mm; breakthrough time ≥ 480 min.`, `+50 °C` / `-5 °C`.
   - Scenario 2 (Blind Non-MSDS `ja` / `de`): Injecting custom `channels.ja` and `channels.de` produces distinct channel-accurate symbol outputs with `L2 git diff == 0`.
   - FP Probe: `"水性聚氨酯分散体PU-202C"`, `"Vitamin C"`, `"Part 1 C"`, `"3,000－6,000"` (`≥`/`C` adjacent to model codes/prose/ranges) must NEVER be altered; only explicit `[°º]\s*C`, `℃`, `mPa[·.]s`, `>=(?=\s*\d)` match.
   - FN Probe: `"95 ° C"`, `"约100 °C"`, `"50-4000 mPa·s"` in `zh`, or `"5-35℃"`, `"Thickness >= 0.4 mm"` in `en` MUST all normalize on their respective channels.

## 4. Axiom 87 Conflict Disclosure & Rulings Required at Gate 2
1. **Legacy Unscoped Tests (`sanitizeDegreeAndPunctuation` without `channel`)**: Existing tests (`test_universal_fixes_pu202c.mjs:9`, `test_editor_five_step_pipeline.mjs:29-30`, `test_context2_governance_layer.mjs:160`) call L2 functions without specifying `channel` and assert `°C` / `mPa·s`. Keeping channel-less default behavior backward-compatible avoids breaking legacy tests while L3 `zh`/`en` channels follow L1 `channels.zh`/`channels.en`.
2. **Legacy `C2-P02` Rule (`audit_context2_accuracy.mjs:85`)**: Previously rejected `℃` unconditionally regardless of `variant`. Updating it to check `variant` (`EN` forbids `℃`; `CN` forbids split `°C`/`° C`) resolves the contradiction with `AGENTS.md` §INV-BILANG-01 and `PA-4821A` CN baseline.
3. **Open Business Choices Confirmed at Gate 2**:
   - **CN viscosity dot (`[ISSUE-02]`)**: `mPa.s` (recommended, matches `PA-3395` source & `PA-4821A` CN baseline, zero SimSun `•`) vs `mPa·s`.
   - **CN source full-width `－5` & `＞40` (`[ISSUE-03]`)**: Normalize digit-prefix `－5` -> `-5` (for `+50℃`/`-5℃` symmetry) vs preserve source `－5` verbatim; keep source `＞40` / `–FKM` verbatim per `PA-4821A` parity.
   - **Scope**: Re-produce `PA-3395` (8 deliverables) only, or also re-produce historical `PA-4300F` (which also exhibited `° C` and `mPa • s` in CN PDF)?

## 5. Planned Changes & Freeze Commitment Lists (Gate 2 Dual Lists)
- **Planned Modifications**:
  - `[ISSUE-01]/[ISSUE-02]/[ISSUE-03]`: `web/src/channel-symbol-primitives.js` (new cohesive L2 pure module)
  - `[ISSUE-01]/[ISSUE-02]`: `web/src/context-universal-governor.js`, `web/src/context-governor.js`
  - `[ISSUE-01]/[ISSUE-02]/[ISSUE-03]`: `web/src/packs/msds-chemical-domain-pack.json`
  - `[ISSUE-01]`: `web/scripts/audit_context2_accuracy.mjs`
  - `[ISSUE-01]/[ISSUE-02]/[ISSUE-03]`: `web/tests/test_universal_outline_s1_s8_parity.mjs`, `PA-3395_context2_translations.json`, `PA-3395` 8 deliverables + archives (plus `PA-4300F` if approved), Kit ZIP / Docker sync, `CHANGELOG.md`.
- **Keep-Untouched Freeze Commitment**:
  - `web/src/template-editor.js`, `web/src/ooxml-io.js`, `web/src/universal-editor-primitives.js`, `web/src/topology-matcher.js`, `web/src/topology-audit-primitives.js`, `web/src/universal-mechanical-audit.js`, `web/src/production-orchestrator.js` -> **`git diff == 0`**.
  - Existing `PA-3395` 13 `*tds*` files, `web/data/msds_repo.db`, and `PA-4821A` / `PA-4902` archives -> **0 bytes modified**.
