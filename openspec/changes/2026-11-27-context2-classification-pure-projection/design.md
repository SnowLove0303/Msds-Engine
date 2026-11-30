# Design: Context 2 Agent Classification & Pure Role-Driven Projection

1. `context-governor.js`: `buildStructuredContext2(context1, { translations, classifications })` applies `classifications` overrides keyed by `section + index` or `textCn` before finalizing `ctx2.sections`.
2. `docx-engine.js`: In S2 `morphToFullWidth` (L3830–3910), prioritize `lineMeta.role` (`PARENT_HEADER`, `SUB_SUB_LABEL`, `SUB_LABEL_KV`, `VALUE_LINE`) and split `SUB_LABEL_KV` at the first `[:：]` before L3905 fallback.
3. `topology-matcher.js` & `context-governor.js`: Guard S11 sequence stripping so `2-Butoxyethanol` is never truncated, and emit a blank spacer row between distinct S11 substance blocks (`11.1` -> `11.2`).
4. `production-orchestrator.js` & `run_standard_production.mjs`: Export `<MODEL>_context2_classifications.json` in `--prepareOnly` and accept `--classifications=<json>` in `--approveContext2`.
