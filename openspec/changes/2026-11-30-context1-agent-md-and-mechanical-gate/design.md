# Design: Context 1 -> Agent Context1.md -> 机械确认闭环

## 1. 数据流设计
```text
Source DOCX
  └─> [L3 Machine] recognizeDocumentUniversal()
        └─> <model>_context1_universal.json (100% 文本 + runs.bold + numbering + indent + table topology)
  └─> [L3 Agent] 读取 JSON，按原文排版生成 <model>_context1.md
        └─> 保留 **加粗**、原始序号、缩进/对齐/合并跨度参数，观感尽量贴近原文
  └─> [L2/L3 Machine Gate] verifyContext1Markdown(universalJson, context1Md)
        ├─ FAIL -> 返回缺失项/加粗失真/序号失真清单，阻断进入 Context 2 / Stage B
        └─ PASS -> 生成 <model>_context1_verification.json (verifiedByMachine: true, digest)
  └─> [L3 Stage A/B] Context 2 治理与产出
```

## 2. 模块权责划分
- **L3 识别 (`web/src/recognition-engine.js`)**：
  - 增强 `extractParagraphDetails(p)`：提取 `runs`（含 `bold`、`italic`、`fontFamily`、`fontSizePt`）、`indent`（`leftDxa`、`hangingDxa`、`firstLineDxa`）、`numbering`（`numId`、`ilvl`、`explicitPrefix`）、`spacing`。
  - 新增纯函数 `verifyContext1Markdown(universal, markdownText)`（可同时被 L2 机检、Orchestrator 与 Kit CLI 调用）。
  - 保留 `serializeUniversalToMarkdown(universal)` 仅作为「参考骨架/草稿辅助」，并在输出中显式标记需由 Agent 审定产出。
- **L3 编排 (`web/src/production-orchestrator.js`)**：
  - Stage 2 产出 `universal_recognition.json` 后，若已存在 `context1MdPath`，调用 `verifyContext1Markdown` 生成核销状态；
  - 在 Stage B 门禁中校验 `context1Verification.passed === true`（可通过传入 `context1MdPath` 或已核销凭证放行）。
- **Kit CLI 与文档 (`标准化流程/MSDS_Studio_Agent_Test_Kit/`)**：
  - `run_standard_production.mjs` 新增 `--verifyContext1` 与 `--context1Md=<path>` 参数，支持 Agent 生成 `Context1.md` 后直接回传机械确认并落盘 `<model>_context1_verification.json`。
  - 同步更新 `README_FOR_AGENT.md` 与 `skill/SKILL.md`，将「机器识别 JSON -> Agent 产出 Context1.md -> 回传机械确认」写入标准必经步骤。
- **规范与云端导图**：
  - 更新 `.agents/skills/msds-engine-architecture-governance/SKILL.md` 及云端 Xmind 导图 `TiZ88opP`。
