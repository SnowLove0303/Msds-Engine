---
name: msds-production-sop
description: "MSDS 标准化产出作业规范与自主排障闭环 Skill：严格遵循 MSDS_Studio_Agent_Standard_Kit_v3.0.zip 标准流程、严禁私自改码、规范源文件与归档目录（按源文品名定大类并区分 Word/PDF），以及遇到问题先记 log 异常文档、再研判不改源码可解性并在权限内自主推进的执行铁律。"
---

# MSDS 标准化产出作业规范与自主排障闭环

> 本 Skill 固化用户指定的 MSDS 标准化产出全流程约束、目录归档规则与问题处理闭环，执行任何 MSDS 产出任务时必须严格遵守。

---

## 一、 核心生产入口与禁改源码红线

1. **唯一标准流程包**：
   - 严格按照 `F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\output\MSDS_Studio_Agent_Standard_Kit_v3.0.zip`（工作区受控执行目录：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\体系交接文档\MSDS_Studio_Agent_Test_Kit\`）规定的标准流程与事项执行产出：
     1. 查询 L1 预设与命名格式（`--listPresets`、`--listNamingPatterns`）；
     2. 阶段 A（`--prepareOnly`）：导出 `Context 1` 与 `Context 2` 校对包；
     3. Agent 逐节治理 `Context 2`（同时校对 `*_context2_translations.json` 与 `*_context2_classification.json`，消解全部 `contentPolicyReviews` 并逐项确认 `agentReview`）；
     4. 阶段 B（`--approveContext2`）：写入模板、绑定预设、受控导出 DOCX/PDF 并通过 Stage 06 机械审计（严禁联用 `--skipAudit`）；
     5. 三任务全量审计：运行 `run_three_task_audit_prep.mjs`（含 `--universalAudit`），全量核验全部 DOCX 与 PDF（严禁抽检与轻信机械审计 PASS），产出 4 份 `.md` 报告并执行 `--verifyAuditReports` 解锁。
2. **绝对禁改源码红线**：
   - **禁止私自定位和修改任何程序源码**（`web/src/*`、`web/scripts/*`）以及审计脚本、校验规则或白名单；
   - 严禁编写 `python-docx`/XML 直改脚本或裸调 LibreOffice 绕过流水线；
   - 唯一允许调整的平面为 `Context 2` 输入（`classification`、`translations`、`facts`）。

---

## 二、 源文件与产出物归档路径规范

1. **待标准化源文件根目录**：
   - `F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\源文件材料`
2. **标准化产出物归档根目录**：
   - `F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\TDS MSDS 重写版`
3. **格式区分与目录层级**：
   - 必须在归档根目录下严格区分存储为：
     - Word：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\TDS MSDS 重写版\Word\<大类目录>\<型号目录>\`
     - PDF：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\TDS MSDS 重写版\PDF\<大类目录>\<型号目录>\`
   - 仅当三任务全量审计全部通过并解锁（`APPROVED_FOR_DELIVERY`）后，方可归档至上述目录；审计不通过严禁归档。
4. **大类归属判定原则**：
   - 具体型号从属哪个大类，**必须依据源文件 MSDS 中实际记载的产品名称来界定**，不可仅凭来源目录或型号前缀直接归类。

---

## 三、 问题记录、研判与自主推进闭环

产出全过程中遇到任何问题、报错、卡点或审计异常，必须严格按以下顺序处理：

1. **先记录（同一篇持续追加）**：
   - 统一追加记录到：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\问题研究报告\MSDS_Agent_Issues_And_Mistakes_Log.md`。
   - **记录字段固定为**：`问题`、`报错内容（完整 log 提示，不贴源码）`、`原因`、`不改源码可解性研判`、`处理`、`反思`。
   - **不输出或堆砌系统优化建议**。

2. **再研判（不改源码能否解决）**：
   - 判断当前问题是否能在**不修改源码及其相关规则**的前提下解决（例如调整 `Context 2` 分类、层级 `hierarchyLevel`、节点 `1:N` 拆分、`translations.json` 译文或极性表达等）。

3. **权限范围内直接推进 / 越界即停**：
   - **可不改源码解决**：**无需问询用户，直接在允许范围内（纯 `Context 2` 层）调整并继续推进**；推进过程中遇到的新卡点和问题同样持续记录到上述文档。
   - **不改源码无法解决**：**立即停止产出并向用户反馈**完整问题、报错 log 与现场路径，绝不私自改码或绕过门禁。
