# ARCHITECTURE.md

## System Topology & Overview (系统全局拓扑与职责边界)

MSDS-Engine 采用双模态协同架构，支持“可视化三面板工作台”与“独立无头 Agent REST API 服务”两种运行模式：

```text
┌────────────────────────────────────────────────────────────────────────┐
│                        用户交互层 / Agent 编排层                        │
│   Web Browser (原生 ES Modules + Vite)    │     AI Agent (CLI / HTTP)   │
└───────────────────┬────────────────────┴───────────────────┬────────────┘
                    │                                        │
                    ▼                                        ▼
    ┌───────────────────────────────┐        ┌───────────────────────────┐
    │  Web 交互工作台 (Port 5173)   │        │ Headless API (Port 5174)  │
    │  - 结构化识别工作台           │        │ - POST /api/msds/import   │
    │  - 智能匹配与无值剪枝工作台   │        │ - GET  /api/msds/recognit │
    │  - 模板安全编辑器工作台       │        │ - POST /api/msds/match    │
    │  - 审阅批注面板 & NDJSON 导出 │        │ - POST /api/msds/export   │
    └───────────────┬───────────────┘        └───────────────┬───────────┘
                    │                                        │
                    └───────────────────┬────────────────────┘
                                        ▼
    ┌────────────────────────────────────────────────────────────────────┐
    │                            核心引擎层                              │
    │  - docx-engine.js        : OOXML 读写、样式/字体注入、超大行高压制 │
    │  - smart-matching.js     : 16 章节插槽规约、无值剪枝、双语模板自适应│
    │  - pipeline-engine.js    : 四阶段流水线编排、8 格式交付与安全留存  │
    │  - render-utils.js       : 双垂线对齐、Excel 风格白底渲染管线      │
    └───────────────────────────────────┬────────────────────────────────┘
                                        ▼
    ┌────────────────────────────────────────────────────────────────────┐
    │                         受保护资产与数据持久层                     │
    │  - web/public/templates/ : 官方基准母版 (SHA-256 哈希校验锁定)     │
    │  - web/data/msds_repo.db : SQLite 本地元数据与识别记录持久化       │
    │  - output/ & 留存副本    : *_源文件留存.docx/pdf (只读防覆盖母本)  │
    └────────────────────────────────────────────────────────────────────┘
```

职责边界划分:
- 前端 (Browser): 负责结构化识别展示、匹配插槽微调、模板表格可视化审阅与批注交互；严禁直接对磁盘源文件原地修改，所有写操作基于内存中虚拟 DOM 与 OOXML 抽象数据。
- 后端与核心引擎 (Engine / Headless Service): 拥有 OOXML 解析、16 章节槽位映射、物理行剪枝、GHS 危险要素翻译、排版规范注入（G-11 字体）、PDF 转换驱动以及源文件备份（`preserveOriginalFileBackup`）的绝对执行权。

## Repository Boundaries (顶层资产与仓库边界)

```text
MSDS-Engine/
├─ AGENTS.md             # 全仓 Agent 行为总入口、操作不变量与交付门禁
├─ ARCHITECTURE.md       # 系统全局拓扑、模块单向依赖与跨端契约
├─ docs/                 # 跨领域端侧规范 (FRONTEND.md, BACKEND.md)
├─ openspec/             # OpenSpec 规范驱动资产 (specs/ 与 changes/)
├─ 体系交接文档/
│  └─ MSDS_Studio_Agent_Test_Kit/  # 【持续维护体系核心节点】AI Agent 唯一标准入口、企业预设注册表 (company_presets.json) 与同步 Skill 镜像
├─ web/                  # 核心 Web 工作台与 Node.js 服务工程
│  ├─ src/               # 核心引擎源码 (docx-engine, smart-matching, pipeline-engine)
│  ├─ public/templates/  # 官方基准母版库 (只读锁定)
│  ├─ data/              # 本地数据库 (msds_repo.db) 与缓存
│  └─ tests/             # 自动化回归与冒烟测试集
├─ scripts/              # 跨平台维护与部署更新脚本
├─ docker/ & Dockerfile  # 容器化部署编排与运行环境配置
├─ .agents/skills/       # Agent 驱动专用 Skill 规约 (msds-studio 等)
└─ CHANGELOG.md          # 历史攻坚、问题根因与解法闭环沉淀记录
```

