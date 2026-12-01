---
name: msds-engine-architecture-governance
description: "MSDS-Engine 项目级架构治理与标准化开发总控技能。任何针对 MSDS-Engine 的开发、重构、缺陷修复、性能优化或架构演进任务，均必须先读取并严格遵循本技能：锁定通用性准则、L1 用户数据与 L2 通用层边界、Browser/Node 运行时边界、核心模块权责拓扑、标准化研发闭环与持续演进要求。"
---

# MSDS-Engine 项目架构治理与标准化开发技能

> **强制启用原则**：本技能是 `MSDS-Engine` 仓库的工程治理总控技能。凡涉及本项目的代码修改、模块拆解、接口设计、边界治理、测试重构或规范演进，Agent **必须**先加载并对照本技能执行自检，严禁脱离本技能的层级边界与通用性约束擅自编码。

---

## 一、核心定位与最高设计准则 (Design Principles & Supreme Invariants)

1. **系统法定定位**
   - `MSDS-Engine` 是工业级 **“全景无损识别系统 + 通用自适应几何编辑器 + 前置审计目标规划器 (ADD) + 原生 MCP/API 协议赋能中枢”**。
   - **手脚与大脑分离**：引擎（手脚层）提供无损感知、拓扑参数提取、原子几何原语与参数化门禁；Agent / 策略（大脑层）负责依据规范做语义决策。手脚层**永不替大脑预设“MSDS 应该长什么样”**。

2. **通用性最高准则（`Ps-openspec` 正交标尺 × `MSDS-Engine` 拓扑参数化）**
   - **严禁硬编码特判**：禁止针对特定化学品型号（如 `if (model === 'PU-202A')`）、特定企业抬头（如 `冠志`/`国彩`）、固定章节数（如 `16 节`）、固定页数（如 `5 页`/`7 页`）、固定交付矩阵（如 `8 格式`）或固定几何常数（如 `420/560 dxa`、`80.28pt`）在 L2 通用层编写死逻辑。
   - **纯结构信号驱动**：内容识别、角色划分与拓扑对齐必须依赖**表格几何、合并跨度（`colSpan`/`rowSpan`）、缩进层级、编号前缀、冒号/制表符边界、换行对齐及数值/CAS 校验模式**等通用结构信号。
   - **动态拓扑参数化**：目标母版的一切结构与排版参数必须由 `template-topology-recognizer.js` 动态提取为 `Template Profile`，编辑器与审计器只消费该参数。
   - **六元资产分层与问题四分类（Class A–D 修改红绿灯）**：
     - **`[Engine Core]`（对应 L2 通用引擎）**：纯算法、状态机、元模型、拓扑原语（0 业务词、0 实例数据、0 外部格式假设）。
     - **`[ACL]`（对应识别与边界清洗层）**：输入清洗、脏格式兼容、异构字段归一化。
     - **`[Pluggable Schema]` / `[User Data]`（对应 L1 用户数据与 Profile 层）**：随客户/模板/语言变化的映射、校验规则、预设与策略。
     - **`[Protocol Invariant]`**：标准协议码、文件魔数、数学常数等合法常量白名单（防过度抽象）。
     - **`[Fixture/Test]`**：参考模板与测试用例（与源码物理隔离）。
     - **求解平面红绿灯**：Class A（样本特异）与 Class B（策略可变）➔ 🔴 **严禁改 Engine Core**，仅限 Schema/Fixture；Class C（异构清洗）➔ 🟡 **仅改 ACL**；Class D（通用机制缺失）➔ 🟢 **允许改 Engine Core**（须满足 0 业务词 + 参数化 + 跨场景零方差）。
   - **通用性三问（Q1–Q3）与异构探针**：
     - **Q1 剥离测试**：删掉参考用户模板/样本后，代码里的字段名、实体词、固定清单、正则或映射字典是否还成立？
     - **Q2 归类裁决**：Class A/B 逻辑是否误入 `[Engine Core]`？
     - **Q3 依赖泄漏与假兜底**：是否存在跨层 `import`、`val || '业务默认值'`，并复核是否命中合法常量白名单。
     - **Zero-Source-Diff 探针**：核心源码 `git diff == 0` 前提下，仅换外部 Schema/输入即可跑通异构变体。

