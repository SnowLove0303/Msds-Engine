# Design: Universal Grid-vs-Outline Isolation, Grouped Parent Deduplication & Grounding Unit Parity

## 1. L0–L4 Tri-Account & Class A–D Classification (Axiom 84)
| Artifact Category | Layer | Files | Responsibility |
| :--- | :--- | :--- | :--- |
| **Pluggable Schema** | `L1` | `web/src/packs/msds-chemical-domain-pack.json` | Declarative scoping constraints (`excludeMultiCol: true`, `maxCellCount: 2`, `allowedSections: [2]`) on `pre_outline` rule `msds_s2_outline_sanitize_and_normalize`. |
| **Engine Primitives** | `L2` | `web/src/context-universal-governor.js`, `web/src/context2-row-restructure.js`, `web/scripts/lint_source_grounding.mjs` | Pure structural policy predicates (`matchPolicyCondition`), row-restructure arbitration (`shouldAllowRowRestructureOverride`), and pure unit-symbol normalization (`normalizeUnitGroundingStr`). |
| **ACL / Adapter Dispatch** | `L3` (`L2/L3` zone) | `web/src/context-governor.js`, `web/src/production-orchestrator.js` (3-line call) | Extract structural geometry (`sectionNumber`, `cellCount`, `hasMultiCol`) from raw rows for `pre_outline` matching; deduplicate top parent emission per bucket in `emitBucket`; delegate row-override check to `context2-row-restructure.js`. |
| **Sample Fixtures** | `L1` Test Corpus | `web/tests/test_universal_outline_s1_s8_parity.mjs` + runtime `PA-3395` / `PA-4821A` | Orthogonal positive/negative & blind-domain test inputs verifying `L2` zero-hardcoding invariance. |

- **Class A–D Verdict**: All three fixes address **Class D universal mechanism gaps** (unconstrained policy matcher lacking grid/section predicates, missing explicit Agent override arbitration over `fw`, non-idempotent bucket header emission, and literal-only Unicode unit check). Zero business terms (`PA-3395`, product names, chemical names, brand names) are permitted in any `L2`/`L3` file.
- **Blind Schema-Swap Acceptance**: Removing or cloning the L1 pack with an orthogonal domain schema (`sectionNumber: 5`, BOM 3-col table with `"Precautionary"` footnote) MUST preserve multi-column structure with `git diff == 0` in `L2` code.

---

## 2. Axiom 85 4-Dimensional Universality Proof & Q3 `if` / FP-FN Audit

### Fix A (`[ISSUE-37]`): `matchPolicyCondition` Structural Guards + `pre_outline` Structural Context
1. **Context Stripping**: Holds even if all MSDS files (`PA-3395`, `PA-4300F`) are deleted; applies to any structured table vs outline pipeline.
2. **Non-Externalizable**: `L1` pack already declares policy rules, but `L2` `matchPolicyCondition` lacked numeric structural predicates (`excludeMultiCol`, `maxCellCount`, `allowedSections`) and `context-governor.js` omitted `cellCount` / `hasMultiCol` / `sectionNumber` from the `unit` passed to `discoverMatchingPolicies('pre_outline', ...)`.
3. **Universal Invariant**: Any table containing `>= 3` body columns is multi-dimensional grid data and cannot be collapsed by a single-column outline sanitizer when `excludeMultiCol: true` / `maxCellCount: 2` is specified.
4. **>=2 Orthogonal Scenarios**:
   - Scenario 1: MSDS Section 3 (3-column `Component | CAS | %` table with `"GHS"` note).
   - Scenario 2: Generic BOM/Quality table (3-column `Part | Material | Mass%` table in Section 5 with `"Precautionary"` footnote).
- **Q3 `if` & Counter-examples**:
  - `if (match.excludeMultiCol && unit.hasMultiCol) return false;`
  - `if (match.maxCellCount !== undefined && Number(unit.cellCount || 0) > Number(match.maxCellCount)) return false;`
  - `if (Array.isArray(match.allowedSections) && match.allowedSections.length > 0 && !match.allowedSections.map(Number).includes(Number(unit.sectionNumber))) return false;`
  - **FP Probe**: Does a standard 1-col or 2-col Section 2 table (`maxCellCount <= 2`, `hasMultiCol === false`, `sectionNumber === 2`) pass? **YES**, matches normally.
  - **FN Probe**: Does a Section 2 custom table with 3 columns (`hasMultiCol === true`) or a 2-col Section 3 footnote mentioning `"GHS"` pass into `pre_outline`? **NO**, blocked cleanly by `excludeMultiCol` AND `allowedSections: [2]`.

