# Design: EffectiveTopology & Mechanical Audit SSOT Parity (`2026-12-08`)

## 1. Tri-Partite Architectural Allocation (`L0–L4` / `Axiom 84`)

| Layer | Component | Responsibility & Boundaries | Mutable? |
| :--- | :--- | :--- | :---: |
| **L0 (OOXML Standard)** | `<w:tcPr>` / `<w:pPr>` / `<w:tblBorders>` ECMA-376 invariants | Cell `<w:tcPr>` owns `vAlign`/`tcBorders`; paragraph `<w:p>` owns `jc`/`spacing`/`ind` (never `vAlign`); `<w:trPr>` owns row-wide `<w:trHeight>`; `border.val='none'` implies `sz: 0|null`. | Fixed spec |
| **L1 (Pluggable Config/Policy)** | Existing `user_governance_policies` (`outlineAlignment.{fontFamily,fontSize}`, `paginationPolicy.outlineContainerVAlign`, `standardInsideBorders`) | Supplies customer/language policy overrides dynamically via IoC (`userPolicy`). Zero new L1 DB tables or hardcoded per-template rules required. | Unchanged (`0` DB edits) |
| **L2 (Pure Engine Primitives)** | `web/src/topology-audit-primitives.js` (new `<12 KB`), `web/src/template-topology-recognizer.js` (`+1` field), `web/src/universal-mechanical-audit.js` (thin delegation) | Pure algorithmic projection `projectAuditTargetTopology` & `resolveAuditSectionExpectation` aligning audit comparison to `EffectiveTopology + L1 Policy + OOXML Writer SSOT`. **Zero business literals, section numbers, font names, or heuristics.** Registered in `PURE_MODULES` & `PURIFIED_L2_CORE`. | Modified (Class D) |
| **L2 Writer / Editor Runtime** | `template-editor.js`, `ooxml-io.js`, `universal-editor-primitives.js`, `context-governor.js`, `topology-matcher.js` | Runtime DOCX generation pipeline. Kept **100% untouched (`git diff == 0`)** so DOCX/PDF deliverables have zero byte regression. | **FROZEN (0 edits)** |
| **L4 / Test Fixtures** | `web/tests/test_effective_topology_audit_ssot.mjs` + regression suite | Isolated unit, positive parity, negative FP/FN adversarial probes, and >=2 non-MSDS orthogonal domain fixtures. | Added |

## 2. Class A–D Change Classification
- **Classification**: **Class D (Missing Universal L2 Engine/Audit Projection Primitive + Recognizer Property Omission)**.
- Why NOT Class A/B/C?
  - Every defect is caused by missing structural/OOXML invariants (`headerAsciiFontFamily` omission, applying cell `vAlign` onto paragraph objects, static `rawSection.layoutType` comparison instead of capability-bounded transition, un-projected `stylePrototypes` ignoring L1 overrides, missing `hasSemanticOutline` forwarding to `resolveRuntimeTableBorderPolicy`, and checking text `align` on empty cells). None of these are instance-specific tweaks, section numbers, or policy data.

## 3. Axiom 85 Four-Dimensional Universality Proof (`L2` Source Edits)

