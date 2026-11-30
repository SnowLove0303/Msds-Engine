# MSDS-Studio 标准化工作流与 Agent 生产契约白皮书 (V2.0 Universal)

> **定位**：本文件为 `标准化流程/MSDS_Studio_Agent_Test_Kit` 的唯一标准操作白皮书。  
> **核心理念**：**三层正交解耦 + 拓扑即参数 + 用户数据层驱动 + 零硬编码**。不预设固定企业、固定型号、固定 8 格式、固定页数或固定几何常数；一切模板结构源自 9 层拓扑自发现（`StandardTopology`），一切主体/命名/映射/策略源自 `user_config.db`（或运行时覆写）。

---

## 一、 最高法定红线与只读边界

1. **核心引擎只读**：工作流执行期间，生产 Agent 严禁擅自修改 `web/src/*`、`web/scripts/*` 或绕开 [`run_standard_production.mjs`](./run_standard_production.mjs) 私写临时脚本。若遇底座通用缺陷或未知规则，必须停机并向主协调上报。
2. **两段式人工/Agent 确认门禁**：所有正式产出必须通过 `run_standard_production.mjs`（底层调度 `web/src/production-orchestrator.js`）：
   - **Stage 0 需求门禁**：必须先拉取 `GET /api/msds/presets`（或 `user_config.db`）并明确确认 `--presets`、`--formats`、`--languages`、`--namingPatternId`（或 `--outputNamePattern`），**严禁默认锁死 8 格式或特定企业**；
   - **Stage 2 Context1 门禁**：机器识别模块（`recognition-engine.js`）负责 100% 提取源文档内容及原始加粗（run 级）、序号、缩进与表格排版参数，产出 `<DOC_ID>_context1_universal.json`；**Agent 必须依据该 JSON 产出高保真 `<DOC_ID>_context1.md`**（保留原始加粗、序号与排版），并调用 `--verifyContext1` 回传给机械确认门禁（`verifyContext1Markdown`）校验 100% 完整后方可进入下游。
   - **Stage 3 Context2 门禁**：执行 `Context 1 -> Context 2` 分类、拆包与治理时，**必须先读取并严格遵循 [`context2-content-classification/SKILL.md`](../../.agents/skills/context2-content-classification/SKILL.md)**，并主动查询 `user_config.db`（通过 `GET /api/msds/user-governance-context`）获取用户测量与映射库。机械预处理结果（`isMechanicalPreprocessingOnly: true`）**严禁直接流入编辑器**；Agent 必须逐项确认并修改，回传 **`<DOC_ID>_context2.md` + 确认参数** 或 **正式 `<DOC_ID>_context2_classification.json`**（每条均需 `confirmedByAgent: true`），经 `--verifyContext2` 校验通过后再以 `--approveContext2` 放行写盘。

---

## 二、 标准资产与强制 Skill 索引

| 资产路径 | 角色说明 |
| :--- | :--- |
| `../../.agents/skills/context2-content-classification/SKILL.md` | **[强制] Context2 通用内容分类策略与治理 Skill**（处理 `Context 1 -> Context 2` 时必须先读取并执行） |
| `run_standard_production.mjs` | **唯一法定受控 Runner**（支持 `--prepareOnly` / `--approveContext2` / `--presets` / `--formats` / `--languages` / `--namingPatternId` / `--outputNamePattern`） |
| `../../web/data/user_config.db` | **专用 SQLite 用户配置库**（统一托管 `user_templates`、`user_presets`、`user_naming_patterns`、`user_translation_memory`、`user_field_mappings`、`user_label_mappings`、`user_governance_policies`；Agent 在 Context2 阶段可通过 `/api/msds/user-governance-context` 查询） |
| `../../web/src/packs/` | **可选可插拔领域数据包目录**（未挂载或用户库为空时，系统仍支持 `COLD_START` 零配置冷启动） |

---

## 三、 标准七阶执行规程 (Universal 7-Stage Pipeline)