3. **四大法定维护支柱**
   - **支柱 1：编辑器本身能力**（网格几何拓扑手术、Run 级富文本与下标、模板解耦与网格自愈）。
   - **支柱 2：MCP 与 REST API**（标准 JSON-RPC 2.0 / HTTP 契约、协议纯净性、异常透传）。
   - **支柱 3：全局规范与局部规范**（ADD 前置契约 + 两阶双轨终审：机械确定性硬门禁 Exit Code 0 + Agent 敌手认知自审计）。
   - **支柱 4：Skill 体系**（标准化 SOP 规程与本工程治理技能的持续迭代）。

4. **工程不可触碰红线**
   - **产出报错严禁直接改码凑过**：产出过程中一旦遇到报错或门禁拦截，**严禁直接修改底层源代码以强行满足当前任务**；必须先停机对问题做通用性分析（判定属 Class A/B 用户数据/策略、Class C 边界适配还是 Class D 通用机制缺失），完成四维通用性论证并经确认后，方可在对应合法层级求解。
   - **源文件绝对无损**：严禁原地覆盖输入源文件，写操作前必须通过 `preserveOriginalFileBackup` 留存只读副本；官方母版受 SHA-256 锁定，仅在内存副本中修改。
   - **唯一法定通道**：严禁绕开受控编辑器原语或 Studio 流水线编写 ad-hoc 脚本直接操作底层 DOCX XML。
   - **根因闭环与真实验证**：异常必须查明核心代码行做正向修复，严禁通过降级告警、放宽测试断言或屏蔽规则绕过门禁。
   - **符号事实锚定**：所有引用的文件路径、导出符号、API 路由与脚本命令必须以仓库当前源码树为准。

---

## 二、分层架构与边界铁律 (L1 / L2 / L3 & Runtime Boundaries)

### 1. 领域三层正交架构

| 层级 | 定位 | 核心载体 / 路径 | 允许存放的内容 | 严禁出现的内容 |
| :--- | :--- | :--- | :--- | :--- |
| **L1：用户数据与可插拔情境层** | **可变配置平面**（随客户、模板、语言、法规偏好变化） | `web/data/user_config.db`、`web/src/user-config-db.js`（`user_templates`、`topology_temp_cache`、`user_presets`、`user_naming_patterns`、`user_translation_memory`、`user_field_mappings`、`user_governance_policies`、`user_label_mappings`）、`profiles/*`、`web/src/audit/legal-invariants-oracle.json`、`Template Profile` | 客户抬头、企业预设、命名模式、TM、字段/标签映射、源适配词表（`sourceAdapterRules`）、缩进/折行策略、双态拓扑缓存（`sha256 + schemaVersion`） | 通用 OOXML 手术算法、跨模板几何引擎逻辑 |
| **L2：通用引擎与标准流水线层** | **零情境内核平面**（跨客户、跨模板、跨语言复用） | `recognition-engine.js`、`msds-source-semantic-adapter.js`、`template-topology-recognizer.js`、`topology-classification-schema.js`、`topology-plugin-slot.js`、`topology-matcher.js`、`context-universal-governor.js`、`context-governor.js`、`sentence-translator.js`、`template-editor.js`、`universal-editor-primitives.js`、`ooxml-io.js`、`pdf-converter.js`、`mcp-server.js`、`production-orchestrator.js`、`audit-planner.js` | 纯结构/物理样式信号识别、众数几何参数选举、拓扑构建与策略合流、网格手术原语、Run 级排版、消费 L1 注入参数的匹配/装配逻辑 | 写死特定客户名称、写死固定章节号/白名单、写死中文业务词表、写死固定 `dxa` 魔数、用标点/字数做隐式启发式猜测 |
| **L3：门禁审计与交互入口层** | **独立核销、API 与前端交互平面** | `universal-mechanical-audit.js`、`system-vision.js`、`web/scripts/lint_code_invariants.mjs`、`web/scripts/lint_blocklist.json`、`web/scripts/lint_audit_false_positives.mjs`、`web/server.mjs`、`api-server.mjs`、`msds-api-controller.js`、`main.js`、`render-utils.js`、`annotation-engine.js`、`msds-handoff.js`、`version.js` | 参数化机械拓扑审计（产线纯结构+参数表输出）、静态反硬编码/反启发式门禁、REST API 路由、前端三面板工作台渲染 | 篡改事实载荷、为通过测试而跳过检查、在机械拓扑审计中混入未授权内容捏造 |