### Backend Structure
- `web/src/api-server.mjs` — 独立无头 Node.js HTTP 监听器服务入口（默认端口 5174）
- `web/src/msds-api-controller.js` — 提供 REST API 路由分发、请求参数解析与统一响应封装
- `web/src/docx-engine.js` — 基于 jszip 与 xmldom 的底模解包、段落与表格遍历、样式层级修改与打包序列化
- `web/src/smart-matching.js` — 包含 16 章节插槽模式库、置信度算法、无值剪枝与双语模板适配
- `web/src/pipeline-engine.js` — 负责单品到 4 预设多派生编排、8 格式物理导出与源文件无损留存拦截
- `web/src/bilingual-mapping-set.js` — 维护中英化工词汇、危化品 GHS 语句与防范说明的映射字典

#### Dependency Boundaries
- 传输与控制器层: `web/src/api-server.mjs` 与 `web/src/msds-api-controller.js` 作为网络入口，仅单向调用核心引擎服务，不包含任何 OOXML 节点级底层处理；
- 流水线编排层: `web/src/pipeline-engine.js` 编排四阶段生成流程并负责安全拦截，单向调用 `web/src/smart-matching.js` 与 `web/src/docx-engine.js`；
- 核心引擎计算层: `web/src/docx-engine.js` 与 `web/src/smart-matching.js` 保持纯领域逻辑纯粹性，仅依赖底层基础设施 `@xmldom/xmldom`、`jszip` 及 `web/src/bilingual-mapping-set.js`，绝不反向依赖网络或外层 UI；
- 资产访问防腐: `web/public/templates/` 模板资产受 SHA-256 签名只读防腐保护，严禁任何写通道原地覆写母版。

## Dependency Flow & Architecture Invariants (单向依赖流向与架构铁律)

全局单向依赖流向:
`底层工具库 (@xmldom, jszip) → 核心解析与匹配引擎 (docx-engine, smart-matching) → 流水线编排 (pipeline-engine) → 传输与服务层 (msds-api-controller, api-server) → 顶层工作台 (main.js, render-utils)`

架构级不变量清单:
1. 依赖单向严禁逆向: `docx-engine.js` 与 `smart-matching.js` 作为核心纯计算/解析层，绝对禁止反向导入外部 UI 视图层代码或 `main.js`；
2. 零破坏纯本地原则: 文档解析、提取与重新打包全程在本地执行，绝不上载至任何外部云服务；
3. 基准底模锁定: `web/public/templates/` 目录下的官方母版受 SHA-256 签名保护，代码中任何覆写逻辑严禁修改源模板文件，必须在内存副本中修改后另存导出；
4. 源文件绝对防篡改 (Source Preservation Invariant): 执行导出写入前，必须检查同名目标是否存在，首要执行安全克隆留存 `*_源文件留存.docx/pdf`，留存文件严禁二次覆盖；
5. 排版 G-11 字体分立: 导出的 DOCX 必须显式区分标签（加粗、Arial/黑体）与数值（常规体、Times New Roman/宋体），并压制非标题行中遗留的 26pt 超大行高。

## Cross-Boundary Contracts (跨端通信契约与协议规范)

Web 客户端与无头 Agent 服务统一遵循标准 REST 协议与 JSON 数据信封：

统一响应信封规范:
```json
{
  "code": 200,
  "success": true,
  "data": { ... },
  "message": "success",
  "timestamp": 1729584000000
}
```

核心 API 路由清单:
- `POST /api/msds/import`：接收源文件 Buffer 或路径，返回文档解析元数据；
- `GET  /api/msds/recognition`：获取源文件结构化 16 章节解析树（含 Section、Slot、Raw Text）；
- `POST /api/msds/match`：执行 16 章节智能语义匹配与插槽映射；
- `GET  /api/msds/match-result`：获取匹配结果、置信度分布与剪枝建议；
- `POST /api/msds/export`：触发 8 格式全套生成，返回各交付物物理路径与质检摘要。

