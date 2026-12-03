# Design: OrthoAudit Batch 1 — L2 Purification & Anti-Regression Architecture

## 1. 三元分账与 Class A–D 边界（Axiom 84）
| 资产类别 | 本次归属模块/配置 | 允许内容 | 禁令 |
| :--- | :--- | :--- | :--- |
| **Engine Primitives (`[Engine Core]` / L2)** | `ooxml-io.js`, `template-editor.js`, `audit-planner.js`, `production-orchestrator.js`, `universal-mechanical-audit.js` | 纯参数化替换、Drawing 迁移原语、IoC 审计/配置槽位、拓扑上限推导 | 零型号字面量、零中文业务词、零固定几何魔数、零静默 `catch`、零直接 `import ../scripts/` |
| **Pluggable Schema (`[Pluggable Schema]` / L1)** | `packs/msds-chemical-domain-pack.json`, `Template Profile`, `user_config.db` | `placeholderTokens`, `modelSlotMatchers`, `mediaSlotRules`, `domainAuditors` 注册与 `sectionAuditExpectations` | 不承载 OOXML DOM 手术算法 |
| **Sample Fixtures (`[Fixture/Test]`)** | `web/tests/` 回归测试与异构夹具 | 标准 16 节 MSDS Parity 校验 + 非 16 节/大缩进异构变体测试 | 与引擎源码物理隔离 |

## 2. Axiom 85 四维通用性论证（所有 L2 源码改动前置审查）
1. **情境剥离成立性**：剥离具体型号（`PEA-4139`）、具体媒体词（`象形图`）、具体章节数（16 节）与具体母版标尺（`560 dxa` / `80.28 pt`）后，L2 仅保留“令牌集合替换”“通用 `<w:drawing>` 槽位迁移”“IoC 审计器调用”“动态拓扑边界校验”四项通用机制，100% 成立。
2. **不可外部化理由**：XML `<w:t>` 替换循环、`<w:drawing>` 跨文档节点克隆、流水线审计生命周期调度与拓扑数值边界比较属于纯算法/DOM 执行原语，无法放在 JSON 配置中运行，必须驻留 L2。
3. **通用不变量声明**：
   - 任何模板替换必须显式消费外部 `placeholderTokens`，缺失时不猜测；
   - 任何跨文档媒体迁移必须显式消费 `mediaSlotRules`；
   - 任何领域审计与持久化读写必须通过 IoC 注入，禁止 L2 反向静态 `import`；
   - 任何缩进与几何期望必须由 `EffectiveTopology` 动态推导，异常禁止静默吞没。
4. **$\ge 2$ 正交场景验证**：
   - 场景 A：标准 16 节 MSDS 母版（含 `PEA-4139` 页眉、象形图、标准缩进）Parity 等价通过；
   - 场景 B：异构非 16 节模板（自定义占位符 `DEMO-001`、`[Logo]` 媒体槽位、一级缩进 `640 dxa > 560`）在 L2 `git diff == 0` 前提下跑通。

## 3. 逐项问题原子改造设计（`[ISSUE-01..05, 09, 10]`）

### `[ISSUE-10]` `AGENTS.md` 分层口径对齐
- **改动**：在根目录 `AGENTS.md` 补充 L0–L4 五层与 Class A–D 红绿灯条款，并明确与 `.agents/skills/msds-engine-architecture-governance/SKILL.md` L1–L3 三层口径的对应关系。

### `[ISSUE-01]` `web/scripts/lint_code_invariants.mjs` 门禁硬化
- **改动**：将 `audit-planner.js`、`production-orchestrator.js`、`template-editor.js` 纳入 `PURIFIED_L2_CORE`；扩展规则检测 `PEA-4139` 等示例型号正则、`80.28`/`560`/`420` 魔数及空 `catch` 块。

