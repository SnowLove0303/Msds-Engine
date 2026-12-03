# Tasks: Purify Standard Workflow Kit (Zero Hardcoding & L1/L2 Guide)

- [x] 1.1 Purge hardcoded model/company/phrase/geometry literals and legacy entrypoints from `体系交接文档/MSDS_Studio_Agent_Test_Kit/skill/SKILL.md` and sync 1:1 with `.agents/skills/msds-studio/SKILL.md`.
- [x] 1.2 Rewrite `体系交接文档/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md` with zero hardcoding, unified two-stage + three-task flow, explicit L1 Policy + L2 Universal Tooling usage guide, and aligned oracle/PDF channel notes.
- [x] 1.3 Add self-contained three-task audit report templates (`体系交接文档/MSDS_Studio_Agent_Test_Kit/AUDIT_REPORT_TEMPLATES.md`) covering Content, Topology, and Final audit reports plus Oracle & Context 2 checklist.
- [x] 1.4 Remove hardcoded instance-specific phrase regexes from `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs` (`--verifyAuditReports` `c3Failures`) while keeping structural/generic checks.
- [x] 1.5 Clean historical `Kit/output/` and `Kit/temp_sessions/` clutter and verify zero-hardcoding scan + `npm run lint` + `openspec validate --strict`.
