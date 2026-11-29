# Context2 通用数据治理层架构规范（通用内容处理层 + 可调整用户数据层）

> **文档状态**：方案设计稿（待 OpenSpec 立法确认）  
> **适用范围**：`MSDS-Engine V2.0 Rebuild` Stage 3（Context1 → Context2 事实治理、映射对齐与双语/多语言装配）

---

## 1. 背景与原版现状

### 1.1 原版 Context2 的定位与两条执行路径
在原版实现中，Context2 处于 **Stage 3（连接 Stage 2 `Context1` 原始事实识别与 Stage 4 编辑器原语装配的法定唯一中间数据源）**，包含两条并行入口：

1. **主工作流路径（`web/src/production-orchestrator.js` Stage 3）**
   - 调用 `governContext(context1, overrides)`：深克隆原始事实、执行 GHS 非危品防外生虚增（`INV-ZERO-EXOGENOUS`）、归集运输分类、独立拆解组分对象（`name / cas / conc`）、清洗度数符号与标点（`sanitizeDegreeAndPunctuation`），并生成双语分支数据。
   - 调用 `buildStructuredContext2(context1, { translations })`：输出结构化审校模型（`prepareOnly` 模式下导出 `*_context2_review.md` 与 `*_context2_translations.json`）。
2. **蓝图打磨路径（`web/scripts/produce_context2.mjs`）**
   - 第一阶：`matchContext1ToTemplateTopology(facts, variant)` 将 Context1 映射为模板槽位蓝图。
   - 第二阶：`refineContext2WithSpecifications(blueprint)` 执行规范打磨并生成编辑器原语意图。

### 1.2 原版单一硬编码痛点与真实阻塞根因
- **核心痛点（新源文件泛化失效 → 审计必报错）**：原版 `context-governor.js` 的执行逻辑高度依赖已知训练样本的穷举式字典与固定章节正则。一旦新的 MSDS 源文件出现**未收录的新文本、新表述、新理化/毒理指标或新表格结构**：
  1. 未命中的中文短语被 `translateChemicalTerm` / `translateLineEn` 原样透传进英文产物，直接触发下游审计的 **中文残留/漏译拦截**；
  2. 未命中的章节行结构（如不同于既定表头正则的 S8/S9/S11 写法）被误分类或丢失，触发 **数值指纹/CAS 丢失或结构错位审计报错**；
  3. 代码中隐含的暗改逻辑（如旧法规号强制替换、无条件拼接型号、固定保底句）与新源文件事实冲突，触发 **事实保真度审计报错**。
- **静态字典与特定语料写死**：`web/src/context-governor.js` 内置庞大的冻结词典（`CHEMICAL_TRANSLATION_DICT`、`UN_PROPER_SHIPPING_NAMES`、`TRANSPORT_TRANSLATION_MAP`）以及大量 `if (s === ...)` 固定章节号/特定表头正则与中文保底句；`bilingual-mapping-set.js` 与 `translation-map.json` 源自单一企业历史真理语料，无法按客户/行业灵活切换。
- **翻译记忆单文件耦合**：`translation-memory.json` 为全局单一平面 JSON，未与 `user_config.db` 中的用户预设、模板、目标语言形成隔离与绑定关系。
- **零用户库无法冷启动**：缺少在“无任何预置用户库/词库”状态下，仅靠通用层就能引导 **人 + Agent** 完成治理的标准化自解释输出机制。

---

## 2. 核心架构铁律：通用层冻结与用户数据层唯一可变原则

> [!IMPORTANT]
> **最高变更约束（User-Data-Only Mutation Rule & Generality Proof Gate）**
>
> 在真实任务执行过程中，势必会出现需要调整 Context2 处理方式的情况（包括但不限于：**术语映射、翻译记忆、行业/企业词库、字段改写规则、未测项剪枝策略、默认缺省声明策略、格式清洗策略**等）。
>
> **所有此类针对具体任务、特定客户、特定产品或特定场景的处理方式变动，后续一律只允许修改【L1 用户数据层】**（持久化于 `web/data/user_config.db` 或可插拔用户策略包）。
>
> **凡未经过严格“通用性证明（Generality Proof）”的问题，绝对禁止直接改动【L2 纯通用内容治理层】！**

