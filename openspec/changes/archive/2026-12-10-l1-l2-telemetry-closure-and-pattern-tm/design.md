# Design: L1/L2 Telemetry Closure, Generic Pattern TM & Compositional Translation

## 1. Tri-Split Architecture Allocation & Class A–D Classification

| Layer / Role | Component | Issue / Class | Boundary Guarantee |
| :--- | :--- | :--- | :--- |
| **Engine Primitives (L2)** | `web/src/governance/outline-normalizer.js` (`stripProtectedColonSpans`, `detectPunctuationMixedIssues`) | `[ISSUE-01]` `[ISSUE-02]` **Class D** | Zero domain/product/locale literals; uses L0 numeric ratio `\d+:\d+`, URI, and relational comparator `[=<>≤≥≈~～]` invariants + optional L1 `nonKvSemicolonHeadPattern`. |
| **Engine Primitives (L2)** | `web/src/governance/unit-rule-ops.js` (`applyPatternTranslationRules`, `resolveTranslationWithPriority`) & callers `structured-context-builder.js`, `structured-context-outline.js` | `[ISSUE-05]` `[ISSUE-06]` **Class D** | Zero chemical/locale literals; executes caller-injected L1 `patternTranslationRules` and compositional multi-line / `parseOutlineKv` / Unicode terminal sentence split constrained strictly by `resolveDisallowedScriptRegex`. |
| **Pluggable Schema (L1)** | `web/src/user-config-db.js` (`mergeNamedPolicyRules` wiring), `web/data/user_config.db` (`ugp_global_msds_standard.patternTranslationRules` + consensus `user_translation_memory`), `web/src/packs/msds-chemical-domain-pack.json` | `[ISSUE-06]` `[ISSUE-07]` **Class B** | Idempotent consensus atomic phrases & parametric patterns (`约{N} {unit}`, `避免温度高于{T1}`, dynamic GHS categories). Existing priorities, templates, and presets stay untouched. |
| **Sample Fixtures & Blind Verification** | `web/tests/test_accepted_corpus_context2_governance.mjs` + `npm run corpus:monitor` | Verification | Proves L2 works identically with blind non-chemical domains & empty `{}` policies (`git diff == 0` in L2 to swap domains). |

## 2. Axiom 85 Four-Dimensional Universality Justification (Mandatory for L2 Core)

### 2.1 `[ISSUE-01]` `stripProtectedColonSpans` in `detectPunctuationMixedIssues` (`outline-normalizer.js`)
1. **Context Stripping Holds**: Deleting all 62 chemical samples (`PA-*`, `PU-*`, `OS-*`, `HPU-*`), `1:10` and `12:30` still represent mathematical ratios and timestamps rather than key-value punctuation.
2. **Cannot Be Externalized to L1**: Punctuation-mix scanning operates purely syntactically; stripping URI schemes and digit-to-digit colons before KV regex matching is the same L0 token-protection primitive already used by `countStructuredKvColonBoundaries` in the same file.
3. **Universal Invariant**: Colons flanked by digits on both sides without whitespace (`\b\d{1,4}:\d{1,4}(?::\d{1,4})?\b`) or URI schemes (`\b(?:https?|ftp):\/\/\S*`) never constitute a missing fullwidth CJK KV colon boundary.
4. **>= 2 Orthogonal Scenarios + FP/FN Probes**:
   - **Positive (Chemical & Blind Logistics)**: `"7-9 （按1:10的比例用水稀释）"`, `"Mix ratio 3:5 at 12:30"`, `"Ref https://example.com:8443/v1:ok"` -> `0` false `PUNCTUATION_MIXED_COLON` hits.
   - **Negative (Counter-Example)**: `"爆炸上限（丙二醇甲醚醋酸酯）[％(V/V)]:7.0%"` and `"Voltage: 12伏"` and `"Boiling point：100 °C"` -> still accurately flag `PUNCTUATION_MIXED_COLON`.

