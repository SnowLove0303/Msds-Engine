# 问题清单与深度审计记录 (`2026-12-02-pu1004-classification-topology-and-source-governance`)

> **立案基准**：基于对 `PU-1004` 最终双语交付物（`PU-1004_ZH_冠志.docx` / `PU-1004_EN_Guanzhi.docx`）全 16 节内容分类与拓扑参数的纯只读实测审计，以及用户明确提出的源文件结构化治理准则。

---

## 1. 1:1 需求物理对账矩阵 (RTM)

| 序号 | 用户原始诉求 | 对应业务目标与验收口径 |
| :--- | :--- | :--- |
| **REQ-01** | 先审计产出物存在的内容分类错误与拓扑参数错误问题 | 对中英文交付物全 16 节逐行、逐段审计，完整暴露内容角色误判、结构错列、中英文分类不一致及 `indent`/`hanging`/`tab`/`vAlign`/`lineSpacing`/`lineRule` 等拓扑参数偏差。 |
| **REQ-02** | 四位数序号与标签的间隔过宽，导致同类低于四位数序号与之对齐时宽度过大 | 解决长序号（如 `11.10` / `9.10`–`9.23`）拉宽整节制表位导致短序号（如 `11.1`–`11.9`、`9.1`–`9.9`）序号与标签间隔过大的排版失衡问题。 |
| **REQ-03** | 排查并修复 S12「`其他:\n无数据资料。`」异常 | 修正源文件杂乱合并格造成的 `其他:\n无数据资料。` 错行/错类问题，按标准双列 KV 或规范子项重构呈现。 |
| **REQ-04** | 明确源文件内容治理准则：遵从原意但不代表不能对杂乱源文件做结构化改动 | 确立“事实零捏造、结构可治理”原则：对源文件中合并乱行、错列、缺失标点、冗余空白等杂乱结构进行语义清洗与规整。 |
| **REQ-05** | Section 2 内容处理需要一套标准化用户策略 | 将 Section 2 的标题/子标签拆分、换行、冒号、加粗、缩进等风格偏好沉淀为标准化的 L1 用户策略（不写死在 L2 通用引擎）。 |
| **REQ-06** | `安全储存`、`废弃处置`、`其他危险` 是否应与 `事故响应：` 平级 | 核实并统一 Section 2 中 `预防措施`、`事故响应`、`安全储存`、`废弃处置`（及 `其他危险`）的层级归属与同级对齐规则。 |
| **REQ-07** | P 值是否统一采用换行策略（不与标签同行）以保证 P 值对齐 | 将单一/多条 P 值（含 `P304+P340`、`P405`、`P501`）统一按换行策略渲染为同级 `VALUE_LINE`，保证所有 P 值左边界完全对齐。 |
| **REQ-08** | 接收用户后续提供的「标准版」并做数据分析，提炼通用层与用户数据层优化方案 | 以用户标准版为真值基准，对比源文档与当前产出物做结构化差异分析，提炼内容治理规则并分别下沉至 L2 通用引擎与 L1 用户策略/数据层。 |

---

## 2. 详细问题清单 (`[ISSUE-01]` – `[ISSUE-05]`)

### `[ISSUE-01]` S12「`其他:\n无数据资料。`」错列与错类（CN & EN）
- **现象复现**：
  - 源文件 `PU-1004 msds_CN 冠志.doc` S12 `r4` 为单列合并格 `"其他：\r\n无数据资料。"`，夹在 `12.1 生态毒性`（双列）与 `12.2 持久性和降解性`（双列）之间。
  - 产出物 CN `S12 r3` 输出为单列两段 `"其他: \r\n无数据资料。"`（`bold=false`）；EN `S12 r3` 输出为单列两段 `"Other:\r\nNo data available."`（`bold=false`）。
- **Root Source**：源文档杂乱合并格；Context 2 治理层未识别“单列 `短标签：\n值` 且位于双列 KV 兄弟行之间”的伪 KV 模式，机械归类为 `EXPLANATION`。
- **Consumer Sink**：CN/EN `S12 r3` 版式割裂、标签未加粗、破坏全节双列表格一致性。
- **验收判据**：按照“事实零捏造、结构可治理”原则，将 `其他：` / `Other:` 与 `无数据资料。` / `No data available.` 结构化拆分为标准双列 KV（左列加粗标签，右列常规值）或统一子项，消除单列硬换行乱块。