错误与异常防护原则:
- 控制器层严格实施 `sendJson` 统一序列化，在写入响应头前完成序列化以防 `ERR_HTTP_HEADERS_SENT` 异常；
- 遇到文件缺失、XML 损坏或校验不通过时，返回明确的 400/500 业务错误信封，并由后端安全日志记录完整堆栈。

## Shared Data Architecture (全局数据模型与多租户隔离原则)

1. 核心领域数据模型:
   - `MSDSDocument`: 顶层文档实体，包含文件名、哈希指纹、语言标识（CN/EN）、企业主体（冠志/国彩）；
   - `SectionNode`: 16 大章节节点（Section 1 至 Section 16），包含章节标题、编号与包含的所有表格/段落；
   - `SlotRecord`: 语义插槽原子记录，包含 `key`、`label`、`value`、`role`（title/header/label/value/value-only）、`status`（MATCHED/EMPTY/NOT_APPLICABLE）；
   - `AnnotationAnchor`: 6 维稳定审阅锚点，记录章节索引、行号、列号、历史值与变更建议。
2. 数据隔离与持久化:
   - 单品作业以物理目录与文件名隔离，多派生输出严格隔离在各自型号目录中；
   - 本地数据库（`web/data/msds_repo.db`）采用 SQLite，仅存储文档指纹、识别缓存与质检历史，不硬编码外部敏感配方。

## Architectural Decisions & Evolution (核心架构决策与演进指引)

1. **ADR-001: 采用纯本地 Node.js + OOXML 直接操作替代 Office COM 自动化**
   - 决策: 基于 `jszip` 与 `@xmldom/xmldom` 直接解包和修补 `word/document.xml`，摒弃对 Windows Office COM / Word 进程的强依赖。
   - 理由: 消除 Word 弹窗、卡顿与并发崩溃，支持跨平台（Docker/Linux）部署，提升处理吞吐量 10 倍以上。
2. **ADR-002: 落地 OpenSpec 规格驱动与双语插槽动态剪枝**
   - 决策: Section 2/3/8/11/12 等复杂章节实行无值智能自底向上物理删行，而非保留空行；支持中英底模语种嗅探。
   - 理由: 彻底根治英文模板中文污染，确保导出的交付物篇幅紧凑（7 页标品），满足国际安全规范。
3. **ADR-003: 建立源文件留存保护与 8 格式多预设派生管线**
   - 决策: 在流水线中确立 `preserveOriginalFileBackup` 安全铁律，构建单次执行派生 4 DOCX + 4 PDF 的标准交付流水线。
   - 理由: 杜绝历史操作中原地覆盖母本的不可逆风险，实现企业级标准交付物一键闭环。

## 特定业务情境基线归档说明 (L1 Domain Pack / Profile 实例，非 L2 通用约束)

> **通用性纠偏声明**：下述 `16 章节`、`Section 2/3/9/11/13`、`冠志/国彩`、`420/565 dxa` 等条目均为特定企业（MSDS 16 节场景）的历史业务契约实例，**仅属于 L1 `user_config.db` / `profiles/` / 可插拔领域包（Domain Pack）的范畴，严禁作为 L2 通用引擎层或通用拓扑层的硬性假设**。通用层只认“$N$ 个动态章节/表格”与“动态提取的 `EffectiveTopology`”。

1. **唯一真理源（SOT）双通道统一公理**：Web 工作台编辑器交互导出与 Headless Agent API 自动化流水线，在字段映射、排版几何、模板剪枝与断言门禁上保持 100% 相同表现；
2. **值格纯左对齐与自然词距公理**：表格值格默认遵循 `EffectiveTopology` 指定的对齐方向（通常为 `left`），避免分散对齐导致的词距异常；
3. **标签首字对齐公理**：带序号标签与同级无序号子标签的首字垂直对齐位置，由 `EffectiveTopology` 动态提取的 `tierA`（`>= 240 dxa`）与 `indentStepDxa` 决定，不写死特定章节号或固定 dxa 数值；
4. **特定行业章节拓扑**：Section 2/3/9/11/13 等特定章节结构仅作为 L1 `Domain Pack` 与具体 `Template Profile` 的配置数据存在，L2 引擎不得硬编码章节数（如 `16`）或特定节号分支。

