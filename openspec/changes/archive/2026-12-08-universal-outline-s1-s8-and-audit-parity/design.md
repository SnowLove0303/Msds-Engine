# Design: Universal Outline Hierarchy, S1 Slot Synthesis, S8 Bilingual KV Split & Audit Parity

## 1. Ternary Separation (`Engine Primitives` / `Pluggable Schema` / `Sample Fixtures`)
- **Engine Primitives (`L2`)**:
  - `local-slot-synthesizer.js`: Pure template-slot + policy-driven local-name item synthesis (reads policy patterns, target table slot anchors, channel value/output aliases, and entity preset names via parameters; contains zero template filenames, locale literals, model codes, or business strings).
  - `outline-parity-primitives.js`: Cohesive pure outline normalization, pre-parent duplicate stem dedupe, soft-wrap stitching, orphan-child guard, advisory scanning, and fail-closed ruling claim validation.
  - `topology-classification-schema.js`: Generalized multi-depth outline indentation scaling (`baseAnchor + Math.max(hierarchyLevel, 1) * safeStepDxa` when `VALUE_LINE` / `SUB_LABEL` sits in outline depth >= 2, clamped cleanly against cell width bounds).
  - `topology-pagination-primitives.js`: Pure OOXML structural helper `bindLeadingIntroKeepNext` binding `<w:keepNext/>` across consecutive leading 1-column intro rows (`EXPLANATION`) into the first non-intro row inside a multi-row table.
  - `context-universal-governor.js`: Generic hierarchical outline normalization (pre-parent duplicate stem removal parameterized by regex, soft-wrap stitching by syntactic continuation rules, `hasSeenParent` orphan guard), symmetric `inline_kv_split` respecting `sourceLanguage`, and structural submission verification (`CONTEXT2_INVALID_HIERARCHY`, `AGENT_FABRICATED_USER_RULING_BLOCKED`).
  - `context-governor.js`: Language-agnostic structural outline grouping & mapping invocation (tree topology runs regardless of source language; CN vs EN text rendering channels stay isolated), plus L1 `unitFormattingRules` wiring.
  - `msds-source-semantic-adapter.js`: Protocol-level whitespace normalization `${secNum}. ${titlePart}`.
  - `universal-editor-primitives.js`: Drawing anchor alignment inheriting resolved parent/tier base indent (`tierA + stepDxa` when sequenced).
  - `ooxml-io.js` & `template-editor.js`: Parameterized `standardInsideBorders` forwarding and `bindLeadingIntroKeepNext` delegation (`<= 5` lines each).
  - `universal-mechanical-audit.js`: Parameterized audit parity across `outlineLevels` depth `3..4`, `roleProto.rowHeightDxa`, and `standardInsideBorders`.
- **Pluggable Schema & Policy (`L1`)**:
  - `web/src/packs/msds-chemical-domain-pack.json`: Bilingual outline sanitize patterns, bilingual S8 glove KV patterns, canonical anchor synonyms, typography/unit normalization regex pairs, and repealed-regulation advisory patterns.
  - `web/data/user_config.db` & `web/src/user-config-db.js`: `cnProductNamePolicy`, `section2OutlinePolicy`, `user_label_mappings`, `user_translation_memory`.
- **Sample Fixtures (`L4 / tests`)**:
  - `PA-4300F` (`EN` source), `PA-4821A` (`CN` gold benchmark), plus synthetic multi-domain outline/KV/pagination fixtures inside `web/tests/`.
- **Blind-Swap Verification**: Replacing `msds-chemical-domain-pack.json` patterns with synthetic domain rules (e.g., Polymer TDS / Battery UN38.3 Transport Summary) passes L2 primitives with zero source changes (`git diff == 0` in `L2`).

## 2. Class A–D Classification & Axiom 85 4-Part Universality Proofs

All `L1` edits fall into **Class B** (policy/synonym/TM rules in JSON & SQLite). Only **Class D** missing engine primitives / bugs enter `L2`:

