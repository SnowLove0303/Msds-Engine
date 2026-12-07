# MSDS-Engine 会话记忆与用户补充规范全量清单

> **导出时间**：2026-12-07 10:14（CST）  
> **适用范围**：本轮长程会话（2026-12-03 至 2026-12-07，会话 ID `eef0866a-c15b-43ed-ae6d-747505598bcd`）内用户显式写入/更新的全部记忆规则、已固化 Skill 全文、底层常驻系统约束，以及当前现场任务状态记忆。

---

## 一、 您要求加入/更新的会话记忆（按时间顺序 100% 原话摘录）

以下均直接提取自本次会话完整日志 `transcript.jsonl` 中的用户显式指令，涵盖最初植入记忆、中间更正与 12-03 之后的新增要求：

| 序号 | 时间 | 原始对话位置 | 您的完整原话 / 核心要求 | 当前落盘载体 |
| :---: | :--- | :--- | :--- | :--- |
| **1** | 2026-12-03 15:53 | `Line 0` | “你负责接收 MSDS 产出任务，并严格按照 `f:\App Location\Guanzhi Tong\Skill\MSDS-Engine\output\MSDS_Studio_Agent_Standard_Kit_v3.0.zip` 所规定的标准流程和事项进行产出，如过程中遇到问题或报错，请停止产出并反馈，禁止私自定位和修改源码；上述内容请写入你的会话记忆，并完整遍历和了解产出的标准化流程” | `msds-production-sop/SKILL.md` §一 |
| **2** | 2026-12-03 15:57 | `Line 21` | “再次补充你的会话记忆：1.`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\源文件材料\01-1 单组份水性聚氨酯树脂 PU` 提供了各大类各型号待标准化的 msds 文件，之后标准化流程产出的 msds 文件则需保存到 `F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\TDS MSDS 重写版`，且注意做好 pdf/word 格式的区分存储以及找到各大类各型号的文件夹，需要注意的是，从属哪些大类需要看源文件 msds 中所写的名称来界定；” | `msds-production-sop/SKILL.md` §二 |
| **3** | 2026-12-03 16:00 | `Line 39` | “嗷搞错了，源文件文件夹是这个：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\源文件材料` 更新下会话记忆” *(修正第 2 条中的源文件根目录)* | `msds-production-sop/SKILL.md` §二.1 |
| **4** | 2026-12-03 16:14 | `Line 155` | “你自定义了层级缩进参数吗，是不是没有用拓扑构建结果给你的参数，而且一般你产出只需要对内容做分类然后填入，参数会依据你对内容的分类自动带过来，不需要你去定义参数，为什么会报错” | 会话约束：只做内容分类，禁止自定义缩进等几何参数 |
| **5** | 2026-12-03 16:16 | `Line 163` | “执行，并先把前面你从导入源文件开始遇到的各种问题和犯的错，全部记录到同一篇文档中，后续遇到的问题和犯的错，持续在该文档中记录，该文档将作为我后续优化系统和工作流的依据” | `问题研究报告\MSDS_Agent_Issues_And_Mistakes_Log.md` + `SKILL.md` §三.1 |
| **6** | 2026-12-03 16:19 | `Line 183` | “不需要你给优化建议，你只要在里面记录问题、原因以及处理和反思等就行” | `msds-production-sop/SKILL.md` §三.1 |
| **7** | 2026-12-03 16:24 | `Line 208` | “只记录，我已明确禁止你改动源码，只在你可允许的范围内行动” | `msds-production-sop/SKILL.md` §一.2 |
| **8** | 2026-12-03 16:48 | `Line 224` & `Line 229` | （`Line 224` 笔误说源码后于 `Line 229` 更正）“噢不对不对，以后把报错的内容（不是源码，是报错提示内容，就是 log）也加上去，另外，研判这个问题是否能够解决（在不修改源码情况下），关于研判问题，以后我不再提醒，你自己写进你的会话记忆里，遇到问题先记录，然后研判不改源码能不能解决）” | `msds-production-sop/SKILL.md` §三.1–2 |
| **9** | 2026-12-03 16:48 | `Line 234` & `Line 235` | “在你权限范围内可以做的（不准改源码及其相关规则）的情况下，你无需问询，遇到问题先记录，然后研判你自己是否能解决，能解决，就不用再问我了，直接推进，但是过程中遇到的其他卡点和问题同样要记录噢；上述写进你的会话记忆里” | `msds-production-sop/SKILL.md` §三.3 |
| **10** | 2026-12-03 16:55 | `Line 283` & `Line 284` | “那不是你写漏了吗，Context1 和 Context2 及其 json 查了没” *(明确要求写漏/缺漏排查必须直查 `Context 1`/`Context 2` 及其 `.json`)* | 会话约束 *(尚未显式写入 `SKILL.md`)* |
| **11** | 2026-12-03 17:14 | `Line 289` | “把我让你补进会话记忆的所有内容，做成 skill，然后给我” | 生成 `msds-production-sop` Skill（全局 + 项目内） |
| **12** | 2026-12-04 10:19 | `Line 440` & `Line 445` | （`Line 440` 先指定放入 `TDS MSDS 重写版`，随后 `Line 445` 指示）“算了，先别放到这里，放到一个 out，跟着其他相关的附加产物，如 Context1、2 等一起” *(暂存 `Test_Kit\output\<型号>\`，待通过验证后再归档)* | 会话记忆 *(2026-12-04 新增，尚未同步进 `SKILL.md`)* |
| **13** | 2026-12-07 09:49–09:52 | `Line 1071` & `Line 1115` | “你觉得，你做的，是标准的吗” / “做的时候有问题为什么不说，做完之后为什么不审计，而是要等用户挑你问题，给我写份全面报告md，我要去优化工作流和Agent与机械的协作” | `PA-4821A_工作流与Agent机械协作深度复盘及优化报告.md` *(建议同步补入 `SKILL.md`)* |

---

## 二、 已固化 Skill 记忆全文（`msds-production-sop`）

您于 2026-12-03 17:14 指令将上述补充的会话记忆打包为 Skill，目前存在两份完全一致的副本：
- 全局 Skill：`C:\Users\Administrator\.agents\skills\msds-production-sop\SKILL.md`
- 项目内 Skill：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\.agents\skills\msds-production-sop\SKILL.md`

