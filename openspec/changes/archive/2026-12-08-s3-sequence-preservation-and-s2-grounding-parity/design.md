# Design: S3 Sequence Preservation & Symmetrical S2 Grounding Parity

## 1. L0–L4 Tri-Account & Class A–D Classification (Axiom 84)
| Artifact Category | Layer | Files | Responsibility |
| :--- | :--- | :--- | :--- |
| **Pluggable Schema / Contracts** | `L1/L2 Schema` | `web/src/topology-classification-schema.js` | Define `'MIGRATED_TO_S2'` as first-class `UNIFIED_ROLE_KEYS` member (`gridType: 'migrated'`) and propagate optional `seq` field on `UnifiedClassificationNode`. |
| **Engine Primitives** | `L2` | `web/src/context2-row-restructure.js`, `web/src/topology-matcher.js`, `web/scripts/lint_source_grounding.mjs` | Accurate migrated-row exclusion in `isRowSectionRestructuredByAgent`, fallback `seq`/`MIGRATED_TO_S2` preservation in `materializeRestructuredRowItems`, `preGridHeaderItem.seq` prefixing, and source-grounded S2 H/EUH & category comparison (`auditNonHazS2SourceGrounding`). |
| **Orchestration Dispatch** | `L2/L3` | `web/src/production-orchestrator.js` | Preserve `item.seq` in Stage 3 / Stage A `unifiedNodes` serialization; skip `MIGRATED_TO_S2` role overwrite and protect `item.seq` during Stage B non-restructured merge. |
| **Sample Fixtures** | `L1` Test Corpus | `web/tests/test_universal_outline_s1_s8_parity.mjs`, `web/tests/test_stage_ab_e2e_closure.mjs` | Blind non-MSDS and MSDS FP/FN probes testing `L2` invariants. |

- **Class A–D Triage**: Strictly **Class D (universal engine defects)**:
  - No chemical/product/company literals (`PA-3395`, `Guanzhi`, `Hydroxy acrylic polymer`, etc.) are permitted anywhere in `L2` or `lint_source_grounding.mjs`.
  - `[OBSERVATION-C]` (`+50 °C` / `-5 °C` spacing in `PA-3395` S14 EN) is strictly a **Class A L1 runtime translation edit** inside scratch script `govern_pa3395_context2.mjs` (`PA-3395_context2_translations.json`), zero `L2` code involvement.
- **Blind Schema-Swap Acceptance**: Deleting all `PA-3395` outputs/sources and replacing Section 3 with an orthogonal Section 5 multi-column BOM table carrying `5.1`, `5.2`, and a `MIGRATED_TO_S2` note passes Stage A -> Stage B and `lintSourceGrounding` with `git diff == 0` in `L2` code.

---

## 2. Axiom 85 4-Dimensional Universality Proof, Examples & Q3 `if` / FP-FN Audit

### Fix A (`[ISSUE-41]`): End-to-End `seq` & `MIGRATED_TO_S2` Preservation
1. **Context Stripping**: Independent of `PA-3395`, Section 3, `"产品类型"`, or `"成分"`; applies to any structured table section having sequenced KV rows (`seq: "X.Y"`) and/or migrated rows (`role: "MIGRATED_TO_S2"`).
2. **Non-Externalizable**: `unifiedNodes` serialization, `isRowSectionRestructuredByAgent`, `materializeRestructuredRowItems`, and `preGridHeaderItem` write ops are core `L2` state-machine pipelines; L1 schemas cannot control JS field stripping inside `buildUnifiedClassificationNode` or `production-orchestrator.js`.
3. **Universal Invariant**: Serialization across pipeline stages MUST be lossless for structural tokens (`seq`) and migration state (`MIGRATED_TO_S2`); a migrated node cannot both be excluded from `existingBodyCount` and counted in `submittedBodyCount`, nor can a missing `node.seq` erase an identical existing item's `seq`.
4. **>=2 Orthogonal Scenarios**:
   - Positive Example (MSDS S3 CN & EN): Source `["3.1产品类型：", "混合物"]`, `["3.2成分", "", ""]`, `MIGRATED_TO_S2` footnote -> CN outputs `3.1\t产品类型：`, `3.2\t成分：`; EN outputs `3.1\tProduct type:`, `3.2\tIngredients`.
   - Orthogonal Heterogeneous Example (Generic BOM Section 5): `["5.1 Assembly:", "Unit A"]`, `["5.2 Parts", "", ""]`, `MIGRATED_TO_S2` regulatory note -> Stage A exports `seq: "5.1"`, `seq: "5.2"`, `roleParamsKey: "MIGRATED_TO_S2"`; Stage B preserves `5.1` & `5.2` and leaves migrated note excluded.
   - Boundary / Counter-Example: Agent explicitly restructures a row and clears `seq: null` alongside modified text/structure -> explicit `node.seq === null` (vs `undefined`) or non-sequenced role does not force `matchedExisting.seq`.
