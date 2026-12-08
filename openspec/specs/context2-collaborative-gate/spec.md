# context2-collaborative-gate Specification

## Purpose
Define collaborative Context 2 preprocessing combining L2 structural rules with L1 user config data, strictly block unconfirmed mechanical drafts from entering the editor, and mandate formal Agent verification via `Context2.md` or per-item JSON review.
## Requirements

### Requirement: REQ-01 机械 + 用户数据协同预处理
- Stage A MUST 必须基于 L2 通用结构规则与 L1 用户数据（`user_config.db` 测量阈值、标签映射、治理策略）生成 Context 2 协同预处理包。
- 每个分类节点必须包含：
  - `mechanicalProposal`: `{ roleParamsKey, hierarchyLevel, confidence, ruleSource, l1Applied, conflictFlags }`
  - `agentReview`: `{ status: 'PENDING_AGENT_CONFIRM' | 'CONFIRMED' | 'MODIFIED', confirmedByAgent: false, note: '' }`
- 预处理包必须显式标记 `isMechanicalPreprocessingOnly: true` 与 `forbiddenForDirectEditorInput: true`。

#### Scenario: REQ-01 机械 + 用户数据协同预处理 verified
- **WHEN** validating behavior governed by `REQ-01 机械 + 用户数据协同预处理`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: REQ-02 机械预处理结果禁止直通下游（硬阻断）
- `production-orchestrator.js` Stage B（流入编辑器前）MUST 必须校验：
  - 严禁直接消费 `isMechanicalPreprocessingOnly === true` 且未经 Agent 逐项确认的预处理产物。
  - 若 `requireContext2AgentSubmission` 生效（Kit 标准生产默认开启，或提供了未确认的 `classification` / `context2Md`），存在任何 `confirmedByAgent !== true` 或 `status === 'PENDING_AGENT_CONFIRM'` 的节点，必须立即抛出 `[CONTEXT2_PER_ITEM_CONFIRMATION_REQUIRED]` 并列出未确认条目清单，严禁流入编辑器。

#### Scenario: REQ-02 机械预处理结果禁止直通下游（硬阻断） verified
- **WHEN** validating behavior governed by `REQ-02 机械预处理结果禁止直通下游（硬阻断）`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: REQ-03 & REQ-04 Agent 双形态正式结果回传与核验后流入编辑器
- SHALL 支持 Agent 通过以下两种正式形态之一回传 Context 2 正式结果：
  - **形态 A（`Context2.md` + 确认参数）**：Agent 提交 `<model>_context2.md`（含 `CONTEXT2_PARAMS` JSON 块或确认参数元数据 + 逐项确认列表）与确认参数文件，由 `verifyAgentContext2Submission` 解析并核验逐项确认状态、父子层级合法性与 Context 1 事实指纹守恒后，合成正式 Context 2 注入编辑器。
  - **形态 B（正式 `Context2` 结构化结果）**：Agent 修改并提交正式 `<model>_context2_classification.json`（`__review_meta__.reviewedByAgent === true` 且所有条目 `agentReview.confirmedByAgent === true`），经 `verifyAgentContext2Submission` 核验后流入编辑器。

#### Scenario: REQ-03 & REQ-04 Agent 双形态正式结果回传与核验后流入编辑器 verified
- **WHEN** validating behavior governed by `REQ-03 & REQ-04 Agent 双形态正式结果回传与核验后流入编辑器`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.

### Requirement: REQ-05 Kit 工作流包与导图同步优化
- `run_standard_production.mjs` SHALL 新增 `--context2Md=<path>` 与 `--verifyContext2` 支持，并在 `--approveContext2` 时强制执行逐项确认与正式版本校验。
- 同步更新 Kit `README_FOR_AGENT.md`、`skill/SKILL.md` 与云端 Xmind 导图 `TiZ88opP`。

#### Scenario: REQ-05 Kit 工作流包与导图同步优化 verified
- **WHEN** validating behavior governed by `REQ-05 Kit 工作流包与导图同步优化`
- **THEN** the module SHALL satisfy every requirement clause above cleanly.
