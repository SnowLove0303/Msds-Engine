# Design: Context 2 机械+Agent 协同分类器与门禁闭环

## 1. 协同数据流
```text
Verified Context 1
  └─> [L2 通用规则 + L1 用户测量/映射] 机械预处理
        └─> <model>_context2_classification.json (isMechanicalPreprocessingOnly: true, 逐项 PENDING_AGENT_CONFIRM)
        └─> <model>_context2_review.md (含机械提案依据、L1 命中、冲突标红)
  └─> [硬阻断] 严禁预处理包直接流入编辑器！
  └─> [L3 Agent 逐项确认与修改]
        ├─ 形态 A: 提交 <model>_context2.md + 确认参数 (CONTEXT2_PARAMS)
        └─ 形态 B: 提交逐项确认/修改后的正式 <model>_context2_classification.json
  └─> [L2/L3 机械门禁] verifyAgentContext2Submission(context1, submission)
        ├─ FAIL -> 阻断并列出未逐项确认条目 / 事实指纹缺失 / 层级错误
        └─ PASS -> 落盘 <model>_context2_verification.json -> 正式 Context 2 流入编辑器
```

## 2. 模块权责
- **`web/src/context-universal-governor.js`（L2 通用）**：
  - `buildMechanicalClassificationProposal(node, l1Context)`：基于加粗、序号、缩进、标点等通用特征生成 `mechanicalProposal` 与 `conflictFlags`。
  - `verifyAgentContext2Submission({ context1, classificationSubmission, context2MdText, confirmedParams })`：统一校验双形态提交（解析 `Context2.md` 内 `CONTEXT2_PARAMS` 或 JSON 正式包、检查逐项 `confirmedByAgent === true`、校验事实指纹与父子层级）。
- **`web/src/production-orchestrator.js`（L3 编排）**：
  - Stage A (`prepareOnly`) 产出带 `mechanicalProposal` 与逐项 `agentReview` 的预处理包。
  - Stage B (`approveContext2`) 强制调用 `verifyAgentContext2Submission`；未通过则阻断编辑器写入。
- **Kit 工作流包（`标准化流程/MSDS_Studio_Agent_Test_Kit/`）**：
  - `run_standard_production.mjs` 新增 `--verifyContext2` 与 `--context2Md=<path>`，并在 `--approveContext2` 强制开启 `requireContext2AgentSubmission: true`。
  - 更新 `README_FOR_AGENT.md`、`skill/SKILL.md`。
