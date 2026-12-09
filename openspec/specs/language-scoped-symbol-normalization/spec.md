# language-scoped-symbol-normalization Specification

## Purpose
Provide language-channel-scoped physical unit, degree, and comparison symbol normalization driven declaratively by L1 policies and executed by pure L2 primitives without modifying DOCX writer monoliths or breaking backward compatibility for channel-less calls.

## Requirements

### Requirement: Language-Channel-Scoped Degree Symbol Normalization (`[ISSUE-01]`)
`sanitizeDegreeAndPunctuation` and `healTargetSpacing` MUST support an L1-declared `unitFormattingRules.channels[channel]` configuration keyed purely by an injected `channel` identifier (zero hardcoded language names inside L2), ensuring `zh` channel content outputs compact single-glyph `℃` (`U+2103`) free of `[°º] C` splits while `en` channel content outputs Western `°C` (`$1 °C`) free of `℃`. When no matching channel entry is supplied, historical default behavior SHALL remain backward-compatible.

#### Scenario: Chinese CN channel restores `℃` across Sections 2, 9, and 14 while English EN outputs `$1 °C`
- **WHEN** `buildStructuredContext2` governs source facts containing `5-35℃`, `约100℃`, `95 ° C`, `（25℃）`, and `+50 ° C，－5℃` with L1 `channels.zh` and `channels.en` rules
- **THEN** all `*Cn` slots (`Section 2`, `Section 9`, `Section 14`) uniformly contain tight `℃` (`5-35℃`, `约100℃`, `95℃`, `（25℃）`, `+50℃`, `－5℃`/`-5℃`) with zero `[°º]\s*C` occurrences
- **AND** all `*En` slots uniformly contain `°C` (`5-35 °C`, `Approx. 100 °C`, `95 °C`, `(25 °C)`, `+50 °C`, `-5 °C`) with zero `℃` (`U+2103`) occurrences.

#### Scenario: Channel-aware Context 2 accuracy audit (`C2-P02`) validates CN vs EN symmetrically
- **WHEN** `auditContext2` validates a CN (`variant: 'CN'`) Context 2 payload containing `约100℃` vs an EN (`variant: 'EN'`) payload containing `Approx. 100℃`
- **THEN** the CN payload passes `C2-P02`, CN containing split `° C` is flagged, and EN containing `℃` is flagged as `CRITICAL`.

---

### Requirement: Language-Channel-Scoped Viscosity and Physical Unit Normalization (`[ISSUE-02]`)
Pure L2 channel unit policy resolution MUST apply L1 per-channel `unitTokens` and `unitNormalizations` independently per language channel (`zh` keeping `mPa.s` to avoid wide `SimSun` middle-dot `U+00B7` bullet artifacts, `en` using `mPa·s`, and both preserving `g/cm³`) without affecting source wording prior to translation lookup.

#### Scenario: Chinese viscosity uses `mPa.s` while English viscosity uses `mPa·s`
- **WHEN** source Section 9 contains `50-4000 mPa.s（25℃）` (or `50-4000 mPa·s`) and passes through `buildStructuredContext2`
- **THEN** CN output renders `50-4000 mPa.s（25℃）` (`U+002E` dot, zero `·` `U+00B7`)
- **AND** EN output renders `50-4000 mPa·s (25 °C)` (`U+00B7` middle dot), while `lint_source_grounding.mjs` continues validating both equivalently.

---

### Requirement: Bilingual Comparison Operator Uniformity & Non-MSDS Blind Extensibility (`[ISSUE-03]`)
L1 channel rules MUST normalize numeric ASCII comparison fallback `>=` / `<=` (and full-width `≧` / `≦`) into Unicode `≥` / `≤` without mutating non-numeric tokens (`PU-202C`, HTML/XML syntax, URLs), and arbitrary non-MSDS channels (e.g., `ja`, `de`) supplied purely through L1 `unitFormattingRules.channels` MUST pass with `L2 git diff == 0`.

#### Scenario: EN Section 8 `>=` normalizes cleanly to `≥` alongside Section 2 while model codes stay untouched
- **WHEN** EN text contains `"Thickness >= 0.4 mm; breakthrough time >= 480 min."` and `"Hydroxy acrylic dispersion PU-202C"`
- **THEN** EN output normalizes comparison operators to `"Thickness ≥ 0.4 mm; breakthrough time ≥ 480 min."` matching Section 2 `≥ 5%`
- **AND** product code `"PU-202C"` and prose letters before `"C"` remain untouched.

#### Scenario: Blind non-MSDS orthogonal channel pair (`ja` / `de`) passes with zero L2 edits
- **WHEN** an external non-MSDS test injects custom `channels.ja` (custom unit rewrite `degC -> ℃`) and `channels.de` (`℃ -> °C` and decimal normalization) into `sanitizeDegreeAndPunctuation`
- **THEN** both channels follow their L1 tables cleanly with zero `'zh'`/`'en'` hardcoding in L2.
