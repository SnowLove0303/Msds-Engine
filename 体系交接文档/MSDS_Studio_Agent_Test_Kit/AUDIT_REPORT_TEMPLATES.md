# 三任务全量审计报告标准模板与核查清单 (Zero-Hardcoding)

> **使用说明**：本文件定义新 Agent 在阶段 B 完成后必须亲自产出的 3 份 `.md` 审计报告标准结构。
> 1. 审计前**必须先读取** `web/src/audit/legal-invariants-oracle.json` 与 `docs/MSDS_AGENT_COGNITIVE_AUDIT_MANUAL.md`，严禁把 L1 白名单内的法定合规行为误报为缺陷；
> 2. 必须对当前交付矩阵内的**全部 DOCX 与 PDF 文件**逐一核验，严禁抽检；
> 3. 报告落盘后必须通过 `node run_standard_production.mjs --verifyAuditReports --model="<DOC_ID>" --targetDir="<OUT_DIR>"`（含 `lint:audit` 反假报错门禁）方可解锁交付。

---

## 模板一：`<DOC_ID>_content_audit_report.md`（任务 1：四层对照内容审计）

```markdown
# <DOC_ID> 四层对照内容审计报告（Agent 审计任务 1）

## 1. 审计基线与四层对照范围
- **文档标识 / 型号**：`<DOC_ID>`
- **第一层（原生源文档直接读取，不走系统识别模块）**：`<SOURCE_DOCX_PATH>`
- **第二层（系统识别结果 Context 1）**：`<DOC_ID>_context1_recognition.md`
- **第三层（人工审校治理后 Context 2）**：`<DOC_ID>_context2_review.md` / `translations.json` / `classification.json`
- **第四层（全量最终产出物，覆盖目录下 100% DOCX 与 PDF）**：`<DOC_ID>_context3.md`（含四层实体守恒矩阵与全部交付物文件名清单）
- **核心准则**：遵从源文件内容准则、继承源文件内容，允许在策略层（L1：`web/src/audit/legal-invariants-oracle.json` / 用户策略库）和通用层（L2）允许的范围内进行内容编排处理。

## 2. 全量交付物 1:1 实体守恒核销（4 DOCX + 4 PDF 全列出，严禁抽检）
- （逐一列出并核销 `<DOC_ID>_context3.md` 中扫描到的全部 DOCX 与 PDF 文件名、CAS 差集、型号命中与 CJK 残留状态）

## 3. 逐章节四层对照与允许编排核销表
| 章节 | 源文要点摘要（第一层） | 产出物核对（全预设 × 全语种，第四层） | L1 策略层 / L2 通用层允许编排依据 | 结论 |
| :--- | :--- | :--- | :--- | :--- |
| 第 1 节 .. 第 N 节 | （逐节实测核对，不跳节） | （核对品名、主体预设字段、数值、单位、译文一致性） | （如适用，标明命中 Oracle ID 或通用拆分/去重规范） | PASS / FAIL |

## 4. EN 译文质量与语义专业度专项核销（对照 Context 3 EN 全文逐节实测）
| 核查维度 | 核查范围（第 1–16 节 EN 全文） | 实测结果与典型抽核例证 | 结论 |
| :--- | :--- | :--- | :---: |
| **化学/GHS/法规专业术语** | 品名、组分名、毒理/生态端点、OECD/GB/EC 法规与防护术语 | （列出实测核对的典型术语及是否符合行业规范） | PASS / FAIL |
| **强否定与安全指令极性** | 第 2/4/5/6/7/13/14 节含 `禁止/严禁/切勿/不得/不要` 条款 | （列出原文否定句 ↔ 英文译文对照，确认零极性反转） | PASS / FAIL |
| **数值/单位/符号对称** | 百分比区间、温度、LD50/LC50、EN 374-3 阈值、化学式 | （确认英文版数值、单位与范围符号 100% 对称） | PASS / FAIL |
| **语法流畅度与中式直译排查** | 逐节全句排查生硬直译、残缺从句、单复数错误或词不达意 | （无阻断性错译；若有可优化表达，列于下方 TM 建议） | PASS / PASS_WITH_NOTE |
- **建议纳入 L1 翻译记忆的优化词条**（如有）：`源文` → `当前译文` → `建议优化译文`（如无则注明“当前全篇译文专业准确，无待优化项”）。

## 5. 敌手反向挑刺核查清单
- [ ] **零缺漏核查**：源文档事实、CAS、理化指标、温控条件、防护/毒理/生态/法规条款无遗漏。
- [ ] **零外生虚增核查**：未注入源文档未提及的危害分类、象形图/信号词、防护建议或模板示范残留值。
- [ ] **父级题头与剪枝核查**：统领下级子项的父级分类题头按规范保留或剪枝，叶子空值项未开天窗。
- [ ] **双语/多语同构与术语准确性**：译文符合目标语行业专业规范，数值、公差、单位与符号 100% 对称。
- [ ] **L1/L2 允许编排交叉核验**：未将 `legal-invariants-oracle.json` 与 L2 通用编排规范授权的合规改写误报为缺陷。

## 6. 任务 1 单项结论
- **结论**：`PASS` / `FAIL`（附具体阻断项编号与实测证据）
```

