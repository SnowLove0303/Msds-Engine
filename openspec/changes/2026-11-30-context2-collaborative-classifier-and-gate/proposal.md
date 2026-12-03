# Proposal: Context 2 机械+Agent 协同分类器与正式结果回传硬门禁

## 1. 背景与问题
当前 Context 2 流程存在以下架构与门禁缺口：
1. 机械预处理生成的 `classification.json` / `review.md` 缺少**通用规则提案依据、置信度、L1 策略命中标记与冲突原因**，Agent 无法高效审校。
2. 缺少**逐项确认硬门禁**：`__review_meta__.reviewedByAgent` 仅是一个全局布尔值，未校验每个条目是否经过 Agent 逐项确认，且缺少对「机械预处理结果禁止直接流入编辑器」的底层强制阻断（目前仅在 Kit 外层做部分检查）。
3. 尚未支持 **Agent 双形态正式提交**：① Agent 回传 `Context2.md` + 确认参数；② Agent 修改并提交正式 `Context2` 结构化结果。

## 2. 通用性论证（Axiom 85）
- **情境剥离成立性**：协同分类器的通用规则（加粗、缩进、序号、行列跨度、标点分号冲突检测）、逐项确认状态机、双形态回传校验器（事实指纹守恒 + 父子层级合法性）完全基于结构化特征与通用 Schema，零企业名、零固定章节数、零行业词表硬编码。
- **不可外部化理由**：L2 通用结构提案计算与机械阻断门禁属于核心处理逻辑与安全边界，不可外部化为纯配置；具体的测量阈值、标签映射与纠偏规则仍保留在 L1 `user_config.db` 外部注入。
- **通用不变量声明**：任何未经过 Agent 逐项确认并回传正式版本的结果，绝对禁止流入编辑器（`compileTopologyOps` / DOCX 写入）。
- **正交场景验证**：覆盖形态 A（Agent 回传 `Context2.md` + 确认参数）、形态 B（Agent 逐项确认/修改正式 `Context2` JSON）、负向拦截（直接用机械预处理结果流入、存在未逐项确认条目、事实指纹丢失）。

## 3. 目标与范围
1. 增强 L2 `context-universal-governor.js`：新增通用结构提案生成器（附带 `mechanicalProposal`：`ruleSource`、`confidence`、`l1PolicyApplied`、`conflictFlags`），以及 Agent Context 2 正式回传校验器 `verifyAgentContext2Submission`（支持 `Context2.md + params` 与正式 `Context2` JSON 双形态）。
2. 增强 L3 `production-orchestrator.js`：Stage A 导出带逐项 `PENDING_AGENT_CONFIRM` 状态的预处理包；Stage B 强制校验 Context 2 确系 Agent 逐项确认的正式版本，否则硬阻断，禁止机械预处理结果直接流入编辑器。
3. 同步优化 Kit 工作流包（`run_standard_production.mjs`、`README_FOR_AGENT.md`、`skill/SKILL.md`）支持 `--context2Md` / `--verifyContext2` / `--classification`，并更新云端 Xmind 导图 `TiZ88opP`。