1. **Context Stripping (`情境剥离成立性`)**: Delete `PA-3395`, delete `冠志`/`国彩` templates, delete ALL MSDS `1..16` sections and `3.2`/`S7`/`S8` terminology — every rule in `topology-audit-primitives.js` holds purely on `(EffectiveTopology, outputTopology, ctx2Structured)` using ECMA-376 OOXML structure (`cellsCount`, `paragraphsCount`, `tcPr` vs `pPr`, `capabilities` subset algebra, modal run typography) and L1 IoC policy fields.
2. **Irreducibility / Non-Externalizability (`不可外部化理由`)**: Whether `<w:p>` can carry `<w:tcPr><w:vAlign>` (`[ISSUE-05]`), whether `extractTypographyProfileFromPrototypes` extracts `headerAsciiFontFamily` (`[ISSUE-01]`), whether an adapted layout `HYBRID`/`KV_TWO_COL` is a capability subset of `rawSection.capabilities` (`[ISSUE-03]`), and whether empty cells (`""`) have visual alignment (`[ISSUE-06]`) are universal structural/OOXML algorithms in L2 Type/Comparator logic — no JSON config row can repair a broken comparator reading cell properties off paragraph objects or ignoring `buildEffectiveTopology`'s active font policy.
3. **Universal Invariant Statements (`通用不变量`)**:
   - *Invariant I1 (Typography Extraction Symmetry)*: Header ASCII font extraction mirrors body ASCII and sequence ASCII extraction (`hdrProto?.asciiFont || hdrProto?.font || docDefaults?.asciiFont || docDefaults?.font || null`).
   - *Invariant I2 (Writer-Isolated Audit Projection)*: `projectAuditTargetTopology` projects `typographyProfile` / `effectiveOutlinePolicy` (`fontFamily`, `fontSize`) and runtime writer invariants (`SECTION_HEADER.vAlign='center'`, multi-col header/data `center`, `both->left` justification cleanup, uniform OOXML font slots `hAnsiFont`/`csFont`, symmetric `szCs`/`bCs`) exclusively onto the audit target clone without mutating `session.topology`.
   - *Invariant I3 (Capability-Subset & Outline Layout Transition)*: Runtime `oSec.layoutType` is valid iff `(a)` `ctx2` / outline policy mandates `FULL_WIDTH_OUTLINE` (`HYBRID` if coexisting with KV/explanations), OR `(b)` `oSec` realized column shapes are a strict subset of `tSec.capabilities` with zero unpermitted grid types and zero dropped populated multi-col `ctx2` rows.
   - *Invariant I4 (ECMA-376 Perimeter & Semantic Outline Border Cascade)*: Expected borders come from `resolveRuntimeTableBorderPolicy` supplied with dynamically resolved `hasSemanticOutline` and actual `oSec` `bodyRows`, normalized perimeter `single` (`sz: 4`) for solid-framed tables matching `enforceTableStandardBorders`, and `{ val: 'none', sz: 0|null }` equivalence.
   - *Invariant I5 (Container-Only vAlign & Role-Modal Spacing)*: Cell `vAlign` applies strictly to cell container prototypes (excluding row-banner `SECTION_HEADER` from outline container `'top'`); content role spacing/vAlign benchmarks come from `EffectiveTopology` global role/modal norms rather than minority raw-template cell quirks.
   - *Invariant I6 (Empty Placeholder Cell Align Exemption)*: Alignment verification on `DATA_ROW` skips structurally empty cells (`""` across cell & paragraph text) inside group-subheader rows led by a non-`DATA_ROW` cell in column 0.
4. **Orthogonal Domain Validation (`>=2` Non-MSDS Domains)**: Tested directly on (1) `Electronics BOM Specification` (`3`-col group subheader rows, custom L1 `Calibri`/`18`, pruned optional table mode, multi-paragraph note container) and (2) `HR Compliance Audit Roster` (`2`-col KV -> `FULL_WIDTH_OUTLINE` policy adaptation, raw dotted outer border corrected to `single`, `Times New Roman -> Tahoma`), achieving `ERROR = 0`, false `WARNING = 0`, and deterministic detection when defects are injected (`git diff == 0` in L2).

## 4. Q3 `if` Checklist & Bidirectional FP/FN Adversarial Probes

