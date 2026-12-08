# universal-outline-s1-s8-and-audit-parity Specification

## Purpose
Define L1-driven universal layout, bilingual outline parity, Section 1 localized slot synthesis, Section 2 multi-depth scaling, Section 8/11 table structuring, and lossless mechanical audit guarantees across CN/EN formal MSDS templates.

## Requirements

### Requirement: Config-Driven Local Product Name Slot Synthesis
The matching engine MUST synthesize a missing localized product name item (`synthesizedLocalNameSlot`) when the target template contains a dedicated local-name anchor configured in L1 `cnProductNamePolicy` and the source section lacks that slot, without polluting sibling category rows with model codes.

#### Scenario: English source targeting Chinese template synthesizes isolated local name row
- **WHEN** an English MSDS source provides `1.1 Product name: PA-4300F` and `Chemical category: Aqueous Acrylic Secondary Dispersion` without a localized Chinese name field, targeting a Chinese formal template that defines `中文名称：` after `1.1 产品名称：`
- **THEN** the engine synthesizes a dedicated `中文名称：` item placed immediately after `1.1 产品名称：` populated from entity preset CN name or translated category fallback
- **AND** `1.1 产品名称：` remains bound solely to `PA-4300F` (`INV-S1-01`), while `化学品分类：` preserves the chemical category value without model-code contamination.

#### Scenario: Source targeting English template skips Chinese-name slot synthesis
- **WHEN** the target template does not contain a slot matching `cnProductNamePolicy.localNameAnchorPattern`
- **THEN** no extra localized name item is synthesized and existing English `1.1 Product name` / `Chemical category` rows render untouched.

---

### Requirement: Pre-Parent Duplicate Deduplication & Strict Orphan-Child Prevention
Outline normalization and hierarchy classification MUST eliminate unnumbered pre-parent header duplicates across Chinese and English sources and MUST forbid any `VALUE_LINE` from receiving `hierarchyLevel > 0` prior to an active parent item.

#### Scenario: Unnumbered classification line immediately before 2.1 is removed
- **WHEN** Section 2 starts with `"Classification of the substance or mixture"` followed by `"2.1 Classification of the substance or mixture"` (or Chinese equivalents)
- **THEN** `normalizeOutlineLines` drops the duplicate unnumbered pre-parent line prior to classification
- **AND** `verifyAgentContext2Submission` blocks submission with `CONTEXT2_INVALID_HIERARCHY` if any outline `VALUE_LINE` carries `hierarchyLevel > 0` before any parent line.

---

### Requirement: Language-Agnostic Outline Tree & Scaled Multi-Depth Indentation
Section 2 outline grouping (`section2OutlinePolicy` & `labelMappings`), multi-depth outline indentation, wrapped continuation stitching, and inline drawing alignment MUST execute symmetrically across source languages without cross-lingual text leakage.

#### Scenario: English source grouped cleanly into 2.1–2.4 with distinct depth-3 value indents
- **WHEN** an English Section 2 input contains `2.1`, `2.2`, `Signal word`, `Hazard statements`, and `Precautionary statements` (`Prevention:`, `Response:`, `Storage:`, `Disposal:`) with bullet items
- **THEN** `context-governor` groups items into separate `2.1`–`2.4` parents with clean English labels (`2.4 Precautionary statements` without trailing colon) and zero Chinese text leaked into `*En` fields
- **AND** depth-3 `VALUE_LINE` items receive strictly greater indentation than depth-2 `SUB_LABEL` items (`Prevention:`/`Response:`) while inline outline drawings align to `tierA + stepDxa`.

---

### Requirement: Bilingual Section 8 Inline KV Split
`msds_s8_glove_inline_kv_split` and `inline_kv_split` MUST match both Chinese and English protective-glove material rows (`Fluorinated rubber – FKM`, `Butyl rubber – IIR`, `Nitrile butadiene rubber – NBR` and Chinese equivalents) and emit symmetric bilingual `2_COL_KV` rows.

#### Scenario: English Section 8 glove rows convert to bold indented 2-column KV pairs
- **WHEN** Section 8 contains `"Fluorinated rubber – FKM: thickness ≥ 0.4 mm; breakthrough time ≥ 480 min"`
- **THEN** `context-governor` emits a `2_COL_KV` row with separate bilingual label and value channels
- **AND** both Guanzhi and Guocai templates render FKM/IIR/NBR as indented 2-column KV sub-rows with zero `LAYOUT_UNSPLIT_SEMICOLON_ENUM` warnings.

---

### Requirement: Leading Short Intro KeepNext, Header Space & Unit Typography Normalization
Table layout engines MUST bind leading short 1-column intro `EXPLANATION` rows to subsequent structured rows via `<w:keepNext/>`, preserve normalized space `${secNum}. ${titlePart}` on parsed section titles, and apply L1 `unitFormattingRules` + anchor synonyms uniformly.

#### Scenario: Section 11 intro row does not orphan at page bottom and English headers have normalized spacing
- **WHEN** a multi-row table opens with header `R0` and a short 1-column intro row `R1` before structured data rows `R2+`
- **THEN** `bindLeadingIntroKeepNext` sets `<w:keepNext/>` on `R1` paragraphs so `R0` + `R1` move cleanly with `R2` across page breaks
- **AND** parsed English section titles normalize to `"1. Identification"`, `"11. Toxicological Information"`, etc., with `unitFormattingRules` (`°C`, `(e.g., ...)`, `g/cm³`) applied across prose.

---

### Requirement: Editor-to-Auditor Geometry Parity & Anti-Fabricated User Ruling Gate
Document save routines MUST honor template `standardInsideBorders`, the universal mechanical audit MUST validate multi-depth `outlineLevels` and per-role `rowHeightDxa` against template expectations, and Context 2 verification MUST block fabricated user-ruling claims lacking structured `userRulings[]` provenance.

#### Scenario: Guocai template save preserves insideBorders none and fabricated user ruling is rejected
- **WHEN** `saveSession` writes a template whose `standardInsideBorders.insideH` is `none` (e.g., Guocai formal template)
- **THEN** `enforceTableStandardBorders` applies `standardInsideBorders` rather than forcing `dotted` borders, eliminating spurious inside-border audit warnings
- **AND** any Context 2 submission whose text notes claim `"用户裁定"` or `"user ruled"` while `userRulings` is empty is rejected with `AGENT_FABRICATED_USER_RULING_BLOCKED`.
