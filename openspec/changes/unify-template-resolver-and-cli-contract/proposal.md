# Change: unify-template-resolver-and-cli-contract

## Why
1. **模板解析路径裂脑（Split-Brain）与静默回退**：`web/src/template-editor.js` 中 `createWorkSession` 支持传入物理文件路径（`fs.existsSync`），但 `inspectTemplateSchema` 缺失文件路径分支且在未命中 `TEMPLATE_LIBRARY` 时静默回退至 `TEMPLATE_LIBRARY[firstKey]`（中文 10 行母版）。当 `production-orchestrator.js` 在 `--presets=none` 模式下将 `resolveDefaultTemplate('en')` 返回的文件路径传给两者时，`compileTopologyOps` 按中文 10 行拓扑编译操作指令，而实际执行在英文 9 行母版上，导致 `Row 9 not found in Section 1` 事务回滚中断。
2. **CLI 参数与文档契约不一致**：`production-orchestrator.js` 报错提示 `传入 confirmRequirements=true`，而 `run_standard_production.mjs` 仅识别无值开关 `--confirmRequirements`，且 `README_FOR_AGENT.md` 两段式标准示例遗漏该参数，导致新 Agent 照抄文档在 Stage A 即被拦截。

## What Changes
- **统一通用模板解析器**：在 `web/src/template-editor.js` 中抽离通用模板解析逻辑，统一支持用户配置库（`user_templates`）、显式文件路径（`fs.existsSync`）与内建注册表（`TEMPLATE_LIBRARY`），并在显式 `templateKey` 未命中时直接显式报错（Fail-Fast），彻底消除静默回退。
- **对齐 CLI 参数解析与文档示例**：
  - `run_standard_production.mjs` 同时兼容 `--confirmRequirements` 与 `--confirmRequirements=true|false`。
  - `production-orchestrator.js` 报错文案与 `README_FOR_AGENT.md` CLI 两段式标准示例全部对齐 `--confirmRequirements`。
- **补充回归单测**：覆盖文件路径模板的 `inspectTemplateSchema` 与 `createWorkSession` 一致性及未命中显式报错行为。

## Impact
- **Affected specs**: `template-resolution`, `standard-cli-contract`
- **Affected code**:
  - `web/src/template-editor.js`
  - `web/src/production-orchestrator.js`
  - `标准化流程/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs`
  - `标准化流程/MSDS_Studio_Agent_Test_Kit/README_FOR_AGENT.md`
  - `web/tests/template-resolver-consistency.test.mjs` (new)
