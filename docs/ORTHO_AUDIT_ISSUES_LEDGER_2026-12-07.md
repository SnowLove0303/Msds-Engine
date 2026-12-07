# MSDS-Engine L2 通用层 OrthoAudit 全量问题清单（`[ISSUE-01] ~ [ISSUE-39]`）

> **生成时间**：2026-12-07  
> **基准快照**：`git HEAD = 8ff94734a2e13625205d46f4186217cd72b168e7`  
> **审计范围**：8 份核心 L2 文件 `1..totalLines` 零跳段独立审阅（`topology-classification-schema.js`、`topology-matcher.js`、`production-orchestrator.js`、`universal-mechanical-audit.js`、`audit/four-layer-content-audit.js`、`audit/nine-layer-topology-audit.js`、`template-editor.js`、`ooxml-io.js`）  
> **关联总览报告**：[ORTHO_AUDIT_REPORT_2026-12-07.md](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/docs/ORTHO_AUDIT_REPORT_2026-12-07.md)

---

## 一、 P0：隐藏运行期 `ReferenceError` 与 Fail-Open 假绿风险（必须立即修复）

| 问题编号 | 文件与精确锚点 | 问题类型 / 规则标识 | 现象与根因 | 整改落点 |
| :--- | :--- | :--- | :--- | :--- |
| **`[ISSUE-01]`** | `topology-matcher.js:522-523` | Runtime `ReferenceError` | `if (item._forceInsertBeforeMulti && hasOelAnchor)` 内部引用已更名删除的未定义变量 `s8OelAnchorIdx`（`L381` 已改为 `gridAnchorIdx`），触发该分支即崩溃 | 修复为 `gridAnchorIdx - 1` |
| **`[ISSUE-02]`** | `production-orchestrator.js:1356` | Runtime `ReferenceError` | `_produceStandardDeliverablesCore` 启用 `legacy8FormatAudit` 时引用未定义变量 `options.domainAuditors` | 统一从入参解构或 `_domainAuditors` 读取 |
| **`[ISSUE-03]`** | `ooxml-io.js:2043, 2046` | Runtime `ReferenceError` | `transferDrawingToCell` 函数体内直接引用未在形参声明的 `overrideImageBytes` 与 `overrideExt` | 补充参数声明并直接复用 `transferDrawingNodesToParagraph` |
| **`[ISSUE-04]`** | `production-orchestrator.js:179` | 伪造核销凭证 | `generateVerificationLedger` 无论 `r.status` 是否为 `SYNCED`（含 `ERROR`）均硬编码输出 `'100% PASS'` | 按 `r.status` 动态渲染审计结论，非 `SYNCED` 标 `FAIL` |
| **`[ISSUE-05]`** | `production-orchestrator.js:334, 400, 668, 718, 1334` & `universal-mechanical-audit.js:1380` | 默认安全门禁旁路 | `includeContentAudit`、`requireContext1Verification`、`requireContext2AgentSubmission` 默认 `false`，导致默认流水线可跳过指纹、外生注入与 Agent 审校门禁 | 默认开启或强制要求显式 L1 策略声明 |
| **`[ISSUE-06]`** | `four-layer-content-audit.js:169-171, 111` | 跨型号静默回退 (`CONTEXT_FITTING_HACK_BLOCKED`) | `discoverDeliverablesInDir` 未匹配到 `modelCode` 时返回全目录 `allFiles`；`inspectContext2Artifacts` 无前缀回退错读同目录其他型号文件 | 显式传 `modelCode` 未命中时返回 `[]`，禁止跨型号兜底 |
| **`[ISSUE-07]`** | `four-layer-content-audit.js:291` & `nine-layer-topology-audit.js:232` | Fail-Open 放行 | `pdftotext` 缺失或不可用时仅标 `INFO` 放行 PDF 内容/拓扑核验 | 缺失必需 PDF 提取器时直接判定 `BLOCKED` / `FAIL` |

---

## 二、 P1：L2 业务硬编码、封印漂白、非通用 `if`、IoC 违例与静默吞错

### 2.1 业务字面量、领域词表与固定节号硬编码（Data-in-Engine / Lock-Laundering）

