# PA-4902 Baseline 与最新盲测产出（Blind）全量差异分析报告

> **分析日期**：2026-12-01  
> **目标仓库**：`F:\MSDS-Engine`（分支 `msds-engine-v2.0-rebuild`，提交 `1872b78`）  
> **对照对象**：
> - **源文件**：`F:\MSDS-Engine\算法训练材料\源文件材料\02-4 水溶性丙烯酸树脂 PA\PA-4902\PA-4902msds_CN 冠志___源文件留存.docx`
> - **基线标准版（Baseline）**：`F:\MSDS-Engine\test-outputs\4902\PA-4902_ZH_冠志.pdf` / `.docx` 及同目录中间产物
> - **最新盲测版（Blind）**：`F:\MSDS-Engine\test-outputs\4902-blind\PA-4902_ZH_冠志.pdf` / `.docx` 及同目录中间产物

---

## 一、项目规范基线梳理（Skill 分层、主基线与内容分类准则）

### 1.1 架构分层与 V2.0 主基线（`msds-engine-architecture-governance/SKILL.md`）
- **三层正交边界**：
  - **L1（用户数据与可插拔情境层）**：`web/data/user_config.db`、`user-config-db.js`、`Template Profile`。承载客户抬头、TM、标签映射（`user_label_mappings`）、治理策略（`user_governance_policies`）、缩进/折行策略等可变配置。
  - **L2（通用引擎与标准流水线层）**：`recognition-engine.js`、`template-topology-recognizer.js`、`topology-classification-schema.js`、`topology-matcher.js`、`context-governor.js`、`template-editor.js`、`universal-editor-primitives.js`、`ooxml-io.js`。**严禁写死型号、企业名、固定章节号或固定业务词表**。
  - **L3（门禁审计与交互入口层）**：`universal-mechanical-audit.js`、`lint_code_invariants.mjs` 等，负责独立核销与静态反硬编码阻断。
- **V2.0 旧版拔除与主链路约束（`REQ-004` ~ `REQ-012`）**：
  - 提交 `1872b78` 将 8 个 V1 旧版模块（含 `5374` 行的 `docx-engine.js`）物理隔离至 `web/src/legacy/`，纯 OOXML 底层原语迁入 `web/src/ooxml-io.js`，通用通栏原语沉淀至 `web/src/universal-editor-primitives.js`（`renderUniversalFullWidthRow`）。
  - **`REQ-004`（通栏折行容量策略）**：依据 `colWidthDxa` 与 `fontSize` 计算单行视觉容量，超出容量或含显式枚举分隔时拆分为 `Label：`（当前层级）+ 下一行 `Value`（`hierarchyLevel + 1`）。
  - **`REQ-006`（Context 2 禁止脚本代庖）**：Context 2 的语义分类、父子归属与跨节迁移归位必须由 Agent 依据 `context2-content-classification` 完成治理（`reviewedByAgent: true`）后回传 Stage B。
  - **`REQ-007`（分列 vs 通栏缩进法则）**：分列采用 `hang_with_parent_prefix`（一级 `left=tierA, hanging=tierA`，二级 `left=tierA`）；通栏采用 `stepped_indent`（一级序号 `left=labelTextAnchor, hanging=labelTextAnchor`；二级 `labelTextAnchor + twoCharStep`；三级 `labelTextAnchor + 2 * twoCharStep`）。

### 1.2 内容分类体系（`context2-content-classification/SKILL.md`）
- **核心原则**：**事实载荷 100% 不可改，结构角色必须标准化重组**；依据“逻辑从属包含律（Part-of / Kind-of）”而非源文缩进表象判定 `SEQUENCED_LABEL`、`PARENT_LABEL`、`SUB_LABEL`、`VALUE_LINE`。
- **六大通用处理算子**：构型混杂重投影（通栏 ↔ 分列）、粒度不对称拆包（分号/多编号 `1:N` 拆行）、层级残缺补齐与同粒度对齐、跨区错位迁移归位（`MIGRATED_CONTENT`）、表达式归一化、源文冲突暴露（`Action Ledger`）。

---

## 二、4902 Baseline vs Blind 全量差异对照

