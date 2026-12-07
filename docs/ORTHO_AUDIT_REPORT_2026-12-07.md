# MSDS-Engine L2 通用层 OrthoAudit 独立正交与架构缺陷审计报告

> **基准快照**：`F:\App Location\Guanzhi Tong\Skill\MSDS-Engine` | `git HEAD`: `8ff94734a2e13625205d46f4186217cd72b168e7`  
> **审计模式**：`full-chain`（由 3 个独立只读 Subagent 按 `1..totalLines` 零跳段全量精读并联合裁决，施工方零自审）  
> **最终准出裁决**：**`REJECTED`**（发现 2 处真实运行期 `ReferenceError` 隐患 + 多项 L2 业务字面量/启发式替代/SSOT 分裂/IoC 违例）

---

## 一、 L2 通用层相关文件全量盘点（`web/src/`）

| 分类 | 文件（行数 / 体积） | 六元层级 | 本轮深度审计状态 |
| :--- | :--- | :--- | :---: |
| **拓扑与分类 Schema** | `topology-classification-schema.js` (384 行 / 20.5 KB)、`topology-matcher.js` (711 行 / 37.6 KB)、`topology-plugin-slot.js` (137 行 / 5.4 KB)、`template-topology-recognizer.js` (1382 行 / 68.8 KB) | `[Engine Core]` (L2) | 前 2 份已全行深审 |
| **通用编辑与 IO 原语** | `template-editor.js` (2902 行 / 141.1 KB)、`ooxml-io.js` (2937 行 / 139.5 KB)、`universal-editor-primitives.js` (1255 行 / 68.7 KB)、`pdf-converter.js` (1143 行 / 52.4 KB) | `[Engine Core]` (L2 混杂 L3/L4) | 前 2 份已全行深审 |
| **编排与治理核心** | `production-orchestrator.js` (1378 行 / 67.5 KB)、`context-universal-governor.js` (1721 行 / 75.8 KB)、`context-governor.js` (2067 行 / 106.5 KB)、`recognition-engine.js` (640 行 / 26.9 KB)、`annotation-engine.js` (744 行 / 27.7 KB)、`sentence-translator.js` (80 行 / 3.4 KB)、`error-diagnostics.js` (233 行 / 9.3 KB) | `[Engine Core]` (L2 混杂 L3/L4) | `production-orchestrator.js` 已全行深审 |
| **通用机械审计与质量门** | `universal-mechanical-audit.js` (1463 行 / 74.3 KB)、`audit/four-layer-content-audit.js` (343 行 / 16.7 KB)、`audit/nine-layer-topology-audit.js` (257 行 / 13.2 KB)、`audit-planner.js` (112 行 / 5.4 KB) | `[Engine Core]` (L2 审计) | 前 3 份已全行深审 |
| **非 L2 边界/数据/遗留（对照排除）** | **L3 ACL**：`msds-source-semantic-adapter.js`；**L1**：`user-config-db.js`、`packs/*.json`、`translation-*.json`；**L4**：`main.js`、`mcp-server.js`、`msds-api-controller.js`、`api-server.mjs`、`msds-handoff.js`；**遗留**：`legacy/*` | `[ACL]` / `[Pluggable Schema]` / `[Interface]` / Legacy | 对照边界核验 |

---

## 二、 核心 8 份 L2 文件逐项审计表（Q1–Q5 语义审阅）

