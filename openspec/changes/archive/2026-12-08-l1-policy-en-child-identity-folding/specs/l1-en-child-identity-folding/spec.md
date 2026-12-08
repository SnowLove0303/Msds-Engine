# l1-en-child-identity-folding Specification

## Purpose
Define L1-governed unmatched subordinate identity folding and value composition into parent sequenced slots when the target template omits the subordinate slot, preserving CN/EN Section 1 parity (`INV-S1-01` / `INV-S1-02`), preventing duplicate or placeholder pollution, and keeping L2 pure and domain-agnostic.

## ADDED Requirements

### Requirement: L1-Driven Unmatched Child Identity Folding & Value Precedence (`[ISSUE-01]`)
`foldUnmatchedChildItems` MUST evaluate L1-configured `unmatchedChildFoldRules` alongside `foldEmptySeqParentWithUnmatchedChild` using only external anchor/value regex patterns and target template row geometry, yielding whenever the target template defines a matching child slot or when `EXPLANATION` / `REGULATION_ITEM` / `1_COL_MERGED` constraints apply, and applying deterministic merge precedence without duplicating model tokens or merging empty placeholders.

#### Scenario: EN MSDS source with bare model code in 1.1 folds Product Chinese name into 1.1 Product name
- **WHEN** a source provides `1.1 Product name: PA-3395` (`seq: "1.1"`) followed within the same parent block by unsequenced `Product Chinese name: Hydroxy acrylic dispersion`, targeting an EN formal template (`tpl_guanzhi_en_formal` or `tpl_guocai_en_formal`) that has a `1.1 Product name` slot and no matching `Product Chinese name` slot under `ugp_lang_en_standard`
- **THEN** `foldUnmatchedChildItems` folds `Product Chinese name` into the `1.1 Product name` target channel (`valueEn = "Hydroxy acrylic dispersion PA-3395"`) and omits the subordinate `Product Chinese name` item
- **AND** subsequent `Chemical category: Acrylic polymer dispersion` remains a separate row and EN Section 1 matches the 9-row formal template cleanly.

#### Scenario: Child value already containing parent model code avoids double-appending
- **WHEN** `1.1 Product name:` contains `"PA-3395"` and `Product Chinese name:` contains `"Hydroxy acrylic dispersion PA-3395"`
- **THEN** `dedupeContainedToken` detects containment and sets `1.1 Product name:` to `"Hydroxy acrylic dispersion PA-3395"` without producing `"PA-3395 PA-3395"`.

#### Scenario: Empty placeholder child is suppressed cleanly without polluting parent value
- **WHEN** `1.1 Product name:` contains `"PA-3395"` and unmatched `Product Chinese name:` contains `"None"` / `"无"` / `"-"` matching L1 `emptyValuePatterns`
- **THEN** the engine preserves `"PA-3395"` in `1.1 Product name:` (neither `"None PA-3395"` nor `"PA-3395 None"`) and suppresses the empty unmatched child row.

#### Scenario: Target template containing explicit subordinate slot yields without folding
- **WHEN** the target template explicitly defines a row matching the child anchor via normalized anchor equality or `childAnchorPatterns` (such as CN formal templates defining `中文名称：`, or custom templates defining `Chinese name:`)
- **THEN** `foldUnmatchedChildItems` yields without folding, keeping `1.1` (`""` per `INV-S1-01` in CN) and the subordinate row independent.

#### Scenario: Full descriptive parent name and `[FIX-02]` EXPLANATION rows remain protected
- **WHEN** parent `1.1` already holds a fuller multi-word description not matching `replaceableParentValuePatterns` (e.g., `"Hydroxy acrylic dispersion PA-3395"` or custom multi-word name) or when an unsequenced row has role `EXPLANATION` / `REGULATION_ITEM` / `1_COL_MERGED` (e.g., `11.1` followed by `EXPLANATION`)
- **THEN** fuller parent text is never truncated or overwritten, and `EXPLANATION` / `REGULATION_ITEM` / `1_COL_MERGED` rows are never swallowed.

#### Scenario: Blind non-MSDS orthogonal domain executes with zero L2 edits
- **WHEN** an unrelated synthetic document (e.g., electronic BOM or battery specification) passes custom L1 `unmatchedChildFoldRules` (`parentAnchorPatterns`, `childAnchorPatterns`, `replaceableParentValuePatterns`, `emptyValuePatterns`)
- **THEN** `foldUnmatchedChildItems` and `compileTopologyOps` compose the target channel identically using L1 config with zero domain literals in L2.
