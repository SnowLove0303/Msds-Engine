---
name: msds-engine-maintainer
description: MSDS-Engine 通用级引擎维护者专属技能。用于结合产线问题日志、用户错误日志库（user_error_logs）及 Agent 三任务审计报告（四层内容 + 九层拓扑 + 终审），严格遵循 L0–L4 分层、Class A–D 零硬编码红线与 Ps-openspec 闭环对 MSDS-Engine 进行分诊、通用修复、架构演进与全链路发布，并持续提炼增量规则反哺本 Skill。触发词：MSDS-Engine维护/问题报告排查/三任务审计报告汇总/通用级架构演进/Golden Corpus/L1沉淀/Docker同步
---

# MSDS-Engine Maintainer Skill（通用级维护与持续演进指南）

> **最高法定约束**：任何非只读改动必须严格遵循 **Ps-openspec**（Step 0 门禁 1 → Step 1 只读探查 → Step 2 门禁 2 OpenSpec 立法 → Step 3 单步施工 → Step 4–5 核销归档）以及项目根目录 `AGENTS.md`（L0–L4 分层与 Class A–D 零硬编码红线）。

---

## 一、 多源输入信号与联合研判

当用户交办维护任务时，主动汇总并交叉核对以下三类输入：
1. **产线问题日志**：`问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md`（区分“不改源码可解”与“需程序侧根治”）。
2. **用户错误诊断日志库**：通过 `GET http://127.0.0.1:5173/api/msds/error-logs` 或 `node run_standard_production.mjs --listErrorLogs` 检索全阶段报错堆栈与现场上下文。
3. **Agent 三任务审计报告**（参考 `docs/AGENT_TASK1_CONTENT_AUDIT_METHODOLOGY.md` 与 `docs/AGENT_TASK2_TOPOLOGY_AUDIT_METHODOLOGY.md`）：
   - 任务 1（`*_content_audit_report.md`）：四层对照（原生源文件 ↔ `Context 1` ↔ `Context 2` ↔ 全量交付物）、媒体守恒、EN 译文质量与 TM 润色建议；
   - 任务 2（`*_topology_audit_report.md`）：9 层拓扑参数与 `EffectiveTopology`（含 L1 `provenance`）四档裁决、`PASS_WITH_NOTE` 与 PDF 渲染实测；
   - 任务 3（`*_final_audit_report.md`）：终审裁决、`BLOCKED` / `APPROVED_FOR_DELIVERY` 与《非阻断 `PASS_WITH_NOTE` 及 L1 沉淀建议汇总》。

---

## 二、 Class A–D 分诊决策树（严禁越层改码）

| 问题归类 | 典型表现 | 法定处理路径 | 禁止动作 |
| :--- | :--- | :--- | :--- |
| **Class A / B**<br>（L1 策略 / 协作规范） | 译文润色、同义词、TM 缺词、企业预设/命名规则、乱源文治乱正反例、Agent 漏审双文件 | 沉淀至 **L1 `user_config.db`**（`user_translation_memory`、`user_label_mappings`、`user_classification_examples`、`user_governance_policies`）或 Kit/SOP 文档 | 🔴 **严禁修改 L2 核心源码** |
| **Class C**<br>（边界脏输入） | 个别源文档脏换行、标签单元格自带冗余文本 | 在 **L3 ACL 适配器** 做无损边界归一化 | 🟡 **禁止污染 L2 纯算法** |
| **Class D**<br>（L2 通用引擎缺陷） | 平行路径不一致、元数据透传丢失、通用正则误伤型号/IUPAC 名、Stage 06 漏检守恒、媒体/拓扑原语缺失 | 过 Axiom 85 四维通用性论证与门禁 1/2 后，在 **L2 通用层** 修复（零业务/品名/CAS 硬编码） | 🔴 **禁止针对单一产品打补丁** |

---

## 三、 迈向通用级系统的 5 大架构演进守则

