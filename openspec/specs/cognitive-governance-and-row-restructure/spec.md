# cognitive-governance-and-row-restructure Specification

## Purpose
Define L1-driven generic compound sibling label and multi-KV structural detection, punctuation-invariant structural skeleton digest anti-bypass verification, and the universal row-section Agent restructure channel.
## Requirements

### Requirement: Generic L1-Driven Compound Sibling Label & Multi-KV Structural Detection
`web/src/context-universal-governor.js` **SHALL** distinguish formatting-only punctuation warnings from structural chaos warnings using pure structural and L1-injected signals (zero business literals):
1. `detectPunctuationMixedIssues(text)` **SHALL** emit `COMPOUND_MULTI_KV_LINE` (structural) when a single line contains two or more distinct `label: value` boundaries (excluding URLs, numeric ratios like `1:10`, and time stamps), separate from single-colon `PUNCTUATION_MIXED_COLON` (formatting);
2. `detectCompoundRegisteredLabels(text, labelMappings)` **SHALL** emit `COMPOUND_SIBLING_LABELS_UNSPLIT` (structural) when a single node contains two or more distinct enabled `user_label_mappings` entries (matching `sourceLabel` or `aliases` scoped to the current section or global);
3. `buildMechanicalClassificationProposal(node, l1Context)` **SHALL** flag both `COMPOUND_MULTI_KV_LINE` and `COMPOUND_SIBLING_LABELS_UNSPLIT` as structural `conflictFlags` (elevated to `RED_WARNING` in Stage A).

#### Scenario: Two distinct L1 sibling labels fused without colons
- **WHEN** a node contains two distinct registered L1 `user_label_mappings` labels on the same line (e.g., `LabelA LabelB Value1`)
- **THEN** Stage A emits a `RED_WARNING` with code `COMPOUND_SIBLING_LABELS_UNSPLIT` without hardcoding any business term in L2.

#### Scenario: Single-line multi-KV jammed text vs single clean KV line
- **WHEN** a line contains multiple jammed `K: V` segments (e.g., `K1: V1 K2: V2`)
- **THEN** `detectPunctuationMixedIssues` emits `COMPOUND_MULTI_KV_LINE` (structural `RED_WARNING`);
- **WHEN** a line contains only one `K: V` with an ASCII colon (e.g., `K1: V1`)
- **THEN** it emits only `PUNCTUATION_MIXED_COLON` (formatting `REVIEW`), preventing false-positive structural blocks.

### Requirement: Punctuation-Invariant Structural Skeleton Digest Anti-Bypass Gate
`web/src/context-universal-governor.js` **SHALL** provide `computeStructuralSkeletonDigest(sections, unifiedNodes)` which normalizes colon/semicolon/parenthesis/whitespace variants before hashing node counts, roles, hierarchy levels, split labels/values, and grid placement. `verifyAgentContext2Submission` **SHALL** reject submissions where a section has structural `RED_WARNING`s (`COMPOUND_MULTI_KV_LINE`, `COMPOUND_SIBLING_LABELS_UNSPLIT`, `SEQUENCE_GAP_DETECTED`, `MIGRATED_NOTE_UNPLACED`) and `curSkeletonDigest === origSkeletonDigest` unless every structural warning carries an explicit non-empty `structuralAuditResolution` justification.

#### Scenario: Agent attempts colon-only bypass on structural RED_WARNING section
- **WHEN** a section carries structural `RED_WARNING`s and the Agent only converts `:` to `：` without restructuring nodes or providing explicit per-warning `structuralAuditResolution`
- **THEN** `verifyAgentContext2Submission` fails with error code `CONTEXT2_RED_WARNING_PUNCTUATION_ONLY_BYPASS`.

#### Scenario: Agent restructures chaotic multi-row section into clean structured rows
- **WHEN** the Agent splits, merges, or reorganizes nodes in a `RED_WARNING` section (changing node count, roles, or split structure)
- **THEN** `curSkeletonDigest !== origSkeletonDigest` and the structural anti-bypass check passes.

### Requirement: Universal Row-Section Agent Restructure Channel
`web/src/production-orchestrator.js` **SHALL** support full structural replacement of non-`FULL_WIDTH_STRUCTURED` section items when the Agent submits restructured `unifiedNodes[s]` (indicated by explicit `restructuredByAgent: true` on the section or node count / structural text divergence from the mechanical baseline):
1. Preserve the section's `SECTION_HEADER` row (row 0) if omitted from `unifiedNodes[s]`, or accept an explicit `SECTION_HEADER` node;
2. Materialize each submitted node into a canonical `ctx2Structured.sections[s].items` entry supporting `2_COL_KV` (`labelCn`, `valueCn`, `labelEn`, `valueEn`, multiline `\n` values preserved), `1_COL_MERGED` (`EXPLANATION`, `SEQ_LABEL`, `SUB_LABEL`, `REGULATION_ITEM`), and `MULTI_COL_TABLE` (`cellsCn`, `cellsEn`);
3. Automatically resolve missing English translations (`labelEn`, `valueEn`, `textEn`) via `resolveTranslationWithPriority` against runtime `translations.json`, L1 `user_translation_memory`, and domain pack;
4. Re-validate `ctx2Structured.validation` (bilingual zero-CJK check and numeric/CAS fingerprint conservation) against the restructured section items so no source facts or translations are silently dropped.

#### Scenario: Multi-substance Section 11 restructured from 111 raw rows into unified-endpoint 2-col KV rows
- **WHEN** an Agent submits `unifiedNodes['11']` restructured into a preamble row, `11.1` parent header, and 2-column unified-endpoint KV rows whose values list multiple substances separated by `\n`
- **THEN** `production-orchestrator.js` replaces `ctx2Structured.sections['11'].items` with the restructured items, resolves all EN labels and multiline values via `translations.json` / L1 TM, enforces numeric/CAS conservation, and compiles clean 2-column rows with explicit line breaks into all CN/EN DOCX and PDF deliverables.

#### Scenario: Unmodified tabular section preserves existing behavior
- **WHEN** a non-`FULL_WIDTH_STRUCTURED` section (e.g., `PU-218A` S1/S3/S9/S11) is confirmed by the Agent without structural row replacement
- **THEN** `production-orchestrator.js` preserves the existing in-place role/hierarchy/bold sync path with zero behavioral regression.