### 2. L1 ↔ L2 边界判定规则（新增/修改功能必查）
- **凡是“换一家客户/换一套母版/换一种语言”就会改变的规则** $\rightarrow$ **必须下沉至 L1**（存入 `user_config.db` 或 `Template Profile`），L2 仅提供参数接口与默认冷启动行为。
- **冷启动兜底原则**：当 L1 用户库全空（`COLD_START`）时，L2 不得隐式硬编码某家客户配置冒充通用默认值，而应显式暴露缺口/待裁决清单，或按明确的分级回退链（`user_config.db` $\rightarrow$ 显式传入 Profile $\rightarrow$ 最小安全兜底）处理。

### 3. Browser 客户端 vs Node 服务端运行边界（工程构建红线）
- **服务端专属模块**（依赖 `node:fs`、`node:path`、`node:url`、`node:sqlite`、`child_process` 等）：包括 `msds-db.js`、`user-config-db.js`、`api-server.mjs`、`msds-api-controller.js`、`mcp-server.js`、`pipeline-engine.js` 等。
- **浏览器可打包模块**（`main.js`、`render-utils.js` 及被前端 Vite 直接导入的模块）：**严禁静态 `import` 任何依赖 Node 内置模块的 `.js` 文件**（如 `msds-db.js` / `user-config-db.js`）。共享纯计算逻辑应剥离为纯 ESM（不依赖 Node I/O），数据库读取必须通过 HTTP API（`/api/msds/*`）或依赖注入完成。

---

## 三、V2.0 新主基线全链路与模块权责拓扑 (V2.0 Main Baseline & Module Ownership Matrix)

> **主基线标准数据流（纯内存契约直传 + 双态插拔式 L1 缓存）**：
> `① 模板与插拔式拓扑资产` → `② 模板拓扑识别` → `③ 拓扑构建与 L1 策略合流` → `④ 源内容识别 (Context 1)` → `⑤ Context 2 治理与双语执行` → `⑥ 通用几何编辑器与 MCP/PDF 交付` → `⑦ 用户数据层 (L1)` → `⑧ 编排与交互入口` → `⑨ 机械审计与静态门禁 (L3)`