| 问题编号 | 文件与精确锚点 | 问题类型 / 规则标识 | 现象与根因 | 整改落点 |
| :--- | :--- | :--- | :--- | :--- |
| **`[ISSUE-08]`** | `topology-matcher.js:13-26, 223` | `LOCK_LAUNDERING_HARDCODING_BLOCKED` | `@ANTIGRAVITY_INVARIANT_LOCK_START` 与 `@FIX_TAG` 封印下，在 `normAnchor` 夹带 MSDS S15/S8 中英同义词替换（`阀值->阈值`、`complywith`、`workplaceoeltitle`、`suitableglovematerial`），`L223` 硬编码过滤 `MIGRATED_TO_S2` | 业务同义词迁入 L1 Schema / L3 ACL；`L223` 改为通用 `i.migrated !== true` |
| **`[ISSUE-09]`** | `ooxml-io.js:2582-2600` | `LOCK_LAUNDERING_HARDCODING_BLOCKED` | `@FIX_TAG` 注释掩护下硬编码 `if (!section \|\| section === 2 ...)` 跳过重排与 `if (section === 9)` 特化处理 | 改由外部传入 `renumberPolicy`（如 `preserveOutlineOrder`）与 `typographyProfile` |
| **`[ISSUE-10]`** | `ooxml-io.js:318-320, 565-566, 2244-2258, 2409-2570, 2870-2873, 3139-3140` | `Data-in-Engine` & 特定产品硬编码 | 内嵌 16 章标题词(`L318`)、GHS 危险码别名(`L565`)、`其他危害`/`物质或混合物分类`(`L2244`)、`formatSection9LabelCell` 8 条英文短语穷举(`L2432`)、**具体产品词 `羟基丙烯酸酯聚合物GHS危险性分类`(`L2872`)**、第 2 章无内框线正则(`L3139`) | 全部迁至 L1 Schema / L3 ACL，L2 仅保留纯结构/参数驱动原语 |
| **`[ISSUE-11]`** | `ooxml-io.js:293, 879-956, 1132-1401` | 业务文案与母版样式硬编码 | `L293` 强赋中文 `'[象形图]'`；页眉页脚提取/重写硬编码 `MATERIAL SAFETY DATA SHEET`、`物料安全数据表`、`-MSDS`、`Arial`/`楷体_GB2312`/`宋体`、字号 `44/36/21/18`、颜色 `'7F7F7F'` | 迁至 L1 `headerFooterTopology` 与 L3 ACL |
| **`[ISSUE-12]`** | `template-editor.js:1096-1121, 1915-1946, 2972-2981` | 节号绑定原语 & Class A 模板补丁 | `formatSection9LaserTabs`（绑定 Section 9 + `/理化特性/`）、`formatSection3GridCenter`（绑定 `Section 3` + `rIdx=3` + `/成分\|Ingredients/`）、英文页脚硬编码 `4984` 替换为 `7100/2868` 与 `21->18` | 泛化为通用 `formatSequencedGridLabels` / `formatMultiColGridCenter`；页脚网格由 L1 驱动 |
| **`[ISSUE-13]`** | `template-editor.js:213, 309-315, 925-927, 1150, 2161-2168` | L2 内嵌字体/本地化/文本改写 | `L309-315, 925-927` 硬编码 `'19'/'24'/'21'/'Arial'/'宋体'`；`L1150` 硬编码中英文日期格式；`L2161-2168` 在排版锁内直接篡改全文全角冒号；`topology-matcher.js:198-200` 在编译器拼接英文冒号 | 字体/日期格式由 L1 注入；标点改写迁往 L3 ACL |
| **`[ISSUE-14]`** | `production-orchestrator.js:58-63, 72-114, 570, 748, 1155, 1376` | 单一语对(`zh/en`)与行业正则假设 | `L58-63` 型号正则(`OS-8970`/`PU-218A`)；`L72-114` GHS/`°C` 逻辑；`L570, 748, 1155, 1376` 假设目标语言必为 `zh/en`，其他语种直接绕过审校或双语审计 | 型号/领域治理迁回 L3 ACL；语种校验改为参数化 `sourceLang`/`targetLang` |
| **`[ISSUE-15]`** | `universal-mechanical-audit.js:990, 1183-1193, 1231-1243` | 业务角色与词表硬编码 | `L990` 硬编码 `['COMPONENT_ROW','OEL_ROW','MULTI_COL_DATA']`；`L1183` 汉字正则猜 `zh/en`；`L1231` 硬编码英文停用词表与 `0.6` 阈值 | 业务角色与语言/词表迁入 L1 Schema 与 `toleranceConfig` |
| **`[ISSUE-16]`** | `topology-classification-schema.js:37-42` | 业务角色别名混入 L2 | `ROLE_ALIAS_MAP` 含 `COMPONENT_ROW`/`OEL_ROW`/`REGULATION_ITEM` | 迁至 L3 ACL 或 L1 角色映射表 |

