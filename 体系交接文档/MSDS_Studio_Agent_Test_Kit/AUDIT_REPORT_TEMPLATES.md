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

## 4. 敌手反向挑刺核查清单
- [ ] **零缺漏核查**：源文档事实、CAS、理化指标、温控条件、防护/毒理/生态/法规条款无遗漏。
- [ ] **零外生虚增核查**：未注入源文档未提及的危害分类、象形图/信号词、防护建议或模板示范残留值。
- [ ] **父级题头与剪枝核查**：统领下级子项的父级分类题头按规范保留或剪枝，叶子空值项未开天窗。
- [ ] **双语/多语同构与术语准确性**：译文符合目标语行业专业规范，数值、公差、单位与符号 100% 对称。
- [ ] **L1/L2 允许编排交叉核验**：未将 `legal-invariants-oracle.json` 与 L2 通用编排规范授权的合规改写误报为缺陷。

## 5. 任务 1 单项结论
- **结论**：`PASS` / `FAIL`（附具体阻断项编号与实测证据）
```

---

## 模板二：`<DOC_ID>_topology_audit_report.md`（任务 2：动态拓扑结构审计）

```markdown
# <DOC_ID> 动态拓扑结构审计报告（Agent 审计任务 2）

## 1. 审计对象（100% 全量交付物清单）
- 列出当前交付矩阵下**全部** DOCX 与 PDF 文件路径、文件大小与修改时间戳（确保晚于阶段 B 启动时间且无杂件）。

## 2. 七大动态拓扑维度实测核销（对照 TemplateProfile / EffectiveTopology）
| 维度 | 核查内容 | 实测方式与观测结果 | 结论 |
| :--- | :--- | :--- | :--- |
| **维度 1：模板与示范清零** | 母版骨架匹配、历史示范值 100% 清零、页眉页脚样式与动态字段原生继承 | （实测 XML / Context 3） | PASS / FAIL |
| **维度 2：企业预设与主体隔离** | 各预设主体名称、地址、联系方式绑定准确，多主体间 100% 零串号 | （逐份对比） | PASS / FAIL |
| **维度 3：表格网格与形态适配** | `tblGrid` 总宽与列数守恒，“格式服从原文”（通栏/多列/拆行/合并结构匹配） | （对照 `target_topology_9layer.json`） | PASS / FAIL |
| **维度 4：边框与对齐几何** | 外框/内框连续性、值格顶格与居中网格零多余缩进、未编号标签与序号标签基线齐平 | （实测 XML `tblBorders`/`tcBorders`/`ind`/`jc`） | PASS / FAIL |
| **维度 5：行高、垂直居中与 Tokens** | `trHeight` 与 `vAlign` 按角色继承 `TemplateProfile`、字阶统一、化学式上下标富文本、标点纯度 | （实测 XML `trHeight`/`vAlign`/`sz`/`vertAlign`） | PASS / FAIL |
| **维度 6：目标语纯度与对称** | 外文版零源语字符残留，各语种章节/行结构对称 | （实测字符扫描） | PASS / FAIL |
| **维度 7：受控 PDF 通道与渲染质量** | 由 `pdf-converter.js` 受控产出；PDF 文本完整、无末页纯空、无文字压线/截断/豆腐块 | （实际抽页渲染/文本提取观察） | PASS / FAIL |

## 3. 任务 2 单项结论
- **结论**：`PASS` / `FAIL`（附具体几何偏差项与实测证据）
```

---

## 模板三：`<DOC_ID>_final_audit_report.md`（任务 3：综合终审裁决）

```markdown
# <DOC_ID> 综合终审裁决报告（Agent 审计任务 3）

## 1. 审计凭据汇总
- **机械审计结果**：`run_standard_production.mjs --approveContext2` 退出码与告警数（必须为 0）。
- **内容审计结论（任务 1）**：引用 `<DOC_ID>_content_audit_report.md` 结论与关键发现。
- **拓扑审计结论（任务 2）**：引用 `<DOC_ID>_topology_audit_report.md` 结论与关键发现。
- **L1 法定白名单复核**：确认任务 1 与任务 2 的结论均未与 `legal-invariants-oracle.json` 冲突。

## 2. 交付物 1:1 双向核销表
| 序号 | 交付物文件名 | 格式 | 所属预设 / 语种 | 存在性 & 字节数 | 综合判定 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `...` | DOCX / PDF | `...` | 正常 | PASS / FAIL |

## 3. 终审裁决（呈报用户）
- **最终状态**：`APPROVED_FOR_DELIVERY`（准予交付）/ `BLOCKED`（阻断，附需停机汇报的问题详情）
- **说明**：若存在任何仅靠调整 Context 2 输入无法解决的底座或渲染问题，须在此明确列出并停机等待用户裁决。
```