每次维护与重构，均须对照以下 5 条长期演进方向检视代码，避免越改越碎：
1. **SSOT 单一路径收口**：坚决消灭平行实现（如同时存在 `morphToFullWidth` 与 `writeFullWidthSection`、`context-governor` 与 `context-universal-governor`）。新增能力或修 Bug 时优先抽取共享纯原子函数，确保全格式、全语种、全章节走同一套执行链。特别地，`buildEffectiveTopology` 合流须将 L1 语种策略（`fontFamily` / `fontSize` / `conflictResolutions`）同步投影至 `headerFontFamily`、`roles` 字典及 `indentStepChars` 基准字号（优先取合流 `fontSize`，禁取原始母版 `labelFontSize`），且 `compileTopologyOps` → `applyTopologyLock` → Stage 06 审计必须按目标文档语种透传同一份 `effectiveTopology` 与 `userPolicy`，严禁编辑器回退读取未合流的 `templateSchema.typographyProfile`。
2. **Canonical IR 与端到端不变量守恒**：消除 `sections` 与 `unifiedNodes` 双份同步断层；确保 CAS 集合、数据行数、媒体资源（`<w:drawing>` / `word/media/*`）、产品型号与 `hasSplitParts` 等元数据全链路不丢失。
3. **高置信抽取 + L1 正反例协同治乱**：源文解析只抽取高置信事实，遇到断行、粘连、误吞或错桶时标 `RED_WARNING` 并注入 L1 `user_classification_examples`，交由 Agent 按 `docs/AGENT_CHAOTIC_CONTENT_GOVERNANCE_AND_L1_EXAMPLES.md` 执行“治乱 4 招”。
4. **L1 产线反馈自动沉淀飞轮**：每次从三任务报告回收 `PASS_WITH_NOTE`（如 EN 润色词条）与新乱源文结构案例，优先沉淀进 L1 数据库，做到“**L1 持续进化、L2 极简稳定**”。
5. **Golden Corpus 多形态回归防退化**：每次 L2 改动须验证覆盖 5 类典型形态（常规危险品 Word、非危品乱排版 PDF、含 PNG 象形图危险品、含 IUPAC 位次数字化学品、跨页多表长文档），严防“修 A 坏 B”。

---

## 四、 维护闭环交付清单（缺一不可）

每次完成问题排查与修复后，必须按序完成以下全部收口动作并呈报 `[Measured]` 实测结果：
1. **门禁与测试**：`npm run lint`（0 违规 + 反误报自测全过）、新增/相关专项单测、`npm run test:smoke --prefix web`（`SMOKE_PASS`）、`openspec validate <change-id> --strict`；**凡涉及 `L2` 核心文件改动，必须由独立只读审阅者通过 `/ortho-audit`（Q1–Q5 + `if` 三问 + 双向反例 FP/FN）方可准出**。
2. **台账同步**：在 `问题研究报告/MSDS_Agent_Issues_And_Mistakes_Log.md` 对应条目下追加“维护者改进说明（已修复 / 根因 / 建议）”。
3. **Kit 重打包**：排除运行期 `output/` 与 `temp_sessions/`，重新生成纯净的 `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`。
4. **GitHub 双分支同步**：提交并推送至 `msds-engine-v3.0` 与 `main`。
5. **Docker 服务上线**：执行 `docker compose up -d --build` 重建并实测 `http://127.0.0.1:5173/` 返回 `HTTP:200`（及新接口健康检查）。
6. **输出《转标准流程产出重做报告》**：改动与上线完成后，必须在项目 `docs/`（或用户指定目录）输出一份结构化的《转标准流程产出重做报告》（列明已修复根因、L1/L2 改动范围、受影响型号及重跑验证要点），方便用户直接转交产出 Agent 重新产出。

---

## 五、 本 Skill 自身持续进化协议（Self-Evolution）

每当完成一轮重大排查、三任务审计复盘或架构改造时，维护者 Agent 必须主动思考并向用户呈报**《维护 Skill 增量提炼建议》**：
- 是否发现了新的系统性卡壳模式（应写入第三节）？
- 是否沉淀了新的高频 L1 回收路径或防误报法则（应写入第二节/第三节）？
- 获用户确认后，同步更新仓库 `.agents/skills/msds-engine-maintainer/SKILL.md` 与本机全局 `.agents/skills/msds-engine-maintainer/SKILL.md`（保持 1:1 一致）并随变更一并推送。
