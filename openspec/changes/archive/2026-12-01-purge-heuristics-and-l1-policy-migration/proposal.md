# Change: Purge Universal-Layer Heuristics & Migrate All Domain Policies to L1

## Why
Full-repository audit of the V2.0 pipeline revealed two structural violations of the universal tool principle:
1. **Implicit heuristic assumptions in L2 universal modules**: `template-editor.js` (`mustBoldSingleCol`) and `universal-mechanical-audit.js` (`STRUCT_ORPHAN_SUBLABEL_UNSTYLED`) guessed `SUB_LABEL` using `/[：:]$/.test(...) && length <= 45`, instead of deterministically consuming Context2 approved roles, target template physical styles, and L1 `user_config.db` policies.
2. **Residual domain literals & section-number branches**: `template-editor.js` (`Guocai`, `sectionNumber === 6`, `parentHeaderRegex`, `secNum === 2`), `msds-source-semantic-adapter.js` (`其它的规定`, `符合下列法规要求`, `手部防护`, `GB/T`, `无可用的毒理学研究`, `secNum === 8`), and `context-governor.js` (`isBoldLabel`, `s === 8 && /控制参数/`, hardcoded `420`/`560`) still embed business vocabularies or section branches instead of delegating to `L1 user_config.db` and topology/physical signals.

## What Changes
1. **Batch 1 (Editor & Mechanical Audit De-Heuristic)**:
   - `template-editor.js`: Replace `mustBoldSingleCol` colon/length heuristic with 3-source deterministic lookup (`Context2 role` + `template physical bold` + `L1 userPolicy`); replace `parentHeaderRegex` with structural/Context2/L1 lookup; remove `Guocai` / `sectionNumber === 6` / `secNum === 2` branches.
   - `universal-mechanical-audit.js`: Replace colon/length heuristic in `auditStructureAndLayoutHealth` with template physical baseline comparison (`targetTopology` same-slot `bold` & `indentLeft`) + `userPolicy`.
2. **Batch 2 (Adapter, Governor & L2 Lint Lock)**:
   - `user-config-db.js`: Support `sourceAdapterRules` & `labelMappings` in `resolveUserGovernanceContext` / default global policy.
   - `msds-source-semantic-adapter.js`: Replace hardcoded Chinese domain/regulatory/PPE regexes and `secNum === 8` with L1 `user_config.db` rules + physical typography signals (`typography.isBold`, `cellCount`, `\d+\.\d+`).
   - `context-governor.js`: Replace `isBoldLabel` literal regex, `s === 8 && /控制参数/`, and hardcoded `420`/`560` with L1 policy lookup + dynamic topology `tabStops`.
   - `lint_code_invariants.mjs`: Add `LINT-L2-NO-HEURISTIC-SUBLABEL` and expand guards to `msds-source-semantic-adapter.js` and `context-governor.js`.
