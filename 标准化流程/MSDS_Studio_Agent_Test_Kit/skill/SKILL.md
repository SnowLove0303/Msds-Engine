---
name: msds-studio
description: "MSDS Studio 工业级受控工作流规范 (Zero-Hardcoding Edition)：三层正交解耦（模板=排版拓扑 / 源文件=客观事实 / L1 策略=企业主体与领域规则）、L1 策略层与 L2 通用层协同调度、两段式 Context 2 门禁、10 大原子 MCP 原语，以及三任务全量审计闭环。"
---

# MSDS Studio 受控工作流与 Agent 生产治理规范 (Zero-Hardcoding Edition)

> **核心定位**：本规范定义标准工作流与工具调用契约。**严禁在本规范或标准流程包中写死任何特定产品型号、企业主体名称、行业特例短语、固定章节数、固定格式矩阵或固定几何常数（`dxa` / `twips` / `pt`）**——一切业务特异规则与字面映射一律归属 **L1 用户数据策略层**，一切排版与结构参数一律由 **L2 通用层从目标母版动态提取（`TemplateProfile` / `EffectiveTopology`）**。

---

## 一、 顶层架构与运行期铁律 (Supreme Invariants)

> [!CAUTION]
> **生产/覆写 Agent 运行期铁律（第一视角防绕过契约）**：
> 1. **唯一可变面约束（仅限 Context 2 输入调整）**：产出过程中**只允许**调整 Context 2 确认下来的内容、语义分类、父子层级与译文，借此驱动编辑器调整输入与产出内容；**严格禁止修改任何程序源码（`web/src/*`、`web/scripts/*`）与审计脚本/白名单**。
> 2. **遇无法靠输入解决的问题立即停机**：一旦遇到修改 Context 2 输入内容无法解决的问题（如引擎能力缺失、拓扑异常、机械审计阻断或无法自愈的排版缺陷），**必须立即停下并向用户详细描述问题**，严禁私自改源码或编写临时绕过脚本。
> 3. **严禁产出临时脚本与批量代签**：禁止生成任何绕过标准流水线直改 DOCX/PDF 的脚本（如 `python-docx`、原生 XML 拼接或裸调 `soffice`）；`--prepareOnly` 挂起后，**严禁使用脚本批量统一写入模板占位句代签**。
> 4. **Context 2 必须亲自逐节治理并完成 L1 动态握手（`AWAITING_CALLER_COGNITIVE_ACTION`）**：机械预处理仅作草稿。Agent 必须依据随包内置的 `context2-content-classification/SKILL.md` 与 Stage A 输出的 L1 动态正反例清单（`l1GuidanceManifest`）亲自校对每一节内容、分类与译文，写回 `__review_meta__.l1GuidanceReceipt` 与逐条 `RED_WARNING` 的 `appliedExampleId` 归因凭证后再以 `--approveContext2` 放行。
> 5. **三任务审计必须亲自全量完成并走通缺陷闭环（`AWAITING_AGENT_THREE_TASK_AUDIT`）**：阶段 B 返回码 0 不代表可交付！必须先执行前置采集（`run_three_task_audit_prep.mjs` 含 `--universalAudit`），完成实物看图真审并如实引用 `universal_audit_report.json` 指标，输出单文档 4 份 `.md` 报告并跑通 `--verifyAuditReports`（SHA-256 证据链 + 防伪校验 + `AUDIT_DEFECTS_OPEN` 非零阻断闭环）。
> 6. **改后重审铁律**：每次重跑阶段 B 都会刷新交付物时间戳并使旧审计失效（`STALE_AUDIT_REAUDIT_REQUIRED`），必须基于最新产物重做完整三任务审计。

