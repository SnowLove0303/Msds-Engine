# Design: Context-Aware Oracle Matching & Affirmative Report Row Isolation (`[ISSUE-42]`)

## 1. Tri-Partite Allocation (`Engine Primitives` / `Pluggable Schema` / `Sample Fixtures`)

| Layer / Role | Artifact Path | Classification | Responsibility |
| :--- | :--- | :--- | :--- |
| **L1 Pluggable Schema** | `web/src/audit/legal-invariants-oracle.json` | Class A/B (Data/Policy) | Defines `lintPolicy` (`affirmativeTableVerdicts`, `negativeDefectMarkers`) and per-invariant declarative `forbiddenAccusations` / `forbiddenAccusationRules` (`allOf`, `anyOf`, `noneOf`, `requireDefectContext`). |
| **L2 Engine Primitive (SSOT)** | `web/src/audit/oracle-matcher.js` (new cohesive module) | Class D (Universal Primitive) | Evaluates declarative rules (`allOf`/`anyOf`/`noneOf`/`requireDefectContext`) and classifies Markdown table affirmative verification rows vs defect statements using caller-injected `oracle` policy only. Contains zero domain/CAS/defect literals. |
| **L2 Consumers** | `web/scripts/lint_audit_false_positives.mjs`, `web/scripts/run_master_msds_audit.mjs` | Class D (SSOT Reuse) | Delegate all oracle matching to `oracle-matcher.js` (eliminating duplicate loops and adding CLI/self-test FP+FN coverage). |
| **Sample Fixtures** | Synthetic multi-domain audit markdowns & `tests/test_audit_oracle_matching.mjs` | Test Fixture | Verifies `PA-3395` (`5131-66-8`), `EC-1848` (`丙二醇甲醚` + `5131-66-8`), and non-chemical blind-swapped synthetic oracle rules (e.g. generic standard-code pair). |

> **Blind-Swap Verification Contract**: Replacing `legal-invariants-oracle.json` in tests with a completely synthetic non-MSDS oracle schema (custom domain terms, custom verdicts, custom `allOf`/`anyOf` rules) MUST execute identically with `git diff == 0` on `web/src/audit/oracle-matcher.js` and `web/scripts/lint_audit_false_positives.mjs`.

## 2. Axiom 85 Four-Dimensional Universality Proof (`L2` Modifications)
1. **Context Stripping (情境剥离成立性)**: Deleting `PA-3395` and `EC-1848` leaves `oracle-matcher.js` 100% valid: it only evaluates structural Markdown tables and Boolean combinations (`allOf`/`anyOf`/`noneOf`/`requireDefectContext`) over arbitrary token lists read from an external `oracle` object.
2. **Non-Externalizability (不可外部化理由)**: JSON files alone cannot parse Markdown pipe tables (`| cell | verdict |`) or evaluate multi-clause boolean predicates (`allOf` AND `anyOf` AND `noneOf` AND context flags); that execution engine must live in `L2`. Conversely, what counts as an affirmative verdict (`PASS`, `MATCH`), a negative defect marker (`缺陷`, `FAIL`), or an exempted conflicting pair (`5131-66-8` + `丙二醇甲醚`) IS externalized strictly into `L1`.
3. **Universal Invariant Declaration (通用不变量声明)**:
   - *Affirmative verification non-accusation invariant*: A structurally complete Markdown table row whose terminal verdict cell belongs to `lintPolicy.affirmativeTableVerdicts` and whose row text contains zero `lintPolicy.negativeDefectMarkers` is an affirmation record, never a defect accusation.
   - *Conjunctive rule invariant*: A rule `{ allOf, anyOf, noneOf, requireDefectContext }` matches `text` iff every token in `allOf` is present, `(anyOf.length === 0 || some token in anyOf is present)`, no token in `noneOf` is present, and `(!requireDefectContext || isFailedAssertion || some token in lintPolicy.negativeDefectMarkers is present in text)`.
4. **Orthogonal Scenario Verification ($\ge 2$ scenarios)**:
   - Scenario 1 (Chemical CAS coherence): `PA-3395` (`5131-66-8` with `丙二醇丁醚` in `PASS` row and S3/S11 disclosure prose) passes, while `EC-1848` `丙二醇甲醚 5131-66-8` mismatch accusation fails lint and `EC-1848` failed assertion in `run_master_msds_audit.mjs` triggers `[ORACLE_WHITELIST_PASS]`.
   - Scenario 2 (Orthogonal synthetic regulation/ISO oracle swap): Swapping in a synthetic non-CAS `oracle` with `allOf: ["ISO-9001"]`, `anyOf: ["LEGACY-1994"]`, `requireDefectContext: true` allows `"| Audit | ISO-9001 verified | PASS |"` and `"ISO-9001 certificate current"` while blocking `"缺陷：ISO-9001 为 LEGACY-1994 废止标准"` and `"| Audit | 缺陷：ISO-9001 与 LEGACY-1994 不符 | PASS |"`.

## 3. OrthoAudit Pre-Edit Q3 Check & Adversarial Probes
- Every conditional branch in `oracle-matcher.js` operates exclusively on structural Markdown tokens (`|`, `:---`), regex stripping of Markdown wrappers (`*`, `` ` ``), and array parameters from L1 `oracle` (`lintPolicy` / `forbiddenAccusationRules`).
- Missing `lintPolicy` fails safely or uses empty arrays (no hidden business literals injected in L2; fail-closed warning/error if `lintPolicy` malformed).
- **FP Probe**: `PA-3395` conservation table + S3/S11 disclosure note -> 0 false positives. `EC-1848` affirmative `| S3 | 丙二醇甲醚 5131-66-8 守恒 | PASS |` -> 0 false positives.
- **FN Probe**: Contradictory `| S3 | 缺陷：丙二醇甲醚 5131-66-8 错配 | PASS |` (contains `缺陷`/`错配` negative marker) -> **blocked**. Bare prose `"缺陷：1.1 产品名称值格留空"` -> **blocked**. Unrelated `乙醇 5131-66-8` coherence failure (`isFailedAssertion: true`) -> **not whitelisted**.

## 4. `[ISSUE-42]` Independent Atomic Scope
- Owned solely by `[ISSUE-42]` (no bundling with prior resolved issues `[ISSUE-40]`/`[ISSUE-41]`).
- `web/src/audit/four-layer-content-audit.js` remains untouched unless needed; existing `lint:code` and monolith bounds remain clean (zero additions to `>50 KB` monoliths).