### `[ISSUE-02]` S2 拓扑容器与内容分类错位（CN & EN）
- **现象复现**：
  - 最终产出物 `S2` 呈现为 25 个独立表格行（`r0` 标题 + `r1..r24`），其中 `r6`（`2.2 GHS标签要素：` | `警示词：无信号词`）、`r8`（`警示性说明：` | `可能引起...`）、`r9`（`2.3 防范说明：` | `预防措施：`）、`r17`（`事故响应：` | `P304+P340...`）被错拆为**两列**（`cols=2`）。
  - `auditContentClassificationConformance` 对 CN/EN `S2 r1` 均报 2 条 `ERROR`：
    - `CLASSIFICATION_INDENT_MISMATCH: [S2 r1 ""] 分类角色 EXPLANATION 的层级缩进 (420 dxa) 不符合统一规定 (0 dxa)`
    - `CLASSIFICATION_BOLD_MISMATCH: [S2 r1 ""] 分类角色 EXPLANATION 的加粗状态 (true) 不符合统一规定 (false)`
  - `S2 r2..r24` 在拓扑识别中 `sz=undefined, f=undefined`（缺少显式运行级字体字号属性）。
- **Root Source**：
  1. 模板 `S2` 为多行结构，`FULL_WIDTH_OUTLINE` 编译与多行 KV/删行混用导致 `S2` 未收敛为单一通栏大纲容器（或两列残留被写入）；
  2. 机械审计 `auditContentClassificationConformance` 仅在 `cells.length === 1 && paras.length > 1` 时走大纲逐段核验，导致多行 `S2` 漏检子项缩进/加粗并误报 `r1` 为 `EXPLANATION`。
- **Consumer Sink**：CN & EN `S2` 出现两列错拆、缩进/加粗层级不一致、机械审计报 `ERROR` 却在 Stage 6 漏放。
- **验收判据**：CN & EN `S2` 严格按通栏大纲（或统一无错列容器）渲染，消除任何两列错拆；显式写入规范字体字号；机械审计全段落核验通过且 `ERROR = 0`。

### `[ISSUE-03]` 四位数序号（`11.10` 等）拉宽整节序号-标签间距（CN & EN）
- **现象复现**：
  - 在 `S11` 中因存在 5 字符序号 `11.10`，整节 `targetTabDxa` 被抬升至 `599 dxa`，导致同表内所有短序号（`11.1`–`11.9`）的序号与标签之间空白过宽。
  - `auditContentClassificationConformance` 在 CN & EN 均对 `S11 r2..r11` 连续报出 10 条 `WARNING`：`CLASSIFICATION_HANGING_MISMATCH: 分类角色 SEQUENCED_LABEL 的悬挂缩进 (599 dxa) 不符合统一规定 (420 dxa)`。
- **Root Source**：`applyTopologyTypographyLock` 按整节最大序号长度一刀切计算 `targetTabDxa`，未对长序号做紧凑宽度阶梯（或按同长度档位收敛），迫使全部短序号迁就四位数序号。
- **Consumer Sink**：CN & EN `S11`（`11.1–11.9`）视觉间距过宽，机械审计报 10 条 `CLASSIFICATION_HANGING_MISMATCH` 警告。
- **验收判据**：优化序号-标签紧凑制表位策略（避免四位数序号大幅拉宽短序号间距），并同步校准机械审计标准，使 `CLASSIFICATION_HANGING_MISMATCH = 0`。

### `[ISSUE-04]` 跨语言内容分类角色与文本规整不一致
- **现象复现**：
  1. **S15 `r3`**：CN `"符合下列法规要求："` 为 `bold=true`（`SUB_LABEL`），EN `"Complies with the following regulatory requirements:"` 为 `bold=false`（`VALUE_LINE`）；
  2. **EN `S11 r7`**：`"11.6 Carcinogenicity"` 缺失冒号（其余 `11.1–11.10` 均有冒号 `:`）；
  3. **EN `S6 r1`**：未像 CN `S6 r1` 一样按语义分段（CN 为 2 段，EN 合并为 1 段）。
- **Root Source**：EN 模板标签保留/分类映射与中文结构节点未完全对齐；标点归一化及多句分段规则未覆盖上述情形。
- **Consumer Sink**：CN/EN 同义节点加粗角色不对称、EN `11.6` 标点缺失、EN `S6.1` 分段缺失。
- **验收判据**：中英文同义节点分类角色、冒号规范及分段结构 100% 对齐。

