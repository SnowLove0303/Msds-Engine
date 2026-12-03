# Design: Context2 Universal Governance Layer

## Architectural Mandate (User-Data-Only Mutation & Generality Proof)
- **Universal Layer Freeze**: `web/src/context-universal-governor.js` MUST NEVER contain hardcoded company names, product codes, specific chemical/regulatory translation dictionaries, or single-template heuristics. Any future modification to this file requires a documented **Generality Proof** (reproducible across 3+ unrelated templates/sources, zero exogenous text injection, and passing `LINT-CTX2-PURE-01`).
- **User Data Layer Ownership**: All task-specific mapping updates, term translations, field rules, ACL field bridges, and pruning/fallback text policies MUST be written to `user_config.db` (`user_translation_memory`, `user_field_mappings`, `user_governance_policies`).

## Decisions
1. **Three-Layer Separation**:
   - **L2 Pure Universal Governor (`web/src/context-universal-governor.js`)**:
     - Exports `cloneFactImmutable`, `sanitizeDegreeAndPunctuation`, `auditExogenousInjection`, `resolveTranslationWithPriority`, `collectPendingTranslations`, and `verifyBilingualSentenceFidelity`.
     - Accepts injected `userRules` / `domainPack` maps rather than importing `fs`, `msds-db.js`, or static dictionaries.
   - **L1 SQLite User Governance Tables (`web/src/user-config-db.js`)**:
     - `user_translation_memory(id, scope_type, scope_id, target_lang, source_text, target_text, origin, priority, enabled, created_at, updated_at)`
     - `user_field_mappings(id, scope_type, scope_id, section_hint, slot_key, alias_keys_json, transform_rule_json, enabled, created_at, updated_at)`
     - `user_governance_policies(id, scope_type, scope_id, policy_json, is_default, created_at, updated_at)`
   - **L3 Context2 Adapter (`web/src/context-governor.js` + `web/src/production-orchestrator.js`)**:
     - Queries `user-config-db.js` for the active `presetId`, `templateId`, and `targetLang`.
     - Resolves values in strict 4-tier order: `runtime overrides > user_config.db > optional domain pack > L2 universal fallback (mark PENDING_TRANSLATION / PRUNED)`.
2. **Backward Compatibility**:
   - Keep `governContext`, `buildStructuredContext2`, `refineContext2WithSpecifications`, and `serializeContext2ToMarkdown` exported from `web/src/context-governor.js` with existing signatures, adding optional `{ presetId, templateId, targetLang, userRules, domainPack }` context options.