### 2.2 启发式政策替代与魔数阈值（Heuristic Policy Substitution）

| 问题编号 | 文件与精确锚点 | 问题类型 / 规则标识 | 现象与根因 | 整改落点 |
| :--- | :--- | :--- | :--- | :--- |
| **`[ISSUE-17]`** | `ooxml-io.js:375-405` | `HEURISTIC_POLICY_SUBSTITUTION_BLOCKED` | `cellRole` 使用 `boldText.length <= 16`、`<= 60`、`<= 15`、`<= 70`、`<= 25`、`<= 35` 等长度魔法阈值区分标签与正文 | 改由 L1 Schema 字段清单或表结构角色驱动 |
| **`[ISSUE-18]`** | `universal-mechanical-audit.js:1153-1156` | `HEURISTIC_POLICY_SUBSTITUTION_BLOCKED` | 用 `^([^：:]{1,45}?)([：:])` + `splitThreshold` 猜测未拆分分号枚举 | 由 L1 显式枚举拆分规则或 `ctx2` 节点属性驱动 |
| **`[ISSUE-19]`** | `production-orchestrator.js:842-846, 1045-1049, 1078` | `HEURISTIC_POLICY_SUBSTITUTION_BLOCKED` | 用 CAS 正则 + 列数 `>=3` 覆写 `COMPONENT_ROW`；用 `^\d+\.\d+` 猜 `SEQUENCED_LABEL`；魔数 `0.8` | 信任 L1/Agent 提交角色与物理 `gridSpan` 属性 |
| **`[ISSUE-20]`** | `topology-classification-schema.js:90-97, 191, 208, 258, 373` | 非通用规则与策略默认值混入 | `sz <= 20` 猜无衬线、`digitCount >= 4` 强制压低 `tier4`、强制 `TABLE_HEADER`/`DATA_ROW` 居中、硬编码 `SECTION_HEADER` 豁免 | 字体度量、居中规则与豁免角色均由 L1 `outlineAlignmentPolicy` 声明 |
| **`[ISSUE-21]`** | `universal-mechanical-audit.js:692-693, 710-753, 865-876, 911, 1102, 1116-1133, 1171` | 魔数容差旁路 & 强制居中 | 魔数 `20`、`5`、`110`、`24`、`60`、`450` 绕过 `toleranceConfig`；`cells.length >= 3` 强迫居中；`.slice(0, 12)` 截断匹配 | 容差收口至 `toleranceConfig`；对齐策略由 L1 拓扑提供 |
| **`[ISSUE-22]`** | `template-editor.js:2364, 2536, 2584, 2635` & `ooxml-io.js:1896-1922, 1995, 2221` & `nine-layer-topology-audit.js:146, 153, 160` | 经验魔数与伪启发式 | `paragraphsCount < 10` 豁免 `cantSplit`、`valTxt.length < 60 && rowH > 450`、`curLine < 260`、冒号猜加粗、`suppressOversizedRowHeights` 实际改字号 (`val > 28 && len < 30`) | 参数化阈值迁往 L1，用结构属性替代 `< 10` |

### 2.3 IoC 依赖倒置违例、隐式入参突变与静默吞错

| 问题编号 | 文件与精确锚点 | 问题类型 / 规则标识 | 现象与根因 | 整改落点 |
| :--- | :--- | :--- | :--- | :--- |
| **`[ISSUE-23]`** | `production-orchestrator.js:14, 1251` | `DEPENDENCY_INVERSION_VIOLATION_BLOCKED` | L2 编排器直接 `import` 并调用 L4 `mcp-server.js` (`handleToolCall`) | 通过 IoC 注入编辑器执行器 |
| **`[ISSUE-24]`** | `template-editor.js:21` | `DEPENDENCY_INVERSION_VIOLATION_BLOCKED` | L2 核心直接 `await import('./user-config-db.js')` | 缺失 `l1Provider` 时显式报错（Fail-Closed） |
| **`[ISSUE-25]`** | `production-orchestrator.js:504-507, 1266-1267` & `topology-matcher.js:385` | `IMPLICIT_INPUT_MUTATION_BLOCKED` | 直接挂载 `err._errorLoggedToDb = true`、`langPair._rawTopology`、`it._forceInsertBeforeMulti = true` | 改用局部 `Set` / `Map` 或独立返回结构 |
| **`[ISSUE-26]`** | `template-editor.js:133, 351, 1979, 2664` & `four-layer-content-audit.js:13, 95, 123, 140` & `production-orchestrator.js:126` | `SILENT_CATCH_SWALLOW_BLOCKED` | 共 9 处静默 `catch` 返回 `{}` / `null` / `0` / `[]` / `false`，掩盖 ZIP/JSON/正则/目录创建异常 | 显式记录警告或 Fail-Closed 抛错 |

