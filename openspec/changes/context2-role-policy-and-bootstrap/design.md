# Design: Universal Content-Role Policy & Cold-Start Governance

## Context
- `context-universal-governor.js` is the frozen L2 universal layer; `context-governor.js` is the L3 adapter; `msds-chemical-domain-pack.json` is the pluggable public scenario pack; `user_config.db` is the L1 user private layer.

## Decisions
1. **Universal Content Roles (`UNIVERSAL_CONTENT_ROLES`)**:
   - `SECTION_HEADER`: strip/normalize numbering prefix, deduplicate consecutive headers, map to target topology header slot.
   - `KV_PAIR` / `SUB_LABEL_KV`: clean label colon/whitespace, normalize value units/degrees, detect prunable empty values.
   - `CONCEPT_HIERARCHY`: normalize `Parent (Child)` delimiter structure.
   - `PACKED_MULTI_RECORD`: split multi-line / space-packed records while preserving every item & CAS/numeric token.
   - `PROSE_SENTENCE_BLOCK`: close missing sentence punctuation, tokenize sentences, enforce 1:1 sentence count fidelity.
   - `NOTE_ROW` / `PREAMBLE_ROW`: isolate into notes array, preserve verbatim provenance.
   - `MULTI_COL_TABLE_ROW`: preserve cell-array structure & align to target `StandardTopology` column count.
2. **Governance Action Ledger (Zero-User-Data Bootstrap)**:
   - `buildGovernanceActionLedger(...)` emits `{ mode: 'COLD_START' | 'PACK_ASSISTED' | 'USER_CONFIGURED', summary, gaps: [...], decisions: [...], conflicts: [...], fingerprints: { numbers, cas } }`.
   - Even with `user_config.db` empty and no domain pack, Human + Agent receive exact actionable items to govern `Context1 -> Context2` without triggering downstream audit failures.
3. **Complete Hardcoding Removal in `context-governor.js`**:
   - Move `STANDARD_SECTION_TITLE_EN`, `labelEnMap`, `section3NotesRules`, and `defaultFallbacks` (CN & EN) into `msds-chemical-domain-pack.json`.
   - Gate `appendModelToProductName`, `enforceS8Order`, and `pruneS11Preamble` through `userGov.policy` (with pack defaults).
