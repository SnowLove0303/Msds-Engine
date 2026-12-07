# Proposal: Deep Purification of L2 Universal Layer & Anti-Hardcoding Lint Hardening

## Why
A full-codebase audit of active `web/src/` modules revealed that significant domain-specific MSDS business literals, hardcoded section numbers/arrays, layout magic constants, default company brand strings, and silent `catch {}` blocks remain embedded inside L2 universal modules (`ooxml-io.js`, `topology-matcher.js`, `context-universal-governor.js`, `source-language-primitives.js`, `pdf-converter.js`, `annotation-engine.js`, `context-governor.js`, `msds-api-controller.js`), while `web/scripts/lint_code_invariants.mjs` missed them due to incomplete module coverage and narrow regex patterns.

## What Changes
1. **Migrate Domain Rules to L1 (`web/src/packs/msds-chemical-domain-pack.json`)**: Centralize anchor synonyms, OOXML canonical label/subheader/alias rules, physical unit tokens/normalizations, empty value markers, dilution/aqueous/temperature regex formatters, parent-child concept prefixes, component table headers, and hazard/transport fallback texts in L1 JSON.
2. **Purify P0 L2 Universal Core Modules**:
   - `web/src/source-language-primitives.js`: replace hardcoded chemical unit list with pure L0 numeric-unit syntax.
   - `web/src/ooxml-io.js`: purge hardcoded `羟基丙烯酸酯聚合物GHS危险性分类`, GHS H-code alias maps, 16-section keyword list, English label canonical branches (`log Pow`/`MFFT`/`Tg`/`Hazardous decomposition`), and hardcoded no-colon exceptions; accept optional L1 rule injection.
   - `web/src/topology-matcher.js`: purge hardcoded anchor synonym replacements (`阀值`, `workplaceoeltitle`, `suitableglovematerial`, `userprecautions`) and consume optional L1 `anchorSynonyms`.
   - `web/src/context-universal-governor.js`: remove hardcoded chemical unit normalizations and business empty-value dictionaries from core functions (accept optional L1 injection; keep pure structural defaults).
   - `web/src/pdf-converter.js`: replace hardcoded MSDS phrases with pure structural rules / optional L1 patterns, and remove silent PowerShell `catch {}`.
   - `web/src/annotation-engine.js`: remove default hardcoded brand `companyVariant = 'guanzhi'`.
3. **Purify P1 Hotspots (`context-governor.js` & `msds-api-controller.js`)**:
   - `web/src/context-governor.js`: eliminate hardcoded `indentDxa: seqNum ? 420 : ...`, `[4, 5, 6, 7, 10, 12, 13].includes(s)`, literal `sectionNumber: 2`/`11`, `11.${idx}`, and inline chemical regexes (dilution, 1% aqueous, temperature range, `急性毒性/生殖毒性/STOT`, non-hazardous/signal-word/shipping literals) by loading from L1 `activePack`.
   - `web/src/msds-api-controller.js`: remove hardcoded default brands `'CN_GUANZHI'`, `'baseline_cn_guanzhi'`, `'GUOCAI'`, `'PU-Standard'`.
4. **Upgrade Static Guard (`web/scripts/lint_code_invariants.mjs`)**: Expand `PURIFIED_L2_CORE` coverage and add strict rules sealing ternary `420/560` magic layout numbers, section-number arrays, brand defaults, and banned domain literals across all purified L2 modules.
