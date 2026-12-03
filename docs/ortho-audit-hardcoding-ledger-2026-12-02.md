# MSDS-Engine `web/src/` 全量通用层正交与硬编码审计台账（/ortho-audit）

> **审计日期**：2026-12-02  
> **审计范围**：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine\web\src\` 全量 **34 个源码文件**（含 L2 通用引擎、L3 防腐适配层、L4 入口/API/UI 层及 `legacy/` 历史层）  
> **审计依据**：`AGENTS.md` L0–L4 分层架构规范、Axiom 84（分层与防硬编码铁律）、Axiom 85（四维通用性论证）  
> **文档用途**：逐文件、逐项列出所有具体情境硬编码（模板名、型号、企业主体、特定章节号、固定行/列/标尺、业务关键词正则），详述其**当前作用**、**破坏通用性的原因**及**推荐重构方向**，供逐条批注与立项改造。

---

## 一、全量文件清单与分层总览（共 34 个文件）

### 1.1 L2 通用引擎层（核心算法、拓扑、编辑器原语、通用编排与审计）

| 序号 | 文件路径（相对 `web/src/`） | 代码行数 | 硬编码命中 | 审计结论 | 说明 |
|---:|---|---:|---:|---|---|
| 1 | `context-universal-governor.js` | 1491 | 0 | 🟢 **纯净** | 通用结构对齐、缩进/字号治理、策略驱动渲染 |
| 2 | `topology-classification-schema.js` | 378 | 0 | 🟢 **纯净** | 拓扑提取、通用角色参数解析、动态序号 TabStop 计算 |
| 3 | `topology-matcher.js` | 724 | 0 | 🟢 **纯净** | 语义优先 + 几何兜底通用 KV 匹配引擎 |
| 4 | `topology-plugin-slot.js` | 153 | 0 | 🟢 **纯净** | 通用插件槽位契约与注入点 |
| 5 | `template-topology-recognizer.js` | 1475 | 0 | 🟢 **纯净** | 纯基于 OOXML `tblGrid` / 样式的模板结构识别 |
| 6 | `universal-mechanical-audit.js` | 1497 | 0（仅1处注释/通用回退） | 🟢 **纯净** | 基于 `EffectiveTopology` 的通用机械审计（L932 为 `sections[0]` 通用表边距回退） |
| 7 | `pdf-converter.js` | 816 | 0 | 🟢 **纯净** | LibreOffice / WPS COM PDF 转换 |
| 8 | `sentence-translator.js` | 98 | 0 | 🟢 **纯净** | 通用句子级翻译调用 |
| 9 | `recognition-engine.js` | 694 | 0 | 🟢 **纯净** | 通用文档识别引擎 |
| 10 | `annotation-engine.js` | 819 | 0 | 🟢 **纯净** | 通用标注引擎 |
| 11 | `render-utils.js` | 421 | 0 | 🟢 **纯净** | 通用前端渲染工具 |
| 12 | `system-vision.js` | 31 | 0（文本为原则声明） | 🟢 **纯净** | 架构愿景声明常量 |
| 13 | `ooxml-io.js` | 3222 | **2 项** | 🔴 **待整改** | 存在 `PEA-4139` 硬编码型号替换、业务标签关键词嗅探 |
| 14 | `template-editor.js` | 2916 | **1 项** | 🔴 **待整改** | 存在 `[象形图\|Pictogram]` 文本占位符硬编码替换绘图节点 |
| 15 | `universal-editor-primitives.js` | 1374 | **1 项（兜底表）** | 🟡 **关注** | `DEFAULT_TYPOGRAPHY_TOKENS` 含 CN/EN 固定字号/字体兜底与“16章节”注释 |
| 16 | `production-orchestrator.js` | 1134 | **1 项** | 🔴 **待整改** | 直接耦合调用 `audit16SectionsBilingualFidelity` 16 章节专有脚本 |
| 17 | `audit-planner.js` | 164 | **1 项** | 🔴 **待整改** | 直接耦合调用 `audit16SectionsBilingualFidelity` 16 章节专有脚本 |

### 1.2 L3 防腐适配层（Boundary Normalization / 领域策略适配）

| 序号 | 文件路径（相对 `web/src/`） | 代码行数 | 硬编码命中 | 审计结论 | 说明 |
|---:|---|---:|---:|---|---|
| 18 | `context-governor.js` | 2242 | **23 处（8 大类）** | 🔴 **高危集中** | 含大量 `s === 1/2/3/8/9/11` 分支、`420/560 dxa` 标尺、S2/S3/S8 行业正则 |
| 19 | `msds-source-semantic-adapter.js` | 1955 | **19 处（5 大类）** | 🟡 **待下沉 L1** | 含 GHS/S2、成分表/S3、S5.3、手部防护/S8 固定关键词与正则 |
| 20 | `msds-handoff.js` | 500 | **6 处（4 大类）** | 🟡 **待下沉 L1** | 含 `sectionNumber === 3/11`、`1..16` 校验、成分表 `row.index >= 3` 截断 |

### 1.3 L4 入口 / API / UI / 存储层

| 序号 | 文件路径（相对 `web/src/`） | 代码行数 | 硬编码命中 | 审计结论 | 说明 |
|---:|---|---:|---:|---|---|
| 21 | `mcp-server.js` | 949 | **10 处（2 处逻辑+8 处描述）** | 🔴 **逻辑待整改** | L583 `for (s = 1..16)` 与 L619 `if (s === 11)` 数值核对硬编码 |
| 22 | `msds-api-controller.js` | 2082 | **19 处（4 大类）** | 🟡 **待配置化** | 固定模板文件名、`冠志/国彩` 实体推断、`sec.sectionNumber === 3` 报告特判 |
| 23 | `main.js` | 5583 | **55 处（6 大类）** | 🟡 **待配置化** | 固定企业名、固定模板选项、`PEA-4139` 示例、16 章节固定 UI 文案 |
| 24 | `user-config-db.js` | 913 | 0 | 🟢 **纯净** | 用户配置数据库 |
| 25 | `api-server.mjs` | 35 | 0 | 🟢 **纯净** | HTTP 服务启动入口 |
| 26 | `version.js` | 42 | 0（仅描述文字） | 🟢 **纯净** | 版本号元数据 |

### 1.4 `legacy/` 历史遗留层（共 8 个文件，17,890 行）

| 序号 | 文件路径（相对 `web/src/`） | 代码行数 | 审计说明 |
|---:|---|---:|---|
| 27 | `legacy/bilingual-mapping-set.js` | 42 | 旧版双语映射集 |
| 28 | `legacy/cas-validator.js` | 339 | 旧版 CAS 校验器 |
| 29 | `legacy/docx-engine.js` | 2157 | 旧版 DOCX 引擎 |
| 30 | `legacy/editor-writer.js` | 421 | 旧版编辑器写入器 |
| 31 | `legacy/msds-db.js` | 1052 | 旧版本地数据库 |
| 32 | `legacy/pipeline-engine.js` | 6994 | 旧版巨型流水线（历史硬编码主源，已被 L2 通用层逐步替代） |
| 33 | `legacy/smart-matching.js` | 5391 | 旧版智能匹配引擎（正逐步被 `topology-matcher.js` 替代） |
| 34 | `legacy/user-exec-db.js` | 494 | 旧版执行记录库 |

---

## 二、L2 通用引擎层硬编码逐项详表

> [!CAUTION]
> 按 `AGENTS.md` 红线：L2 通用核心层严禁出现**业务/实例字面量、特定模板/型号、固定章节号特判、行业关键词启发式猜测**。以下 5 个文件存在违反 L2 纯净度的代码。

### L2-01：`ooxml-io.js` — 硬编码示例型号 `PEA-4139` 替换
- **位置**：`web/src/ooxml-io.js` L1413–1414
- **原码片段**：
  ```js
  if (/PEA-4139/i.test(t.textContent)) {
    t.textContent = t.textContent.replace(/PEA-4139/g, targetModel);
  }
  ```
- **它的作用**：在更新页眉页脚或文档正文型号时，遍历 `<w:t>` 节点，把模板中残留的示例产品型号 `PEA-4139` 替换为本次生产的 `targetModel`。
- **问题所在**：一旦更换母版模板（模板里的示例型号不再叫 `PEA-4139`，比如叫 `DEMO-001` 或 `XX-100`），该替换彻底失效，导致页眉/页脚/正文残留旧模板型号。
- **改进方向**：在模板识别阶段（L1/模板 Profile）由规则或标记提取模板自身的 `templatePlaceholderModel`（或通过页眉页脚区域 `<w:t>` 模式配置传入），`ooxml-io.js` 只接收参数 `sourceModelToken` 进行替换，零字面量。

### L2-02：`ooxml-io.js` — 业务标签关键词嗅探提取型号
- **位置**：`web/src/ooxml-io.js` L3017–3023
- **原码片段**：
  ```js
  if (/产品名称|Product name|Trade name|品名|型号/i.test(label)) {
    const m = val.match(/([A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)+)/);
    ...
  }
  if (/中文名称|Name of substance/i.test(label)) {
    ...
  }
  ```
- **它的作用**：从表格单元格标签中自动猜测哪一行存的是“产品型号”，用于生成文件命名和页眉型号。
- **问题所在**：在底层 OOXML 读写模块（L2）中写死了中文/英文化学行业标签词，若接入其他语种模板（如日文、德文）或其他行业表单（如 TDS、COA），无法复用。
- **改进方向**：抽离到 L1 Schema 的 `modelExtractSlotKeys` / 语义槽位配置中，L2 只提供“按指定槽位 ID/标签集合查找并匹配正则”的通用方法。

### L2-03：`template-editor.js` — `[象形图|Pictogram]` 文本占位符硬编码
- **位置**：`web/src/template-editor.js` L978, L998
- **原码片段**：
  ```js
  if (session.sourceEngine && typeof content === 'string' && /\[(?:象形图|Pictogram)\]/i.test(content)) {
    ...
  }
  if (!replaced && /^\[(?:象形图|Pictogram)\]$/i.test(line.trim())) { ... }
  ```
- **它的作用**：当写入内容包含 `[象形图]` 或 `[Pictogram]` 占位符时，从源文档 `session.sourceEngine` 提取 `<w:drawing>` 图片节点并内联拼接到目标单元格段落中。
- **问题所在**：将通用的“富媒体节点（图片/Drawing）跨文档迁移”能力写死成了只认 `象形图` / `Pictogram` 两个词；若未来有公司 Logo、结构式、二维码等需要迁移，无法走同一通用原语。
- **改进方向**：改为通用的 `inlineMediaRef` / `richDrawingSlot`（或由 L1 传入占位符令牌模式 `mediaPlaceholderPattern` + 媒体槽位 ID），`template-editor.js` 只负责“遇到媒体令牌即从源引擎迁移指定 `<w:drawing>` 节点”。

### L2-04：`audit-planner.js` & `production-orchestrator.js` — 强绑定 16 章节专有双语审计脚本
- **位置**：
  - `web/src/audit-planner.js` L4, L155–156
  - `web/src/production-orchestrator.js` L20, L1054
- **原码片段**：
  ```js
  import { audit16SectionsBilingualFidelity } from '../scripts/audit_16_sections_bilingual_fidelity.mjs';
  // audit-planner.js L155:
  const biRes = await audit16SectionsBilingualFidelity(cnDocx, enDocx);
  // production-orchestrator.js L1054:
  const pairRes = await audit16SectionsBilingualFidelity(pair.zh, pair.en, resolvedSourcePath);
  ```
- **它的作用**：在交付前执行中英文 16 章节逐句逐槽位 1:1 双语忠实度终审（对应 `G-41~G-46`）。
- **问题所在**：通用生产编排器与审计规划器反向依赖了位于 `scripts/` 下写死“16 章节”的行业专用脚本；对于非 16 章节文档（例如 TDS 8 节、检验报告 5 节）会直接失灵或报错。
- **改进方向**：在 `production-orchestrator.js` / `audit-planner.js` 中定义通用的 `bilingualFidelityAuditor` 注入接口（IoC / Plugin Slot），16 章节审计器作为“MSDS 行业插件”在 L4 启动或领域包注册时注入，不写死在 L2 import 中。

### L2-05：`universal-editor-primitives.js` — `DEFAULT_TYPOGRAPHY_TOKENS` 固定字阶兜底表
- **位置**：`web/src/universal-editor-primitives.js` L8–29
- **原码片段**：
  ```js
  export const DEFAULT_TYPOGRAPHY_TOKENS = Object.freeze({
    CN: Object.freeze({
      SECTION_HEADER: Object.freeze({ font: '宋体', asciiFont: 'Times New Roman', sz: '24', szCs: '24', sizePt: 12, bold: true }),
      LABEL_SEQ: Object.freeze({ font: 'Times New Roman', asciiFont: 'Times New Roman', sz: '21', szCs: '21', sizePt: 10.5, bold: true }),
      ...
    }),
    EN: Object.freeze({
      SECTION_HEADER: Object.freeze({ font: 'Arial', asciiFont: 'Arial', sz: '22', szCs: '22', sizePt: 11, bold: true }),
      LABEL_SEQ: Object.freeze({ font: 'Arial', asciiFont: 'Arial', sz: '19', szCs: '19', sizePt: 9.5, bold: true }),
      ...
    })
  });
  ```
- **它的作用**：当某份模板未能识别出某个角色的字体字号（`effectiveTopology` 缺失某项）时，作为最后兜底的默认字阶（目前注释还写着“全局 16 章节值格恒为……”）。
- **问题所在**：兜底表本身绑定了“冠志/国彩 CN=宋体12pt/Times10.5pt、EN=Arial 9.5pt”的特定模板习惯，若新模板风格完全不同且恰巧某角色缺失样本，会静默回退成冠志模板字号。
- **改进方向**：① 清理注释中的“16 章节恒定”误导描述；② 兜底优先级应为“**同模板继承（如从同模板 `TABLE_VALUE` / `docDefaults` 继承）→ L1 领域包默认配置 → 极简中性兜底**”，避免 L2 直接持有具体模板字号常量。

---

## 三、L3 防腐适配层硬编码逐项详表

> [!WARNING]
> L3 层允许做脏输入归一化（ACL），但目前 `context-governor.js`、`msds-source-semantic-adapter.js`、`msds-handoff.js` 中**将大量本该属于 L1 策略库/规则表的行业正则、固定章节号逻辑和排版参数（如 `420/560 dxa`）直接写死在了 JS 控制流里**，且与通用逻辑耦合。

### L3-01：`context-governor.js`（共 23 处命中，归为 8 大类）

1. **`sNum === 2` 非危跳槽与特定标签过滤（L580–585）**
   - **代码**：`if (isNonHazardous && sNum === 2) { if (/象形图|pictogram|信号词|signal\s*word/i.test(label) || /象形图|信号词/i.test(slot.slotKey)) ... }`
   - **作用**：当产品判定为非危险品时，跳过 Section 2 中的“象形图/信号词”槽位，防止强行注入空占位或错误内容（`INV-ZERO-EXOGENOUS`）。
   - **问题与方向**：非危条件下的槽位过滤规则应由 L1 Schema 在槽位元数据中声明（如 `skipWhenNonHazardous: true`），而不是在控制流里写死 `sNum === 2` + 汉字正则。

2. **`s === 2` 全章节通栏结构重组、错字清洗、断行合并与父级补全（L744–840, L1865–1866）**
   - **代码**：
     - L750：`rawSec.title || '2. 危险性概述'`
     - L771–773：写死错字纠正 `.replace(/宇防护服/g, '穿防护服').replace(/P403\+\.P233/g, 'P403+P233').replace(/废物外理厂/g, '废物处理厂')`
     - L777–785：粘连标签拆解（`必须列在标签上的有害成份`、`危害性说明`、`警示性说明`）
     - L806–811：若“必须列在标签上的有害成分”后无内容则自动补全为 `：无`
     - L816–838：`2.1 物质或混合物的分类` 缺失补全与重复父级标题去重（`物质或混合物的分类|紧急情况概述|GHS标签要素|危害性说明|防范说明`）
   - **作用**：把各家供应商五花八门的 Section 2（有的粘连成一行、有的缺 `2.1`、有的有错别字、有的跨行断句）标准化成统一通栏结构。
   - **问题与方向**：**全部属于典型的行业文本清洗字典与结构规范策略（L1）**。错字修正字典、粘连拆解规则、父级标题补全/去重表、空值补全规则都应抽离到 L1 规则 JSON/YAML 中，L3 只执行通用“文本清洗管线 + 声明式标题树归一化”。

3. **`sNum === 3` / `s === 3` 成分表插入行与 S2 迁移备注剥离（L595–609, L1077–1105）**
   - **代码**：
     - L595：`if (sNum === 3)` 针对 `3.2_component_*` 发出 `insertRow` 操作；
     - L1092：`if (/(?:请注意以下物质|中和剂|已键合为盐|聚合物GHS危险性分类)/i.test(full))` 剥离应迁移到 Section 2 的聚合物/中和剂备注；
     - L1095：`!/化学品名称|CAS/i.test(c0)` 检测 3 列表头。
   - **作用**：动态扩容 Section 3 的多组分表格行，并避免把已汇总到 Section 2 的聚合物分类说明重复留在 Section 3 表格里。
   - **问题与方向**：表头识别与动态扩行应基于**表格角色（`MULTI_COL_RECORD_TABLE`）**而非 `sNum === 3`；“应剥离的跨节备注正则”应放入 L1 迁移规则库。

4. **`s === 8` 暴露限值（OEL）多列处理、4 列平铺文本拆表、手套材质拆分、8.1/8.2 排序与 EC 声明合并（L1461–1532, L1732–1784）**
   - **代码**：
     - L1461：`if (s === 8 && cellCount >= 3)` 识别 `/物质|CAS|TWA|STEL|限值|OEL|组分|MAC/i`；
     - L1477：`if (s === 8 && /工作场所.*控制参数/.test(c0) && /物质[\r\n]+依据[\r\n]+类型[\r\n]+数值/.test(c0))` 把源文档中压扁成单格换行文本的 OEL 表拆成 4 列表 `['Substance', 'Basis', 'Type', 'Value']`；
     - L1524：`const ppeKv = s === 8 && c0.match(/^((?:氟化橡胶|丁基橡胶|丁腈橡胶)[^：:]*[：:])\s*(.*)$/)` 拆分内联手套材质行；
     - L1732–1784：`if (s === 8)` 把 `8.1 暴露控制：` 重排到 `8.2 控制参数：` 之前，并将 EC 指令无接触限值声明合并到 `8.2` 值格。
   - **作用**：处理 Section 8 中最复杂的三种异构源格式（平铺 OEL 文本块、内联 PPE 行、8.1/8.2 倒序及无 OEL 声明）。
   - **问题与方向**：这些规则极度绑定特定客户源文件的排版瑕疵，建议将“平铺文本拆多列表规则”“子项排序权重”“相邻声明合并规则”抽象为 L1 声明式转换规则，消除 `if (s === 8)`。

5. **`sNum === 9` / `s === 9` 硬编码激光标尺 `420/560 dxa`（L610–618, L1785–1787）**
   - **代码**：
     ```js
     if (s === 9) editorOps.push({ op: 'formatLaserTabs', sectionNumber: 9, ruler: '420/560 dxa' });
     ```
   - **作用**：为 Section 9 理化性质子项下发 `formatLaserTabs` 排版指令。
   - **问题与方向**：与 `system-vision.js` 明文禁止写死 `420/560 dxa` 的原则直接冲突。且当前通用层已有 `resolveDocumentMultiColTabStopDxa`（从模板实时读取序号对齐标尺），此处硬编码 `420/560 dxa` 是旧架构残留，应改为消费模板实测 `effectiveTopology`。

6. **`s === 1` 型号追加到中文产品名称（L1697, L1708）**
   - **代码**：`if (shouldAppendModel && s === 1 && /中文名称|产品中文名称/i.test(seqInfo.cleanKey) && modelCode ...)`
   - **作用**：当产品名称缺失型号后缀时自动拼上 `modelCode`。
   - **问题与方向**：应通过 L1 槽位属性 `appendModelIfMissing: true` 控制，而非硬编码 `s === 1` + 中文字段名正则。

7. **`s === 11` 毒理学双范式分发与默认回退（L1179–1210, L2141）**
   - **代码**：虽然 L1181 已支持从 `l1Policy.toxicologyParadigmRules` 注入正则，但外层仍包在 `else if (s === 11)` 中，且 L2141 审计摘要写死读取 `ctx2.sections?.[11]` 与 `'PARADIGM_2_STANDARD_SLOTS'`。
   - **问题与方向**：应将“段落流按范式规则拆块”抽象为通用能力（只要 L1 策略为任意章节配置了 `paradigmRules` 即可触发），消除 `s === 11` 特判。

8. **`TABLE_HEADER / COMPONENT_ROW / OEL_ROW` 角色枚举分支（L1915, L2020）**
   - **代码**：`} else if (item.role === 'TABLE_HEADER' || item.role === 'COMPONENT_ROW' || item.role === 'OEL_ROW')`
   - **作用**：判断某行是否为多列数据/表头行，走多列渲染路径。
   - **问题与方向**：应统一归为通用结构角色（如 `item.gridType === 'MULTI_COL'` 或 `isTableRow`），不再列举 `COMPONENT_ROW` / `OEL_ROW` 业务名字。

---

### L3-02：`msds-source-semantic-adapter.js`（共 19 处命中，归为 5 大类）

1. **多列表头通用嗅探关键词（L101）**
   - **代码**：`if (cellCount >= 3 && /化学品名称|CAS编号|%\s*（w\/w）|Component|CAS|Basis|Type|Value|暴露限值|职业接触限值|MAC|PC-TWA/i.test(fullText))`
   - **作用**：将源文档中 3 列及以上的表格首行识别为 `TABLE_HEADER`。
   - **问题与方向**：表头关键词应从 L1 词典注入；结构上也可结合“首行样式/加粗/非 CAS 非数值列”共同判定。

2. **Section 2 GHS 分类、象形图、信号词、H/P 码提取正则（L1182–1328）**
   - **代码**：涵盖 `2.1/2.2/2.3`、`GHS危险性类别`、`象形图`、`信号词`、`必须列在标签上的有害成份`、`危险性说明`、`预防措施`、`事故响应`、`废弃处置` 等十余条中英文正则。
   - **作用**：从非结构化或半结构化的源文档 Section 2 中抽取结构化 `facts.ghs`。
   - **问题与方向**：正则全量硬编码在 JS 中，建议抽离为 L1 解析规则配置表（`sourceExtractionRules.ghs`），便于新增外语模板或特殊供应商格式时只改配置不改代码。

3. **Section 3 成分表表头过滤与多行单元格拆分（L1374, L1395, L1417）**
   - **代码**：过滤 `/化学品名称|CAS|质量分数|浓度|Component|Concentration/i` 表头行，以及过滤 `/^(?:3\.\d.*|化学品名称.*|CAS.*|成分.*|混合物|物质)$/i` 误匹配名称。
   - **作用**：防止把表头或“3.2 混合物”标题行当成一条化学品成分记录。
   - **问题与方向**：过滤词表应下沉到 L1 `componentTableFilterPatterns`。

4. **Section 5.3 特殊危害关键词（L1467）**
   - **代码**：`if (/(?:特殊危害|特别危险性|5\.3)/i.test(c0))`
   - **作用**：提取消防章节中的“特殊危害”事实。
   - **问题与方向**：应归入统一的 Section/Slot 关键词映射配置（L1）。

5. **Section 8 手部防护跨行提取（L1586–1596）**
   - **代码**：匹配 `手部防护` 作为起点，直到遇到 `眼睛防护|身体防护|呼吸系统防护|工程控制|8\.\d` 结束，收集期间所有材质描述。
   - **作用**：解决部分源文档把“手部防护”拆成多行（手套材质、厚度、穿透时间）导致的截断问题。
   - **问题与方向**：属于典型的跨行字段聚合规则，应在 L1 声明 `{ startPattern, stopPattern, targetSlot: 'ppe.hands' }`。

---

### L3-03：`msds-handoff.js`（共 6 处命中，归为 4 大类）

1. **三列表头中文关键词映射（L215–218）**
   - **代码**：`/化学品名称|chemicalname|成分名称/` -> `'name'`，`/cas编号|cas号|casnumber/` -> `'cas'`，`/含量|concentration|ww/` -> `'concentration'`。
   - **作用**：把模板表格列标题映射为标准字段键。
   - **问题与方向**：应移入 L1 列名同义词词典。

2. **`sectionNumber === 3` 成分提取与 `row.index >= 3` 硬截断（L258–264, L347–374）**
   - **代码**：
     ```js
     if (record.sectionNumber === 3) { ... }
     if (record.sectionNumber === 3 && row.index >= 3) continue;
     ```
   - **作用**：定位 Section 3 的成分表表头与数据行；`row.index >= 3` 用于过滤模板中多出来的示例空行/占位行。
   - **问题与方向**：**存在真实业务隐患**：若源文档或模板在表头前有超过 1 行说明，或成分行判定依赖固定行号 `3`，换模板即出错；应改为“基于表头行定位 + 表格角色”而非固定 `sectionNumber === 3` 和 `row.index >= 3`。

3. **`sectionNumber === 11 && acute_toxicity` 过滤（L284–286）**
   - **代码**：过滤掉 `sectionNumber === 11 && canonicalSlotId(11, fact.label) === 'acute_toxicity'` 的常规 KV 抽取，避免与子路由重复。
   - **作用**：防止 Section 11 急性毒性重复输出。
   - **问题与方向**：应通过槽位元数据 `excludeFromFieldFacts: true` 控制。

4. **`1..16` 章节号边界校验（L317）**
   - **代码**：`record.sectionNumber < 1 || record.sectionNumber > 16`
   - **作用**：拦截非法章节号。
   - **问题与方向**：上限 `16` 应来自 `templateTopology.sectionCount`（或策略配置 `maxSections`），而非写死 `16`。

---

## 四、L4 入口 / API / UI 层硬编码逐项详表

> [!NOTE]
> L4 层负责接收用户参数、加载配置与展示 UI，允许持有默认选项，但**不应写死单一企业/固定文件名/特定章节逻辑**，应逐步改为从模板目录扫描、配置文件或领域包动态加载。

### L4-01：`mcp-server.js`（2 处逻辑硬编码 + 8 处工具描述文案）
- **逻辑硬编码 L583**：`for (let s = 1; s <= 16; s++)` — 在 `audit_msds_consistency` 工具中硬编码遍历 1..16 章节比对源文档与输出文档字符数与行数。
- **逻辑硬编码 L619–629**：`if (s === 11)` — 仅对第 11 章提取数值（如 `mg/kg`）检查是否丢失毒性数值（`FACTUAL_INCONSISTENCY`）。
  - **改进方向**：章节遍历改为读取 `outputEngine` 实际包含的章节列表；“需要强制核对数值忠实度的章节/槽位”改为 L1 审计策略配置（例如不仅 Section 11，Section 3 浓度、Section 9 闪点/沸点也同样需要数值忠实度校验）。
- **工具描述 L68, 118, 145, 277, 315, 343, 365, 452**：工具 Schema 描述中写死了 `16 章节`、`8 格式`、`CN_Guanzhi / EN_Guanzhi / CN_Guocai / EN_Guocai`。待上层配置化后同步泛化描述。

### L4-02：`msds-api-controller.js`（共 19 处命中，归为 4 大类）
1. **固定模板文件名映射（L168–180, L243–245, L967–970, L1006–1007）**
   - **代码**：`resolveTemplateByBaseline` 硬编码返回 `正式模板_MSDS_CN_冠志(1).docx`、`正式模板_MSDS_EN_国彩(1).docx` 等 4 个精确文件名。
   - **作用**：根据 `baselineId` 或语言寻找磁盘上的母版 `.docx` 文件。
   - **改进方向**：在 `templates/templates.manifest.json`（L1 配置）中声明 `baselineId -> fileName / language / entity`，控制器只读 manifest，不再写死文件名。
2. **文件名前缀/关键词推断企业主体（L561–563, L1263）**
   - **代码**：`const isGuocai = /国彩|Guocai/i.test(item.fileName); const entity = isGuocai ? '国彩' : '冠志';`
   - **改进方向**：从 manifest / 企业预设库动态匹配主体关键词，支持任意第 3 家、第 4 家企业。
3. **摘要报告中 `sec.sectionNumber === 3` 专有渲染（L1382–1395）**
   - **代码**：生成 Markdown 审阅报告时，写死判断 `sec.sectionNumber === 3` 并过滤 `化学品名称|CAS编号|含量`，单独渲染 `### 组分明细表`。
   - **改进方向**：改为通用判定：只要某章节包含 `MULTI_COL` 表格数据行，即自动将明细行渲染为子表格，不限于第 3 章（例如第 8 章 OEL 4 列表也可自动享受明细表渲染）。
