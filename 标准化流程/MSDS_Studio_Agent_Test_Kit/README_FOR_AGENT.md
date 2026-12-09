# MSDS-Studio 标准流程包与新 Agent 作业指南 (Zero-Hardcoding Edition)

> **定位**：本目录（`体系交接文档/MSDS_Studio_Agent_Test_Kit`）是新 Agent 接手 MSDS 标准化生产与审计任务的**唯一标准流程入口**。
> **核心原则**：**业务硬编码只允许存在于 L1 用户数据策略层**；本标准流程包**零硬编码**，只负责教会 Agent 如何正确查询 L1 策略层并调度 L2 通用层工具链产出合规文档。

---

## 🚨 一、最高运行红线（不可违背）

1. **唯一生产入口与两段式门禁**：所有正式产出**必须且只能**通过 [run_standard_production.mjs](./run_standard_production.mjs) 执行 **`--prepareOnly` → Agent 逐节校对 Context 2 → `--approveContext2`** 两段式流程。未传 `--approveContext2` 时流水线直接硬阻断。
2. **严格禁止改动任何程序源码（唯一可变面 = Context 2 输入）**：
   - 产出过程中**只允许**调整 Context 2 确认下来的内容、语义分类、父子层级与译文，以在编辑器中调整输入和产出内容；
   - **严格禁止修改任何程序源码（`web/src/*`、`web/scripts/*`）以及审计脚本/白名单**，严禁私写 `python-docx`/XML 直改脚本或裸调 LibreOffice；
   - **如遇到仅靠改动 Context 2 输入内容无法解决的问题（如引擎能力缺失、拓扑异常、机械审计阻断），必须立即停下并向用户详细描述问题**，等待用户裁决，严禁自行改码或绕过门禁。
3. **三权分立与全量三任务审计**：审计阶段严禁抽检，必须对当前任务确认的全部语言/主体/格式交付物执行 100% 全量核验，输出 **4 份 `.md` 报告**（`<DOC_ID>_context3.md`、`<DOC_ID>_content_audit_report.md`、`<DOC_ID>_topology_audit_report.md`、`<DOC_ID>_final_audit_report.md`）并通过 `--verifyAuditReports` 解锁。

---

## 二、 流程包与外部权威资产索引（必读清单）

| 资产路径 | 所属层级 | 作用说明 |
| :--- | :--- | :--- |
| [skill/SKILL.md](./skill/SKILL.md) | L4 流程总纲 | 与主工作区 `.agents/skills/msds-studio/SKILL.md` 100% 同步的生产与工具契约 |
| [skill/msds-production-sop/SKILL.md](./skill/msds-production-sop/SKILL.md) | **L4 会话记忆必载** | **新 Agent 执行产出时加入会话记忆的核心 SOP**（含归档路径规范、禁改源码红线、L1 动态握手与 `AUDIT_DEFECTS_OPEN` 闭环） |
| [skill/context2-content-classification/SKILL.md](./skill/context2-content-classification/SKILL.md) | **L4/L2 治理规范（必读）** | **Context 1 → Context 2 零硬编码分类、拆包、标签值分离与治理核心指南（已随 Kit 同包内置）** |
| [AUDIT_REPORT_TEMPLATES.md](./AUDIT_REPORT_TEMPLATES.md) | L4 审计模板 | 三任务审计报告标准化结构模板（含 SHA-256 证据链、PDF 物理渲染表与 `AUDIT_DEFECTS_OPEN` 缺陷分流规范） |
| [../../web/src/audit/legal-invariants-oracle.json](../../web/src/audit/legal-invariants-oracle.json) | **L1 法定白名单** | **全系统法定合法改写与免检白名单（审计前必读，防止将合法规范误判为缺陷）** |
| [../../docs/MSDS_AGENT_COGNITIVE_AUDIT_MANUAL.md](../../docs/MSDS_AGENT_COGNITIVE_AUDIT_MANUAL.md) | L4 认知审计手册 | 敌手审计思维模型、层级树辨析与真假缺陷区分手册 |
| [run_standard_production.mjs](./run_standard_production.mjs) | L4 受控 Runner | 唯一标准生产与 `--verifyAuditReports` 门禁脚本 |
| [run_three_task_audit_prep.mjs](./run_three_task_audit_prep.mjs) | L4 审计采集器 | 生成 `<DOC_ID>_context3.md` 与 `--universalAudit` L2 通用识别/拓扑输入 |
| [presets/company_presets.json](./presets/company_presets.json) | L1 示例夹具 | 外部企业预设数据结构示例（实际可用预设以 `--listPresets` 查询结果为准） |
| [facts_override_sample.json](./facts_override_sample.json) | L1 示例夹具 | 非标源文件事实覆盖载荷示例 |

---

## 三、 如何用好「L1 策略层 + L2 通用层」（工具调度全景）

不要猜测业务规则，也不要在外部写死任何参数。按以下顺序查询 L1 策略层并调用 L2 通用层工具：