其当前实际内容（共 58 行，原样照录）如下：

```markdown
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
```

---

## 三、 本会话隐性上下文与项目状态记忆（截至 2026-12-07 10:14）

除上述 Skill 外，本会话当前上下文中保持以下实时状态记忆与系统规则约束：

### 3.1 系统常驻全局/工作区约束（非您本会话单独口述，但自动随每轮注入）
- **全局 `GEMINI.md`（`Ps-openspec` 总开关）**：含 Axiom 84–98（禁绕门禁、L0–L4 分层与防硬编码、通用性四维论证、`Axiom 86` 禁止仅凭退出码 `0` 交差、必须直读终版实测、`Axiom 88` 用户质疑升级为系统根因排查与记忆沉淀、`Axiom 90` 遇通用工作流报错禁止私改源码重跑、`Axiom 94` 项目产出禁入 `brain/` 目录须放项目目录）。
- **工作区 `f:\Workspace\DayWork\AGENTS.md`**：L0–L4 边界、Class A–D 改码红绿灯、OrthoAudit 正交与反启发式红线。

### 3.2 各型号任务记忆状态
- **`PU-202A`、`PU-202B`、`PU-202C`、`PU-218A`**：早期在 2026-12-03~12-04 曾产出与卡点交接；据 `MSDS_Agent_Issues_And_Mistakes_Log.md` 第 436 行“维护者改进说明”记载，连同 **`PU-303C`、`PU-303A`、`PU-608`** 合计 7 型号 56 份已闭环解锁并归档（注：本会话 12-07 仅对 `PA-4821A` 做了全量实物重验，上述 7 型号终版未在 12-07 重跑单独拆包核验）。
- **`PA-4821A`**：
  - 源文件 `F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\源文件材料\02-3 水性羟基丙烯酸二级分散体 PA\PA-4821A\PA-4821A msds_CN 冠志.docx` 第 9 节 pH 已改为 `6-8`（保留 `（按1:10的比例用水稀释）`）。
  - 目前 `TDS MSDS 重写版\{Word,PDF}\02-3 水性羟基丙烯酸二级分散体 PA\PA-4821A\` 与 `Test_Kit\output\PA-4821A\` 下虽存在 8 份 `PA-4821A msds_*` 且锁文件为 `APPROVED_FOR_DELIVERY`，但经 2026-12-07 09:50 实测拆包与 PDF 渲染，**已被确认存在致命缺陷（S3 6组分单行错位、EN Guanzhi S11 丢 `LD50 > 5,000` 与 43 段塌缩、EN Guocai S11 丢 `Polyacrylate dispersion`、CN S1 `1.1` 违反 `INV-S1-01`、EN S2 丢 `2.4` 等），处于不可交付状态**。

### 3.3 已知尚未同步进 `SKILL.md` 的记忆缺口（供您优化工作流参考）
对照本会话 12-03 至 12-07 的全部要求，当前 `msds-production-sop/SKILL.md` **漏记了 4 条关键规则**：
1. **`Line 445` 的暂存区优先原则**：先产出至统一 `output/<型号>/` 连同 Context 1/2/3 留存检查，而非一跑完就直接发往 `TDS MSDS 重写版`。
2. **`Line 155` & `Line 283-284` 的 Context1/2 核查约束**：禁止 Agent 自定义缩进参数；出现字段遗漏/错乱时必须直查 `Context 1` 与 `Context 2` 的 `.json`。
3. **过程主动预警（“做的时候有问题必须说”）**：Stage A/Context 2 若出现单格多换行组件、超长混排 S11 表、与 L1 DB (`parentTitlesEn` / `INV-S1-01`) 冲突等高危信号，哪怕未报 `EXIT 1`，也必须向用户预警而非静默放行。
4. **终局真物审计（“做完之后必须真审”）**：禁止仅凭 `--verifyAuditReports` 退出码 `0` 与既有锁文件交差；必须渲染 PDF 看图（首页/跨页/大表）并逐节核对行数与源文数值全集。