- **Q3 `if` & Counter-examples**:
  - `if (rawNode.seq !== undefined && rawNode.seq !== null && String(rawNode.seq).trim() !== '')` -> preserves explicit sequence strings in `buildUnifiedClassificationNode` without inventing sequences for unnumbered rows.
  - Legacy migrated exclusion in `isRowSectionRestructuredByAgent`: `(n.roleParamsKey || n.role) === 'MIGRATED_TO_S2' || (existingByRowIdx.get(String(n.rowIndex))?.role === 'MIGRATED_TO_S2' && n.restructuredByAgent !== true && normText(n) === normText(existing))` ->
    - **FP Probe**: Does a genuinely restructured section where Agent adds a new body row pass? **YES**, new row differs from any `MIGRATED_TO_S2` item (`submittedBodyCount` increases -> `true`).
    - **FN Probe**: Does an untouched pre-fix or new `classification.json` with a migrated note trigger restructure? **NO** (`submittedBodyCount === existingBodyCount` -> `false`).

### Fix B (`[ISSUE-40]`): Symmetrical Source-Grounded Non-Haz S2 Verification (`auditNonHazS2SourceGrounding`)
1. **Context Stripping**: Removes hardcoded `"Hydroxy acrylic polymer GHS classification"`, `"Please note the following substance"`, `"neutralizing agent"`, and fixed `{H412, H315, H332, H317}` list; instead compares all `\b(?:H|EUH)\d{3}[A-Za-z+]*\b` tokens, product-level GHS category statements, and anchored section boundaries directly against Source (`srcDoc` S2 + S3).
2. **Non-Externalizable**: `lint_source_grounding.mjs` IS the deterministic `L2` verification oracle auditing Stage B outputs against Stage 1 Source.
3. **Universal Invariant**: For any non-hazardous mixture deliverable, S2 outputs MUST NOT introduce any H/EUH code or GHS hazard category absent from the source document, and product-level classification lines MUST remain negative (`None`/`Not applicable`/`Not classified`/`无`/`不适用`).
4. **>=2 Orthogonal Scenarios**:
   - Positive Example (`PA-3395` / mixed-component disclosure): Source S3 contains `< 2.0%` + `{H226, H332, H312, H314, H335}` migrated into CN & EN S2 -> EN product-level `GHS hazard category: None`, anchored outline boundary doesn't truncate on `2.0%`, all EN S2 H-codes are a subset of Source H-codes -> **PASS**.
   - Orthogonal Heterogeneous Example (Clean non-haz dispersion, zero source H-codes): Source has no H-codes; template leaks `"H302"` or `"Category 2"` -> even without any hardcoded polymer/phrase list, `extraEnHCodes` (`["H302"]`) or positive category triggers **`LINT-S2-01` FAIL**.
   - Boundary / Spoof Counter-Example: Deliverable includes `"Please note the following substance: H412 Category 3"` when source only declared `H332` -> `[H412] \ srcAllowedHCodes` catches spoofed H-code -> **FAIL**.

---

## 3. Agent-Proxy Equivalence Contract (Axiom 89)
- Re-govern `PA-3395` Context 2 translations with only `[OBSERVATION-C]` spacing refinement (`+50 °C` / `-5 °C` in S14 EN), keep `"保持原文原貌"` 100% intact, run Stage B (no `--skipAudit`) -> `lint:grounding` (both Guanzhi & Guocai pairs exit `0`) -> Stage 06 + OOXML + full PDF PNG visual verification -> `--verifyAuditReports` before archiving.
