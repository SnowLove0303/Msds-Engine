## ADDED Requirements

### Requirement: 通用模板解析一致性与 Fail-Fast
`inspectTemplateSchema` 与 `createWorkSession` MUST 共享同一模板解析优先级（用户库记录 -> 物理文件路径 `fs.existsSync` -> 显式注册表 `TEMPLATE_LIBRARY`），且在显式传入无效 `templateKey` 或不存在路径时 MUST 立即抛出明确错误，严禁静默回退至其他默认模板。

#### Scenario: 传入物理文件路径检查 EN 模板 Schema
- **WHEN** 调用 `inspectTemplateSchema(resolveDefaultTemplate('en'))`
- **THEN** 返回该英文物理模板自身的 Section 拓扑（`language === 'en'`，Section 1 行数与该文件实际表格行数一致），不得静默回退到中文母版。

#### Scenario: 传入不存在的模板 Key 或路径
- **WHEN** 调用 `inspectTemplateSchema('NON_EXISTENT_TEMPLATE_KEY')`
- **THEN** 抛出包含 `Template not found` 的明确错误，不得返回其他模板的 Schema。

### Requirement: CLI 需求确认参数与文档契约对齐
`run_standard_production.mjs` MUST 同时支持 `--confirmRequirements` 无值开关与 `--confirmRequirements=true|false` 赋值写法；`production-orchestrator.js` 的门禁提示与 `README_FOR_AGENT.md` 的标准示例 MUST 保持一致。

#### Scenario: 新 Agent 照抄 README_FOR_AGENT.md 执行 Stage A 与 Stage B
- **WHEN** Agent 按 `README_FOR_AGENT.md` 两段式示例命令执行
- **THEN** 均包含 `--confirmRequirements`，不会被 `[WORKFLOW_REQUIREMENTS_CONFIRMATION_REQUIRED]` 阻断。