### 2.1 全局 16 节扫描总览
对 `PA-4902_context1_recognition.md`、`PA-4902_context2_classification.json`、`PA-4902_output_topology_params.json` 与最终渲染 `PA-4902_ZH_冠志.docx` 逐表逐段比对：
- **Context 1 源文识别**：Baseline 与 Blind **100% 一致**（`PA-4902_context1_recognition.md` 完全相同）。
- **分列与常规表格章节（Section 1, 3–10, 12–16）**：`unifiedNodes` 差异数 **`0`**，最终 DOCX 表格段落、缩进、粗细差异数 **`0`**。**分列结构总体稳定且与基线完全一致**。
- **全部退化集中于通栏章节**：仅 **Section 2**（`36` 段 vs `32` 段，`29/32` 节点差异）与 **Section 11**（`11` 段 vs `10` 段，`9/10` 节点差异）存在显著内容分类、换行、缩进、顺序与加粗差异。

---

### 2.2 Section 2 逐项差异明细（Baseline `36` 段 vs Blind `32` 段）

| 差异维度 | Baseline（标准基线） | Blind（最新盲测） | 严重度 |
| :--- | :--- | :--- | :---: |
| **1. `2.2` 序号与缩进** | `r1c0p3`: `ind={left:420, hanging:420}` \| `B:2.2 [TAB] B:标签要素： B:无` | `r1c0p8`: `ind={left:0}` \| `B:标签要素： B:无`（**丢失 `2.2` 序号前缀，退化为顶格**） | 🔴 高 |
| **2. `请注意以下物质` 拆行** | `r1c0p5`: `ind={left:900}` \| 单行 `请注意以下物质：N,N-二甲基乙醇胺，中和剂，已键合为盐，质量浓度小于1.0%` | `r1c0p3` (`900`) + `r1c0p4` (`1380`)：被拆成两行 | 🟡 中 |
| **3. `GHS分类` 枚举拆行** | `r1c0p6` (`900`) `GHS分类：` 下拆为 `r1c0p7..11`（`1380`）**5 个独立段落**（`依然液体3 H226` / `急性毒性4 吸入性 H332` / `急性毒性4 经皮H312` / `皮肤腐蚀1B H314` / `特异性靶器官... H335`） | `r1c0p5` (`900`)：**未拆行**，5 项危险性分类全部以分号拼接打包在 1 个段落内，且紧随的 `特定阈值浓度≥5%`（`1380`）失去分组上下文 | 🔴 高 |
| **4. 迁移附注归位** | `请注意以下物质` 与 `GHS分类` 置于 `2.2 标签要素` 之后；`物理化学危险`、`健康危害`、`环境危害` 置于 `2.3 危险性说明` 之下（`r1c0p16..18`） | 6 条 S3 迁移附注全部挂载在 `2.1` 下；`物理化学危险`、`健康危害`、`环境危害` **错位掉到 Section 2 最末尾**（`2.4 防范说明 -> 废弃处置` 之后，`r1c0p28..30`） | 🔴 高 |
| **5. `2.4 事故响应` 子项层级** | `r1c0p25` `事故响应：`（`900`），其下 `吸入`、`眼睛、皮肤接触`、`食入`、`泄露`、`灭火` 均缩进至 `left=1380` | `r1c0p18` `事故响应：`（`900`），其下 5 个子项全部停留在 **`left=900`**，与父级平级、层级坍塌 | 🔴 高 |

---

### 2.3 Section 11 逐项差异明细（Baseline `11` 段 vs Blind `10` 段）