### 2.1 通用性证明（Generality Proof）准入标准
仅当某项问题同时满足以下全部条件时，才允许提交变更至 **L2 通用层**：
1. **跨源无关性**：问题源于通用的物理格式、数据结构、数学/编码不变量或通用文本分句规律，与任何具体企业名称、型号、特定法规文案或单一模板布局无关；
2. **多样本复现证明**：至少在 **3 种以上无亲缘关系的模板/客户样本** 中可稳定复现，且不存在针对某一组词或某一特定表格的特判分支；
3. **无外生信息注入**：修改后不向输出中凭空注入任何具体业务译文、默认公司信息或特定合规声明；
4. **静态门禁通过**：通过源码级纯洁度静态分析守卫（拟新增 `LINT-CTX2-PURE-01`）。

---

## 3. 三层可插拔架构设计（支持零用户库冷启动）

为兼顾 **体系可分享性（零用户库即可裸跑）** 与 **真实生产自动化（沉淀公用经验 + 私有定制）**，Context2 数据治理层采用“1 个稳定通用内核 + 2 个可插拔数据层 + 1 个轻量调度适配器”架构：

```text
  Context1 (任意源文档识别事实)
         │
         ▼
┌────────────────────────────────────────────────────────────────────┐
│ L2 纯通用内容治理层 (context-universal-governor.js，零外部依赖)     │
│  • 形式与结构治理：不可变深克隆、拆打包KV、组分独立拆行、序号剥离  │
│  • 通用符号/度数/标点清洗 & 数字指纹 / CAS 指纹提取与 1:1 校验     │
│  • 句数保真核销 (sentence-translator.js) & 零外生虚增校验          │
│  • 《人机协同治理清单 (Governance Action Ledger)》自动生成：       │
│    即使无任何词库/用户库，也明确输出 [GAP-TM] / [DECISION] /       │
│    [CONFLICT] / [FINGERPRINT]，让人 + Agent 直接看懂并完成治理    │
└────────────────────────┬───────────────────────────────────────────┘
                         │ (标准插拔接口，按需挂载)
         ┌───────────────┴───────────────┐
         ▼                               ▼
┌──────────────────────────┐   ┌──────────────────────────┐
│ 公用可插拔情境数据层      │   │ L1 用户私有数据层        │
│ (Public Scenario Pack)   │   │ (user_config.db)         │
│ • 清洗脱敏后的行业通用    │   │ • user_translation_memory │
│   GHS/UN/SDS 词库与规则  │   │ • user_field_mappings    │
│ • 通用章节结构转换规则    │   │ • user_governance_policies│
│ • 可独立打包、分享、插拔  │   │ • 优先级最高，覆盖公用包 │
└────────────┬─────────────┘   └─────────────┬────────────┘
             └───────────────┬───────────────┘
                             ▼
┌────────────────────────────────────────────────────────────────────┐
│ L3 Context2 插件调度适配器 (context-governor.js)                   │
│  • 4 级覆盖优先级：运行时覆写 > L1 用户库 > 公用情境包 > L2 裸跑   │
│  • 输出标准化 Context2 + 人机协同治理清单（零静默透传、零暗改）    │
│  • 喂给 L2 拓扑槽位与编辑器会话 (Stage 4)                          │
└────────────────────────────────────────────────────────────────────┘
```

