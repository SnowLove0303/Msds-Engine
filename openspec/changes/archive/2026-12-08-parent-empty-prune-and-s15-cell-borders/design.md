# Design: Promoted Parent Empty Placeholder Pruning & OOXML Cell-Level Border Resolution

## 1. L0–L4 Tri-Account & Class A–D Classification (Axiom 84 / 97)
| Artifact Category | Layer | Files | Responsibility |
| :--- | :--- | :--- | :--- |
| **Pluggable Schema / L1 Data** | `L1` | `web/src/packs/msds-chemical-domain-pack.json`, `web/data/user_config.db` | Add `"无具体说明"` / `"无补充说明"` / `"No specific instructions"` / `"No further details"` to L1 `emptyValueMarkers`; refresh cached `user_templates.topology_json` for all 4 templates. |
| **Engine Primitives (New & Cohesive L2)** | `L2` | `web/src/outline-parity-primitives.js`, `web/src/topology-border-primitives.js` (new) | Pure `prunePromotedParentEmptyValues` (consumes external L1 `emptyValueMarkers`, zero wordlists); pure `resolveEffectiveTableInsideBorders`, `classifySingleColTableStructure`, and `hasBorderlessOutlineOverride` (pure OOXML geometry, zero section numbers/brands). |
| **Thin Integration Glue (<= 10 lines/site)** | `L2/L3` | `web/src/context-universal-governor.js`, `web/src/context-governor.js`, `web/src/template-topology-recognizer.js`, `web/src/template-editor.js`, `web/src/universal-mechanical-audit.js`, `web/scripts/lint_code_invariants.mjs` | Wire injected L1 `emptyValueMarkers` into outline normalization/bucket emit; wire `topology-border-primitives.js` into recognizer, saveSession, and border conformance check; invalidate stale pre-resolution `topology_json` caches; register new L2 module in `PURE_MODULES`. |
| **Sample Fixtures** | `L1` Test Corpus | `web/tests/test_universal_outline_s1_s8_parity.mjs`, `web/tests/test_zero_hardcoding_e2e.mjs` | Blind non-MSDS and MSDS FP/FN tests validating both primitives independently of `PA-3395`. |

- **Class A–D Triage**: Strictly **Class D (universal engine defects) + L1 catalog enrichment** (`emptyValueMarkers`):
  - Zero business literals, zero product/company names, zero fixed section numbers (`2`, `15`, `16`), and zero surface heuristics inside `L2`.
  - No monolith stacking (`AGENTS.md` §4): pure algorithms reside in `outline-parity-primitives.js` and new `topology-border-primitives.js`, while `context-governor.js`, `template-editor.js`, and `universal-mechanical-audit.js` only issue compact delegation calls.
- **Blind Schema-Swap Acceptance**: Deleting `PA-3395` completely and running (1) an orthogonal non-MSDS 6-section English BOM outline (`4.2 Safety: No further details` + indented children) and (2) an arbitrary template storing `tcBorders: dotted` under `tblBorders: none` for a 1-col checklist table passes with `git diff == 0` in `L2`.

---

## 2. Axiom 85 4-Dimensional Universality Proof, Examples & Q3 `if` / FP-FN Audit

### Fix A (`[ISSUE-43]`): Conditional Suppression of Promoted Parent Empty Placeholder Values (`prunePromotedParentEmptyValues`)
1. **Context Stripping**: Does NOT hardcode `Section 2`, `"标签要素"`, `"无"`, or `"None"`. Consumes injected L1 `emptyValueMarkers[]` and detects parent-child outline scope purely by hierarchy markers (`^\d+\.\d+` sequence, parent group flag, unvalued hanging colon vs child `SUB_LABEL` / non-empty `VALUE_LINE`).
2. **Non-Externalizable**: Pruning depends on structural sibling lookahead between parent grouping (`emitBucket` / `normalizeOutlineLines`) and outline classification; L1 regex packs cannot distinguish a childless parent (`2.5 其他危险：无`) from a child-owning promoted parent (`2.2 标签要素：无` + sub-elements).
3. **Universal Invariant**: A promoted parent heading owning substantive child items MUST NOT emit an empty-placeholder scalar summary (`L1 emptyValueMarkers`) directly alongside its substantive children, whereas a childless parent or a leaf `SUB_LABEL` row (`危险象形标记: 无`) MUST retain its value.
4. **>=2 Orthogonal Scenarios**:
   - **Positive Example (`PA-3395` S2 CN/EN)**: `["2.2 标签要素：无", "危险象形标记: 无", "警告词: 警告"]` (or pre-split `["2.2 标签要素", "无", "危险象形标记: 无", "警告词: 警告"]`) -> outputs `["2.2 标签要素", "危险象形标记: 无", "警告词: 警告"]` (EN: `"2.2 Label elements"` without `"None"`, retaining `"Hazard pictogram: None"` & `"Signal word: Warning"`).
   - **Orthogonal Heterogeneous Example (Non-S2 / EN Section 4)**: `["4.2 Ingestion: No specific instructions", "Action: Do not induce vomiting."]` -> suppresses `"No specific instructions"` on `4.2 Ingestion:` leaving bare parent heading `"4.2 Ingestion"` above `"Action: Do not induce vomiting."`.
   - **Boundary / Counter-Example (FP Probes)**:
     - Childless parent `["2.5 其他危险：无", "2.6 附加：x"]` or EOF `["2.5 其他危险", "无"]` -> retains `"无"` (`hasSubstantiveChild === false`).
     - Leaf key-value `["2.2 标签要素", "危险象形标记: 无", "健康危害: 无"]` -> retains both leaf `"无"` values!
     - Substantive inline summary `["2.2 标签要素：GHS07", "警告词: 警告"]` -> retains `"GHS07"`.