| Conditional Logic (`web/src/topology-audit-primitives.js` / audit wiring) | Q1 Structural Invariant? | Q2 Holds Without `PA-3395`? | Q3 Cannot Be Pure L1 Schema? | False-Positive (FP) Fixed | False-Negative (FN) Preserved (Adversarial Probe) |
| :--- | :---: | :---: | :---: | :--- | :--- |
| `if (isOutlineSec && !isHeaderRole)` before checking `outlineContainerVAlign` & only on `cellProto` (never `isParagraphProto`) | Yes (OOXML `tcPr` vs `pPr`, header vs body) | Yes | Yes | Eliminates `p0.vAlign MISSING` (`16`) & `SECTION_HEADER.center != top` (`8`) | **FN Probe**: `outline` row-1 container `cell.styleProto.vAlign = 'center'` -> **STILL FAILS** (`CLASSIFICATION_STYLE_PROTO_MISMATCH`). |
| `isEmptyGroupPlaceholderCell`: `cells.length >= 3 && cellIndex > 0 && !cellText && c0Role !== 'DATA_ROW' && tailAllEmpty` | Yes (empty cell grid geometry) | Yes | Yes | Eliminates `S3 r2 c1/c2` (`8`) empty placeholder `left != center` | **FN Probe**: Populated `DATA_ROW` cell `"Water"` or `"7732-18-5"` with `align='left'` -> `!cellText` is false -> **STILL FAILS** (`CLASSIFICATION_ALIGN_MISMATCH`). |
| `canAdaptSectionLayout(tSec, oSec, ctx2)` capability subset check + `hasSemanticOutline` resolution | Yes (table grid capability lattice) | Yes | Yes | Eliminates legal S2 outline (`3`) & pruned S8/S11/S12 (`5`) false mismatches | **FN Probe**: Outline section degraded to 2-col KV, OR `FULL_WIDTH_EXPLANATION` (`hasExplicitInnerRowBorders: true`) missing `insideH`, OR populated `ctx2` multi-col rows dropped -> **STILL FAILS** (`TOPO_PARAM_SECTION_PROP_MISMATCH` / `TOPO_PARAM_BORDER_MISMATCH`). |
| `projectAuditRolePrototypes` L1 `fontFamily`/`fontSize` + unified OOXML slots + writer role norms | Yes (typography cascade & OOXML font slots) | Yes | Yes | Eliminates L1 override lag (`EN Guocai`), corrupt `hAnsiFont`/`csFont`/`szCs`/`bCs`/`both->left` (`75`) | **FN Probe**: Output `VALUE` or `SECTION_HEADER` reverts to wrong font (`宋体` instead of `Arial`) or wrong size (`24` vs `19`) or wrong `DATA_ROW.align='left'` -> **STILL FAILS** (`TOPO_PARAM_ROLE_STYLE_MISMATCH`). |
| `EffectiveTopology` global role/modal `lineSpacing` / `vAlign` in content audit (`>= 260` writer norm vs minority raw `< 260` quirks) | Yes (role-wide uniform typography) | Yes | Yes (needs cross-role modal fallback when L1 unset) | Eliminates `EN Guocai SEQUENCED_LABEL: 240` (`42`), `CN S13: 240` (`4`), `S4/S9/S10/S16` raw `'top'` KV noise (`40+`) | **FN Probe**: Genuine output cell at `375/atLeast` vs `300/auto` (`PA-3395 CN S7.r2.c1`) or cramped `240` or Guocai `S3.r2.c0 vAlign=MISSING` -> **STILL HONESTLY REPORTS `WARNING`** (`6` genuine diffs preserved, not suppressed!). |

## 5. Worked Concrete Examples (`Axiom 92`)

### Example 1 (Positive — `EN Guocai` L1 Policy + `S2` Outline Adaptation + `S8` Outer Border Fix)
- **Input**: Raw template `Font=宋体, sz=24`, `S2=KV_TWO_COL (insideH=dotted)`, `S8.borders.top=dotted`, `SEQUENCED_LABEL.lineSpacing=240`, `SECTION_HEADER.headerAsciiFontFamily=undefined`; L1 Policy overrides `{ fontFamily: "Arial", fontSize: 19, outlineContainerVAlign: "top" }`; Context 2 routes `S2` to `FULL_WIDTH_OUTLINE` and `S12` has only `KV` items (no multi-col).
- **Decision**:
  1. Recognizer extracts `headerAsciiFontFamily = "Arial"` (`[ISSUE-01]`).
  2. `projectAuditTargetTopology` projects `Arial` onto all roles (including `SECTION_HEADER`), `sz=19` onto body roles (`SECTION_HEADER.sz` stays `24`), `VALUE`/`VALUE` modal `lineSpacing=300` (`auto`) & `vAlign=center`, and drops raw cell artifacts (`u`, `keepNext` on body, `VALUE.rowHeightDxa` diff) (`[ISSUE-02]`, `[ISSUE-05]`).
  3. `resolveAuditSectionExpectation` derives `S2 expectedLayoutType="FULL_WIDTH_OUTLINE"`, `hasSemanticOutline=true` -> `insideH=none / insideV=none` (with `sz=0|null` equivalence), `S8` perimeter `top/bottom/left/right="single"`, `S12 expectedLayoutType="KV_TWO_COL"` (`[ISSUE-03]`, `[ISSUE-04]`).