---

## Ps-openspec 全体系功能模块权责拓扑 (V2.0 Graph Module Ownership)

为使人机协同维护时能够按图索骥、彻底杜绝“把执行策略写进拓扑层”或“把业务硬编码写进通用引擎层”的越权污染，系统确立以下 **V2.0 Graph 权责拓扑**：

```mermaid
flowchart TD
    L1["【用户策略显式层 (L1)】<br>user_config.db / user-config-db.js<br>user_governance_policies · user_label_mappings · user_presets · TM"]
    TR["【拓扑识别层】<br>template-topology-recognizer.js<br>只读提取 RawTemplateTopology + 过滤<240dxa噪声"]
    TC["【拓扑构建层】<br>topology-classification-schema.js<br>buildEffectiveTopology(RawTopology, L1Policy) -> EffectiveTopology<br>统一角色对象 TopologyRoleParam"]
    C1["【源事实感知层 (Context 1)】<br>recognition-engine.js + msds-source-semantic-adapter.js"]
    C2["【Context 2 Agent 唯一治理层】<br>Agent + context2-content-classification Skill<br>(禁止脚本自动拍板，仅可辅助结构检测)"]
    UE["【纯净原语执行层 (V2.0 手脚)】<br>universal-editor-primitives.js (renderUniversalFullWidthRow)<br>template-editor.js · editor-writer.js · topology-matcher.js"]
    LEG["【遗留冻结层】<br>docx-engine.js (仅保留底层DOM/读写，禁止堆砌新排版规则)"]
    AUD["【L3 审计对账层】<br>universal-mechanical-audit.js (对照 EffectiveTopology)<br>lint_code_invariants.mjs + OrthoAudit"]

    TR -->|"RawTemplateTopology"| TC
    L1 -->|"显式排版/标点/标签策略"| TC
    C1 -->|"无损 Context 1"| C2
    L1 -->|"查询策略与标签映射"| C2
    TC -->|"EffectiveTopology"| C2
    C2 -->|"Agent 批准的 classification + translations"| UE
    TC -->|"EffectiveTopology"| UE
    UE -->|"调用底层DOM"| LEG
    UE -->|"产出 DOCX/PDF"| AUD
    TC -->|"EffectiveTopology"| AUD
```

### 模块权责明细与防越权边界

