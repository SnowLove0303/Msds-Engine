# Design: L2 Universal Layer Deep Purification

## Layer Separation Strategy (L0–L4)
- **L0/L2 Universal Engine**: Zero product names, zero brand names, zero chemical/GHS terminology, zero hardcoded section arrays/numbers, zero magic `420/560` DXA fallbacks, zero silent `catch {}`.
- **L1 Pluggable Domain Pack (`web/src/packs/msds-chemical-domain-pack.json`)**: Holds all declarative domain rules (`anchorSynonyms`, `ooxmlDomainRules`, `unitFormattingRules`, `emptyValueMarkers`, `termPatternRules`, `parentChildConceptRules`, `defaultComponentTableHeadersEn`, `hazardClassificationRules`, `prosePeriodClosingSections`).
- **IoC Wiring**: Callers (`production-orchestrator.js`, `context-governor.js`) inject L1 pack rules into L2 primitives (`compileTopologyOps`, `ooxml-io` helpers, `governByContentRole`, `sanitizeDegreeAndPunctuation`) so L2 stays 100% domain-agnostic and backward-compatible.

## Regression Guard (`web/scripts/lint_code_invariants.mjs`)
- Add `source-language-primitives.js`, `context2-row-restructure.js`, `topology-pagination-primitives.js`, `agent-handshake-protocol.js`, `pdf-converter.js`, `msds-api-controller.js` into hardened lint coverage.
- Enforce `LINT-L2-NO-MAGIC-LAYOUT` (including ternary `indentDxa: ... ? 420 : ...`), `LINT-L2-NO-SECTION-ARRAY`, `LINT-L2-NO-BRAND-HARDCODE`, and `LINT-L2-NO-DOMAIN-LITERALS-IN-CORE` across all purified L2 files.