```mermaid
flowchart LR
    S0["Stage 0: 需求与预设确认门禁<br>(GET /api/msds/presets + 参数确认)"] --> S1["Stage 1: 源文档定位与备份<br>(只读封存源文件)"]
    S1 --> S2["Stage 2: 无损通用识别 -> Context1<br>(recognition-engine.js + 适配器)"]
    S2 --> S3["Stage 3: Context2 通用治理与分类<br>(遵循 context2-content-classification Skill)"]
    S3 --> S4["Stage 4: 拓扑编译 + 五步编辑器流水线<br>(清零->注入->重塑->投影->指纹校验保存)"]
    S4 --> S5["Stage 5: 按需格式转换<br>(docx / pdf 按确认矩阵导出)"]
    S5 --> S6["Stage 6-7: 分阶段审计 & 交付对账<br>(staged-mechanical-audit + 交付报告)"]
```

### CLI 标准两段式调用示例（全参数化，零写死矩阵）

```powershell
# 1. 阶段 A：导出 Context1 + Context2 审校包与 Action Ledger（不写盘）
node run_standard_production.mjs `
  --source="<SOURCE_DOCX_PATH>" `
  --model="<DOC_ID>" `
  --presets="<PRESET_ID_OR_NONE>" `
  --formats="<docx,pdf>" `
  --languages="<cn,en>" `
  --namingPatternId="<PATTERN_ID>" `
  --targetDir="./output/<DOC_ID>" `
  --confirmRequirements `
  --prepareOnly

# 2. Agent 读取 <DOC_ID>_context1_universal.json，产出高保真 <DOC_ID>_context1.md（保留加粗/序号/排版），并回传机械确认：
node run_standard_production.mjs `
  --source="<SOURCE_DOCX_PATH>" `
  --model="<DOC_ID>" `
  --targetDir="./output/<DOC_ID>" `
  --verifyContext1

# 3. Agent 逐项确认/修改 Context 2（严禁机械预处理直接流入编辑器），回传 Context2.md + 确认参数 或 正式 Context2 JSON，并运行机械确认：
node run_standard_production.mjs `
  --source="<SOURCE_DOCX_PATH>" `
  --model="<DOC_ID>" `
  --targetDir="./output/<DOC_ID>" `
  --verifyContext2

# 4. 阶段 B：批准 Context2（同时强制校验 Context1.md 与 Context2 逐项确认正式结果），执行五步编辑器流水线、按需格式导出与分阶段审计
node run_standard_production.mjs `
  --source="<SOURCE_DOCX_PATH>" `
  --model="<DOC_ID>" `
  --presets="<PRESET_ID_OR_NONE>" `
  --formats="<docx,pdf>" `
  --languages="<cn,en>" `
  --namingPatternId="<PATTERN_ID>" `
  --targetDir="./output/<DOC_ID>" `
  --confirmRequirements `
  --approveContext2 `
  --translations="./output/<DOC_ID>/<DOC_ID>_context2_translations.json"
```

---

## 四、 通用法定质量不变量（参数驱动，禁止情境写死）

1. **拓扑与排版参数全继承**：字体、字号、页边距、栏宽、标尺缩进与对齐策略一律以目标模板解析出的 `StandardTopology` 9 层参数为准，禁止在代码或规则中写死固定值。
2. **模板示范值前置全量清零（`INV-PRE-CLEAR`）**：注入事实前必须全量清零底稿示例值，杜绝跨产品残字。
3. **事实指纹 100% 守恒**：源文档中的数字、单位与强编码指纹（如 CAS、标准号）在 `Context2` 与最终成品中必须 `1:1` 保留，零丢失、零暗改。
4. **零外生虚增（`INV-ZERO-EXOGENOUS`）**：源事实明确未提及或标记为“无”的要素（如非危品象形图），下游绝对禁止凭空生成外生标签或图片。
5. **自适应交付矩阵**：最终交付文件数量与命名完全由 `N_presets × N_languages × N_formats` 与用户可复用命名规则（`user_naming_patterns`）动态决定。