| 层级 / 模块域 | 核心文件 / 资产 | 唯一主责范围 | 严禁越权行为（防硬编码红线） |
| :--- | :--- | :--- | :--- |
| **1. 用户策略显式层 (L1)** | `web/data/user_config.db`、`web/src/user-config-db.js`、`profiles/*` | 显式托管 `user_governance_policies`（`alignMode`、`unwrapMultiLineValues`、`punctuationPolicy`、`typoCorrections`）、`user_label_mappings`（非标标签/父级补全）、`user_presets`、`user_translation_memory`、`user_field_mappings` | 严禁在此层编写 OOXML 节点手术逻辑 |
| **2. 拓扑识别层** | `web/src/template-topology-recognizer.js` | 只读提取母版 9 层物理参数（`RawTemplateTopology`：表宽、栏宽、字号、字体、`tabStops`），过滤 `< 240 dxa` 噪声缩进 | **严禁硬编码策略拍板**（不得擅自决定是否强行悬挂或覆盖模板原生样式） |
| **3. 拓扑构建层** | `web/src/topology-classification-schema.js` | 定义统一角色枚举 `UNIFIED_ROLE_KEYS` 与 `TopologyRoleParam`；通过 `buildEffectiveTopology(RawTopology, L1Policy)` 合并出唯一真理源 **`EffectiveTopology`** 并标记 `provenance` | **严禁写入任何企业名、型号、中文词表或固定业务逻辑**；只做结构与策略合并 |
| **4. 源事实感知层 (Context 1)** | `web/src/recognition-engine.js`、`msds-source-semantic-adapter.js` | 1:1 物理提取源文档任意 $N$ 个表格/段落/几何/指纹（不预设章节数），输出只读 `Context 1` | 禁止在识别阶段捏造、改写或丢弃源文行；禁止写死固定章节数 |
| **5. Context 2 Agent 治理层** | Agent + `.agents/skills/context2-content-classification/SKILL.md`、`context-universal-governor.js`、`context-governor.js` | **必须由 Agent 亲自调用 Skill**，结合 `Context 1`、`EffectiveTopology` 与 `L1 user_config.db` 完成语义分类、父子归位与非标治理并回传 Stage B（`reviewedByAgent: true`）；L2 脚本仅提供纯结构辅助（`applyLabelMappingsAndParentRestore`、单行容量折行 `Pass 4`、异常检测） | **禁止在流程中依赖脚本流水线自动拍板 Context 2**；禁止把单样本纠偏写死在 L2 |
| **6. 拓扑匹配与编排层** | `web/src/topology-matcher.js`、`production-orchestrator.js`、`标准化流程/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs` | 将 Agent 批准的 `Context 2` 与 `EffectiveTopology` 对齐编译为原子操作，强制卡住 `reviewedByAgent` 门禁，编排按需格式导出 | 禁止绕过 `EffectiveTopology` 或跳过 `reviewedByAgent` 放行写盘 |
| **7. 纯净原语执行层 (V2.0 手脚)** | `web/src/universal-editor-primitives.js`（`renderUniversalFullWidthRow` 等）、`template-editor.js`、`editor-writer.js` | 100% 消费 `EffectiveTopology` 与 `lineMetas` 执行网格手术、对齐（受 `alignMode` 控制 Level 0 悬挂 `<w:tab/>` 与 Level 1 首字对齐）、缩进与投影 | **严禁自带任何章节特判或业务关键词正则**；新原语一律落此层 |
| **8. 遗留冻结层** | `web/src/docx-engine.js` | 仅提供底层 XML DOM 读写（`loadDocx`/`saveDocx`/`writeCellValue` 等基础通道） | **禁止向本文件继续堆砌新的通用排版规则或硬编码逻辑** |
| **9. 审计与规范层 (L3)** | `web/src/universal-mechanical-audit.js`、`web/scripts/lint_*.mjs`、`AGENTS.md`、`.agents/skills/msds-engine-architecture-governance/SKILL.md` | 对照 **`EffectiveTopology`** 核销产出物（消除策略覆写误报）、静态架构不变量检查（`npm run lint`）、每次改码后执行 `/ortho-audit` | 禁止对照未合并策略的 `RawTopology` 误判合法策略覆写 |

### 修改对象速查路由（防错指南）
- **想改“客户想要的排版风格/对齐方式/换行阈值/标点规范/标签映射/错字纠偏”** $\rightarrow$ 改 **L1 用户策略显式层**（`user_config.db`：`user_governance_policies` / `user_label_mappings`），**绝不改拓扑识别层或 L2 引擎**。
- **想改“从模板提取哪些物理几何与样式维度”** $\rightarrow$ 改 **拓扑识别层**（`template-topology-recognizer.js`）。
- **想改“统一角色对象模型或模板+策略合并机制”** $\rightarrow$ 改 **拓扑构建层**（`topology-classification-schema.js`）。
- **想改“文档实际的 XML 写入、对齐与缩进渲染原语”** $\rightarrow$ 改 **纯净原语执行层**（`universal-editor-primitives.js`），**不改遗留 `docx-engine.js`**。

### 通用性反问自检（动任何代码/文档前必问三句）
1. **章节数反问**：这里是否隐含假设了“一定有 16 节”或“Section X 一定是某种结构”？（通用层只认动态 $N$ 节，特定章节语义属于 L1 `Domain Pack` / `Template Profile`）
2. **用户数据与通用层边界反问**：这里是否把具体企业名、产品型号、行业词表或客户偏好写进了 L2？（若是，必须剥离至 L1 `user_config.db`）
3. **几何常数反问**：这里是否写死了固定宽度、页数、字体或 dxa 常数？（若是，必须由 `EffectiveTopology` 动态提供）

