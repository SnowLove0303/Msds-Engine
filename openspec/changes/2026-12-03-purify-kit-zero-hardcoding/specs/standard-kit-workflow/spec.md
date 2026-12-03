## ADDED Requirements

### Requirement: Zero Hardcoding in Standard Workflow Kit
The Standard Workflow Kit (`体系交接文档/MSDS_Studio_Agent_Test_Kit/`) SHALL NOT contain hardcoded business literals, specific product model codes, specific company names, fixed section/format counts, or hardcoded layout geometry constants (`dxa`/`twips`/`pt`). All instance-specific rules, presets, naming patterns, and label/translation policies SHALL reside exclusively in the L1 User Data Policy Layer (`user_config.db`, `legal-invariants-oracle.json`, external profile/preset registries).

#### Scenario: New Agent reads Kit for any domain or company preset
- **WHEN** a new Agent reads `README_FOR_AGENT.md` and `skill/SKILL.md`
- **THEN** the Agent learns how to query L1 presets (`--listPresets`), naming patterns (`--listNamingPatterns`), governance context (`GET /api/msds/user-governance-context`), and L2 template topology (`--buildTopology` / `EffectiveTopology`) dynamically, with zero hardcoded model/company/geometry assumptions.

### Requirement: Single Canonical Production & Audit Entrypoint
`README_FOR_AGENT.md`, `Kit/skill/SKILL.md`, and `.agents/skills/msds-studio/SKILL.md` SHALL be synchronized and SHALL expose only one canonical production workflow (`run_standard_production.mjs --prepareOnly` -> Agent Context 2 review -> `--approveContext2` -> `run_three_task_audit_prep.mjs` -> 3-task Agent audit -> `--verifyAuditReports`). Legacy conflicting entrypoint recipes SHALL be removed.

#### Scenario: Skill and README consistency check
- **WHEN** `Kit/skill/SKILL.md` and `.agents/skills/msds-studio/SKILL.md` are compared
- **THEN** they are 100% synchronized and contain no conflicting legacy production commands.

### Requirement: Self-Contained Three-Task Audit & Oracle Guidance
The Kit SHALL provide explicit structural templates/checklists for the three required Agent audit reports (`<MODEL>_content_audit_report.md`, `<MODEL>_topology_audit_report.md`, `<MODEL>_final_audit_report.md`) and SHALL explicitly point Agents to the L1 legal invariants oracle (`web/src/audit/legal-invariants-oracle.json`), cognitive audit manual (`docs/MSDS_AGENT_COGNITIVE_AUDIT_MANUAL.md`), and Context 2 classification skill without conflicting local rule overrides.

#### Scenario: Agent executes three-task audit and passes lint:audit
- **WHEN** a new Agent generates the three audit `.md` reports following the Kit templates and oracle index
- **THEN** `node run_standard_production.mjs --verifyAuditReports` passes with Exit Code `0` and zero false-positive oracle violations.
