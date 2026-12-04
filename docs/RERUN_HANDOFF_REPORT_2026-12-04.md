# 转标准流程产出重做报告（MSDS-Engine v3.0 通用修复与上线同步）

> **生成时间**：2026-12-04  
> **适用对象**：产线产出 Agent（执行 `PU-218A`、`PU-202C`、`PU-202B`、`PU-202A` 全量 8 格式重生成与三任务复审）  
> **前置状态**：此前 4 型号 32 份产出物内容层（任务 1）已 100% `PASS`，但因底座 `<w:cantSplit/>` 缺失与 `EN_Guocai` 字体字阶/第 15 节加粗缺陷被任务 2/3 裁决 `BLOCKED`。现已完成 L1 + L2 根因修复并上线。

---

## 一、 已修复的根因清单（严守 L0–L4 分层，零业务硬编码）

| 序号 | 问题来源（三任务审计实测） | 根因定位 | 修复方案与层级 |
| :---: | :--- | :--- | :--- |
| **1** | 4 型号全部 16 份 DOCX 缺失 `<w:cantSplit/>`（97～102/118 行），导致 PDF 跨页行腰斩 | `ooxml-io.js` `enableCrossPageBreaksForAllSections` 无差别清除了全部数据行 `<w:cantSplit/>` | **L2 通用排版**（`ooxml-io.js`、`template-editor.js`）：对 `< 10` 段的常规/数据行强制注入 `<w:cantSplit/>`，仅对 `>= 10` 段的超长通栏多段格放开跨页断行 |
| **2** | 4 型号 `EN_Guocai.docx` 使用 `宋体 12pt / Times New Roman 10.5pt` 而非 `Arial 9.5pt`，且第 15 节子题头加粗丢失 | 1) L1 `tpl_guocai_en_formal` 原母版为 `宋体 24`；2) `production-orchestrator.js` 未向 `msds_execute_editor_ops` 透传 `context2` 与 `effectiveTopology.typographyProfile` | **L1 策略 + L2 契约透传**：L1 `user_config.db` 预置 `scope_type='language', scope_id='en'` 策略（`Arial`, `sz=19`）；L2 `production-orchestrator.js` 按目标语种合并 L1 策略并透传 `context2` 与 `typographyProfile` |
| **3** | 任务 1 识别出的 4 条高频 GHS 英文标准章节标题润色建议 | L1 翻译记忆缺少标准英文章节标题词条 | **L1 翻译记忆**（`user_config.db`）：预置 `6. Accidental release measures`、`7. Handling and storage`、`11. Toxicological information`、`13. Disposal considerations` |
| **4** | 前置审计脚本 2 处小误报（EN 版 `[象形图]` 计为 CJK 残留；中文版按英文 `sz=19` 校验） | `four-layer-content-audit.js` 未剥离 `[象形图]` 占位符；`nine-layer-topology-audit.js` 未按中/英文分别匹配基准 | **审计前置脚本**（`four-layer-content-audit.js`、`nine-layer-topology-audit.js`）：剥离 `[象形图]`/`[图片]` 占位符，并按语种独立匹配拓扑基准 |

---

## 二、 转标准流程重做指令（供产出 Agent 执行）

请基于最新 **Docker 服务（`http://127.0.0.1:5173`）** 或最新 **Kit 包（`output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`）**，对以下 4 个型号重新执行标准产出与三任务审计：

- **重跑型号**：`PU-218A`、`PU-202C`、`PU-202B`、`PU-202A`
- **重跑方式**：
  - 若此前 `Context 2`（`*_translations.json` 与 `*_classification.json`）已审校确认且无需改内容，可直接重跑 **阶段 B（`--approveContext2`）** 重新生成 4 DOCX + 4 PDF；
  - 若需启用新预置的 L1 英文章节标题 TM，可从 **阶段 A（`--prepareOnly`）** 起重跑。
- **三任务复审重点核验项**：
  1. **Task 1（四层内容）**：确认 `CAS`、`型号`、`GHS PNG 象形图`（`word/media/*`）与英文 `cjk=0` 持续全绿；
  2. **Task 2（九层拓扑）**：重点确认全部 4 份 DOCX 常规行 `missingCantSplitCount === 0`、PDF 无跨页行腰斩、`EN_Guocai.docx` 全篇为 `Arial 9.5pt (sz="19")` 且第 15 节 `Complies with the following regulatory requirements:` 加粗（`bold=true`）；
  3. **Task 3（终审解锁）**：运行 `node run_standard_production.mjs --verifyAuditReports --model=<MODEL> --targetDir="<OUT_DIR>"` 解锁为 `VERIFIED` 后签发 `APPROVED_FOR_DELIVERY`。