- **Output**: Conformant `EN Guocai` DOCX `WARNING`s drop from `97 -> 1` (preserving ONLY real XML diff `S3.r2.c0: vAlign=MISSING != center`); `EN Guanzhi` drops `17 -> 0`.

### Example 2 (Orthogonal Non-MSDS Domain — Electronics BOM Spec)
- **Input**: Synthetic `3`-column Battery BOM DOCX (`L1 policy`: `{ fontFamily: "Calibri", fontSize: 20 }`); row 2 is group subheader `["1.2 Electrical Ratings", "", ""]` (`DATA_ROW` empty cells `left`), row 3 is populated data `["Max Current", "50 A", "PASS"]` (`center`), section 2 adapted from 2-col raw template to `FULL_WIDTH_OUTLINE` (`vAlign=top`, multi-paragraph notes, borderless inside).
- **Decision**: Empty trailing cells on row 2 are exempted (`[ISSUE-06]`); paragraph nodes inside section 2 skip cell `vAlign` (`[ISSUE-05]`); `Calibri`/`20` projects cleanly.
- **Output**: `ERROR = 0`, `WARNING = 0` with `git diff == 0` in L2.

### Example 3 (Negative / Boundary Counter-Examples — Real Defects MUST Fail!)
- **Input A (Lost border on `FULL_WIDTH_EXPLANATION`)**: Section has `hasExplicitInnerRowBorders: true` and `0` outline items in `ctx2`, but writer drops `insideH` to `none`.
- **Output A**: `hasSemanticOutline = false` -> `TOPO_PARAM_BORDER_MISMATCH` (`insideH none != dotted`) **FAILS**.
- **Input B (Misaligned populated data cell + wrong outline `vAlign`)**: Battery BOM row 3 `["Max Current", "50 A", "PASS"]` has `"50 A"` with `align="left"`, AND section 2 outline cell container has `vAlign="center"`.
- **Output B**: `[ISSUE-06]` guard sees non-empty `"50 A"` -> emits `CLASSIFICATION_ALIGN_MISMATCH`; `[ISSUE-05]` cell container guard catches `vAlign="center" != "top"` -> emits `CLASSIFICATION_STYLE_PROTO_MISMATCH`.
- **Input C (Real `PA-3395 CN` minor XML diff)**: `PA-3395 msds_CN 冠志.docx` `S7.r2.c1` physically contains `<w:spacing w:line="375" w:lineRule="atLeast"/>` against `300/auto` `EffectiveTopology` baseline.
- **Output C**: Auditor keeps reporting the `2` genuine warnings (`375 != 300`, `atLeast != auto`) rather than suppressing real XML divergence (`229 -> 6` total across all 4 docs, `100%` honest).

## 6. No-Monolith-Stacking & Zero Output Regression Strategy
- `web/src/topology-audit-primitives.js` stays compact (`< 12 KB`), cohesive, pure functional, and registered in `lint_code_invariants.mjs` (`PURE_MODULES` & `PURIFIED_L2_CORE`).
- `web/src/universal-mechanical-audit.js` only adds small pure delegation calls at existing comparison points (`auditTopologyParameterConformance` & `auditContentClassificationConformance` & `auditDocxFilesWithTopology`), never touching `template-editor.js`, `ooxml-io.js`, `universal-editor-primitives.js`, or `topology-matcher.js`.
- Verified end-to-end by asserting identical `template-editor` output SHA-256 / byte identity across `saveSession` test fixtures AND `npm run test:regression --prefix web`.