### 2.2 `[ISSUE-02]` Comparative-Predicate Guard in `CANDIDATE_KV_WITH_SEMICOLON` (`outline-normalizer.js`)
1. **Context Stripping Holds**: Independent of gloves or Section 8, any `A ≥ B; C ≥ D` string (`Voltage ≥ 5V; Current ≤ 2A`) evaluates a relational inequality on the left of `;`, which cannot be rewritten as `A ≥ B: C ≥ D`.
2. **Cannot Be Externalized to L1**: Treating `[=<>≤≥≈~～]` inside `semiKv[1]` as a structural non-label indicator belongs inside the L2 KV candidate recognizer (complemented by optional L1 `nonKvSemicolonHeadPattern` for domain-specific exceptions).
3. **Universal Invariant**: A key-value header label awaiting a missing colon never encodes relational comparison assertions (`=`, `<`, `>`, `≤`, `≥`, `≈`, `~`, `～`).
4. **>= 2 Orthogonal Scenarios + FP/FN Probes**:
   - **Positive (FP suppression)**: `"厚度≥0.4 mm；穿透时间≥480 min"` and `"Voltage>=5V; Current<=2A"` -> `0` false `CANDIDATE_KV_WITH_SEMICOLON` hits.
   - **Negative (True defect preserved)**: `"闪点；闭杯大于60摄氏度"` (`test_context2_collaborative_gate.mjs`) and `"P304+P340 如误吸入；将受害人..."` and `"毒性：无资料；刺激性：无资料"` (`COMPOUND_MULTI_KV_LINE`) -> still flagged accurately.

### 2.3 `[ISSUE-05]` & `[ISSUE-06]` `applyPatternTranslationRules` + Atomic Compositional Fallback (`unit-rule-ops.js`)
1. **Context Stripping Holds**: Parametric regex+template matching (`$1`, `${2:+ ($2)}`) and atomic `Multi-line` / `Key:Value` / `Sentence` decomposition contain zero Chinese/English chemicals, P/H codes, or MSDS words.
2. **Cannot Be Externalized to L1**: An L1 dictionary stores only static keys or pattern declarations; executing parametric template interpolation and composing `Key` + `Value` / `\n`-separated lines requires deterministic L2 control flow inside `resolveTranslationWithPriority`.
3. **Universal Invariant**: Composition commits **atomically** if and only if (a) L2 remains a pure no-op when `patternRules` and dictionaries are empty, (b) L1 regex validation is Fail-Closed, and (c) every constituent segment resolves cleanly without violating target `scriptConstraints` (`resolveDisallowedScriptRegex`) — preventing partial half-translated Franken-strings.
4. **>= 2 Orthogonal Scenarios + FP/FN Probes**:
   - **Positive (Pattern)**: L1 `"^约\\s*([0-9.,]+\\s*g/cm³)$"` -> `"Approx. $1"` translates unseen `"约1.08 g/cm³"`; Blind BOM rule `"^Mass\\s+([0-9.]+)\\s*kg$"` -> `"Gewicht $1 kg"` translates `"Mass 4.2 kg"`.
   - **Positive (Composition)**: With TM `{ "GHS分类：": "GHS Classification:", "根据GHS不属于危险物": "Not hazardous according to GHS" }` or Blind `{ "Spannung：": "Voltage:" }`, `"GHS分类：根据GHS不属于危险物"` -> `"GHS Classification: Not hazardous according to GHS"`, and `"Spannung：24V"` -> `"Voltage: 24V"`.
   - **Boundary / Counter-Example**: Unknown right half `"GHS分类：未入库未知内容"` or unknown sentence `"已知句。未知句。"` -> aborts composition cleanly, returns `PENDING_TRANSLATION` (`status: 'PENDING_TRANSLATION'`), and records original string in `pendingCollector` without leaking half-translated output; `https://example.com` and `12:30:00` never split at `:`.

## 3. Keep-Intact & Frozen Invariants
- Keep `S2:SEQUENCE_GAP_DETECTED` (13), `S2:UNANCHORED_MIGRATED_NOTE` (1), and `S15:*_REGULATION_ADVISORY` (117) active as user-confirmed safety/compliance gates.
- Keep all frozen monoliths (`template-editor.js`, `ooxml-io.js`, `template-topology-recognizer.js`, `topology-matcher.js`, `universal-mechanical-audit.js`, `production-orchestrator.js`), `web/data/msds_repo.db`, and `web/data/benchmark_corpus.db` at zero diff; keep every modified L2 module strictly `<= 51,200 B`.