### 3.1 第一步：查询 L1 用户数据策略层（有什么规则、预设与命名格式）
```powershell
# 1. 查询当前数据库中可用的企业预设 ID 与元数据（默认经由 Docker API）
node run_standard_production.mjs --listPresets

# 2. 查询可复用的产出物命名格式预设
node run_standard_production.mjs --listNamingPatterns

# 3. 查询用户数据库中的历史报错诊断日志（排障必查）
node run_standard_production.mjs --listErrorLogs --model="<DOC_ID>"

# 4. 查阅法定免检白名单（避免审计时发生假报错）
#    直接读取: ../../web/src/audit/legal-invariants-oracle.json

# 5. Docker 服务已启动时，也可直接查询完整 Context 2 治理策略或错误日志：
#    GET http://127.0.0.1:5173/api/msds/user-governance-context
#    GET http://127.0.0.1:5173/api/msds/error-logs
```

### 3.2 第二步：按需调用 L2 通用层单步探查工具（不产出最终件，纯感知）
```powershell
# 1. 纯 L2 无损识别：查看源文件 1:1 物理表格与段落提取结果
node run_standard_production.mjs --recognizeOnly --source="<SOURCE_DOCX>" --targetDir="./output/<DOC_ID>"

# 2. 纯 L2 9层拓扑构建：查看目标模板提取出的 TemplateProfile / EffectiveTopology
node run_standard_production.mjs --buildTopology --template="<TEMPLATE_DOCX>" --targetDir="./output/<DOC_ID>"

# 3. 细粒度原子 MCP 工具探查（需要透视单格/查看 Schema 时）
node ../../web/scripts/msds_mcp_gateway.mjs --list-tools
```

---

## 四、 标准端到端作业三步走

### 第一步：两段式 Agent-in-the-Loop 标准化产出
1. **需求确认（Stage 0）**：先通过 `--listPresets` 与 `--listNamingPatterns` 确认用户需要的企业预设（`--presets`）、语言（`--languages`）、格式（`--formats`）、命名模板与母版（`--template`，不传则使用系统默认）。
2. **阶段 A（导出 Context 1 & Context 2 校对包）**：
   ```powershell
   node run_standard_production.mjs `
     --source="<SOURCE_DOCX>" `
     --documentId="<DOC_ID>" `
     --targetDir="<OUT_DIR>" `
     --confirmRequirements `
     --presets="<PRESET_IDS>" `
     --formats="<docx,pdf>" `
     --languages="<LANGUAGE_CODES>" `
     --prepareOnly
   ```
   *(多源文件批量模式可用 `--sourceDir="<DIR>" --concurrency=3` 替代 `--source`。)*
3. **Agent 逐节校对 Context 2（严禁脚本批量代签，强制 L1 正反例动态握手 + 译文分类同步确认）**：
   - 先通读随包内置的 `skill/context2-content-classification/SKILL.md` 与本次 Stage A 终端契约（`AWAITING_CALLER_COGNITIVE_ACTION`）列出的 **L1 动态正反例索引（`l1GuidanceManifest`）** 与 **语种通道（`sourceLanguage` / `targetLanguages`）**；
   - **双向语种通道适配**：引擎基于 Unicode 字符集自动探测 `sourceLanguage`（`zh` 或 `en`）。当源稿为英文（`sourceLanguage=en`）时：
     - 仅产英文交付物传 `--languages="en"`，引擎自动 `requiresTranslation=false` 且零中文标签污染；
     - 产出双语（`--languages="zh,en"`）时，`<DOC_ID>_context2_translations.json` 自动切换为 **`en -> zh` 反向补译表**，Agent 逐条补齐中文译文即可产出真实中文版与英文版；
   - **多列表格（`MULTI_COL_TABLE`）拆行与重组**：对齐的多行堆叠单元格由引擎自动 1:N 原子拆行；若源表存在行错位或需人工调整，`unifiedNodes` 已完整保留 `cellsCn` / `cellsEn` 数组，可在 `classification.json` 直接拆改并标记 `restructuredByAgent: true`；
   - **同时**审校 `<DOC_ID>_context2_translations.json`（译文补丁）与 `<DOC_ID>_context2_classification.json`（分类与层级）：对照 `<DOC_ID>_context1_recognition.md` 与 `<DOC_ID>_context2_review.md`，在 `__review_meta__.l1GuidanceReceipt` 中写回动态摘要（`acknowledgedDigest`）与已核查的正反例 ID 列表（`reviewedExampleIds`），并对每一条 `RED_WARNING` 标红告警写明 `resolvedByAgent: true` 与 `appliedExampleId`（引用有效 L1 正反例 ID，或填 `"NONE_APPLICABLE"` 并附 ≥6 字 `resolutionRationale`）；
   - **源文档实质缺陷 vs 机械标点告警分诊铁律**：
     - **机械格式/标点告警**（如全角/半角冒号混用、正文内含二级说明冒号触发 `PUNCTUATION_MIXED_CANDIDATE` / `COMPOUND_MULTI_KV_LINE`）：属于正常 Stage A 治理项，由 Agent 在 `classification.json` 直接核验并消解，不得误报为引擎故障；
     - **源文档自身实质内容冲突**（如整节重复粘贴、键值左右写反、危害分类与象形图不自洽、引用已废止法规、悬空无值条目、缩写明显错拼）：严禁擅自静默篡改源事实，必须列出待裁定清单向用户确认业务口径后再在 Context 2 落实；
   - 重点确认：标签与值彻底拆开、带编号子项（如 `^\d+\.\d+`）未被误归为普通说明行或 `DATA_ROW`、同父级下的平级子项 `hierarchyLevel` 一致、空值父级题头未吞并下行、目标语无漏译与数字/单位/标准号漂移；凡在 `classification.json` 对合并节点执行 `1:N` 拆分时，**必须同步在 `translations.json` 补齐拆分后的全部独立子键译文**；
   - **再次提醒**：此步骤只能调整 Context 2 确认的内容与分类，若遇源码级缺陷立即停机向用户汇报。