### 1.1 三层正交解耦公理
- **L1 用户数据策略层（唯一允许业务硬编码的平面）**：存放企业主体元数据、命名格式、翻译记忆（TM）、用户标签映射（`user_label_mappings`）、排版/标点策略（`user_policies`）与法定免检白名单（`web/src/audit/legal-invariants-oracle.json`）。
- **L2 通用引擎层（零业务字面量）**：`recognition-engine.js`、`template-topology-recognizer.js`、`template-editor.js`、`universal-editor-primitives.js`、`pdf-converter.js`、`production-orchestrator.js`。仅消费源文档事实、目标母版提取出的 `TemplateProfile` / `EffectiveTopology` 与 L1 注入策略。
- **L4 标准流程包（操作指南与受控入口）**：只教 Agent 如何查询 L1 策略、如何调用 L2 工具链、如何完成人机门禁与三任务审计。

### 1.2 核心内容与几何公理（通用不变量）
1. **源事实唯一权威与受控剪枝**：源文件是化学/技术事实的唯一真理源；模板仅作为拓扑与样式容器，写入前必须清零历史示范值格；源文件未载明的可剪枝叶子项应执行物理删行，绝不从外部强塞虚构数据。
2. **父级分组题头保护**：统领下级子项的父级分类题头，当其自身无一句话总述时保留加粗题头与纯净空白值格，不删行（防止下级结构错位）。
3. **零外生虚增**：源文档未提及的危害要素（如象形图、信号词或附加说明）严禁凭空补写“无 / None”等外生标签行。
4. **排版几何完全参数化**：所有字阶、行高、垂直对齐（`vAlign`）、缩进层级、制表位（单个 `<w:tab/>`）与页眉页脚样式，一律继承自目标母版动态提取的 `TemplateProfile` / `EffectiveTopology`，严禁在工作流中写死固定 `dxa`、`twips` 或 `pt` 魔数。
5. **格式服从原文与双向源语种对称**：单列通栏、多列键值、多维数据网格（含 `MULTI_COL_TABLE` 的 `cellsCn`/`cellsEn` 数组透传与 1:N 对齐拆行）、化学式上下标富文本均依据源事实结构与目标拓扑动态适配；引擎自动探测源文档主语种（`zh` / `en`）并对称驱动 `zh -> en` 或 `en -> zh` 翻译门禁（单语产出自动免除多余跨语种缺口校验），严禁向英文源稿强注中文标签或静默改写源文档法规标准号。
6. **源文档实质缺陷 vs 机械告警分诊铁律**：机械标点/二级冒号告警由 Agent 在 Context 2 直接审校消解（不得误判为引擎故障）；源文档自身实质缺陷（整节重复、键值互换、危害分类与象形图冲突、悬空无值行、废止法规）严禁静默擅改，须列清待裁定表请用户确认业务口径后再执行。
7. **受控 PDF 转换通道**：所有 PDF 转换必须经由 `web/src/pdf-converter.js`（优先 Windows Word/WPS COM，无 COM 环境下自动走受控 `normalizeDocxForLibreOfficePdf` 标准化 LibreOffice 通道），严禁脱离流水线裸转 PDF。

---

## 二、 唯一受控作业路径 (Canonical Workflow)

所有正式生产交付**必须且只能**通过 Kit 内的 `run_standard_production.mjs` 执行两段式流程：

1. **前置查询 L1 策略与 L2 拓扑**
   - `node run_standard_production.mjs --listPresets`：查询 L1 可用企业预设 ID。
   - `node run_standard_production.mjs --listNamingPatterns`：查询 L1 可用产出物命名模板。
   - `GET /api/msds/user-governance-context`（服务启动时）：查询 L1 `user_policies`、`user_label_mappings` 与翻译记忆。
   - `node run_standard_production.mjs --recognizeOnly --source="<SOURCE_DOCX>"`：仅做 L2 无损识别。
   - `node run_standard_production.mjs --buildTopology --template="<TEMPLATE_DOCX>"`：仅做 L2 9 层拓扑构建。
