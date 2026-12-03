# Proposal: Context 1 机器 100% 识别 + Agent 产出 Context1.md + 机械回传确认门禁

## 1. 背景与问题
当前 `production-orchestrator.js` 与 `recognition-engine.js` 中，Context 1 识别与 Markdown 序列化存在三处架构缺口：
1. `recognizeDocumentUniversal` 未完整保留段落级与 run 级原始排版参数（run 级加粗、缩进 `left/hanging/firstLine`、Word 编号 `numPr`/显式序号、段间距等）。
2. `Context1.md` 目前由机器函数 `serializeUniversalToMarkdown` 直接越俎代庖生成，未由 Agent 依据识别结果 JSON 负责产出并还原原文排版。
3. 缺少「Agent 产出 `Context1.md` -> 回传机械确认门禁」闭环，无法机械证明 Agent 切实履行了 `Context1.md` 产出职责且内容/参数 100% 完整。

## 2. 通用性论证（Axiom 85）
- **情境剥离成立性**：Context 1 识别、run 级/缩进/编号参数提取、`Context1.md` 生成协议及机械覆盖率/参数对账门禁完全基于 OOXML 物理结构与 Markdown/元数据解析，零企业名、零固定章节数、零业务词表。
- **不可外部化理由**：100% 无损参数提取与机械完整性校验属于 L2/L3 通用核心处理与门禁逻辑，不能外部化为静态配置。
- **通用不变量声明**：任意 N 节、任意表格/段落组合的源文档，其 `Context1.md` 必须 100% 覆盖 `universal_recognition.json` 中的全部非空文本单元、加粗 span、序号前缀及关键排版参数。
- **正交场景验证**：覆盖标准 16 节中英文 MSDS、非标合并单元格/缩进文档，以及缺失段落/丢失加粗/丢失序号的负向拦截测试。

## 3. 目标与范围
1. 增强 L3 `recognition-engine.js`，确保 `universal_recognition.json` 100% 提取并保留原始加粗（run 级）、序号（`numPr` 与前缀）、缩进与对齐等排版参数。
2. 确立工作流职责边界：机器负责 Context 1 100% 识别产出 JSON；Agent 负责依据 JSON 产出高保真 `Context1.md`（保留加粗、序号、排版参数，尽量贴近原文排版）。
3. 新增机械确认门禁（`verifyContext1Markdown`）并接入 `production-orchestrator.js` 与 `标准化流程/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs`（含 `--confirmContext1` / 自动门禁检查）。
4. 同步优化 Kit 工作流文档（`README_FOR_AGENT.md`、`skill/SKILL.md`）、架构治理 Skill 及云端 Xmind 导图（`TiZ88opP`）。
