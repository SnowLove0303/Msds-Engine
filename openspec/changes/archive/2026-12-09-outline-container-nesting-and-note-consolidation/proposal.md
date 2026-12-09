# Change: Outline Container Nesting, L1 Block Consolidation & Note Hierarchy Alignment (`2026-12-09`)

## Why

In MSDS Section 2 (`2.1`) and analogous multi-attribute container outlines (such as supplier component disclosures migrated from Section 3), current outline normalization and hierarchy classification fail when a hanging container label (`请注意以下物质：`) contains **both** a primary substance/threshold description line **and** a nested sub-header (`GHS分类：`) followed by enumerated values (`依然液体3 H226` .. `H335`):

1. **`[ISSUE-01]` Premature Single-Value Container Folding & Sibling Flattening**: `normalizeOutlineLines` folds `请注意以下物质：` with its immediate description line (`N,N-二甲基乙醇胺...`), destroying the parent container, and `classifyOutlineHierarchy` resets `lastWasHangingGroup` after a `VALUE_LINE`, trapping a subsequent declared child group header (`GHS分类：`) at `L1` instead of `L2`.
2. **`[ISSUE-02]` Out-of-Order Threshold Clause Trapped Under `GHS分类:`**: Source documents list `特定阈值浓度≥5%` after `GHS分类：...`, which attaches it into `GHS分类:`'s `L2` list as if it were a GHS hazard category instead of combining it with the substance description inside `请注意以下物质：` before `GHS分类:`.
3. **`[ISSUE-03]` Redundant Trailing Line Loss vs Intentional Dedup Scope**: `context-governor.js` previously removed duplicate trailing lines arbitrarily via `effectiveS2Lines.includes(x)`, whereas deduplication should operate deterministically inside an L1-configured container block after consolidating the threshold clause onto the substance description so identical redundant items (trailing second `特异性靶器官系统毒性（一次接触）3 H335`) never duplicate once `GHS分类：` sits at the end of the block.
4. **`[ISSUE-04]` Multi-Level (`L1 -> L2(desc) + L2(subGroup) -> L3(items)`) Continuity & Cross-Section Sibling Popping**: Both CN and EN templates (and arbitrary non-MSDS domains) must preserve sibling separation when an unnested `L1` header follows an `L3` block (`2.2 标签要素` / `2.4 事故响应：`), and re-produced `PA-3395` deliverables must satisfy all grounding, topology, visual PNG, and `--verifyAuditReports` gates.

## Problem Ledger (1:1 Atomic Issues)

| Issue ID | Observed Symptom (`PA-3395`) | Root Cause (`Origin Producer -> Sink`) | Acceptance Criterion |
| :--- | :--- | :--- | :--- |
| `[ISSUE-01]` | `请注意以下物质:` collapsed into leaf `L1`; `GHS分类:` promoted alongside it as `L1` | `context-governor.js:1224` omits `parentGroup` stems from `preserveHangingLabelPattern` & drops child `VALUE_LINE`s onto stale `sourceParentGroup`; `classifyOutlineHierarchy` lacks L1-injected `nestedGroupChildren` promotion after `VALUE_LINE` | `请注意以下物质：` (`L1`) -> description (`L2`) + `GHS分类：` (`L2`) -> 5 hazards (`L3`) |
| `[ISSUE-02]` | `特定阈值浓度≥5%` placed under `GHS分类:` as item #6 | No generic L1-driven block consolidation operator merges declared threshold/modifier clauses (`appendToDescPatterns`) onto the primary substance description before `GHS分类：` | `N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于2.0%，特定阈值浓度≥5%；` (`L2`) precedes `GHS分类：` |
| `[ISSUE-03]` | Duplicate `特异性靶器官系统毒性（一次接触）3 H335` risk if unfiltered across blocks | Deduplication was accidental array membership in `context-governor.js:1040` instead of declarative block-scoped `dedupeTrailingWithinBlock` | Zero duplicate lines inside container block; `GHS分类：` retains all 5 unique hazards cleanly |
| `[ISSUE-04]` | Need end-to-end parity for CN/EN templates, sibling popping, non-MSDS blind swap, and `PA-3395` re-production | `context2` & Stage A/B must align with `L1` `user_label_mappings` + `noteConsolidationRules` without touching DOCX writers | `PA-3395` 8 deliverables re-produced & archived cleanly; `L2` blind non-MSDS pass |

## What Changes

- **Pure L2 Primitives (`web/src/outline-parity-primitives.js`)**: Add zero-hardcoding `consolidateOutlineNoteBlocks(lines, rules)` and `buildOutlineGroupHierarchyHints(labelMappings, consolidationRules)` (extracting pure algorithms cleanly out of monoliths).
- **L2 Hierarchy & Stage A Wiring (`web/src/context-universal-governor.js`, `web/src/context-governor.js`)**:
  - Extend `classifyOutlineHierarchy` with optional generic `options.nestedGroupParents` stack lookup so a declared child `GROUP_HEADER` (`L2`) following a parent container's `VALUE_LINE` (`L2`) nests under its active parent and pushes values to `L3`, while non-child sibling headers cleanly pop back to `L1`.
  - Wire `consolidateOutlineNoteBlocks`, `parentGroup` preservation in `preserveHangingLabelPattern`, and `activeTopGroup` propagation in `context-governor.js` (keeping writer modules `template-editor.js`, `ooxml-io.js`, `universal-editor-primitives.js`, `topology-matcher.js` at `git diff == 0`).
- **L1 Policies, Seeded Label Mappings & TM (`web/src/packs/msds-chemical-domain-pack.json`, `web/src/user-config-db.js`, `web/data/user_config.db`)**:
  - Add declarative `noteConsolidationRules` for `"请注意以下物质"` / `"Please note the following substance"` (merging `特定阈值浓度...` onto DMEA salt clause with `，...；` prior to `GHS分类：`, and suppressing duplicate trailing lines).
  - Seed `ulm_s2_note_substance` (`请注意以下物质：` under `2.1`, `L1`) and `ulm_s2_ghs_classification` (`GHS分类：` under `请注意以下物质：`, `L2`) in `user_label_mappings` + EN TM parity.
- **Verification & `PA-3395` Deliverable Refresh**:
  - Add unit, negative FP/FN, and non-MSDS blind domain tests (`Electronics RoHS Notice` & `2.4 Sibling Pop`); run `npm run test:regression --prefix web`, `test_zero_hardcoding_e2e.mjs`, independent `pro` `/ortho-audit`, `Kit v3.0` + Docker rebuild, and re-produce/audit/archive `PA-3395` 8 MSDS deliverables (keeping existing `*tds*` & historical `PA-4821A` untouched).
