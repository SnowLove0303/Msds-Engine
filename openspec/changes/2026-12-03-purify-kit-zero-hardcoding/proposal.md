# Proposal: Purify Standard Workflow Kit (Zero Hardcoding & L1/L2 Orchestration Guide)

## Why
Audit of `体系交接文档/MSDS_Studio_Agent_Test_Kit/` revealed 6 systemic gaps (`[ISSUE-01]`..`[ISSUE-06]`):
1. **Entry & Skill Drift**: `README_FOR_AGENT.md` prescribes `run_standard_production.mjs` two-stage gating, while `Kit/skill/SKILL.md` still advertises 3 conflicting legacy entrypoints (`msds_govern_context2`, `produce_standard_deliverables.mjs`, `msds_batch_export_eight`), and `.agents/skills/msds-studio/SKILL.md` lags behind `Kit/skill/SKILL.md`.
2. **Rule Conflicts**: `README_FOR_AGENT.md` contradicts `legal-invariants-oracle.json` (`INV-S1-01` CN 1.1 blank value vs. filled model) and omits controlled LibreOffice PDF fallback behavior in `pdf-converter.js`.
3. **Audit & Context 2 Self-Containment Gaps**: Kit lacks standard templates/checklists for the 3 required audit `.md` reports, omits direct references to `legal-invariants-oracle.json` and `MSDS_AGENT_COGNITIVE_AUDIT_MANUAL.md`, and links `context2-content-classification/SKILL.md` via fragile external relative path.
4. **Hardcoding Leakage in Standard Kit**: Kit documents and `run_standard_production.mjs` contain specific product models (`HPU-7651`, `PA-3654`, `OS-8970`, etc.), specific companies (`冠志`, `国彩`), specific phrases (`soap and plenty of water`, `（一次接触/反复接触）`, `未被分类`), and fixed geometry numbers (`420/560 dxa`, `480/840 twips`, `9795 dxa`, `80.28pt`).
5. **Insufficient L1 Policy + L2 Universal Tooling Playbook**: Kit does not clearly teach a new Agent how to query L1 user data policy (`--listPresets`, `--listNamingPatterns`, `/api/msds/user-governance-context`, `legal-invariants-oracle.json`) first and then drive L2 universal tools (`run_standard_production.mjs`, `run_three_task_audit_prep.mjs`, `msds_mcp_gateway.mjs`).
6. **Workspace Hygiene**: `Kit/output/` and `Kit/temp_sessions/` contain historical run artifacts and transient files.

## What Changes
- **Zero-Hardcoding Standard Kit**: Remove all model/company/phrase/geometry hardcoding from `Kit/README_FOR_AGENT.md`, `Kit/skill/SKILL.md`, and `run_standard_production.mjs` (moving/keeping any instance-specific policy exclusively in L1).
- **Single Canonical Workflow & Synced Skills**: Unify `Kit/README_FOR_AGENT.md`, `Kit/skill/SKILL.md`, and `.agents/skills/msds-studio/SKILL.md` onto the single `run_standard_production.mjs` two-stage + three-task audit flow, removing legacy entrypoint cards.
- **L1 Policy + L2 Universal Tooling Guide**: Add an explicit "How to Use L1 Policy Layer + L2 Universal Layer" section covering preset/naming/governance/template/topology discovery and execution.
- **Self-Contained Three-Task Audit Templates & Oracle Index**: Embed standard structures for `<MODEL>_content_audit_report.md`, `<MODEL>_topology_audit_report.md`, and `<MODEL>_final_audit_report.md`, plus explicit references to `legal-invariants-oracle.json`, `MSDS_AGENT_COGNITIVE_AUDIT_MANUAL.md`, and `context2-content-classification/SKILL.md`.
- **Kit Hygiene**: Clean historical `Kit/output/` and `Kit/temp_sessions/` caches.

## Impact
- Affected areas: `体系交接文档/MSDS_Studio_Agent_Test_Kit/` (`README_FOR_AGENT.md`, `skill/SKILL.md`, `run_standard_production.mjs`, `templates/` or docs, `output/`, `temp_sessions/`), `.agents/skills/msds-studio/SKILL.md`, and `web/scripts/lint_code_invariants.mjs` (or Kit lint check).
- Core L2 engine (`web/src/*`) requires **zero** business-rule changes.