### Proof D1: Dynamic Multi-Depth Outline Indentation (`topology-classification-schema.js`)
- **Context Stripping**: Holds identically if all MSDS/GHS strings are removed; depends purely on abstract `{roleKey, hierarchyLevel, tierA, safeStepDxa, hasSeqParent}`.
- **Non-Externalizable**: `resolveUnifiedRoleParam` is the deterministic geometric projection mapping topology levels to OOXML `w:ind` dxa; clamping depth >= 3 to depth 2 cannot be overridden in L1 config.
- **Universal Invariant**: For any outline tree with $k \ge 1$ nesting depth, indentation strictly separates sibling depth levels: $\text{indent}(d) = \text{base} + d \cdot \Delta_{\text{safe}}$, bounded by printable cell width.
- **>= 2 Orthogonal Scenarios**: (1) Chemical SDS Section 2 (`2.` -> `P-group` -> `P-statement` -> wrapped child), (2) Technical Data Sheet / Contract Clause tree (`1.` -> `a.` -> `i.` -> `detail`).

### Proof D2: Pre-Parent Duplicate Stem & Orphan-Child Guard (`context-universal-governor.js`)
- **Context Stripping**: Operates on `{line, matchedParentNumber, parentTitle, rules}` tokens; zero product/GHS literals in L2.
- **Non-Externalizable**: Outline state machine transitions (`hasSeenParent`) and validation error codes live in L2 governor mechanics.
- **Universal Invariant**: A subordinate child node (`hierarchyLevel > 0`, `VALUE_LINE`) MUST have an active preceding parent node in the outline sequence; any pre-parent duplicate of the first parent title is noise and MUST be elided rather than promoted to an unparented child.
- **>= 2 Orthogonal Scenarios**: (1) EN SDS `Classification of the substance or mixture` before `2.1 ...`, (2) Legal/SOP section `Scope` echoed directly before `3.1 Scope`.

### Proof D3: Language-Agnostic Structural Outline Grouping (`context-governor.js`)
- **Context Stripping**: Removes source-language branch asymmetry (`!isEnSource`); structure builder runs on parsed section items for any source language while preserving independent `textCn` and `textEn` projection channels.
- **Non-Externalizable**: Governor orchestration loop lives in `L2`.
- **Universal Invariant**: Identical document semantics expressed in language $L_1$ or $L_2$ MUST produce isomorphic hierarchical trees (same numbered parent groups and child nesting depths) without cross-language leakage.
- **>= 2 Orthogonal Scenarios**: (1) EN MSDS source -> EN & CN target deliverables, (2) CN MSDS source -> EN & CN target deliverables.

### Proof D4: Config-Driven Missing Local-Name Slot Synthesis (`local-slot-synthesizer.js`)
- **Context Stripping**: Reads regex triggers (`localNameAnchorPattern`, `afterAnchorPatterns`, `fallbackCategoryPatterns`) and target template slot anchors purely from L1 `policy` & template AST. Zero `中文名称` / `PA-4300F` / `丙烯酸` literals in L2.
- **Non-Externalizable**: Structural slot synthesis prior to preset entity binding resolves a target-schema vs source-schema arity mismatch cleanly without polluting sibling fields.
- **Universal Invariant**: Whenever target schema requires an empty/populated localized-identity slot absent in source KV items and L1 policy declares a synthesis rule with `fallbackNames`, emit one isolated slot right after the configured anchor without overwriting unrelated slots.
- **>= 2 Orthogonal Scenarios**: (1) EN source (`Product name: X`, no local name) -> CN template requiring localized product name slot, (2) JP TDS source (`製品コード: Y`) -> Bilingual specification table requiring localized short name slot.

### Proof D5: Leading Intro `keepNext` Binding (`topology-pagination-primitives.js`)
- **Context Stripping**: Pure OOXML topology predicate checking `{rowIndex > 0, rowRole === 'EXPLANATION', colCount === 1, !isEmptyHeadingParagraph, nextRowExists}` — zero chemical literals.
- **Non-Externalizable**: OOXML `<w:keepNext/>` property injection belongs to `L2` pagination primitives.
- **Universal Invariant**: A table header + short introductory disclaimer MUST stay bound to at least the first row of its structured payload so pagination never leaves an orphan intro alone at page bottom.
- **>= 2 Orthogonal Scenarios**: (1) Toxicology summary disclaimer before LD50 table/narrative, (2) Waste disposal disclaimer before container disposal rows.