---

## 模板二：`<DOC_ID>_topology_audit_report.md`（任务 2：9 层动态拓扑与策略对照审计）

```markdown
# <DOC_ID> 9 层动态拓扑与策略对照审计报告（Agent 审计任务 2）

## 1. 审计对象与对照基准（100% 全量交付物清单）
- 列出当前交付矩阵下**全部** DOCX 与 PDF 文件路径、文件大小与修改时间戳（确保晚于阶段 B 启动时间且无杂件）。
- **唯一对照基准**：`EffectiveTopology = 合并(RawTemplateTopology, L1 UserPolicy)`，记录 `<DOC_ID>_topology_matrix.md` 中的 L1 策略溯源（`provenance`: `from_template` vs `overridden_by_policy`）。

## 2. 9 层动态拓扑参数对照与四档合规裁决
> **合规判定法则**：① **硬阻断不变量**（`docGrid/snapToGrid`、`cantSplit`、`tblGrid` 表宽/列数、通栏 vs 分列缩进策略、全篇字阶字体均一）不符即 `FAIL`；② **L1 策略覆写**（`overridden_by_policy`）以 L1 策略为准判 `PASS`；③ **合法容差**（`≤ 20 dxa`）与**共享参数**（允许 `PARENT_LABEL` 与 `SUB_LABEL` 共享字体字号）判 `PASS`；④ **非阻断原型差异**（如 `vAlign`/`lineRule`/边框继承微差）判 `PASS_WITH_NOTE`。

| 层级与维度 | 核查字段（对照 `<DOC_ID>_topology_matrix.md`） | 实测观测结果与策略溯源 | 裁决 (`PASS` / `PASS_WITH_NOTE` / `FAIL`) |
| :--- | :--- | :--- | :---: |
| **Layer 1：文档默认基准** | `docDefaults`、`docGrid.linePitch`、`snapToGrid` | （确认无吸附翻倍风险） | PASS / FAIL |
| **Layer 2–4：页面/页眉页脚/正文流** | `sectionsPageFormat`、`titlePg`、`headers/footers`、`bodyFlow` | （母版骨架与示范清零核销） | PASS / FAIL |
| **Layer 5：表格网格与边框** | `standardTableWidthDxa`、`standardTwoColGridDxa`、`standardCellMargins`、`standardInsideBorders` | （`tblGrid` 守恒与全预设零串号） | PASS / FAIL |
| **Layer 6：行与单元格几何** | `standardRowHeightDxa`、`rowHeightRule`、`cantSplit`（防跨页腰斩）、`vAlign` | （核销 `missingCantSplitCount` 与非阻断原型差异） | PASS / PASS_WITH_NOTE / FAIL |
| **Layer 7：大纲缩进与制表位** | `indentTiersDxa`、`tabStops` (`tierA`/`tierB`)、`fullWidthAlignMode` vs `multiColKvAlignMode`、`provenance` | （通栏大纲 vs 分列顶格分别核销） | PASS / FAIL |
| **Layer 8：分角色统一参数** | `resolveUnifiedRoleParam`（`SECTION_HEADER`～`EXPLANATION` 的字体、字号、`expectedBold`） | （明确允许 `PARENT_LABEL` 与 `SUB_LABEL` 共享字体字号） | PASS / PASS_WITH_NOTE / FAIL |
| **Layer 9：完备性与 PDF 物理渲染（必填实测证据）** | `completenessCheck`、全份 PDF 总页数、第 1 页与全部非末页最低填充率、末页纯空检测、`pymupdf` 渲染 PNG 目检结果 | （逐份列出全部 PDF 页数、首页/非末页最低填充率与实际看图目检结论，严禁仅贴文件名交差） | PASS / FAIL |

## 3. 任务 2 单项结论
- **结论**：`PASS` / `PASS_WITH_NOTE` / `FAIL`（附具体几何偏差项、L1 策略说明与实测证据）
```