4. **4 槽位固定矩阵返回（L1565–1568）**
   - **代码**：写死 `{ cnGuanzhi, cnGuocai, enGuanzhi, enGuocai }` 四个属性键。
   - **改进方向**：改为动态数组或字典 `deliverablesByVariant[variantKey]`，支持任意数量矩阵组合。

### L4-03：`main.js`（前端 UI，共 55 处命中，归为 6 大类）
1. **`TEMPLATE_OPTIONS` 与默认模板（L213–216, L239, L247, L250, L1405, L1979, L2235, L2673, L3017, L3328, L3351, L4338, L4772–4776, L4923, L5001, L5034, L5463, L5526）**：全前端约 20 处写死 `'CN 冠志'` / `'EN 冠志'` 及 `正式模板_MSDS_CN_冠志(1).docx`。应统一从 `/api/msds/templates` 接口动态拉取并取首项或 `isDefault` 项作为默认模板。
2. **公司名称下拉框与默认企业硬编码（L2476–2480, L2500, L2729, L2899）**：写死 `广州冠志新材料科技有限公司` 与 `英德市国彩新材料有限公司`。应改为读取预设企业列表（Presets）。
3. **预设新建默认值偏向国彩（L916–917, L4196–4202）**：新建自定义预设时默认填入 `'英德市国彩新材料有限公司'` 与 `'国彩'`。
4. **硬编码示例产品型号 `'PEA-4139'`（L2898）**：内嵌演示状态写死 `model: 'PEA-4139'`。
5. **16 章节固定 UI 文案（L1213, L1221, L1229, L2238, L2264, L4738）**：多处标题写死 `16 章节`，可用动态变量 `${sections.length} 章节` 替代。
6. **固定导出命名规范提示（L2515）**：写死 `{产品型号} msds_{CN|EN} {冠志|国彩}.docx`。