| 阶段 / 模块域 | 核心文件（全部活跃模块） | 唯一主责 | 禁止越权行为 |
| :--- | :--- | :--- | :--- |
| **1. 模板与插拔拓扑资产** | `web/public/templates/*`、`web/src/topology-plugin-slot.js`、`web/src/user-config-db.js`（`user_templates`、`topology_temp_cache`） | 基准母版只读锁定；双态拓扑缓存（按 `templateSha256 + schemaVersion` 校验失效，支持 `promoteTempTopologyToUserTemplate` 显式转正） | 禁止原地修改源模板；禁止跳过 `sha256 + schemaVersion` 复用陈旧缓存 |
| **2. 模板拓扑识别** | `web/src/template-topology-recognizer.js`（`TOPOLOGY_SCHEMA_VERSION`） | 9 维度纯结构/样式/媒体提取；众数选举 `geometryProfile`（`standardTableWidthDxa`、`standardTwoColGridDxa`、`standardRowHeightDxa`、`standardCellMargins`、`standardInsideBorders`）与 `typographyProfile` | 禁止写死任何型号、企业、章节号或固定 `dxa` 魔数 |
| **3. 拓扑构建与策略合流** | `web/src/topology-classification-schema.js`、`web/src/topology-matcher.js` | `buildEffectiveTopology(raw, l1Policy)` 合流形成唯一参数基准；`resolveUnifiedRoleParam` 统一角色参数（含 `isPureFullWidthUnsequenced` 免缩进法则）；`compileTopologyOps` 对齐 `Context 2` 并编译原子操作 | 禁止在拓扑构建层写死执行策略或覆盖未裁定冲突（Axiom 87） |
| **4. 源内容识别 (`Context 1`)** | `web/src/recognition-engine.js`、`web/src/msds-source-semantic-adapter.js` | 物理读取源 DOCX 表格/段落/样式输出 `Context 1`；行语义适配消费 `L1 sourceAdapterRules` + 源细胞物理加粗/列数信号 | 禁止捏造/丢弃源文事实；禁止在通用分类逻辑中写死业务词表 |
| **5. `Context 2` 治理与双语执行** | `web/src/context-universal-governor.js`、`web/src/context-governor.js`、`web/src/sentence-translator.js` | 机械分类提案、大纲折行与缩进层级计算、标签映射与父级恢复、`buildStructuredContext2`、依据 L1 TM/策略英译、数字/CAS 指纹守恒 | 禁止跳过 Agent 审批；禁止捏造外部端点；禁止回流已下沉 L1 词表 |
| **6. 通用编辑器与交付** | `web/src/template-editor.js`、`web/src/universal-editor-primitives.js`、`web/src/ooxml-io.js`、`web/src/pdf-converter.js`、`web/src/mcp-server.js` | `createWorkSession`、五步执行流水线、网格手术、Run 级富文本与化学式下标、统一 `applyTopologyTypographyLock`（行高 `atLeast` / 内边距 `tblCellMar` / 三源子题头投影）、DOCX→PDF 转换与事务回滚 | 禁止使用标点/字数做隐式角色猜测；禁止向 `docx-engine.js` 堆砌新逻辑 |
| **7. 用户数据层 (`L1`)** | `web/data/user_config.db`、`web/src/user-config-db.js` | 承载 8 张用户资产/策略表（预设、命名、TM、字段映射、标签映射、治理策略、模板资产、临时拓扑缓存） | 禁止混入 L2 通用算法 |
| **8. 编排、API 与前端交互** | `web/src/production-orchestrator.js`、`web/server.mjs`、`web/src/api-server.mjs`、`web/src/msds-api-controller.js`、`web/src/main.js`、`web/src/render-utils.js`、`web/src/annotation-engine.js`、`web/src/msds-handoff.js`、`web/src/version.js` | Stage 0–6 唯一总控调度、REST API 路由、前端三面板渲染与批注交互 | 禁止控制器编写 OOXML 手术；禁止前端静态导入 Node 数据库模块 |
| **9. 机械审计与静态门禁 (`L3`)** | `web/src/universal-mechanical-audit.js`、`web/src/audit-planner.js`、`web/src/system-vision.js`、`web/scripts/lint_code_invariants.mjs`、`web/scripts/lint_blocklist.json`、`web/scripts/lint_audit_false_positives.mjs` | 纯拓扑/结构参数审计（`auditTopologyParameterConformance` + `auditContentClassificationConformance` + `auditStructureAndLayoutHealth`）、导出 `*_output_topology_params.json`、L2 静态反硬编码/反启发式硬阻断 | 禁止放宽断言绕过门禁；默认纯机械拓扑审计与内容指纹审计解耦 |

> **V1 历史隔离池（待迁至独立隔离目录，只保留不删除、严禁新逻辑引用）**：
> - 零引用孤立模块：`bilingual-mapping-set.js`、`user-exec-db.js`、`cas-validator.js`
> - V1 遗留大模块（待切断 `template-editor.js` / `msds-source-semantic-adapter.js` / `msds-api-controller.js` 残余桥接后整体隔离）：`pipeline-engine.js`、`smart-matching.js`、`docx-engine.js`、`msds-db.js`、`editor-writer.js`

---

## 四、标准化开发与优化闭环流程 (Standardized Workflow)

