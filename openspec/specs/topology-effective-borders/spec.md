# topology-effective-borders Specification

## Purpose
Resolve effective ECMA-376 table borders by cascading table styles, `<w:tblBorders>`, and interior `<w:tcBorders>` cell seams, distinguish row-bordered single-column multi-row tables (`FULL_WIDTH_EXPLANATION`) from borderless outline blocks (`FULL_WIDTH_OUTLINE`), and enforce Writer–Auditor single-source consistency (`resolveRuntimeTableBorderPolicy`) across template editing and parameter auditing.

## Requirements

### Requirement: OOXML Cell-Seam Effective Inner Border Resolution & Election
During template topology recognition, whenever table-level `<w:tblBorders>` omits or marks `insideH` or `insideV` as `'none'` / `'nil'`, the recognizer MUST inspect interior body-row cell boundaries (`<w:tcBorders>` `bottom`/`top` between consecutive body rows `1 <= r < N - 1`, and `right`/`left` between horizontally adjacent body cells, strictly excluding row-0 title seams and outer perimeter borders) and promote any modal non-none border style (e.g., `'dotted'`, `'single'`) as the section's effective `insideH` / `insideV` before electing document-wide `geometryProfile.standardInsideBorders` and running border enforcement or audit comparison.

#### Scenario: Word/WPS templates storing dotted borders on `<w:tcBorders>` preserve dotted grids and election (`[ISSUE-44]`)
- **WHEN** a template table has `<w:tblBorders insideH="none" insideV="none">` while interior body rows `R1..R(N-1)` carry `<w:tcBorders bottom="dotted"/>` / `top="dotted"` (including Section 15 1-column multi-row tables and Guocai multi-column tables `T01..T15`)
- **THEN** `resolveEffectiveTableInsideBorders` resolves effective `insideH = 'dotted'`, `geometryProfile.standardInsideBorders` elects `{ insideH: 'dotted', insideV: 'dotted' }`, and rendered deliverables retain horizontal dotted inner dividers instead of wiping them to `'none'`.

### Requirement: Bordered Single-Column Multi-Row Table vs Borderless Outline Separation
A table whose body rows each have `cellsCount === 1` MUST be classified as `layoutType: 'FULL_WIDTH_EXPLANATION'` (with `capabilities.isFullWidthOutline: false`, `hasFullWidthRows: true`, `hasExplicitInnerRowBorders: true`) when it has at least 2 body rows separated by explicit effective inner horizontal borders (`dotted`, `single`, etc.) and does not carry multi-level indented outline hierarchy; only borderless or hierarchical single-column outline containers remain `layoutType: 'FULL_WIDTH_OUTLINE'` and trigger `borderlessInnerCols: true` on save. Cached template topologies missing cell-seam border resolution metadata MUST auto-refresh from the stored template binary.

#### Scenario: Borderless outline section stays borderless while bordered 1-col row table keeps inner horizontal dividers
- **WHEN** an external document contains a borderless single-row/multi-block outline section (`insideH: 'none'` at both table and cell seams) alongside an orthogonal single-column 4-row checklist section carrying cell-level `bottom="dotted"`
- **THEN** the outline section classifies as `FULL_WIDTH_OUTLINE` (`borderlessInnerCols: true` in output and rejects `'dotted'` in audit), whereas the 4-row checklist section classifies as `FULL_WIDTH_EXPLANATION`, preserves `'dotted'` horizontal inner borders across all rows, and passes parameter conformance without `TOPO_PARAM_BORDER_MISMATCH`.

### Requirement: Writer-Auditor Single-Source Runtime Border Policy & Mixed Style Preservation
Both editor row/table writes (`writeFullWidthSection`, `morphToFullWidth`, `saveSession`) and mechanical audit comparison (`auditTopologyParameterConformance`) MUST resolve runtime borderless mode and section-level explicit interior borders (`insideH`, `insideV`) through a single pure L2 policy function (`resolveRuntimeTableBorderPolicy` / `resolveFullWidthRowBorderOptions`), preventing naive single-column heuristics or DOM seam artifacts from overwriting explicit `FULL_WIDTH_EXPLANATION` row dividers while still letting explicit semantic/runtime outline flags override legacy template row borders.

#### Scenario: Mixed single-line bordered 1-col table survives row-by-row morphing and heterogeneous audit
- **WHEN** a template uses `standardInsideBorders = { insideH: 'dotted', insideV: 'dotted' }` document-wide while a bordered single-column multi-row section specifies `insideH = 'single'`, and the editor runs row-by-row `morphToFullWidth` (without `isFullWidthOutline: true`) followed by `saveSession`
- **THEN** rendered rows preserve `insideH = 'single'` (`FULL_WIDTH_EXPLANATION`) and `auditTopologyParameterConformance` emits `0` `TOPO_PARAM_BORDER_MISMATCH` warnings, whereas passing `isFullWidthOutline: true` switches that table to borderless `'none'` seams.