4. **阶段 B（批准写入、导出与机械审计）**：
   ```powershell
   node run_standard_production.mjs `
     --source="<SOURCE_DOCX>" `
     --documentId="<DOC_ID>" `
     --targetDir="<OUT_DIR>" `
     --confirmRequirements `
     --presets="<PRESET_IDS>" `
     --formats="<docx,pdf>" `
     --languages="<LANGUAGE_CODES>" `
     --approveContext2 `
     --translations="<OUT_DIR>/<DOC_ID>_context2_translations.json"
   ```
   *(PDF 转换由 `web/src/pdf-converter.js` 自动调度：优先 Windows Word/WPS COM，无 COM 时自动走内置标准化 LibreOffice 通道，无需且严禁外部另行转 PDF。)*

### 第二步：强制 Agent 三任务全量审计（严禁抽检）
阶段 B 退出码为 `0` 后，会生成 `<DOC_ID>_three_task_audit_lock.json`（状态 `PENDING_AGENT_THREE_TASK_AUDIT`）。Agent 必须亲自完成以下三任务：
1. **前置采集**：
   ```powershell
   # 生成三方对照 Context 3 报告
   node run_three_task_audit_prep.mjs --model="<DOC_ID>" --source="<SOURCE_DOCX>" --cn="<CN_DOCX>" --en="<EN_DOCX>" --out="<OUT_DIR>/<DOC_ID>_context3.md"

   # 获取纯 L2 通用识别与 9 层拓扑审计输入
   node run_three_task_audit_prep.mjs --universalAudit --source="<SOURCE_DOCX>" --target="<TARGET_DOCX>" --outDir="<OUT_DIR>/universal_audit"
   ```
2. **撰写 3 份独立审计报告**：严格按照 [AUDIT_REPORT_TEMPLATES.md](./AUDIT_REPORT_TEMPLATES.md) 的结构模板，并对照 `legal-invariants-oracle.json` 与 `MSDS_AGENT_COGNITIVE_AUDIT_MANUAL.md`，全量核验所有交付物（DOCX + PDF），输出：
   - `<DOC_ID>_content_audit_report.md`（内容审计：三层对照 + L1 白名单核销）
   - `<DOC_ID>_topology_audit_report.md`（拓扑审计：模板继承 + 预设隔离 + 网格/对齐/字阶 + PDF 渲染）
   - `<DOC_ID>_final_audit_report.md`（综合终审裁决：综合任务 1 + 任务 2 + L1 法规/白名单）
3. **解锁终审门禁（SHA-256 真物证据链 + `AUDIT_DEFECTS_OPEN` 缺陷阻断闭环）**：
   ```powershell
   node run_standard_production.mjs --verifyAuditReports --model="<DOC_ID>" --targetDir="<OUT_DIR>"
   ```
   - 门禁将自动核验：① 全量交付物 SHA-256 防篡改；② 与 `universal_audit_report.json` 交叉防伪（禁止 `errorCount > 0` 签发通过、禁止 `warningCount > 0` 谎报 0 告警）；③ 含 PDF 时任务 2 报告包含实测页数/填充率/渲染目检证据；④ 缺陷闭环状态机——**凡任务 1/2 判 `FAIL`、任务 3 判 `BLOCKED` 或存在未关闭缺陷，命令将以 `AUDIT_DEFECTS_OPEN` 非零退出码 `1` 硬阻断**：属 `CONTEXT2_FIXABLE` 必须回流 Context 2 修正 → 重跑阶段 B → 重做三任务审计直至清零；属 `ENGINE_OR_TEMPLATE_BLOCKER` 必须停机上报用户；
   - 仅在确认输出 `✅ [AUDIT_REPORTS_VERIFIED]` 且退出码为 `0` 后，方可向用户交付归档。

---

## 五、 常见防跑歪自检红线
1. **切勿拿 `README` 臆测局部特例**：任何具体章节的留空、拼接、法规升级或标签保留规则，一律以 **L1 `legal-invariants-oracle.json`** 为准。
2. **切勿重用过时报告**：一旦修改 Context 2 或重跑阶段 B，旧审计报告立即失效（`STALE_AUDIT_REAUDIT_REQUIRED`），必须基于最新交付物重新采集并完成三任务审计。
3. **切勿清理源码或擅自修源码**：遇到 Context 2 调整无法解决的问题，保留现场与报错日志，立即停机向用户详细说明根因并等待指令。