### 0. 强制抽象思考协议（Problem Abstraction Protocol — 遇任何案例必先执行）
> **最高思维铁律**：用户给出任何具体案例（某型号、某章节、某份样本 PDF/DOCX）时，**案例只是探针与载体，绝不是让你就事论事只修这一个文件**！必须先从通用性层面完成四步抽象：
1. **去实例剥离**：剥离具体型号、具体章节号与具体中英文词汇，追问“该现象在结构/几何/拓扑/数据流上属于哪一类**通用问题**？”。
2. **问题归因二分法（严禁混层求解）**：
   - **排版 / 缩进 / 对齐 / 折行 / 网格 / 字阶 / 边框问题** $\rightarrow$ **找拓扑**：收敛为 `Template Profile` 参数、`UnifiedClassificationNode` 角色对象与 `docx-engine.js` 通用渲染逻辑；
   - **源文非标 / 错别字 / 标点混用 / 父级分组缺失 / 术语或空值取舍** $\rightarrow$ **找 L1（`user_config.db`）+ Agent 认知治理（Context 2）**：沉淀为可复用的 L1 `user_label_mappings` / `user_governance_policies` / `user_translation_memory`，**严禁用 L2 硬编码替代 Agent 判断，也严禁仅手改单次产物 JSON 交差而不沉淀通用规则**。
3. **跨样本通用性自证**：方案必须在“至少 2 类异构模板/章节/样本”下推演成立（Zero-Source-Diff Probe）后方可动手。
4. **验证与沉淀**：单次案例运行仅用于验证抽象方案是否生效，最终必须把通用机制（L2）或可复用策略/映射（L1）落盘并通过 `/ortho-audit`。

每次对 `MSDS-Engine` 进行功能开发、边界重构或问题优化时，严格按以下 6 步执行：

1. **规格与边界锚定（动手前）**
   - 检查 `openspec/specs/` 是否有既有规格；涉及跨模块或架构变更时先立项或对齐规格。
   - 判定改动属于 **L1 配置/Profile**、**L2 通用引擎** 还是 **Browser/Node 解耦**，确认无跨层污染。
2. **最小因果集设计**
   - 优先复用现有原语（`universal-editor-primitives.js`、`docx-engine.js`、`user-config-db.js`），严禁复制粘贴相似逻辑或新增临时旁路脚本。
   - 若发现原有函数包含旧版硬编码（如写死章节号/空格数），优先推进参数化剥离，至少保证新增逻辑零硬编码。
3. **受控实现与 Diff 检阅**
   - 修改代码后通过 `git diff` 核对改动范围，确保不破坏无关逻辑与既有注释。
4. **门禁验证（真实退出码 0）**
   - 在 `web/` 目录按改动影响面执行验证：
     - 架构静态门禁：`npm run lint`（必跑，需 0 违规）
     - 前端构建检查：`npm run build`（验证 Browser/Node 边界与模块导出完整性）
     - 冒烟与回归测试：`npm run test:smoke` 及相关专项测试
     - 涉及服务接口时：启动 `npm run api` 验证 `/api/msds/health` 及目标端点
5. **强制 `OrthoAudit` 正交审计（每次改完代码必跑）**
   - 依据 `Ps-openspec` 的 `ortho-audit` 技能（`~/.gemini/ps-hub/skills/ortho-audit/SKILL.md`），每次修改代码后**必须**亲自读取 `git status --porcelain` 与 `git diff`，禁止仅依赖静态脚本走过场：
     - 按六元分类（`[Engine Core]` / `[ACL]` / `[Pluggable Schema]` / `[Protocol Invariant]` / `[Fixture/Test]` / `[User Data]`）定界；
     - 对所有 `[Engine Core]` 与 `[ACL]` 变动执行 **Q1 剥离测试**、**Q2 Class A–D 归类裁决**、**Q3 依赖泄漏与白名单复核**，并推演 **Zero-Source-Diff 异构探针**；
     - 输出《变动文件逐项审计表》与 `APPROVED` / `REJECTED` 裁决；若出现 `Critical` / `BLOCK`（如将 Class A/B 硬编码写入 `[Engine Core]`），必须先整改再交付。
6. **沉淀与技能同步**
   - 将根因与解法同步沉淀至 `CHANGELOG.md`；若本轮优化确立了新的通用性规则、边界约定或避坑铁律，**同步追加到本技能第六节**。

---

## 五、当前已知待逐项优化的边界清单 (Known Optimization Backlog)