### `[ISSUE-05]` 拓扑样式参数残留漂移（`vAlign` / `lineSpacing` / `lineRule`）
- **现象复现**：
  - **`vAlign` 漂移**：CN `S4 r1..r5`、`S10 r1..r3`、`S16 r1` 与 EN `S4 r1..r5`、`S7 r1..r2` 为 `center`（目标拓扑为 `top`）。
  - **`lineSpacing` / `lineRule` 漂移**：CN `S7 r2` 行距 `375` (`atLeast`) 偏离 `300` (`auto`)；CN `S13 r1` 行距 `300` (`auto`) 偏离 `240` (`atLeast`)；CN/EN `S1`、`S2`、`S3`、`S11.10–11.11`、`S12.5` 多处 `lineRule` 缺失（`MISSING` vs `auto`）。
  - 以上问题在机械审计中分别产生 CN `34` 条 `WARNING`、EN `29` 条 `WARNING`。
- **Root Source**：写入、克隆行及通栏渲染环节未将单元 `vAlign`、段落 `lineSpacing` 与 `lineRule` 统一锁定至目标拓扑基准。
- **Consumer Sink**：交付物存在局部行距不一、垂直居中与顶对齐混杂，审计警告未清零。
- **验收判据**：所有写入与克隆单元格的 `vAlign`、`lineSpacing`、`lineRule` 统一锁定至目标拓扑基准，拓扑参数漂移警告清零。

### `[ISSUE-06]` Section 2 统一序号父级标签策略、层级平级性与 P 值换行对齐
- **现象复现**：
  - 当前产出物中，`预防措施：` 与 `事故响应：` 为带换行的父级子标签（但 `事故响应：` 后紧接的 `P304+P340` 在模板多行中与标签错放），而 `安全储存：P405...`、`废弃处置：P501...`、`其他危险：无适用资料。` 为标签与值同行；
  - 导致 P 值（`P201..P280`、`P304+P340..P370+P378`、`P405`、`P501`）视觉左边界无法统一对齐，且 Section 2 父级序号与内容处理规则尚未收口为可复用的 L1 标准化用户策略。
- **用户裁定（2026-12-02）**：
  - 确立 **L1 用户层 Section 2 统一序号父级标签策略**：父级序号统一为 `2.1`（分类）、`2.2`（标签要素）、`2.3 防范说明：`、`2.4 其他危险：`（`SEQUENCED_LABEL`, `hierarchyLevel: 0`, `boldLabel: true`）；
  - `2.3` 下辖 `预防措施：`、`事故响应：`、`安全储存：`、`废弃处置：` 全部平级为 `SUB_LABEL`（`hierarchyLevel: 1`, `boldLabel: true`），所有 P 值统一独立换行作为 `VALUE_LINE`（`hierarchyLevel: 2`, `boldLabel: false`）。
- **Root Source**：L1 用户策略尚缺少 Section 2 统一序号父级标签与大纲换行策略（`parentSequencePolicy` / `breakBeforeCodedStatements`），当前 L2 仅按原始分号/冒号行内直出。
- **Consumer Sink**：Section 2 父级序号、子标签层级与 P 值对齐不统一。
- **验收判据**：将通用补号/平级/换行能力沉淀入 L2、将 `2.1–2.4` 父级序号目录与 P 值换行偏好沉淀入 L1 用户策略，并同步更新 `PU-1004` Context 2 与最终双语产出物。

---

## 3. 前瞻性扩展提案清单

1. **【提案 A】杂乱源文件“单列伪 KV”通用语义拆解能力**：在 Context 2 治理层增加通用识别——当单列单元格内为“短标签 + 冒号 + 换行 + 值”且上下文处于双列 KV 语境中时，自动升格拆解为标准双列 KV。
2. **【提案 B】机械审计 `0 ERROR + 0 WARNING` 强制发布门禁**：在 Stage 6 将 `auditContentClassificationConformance` 全量 `ERROR`（含缩进/加粗/角色错配）与核心拓扑参数漂移纳入硬阻断，杜绝“带病放行”。
3. **【提案 C】Section 2 标准化用户策略（L1 Policy）与标准版逆向数据分析**：以用户后续提供的标准版为 Ground Truth，提炼 L2 通用语义规则与 L1 用户策略 Schema（含子标签平级与 P 值统一换行策略）。
