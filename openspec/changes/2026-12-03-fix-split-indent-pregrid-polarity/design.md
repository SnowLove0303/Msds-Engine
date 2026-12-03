# Design: Fix Split-Node Audit Fallback, PreGrid Non-ZH Leakage, Polarity Check & Outline Sibling Level

## 1. Tri-Partite Accounting & Class A–D Boundary
- **Engine Primitives (L2)**: `web/src/universal-mechanical-audit.js`, `web/src/topology-matcher.js`, `web/src/context-universal-governor.js`, `web/src/production-orchestrator.js` (**Class D**: universal structural/grammar defects).
- **L4 Standard Kit Docs**: `Kit/README_FOR_AGENT.md`, `Kit/skill/SKILL.md`, `.agents/skills/msds-studio/SKILL.md`.
- **Pluggable Schema (L1)**: Unchanged.

## 2. Axiom 85 Four-Dimensional Universality Proof
1. **Context Stripping**: All 4 L2 fixes use purely structural/grammatical signals (`hasSplitParts`, `valueText`, target language `lang`, English prohibition verbs, `lastWasValueLine`, `^\d+\.\d+` with empty trailing cells); zero model/company/section hardcoding.
2. **Non-Externalizable Core**: Paragraph-to-node matching, target-language cell selection, polarity regex, and outline hierarchy state machine live in L2.
3. **Universal Invariant**: Writer and auditor share the exact same `EffectiveTopology` role semantics; non-zh targets never fall back to `cellsCn`.
4. **>= 2 Orthogonal Variants**:
   - **Positive Example**: `PU-202A` S2 `2.4` split nodes (`安全储存：P405...`, `废弃处置：P501...`) + S3 `3.2` (`3.2 Ingredients`) + S5.4 (`Prevent...`) pass Stage B & Stage 06 with 0 errors.
   - **Orthogonal Variant**: Any arbitrary outline document with mixed hanging groups (`Group:\nVal`) and inline KV siblings (`Sibling: Val`), or any multi-col table preceded by a `X.Y Title` row, classifies and renders cleanly in both `zh` and `en`.
   - **Boundary / Negative Example**: If `lang === 'en'` and `preGridHeaderItem` has no English text at all, it writes empty rather than leaking Chinese.