- **Q3 `if` Check**:
  - `if (!Array.isArray(emptyValueMarkers) || emptyValueMarkers.length === 0) return list;` -> structural L1-driven opt-in (`L2` holds zero placeholder literals; without L1 catalog it cleanly no-ops).
  - `if (hasSubstantiveChildWithinParentScope && emptySet.has(normVal(inlineVal)))` -> invariant structural guard; passes all 3 FP/FN probes above.

### Fix B (`[ISSUE-44]`): OOXML Cell-Seam Border Resolution & Bordered 1-Col Table Separation (`topology-border-primitives.js`)
1. **Context Stripping**: Never checks `sectionNumber === 15`, `"法规"`, `"冠志"`, or `"国彩"`. Evaluates OOXML `<w:tblBorders>` vs interior body-row `<w:tcBorders>` purely from DOM/parsed cell border topology (`rIdx >= 1`, interior horizontal/vertical seams) and body-row geometry (`bodyRows.length`, `cellsCount`, indented outline structure).
2. **Non-Externalizable**: Resolving OOXML cell-level border overrides against table-level defaults and electing document-wide `standardInsideBorders` is core L2 topology extraction & border emission logic.
3. **Universal Invariant**: Effective inner gridlines equal explicit table `<w:tblBorders>` when non-none, or else the modal non-none `<w:tcBorders>` present on interior body seams; single-column tables with explicit interior horizontal dividers (`bodyRows.length >= 2`, non-none `insideH`, non-outline-hierarchy rows) classify as bordered `FULL_WIDTH_EXPLANATION` rather than borderless `FULL_WIDTH_OUTLINE`, so `saveSession` preserves their horizontal inner dividers instead of overwriting them with `'none'`.
4. **>=2 Orthogonal Scenarios**:
   - **Positive Example (Guanzhi CN T15 & Guocai T01–T15)**: Formal Word/WPS templates with `<w:tblBorders insideH="none" insideV="none">` and body `<w:tcBorders top="dotted" bottom="dotted"/>` -> `tpl_guocai_*` elects `standardInsideBorders = { insideH: 'dotted', insideV: 'dotted' }`; Section 15 resolves `insideH = 'dotted'`, `layoutType = 'FULL_WIDTH_EXPLANATION'`, and all 4 deliverables render dotted horizontal row dividers in Section 15 (and all dotted grids in Guocai T01–T15).
   - **Orthogonal Heterogeneous Example (Arbitrary 1-Col Bordered Checklist vs Borderless 1-Row Outline)**: A 6-section EN document with `T4` (1-col 1-row borderless outline -> stays `FULL_WIDTH_OUTLINE`, preserves `borderlessInnerCols: true`) and `T5` (1-col 4-row checklist with cell `dotted` seams and `tblBorders insideH="none"` -> becomes `FULL_WIDTH_EXPLANATION`, preserves `dotted` dividers).
   - **Boundary / Counter-Example (FP Guard on `PA-4821A` / Borderless Outline)**: Truly borderless multi-block outline tables (where both `tblBorders.insideH` and interior body `tcBorders` are `'none'`/`nil`/absent, such as Section 2 outline blocks) remain `insideH: 'none'` and `layoutType: 'FULL_WIDTH_OUTLINE'` (still rejecting unintended `'dotted'` borders in `test_universal_outline_s1_s8_parity` #9b).
- **Q3 `if` Check**:
  - `if (!isExplicitNonNone(tblInsideH) && cellSeamInsideH) effectiveBorders.insideH = cellSeamInsideH;` -> direct implementation of WordprocessingML (L0) table-vs-cell border cascade invariant.
  - `if (hasMultiRowSingleColBody && isExplicitNonNone(effectiveBorders.insideH?.val) && !hasIndentedOutlineBlocks) layoutType = 'FULL_WIDTH_EXPLANATION';` -> purely structural geometry predicate; holds identically if Section 15 and all MSDS files are deleted.

---

## 3. Agent-Proxy Equivalence Contract & Stale Cache Refresh (Axiom 89)
- Include `geometryProfile.borderResolutionVersion = 1` in recognized topology metadata and check `userTopo.geometryProfile?.borderResolutionVersion >= 1` inside `createWorkSession` so any legacy cached `topology_json` in `user_config.db` automatically re-recognizes from `docx_blob`.
- Re-pack `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`, rebuild Docker (`http://127.0.0.1:5173/api/version`), execute `PA-3395` Stage A -> Context 2 verify (`2.2 标签要素` without orphan `无`/`None`) -> Stage B (all 8 deliverables, all 4 S15 dotted borders, Guocai all 15 dotted tables) -> three-task audit reports + `--verifyAuditReports` -> visual PNG check of all CN & EN PDFs -> overwrite all 8 `PA-3395` MSDS deliverables in archival directories (keeping 13 `*tds*` untouched).