| 差异维度 | Baseline（标准基线） | Blind（最新盲测） | 严重度 |
| :--- | :--- | :--- | :---: |
| **1. 成分父标签缩进** | `水溶性羟基聚丙烯酸酯`（`r3c0p0`）与 `乙二醇丁醚：`（`r3c0p3`）均标为顶格 **`left=0`** | 两者均被改标为 `SUB_LABEL (L1)`，缩进变为 **`left=480`**，与下属指标平级 | 🔴 高 |
| **2. 复合指标拆行** | `r3c0p1`: `毒性：无资料`；`r3c0p2`: `刺激性：无资料`（拆为 2 行） | `r3c0p1`: `毒性：无资料；刺激性：无资料`（**未拆行**） | 🔴 高 |
| **3. 毒理明细标签规范化** | `r3c0p4..6`：`毒性（经皮）：`、`毒性（吸入）：`、`毒性（经口）：` | `r3c0p3..5`：`毒性：经皮（鼠）LD50：...`、`吸入（鼠）LD50：...`、`经口（鼠）LD50：...` | 🟡 中 |
| **4. `LD50` 标签粗细反转** | `毒性（吸入）：` 加粗，数值 `＞1997.718 mg/l/8hE` 常规 | `r3c0p4..5` 中 `吸入（鼠） LD50：` / `经口（鼠） LD50：` **变成常规体（`N:`）**，而数值 `＞1997.718 mg/l/8hE` / `＞2000 mg/kg` **反被加粗（`B:`）** | 🔴 高 |

---

### 2.4 拓扑参数档案差异（`PA-4902_output_topology_params.json`）

| 参数路径 | Baseline 值 | Blind 值 | 影响 |
| :--- | :--- | :--- | :--- |
| `typographyProfile.outlineAlignmentPolicy.source` | `"topology_fallback"` | `"template"` | Blind 改由模板直接提取大纲策略 |
| `typographyProfile.tiers` | `[420]` | `[420, 480]` | 多出 `480` 阶梯 |
| `typographyProfile.tabStops.tier4` | `494` | `480` | 制表位微调 |
| `typographyProfile.outlineAlignmentPolicy.indentTiersDxa` | `[0, 480, 960, 1440]` | **`[0, 420, 480]`** | **缺失 `960 / 1440` 深层阶梯**，导致 L2/L3 无法从统一阶梯直接取到 `960/1440` |

---

## 三、引起差异的四大根因溯源

### 根因 1：旧版 `docx-engine.js` 拔除后，隐式业务兜底退出主链路（Baseline vs Blind 路径分叉）
- 提交 `1872b78` 将 `web/src/docx-engine.js`（5374 行）物理隔离至 `web/src/legacy/docx-engine.js`，将纯 OOXML 能力迁入 `web/src/ooxml-io.js`。
- 原旧系统在通栏渲染路径中内置了大量针对 Section 2 与 Section 11 的隐式业务兜底（如自动补全 `2.2`、按分号拆解 GHS 与 `毒性；刺激性`、把 `物理化学危险` 归位 `2.3`、把 `S11` 成分识别为 `left=0` 等；类似逻辑在 `ooxml-io.js:2913-2963` 的 `renderFullWidthRow` 中仍有残留）。
- 拔除旧系统并切换至 V2 纯净主链路后，`writeFullWidthSection`（`web/src/template-editor.js:978`）在收到 `options.lineMetas` 时会路由至 **`universal-editor-primitives.js` 的 `renderUniversalFullWidthRow`**，不再依赖旧版硬编码兜底——**所有未在 Context 2 或通用通栏原语中显式完成的工作全部暴露**。

### 根因 2：Blind 轮次 Context 2 治理（`PA-4902_context2_classification.json`）存在 5 处人工/Agent 分类失误
- `PA-4902_context2_review.md` 已明确标红两条 `RED_WARNING`：
  1. `UNANCHORED_MIGRATED_NOTE`（6 条 S3 迁移附注悬空）；
  2. `SEQUENCE_GAP_DETECTED`（`2.1 -> 2.3` 缺失 `2.2`）。
- 但在 `4902-blind` 的 `reviewedByAgent: true` 治理结果中：
  1. 6 条 S3 迁移附注被统一挂到 `2.1` 下，且未对 `GHS分类` 执行分号 `1:N` 拆行；
  2. `标签要素：无` 被标为 `PARENT_LABEL (L0)` 而未补齐 `2.2` 序号槽位，导致渲染器既无序号制表位又退化为 `left=0`；
  3. `物理化学危险` / `健康危害` / `环境危害` 未按语义归位到 `2.3 危险性说明` 下，留在 Section 2 末尾；
  4. `2.4 事故响应` 下 5 个子项保留 `hierarchyLevel: 1`（`left=900`），未降级为 `L2`（`left=1380`）；
  5. **Section 11 一刀切误分类**：`agentReview` 将 S11 全部 9 行统一改标为 `SUB_LABEL (L1, 480 dxa)`（批注：`Reclassified from VALUE_LINE to SUB_LABEL (L1, 480 dxa) for S11 component/endpoint lines`），抹平了成分主标题（`PARENT_LABEL`, `L0`, `0 dxa`）与毒理指标（`SUB_LABEL`, `L1`, `480 dxa`）的层级边界。