### 3.1 L2 纯通用内容治理层（只读稳定内核，支持无用户库冷启动）
只承担与具体业务、具体客户、具体词典无关的确定性治理逻辑，且**在没有任何用户库或公用包时依然能独立工作**：
- **不可变性与溯源**：对输入 `Context1` 执行深克隆，保留每个数据项的来源路径指纹，禁止静默丢弃字段。
- **数字与 CAS 指纹保护**：自动提取源事实中的数值/单位/CAS 指纹，作为下游写入与翻译后的必检不变量。
- **句级结构与标点保护**：复用 [`sentence-translator.js`](file:///C:/Users/52882/.gemini/antigravity/brain/c9861553-4e4b-43b4-b36e-6adf909422fa/scratch/Msds-Engine/web/src/sentence-translator.js) 的分句器（保护小数点、化学式、`e.g.`/`i.e.` 等缩写），执行句数 1:1 保真核销，拦截单句截断漏译。
- **通用格式与打包拆分**：纯字符层面的度数符号（`°C`）、全半角比较符、空白折叠、多行打包 KV 拆分、序号剥离与多组分拆行。
- **零外生虚增与冲突标注**：拦截无事实依据的外生注入；遇到源文自相矛盾（如“类别为无但存在警告词”）时只生成 `[CONFLICT]` 提示，不暗中篡改。
- **《人机协同治理清单（Governance Action Ledger）》**：当未命中任何词库或策略时，通用层不猜译、不透传未译文本去触发后期审计报错，而是显式输出四类可执行条目：`[GAP-TM]`（待译原文与句数要求）、`[DECISION]`（空值剪枝/保留等策略抉择点）、`[CONFLICT]`（源文逻辑冲突）、`[FINGERPRINT]`（待锁死的数字与 CAS 清单），让人与 Agent 直接据此完成治理。

### 3.2 公用可插拔情境数据层（Public Scenario Pack）
将当前仓库中经过**彻底去企业、去型号脱敏清洗**的历史经验沉淀为标准可插拔数据包（如 `web/src/packs/public-sds-ghs-pack.json`）：
- **承载内容**：通用化工/GHS/UN 术语译法、通用章节结构规则（如 S2 防范分组、S8/S9/S11 常见表达与标签精炼规则）、通用空值识别词表等。
- **可插拔特性**：通过标准 Pack 接口挂载/卸载；新用户克隆仓库后，既可零依赖裸跑 L2 通用层，也可一键挂载公用情境包获得开箱即用的化工 SDS 自动化治理能力。

### 3.3 L1 用户私有数据与策略层（唯一日常迭代面）
在 [`user-config-db.js`](file:///C:/Users/52882/.gemini/antigravity/brain/c9861553-4e4b-43b4-b36e-6adf909422fa/scratch/Msds-Engine/web/src/user-config-db.js)（`web/data/user_config.db`）中持久化私有治理资产，日常任务中的一切映射、词库、策略调整均在此层完成：

| SQLite 表 / 资产 | 作用域维度 | 承载内容（可随时通过 API/UI/脚本增删改） |
| :--- | :--- | :--- |
| **`user_translation_memory`** | `scope_type` (`global` / `preset` / `template`) + `scope_id` + `target_lang` | 源文 → 译文整句/术语映射、来源标记（`user` / `agent_verified` / `imported`）、启用状态与优先级 |
| **`user_field_mappings`** | `preset_id` / `template_id` + `section_hint` + `slot_key` | 字段别名映射、ACL 兼容字段桥接、错别字纠偏、老旧法规显式升级规则 |
| **`user_governance_policies`** | `preset_id` / `global` | 用户可调治理策略 JSON，如：未测项剪枝开关与文案策略、型号是否拼接、S8/S11 顺序偏好、缺失字段兜底开关 |

### 3.4 L3 Context2 插件调度适配器（优先级合并执行）
执行 Context2 治理时，`context-governor.js` 不再内联具体业务判断或词库，而是严格按 **4 级优先级链** 由高到低合并规则：
1. **运行时单次覆写（`overrides` / 本次任务传入 `facts`）**
2. **L1 用户私有数据层（`user_config.db` 中匹配当前 `presetId / templateId / targetLang` 的映射、TM 与策略）**
3. **公用可插拔情境包（挂载的行业通用规则与词库）**
4. **L2 纯通用治理兜底（清洗结构、锁定指纹、未解决项全部进入《人机协同治理清单》，严禁静默透传错误进审计）**

---

## 4. 后续实施路线图（按 Ps-openspec 推进）

1. **OpenSpec 规格立法**：创建变更 `context2-universal-governance-layer`，完成 `proposal.md`、`design.md`、`specs/`、`tasks.md` 及双清单呈报。
2. **L1 SQLite 扩展**：在 `user-config-db.js` 落地 `user_translation_memory`、`user_field_mappings`、`user_governance_policies` 表及 CRUD，并在 `msds-api-controller.js` 暴露对应 API。
3. **L2/L3 拆分重构**：将 `context-governor.js` 中的通用算法抽离为纯通用治理内核（受 `LINT-CTX2-PURE-01` 守卫），装配适配器改从 `user_config.db` 优先级加载用户映射与策略，消除硬编码字典与单企业特判。
4. **真实场景闭环验证**：通过用户数据层配置映射与策略，跑通 `Context1 → Context2 → L2 拓扑槽位/编辑器会话 → 成品 DOCX/PDF → L3 分阶段机械审计与报告输出`。