| 变动文件 | 总行数 | 六元层级 | 问题分类 (A-D) | Q1 剥离测试 | Q2 通用性论证 | Q4/Q5 认知防绕过、静默吞错、SSOT 与依赖边界 | 严重度 | 裁决 (`PASS`/`BLOCK`) |
| :--- | :---: | :--- | :--- | :--- | :--- | :--- | :---: | :---: |
| `web/src/topology-classification-schema.js` | 412 | `[Engine Core]` (L2) | Class B | **未完全通过**：`ROLE_ALIAS_MAP` 含 `COMPONENT_ROW`/`OEL_ROW`/`REGULATION_ITEM`；`L90-97` 字体名正则+`sz<=20` 猜无衬线；`L258` 强迫表头/数据行居中 | `digitCount >= 4 && baseStop > minEnvelopeDxa + 20` 缺通用不变量证明；`SECTION_HEADER` 豁免字号写死 | 无静默 `catch`、无 DB 直连，但策略默认值混入 L2 | **Important** | **BLOCK** |
| `web/src/topology-matcher.js` | 756 | `[Engine Core]` (L2) | Class A/B/D | **FAIL**：`L13-26` 夹带 MSDS S15/S8 同义词；`L223` 含 `MIGRATED_TO_S2`；`L523` 残留未定义变量 `s8OelAnchorIdx` | **LOCK_LAUNDERING**：`@ANTIGRAVITY_INVARIANT_LOCK_START` / `@FIX_TAG` 掩护下夹带业务同义词与节号 | `L523` `ReferenceError`；`L385` `it._forceInsertBeforeMulti = true` 隐式篡改入参；`L198-200` 编译器内改写英文冒号 | **Critical** | **BLOCK** |
| `web/src/production-orchestrator.js` | 1456 | `[Engine Core]` 混杂 L3/L4 | Class A/B/C/D | **FAIL**：内嵌 `en` 单一外语假设、CAS 正则、`°C`/GHS 逻辑、`OS-8970`/`PU-218A` 型号正则 | `L1356` 引用未定义 `options.domainAuditors` 必抛 `ReferenceError`；多处启发式猜测 | `includeContentAudit` / `requireContext1Verification` / `requireContext2AgentSubmission` 默认 `false`；`L179` 伪造 `100% PASS`；`L14` 反向导入 L4 `mcp-server.js`；`err._errorLoggedToDb` 突变入参；~67KB 巨石 | **Critical** | **BLOCK** |
| `web/src/universal-mechanical-audit.js` | 1547 | `[Engine Core]` (L2 审计) | Class B/C/D | **FAIL**：`L990` 业务角色 `COMPONENT_ROW`/`OEL_ROW`；`L1183` 汉字正则猜 `zh/en`；`L1231` 英文停用词表；`L1153` 45 字符标点阈值 | 多处魔数容差（`20`/`5`/`110`/`24`/`60`/`450`/`0.6`）绕过 `toleranceConfig` | `L1380` `includeContentAudit=false`；`L36` `expectedX` 笔误；~74KB 巨石 | **Critical** | **BLOCK** |
| `web/src/audit/four-layer-content-audit.js` | 379 | `[Engine Core]` (L2 审计) | Class B/D | **未完全通过**：`L31` `[象形图\|图片]`；`L224` 文件名正则猜非中文；`L355` 依赖中文报告字面量 | `L291` `pdftotext` 缺失仅标 `INFO` 放行；`L169` 找不到型号文件时静默回退全目录 | 4 处静默 `catch`（`L13,95,123,140`）；与九层审计重复实现 `pdfinfo+pdftotext`（SSOT 分裂） | **Important** | **BLOCK** |
| `web/src/audit/nine-layer-topology-audit.js` | 278 | `[Engine Core]` (L2 审计) | Class B/D | **未完全通过**：`L125-140` 文件名 `/_EN_\|English/i` 猜语种（与四层审计规则矛盾） | `L146` `paragraphsCount < 10` 魔数豁免 `cantSplit`；`L153,160` 容差 `40`/`20` 写死 | 克隆 `pdfinfo+pdftotext`；`L8-17` 重复枚举 `AUDITED_ROLES`；`L232` 缺 `pdftotext` 仅标 `INFO` | **Important** | **BLOCK** |
| `web/src/template-editor.js` | 3141 | `[Engine Core]` 混杂 L3/L4 | Class A/B 混入 Core | **FAIL**：`L213,309-315` 硬编码字体字阶；`L1096-1121` `formatSection9LaserTabs`；`L1915-1946` `formatSection3GridCenter`；`L2972-2981` 英文页脚 `4984->7100/2868` | 近期 diff 本身无业务词，但存量含大量长度/行距启发式（`L2364,2536,2584,2635`） | `L21` 直连 `user-config-db.js`（IoC 违例）；4 处静默 `catch`（`L133,351,1979,2664`）；克隆边框规则与 `parseChemicalFormulaRuns`；141KB 巨石 | **Critical** | **BLOCK** |
| `web/src/ooxml-io.js` | 3269 | `[Engine Core]` 混杂 L1/L3 | Class A/B/D | **FAIL**：16 章标题词(`L318-320`)、GHS 别名(`L565-566`)、S9 8 条英文短语穷举(`L2432-2454`)、`羟基丙烯酸酯聚合物`(`L2872`)、`-MSDS`/`物料安全数据表`(`L909,1132`) | `@FIX_TAG` 掩护下 `section === 2/9` 编号硬编码(`L2582-2599`)；大量字符长度启发式(`L375-405,1901,2221`) | **Runtime Bug**：`L2043,2046` 引用未声明 `overrideImageBytes`/`overrideExt`；SSOT 克隆 `exportArrayBufferOld` 与 `transferDrawing*`；140KB 巨石 | **Critical** | **BLOCK** |

---

## 三、 高危 `if` 非通用性判断精选（Q3 专项，完整台账见各 Subagent 审阅记录）