### Proof D6: Bilingual `inline_kv_split`, Border Forwarding, Header Space & Anti-Fabrication Gate
- **Context Stripping**: `inline_kv_split` consumes rule regexes from L1 pack and populates whichever language channel (`labelCn/valueCn`, `labelEn/valueEn`) matches `sourceLanguage` + reverse/forward TM; `enforceTableStandardBorders` consumes injected `standardInsideBorders` config; `msds-source-semantic-adapter.js` fixes strict `${secNum}. ${titlePart}` punctuation spacing; `verifyAgentContext2Submission` checks claim tokens against structured `userRulings[]` provenance.

## 3. Pre-Edit Q3 `if` Check & Bidirectional Counter-Examples (FP / FN)

| Target File | Exact Branch / Condition | Q3 Pass? | False-Positive (FP) Probe & Guard | False-Negative (FN) Probe & Guard |
| --- | --- | --- | --- | --- |
| `topology-classification-schema.js` | `if (roleKey === 'VALUE_LINE' && !directProto)` scale with `Math.max(Number.isFinite(hierarchyLevel) ? hierarchyLevel : 1, 1)` (when `isOutlineContext`) | Yes (structural geometry depth rule; no domain strings; cannot be flat L1 table because baseAnchor shifts per template) | **FP**: Unnested flat paragraph (`hierarchyLevel === 0` / non-outline kv cell) getting over-indented. **Guard**: When `hierarchyLevel === 0` or `!hasSeqParent && !hierarchyLevel`, preserve `tierB` / `baseAnchor + safeStepDxa`. | **FN**: Level 3 or 4 wrapped child bullet collapsing onto level 2 (`baseAnchor + 2*step`). **Guard**: Use `lvl = Math.max(hierarchyLevel, 2)` inside outline depth >= 2 so lvl 2=`base+2*step`, lvl 3=`base+3*step` (bounded <= maxIndent). |
| `context-universal-governor.js` | Pre-parent duplicate stem pruning: `!hasSeenParent && matchedStemOfFirstParent` | Yes (tree normalization invariant) | **FP**: A genuinely informative first sentence containing one word from header (`This mixture is non-hazardous.`). **Guard**: Exact normalized header-stem equality (`norm(line) === norm(firstParentTitleStripped)`), never substring match! | **FN**: EN header followed by trailing `:` or minor casing (`Classification of the substance or mixture:`). **Guard**: Normalize punctuation/case on both stripped title stems before comparison. |
| `context-universal-governor.js` | `classifyOutlineHierarchy`: `if (!hasActiveParent && !isHeaderLine)` | Yes (tree root invariant) | **FP**: Legitimate depth-1 subheader without number when outline policy explicitly marks unnumbered root headers (`rootHeaders`). **Guard**: Check `isConfiguredHeader` first; only un-matched lines before first parent stay `hierarchyLevel: 0` (`VALUE_LINE` level 0 or `EXPLANATION`). | **FN**: A pre-parent line classified as `VALUE_LINE` `hierarchyLevel: 1` with left indent under invisible parent. **Guard**: Both `classifyOutlineHierarchy` AND `verifyAgentContext2Submission` reject/forbid `hierarchyLevel > 0` before any parent line. |
| `context-universal-governor.js` | `verifyAgentContext2Submission`: fabricated `"用户裁定"` check | Yes (provenance invariant) | **FP**: Agent citing explicit `userRulings: [{ id, ruling, source }]` approved by user. **Guard**: Check non-empty structured `userRulings` array matching topic/key before passing. | **FN**: Agent writing `"用户已口头裁定按10%执行"` or `"user confirmed"` in free-text `note` with empty `userRulings`. **Guard**: Parameterized regex pattern covering claim variants triggers hard fail unless backed by `userRulings`. |
| `topology-pagination-primitives.js` | `bindLeadingIntroKeepNext`: leading 1-col `EXPLANATION` rows with text length <= L1 threshold (or default structural 2-line limit) before `i + 1 < rows.length` | Yes (pagination invariant) | **FP**: A multi-page 15-line full-width narrative `EXPLANATION` row getting glued via `keepNext` to next row and causing giant empty page gap! **Guard**: Require `rowRole === 'EXPLANATION'`, `colSpan === gridCols`, `!isEmptyHeadingParagraph`, and visual lines <= maxIntroLines (default 3) inside contiguous prefix immediately following `R0`. | **FN**: Section with empty spacer `R1` or `R1` 1-line intro paragraph losing `keepNext` at bottom of page. **Guard**: Bind from `R1` consecutively through short prefix rows (including empty spacer between `R0` and `R1` if any, or first non-empty short intro row) up to first data row. |
| `local-slot-synthesizer.js` | `if (policy.synthesizeLocalNameWhenMissing && missingTargetLocalSlot && hasAfterAnchor)` | Yes (template-slot arity invariant; all patterns passed via L1 `policy`) | **FP**: Target template does NOT have `localName` slot (e.g., EN template) or source already has a populated `localName` item. **Guard**: Must match an actual template label cell matching `policy.localNameAnchorPattern` AND find zero existing items matching `policy.localNameAnchorPattern`. | **FN**: Foreign source has only model code `1.1 Product name: PA-4300F` and category `Chemical category: ...`, targeting CN template expecting `中文名称：`. **Guard**: Insert isolated synthesized item right after `afterAnchorPatterns` using `preset.productNameCn` or `translatedCategory`, leaving `1.1` empty and category row untouched! |
| `ooxml-io.js` | `const targetBorders = options?.standardInsideBorders || DEFAULT_DOTTED` | Yes (protocol/geometry parameter forwarding) | **FP**: Standalone tests expecting default dotted grid. **Guard**: Fallback remains `'dotted'` when `options?.standardInsideBorders` is absent/null. | **FN**: Template specifies `insideH: 'none'` (Guocai) yet `saveSession` injects `dotted` borders everywhere, causing 600 audit warnings. **Guard**: Forward `session.topology?.geometryProfile?.standardInsideBorders` in `saveSession`. |

