# Proposal: Universal Outline Hierarchy, S1 Slot Synthesis, S8 Bilingual KV Split, S11 KeepNext & Audit Parity

## 1. Change Identity
- **Change ID**: `2026-12-08-universal-outline-s1-s8-and-audit-parity`
- **Tracked Ledger Issues**: `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md` `[ISSUE-28]` .. `[ISSUE-36]` (all 9 items from post-audit inspection of `PA-4300F` CN/EN × Guanzhi/Guocai deliverables).
- **Status**: Gate 2 OpenSpec Proposal (`Ps-openspec` Step 2)

## 2. Problem Summary & Scope
Inspection of regenerated `PA-4300F` DOCX deliverables (CN/EN × Guanzhi/Guocai) uncovered 9 interconnected systemic defects across L1 policies, L2 topology/editor/context primitives, and L2 mechanical audit parity:
1. **`[ISSUE-28]` Missing local product name row (`中文名称：`)**: When foreign-language sources omit a local-language product name row, CN templates requiring `中文名称：` lose that row while prior `cnProductNamePolicy` misconfigured `化学品分类` as a Chinese name pattern, contaminating category values with model code `PA-4300F`.
2. **`[ISSUE-29]` Duplicate Section 2 classification line & orphan child indent**: Unnumbered pre-parent lines matching a subsequent `2.1` section stem were not deduplicated across EN/ZH, and `classifyOutlineHierarchy` emitted `VALUE_LINE` (`hierarchyLevel >= 1`) prior to any active parent.
3. **`[ISSUE-30]` Section 2 multi-level outline collapse, EN bypass, inline drawing shift & wrapped-line fragments**:
   - `context-governor.js` bypassed `section2OutlinePolicy` & `labelMappings` grouping whenever `isEnSource === true`, collapsing EN `2.1–2.4` structure into `2.2` and causing P1→P2 splits.
   - `topology-classification-schema.js` collapsed `VALUE_LINE` (`hierarchyLevel >= 3`) to `baseAnchor + 2 * safeStepDxa`, colliding with depth-2 items (`Prevention:`), and `universal-editor-primitives.js` shifted inline outline drawings to `indentStepDxa` without adding `tierA`.
   - Soft-wrapped source fragments (`of the\nworkplace.`) were left un-stitched, and L1 `ugp_global_msds_standard.parentTitlesEn["2.4 防范说明"]` carried an inconsistent trailing `:`.
4. **`[ISSUE-31]` Section 8 bilingual inline KV split bypass**: `msds_s8_glove_inline_kv_split` only matched Chinese glove materials (`氟化橡胶|丁基橡胶|丁腈橡胶`), causing EN equivalents (`Fluorinated rubber – FKM:`, `Butyl rubber – IIR:`, `Nitrile butadiene rubber – NBR:`) to stay unsplit full-width paragraphs with semicolon-enum warnings.
5. **`[ISSUE-32]` Section 11/13 leading short intro orphan pagination**: Leading short intro `EXPLANATION` rows (`R1`) lacked `<w:keepNext/>`, leaving heading + 1-line intro stranded at page bottom.
6. **`[ISSUE-33]` EN header missing dot space & Chinglish / unit typography gaps**: `msds-source-semantic-adapter.js` concatenated `${secNum}.${titlePart}` without space; `context-governor.js` did not wire L1 `unitFormattingRules` into `sanitizeDegreeAndPunctuation`; EN synonym/TM rules lacked canonical mappings (`Misuse -> Ingestion`, `LINA -> LLNA`, `PH value -> pH`, `EC Directive 2006/121/EG`, `anion -> Anionic`, `° C`, `(e. g. ...)`).
7. **`[ISSUE-34]` Editor-vs-Auditor false contradictions (`603` warnings)**: `saveSession` called `enforceTableStandardBorders` without template `standardInsideBorders`, overwriting Guocai `none/nil` borders; `universal-mechanical-audit.js` lacked multi-depth `outlineLevels` indent tolerance (`>= 3`) and per-role/section `rowHeightDxa` precedence.
8. **`[ISSUE-35]` Repealed regulation & cross-document factual anomaly advisory**: Repealed regulations (`Decree No. 344`, `GB 20576-20598`, `GB 16483-2008`, `GB 13690-2009`) and cross-section/TDS inconsistencies must trigger explicit Context 2 advisories without violating `INV-ZERO-EXOGENOUS`.
9. **`[ISSUE-36]` Anti-fabricated `"用户裁定"` governance gate**: `verifyAgentContext2Submission` must reject Context 2 notes claiming `"用户裁定"` / `"user ruled"` when `userRulings[]` lacks backing attribution.

