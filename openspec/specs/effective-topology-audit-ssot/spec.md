# effective-topology-audit-ssot Specification

## Purpose
Define immutable EffectiveTopology audit-baseline projection, header ASCII font extraction symmetry, capability-bounded dynamic section layout & border expectations, container-scoped vAlign checking, and empty group-placeholder alignment rules so mechanical conformance auditing preserves zero runtime writer regression and rejects true defects without false-positive noise.

## Requirements

### Requirement: Recognizer Header ASCII Font Extraction Symmetry (`[ISSUE-01]`)
`extractTypographyProfileFromPrototypes` MUST extract `headerAsciiFontFamily` symmetrically alongside `headerFontFamily`, `asciiFontFamily`, and `seqAsciiFontFamily` purely from OOXML header prototype and document default run properties without hardcoded font names or runtime writer changes.

#### Scenario: English deliverable audited with L1 fontFamily override matches headerAsciiFontFamily cleanly
- **WHEN** an English deliverable has `SECTION_HEADER` runs with `asciiFont: "<FontX>"` and an L1 policy overrides `outlineAlignment.fontFamily = "<FontX>"`
- **THEN** `recognizeTemplateTopology` populates `typographyProfile.headerAsciiFontFamily = "<FontX>"`
- **AND** `auditTopologyParameterConformance` reports zero `TOPO_PARAM_TYPOGRAPHY_MISMATCH` findings for `headerAsciiFontFamily`.

---

### Requirement: Immutable Effective Audit Baseline Projection for Role Style Prototypes (`[ISSUE-02]`)
Mechanical auditing MUST project L1 typography overrides (`fontFamily`, `fontSize`) and canonical OOXML writer invariants (`SECTION_HEADER.vAlign='center'`, `TABLE_HEADER`/`DATA_ROW` centered alignment/vAlign, `SEQUENCED_LABEL` tab separator, unified `hAnsiFont`/`csFont`/`szCs`/`bCs` run symmetry, justified-body normalization `both -> left`, and shared-row `<w:trHeight>` cross-role exemption on `VALUE`) onto an immutable audit target (`projectAuditTargetTopology`) WITHOUT mutating runtime editor inputs (`session.topology`), while preserving strict error/warning failure when output roles violate active L1 fonts, sizes, bold weights, or substantive alignments.

#### Scenario: L1 fontFamily and fontSize overrides apply to all roles including SECTION_HEADER run fonts without mutating runtime output
- **WHEN** a raw template specifies `宋体` / `24` (or an arbitrary `<TplFont>/<TplSize>`) with corrupt mixed `hAnsiFont`, while L1 `outlineAlignment` specifies `fontFamily = "<PolicyFont>"`, `fontSize = <PolicySz>`
- **THEN** `projectAuditRolePrototypes` projects unified `<PolicyFont>` (across `font`, `asciiFont`, `hAnsiFont`, `csFont`) onto all roles including `SECTION_HEADER`, and `<PolicySz>` (`sz`, `szCs`) onto non-header body roles while preserving `SECTION_HEADER.sz`
- **AND** any output deliverable whose body or header role reverts to `<TplFont>` or `<TplSize>` STILL fails loudly with `TOPO_PARAM_ROLE_STYLE_MISMATCH`.

#### Scenario: Raw template non-structural artifacts do not generate spurious role mismatch warnings
- **WHEN** raw template body rows contain incidental `<w:u>`, stray `keepNext`/`keepLines`, raw `space` separator before `<w:tab/>` normalization, `justify=both`, or per-row `VALUE` vs `SEQUENCED_LABEL` `<w:trHeight>` differences within tolerance
- **THEN** `sanitizeRolePrototypes` and `projectAuditRolePrototypes` align strictly on structural style semantics (`font`, `asciiFont`, `hAnsiFont`, `csFont`, `sz`, `bold`, `italic`, `color`, `align`, `vAlign`, `SECTION_HEADER.keepNext`, and `SEQUENCED_LABEL.separator`)
- **AND** runtime writer modules (`template-editor.js`, `ooxml-io.js`, `universal-editor-primitives.js`) suffer zero code or DOCX/PDF byte changes.

---

### Requirement: Capability-Bounded Dynamic Layout & SSOT Border Conformance (`[ISSUE-03]`, `[ISSUE-04]`)
`auditTopologyParameterConformance` MUST evaluate section `layoutType` against Context2-adapted strategy (`resolveSectionGridStrategy`) and template-capability subsets (`hasMultiColGrid`, `hasTwoColKv`, `hasFullWidthRows`, `isFullWidthOutline`) rather than static pre-adaptation template labels, AND MUST evaluate table borders using `resolveRuntimeTableBorderPolicy` with actual section outline semantics, `bodyRows`, OOXML `{ val: 'none', sz: 0|null }` equivalence, and `enforceTableStandardBorders` solid `single` perimeter normalization.