1. **V1 前端/API 兼容路由去耦合**：V2.0 全部核心引擎模块（`ooxml-io.js`、`template-topology-recognizer.js`、`topology-classification-schema.js`、`topology-matcher.js`、`recognition-engine.js`、`context-universal-governor.js`、`template-editor.js`、`universal-editor-primitives.js`、`production-orchestrator.js`、`universal-mechanical-audit.js`、`user-config-db.js`）已实现零 `web/src/legacy/` 运行时依赖；仅剩前端入口 `web/src/main.js` 与 `web/src/msds-api-controller.js` 仍保留部分 V1 兼容导入（`legacy/smart-matching.js`、`legacy/msds-db.js`、`legacy/pipeline-engine.js`、`legacy/docx-engine.js`），后续随 V2 Web UI 全量切换可逐步退场。
2. **冒烟测试去情景化**：`web/tests/smoke.mjs`（如对特定中文母版 Section 3 含 `3.1` 的强断言）仍耦合特定企业母版细节，需重构为基于动态 `Template Profile` 的通用契约测试。

---

## 六、持续演进要求追加区 (Incremental Requirements Log)

> 后续每当用户提出新的开发规范、通用性约束或优化要求时，按“编号 + 日期 + 约束条款 + 落点文件/门禁”格式追加于此，并立即在后续所有任务中强制生效。

- **[REQ-001 | 2026-11-30]**：确立本技能为 `MSDS-Engine` 唯一项目级工程治理总控技能；所有后续开发与优化必须先读本技能、严守 L1/L2 边界与 Browser/Node 边界，并持续向本节追加新要求。
- **[REQ-002 | 2026-11-30]**：将 `Ps-openspec` 通用性准则（六元资产分层、Class A–D 修改红绿灯、Q1–Q3 通用性三问、Zero-Source-Diff 异构探针）正式纳入本技能；每次修改代码后**强制执行一次 `OrthoAudit`（纯 Agent 认知介入正交审计）** 并输出逐项审计表与裁决。
- **[REQ-003 | 2026-11-30]**：确立后续两大核心主攻优化方向（均须严格坚持通用性原则）：
  1. **方向 1（拓扑分类统一对象类参数与标注处理逻辑）**：将所有章节与网格（通栏、双列、多列、表头、序号/无序号标签、延续行等）的拓扑分类参数与标注处理收敛为统一的对象级参数模型（`Template Profile` / 统一分类对象），消除跨章节/跨形态的碎片化硬编码。
  2. **方向 2（Context 2 依赖 Agent + 执行策略的内容处理）**：梳理并打通 Context 2 中需由 `Agent 认知判断 + L1 可插拔执行策略（user_governance_policies）` 协同处理的内容治理闭环（如错别字/标点/极性校验/术语/空值策略等），确保 L2 内核零硬编码。
- **[REQ-004 | 2026-11-30]**：通栏大纲（`FULL_WIDTH_STRUCTURED`）多行值换行缩进对齐策略（零硬编码、拓扑驱动）：
  - 依据目标模板拓扑（栏宽 `colWidthDxa` 与字号 `fontSize`）计算单行视觉容量；
  - **仅当**通栏 `KV_INLINE` 行的“标签 + 值”真正超出单行视觉容量（需折成 $\ge 2$ 行）或显式含换行符时，才拆分为 `Label：`（当前层级）+ 下一行 `Value`（`hierarchyLevel + 1` 标准缩进）；
  - 单行即可完整容纳的短键值对（无换行问题）**保持同行紧凑，严禁强行拆行**。