2. **阶段 A（`--prepareOnly`）**：提取 `Context 1`，结合 L1 策略生成 `Context 2` 校对视图与待译补丁，挂起等待 Agent 校对。
3. **Agent 逐节治理 `Context 2`**：对照 `Context 1` 原文、`context2-content-classification/SKILL.md` 与 L1 策略库，**同步**审校并确认 `<DOC_ID>_context2_translations.json` 与 `<DOC_ID>_context2_classification.json`（逐节核对分类、同级 `hierarchyLevel` 一致性、带编号子项角色、标签拆分与目标语译文；若在 `classification.json` 执行 `1:N` 节点拆分，须同步在 `translations.json` 补齐全部拆分后子键译文）；**仅允许调整 Context 2 确认下来的内容与分类**。
4. **阶段 B（`--approveContext2 --translations="<TRANSLATIONS_JSON>"`）**：签署校对批准后写入模板、绑定预设、导出所选格式（DOCX/PDF）并运行机械审计（严禁联用 `--skipAudit`）。
5. **三任务全量审计与解锁**：
   - 运行 `node run_three_task_audit_prep.mjs`（含 `--universalAudit` 模式）生成 `<MODEL>_context3.md` 等前置物。
   - 依据 `AUDIT_REPORT_TEMPLATES.md` 与 `web/src/audit/legal-invariants-oracle.json`、`docs/MSDS_AGENT_COGNITIVE_AUDIT_MANUAL.md` 全量核验所有交付物（严禁抽检），输出 `<MODEL>_content_audit_report.md`、`<MODEL>_topology_audit_report.md`、`<MODEL>_final_audit_report.md`。
   - 运行 `node run_standard_production.mjs --verifyAuditReports --model=<MODEL> --targetDir="<OUT_DIR>"` 完成反假报错门禁与审计锁核销。

---

## 三、 10 大标准原子 MCP 工具契约 (`web/scripts/msds_mcp_gateway.mjs`)

当需要通过原子工具网关执行细粒度探查、模板注册或受控几何编辑时，统一通过 `node web/scripts/msds_mcp_gateway.mjs --tool=<toolName> --argsFile=<jsonPath>` 调用以下 10 项官方注册工具：

1. `msds_recognize_source`：源文件无损物理事实提取。
2. `msds_extract_section_facts`：按章节编号抽取单节结构化事实。
3. `msds_compare_source_with_output`：源文档与产出文档 1:1 事实物理对账。
4. `msds_register_template`：注册自定义模板并解析网格拓扑（`tblGrid`）。
5. `msds_get_template_schema`：获取已注册模板的章节表格拓扑 Schema。
6. `msds_peek_cell_or_row`：透视指定章节与行列的单元格文本、字号、加粗、`gridSpan` 与宽度。
7. `msds_plan_audit_targets`：生成设计期审计目标清单（ADD）。
8. `msds_execute_editor_ops`：受控执行原子编辑原语（`clearTemplate`、`clearSectionValues`、`restoreSection`、`applyPreset`、`writeCell`、`writeRichText`、`writeFullWidth`、`formatLaserTabs`、`deleteRow`、`deleteColumn`、`mergeCells`、`insertRow`、`checkpoint`、`rollback`）。
9. `msds_batch_export_eight`：批处理导出接口（正式任务请优先走 `run_standard_production.mjs` 两段式门禁）。
10. `msds_audit_deliverables`：交付物机械与事实保真主审计。

> **重要提醒**：`msds_mcp_gateway.mjs` 中的原子工具仅用于细粒度探查或受控原语操作；正式端到端生产必须经由 `run_standard_production.mjs` 的 `--prepareOnly` → `--approveContext2` 两段式门禁执行。

---

## 四、 配套子技能索引 (Session Memory & Governance Skills)

| 技能文件 | 适用时机 | 用途说明 |
| :--- | :--- | :--- |
| [msds-production-sop/SKILL.md](./msds-production-sop/SKILL.md) | **新 Agent 启动产出任务时必须加入会话记忆** | 固化标准流程包执行闭环、禁改源码红线、源文件与 Word/PDF 分类归档路径规范，以及“先记 log → 研判可解性 → 权内推进/越界停机”自主排障铁律。 |
| [context2-content-classification/SKILL.md](./context2-content-classification/SKILL.md) | 执行 `Context 1 -> Context 2` 治理时必读 | 指导零硬编码分类、标签值拆分、父子层级对齐、L1 正反例库对照与冷启动处理。 |
