# Change: OrthoAudit Batch 1 — 底座防回流、静态门禁硬化与 L2 通用引擎层止血

## Why
1. 当前仓库虽然 `npm run lint` 返回 0 违规，但 `/ortho-audit` 实测发现存在“假绿灯”：`lint_code_invariants.mjs` 遗漏了多个 L2 核心模块，且未拦截型号字面量、魔数阈值、`s === N` 分支与静默 `catch {}`。
2. `web/src/ooxml-io.js`、`web/src/template-editor.js`、`web/src/audit-planner.js`、`web/src/production-orchestrator.js` 与 `web/src/universal-mechanical-audit.js` 中仍存在具体型号、固定章节几何常数、16 章节专有脚本直接 `import`、DB 模块直连及 `<= 560` 魔数上限。
3. 为防止“去硬编码 → 产出功能失效 → 再次写回硬编码”的恶性循环，必须采用**能力等价迁移（L2 通用原语 + L1 声明式规则/IoC 注入）**，并同步建立 **Parity 等价快照校验 + 异构夹具双测 + 硬化静态门禁**。

## What Changes
- **`[ISSUE-10]` 分层口径对齐**：在根目录 `AGENTS.md` 显式补齐 `Ps-openspec` L0–L4 五层定义、Class A–D 红绿灯及与 `msds-engine-architecture-governance` 三层口径的映射。
- **`[ISSUE-01]` 静态门禁硬化**：扩展 `web/scripts/lint_code_invariants.mjs`，将全部 L2 核心模块纳入检测，新增固定型号正则、章节分支、`420/560/80.28` 魔数与静默 `catch {}` 拦截。
- **`[ISSUE-09]` 防回流 Parity 与异构双测**：建立标准 MSDS 样本改造前后等价校验及异构模板（非 16 节 / 大缩进层级）Zero-Source-Diff 测试。
- **`[ISSUE-02]` 净化 `ooxml-io.js`**：移除 `PEA-4139`、`P修订日期` 及中文产品标签词硬编码，改为消费 `headerFooterTopology.placeholderTokens` 与外部注入的 `modelSlotMatchers`。
- **`[ISSUE-03]` 净化 `template-editor.js`**：将 `[象形图|Pictogram]` 跨文档绘图迁移原语泛化为消费外部 `mediaSlotRules`（默认仍兼容现有领域包配置）。
- **`[ISSUE-04]` 解耦 `audit-planner.js` 与 `production-orchestrator.js`**：移除对 `../scripts/` 专有 16 章节审计脚本及 `user-config-db.js` 的硬编码 `import`，改为 IoC 注入 `domainAuditors` 与 `l1ConfigProvider`；移除 `80.28` / `960/1200/240` / `23/15` 等固定常数，修复静默 `catch (e) {}`。
- **`[ISSUE-05]` 净化 `universal-mechanical-audit.js`**：移除 L715/L736 的 `<= 560` 缩进魔数上限，改为消费 `EffectiveTopology` 动态计算的合法缩进层级上限。

## Non-Goals
- 本批次不修改 L3/ACL 层（`context-governor.js`、`msds-source-semantic-adapter.js`、`msds-handoff.js`）及 L4 门面层（`mcp-server.js`、`msds-api-controller.js`、`main.js`），上述留待 Batch 2 与 Batch 3 独立推进。
