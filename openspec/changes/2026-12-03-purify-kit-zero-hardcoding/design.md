# Design: Purify Standard Workflow Kit (Zero Hardcoding & L1/L2 Guide)

## 1. Tri-Partite Accounting (Engine / Schema / Fixture) & Class A–D Boundary
- **Engine Primitives (L2 `web/src/*`)**: Unchanged (`git diff == 0`). All recognition, topology projection, editing, PDF conversion, and mechanical auditing already operate on parameterized `TemplateProfile` / `EffectiveTopology` and L1 providers.
- **Pluggable Schema / L1 Policy Layer**: `user_config.db` (presets, naming patterns, user policies, TM, label mappings), `web/src/audit/legal-invariants-oracle.json`, `Kit/presets/company_presets.json` (labeled explicitly as an external L1 sample fixture, not a hardcoded rule).
- **Standard Workflow Kit (L4 Documentation / Runner Entrypoint)**: `README_FOR_AGENT.md`, `Kit/skill/SKILL.md`, `.agents/skills/msds-studio/SKILL.md`, `run_standard_production.mjs`.
- **Classification**: **Class A / Class B (Documentation, Skill Sync & L1/L4 Entrypoint Alignment)** — zero business hardcoding allowed in Kit docs or `run_standard_production.mjs`.

## 2. Axiom 85 Four-Dimensional Universality Proof
1. **Context Stripping**: Removing model codes (`HPU-*`, `PA-*`, `PU-*`, `OS-*`), company names (`冠志`, `国彩`), specific phrases (`soap and plenty...`, `（一次接触/反复接触）`, `未被分类`), and fixed `dxa`/`twips`/`pt` numbers makes the Kit strictly domain- and customer-agnostic.
2. **Non-Externalizable Core**: Only the *process invariants* (two-stage Context 2 approval, source-grounding, L1-first querying, three-task audit, `--verifyAuditReports`) belong in the Kit; all instance values stay in L1.
3. **Universal Invariant**: `Kit = How to query L1 Policy Layer + How to drive L2 Universal Layer + How to verify with 3-Task Audit`.
4. **>= 2 Orthogonal Variants**:
   - **Positive Example**: Chemical SDS with Company Preset A + `zh,en` + `docx,pdf` -> Agent runs `--listPresets`, `--prepareOnly`, reviews Context 2 against `context2-content-classification/SKILL.md` + L1 `user-governance-context`, runs `--approveContext2`, runs `run_three_task_audit_prep.mjs`, writes 3 audit `.md` reports using Kit templates + `legal-invariants-oracle.json`, passes `--verifyAuditReports`.
   - **Orthogonal Variant**: Custom third-party template + single-language `en` + `docx` only + custom Company Preset C -> exact same Kit steps work without touching any file in `Kit/` or `web/src/`.
   - **Boundary / Negative Example**: If `run_standard_production.mjs` hardcodes specific Chinese phrases like `（一次接触/反复接触）` in `c3Failures`, an arbitrary non-CN or different-domain document check is coupled to one product's wording. Replacing/generalizing structural checks keeps L4 clean and delegates domain rules to L1 Oracle / `lint_audit_false_positives.mjs`.

## 3. Per-Issue Resolution Plan
- **`[ISSUE-01]`**: Remove legacy entrypoint blocks (`msds_govern_context2`, `produce_standard_deliverables.mjs`, `msds_batch_export_eight` shortcuts) from `Kit/skill/SKILL.md`; unify on `run_standard_production.mjs` + `msds_mcp_gateway.mjs` atomic tools; sync `Kit/skill/SKILL.md` and `.agents/skills/msds-studio/SKILL.md` 1:1.
- **`[ISSUE-02]`**: Align `README_FOR_AGENT.md` with `INV-S1-01` (delegate section-level rules to `legal-invariants-oracle.json` instead of hardcoding contradictory prose) and update PDF channel note to reflect `pdf-converter.js` (COM primary + controlled `normalizeDocxForLibreOfficePdf` LibreOffice path).
- **`[ISSUE-03]`**: Add `Kit/audit_templates/` (or inline structured templates in `README_FOR_AGENT.md` / `Kit/AUDIT_REPORT_TEMPLATES.md`) for Content, Topology, and Final audit reports, plus explicit index links to `legal-invariants-oracle.json`, `MSDS_AGENT_COGNITIVE_AUDIT_MANUAL.md`, and `context2-content-classification/SKILL.md`.
- **`[ISSUE-04]`**: Purge all hardcoded model codes, company names, specific product phrases, fixed format/section counts, and geometry magic numbers from `README_FOR_AGENT.md`, `Kit/skill/SKILL.md`, `.agents/skills/msds-studio/SKILL.md`, and `run_standard_production.mjs` (`c3Failures` hardcoded phrase regexes).
- **`[ISSUE-05]`**: Add a dedicated L1 + L2 Tooling Playbook table in `README_FOR_AGENT.md` showing exact CLI/API calls for L1 discovery (`--listPresets`, `--listNamingPatterns`, `/api/msds/user-governance-context`, `legal-invariants-oracle.json`) and L2 execution (`--recognizeOnly`, `--buildTopology`, `--prepareOnly`, `--approveContext2`, `run_three_task_audit_prep.mjs`, `--verifyAuditReports`).
- **`[ISSUE-06]`**: Clean historical `Kit/output/*` and `Kit/temp_sessions/*` clutter while preserving `source/` and `templates/` as clearly labeled sample fixtures.