---

## 三、 P2：SSOT 分裂、资源泄漏与巨石文件混层

| 问题编号 | 文件与精确锚点 | 问题类型 / 规则标识 | 现象与根因 | 整改落点 |
| :--- | :--- | :--- | :--- | :--- |
| **`[ISSUE-27]`** | `four-layer-content-audit.js:62-84` & `nine-layer-topology-audit.js:60-95` | `SSOT_DUPLICATION_BLOCKED` | 两份审计脚本各自重复实现 `pdfinfo + pdftotext` 子进程提取，且 `L224` 与 `L140` 文件名语种正则不一致 | 抽取共享 PDF 提取原语；语种改从文档识别元数据读取 |
| **`[ISSUE-28]`** | `nine-layer-topology-audit.js:8-17` | `SSOT_DUPLICATION_BLOCKED` | 重复枚举 `AUDITED_ROLES` 且遗漏 `VALUE` | 从 `topology-classification-schema.js` 的 `UNIFIED_ROLE_KEYS` 派生 |
| **`[ISSUE-29]`** | `template-editor.js:1447-1481, 2898-2950` | `SSOT_DUPLICATION_BLOCKED` | 克隆 `enforceTableStandardBorders` 边框逻辑；克隆已导入的 `parseChemicalFormulaRuns` 且内嵌分子式词表 | 复用单一权威函数 |
| **`[ISSUE-30]`** | `ooxml-io.js:1596-1603, 1624-1633, 2013-2144` | `SSOT_DUPLICATION_BLOCKED` | 遗留 `exportArrayBufferOld` 克隆函数；重复定义 MIME 映射；两套 `transferDrawing*` 复制 | 删除 `exportArrayBufferOld`，抽取 `MIME_BY_EXT` 与共享图片迁移原语 |
| **`[ISSUE-31]`** | `production-orchestrator.js:861-906, 1014-1071` | `SSOT_DUPLICATION_BLOCKED` | `unifiedNodes` 重建逻辑在两段内重复实现 | 抽取单一 `buildUnifiedNodesFromSections` 辅助函数 |
| **`[ISSUE-32]`** | `production-orchestrator.js:643` | 临时资源泄漏 | 在 `os.tmpdir()` 写入临时文件未用 `try / finally` 清理 | 补充 `finally` 清理临时文件 |
| **`[ISSUE-33]`** | `template-editor.js` (141KB)、`ooxml-io.js` (140KB)、`universal-mechanical-audit.js` (74KB)、`production-orchestrator.js` (67KB) | 巨石文件跨层混杂（>50KB） | 4 个核心文件均超过 50KB 且同时混杂 L2/L3/L4 职责 | 按包 IO / 表格几何 / 页眉页脚 / 会话管理 / 审计子模块逐步拆解 |

---

## 四、 P3：轻微命名、笔误与弱断言清理（Minor）

| 问题编号 | 文件与精确锚点 | 问题描述 | 整改建议 |
| :--- | :--- | :--- | :--- |
| **`[ISSUE-34]`** | `universal-mechanical-audit.js:36` | `checks.push({ expectedX: expected })` 字段名笔误 | 改为 `expected` |
| **`[ISSUE-35]`** | `universal-mechanical-audit.js:1492-1495` | 报告文案硬编码“中英双语...中文源文/英文译文” | 按 `sourceLang` / `targetLang` 参数化 |
| **`[ISSUE-36]`** | `universal-mechanical-audit.js:1122` & `topology-classification-schema.js:258` | 强制多列网格/表头居中 | 改为读取列对齐策略 |
| **`[ISSUE-37]`** | `ooxml-io.js:1842, 2881` & `topology-matcher.js:692` | 命名绑定 `skipSection11`、`isSection11`、`useLaserTabs` | 重命名为 `skipStructuredFormatter`、`useSequencedAlignTabs` 等通用名 |
| **`[ISSUE-38]`** | `four-layer-content-audit.js:331-333, 355` | 报告校验仅用 `includes(name)` 弱断言与中文 `结论...FAIL` 正则 | 改为结构化状态字段校验 |
| **`[ISSUE-39]`** | `topology-matcher.js:101, 257` | 两处多列角色集合判断不一致（`L101` 漏 `MULTI_COL_DATA`） | 统一归一化为通用 `DATA_ROW` |