---

## 五、纯净 L2 文件与 `legacy/` 历史层说明

### 5.1 已通过 `/ortho-audit` 的纯净 L2 文件（14 个）
以下文件已实现**零特定章节号特判、零企业/型号/模板硬编码**，全部参数通过 `EffectiveTopology` 或策略注入消费：
- `context-universal-governor.js`、`topology-classification-schema.js`、`topology-matcher.js`、`topology-plugin-slot.js`、`template-topology-recognizer.js`、`universal-mechanical-audit.js`、`pdf-converter.js`、`sentence-translator.js`、`recognition-engine.js`、`annotation-engine.js`、`render-utils.js`、`user-config-db.js`、`api-server.mjs`、`version.js`。

### 5.2 `legacy/` 历史遗留层（8 个文件，共 17,890 行）
- `legacy/pipeline-engine.js`（6,994 行）与 `legacy/smart-matching.js`（5,391 行）包含大量早期硬编码。
- 建议确认所有生产与 Web 通道不再回退调用后，对 `legacy/` 建立隔离边界或逐步下线，避免新代码误引用。

---

## 六、整改优先级建议（供决策）

| 优先级 | 目标模块 | 核心改造内容 | 预期收益 |
|---|---|---|---|
| **P0（L2 止血）** | `ooxml-io.js`、`template-editor.js`、`audit-planner.js`、`production-orchestrator.js` | 消除 `PEA-4139`、`[象形图\|Pictogram]`、16 章节脚本直接 import | 彻底恢复 L2 通用引擎纯洁性，支持任意模板/任意产品/非 16 章文档 |
| **P1（L3 规则外置）** | `context-governor.js`、`msds-handoff.js`、`msds-source-semantic-adapter.js` | 移除 `420/560 dxa` 残留；将 S2/S3/S8/S11 的清洗与拆表规则抽离至 L1 领域规则库 | 新增客户格式或标准模板时，只需配置 L1 规则 JSON，零源码改动 |
| **P2（L4 门面去死值）** | `mcp-server.js`、`msds-api-controller.js`、`main.js` | `mcp-server` 审计改动态章节循环；模板清单与企业实体改读 manifest/预设库 | 支持多企业、多语言、自定义模板自由扩展 |
| **P3（L2 兜底降级）** | `universal-editor-primitives.js` | `DEFAULT_TYPOGRAPHY_TOKENS` 降级为“同模板继承优先” | 彻底消除跨模板样式串味风险 |