---

## 模板三：`<DOC_ID>_final_audit_report.md`（任务 3：综合终审裁决）

```markdown
# <DOC_ID> 综合终审裁决报告（Agent 审计任务 3）

## 1. 审计凭据汇总（必须如实引自机器报告 JSON，严禁谎报 0 告警）
- **机械审计结果**：`run_standard_production.mjs --approveContext2` 退出码、`universal_audit_report.json` 实测 `errorCount`（必须为 `0`）与 `warningCount`（如实引用实测值，若 `> 0` 严禁谎称 0 告警）。
- **交付物 SHA-256 完整性**：确认全部交付物与 `<DOC_ID>_three_task_audit_lock.json` 记录的 SHA-256 哈希一致、未被静默篡改。
- **内容审计结论（任务 1）**：引用 `<DOC_ID>_content_audit_report.md` 结论与关键发现。
- **拓扑审计结论（任务 2）**：引用 `<DOC_ID>_topology_audit_report.md` 结论、全部 PDF 页数/填充率与看图目检记录。
- **L1 法定白名单复核**：确认任务 1 与任务 2 的结论均未与 `legal-invariants-oracle.json` 冲突。

## 2. 交付物 1:1 双向核销表
| 序号 | 交付物文件名 | 格式 | 所属预设 / 语种 | 存在性 & 字节数 | 综合判定 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `...` | DOCX / PDF | `...` | 正常 | PASS / FAIL |

## 3. 非阻断 `PASS_WITH_NOTE` 与 L1 沉淀建议汇总
- **EN 译文润色 / TM 优化建议**（汇总自任务 1 第 4 节，供维护者沉淀至 L1 `user_translation_memory`）：（列出建议词条，无则填“无”）。
- **非阻断拓扑原型微差**（汇总自任务 2，确认不影响视觉对齐与分页）：（列出说明，无则填“无”）。

## 4. 终审裁决与缺陷闭环分流（呈报用户）
- **最终状态**：`APPROVED_FOR_DELIVERY`（准予交付）/ `BLOCKED`（阻断，`--verifyAuditReports` 将以 `AUDIT_DEFECTS_OPEN` 非零退出码 `1` 硬拦截）
- **缺陷闭环分流（若为 `BLOCKED` 或存在未关闭缺陷，必填）**：
  - `CONTEXT2_FIXABLE`（内容/分类/译文/编号/换行问题）→ 立即回流 `Context 2` 修正 → 重跑阶段 B → 对最新产物重做全量三任务审计直至清零；
  - `ENGINE_OR_TEMPLATE_BLOCKER`（不改源码无法解决的引擎/模板/渲染问题）→ 立即停机并呈报完整错误日志与实测截图等待用户裁决，严禁私自改码或带病交付。
```