### 根因 3：通用通栏原语（`renderUniversalFullWidthRow`）与下标后处理存在通用机制缺失（`Class D`）
1. **缺少分号枚举拆行与 `REQ-004` 视觉容量折行**：`universal-editor-primitives.js:1136` 仅按 `\r?\n` 切分段落，既未消费 `outlineAlignmentPolicy.splitSemicolonEnumThreshold`（`2`），也未实现基于 `colWidthDxa + fontSize` 的视觉容量折行，导致 `GHS分类：...；...` 与 `毒性：无资料；刺激性：无资料` 无法在通用层自动拆行。
2. **`LD50` 下标后处理丢失原 Run 加粗状态**：`template-editor.js:2633-2680` 在 `applyTopologyTypographyLock` 中对 `LD50` 做下标拆分时，对多段通栏格（`isMultiParaOutlineCell === true`）置 `roleBold = undefined`，新建的 `cloneR` 调用 `setRunStyleNodes(..., { bold: undefined })` 时**未继承原 `rNode` 的 `<w:b/>`**，导致 `吸入（鼠）LD50：` 和 `经口（鼠）LD50：` 的加粗被洗掉。
3. **模板拓扑识别阶梯残缺**：`template-topology-recognizer.js` 提取的 `indentTiersDxa` 在 Blind 中变为 `[0, 420, 480]`，丢失了 `960 / 1440` 深层阶梯。

### 根因 4：L3 机械审计（`universal-mechanical-audit.js`）存在盲区
- `PA-4902_universal_audit_report.md` 对 Baseline 与 Blind 均给出 `✅ PASS | 错误数：0`。原因是 L3 审计当前仅核对“DOCX 产物是否与传入的 `Context 2` 一致”，**未校验**：
  - `Context 2` 本身是否仍存在未消解的 `SEQUENCE_GAP_DETECTED`（如缺失 `2.2`）；
  - 分号枚举超阈值（`>= splitSemicolonEnumThreshold`）是否未拆行；
  - 同一父级下兄弟节点（如 `事故响应：` 与 `吸入：`）的层级退化或成分父节点误降级。

---

## 四、后续通用性治理建议（严格遵循 L1/L2 正交边界）

1. **L2 通用通栏原语补齐（`universal-editor-primitives.js` & `template-editor.js`）**：
   - 在 `renderUniversalFullWidthRow` 上游或内部接入统一的**通用分号枚举拆行**（消费 `splitSemicolonEnumThreshold`）与 **`REQ-004` 视觉容量折行**（零行业词表）；
   - 修复 `template-editor.js:2663-2673` `LD50`/化学式下标拆分时的 `cloneR` 加粗继承（`roleBold ?? originalBold`）。
2. **拓扑阶梯合成兜底（`template-topology-recognizer.js` / `topology-classification-schema.js`）**：
   - 当模板仅提取到 `[0, 420, 480]` 时，依据 `indentStepDxa` 自动向深层外推补齐 `L2/L3` 阶梯（如 `960 / 1440` 或 `420 + k * step`）。
3. **L1 映射与 Context 2 治理闭环**：
   - 将 S11 成分标题 vs 毒理指标的区分规则、S2 常见分组（`2.2 标签要素`、`2.3 危险性说明` 下属危害项）沉淀至 L1 `user_label_mappings`（含 `parentGroup` 与 `role`），并修正 Agent Context 2 治理 SOP（严禁对多层级区块一刀切全标 `SUB_LABEL`）。
4. **L3 审计门禁升级（`universal-mechanical-audit.js`）**：
   - 将 `SEQUENCE_GAP_DETECTED` 未消解、超阈值分号枚举未拆行、以及父子同级坍塌纳入 L3 阻断告警。