| 位置 (`file:line`) | 条件表达式 / 缺陷 | 击穿的反例（FP / FN） | 裁决 & 迁移落点 |
| :--- | :--- | :--- | :--- |
| `topology-matcher.js:522-523` | `if (item._forceInsertBeforeMulti && hasOelAnchor) ... s8OelAnchorIdx` | 触发 `beforeMultiGrid` 即抛出 `ReferenceError: s8OelAnchorIdx is not defined` | **`NON_UNIVERSAL_IF_BRANCH_BLOCKED`**：修复为 `gridAnchorIdx - 1` 并改用局部 `Set` |
| `production-orchestrator.js:1356` | `options.domainAuditors` | `legacy8FormatAudit=true` 时必抛 `ReferenceError: options is not defined` | **Critical Runtime Bug**：统一从入参或 `_domainAuditors` 读取 |
| `ooxml-io.js:2043, 2046` | `overrideImageBytes` / `overrideExt` | 调用 `transferDrawingToCell` 必抛 `ReferenceError` | **Critical Runtime Bug**：补全参数并复用 `transferDrawingNodesToParagraph` |
| `topology-matcher.js:17-25, 223` | `@ANTIGRAVITY_INVARIANT_LOCK` 下 `normAnchor` 业务词 & `MIGRATED_TO_S2` | 非 MSDS 16 章文档（如 TDS/UN38.3）同义词与 S2 标记全失效 | **`LOCK_LAUNDERING_HARDCODING_BLOCKED`**：迁至 L1 / L3 ACL |
| `ooxml-io.js:2582-2599` | `@FIX_TAG` 下 `section === 2` / `section === 9` | 换章节编号即错乱或漏重排 | **`LOCK_LAUNDERING_HARDCODING_BLOCKED`**：改由 L1 `renumberPolicy` 驱动 |
| `ooxml-io.js:2870-2873` | `/^(?:GHS危险性类别\|羟基丙烯酸酯聚合物...)/` | 换其他化工品类或非化学品文档即失效 | **`NON_UNIVERSAL_IF_BRANCH_BLOCKED`**：废除产品词正则，强依赖 `lineMetas` / L1 |
| `universal-mechanical-audit.js:990, 1153` | `['COMPONENT_ROW','OEL_ROW',...]` & `^([^：:]{1,45}?)([：:])` | BOM 表 `SPEC_ROW` 漏检；45 字符内长说明误拆、超长标签漏拆 | **`HEURISTIC_POLICY_SUBSTITUTION_BLOCKED`**：迁至 L1 Schema |
| `four-layer-content-audit.js:224` vs `nine-layer:140` | 两处文件名语种正则不一致，且 `L169` 缺件时回退全目录 | `ProductX_English_Report.docx` 两审计结论打架；缺件时误审 `ProductY` | **`NON_UNIVERSAL_IF_BRANCH_BLOCKED`**：统一读元数据，禁止跨型号回退 |
| `topology-classification-schema.js:90, 95, 258` | `sz <= 20` 猜无衬线、`digitCount >= 4` 压低 `tier4`、强迫表头居中 | 10pt 宋体误判无衬线；左对齐 3 列表头被判违例 | **`NON_UNIVERSAL_IF_BRANCH_BLOCKED`**：交由 L1 字体度量与 `roleMappings` |

---

## 四、 分级重构建议（按优先级排序）

1. **P0（立即修复，3 处隐藏运行期 `ReferenceError` + 2 处假绿放行风险）**：
   - 修复 `topology-matcher.js:523`（`s8OelAnchorIdx`）、`production-orchestrator.js:1356`（`options.domainAuditors`）、`ooxml-io.js:2043,2046`（`overrideImageBytes`/`overrideExt`）；
   - 修复 `production-orchestrator.js:179`（`generateVerificationLedger` 对失败项仍写 `100% PASS`）、`four-layer-content-audit.js:169`（缺失型号文件回退全目录）及 `pdftotext` 缺失仅标 `INFO` 的 Fail-Open 漏洞。
2. **P1（消除 L2 业务硬编码、封印漂白与 IoC 违例）**：
   - 将 `ooxml-io.js`、`template-editor.js`、`topology-matcher.js`、`production-orchestrator.js`、`universal-mechanical-audit.js` 中的 MSDS 业务词表、GHS 别名、Section 2/3/9/11 特判及 `4984` 页脚补丁全面迁出至 **L1 Schema / L3 ACL**；
   - 解除 `production-orchestrator.js -> mcp-server.js` 与 `template-editor.js -> user-config-db.js` 的反向/直连依赖，改为严格 IoC 注入；消除 `err._errorLoggedToDb`、`it._forceInsertBeforeMulti` 入参突变与 8 处静默 `catch {}`。
3. **P2（SSOT 收口与巨石文件拆分）**：
   - 抽取共享 `pdfinfo + pdftotext` 工具（消除 `four-layer` 与 `nine-layer` 克隆）、复用 `parseChemicalFormulaRuns` 与 `enforceTableStandardBorders`、清理 `exportArrayBufferOld`；
   - 按职责拆分 `template-editor.js`（141KB）、`ooxml-io.js`（140KB）、`universal-mechanical-audit.js`（74KB）、`production-orchestrator.js`（68KB）。
