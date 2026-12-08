# mechanical-audit-and-lint Specification

## Purpose
Upgrade L2 static code invariant guardrails (`template-editor.js`, section/magic-layout/locale rules) and structure-first deliverable mechanical checks covering orphan sub-labels, multi-column alignment drift, and physical layout health warnings.
## Requirements

### Requirement: L2 Pure-Layer Static Guardrails
`web/scripts/lint_code_invariants.mjs` MUST include `template-editor.js` in both `PURE_MODULES` and `PURIFIED_L2_CORE`, and MUST statically block:
- Fixed section-number branching (`secNum === N`, `sectionNumber === N`, `!== N`) in purified L2 modules (`LINT-L2-NO-SECTION-HARDCODE`).
- Unmeasured magic layout constants (`9781`, `9579`, `3519`, `6262`, `* 1.33`) in purified L2 layout/governor modules (`LINT-L2-NO-MAGIC-LAYOUT`).
- Hardcoded locale font fallbacks (`'Arial'`, `'宋体'`, `'Times New Roman'`) and business-keyword regexes in purified L2 rendering/editing primitives (`LINT-L2-NO-HARDCODED-LOCALE`), while allowing read-only template font-distribution probes.

#### Scenario: Catch hardcoded section branch or magic width in L2 core
- **WHEN** a developer introduces `if (secNum === 11)` or `|| 9781` into `web/src/template-editor.js`
- **THEN** `npm run lint` MUST exit with non-zero status and report the exact rule ID, file path, and line number.

#### Scenario: Allow clean universal L2 codebase
- **WHEN** `npm run lint` runs against the purified `web/src/` codebase
- **THEN** it MUST exit with code `0` and `0` violations.

### Requirement: Structure-First Deliverable Sanity Checks
`web/src/universal-mechanical-audit.js` MUST perform structure-first sanity checks over `outputTopology.sections` independent of upstream semantic classification labels:
- `STRUCT_ORPHAN_SUBLABEL_UNSTYLED` (`ERROR`): A 1-col single-paragraph cell (`paragraphsCount <= 1`) or 2-col first cell whose trimmed text ends with `:` / `：` and length `<= 45` MUST NOT have `indentLeft === 0` or `bold === false` or `align === 'center'` (when 2-col label); multi-paragraph outline cells (`paragraphsCount > 1`) MUST be exempted.
- `STRUCT_GRID_ALIGN_DRIFT` (`WARNING`): A multi-column row (`cellsCount >= 3` with `>= 2` non-empty cells and non-group header) MUST NOT have uncentered body/header cells with residual left indent.

#### Scenario: Unclassified colon sub-label missing indent
- **WHEN** a 1-col single-paragraph cell `"其它的规定："` has `indentLeft = 0` even if upstream classifier omitted its `SUB_LABEL` tag
- **THEN** `auditContentClassificationConformance` MUST emit `STRUCT_ORPHAN_SUBLABEL_UNSTYLED`.

#### Scenario: Multi-paragraph outline cell exemption
- **WHEN** a 1-col multi-paragraph outline cell (`paragraphsCount > 1`) contains lines with colons such as `"刺激性：无资料"`
- **THEN** `STRUCT_ORPHAN_SUBLABEL_UNSTYLED` MUST NOT be emitted.

### Requirement: Deliverable Layout Health Warnings
`web/src/universal-mechanical-audit.js` MUST emit non-blocking `WARNING` findings for physical layout risks:
- `LAYOUT_EXCESSIVE_ROW_HEIGHT`: A 2-col row whose value cell has no `\n` and length `< 60`, yet `rowHeightDxa > 450` and `hRule !== 'atLeast'`.
- `LAYOUT_WRAP_RISK`: A cell with known `widthTwips > 0` containing an unbroken non-whitespace token whose estimated character span exceeds column width capacity.
- `LAYOUT_HEADER_SPLIT_RISK`: A section header row (`rowIndex === 0`) missing `cantSplit`.

#### Scenario: Excessive single-line row height and unbroken token overflow warnings
- **WHEN** `auditStructureAndLayoutHealth` inspects a 2-column row with single-line value `< 60` chars and `rowHeightDxa > 450` or missing header `cantSplit`
- **THEN** non-blocking `LAYOUT_EXCESSIVE_ROW_HEIGHT` / `LAYOUT_HEADER_SPLIT_RISK` warnings SHALL be emitted cleanly.