- **[REQ-005 | 2026-11-30]**：**强制问题抽象思维铁律**：任何具体样本/型号问题必须先剥离实例、升维抽象为通用问题再设计方案——排版问题一律归口拓扑对象与参数，内容非标/父级缺失一律归口 `L1 用户库 + Agent Context 2 治理`，严禁就事论事修单次样本或只改单次 JSON 交差。
- **[REQ-006 | 2026-11-30]**：**Context 2 禁止依赖脚本流水线自动拍板**：Context 2 的语义分类、父子归属与层级结构**必须由 Agent 亲自调用 `context2-content-classification` Skill**，结合 `Context 1`、`Template Profile` 与 `L1 user_config.db` 完成治理后回传给 Stage B 流水线；严禁跳过 Agent 直接放行脚本猜想结果。
- **[REQ-007 | 2026-11-30]**：**按网格形态区分的统一拓扑层级缩进与对齐规则**：
  - 拓扑提取必须过滤 `< 240 dxa` 的噪声缩进（如 `34 dxa`），保证 `tierA >= 240 dxa`；
  - **分列表格结构（`multiColKvAlignMode: 'hang_with_parent_prefix'`）**：一级带序号父标签采用 `w:left=tierA, w:hanging=tierA` + `<w:tab/>`，二级无序号标签采用 `w:left=tierA`，在 `tierA` 处与一级标签**文字首字**垂直对齐；
  - **通栏大纲结构（`fullWidthAlignMode: 'stepped_indent'`）**：一级带序号父标签保持 `w:left=labelTextAnchor, w:hanging=labelTextAnchor` + `<w:tab/>`（序号在 `0`，标签文字首字在 `labelTextAnchor`）；二级标签相对**一级标签文字本身（不含序号和间隔）**向右缩进 2 个字符（`labelTextAnchor + twoCharStep`）；三级标签及值相对二级再向右缩进 2 个字符（`labelTextAnchor + 2 * twoCharStep`）。
- **[REQ-008 | 2026-11-30]**：**四环拓扑闭环与绕开老版 `docx-engine.js` 硬编码禁令**：
  - 严格执行 `① 拓扑识别 (RawTopology) → ② 拓扑构建 (buildEffectiveTopology = RawTopology + L1 Policy) → ③ 拓扑引用 (universal-editor-primitives.js) → ④ 审计对账 (对照 EffectiveTopology)`；
  - 新增通用排版原语一律沉淀至纯净的 `universal-editor-primitives.js`（如 `renderUniversalFullWidthRow`），**严禁继续向遗留硬编码大文件 `docx-engine.js` 堆砌新排版规则**。
- **[REQ-009 | 2026-11-30]**：**V2.0 Graph 权责拓扑落盘**：已在 `ARCHITECTURE.md` 确立 9 大模块权责边界与修改速查路由，明确区分**用户策略显式层（L1 `user_config.db`）**与**拓扑构建层（`topology-classification-schema.js`）**，严禁将执行策略写死进拓扑层。
- **[REQ-010 | 2026-11-30]**：**通用性反问与去固定章节数铁律**：L2 通用层与架构文档严禁隐含“固定 16 节”或“Section X 固定结构”的强定性；章节数 $N$ 与各节结构一律由 `RawTemplateTopology` 动态识别，特定章节语义（如 16 节 MSDS）一律归属 L1 `Domain Pack` / `Template Profile`。动工前必须完成“章节数反问 + 用户数据/通用层边界反问 + 几何常数反问”。
- **[REQ-011 | 2026-12-01]**：**V2.0 新主基线与双态拓扑缓存铁律**：确立 9 阶段 V2.0 主基线权责矩阵；L2 内部坚持纯内存 `EffectiveTopology` 契约直传，禁止下游查库；L1 临时拓扑缓存强制绑定 `(templateSha256, schemaVersion)` 双指纹失效机制，显式转正入 `user_templates`；通用层严禁隐式标点/字数启发式猜测（`LINT-L2-NO-HEURISTIC-SUBLABEL`）；机械审计默认聚焦纯结构与拓扑参数并导出 `*_output_topology_params.json`。
- **[REQ-012 | 2026-12-01]**：**V1 旧版物理隔离与 V2 主链路零 `legacy/` 运行时依赖**：8 个 V1 旧版模块（`bilingual-mapping-set.js`、`user-exec-db.js`、`cas-validator.js`、`editor-writer.js`、`pipeline-engine.js`、`smart-matching.js`、`msds-db.js`、`docx-engine.js`）已全量物理隔离至 `web/src/legacy/`（零删除）；纯 OOXML 底层原语（`loadDocx`、XML DOM、页眉页脚、单元格与表格自愈）已净化去硬编码并内聚迁入 `web/src/ooxml-io.js`，`user-config-db.js` 提供旧库 `presets`/`naming_patterns` 的通用幂等迁移，确保全部 V2.0 核心模块零 `legacy/` 导入。