## 3. Dual-List Authorization (`Ps-openspec` Gate 2)

### A. Proposed Changes & Causal Roles
| Layer | Artifact | Causal Role (`[ISSUE-xx]`) |
| --- | --- | --- |
| L1 Schema/DB | `web/src/packs/msds-chemical-domain-pack.json` | `[ISSUE-29,31,33,35]` Bilingualize `msds_s2_outline_sanitize_and_normalize`, `msds_s8_glove_inline_kv_split`, enrich `anchorSynonyms`, `unitFormattingRules`, repealed-regulation advisory patterns |
| L1 Config DB | `web/data/user_config.db` + `web/src/user-config-db.js` | `[ISSUE-28,30,33]` Clean `cnProductNamePolicy`, fix `parentTitlesEn["2.4 防范说明"]`, add EN terminology TM/label mappings |
| L2 New Cohesive | `web/src/local-slot-synthesizer.js`, `web/src/outline-parity-primitives.js` | `[ISSUE-28,29,30,35,36]` Config-driven missing local-name slot synthesis (`cnProductNamePolicy`) without touching `化学品分类`, plus pure outline dedupe/stitch/ruling primitives |
| L2 Schema | `web/src/topology-classification-schema.js` | `[ISSUE-30]` Scale `VALUE_LINE` / `SEQUENCED_LABEL` indents dynamically across `hierarchyLevel >= 1` (`step * level`) |
| L2 Pagination | `web/src/topology-pagination-primitives.js` | `[ISSUE-32]` Add pure `bindLeadingIntroKeepNext(record, options)` helper |
| L2 Context | `web/src/context-universal-governor.js` | `[ISSUE-29,30,31,35,36]` Bilingual pre-parent stem dedupe, soft-wrap stitching, orphan-child `hasSeenParent` guard, symmetric bilingual `inline_kv_split`, advisory warnings, anti-fabricated `"用户裁定"` gate |
| L2 Context | `web/src/context-governor.js` | `[ISSUE-30,33]` Remove `!isEnSource` bypass for structural `section2OutlinePolicy` & `labelMappings` grouping; wire L1 `unitFormattingRules` into `sanitizeDegreeAndPunctuation` |
| L2 Matcher | `web/src/topology-matcher.js` | `[ISSUE-28]` 3-line delegation to `synthesizeMissingLocalNameSlot` under `cnProductNamePolicy` |
| L2 Primitives | `web/src/universal-editor-primitives.js` | `[ISSUE-30]` Align outline `<w:drawing>` indent with `tierA + stepDxa` (or active role base) |
| L2 Adapter | `web/src/msds-source-semantic-adapter.js` | `[ISSUE-33]` Insert normalized space `${secNum}. ${titlePart}` on parsed section headers |
| L2 Thin Fixes | `web/src/template-editor.js`, `web/src/ooxml-io.js` | `[ISSUE-32,34]` Pass `standardInsideBorders` to `enforceTableStandardBorders`; delegate to `bindLeadingIntroKeepNext` (<= 6 lines in monoliths) |
| L2 Audit | `web/src/universal-mechanical-audit.js` | `[ISSUE-34,35]` Accept `standardInsideBorders`, multi-depth `outlineLevels` indents, per-role/section `rowHeightDxa`, and outline `vAlign='top'` |
| Verification | `web/tests/test_universal_outline_s1_s8_parity.mjs` | `[ISSUE-28..36]` Multi-domain & positive/negative regression suite |

### B. Commitments to Preserve Existing Behavior
1. Zero changes to the 4 formal `.docx` binary blobs stored in `user_templates` (`Guanzhi` & `Guocai` CN/EN master templates remain SSOT bit-for-bit).
2. Zero violations of `INV-ZERO-EXOGENOUS`: chemical CAS numbers, GHS codes, toxicological LD50/LC50 numbers, physical values, and source regulation identifiers are conserved strictly unless backed by an authenticated `userRulings[]` entry.
3. No monolith stacking: `template-editor.js`, `ooxml-io.js`, `universal-mechanical-audit.js`, and `production-orchestrator.js` do NOT receive domain parsing logic or ad-hoc heuristics; cohesive algorithms live in dedicated focused L2 modules or L1 configs.
4. Backward-compatible defaults: standalone callers of `enforceTableStandardBorders(record)` without options preserve `dotted` fallback; existing Chinese MSDS pipelines (`PA-4821A`, `PU-202B`, etc.) keep 100% pass parity.