### `[ISSUE-02]` `web/src/ooxml-io.js` 占位符与标签嗅探去硬编码
- **输入/判定/输出**：
  - `updateHeaderFooterData(engine, next, options)` 接收 `options.placeholderTokens`（默认从 `engine.headerFooterData?.placeholderTokens` 或调用方注入），不再写死 `/PEA-4139/` 与 `P修订日期`；
  - `extractProductModelFromEngine(engine, options)` 接收 `options.slotMatchers` 与 `options.placeholderDenyList`（空时仅做通用编码结构提取，不写死中文行业词表）。
- **正例/反例**：传入 `placeholderTokens: ['DEMO-001']` 替换成功；未传时仅更新结构化页眉表格单元格，不盲替正文。

### `[ISSUE-03]` `web/src/template-editor.js` 富媒体槽位泛化
- **输入/判定/输出**：`writeFullWidthSection` 接收 `options.mediaSlotRules`（如 `[{ pattern: /\[(?:象形图|Pictogram)\]/i }]`）；仅当外部传入或 `l1Policy.mediaSlotRules` 配置了规则时执行 `<w:drawing>` 提取迁移。
- **正例/反例**：MSDS 领域包传入象形图规则正常迁图；未配置且文本无媒体槽位时直接走文本渲染。

### `[ISSUE-04]` `web/src/audit-planner.js` & `web/src/production-orchestrator.js` IoC 解耦与去常数
- **输入/判定/输出**：
  - `audit-planner.js` 移除 `../scripts/audit_16_sections_bilingual_fidelity.mjs` 静态 `import`，改为 `options.bilingualFidelityAuditor` 注入；`planAuditTargets` 从 `options.effectiveTopology` 与 `options.l1Policy` 读取各节期望，移除 `80.28`、`960/1200/240`、`23/15` 与 `'危险'`；L143 `catch (e)` 改为显式 `assert(false, ...)` 或记录到 `results.warnings`；
  - `production-orchestrator.js` 移除 `runMasterMsdsAudit`、`runBipolarBilayerAudit`、`audit16SectionsBilingualFidelity` 及 `userConfigDb` 直接 `import`，改为从 `options.domainAuditors` 与 `options.l1ConfigProvider`（默认由 L4 入口 `msds-api-controller.js` / CLI 注入）消费。

### `[ISSUE-05]` `web/src/universal-mechanical-audit.js` 动态缩进上限
- **输入/判定/输出**：L715 与 L736 的 `560` 改为从 `docMultiColTabDxa` / `roleProfileSource?.outlineAlignmentPolicy?.indentTiersDxa` 动态推导的最大合法层级上限 `maxValidIndentTierDxa`。

### `[ISSUE-09]` Parity 等价与异构双测回归
- **新增测试**：在 `web/tests/` 新增 `test_l2_purification_parity_and_heterogeneous.mjs`，验证标准 16 节行为等价 + 异构非 16 节（`640 dxa` 缩进 + `DEMO-001` 占位符 + `[Logo]` 槽位）零改码通过。

## 4. 双清单（拟变范围 vs 保持现状承诺）
- **拟变范围清单**：
  1. `AGENTS.md`（规则对齐）
  2. `web/scripts/lint_code_invariants.mjs`（门禁硬化）
  3. `web/src/ooxml-io.js`（L2 去字面量）
  4. `web/src/template-editor.js`（L2 媒体槽位泛化）
  5. `web/src/audit-planner.js`（L2 IoC 与去常数、去静默吞错）
  6. `web/src/production-orchestrator.js`（L2 IoC 解耦，L4 调用方同步注入默认提供者）
  7. `web/src/universal-mechanical-audit.js`（L715/L736 动态上限）
  8. `web/tests/test_l2_purification_parity_and_heterogeneous.mjs`（Parity 与异构双测）
- **保持现状承诺清单**：
  - 本批次**绝不修改** `context-governor.js`、`msds-source-semantic-adapter.js`、`msds-handoff.js`、`mcp-server.js`、`main.js`、`web/public/templates/*` 及 `web/src/legacy/*`。
