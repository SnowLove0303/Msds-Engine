---
name: msds-production-sop
description: "MSDS 标准化产出作业规范与自主排障闭环 Skill：严格遵循 MSDS_Studio_Agent_Standard_Kit_v3.0.zip 标准流程、严禁私自改码、规范源文件/暂存区与 Word/PDF 归档目录、执行过程高危结构主动预警与终局 PDF 看图+实物真审，以及遇到问题先记 log 异常文档、再研判不改源码可解性并在权限内自主推进的执行铁律。"
---

# MSDS 标准化产出作业规范与自主排障闭环

> 本 Skill 固化用户指定的 MSDS 标准化产出全流程约束、目录归档规则、过程预警与真物审计门禁，以及问题处理闭环。执行任何 MSDS 产出任务时必须严格遵守。

---

## 一、 核心生产入口与禁改源码红线

1. **唯一标准流程包**：
   - 严格按照 `F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\output\MSDS_Studio_Agent_Standard_Kit_v3.0.zip`（工作区受控执行目录：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\体系交接文档\MSDS_Studio_Agent_Test_Kit\`）规定的标准流程与事项执行产出：
     1. 查询 L1 预设与命名格式（`--listPresets`、`--listNamingPatterns`）；
     2. 阶段 A（`--prepareOnly`）：导出 `Context 1`、`Context 2` 校对包与 L1 动态指导摘要（`l1GuidanceManifest`）；
     3. Agent 逐节治理 `Context 2`（先通读 `context2-content-classification/SKILL.md` 与本次 Stage A 绑定的 `user_classification_examples` 正反例索引，同时直查与校对 `*_context1_universal.json`、`*_context2_translations.json` 与 `*_context2_classification.json`，在 `__review_meta__.l1GuidanceReceipt` 签收动态摘要并为每条 `RED_WARNING` 注明引用的 L1 例证 ID 或不适用说明，逐项确认 `agentReview`）；
     4. 阶段 B（`--approveContext2`）：写入模板、绑定预设、受控导出 DOCX/PDF 并通过 Stage 06 机械审计（严禁联用 `--skipAudit`）；
     5. 三任务全量审计：运行 `run_three_task_audit_prep.mjs`（含 `--universalAudit`），完成**终局实物真审**（见第四节）后产出 4 份 `.md` 报告，最后执行 `--verifyAuditReports` 解锁。凡报告判 `FAIL`/`BLOCKED` 或存在未关闭缺陷，`--verifyAuditReports` 将以 `AUDIT_DEFECTS_OPEN` 非零阻断：属 `CONTEXT2_FIXABLE` 必须回流 Context 2 修正→重跑阶段 B→重做三任务审计直至清零；属 `ENGINE_OR_TEMPLATE_BLOCKER` 立即停机上报用户。
2. **绝对禁改源码红线**：
   - **禁止私自定位和修改任何程序源码**（`web/src/*`、`web/scripts/*`）以及审计脚本、校验规则或白名单；
   - 严禁编写 `python-docx`/XML 直改脚本或裸调 LibreOffice 绕过流水线；
   - **严禁自定义缩进、字号等几何参数**：Agent 只负责内容分类、层级归属、拆分与译文审校，排版参数必须由模板拓扑与 L1 策略自动带出；
   - 唯一允许调整的平面为 `Context 2` 输入（`classification`、`translations`、`facts`）。

---

## 二、 源文件、暂存与归档路径规范

1. **待标准化源文件根目录**：
   - `F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\源文件材料`
   - 若任务涉及修订源文档事实（如调整 pH 范围），修改落盘后必须**重跑阶段 A** 重建 `Context 1`/`Context 2`，严禁沿用修改前的旧 `Context` 缓存。
2. **先行暂存统一输出目录（先验后归档）**：
   - 每次执行须先产出至 `F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\体系交接文档\MSDS_Studio_Agent_Test_Kit\output\<型号>\`，连同 `Context 1/2/3`、诊断日志与四份审计报告同处核验，**不得未经真审直接覆盖正式归档库**。
3. **标准化产出物归档根目录**：
   - `F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\TDS MSDS 重写版`
   - 必须在归档根目录下严格区分存储为：
     - Word：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\TDS MSDS 重写版\Word\<大类目录>\<型号目录>\`
     - PDF：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\算法训练材料\TDS MSDS 重写版\PDF\<大类目录>\<型号目录>\`
   - 仅当三任务全量审计全部通过并解锁（`APPROVED_FOR_DELIVERY`）**且完成第四节实物真审**后，方可归档至上述目录，并在归档后复核 8 个目标文件与 `output/<型号>/` 产物哈希一致。
4. **大类归属判定原则**：
   - 具体型号从属哪个大类，**必须依据源文件 MSDS 中实际记载的产品名称来界定**，不可仅凭来源目录或型号前缀直接归类。

---

## 三、 过程治理解析与高危结构主动预警（做的时候有问题必须说）

1. **出现遗漏/错乱必查原始 JSON**：
   - 遇到疑似写漏、错位或映射异常，必须直接核对 `*_context1_universal.json`、`*_context2_classification.json` 与 `*_context2_translations.json`，不可只凭 `.md` 预览文本或口头猜测下结论。
2. **高危结构风险前置亮灯与 Agent 认知治乱铁律（严禁仅改标点敷衍放行）**：
   - 在阶段 A 识别与 `Context 2` 治理阶段，凡遇到 `RED_WARNING`（特别是 `COMPOUND_MULTI_KV_LINE` 多键值挤行、`COMPOUND_SIBLING_LABELS_UNSPLIT` 双同级标签粘连、`SEQUENCE_GAP_DETECTED` 序号断层），**绝对严禁仅做“半角 `:` 换全角 `：`”的表面脚本修改后批量盖章**！必须对照 `Context 1` 原文与 L1 `user_classification_examples` 正反例完成真正的结构重组：
     - **Section 2 `2.2 标签要素` 同级标签剥离与空象形图补无**：当源文已显式写出 `GHS-象形图`（但无具体图形）且与 `必须列在标签上的有害成份` 粘连在同一行时，必须拆分为两个同级 L1 加粗子标签：`GHS-象形图：无`（EN: `GHS pictograms: None`）与 `必须列在标签上的有害成份：`（EN: `Hazardous ingredients which must be listed on the label:`），并将涉及的多个成分拆为独立 L2 `VALUE_LINE` 逐行呈现（边界：仅当源文已显式写出象形图标签时补 `无`/`None`；若源文根本未提及象形图则保持零外生虚增）。
     - **Section 11 多物质毒理结构化重组（连续编号 + 逐项换行 + 物质间空行）**：当第 11 节涉及多种成分且源文将终点标题、物质名与多个 `K:V` 混排粘连时，必须通过 `unifiedNodes['11']`（标记 `restructuredByAgent: true`）将其重组为与目标模板同构的 **连续序号双列统一终点（`SEQ_LABEL` + `2_COL_KV`：`11.1`..`11.N`，移除冗余空壳总题头）**；右列严禁用分号把 `物种`/`结果`/`分类`/`方法` 挤在同一行，必须按黄金标准（`PU-2346A`/`HPU-7651`/锁定模板）每项子属性独立 `\n` 换行（写出真 `<w:p>` 段落），且同格不同物质之间空一行（`\n\n`），确保 100% 数值/方法守恒、零混排粘连与零大半页空白。
     - **多列共格压缩**：第 3 节或第 8 节多列表格中，多个组分/CAS/浓度被压进同一行同一格（含 `\r\n` 换行合并态）须核查拆分对齐；
     - **源文错译/缺漏与 L1 策略冲突**：如源文本身存在 `"可再生的毒性"` / `"人的感受"` / 组分名缺前缀等笔误，或 `Context 2` 与 `web/src/audit/legal-invariants-oracle.json`、`user_config.db`（如 `INV-S1-01` 中文 `1.1` 留空、`parentTitlesEn` 编号）存在业务口径冲突需裁定。
3. **`Context 2` 译文校对最低红线**：
   - 英文译文必须完整保留原条目序列号前缀（如 `2.1`–`2.5` 不可丢失 `2.4`），句号后合并多句必须保留空格（严禁 `.May` / `.Keep` 粘连），不得残留未翻译中文或低级机翻错词。

---

## 四、 终局实物真审与交接禁令（做完之后必须真审）

**严禁以“机械审计 PASS / `--verifyAuditReports` 退出码 0 / 锁文件 `APPROVED_FOR_DELIVERY` / 上游交接说明”代替真物检查。** 任何产出在宣布合格或归档前，必须亲手完成以下 4 项实测动作：

1. **PDF 渲染看图目检**：
   - 使用 `pymupdf`（`fitz`）将 CN 主版与 EN 主版的关键页（第 1–2 页含 S1–S3、长表 S8/S11 起始与跨页处、末页 S15–S16）渲染为 PNG 后实际看图核验：确认 S3 无组分名挤行导致 CAS 视觉错行、S11 无孤立标题文字墙、无标题与值跨页劈裂、无纯空/纯落款末页。
2. **全 4 份 DOCX 逐节结构对比**：
   - 拆包比对 4 份 DOCX（`CN 冠志`、`CN 国彩`、`EN Guanzhi`、`EN Guocai`）各节表行数与结构对称性（重点防 `EN` S11 塌缩少行或虚增 `11.2`/`11.3`）、子编号连续性（`2.1–2.5`）、`w:cantSplit` / `w:tblHeader` 完整性，并依据 `web/src/audit/legal-invariants-oracle.json` 双向核查（如 `INV-S1-01` 中文 `1.1` 留空且型号并入 `中文名称`、`INV-S8-01` 合法映射、冠志/国彩主体零串号）。
3. **源文实体与数值 1:1 核销**：
   - 逐节对账源文档 CAS 集合、组分名频次（如每节每个组分出现次数在各语种一致）、关键毒理数值（`LD50`/`LC50`）、H/P 码、象形图、理化改定值（如 `pH`）及强否定极性在 8 份交付物中 100% 守恒；确认英文版 CJK 字符残留为 `0`。
4. **三报告防幻觉自洽核对**：
   - 编写 `content` / `topology` / `final` 报告时，所有数字（`warningCount`、`missingCantSplitCount`、单元格/行实测值、PDF 页数与字符数）必须如实引自机器报告 JSON 与实物拆包结果；若 `universal_audit_report.json` 含 `warningCount > 0` 或 `topology_matrix.md` 含 `FAIL` / `—`，严禁写成“0 告警 / 全绿 PASS”。

---

## 五、 问题记录、研判与自主推进闭环

产出全过程中遇到任何问题、报错、卡点、实物异常或审计拦截，必须严格按以下顺序处理：

1. **先记录（同一篇持续追加）**：
   - 统一追加记录到：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\问题研究报告\MSDS_Agent_Issues_And_Mistakes_Log.md`。
   - **记录字段固定为**：`问题`、`报错内容（完整 log 提示，不贴源码）`、`原因`、`不改源码可解性研判`、`处理`、`反思`。
   - **不输出或堆砌系统优化建议**。

2. **再研判（不改源码能否解决）**：
   - 对照 `legal-invariants-oracle.json` 与 `Context 2` 权限边界，判断当前问题是否能在**不修改源码及其相关规则**的前提下解决（例如调整 `Context 2` 分类、层级 `hierarchyLevel`、节点 `1:N` 拆分、`translations.json` 译文/编号或极性表达等）。
   - 凡属**编辑器写入与审计计算口径冲突（如缩进/字号/行距不一致）、编译器压并或抽离聚合导致结构错乱（如 S3 多行共格错位、S11 塌缩）、模板残余错配、缺失 `cantSplit` 或运行期代码异常**者，均属**不改源码无法解决**。

3. **权限范围内直接推进 / 越界即停**：
   - **可不改源码解决**：**无需问询用户，直接在允许范围内（纯 `Context 2` 层）调整并继续推进**；推进过程中遇到的新卡点和问题同样持续记录到上述文档。
   - **不改源码无法解决**：**立即停止产出、禁止归档并向用户反馈**完整问题、报错 log/实测截图证据与现场路径，绝不私自改码或绕过门禁。