#### Scenario: Adapted outline sections and pruned optional multi-column tables pass conformance while illegal layout degradation still fails
- **WHEN** a template section with `hasMultiColGrid` and `hasTwoColKv`/`hasFullWidthRows` receives Context2 data containing no multi-column rows (`S8`/`S11`/`S12` or an arbitrary multi-mode table) and renders cleanly as `HYBRID` or `KV_TWO_COL`, OR when a 2-col table adapts into `FULL_WIDTH_OUTLINE` under active outline policy with borderless interior (`insideH=none`, `insideV=none`) and `single` outer borders overriding a raw dotted perimeter typo
- **THEN** `resolveAuditSectionExpectation` derives `expectedLayoutType` and `expectedBorders` matching the legal SSOT transformation with zero `TOPO_PARAM_SECTION_PROP_MISMATCH` or `TOPO_PARAM_BORDER_MISMATCH` noise
- **AND** an illegal structural mutation (e.g., an outline target rendered as 2-col `KV_TWO_COL`, an outline keeping `insideH=dotted`, a bordered `FULL_WIDTH_EXPLANATION` losing `insideH`, or a multi-col Context2 section dropping its multi-col rows) STILL fails loudly.

---

### Requirement: Cell-vs-Paragraph vAlign Isolation & Global Effective Spacing Baseline (`[ISSUE-05]`)
`auditContentClassificationConformance` MUST keep `<w:tcPr>` vertical alignment (`vAlign`) scoped strictly to cell-level container prototypes (never applying cell `vAlign` onto `<w:p>` paragraph prototypes), MUST exempt `SECTION_HEADER` row banners from outline body `vAlign='top'` overrides, MUST source content-classification `vAlign`, `lineSpacing`, and `lineRule` expectations from `EffectiveTopology` global role/modal baselines rather than fragmented per-section raw template cells, and MUST continue flagging genuine output XML spacing/lineRule/vAlign deviations.

#### Scenario: Outline multi-paragraph cells validate container vAlign once while preserving negative vAlign and genuine spacing failure guards
- **WHEN** an outline container cell contains multiple paragraphs (`p0..pk`) with `cell.styleProto.vAlign === 'top'` and row 0 `SECTION_HEADER` has `vAlign === 'center'`
- **THEN** `auditContentClassificationConformance` checks `cell.styleProto.vAlign === 'top'` at the cell container level (zero impossible `p0.styleProto.vAlign MISSING` findings and zero header `'center' != 'top'` noise)
- **AND** if an outline container cell has `vAlign === 'center'`, or if an output cell physically differs from EffectiveTopology's modal role spacing/vAlign norm (e.g. an output cell at `375/atLeast` vs `300/auto`, or missing `vAlign` on a centered label cell), genuine `CLASSIFICATION_STYLE_PROTO_MISMATCH` / `CLASSIFICATION_SPACING_DRIFT` findings STILL report honestly.

---

### Requirement: Non-Substantive Empty Group-Subheader Placeholder Alignment Exemption (`[ISSUE-06]`)
`auditContentClassificationConformance` MUST exempt empty trailing placeholder cells (`!text.trim()` with no paragraph text) on multi-column group-subheader rows (rows led by a non-`DATA_ROW` label in cell 0 with remaining cells empty) from horizontal alignment (`left != center`) mismatch warnings, while strictly enforcing alignment on any populated `DATA_ROW` cell.

#### Scenario: Multi-column group subheader trailing empty cells pass while misaligned populated DATA_ROW cells fail
- **WHEN** a 3-column table row contains `[c0: SEQUENCED_LABEL "3.2 Ingredients", c1: DATA_ROW "", c2: DATA_ROW ""]` vs a populated data row `[c0: "Polymer", c1: "9003-01-4", c2: "50%"]` where `c1` has `align: "left"` instead of `"center"`
- **THEN** the empty placeholder cells on the group-subheader row produce zero `CLASSIFICATION_ALIGN_MISMATCH` warnings
- **AND** the populated `c1` (`"9003-01-4"`) with `align: "left"` STILL emits `CLASSIFICATION_ALIGN_MISMATCH`.

---

### Requirement: Domain-Agnostic Non-MSDS Execution Fidelity
All functions in `web/src/topology-audit-primitives.js` and `web/src/universal-mechanical-audit.js` MUST pass `lint_code_invariants.mjs` (`PURE_MODULES` & `PURIFIED_L2_CORE`) and pass end-to-end conformance and negative adversarial checks on blind unrelated non-MSDS domains without any source modifications (`git diff == 0` in L2).

#### Scenario: Blind Electronics BOM and HR Compliance Roster pass audit parity with zero L2 edits
- **WHEN** `auditTopologyParameterConformance` and `auditContentClassificationConformance` audit synthetic Electronics BOM and HR Compliance Roster DOCX structures under custom L1 typography/border policies
- **THEN** conformant outputs achieve zero `ERROR` and zero false `WARNING` findings while injected anomalies (wrong font, dropped border, misaligned data cell, wrong outline `vAlign`) fail deterministically.