### Fix B (`[ISSUE-37]`): Explicit Agent Row-Restructure Override (`shouldAllowRowRestructureOverride`)
1. **Context Stripping**: Pure state-machine precedence rule: explicit Agent structural submission (`unifiedNodes` row table without line overlay edits) takes precedence over stale mechanical `FULL_WIDTH_STRUCTURED`.
2. **Non-Externalizable**: Arbitration between `fw` and `unifiedNodes` occurs strictly in `L2` orchestration.
3. **Universal Invariant**: When `fw` exists, row restructuring is permitted **only** if `fwSubNodes.length === 0` AND explicit row-restructure intent exists (`restructuredSections` / `restructuredByAgent: true` / submitted multi-col nodes).
4. **>=2 Orthogonal Scenarios**:
   - Scenario 1: Recovering a multi-col Section 3 table submitted in `unifiedNodes['3']`.
   - Scenario 2: Converting a single-column Section 11 toxicological wall (`FULL_WIDTH_STRUCTURED`) into structured `2_COL_KV` (`11.1..11.N`) rows in `unifiedNodes['11']`.
- **Q3 `if` & Counter-examples**:
  - **FP Probe**: Standard Section 2 submission (`sections['2']` populated -> `fwSubNodes.length > 0`, no `restructuredByAgent: true`) -> returns `false`, never disturbs normal outline overlay.
  - **FN Probe**: Preprocessed `fw` block exists on Section `k`, Agent drops `sections[k]` and sets `unifiedNodes[k]` with `restructuredByAgent: true` (or 3-col cells) -> returns `true`, materializing rows cleanly.

### Fix C (`[ISSUE-38]`): Single-Parent Idempotent Bucket Emission (`emitBucket`)
1. **Context Stripping**: Holds for any hierarchical bucket algorithm (`s2Policy.parentOrder` or generic multi-group outline), Chinese or English, MSDS or arbitrary SOP manual.
2. **Non-Externalizable**: `L1` already declares `parentOrder`; duplicated parent entries arise inside `L2/L3` bucket iteration when input order interleaves sub-groups (`2.4 -> 事故响应 -> 安全存储 -> 2.3`).
3. **Universal Invariant**: Within one emitted bucket `bKey`, at most one standalone heading matching `parentMatchesText(bKey, text)` (without non-empty inline value) may be emitted at the head of that bucket.
4. **>=2 Orthogonal Scenarios**: CN MSDS Section 2 (`2.3 -> 2.4 -> 2.3`) & EN SOP manual (`1.2 Safety -> Scope -> 1.2 Safety`).
- **Q3 `if` & Counter-examples**:
  - **FP Probe**: Parent line WITH inline value (`2.1 Classification: Non-hazardous`) -> `!hasInlineValueOnParent` is `false`, so content line is NEVER dropped.
  - **FN Probe**: Same bucket contains both `isParent: true` (`2.3 ...`) at start and duplicated `isParent: true` (`2.3 ...`) mid-bucket -> both lack inline values and match `parentMatchesText(bKey, e.text)`, so duplicate is omitted cleanly.

### Fix D (`[ISSUE-39]`): `normalizeUnitGroundingStr` in `lint_source_grounding.mjs`
1. **Universal Invariant**: Unicode CJK compatibility glyphs (`℃` U+2103, `³`, middle dot `·`) represent identical physical units to decomposed SI typography (`°C`, `3`, `.`) during factual numeric grounding checks.
2. **FP / FN Probe**: `65℃` matches `65 °C` (eliminates false positive); `65℃` vs `70 °C` still fails `[LINT-S9-02]`.

---

## 3. Agent-Proxy Equivalence Contract (Axiom 89)
- For `PA-3395` standardized production under `"保持原文原貌"`:
  - Source file `PA-3395 msds_CN 冠志.docx` remains bit-for-bit untouched;
  - Agent performs genuine Context 2 classification/translation governance (`l1GuidanceReceipt`, resolving `RED_WARNING`s with source provenance & zero fabricated `"用户裁定"`), Stage B runs WITHOUT `--skipAudit`, followed by full 3-task audit + PyMuPDF visual page inspection + OOXML parity verification + `--verifyAuditReports` unlock before archival.