## 4. Concrete Examples (Positive / Heterogeneous / Counter-Example)
1. **Positive Example (EN SDS S2 -> EN & CN Guanzhi)**:
   - *Input*: `"Classification of the substance or mixture\n2.1 Classification of the substance or mixture\nNot a dangerous substance or mixture.\n2.2 GHS Label Elements...\nSignal word:\nWarning\nHazard statements:\nH317 May cause...\nPrecautionary statements:\nPrevention:\nP261 Avoid breathing dust/fume/gas/mist/vapours/spray.\n"`
   - *Decision*: Dedupe unnumbered line 0 matching `2.1` stem; keep `2.1`..`2.4` parents across EN source; map `Signal word:` (`SUB_LABEL`, L1 `indent=420+360=780`), `Warning` (`VALUE_LINE`, L2 `780+360` or `base+2*360`), `Prevention:` (`SUB_LABEL`, L2 `420+2*360=1140`), `P261 ...` (`VALUE_LINE`, L3 `420+3*360=1500`).
   - *Output*: Zero duplicate `Classification...` row; `2.1`, `2.2`, `2.3`, `2.4` strictly grouped; every nesting depth visibly indented right of its parent.
2. **Heterogeneous Example (Section 8 EN Glove Material Specs -> Guocai & Guanzhi)**:
   - *Input*: `"Fluorinated rubber – FKM: thickness ≥ 0.4 mm; breakthrough time ≥ 480 min"`
   - *Decision*: Bilingual `msds_s8_glove_inline_kv_split` splits into `{ rowRole: '2_COL_KV', labelEn: 'Fluorinated rubber – FKM', valueEn: 'thickness ≥ 0.4 mm; breakthrough time ≥ 480 min', labelCn: '氟化橡胶 – FKM', valueCn: '厚度 ≥ 0.4 毫米；穿透时间 ≥ 480 分钟' }`.
   - *Output*: Matched cleanly onto bold indented 2-column KV sub-rows on both templates; zero `LAYOUT_UNSPLIT_SEMICOLON_ENUM` warnings.
3. **Counter-Example / Boundary Guard**:
   - *Input*: Agent submits Context 2 JSON with `"note": "用户裁定法规按旧标准保留"` and `userRulings: []`, plus S2 line 0 `{ roleKey: 'VALUE_LINE', hierarchyLevel: 1, text: 'Some stray line' }` before parent `2.1`.
   - *Decision & Output*: `verifyAgentContext2Submission` rejects BOTH with `AGENT_FABRICATED_USER_RULING_BLOCKED` and `CONTEXT2_INVALID_HIERARCHY` — hard blocking Stage B progression.