### 排版铁律：大纲缩进与序号父子标签参数（Axiom 88 防再发机制）
1. **无序号行绝对禁止 `w:hanging > 0`**：在 OOXML 中，`w:left="X" w:hanging="X"` 若无前置 `<w:tab/>`，首行视觉起点会被回退至 `X - X = 0 dxa`（紧贴左框线，视觉上与带序号行齐平）。因此：
   - **`SEQUENCED_LABEL`**（如 `2.1\t物质...`、`10.1\t化学稳定性：`）：必须同时注入 `<w:tabs><w:tab w:val="left" w:pos="{tabStop}"/></w:tabs>` 与 `<w:ind w:left="{tabStop}" w:hanging="{tabStop}"/>`，其中 `tabStop` 依据序号长度动态取模板 `tabStops.tierA`（$\le 3$ 字符如 `1.1`/`9.1`）或 `tabStops.tierB`（$\ge 4$ 字符如 `10.1`/`14.1`）。
   - **分列表格 (`kv`) vs 通栏大纲 (`full_width`) 二/三级缩进区分**：
     - **分列表格 (`kv`)**：二级无序号 `SUB_LABEL`（如 `中文名称：`、`供应商名称：`）取 `indentLeft = tabStops.tierA`、**`hangingDxa = 0`**，与带序号一级标签正文首字垂直齐平。
     - **通栏大纲 (`full_width`)**：一级标签正文起点在 `tabStops.tierA`；二级 `SUB_LABEL`（如 `GHS危险性类别：`、`预防措施：`）相对一级标签正文起点向右缩进 2 字（`indentLeft = tabStops.tierA + indentStepDxa`、**`hangingDxa = 0`**）；三级及值行 `VALUE_LINE` 相对二级再向右缩进 2 字（`indentLeft = tabStops.tierA + indentStepDxa * 2`、**`hangingDxa = 0`**）。
2. **序号 Run 与标签正文 Run 分离参数**：`SEQUENCED_LABEL` 的序号 Run（`seqAsciiFontFamily` / `seqFontFamily` / `seqFontSize` / `seqBold`）与标签正文 Run（`labelFontFamily` / `labelFontSize` / `bold`）均由 `template-topology-recognizer.js` 从模板原型动态提取，严禁将序号 Run 的小字号混写为标签正文字号或反之。
   - **通栏序号父子块间保留一行间隔**：通栏大纲中每个后续 `SEQUENCED_LABEL`（`pIdx > 0`，如 `2.2`、`2.3`、`2.4`）自动注入 `w:before = labelFontSize * 10 dxa`（即 1 行标签字号高度，例如 `sz=24` 时 `240 dxa`），使各序号父子块之间保持清晰的一行视觉间距。
3. **L2 门禁强制拦截**：`universal-mechanical-audit.js` 中 `CLASSIFICATION_HANGING_MISMATCH` 对 `FULL_WIDTH_OUTLINE` 下的 `SUB_LABEL` / `VALUE_LINE` / `SEQUENCED_LABEL` 设为 `severity: 'ERROR'`，由 `web/tests/test_universal_mechanical_audit.mjs` 回归守卫。
4. **通用分列 vs 通栏结构仲裁（章节无关）**：[topology-matcher.js](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/topology-matcher.js) 通过 `resolveSectionGridStrategy({ tplSec, c2Items })` 依据 Context 2 纯结构信号（多列数据行 / 独立 `K:V` 序列 / `FULL_WIDTH_STRUCTURED` / `EXPLANATION`）与模板能力自动分流 `MULTI_COL_GRID`、`KV_TWO_COL`、`HYBRID`、`FULL_WIDTH_OUTLINE`、`FULL_WIDTH_EXPLANATION`，严禁绑定具体章节号或行业词。
