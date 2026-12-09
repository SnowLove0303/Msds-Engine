# MSDS-Engine 全量通用层 `/ortho-audit` 全景审计报告

- **报告生成时间**：`2026-12-09`
- **关联变更与提交**：[`openspec/changes/archive/2026-12-09-language-scoped-symbol-normalization/`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/openspec/changes/archive/2026-12-09-language-scoped-symbol-normalization/tasks.md) · 提交 `bb65261`（已同步推送 `origin/msds-engine-v3.0` 与 `origin/main`）
- **审计基线**：全仓审计基准为 `git HEAD 1484cdb6eebd70417d8ccd6411919f44039884a4` + 工作区修改；`Shard A` 于修复完成后执行独立复审（终审 `APPROVED`），并与 `Shards B / C1 / C2` 合计覆盖 **35 个源码/配置/脚本文件**（`20,000+` 行源码 `1..totalLines` 逐行零盲区通读）及 `PA-3395` 全套真实交付物。
- **审计执行架构**：由 **4 路独立只读 `pro` Subagent** 依 [`ortho-audit/SKILL.md`](file:///C:/Users/Administrator/.gemini/ps-hub/skills/ortho-audit/SKILL.md) 与 [`AGENTS.md`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/AGENTS.md) 隔离审查，严格区分 **Track 1（本次增量变更）** 与 **Track 2（基线存量 / 冻结 L2 核心）**。

---

## 总览裁决（Dual-Track Verdict）

| 审计分片 / 作用域 | 覆盖文件数 | 覆核模式 | 最终裁决 | 通过 / 阻断分布 | 核心结论摘要 |
| :--- | :---: | :--- | :---: | :--- | :--- |
| **Track 1：`Shard A` 增量复审**<br>（`ISSUE-01/02/03` 语言通道符号与调用链） | `9` 个变动文件 + `4` 份 `PA-3395` 审计产物 | `incremental` 终审复核 (`530a2b7a`) | **`APPROVED`** | `9/9` 增量变更全绿<br>（非阻断遗留见 §1.2） | 首轮检出的 `P1–P11`、`L156`、`P4a/P4b`、`context2-row-restructure.js` IoC 断链、`generate_context3_report.mjs` 正则失配及 `PA-3395_context3.md` 错包问题均已 **FIXED**；盲态 `ja`/`de`/`fr` 与全量回归均绿。 |
| **Track 2A：`Shard A` 基线遗留段** | 同批次 `5` 个未动模块 + `context-governor`/`context-universal-governor` 存量行 | `full-chain` (`1..totalLines`) | **`REJECTED`（存量债务）** | 3 独立纯模块 `PASS`（`outline-parity` / `local-slot` / `agent-handshake`）；2 未动模块与 2 巨石存量段 `BLOCK` | `source-language-primitives.js` 含语种魔数猜测；`unmatched-child-folding.js` 二元通道耦合；`context-governor.js`（`131.8 KB`）含 5 处静默 `catch {}` 与 `_consumedByPrev` 突变；`context-universal-governor.js`（`101.1 KB`）含 `MIGRATED_TO_S2` 与长度启发式。 |
| **Track 2B：`Shard B`**<br>（识别 / 分类 / 拓扑 / 匹配 L2 核心） | `10` 文件（`6,465` 行） | `full-chain` (`6f2269c8`) | **`REJECTED`** | `1/10` `PASS`（仅 `topology-plugin-slot.js`）；`9/10` `BLOCK`（6 `Critical` + 3 `Important`） | 检出 2 处活体 `ReferenceError`（`universal-editor-primitives.js:478,991`）与 1 处 `NaN` 失效（`template-topology-recognizer.js:1400`）；多处 `<=36/42/45/60/80/sz<=20` 表面启发式、封印内业务词、`>50 KB` 巨石与 `audit-planner.js` `msds_`/Fail-Open。 |
| **Track 2C：`Shard C1`**<br>（模板编辑器 / OOXML IO / PDF 转换） | `3` 个冻结大模块（`7,846` 行） | `full-chain` (`0d2d18ac`) | **`REJECTED`** | `0/3` `PASS`；`3/3` `Critical BLOCK` | 三模块均超 `50 KB`（`141.3 KB` / `149.5 KB` / `52.3 KB`）；含 `ooxml-io.js:2105` `ReferenceError`、`pdf-converter.js:683` `executable===null` `TypeError`、`template-editor.js:21` 动态直连 DB、`:3131` EN 页脚 `'4984'` 硬编码、`:1888 vs 2828` `<w:tabs>` 内部冲突、读路径 `loadDocx()` DOM 篡改、`pCount>=10` 与跨全篇正则破坏。 |
| **Track 2D：`Shard C2`**<br>（编排 / 机械审计 / Oracle / 四九层 / UI） | `8` 文件（`6,085` 行） | `full-chain` (`0d01a24d`) | **`REJECTED`** | `1/8` `PASS`（仅 `audit/oracle-matcher.js`）；`7/8` `BLOCK`（4 `Critical` + 3 `Important`） | 检出 `production-orchestrator.js:1597` `options.domainAuditors` `ReferenceError`、默认跳过认知门禁与指纹校验、`:927` 未透传 `unitFormattingRules`；`four-layer-content-audit.js` 4 处静默 `catch {}` 及 `APPROVED` 优先级反转；`universal-mechanical-audit.js`（`90.5 KB`）Fail-Open 与启发式共谋；`sentence-translator.js` 冒号切分漏译；`nine-layer-topology-audit.js` 漏审 `VALUE`。 |

> **清偿状态更新（`2026-12-09` 终局闭环）**：下述 §§1–5 所列 Track 2 全部 **`22` 项原子缺陷（`ISSUE-01..ISSUE-22`）与 `9` 处 `>50 KB` 单体模块** 现已通过 `Batch 1–4`（变更单 `2026-12-09-l2-full-ortho-hardening`）全量清偿；独立只读 `pro` `/ortho-audit` 复审终判 **`VERDICT: APPROVED`**（详见 [第六节](#六2026-12-09-batch-14-存量冻结底座全面清偿终局报告2026-12-09-l2-full-ortho-hardening) 与 §6.3 逐项 1:1 核销表）。

> **关键治理事实（2026-12-09 初版基线快照）**：上述 `Shard B`、`Shard C1`、`Shard C2` 中的 **7 个核心引擎文件与 `web/data/msds_repo.db` 均属本次 OpenSpec 冻结文件**，终审提交前实测 `git diff --stat` 为空（零修改）；全量基线缺陷作为 **技术债台账** 完整沉淀于本文，建议另开 **Gate 1 存量 L2 加固 OpenSpec** 系统清偿。

---

## 一、Track 1 本次增量变更（`ISSUE-01/02/03`）闭环复审结果：`APPROVED`

### 1.1 `Shard A` 初审拦截项（`P1–P11` 等）逐项复核核销表

| 缺陷编号 | 首轮发现问题 | 终审代码/配置证据 (`file:line`) | 实测验证结果 `[Measured]` | 复审状态 |
| :--- | :--- | :--- | :--- | :---: |
| **`P1`** | `mergeUnitFormattingRules` 对大小写异写通道（`ZH` vs `zh`）合并覆盖丢失 | [channel-symbol-primitives.js](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/channel-symbol-primitives.js#L35-L86)（`normalizeChannelEntryMap` + `normalizeChannelKey`） | `ZH`+`zh` 合并保留 `unitTokens`；`Test [20.6]` PASS | **FIXED** |
| **`P2`** | `healTargetSpacing` 正则漏掉非 ASCII Unicode 字母（如德语 `2.1Überblick`） | [context-universal-governor.js](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/context-universal-governor.js#L92) 及 `L108`（改为 `\p{L}`） | `healTargetSpacing('2.1Überblick', dePolicy)` → `'2.1 Überblick'`；`'2.1Обзор'` → `'2.1 Обзор'` | **FIXED** |
| **`P3`** | 无通道兜底 `healTargetSpacing` 通过 `([a-z][.!?])([A-Za-z])` 撕裂 `mPa.s` | [context-universal-governor.js](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/context-universal-governor.js#L109-L110)（拆为 `[!?][A-Za-z]` 与 `\.)([A-Z]`） | `healTargetSpacing('50-4000 mPa.s (25 °C)')` 保持 `'50-4000 mPa.s (25 °C)'`；`'Test failed.Retry'` → `'Test failed. Retry'` | **FIXED** |
| **`P4a / P4b`** | `governContext` `enPhysicalProperties` 承接中文符号未洗；`resolveEn` 传 `options?.targetLang \|\| 'en'` | [context-governor.js](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/context-governor.js#L411-L426) & `L798`（锁定 `'en'`） | `governContext` EN/CN 双通道互不串扰；`Test [20.1]-[20.2]` PASS | **FIXED** |
| **`P5`** | `context2-row-restructure.js` 缺少 `unitFormattingRules` IoC 透传与 `*Cn` 通道归一化 | [context2-row-restructure.js](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/context2-row-restructure.js#L51-L141) & `L328-L358` | 传规则输出 `95℃`/`95 °C`；无规则走兜底分支亦不再损坏 `mPa.s` | **FIXED** |
| **`P6`** | `context-governor.js:208` 包装函数无条件剥除末尾冒号（`9.5 Flash point:` → 缺冒号） | [context-governor.js](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/context-governor.js#L208-L217) | `'9.5 Flash point:'` 完整保留冒号；`zh` 下 `'pH：'` 保留全角，`en` 下转 `'pH:'` | **FIXED** |
| **`P7`** | L1 `zh` 缺少数值与 `℃` 间空格紧缩（`95 ℃` 未收为 `95℃`） | [msds-chemical-domain-pack.json](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/packs/msds-chemical-domain-pack.json#L1750-L1752) + `C2-P02` | `sanitizeUni('95 ℃; 约 100 ℃', zhOpts)` → `'95℃; 约 100℃'`；`auditContext2` 精准拦截 `C2-P02_CHINESE_SPACED_DEGREE_SYMBOL` | **FIXED** |
| **`P8`** | `>=`/`<=` 前瞻漏掉带正负号数字（`>= -5` / `<= +50`） | `msds-chemical-domain-pack.json:L1785-L1792` (`zh`) & `L1876-L1883` (`en`) | `'>= -5 ℃; <= +50 ℃'` → `'≥ -5℃; ≤ +50℃'`；XML `<w:t val=">=5">` 与 `＞40` 保留 | **FIXED** |
| **`P9 / P10`** | `C2-P02` 将未知通道（`ja`）当英文报错且漏检 EN `95°C` 缺空格与 CN `95 ℃` | [audit_context2_accuracy.mjs](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/scripts/audit_context2_accuracy.mjs#L37-L39) & `L88-L126` | 9 组 `C2-P02` 用例（含盲 `ja` `'25℃'` 0 告警、EN 紧贴/拆裂/℃）全绿 | **FIXED** |
| **`P11`** | `buildUnitSpacingRegex` 强用 `'gi'` 误伤 `3M` → `3 M` | `channel-symbol-primitives.js:L14-L23` + L1 `unitTokenFlags: "g"` | `sanitizeUni('3M tape 5mm 5MM', enOpts)` → `'3M tape 5 mm 5MM'` | **FIXED** |
| **`L156`** | `resolveTranslationWithPriority` 让 `...unitFmtOpts` 反向覆盖显式 `targetLang` | `context-universal-governor.js:L143,L155-L163` | `targetLang:'zh'` 与 `unitFmtOpts.channel:'en'` 共传时正确优先 `zh` (`95℃`) | **FIXED** |
| **报告与选源** | `generate_context3_report.mjs` 正则漏掉空格分隔 `_EN `，导致 `PA-3395_context3.md` 英文段错嵌中文表 | [generate_context3_report.mjs](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/scripts/generate_context3_report.mjs#L135-L138) + 重跑三任务审计 | `PA-3395_context3.md` 第 4 节正确抽取 `PA-3395 msds_EN Guanzhi.docx`（`236` 段 / `9150` 字符 / `105.15%`）；4 份 DOCX 与 8 份归档全部吻合 | **FIXED** |

### 1.2 本次增量变更下的非阻断外部边界记录

1. **冻结调用入口边界 (`production-orchestrator.js:L927`)**：因 `production-orchestrator.js` 属本次冻结文件（`git diff == 0`），其 Stage B 行重组调用 `materializeRestructuredRowItems` 时仍未传入 `unitFormattingRules`；得益于 `P3` 修复，无通道兜底不再破坏 `mPa.s`，但调用入口透传需纳入后续专项补齐。
2. **回归外遗留独立测试脚本（2 个，非本次回归集成员）**：`web/tests/test_editor_five_step_pipeline.mjs:30` 与 `web/tests/test_universal_fixes_pu202c.mjs:9` 仍断言无通道 L2 自动转换符号（与本次外置至 L1 的规范化契约冲突，需随 L1 上下文注入同步升级）。
3. **最终验证（终版代码+文档+归档后实测 `[Measured]`）**：`npm run test:regression --prefix web` 退码 `0`（`36s`，含 `lint:code` 0 违规、`lint:audit` 11/11 PASS、`test:smoke` PASS、全部 16 项回归脚本含 `Test [20]`）、`node tests/test_zero_hardcoding_e2e.mjs` 8/8 PASS、`check-anti-hardcoding` `[PASS]`、`check-universal-portability` `[PASS]`、`npx openspec validate --all --strict` (`198 passed, 0 failed`)。

---

## 二、全量 `35` 个代码/配置资产 Q1–Q5 审计总表

### 2.1 `Shard A`：语言通道符号、上下文治理与校验链（`14` 文件）

| 文件 (`web/*`) | 行数 (字节) | 六元层级 | Q1–Q5 / 增量 vs. 存量裁决 | 核心问题 / 说明 |
| :--- | :---: | :--- | :---: | :--- |
| `src/channel-symbol-primitives.js` | `145` (`6.8 KB`) | `L2 [Engine Core]` | **`PASS`（增量 Approved）** | 零语种/单位/业务字面量，已纳入 `PURIFIED_L2_CORE`；支持大小写折叠通道合并与 `unitTokenFlags`。 |
| `src/packs/msds-chemical-domain-pack.json` | `2,051` (`80.3 KB`) | `L1 [Domain Pack]` | **`PASS`（增量 Approved）** | 已承接全部 `unitFormattingRules.channels.{zh,en}` 差异与数值比较符规则。 |
| `scripts/audit_context2_accuracy.mjs` | `223` (`8.4 KB`) | `L4 [Interface/Audit]` | **`PASS`（增量 Approved）** | `C2-P02` 已实现 `zh`/`en` 对称验证且盲通道（如 `ja`）零误报；注：本身作为 L4 校验脚本含 `zh`/`en` 通道模式判定。 |
| `scripts/generate_context3_report.mjs` | `239` (`12.5 KB`) | `L4 [Interface/Audit]` | **`PASS`（增量 Approved）** | 已收紧 `ZH/CN` 与 `EN` 文件名词边界匹配正则。 |
| `scripts/lint_code_invariants.mjs` | `404` (`18.0 KB`) | `L4 [Lint Guard]` | **`PASS`（增量 Approved）** | 已纳管 `channel-symbol-primitives.js` 至 `PURE_MODULES` 与 `PURIFIED_L2_CORE`。 |
| `tests/test_universal_outline_s1_s8_parity.mjs` | `2,271` (`134.0 KB`) | `L4 [Test Suite]` | **`PASS`（增量 Approved）** | `Test [20]` 覆盖 CN/EN 对称、FP/FN 探针与盲态 `ja`/`de` 验证。 |
| `src/outline-parity-primitives.js` | `629` (`24.9 KB`) | `L2 [Engine Core]` | **`PASS`** (`Minor`) | 仅 `L272` `maxLabelChars=45` 默认值可进一步参数化；整体纯 L2 结构原语。 |
| `src/local-slot-synthesizer.js` | `179` (`7.8 KB`) | `L2 [Engine Core]` | **`PASS`** (`None`) | 全 L1 通道驱动，缺配置即 Fail-Closed。 |
| `src/agent-handshake-protocol.js` | `238` (`12.0 KB`) | `L2 [Engine Core]` | **`PASS`** (`Minor`) | Axiom 98 反代签防线严格；仅 `L147` 提示文案含 `sourceLanguage==='en'`、`L220` `length>=6`。 |
| `src/unmatched-child-folding.js` | `292` (`11.6 KB`) | `L2 [Engine Core]` | **`PASS (With Pre-Existing Note)`** (`Important`) | 核心折叠规则 L1 驱动；存量 `L175,191-192,278-279` 仍绑定 `lang === 'en'` / `valueCn` / `valueEn`。 |
| `src/source-language-primitives.js` | `256` (`10.3 KB`) | `L2 [Engine Core]` | **`BLOCK`（存量 `Critical`）** | `L45-48` 用魔数阈值 `totalLatin>=40`/`*4`/`<20` 硬猜 `'en'`/`'zh'`；`L208-224` 内嵌 `℃`、中文标点与英文大写正则滤词。 |
| `src/context2-row-restructure.js` | `679` (`29.1 KB`) | `L2/L3 Bridge` | **增量 `PASS` / 存量 `BLOCK`** | IoC 通道透传已补齐；存量段仍含 `'MIGRATED_TO_S2'` (`L149,230,320,417,566`)、`sourceLanguage==='en'` 与内联字符替换。 |
| `src/context-universal-governor.js` | `2,392` (`101.1 KB` **巨石**) | `L2 [Engine Core]` | **增量 `PASS` / 存量 `BLOCK (Critical)`** | `P2`/`P3`/`L156` 已修；存量行仍为 101.1 KB 巨石，含 `L504,513` 中文括号与 `>=6` 字加句号、`L578` `MIGRATED_TO_S2`、`L690-716` 化学单位/GHS/中文否定词、`L985` GHS、`L1272-1278` `'zh'/'en'`、`L1311-1322` `>=4`、`L1785/1887/1945` 魔数阈值、`L2347-2358` 原位改入参。 |
| `src/context-governor.js` | `2,638` (`131.8 KB` **巨石**) | `L3 [ACL]` | **增量 `PASS` / 存量 `BLOCK (Critical)`** | `P4a`/`P4b`/`P6` 已修；存量存在 **5 处静默 `catch {}`** (`L64,106,160,189,609`)、`L1891` `_consumedByPrev` 隐式挂载、以及 L3 控制流中大量历史规则/巨石过载。 |

### 2.2 `Shard B`：识别、分类、拓扑与匹配 L2 核心（`10` 文件 · `6,465` 行）

| 文件 (`web/src/*`) | 行数 (字节) | 六元层级 | 严重度 | 裁决 | 核心缺陷锚点 (`file:line`) |
| :--- | :---: | :--- | :---: | :---: | :--- |
| `topology-plugin-slot.js` | `152` (`5.4 KB`) | `L2 [Engine Core]` | `Minor` | **`PASS`** | 唯 `:45` 相对名路径下 `sourceSha256` 偶为 `null`，其余纯容器原语、Fail-Closed 达标。 |
| `recognition-engine.js` | `693` (`26.9 KB`) | `L2 [Engine Core]` | `Critical` | **`BLOCK`** | `:224-226` 空 `catch {}` 吞 XML 异常（且未纳入 `PURIFIED_L2_CORE`）；`:109` `txt.length<80 && /[：:]$/` 启发式猜 `EXPLANATION_ROW`；`:152` 误切 `https://`；4 个函数与 `msds-source-semantic-adapter.js` 跨模块克隆。 |
| `template-topology-recognizer.js` | `1,505` (`69.8 KB` **巨石**) | `L2 [Engine Core]` | `Critical` | **`BLOCK`** | **`:1400` `Number(sec.tableWidth)` 恒 `NaN` 结构 Bug**；`:170` `.catch(() => map)` 静默吞 `.rels` 异常；`:566-567` 硬编码 CAS 与 `ppm\|mg\|g\|kg\|ml\|L`；`:654-675` L2 内嵌 L1 策略默认值；`:977` `<=80`、`L1373` `<=600`；`:622,1345` `0.42+0.25` 与 `computeSafeSeqTabStopDxa` 分裂；`:1083-1084` 耦合 `web/public/templates`。 |
| `topology-classification-schema.js` | `523` (`25.4 KB`) | `L2 [Engine Core]` | `Critical` | **`BLOCK`** | `:93` `: (sz <= 20)` 字号猜无衬线字体；`:19,38-39,43,45,58` 写死 `MIGRATED_TO_S2`/`COMPONENT_ROW`/`OEL_ROW`/`REGULATION_ITEM`；`:98` 4 位序号缩窄反转；`:286` 强锁 `'center'`；`:417` 硬豁免 `rk === 'SECTION_HEADER'`。 |
| `topology-matcher.js` | `843` (`41.7 KB`) | `L2 [Engine Core]` | `Critical` | **`BLOCK`** | 封印内硬编码 `COMPONENT_ROW`/`OEL_ROW`/`REGULATION_ITEM`/`MIGRATED_TO_S2` 且绕过 `normalizeRoleKey` (`:103,116,231,329,379,385`)；`:198,253` `lang !== 'zh' && CJK` 误删日/韩汉字模板标签；`:235-236` 直指 `cnProductNamePolicy`；`:319` `tplRows.length >= 2` 拒绝单行外置标题表；`:205,529` 混入标点改写与 `'zh'/'cn'`。 |
| `topology-border-primitives.js` | `256` (`10.2 KB`) | `L2 [Engine Core]` | `Important` | **`BLOCK`** | `:205` 静默兜底 `'dotted'`；`:252-253` 硬编码 `rowIndex === 1`（忽视 `hasExternalTitle`）及 `'single'` 外框。 |
| `topology-audit-primitives.js` | `594` (`25.7 KB`) | `L2 [Engine Core]` | `Important` | **`BLOCK`** | `:31-60,210-227` 强锁多列 `'center'`、`SECTION_HEADER` `vAlign='center'`；`:497` 强锁外框 `'single'`；`:264-268` 无条件剥离 `shadingFill`/`u`/`keepLines`/`bCs`；`:317,333-345` 硬编码 `cellsCn`/`cellsEn`。 |
| `topology-pagination-primitives.js` | `285` (`13.3 KB`) | `L2 [Engine Core]` | `Important` | **`BLOCK`** | `:47-57` `{1,60}`+冒号规则误切 `ISO 9001:2015` 且放过 >60 字标题；`:214` `rowIndex===0` 忽视 `hasExternalTitle`；内部 `:139-164` 与 `:187-196` 折行逻辑小段重复。 |
| `universal-editor-primitives.js` | `1,487` (`73.4 KB` **巨石**) | `L2 [Engine Core]` | `Critical` | **`BLOCK`** | **`:478` `secHeaderToken` 与 `:991` `err` 兩处 `ReferenceError` 必爆**；`:1013,1046` 空 `catch { return false }`；`:612,616` 封印内写死 `'Other information'`/`'Additional'`/`'其他信息'`；`:916-932` `(mm\|min)`+英文 `>15` 盲加 `.`+中文删 `.`；`:1252` GHS 正则；`:9-30` 硬编码宋体/Arial；`:449,791,814,1268,1275` 字长启发式；`:1008` 直指 `cnProductNamePolicy`。 |
| `audit-planner.js` | `127` (`5.4 KB`) | `L2 [Engine Core]` | `Critical` | **`BLOCK`** | `:77,97` 写死 `msds_`；`:101` 写死 `b[1]>=105 and b[3]<=755` 并直接 `execSync('python -c ...')`；`:108-110` 异常后仅 `warnings` Fail-Open 绕过 `G-40`；`:12,31` 绑定 `ghs` 与 `zeroChineseInEnglish`。 |

### 2.3 `Shard C1`：模板编辑器、OOXML IO 与 PDF 转换（`3` 文件 · `7,846` 行）

| 文件 (`web/src/*`) | 行数 (字节) | 六元层级 | 严重度 | 裁决 | 核心缺陷锚点 (`file:line`) |
| :--- | :---: | :--- | :---: | :---: | :--- |
| `ooxml-io.js` | `3,310` (`141.3 KB` **巨石**) | `L2` 混 `L1/L4` | `Critical` | **`BLOCK`** | **`:2105,2108` `overrideImageBytes`/`overrideExt` `ReferenceError`**；`:1955-1981` `suppressOversizedRowHeights` 错压短标题字号 (`>28 && <30 -> 24`)；`:574-612,1582,2383` `loadDocx()` 读路径改 DOM 加粗并删全文 `<w:numPr>`；`:2457` 误判 `vMerge`；`:1017-1477` 写死 `MATERIAL SAFETY DATA SHEET`/`-MSDS`/`楷体_GB2312`/页脚坐标；`:2475-2670` 写死 `section===2/9`、`Appearance/Physical`、`其他信息`；`:294` `'[象形图]'`；`:378-408` 字长启发式；`:2283` 与 `template-editor:2676` 克隆；`:2700` 与 `renderUniversalFullWidthRow` 双轨；`:3220-3297` 强锁 `'single'/'dotted'`。 |
| `template-editor.js` | `3,300` (`149.5 KB` **巨石**) | `L2` 混 `L1 DB/L4` | `Critical` | **`BLOCK`** | **`:21` 动态 `import('./user-config-db.js')` L2 直连 DB 绕过 lint**；`:135,353,2050,2793` 吞错；`:190-342` `detectTemplateProfile` 样本黑名单 `sz!=='24'`/`Times New Roman` 强锁 `'19'/'Arial'`；`:3131-3140` 明文 `'4984'->'7100/2868'`/`sz='21'->'18'` EN 页脚硬编码；`:1134-1159` S9 `'理化特性'`；`:1986-2017` S3 `'3.2/成分/Ingredients'`/`rIdx=3`；`:1493` `[2400,7381]`；`:3031` 化学式表 (`M3`→`M³`)；`:1888 vs 2828/1794` `<w:tabs>` 矛盾；`:2284-2289` 误删 `vMerge` 空 `tcs[0]` 致错列；`:1183` `.includes('en')` 误判 `'document'`；`:634` Buffer 缺识别；`:2179-3143` 965 行巨石与 `applyGlobalTypographyProjection` 克隆。 |
| `pdf-converter.js` | `1,236` (`52.3 KB` **巨石**) | `L2` 混 `L3 ACL/L1` | `Critical` | **`BLOCK`** | **`:337-405,683-699` COM 降级 LibreOffice 传入 `executable=null` 崩溃**；`:1118` `!usePyMuPdfFirst` 致回退链不可达；`:603,609` 跨全文负向预查 DOM 正则损坏；`:611-618` 违规 `pCount >= 10` 启发式 + 强注 `vAlign='center'`/`45` dxa；`:560,1137` 吞错；`:729-1236` L3 ACL (`convertPdfToDocxViaPyMuPdf`) 混入 L2 并硬编码 `P\d{3}/H\d{3}`、CAS、`tcW=4500/tblW=9000`、`0.15/0.88` 页眉脚坐标，及 `:989-998` 吞并表后正文。 |

### 2.4 `Shard C2`：编排、机械审计、Oracle、四九层与 UI（`8` 文件 · `6,085` 行）

| 文件 (`web/src/*`) | 行数 (字节) | 六元层级 | 严重度 | 裁决 | 核心缺陷锚点 (`file:line`) |
| :--- | :---: | :--- | :---: | :---: | :--- |
| `audit/oracle-matcher.js` | `376` (`15.4 KB`) | `L2 [Engine Core]` | `Minor` | **`PASS`** | 零业务/语言/章节字面量、Strict Schema Fail-Closed（仅 `:231` 空尾列索引与 `:322` 无前缀否定为 Minor 优化项）。 |
| `production-orchestrator.js` | `1,697` (`78.8 KB` **巨石**) | `L2 [Engine Core]` | `Critical` | **`BLOCK`** | **`:1597` 引用未定义 `options.domainAuditors` 必崩**；`:50,1447` `getDefaultUserTemplate(lang)` 丢参；`:343,589,592,669-676,730,780,1571` 默认绕过认知门禁与 `__review_meta__` 缺省放行；`:355,429-444` 默认 `includeContentAudit=false` 跳过全量数值/双语指纹校验；`:927` 未传 `unitFormattingRules`；`:93-123,75-79,954-969,995-999` 写死 `ghs`/`°C`/`[A-Z]{2,4}-\d{3,5}`/`MIGRATED_TO_S2`/S2 指针/GHS；`:550-551` 篡改 `err`；`:143-146,196,1442,1548` 吞错或错置 100% PASS。 |
| `universal-mechanical-audit.js` | `1,864` (`90.5 KB` **巨石**) | `L2/L3 Audit` | `Critical` | **`BLOCK`** | `:286,659` 缺基线 Fail-Open 返回 `ok:true`；`:1266-1279` 中文节头自判 `'zh'` 绕过 CJK 泄漏检查；`:1314-1326` 英文停用词+`'s'` 词干+`0.6` 阈值；`:708-709,739-767,909,958,1158,1177,1221,1254,1346,1664-1673` 魔数/强居中/`atLeast`/循环启发式与跳过 `p0`；`:1389` `RED_WARNING` 降级 WARNING；`:1455-1549` 缺 PDF 工具静默跳过空白页门禁；`:1849-1861` L2 内写盘。 |
| `sentence-translator.js` | `97` (`3.4 KB`) | `L2 [Engine Core]` | `Critical` | **`BLOCK`** | `:50` 英文按冒号 `:` 分句；`:82` 非对称 `cn > 1 && en === 1` 特判放过 `cn=3->en=2`、`EN->CN` 截断及带冒号漏译单句；`:43-46` 硬编码 4 个英文缩写。 |
| `audit/four-layer-content-audit.js` | `522` (`23.6 KB`) | `L2/L3 Audit` | `Critical` | **`BLOCK`** | **4 处静默 `catch {}`**（`:14-16,96-98,124-126,141-143`，`:96` 坏 `oracle.json` 清空法定白名单）；`:167-172` 按型号过滤 0 命中退回全目录错审别型号；`:356-361` `APPROVED_FOR_DELIVERY` 优先级高于 `BLOCKED`；`:442,461` 缺 JSON 跳过核查与空泛正则绕过物理证据检查；`:29-32,225` 化工实体正则与文件名猜语种。 |
| `audit/nine-layer-topology-audit.js` | `291` (`14.5 KB`) | `L2/L3 Audit` | `Important` | **`BLOCK`** | **`:12-21` `AUDITED_ROLES` 漏审 `VALUE` 主角色**；`:152,153,149` 硬编码 `19/24/5500/4`；`:155` 跳过 `r0` 与超长行 `cantSplit=true`；`:184` 写死 `{ isOutline: false }`；`:189` 读不存在的 `provenance.fontSize`；`:67-99` 克隆 `inspectPdfRenderingMetrics`。 |
| `annotation-engine.js` | `818` (`27.7 KB`) | `L4 [Interface]` | `Important` | **`BLOCK`** | `:12` 静态导入 L3 `msds-handoff.js`；`:289-290,322-323` 硬编码 `'SimSun'`/`21`；`:525-538` 空会话 Fail-Open 且与 `buildReviewBundle` `rejected` 口径冲突；`:425,452,471-485` 忽略 `recordId`/缺 `'position'` 分支；`:94-99` 克隆 `normalizeAnchorLabel`。 |
| `render-utils.js` | `420` (`24.9 KB`) | `L4 [Interface]` | `Important` | **`BLOCK`** | `:308-314` **在纯渲染中原地篡改 `cell.editable`/`protectedReason`/`kind`**；`:80-91` 克隆 `normalizedSequence`；`:111,133,175-189,246,330` 硬编码 `'页眉/页脚'`、`isSec8Note`、`'24'`、`'175px/110px'`、`'[象形图]'`。 |

---

## 三、存量 / 冻结底座最高优先级缺陷台账（按修复优先级 P0–P3）

### P0 · 活体运行时崩溃 / `ReferenceError` / `NaN` / `TypeError`（6 项）
1. `web/src/universal-editor-primitives.js:478-479`：`applyGlobalTypographyProjection` 触发 `isStructuredMultiColHeader` 后引用未定义变量 `secHeaderToken`（必抛 `ReferenceError`）。
2. `web/src/universal-editor-primitives.js:990-992`：`bindEntityPresetToDocument` 在 `catch (e)` 内部引用未定义 `err`（必抛 `ReferenceError`），且 `:1013,1046` 静默返回 `false`。
3. `web/src/template-topology-recognizer.js:1400`：`Number(sec.tableWidth || 0)` 对对象 `{ w, type }` 强转恒为 `NaN`，使 `electedTableWidthDxa` 长期失效为 `null`。
4. `web/src/ooxml-io.js:2105,2108`：`transferDrawingToCell` 引用未在参数声明的 `overrideImageBytes` / `overrideExt`（必抛 `ReferenceError`）。
5. `web/src/production-orchestrator.js:1597`：`legacy8FormatAudit` 调用引用未定义 `options.domainAuditors`（必抛 `ReferenceError`）；另 `:50,1447` `getDefaultUserTemplate` 定义零参却传入 `lang`。
6. `web/src/pdf-converter.js:337-405,683-699`：Windows `backend === 'com'` 时 `capability.executable === null`，COM 失败降级调用 `convertViaLibreOffice(capability.executable, ...)` 必抛 `TypeError`；`:1118` `!usePyMuPdfFirst` 致默认的 LibreOffice PDF→DOCX 回退分支永久不可达。

### P1 · 静默吞错黑洞、Fail-Open 认知门禁与破坏性逻辑/DOM Bug
- **静默 `catch {}`（共计 16+ 处）**：`context-governor.js:64,106,160,189,609`（5 处）、`four-layer-content-audit.js:14-16,96-98,124-126,141-143`（4 处，含损坏 `legal-invariants-oracle.json` 静默清空法定白名单）、`template-editor.js:135,353,2050,2793`、`recognition-engine.js:224-226`、`template-topology-recognizer.js:170`、`pdf-converter.js:560,1137`。
- **认知门禁与审计 Fail-Open**：
  - `production-orchestrator.js:343,355,429-444,589,592,669-676,730,780,1571`：Stage A/B/6 默认跳过 Context1/2 验证、缺失 `__review_meta__` 不拦未审译文、Stage 6 默认 `includeContentAudit=false` 只查 CAS。
  - `universal-mechanical-audit.js:286,659,1389,1455-1549`：缺基线直接返 `ok:true`、`RED_WARNING` 未消解只报 `WARNING`、本机缺 PDF 工具静默放过空白页门禁；`:1266-1279` 节头含中文即自判 `'zh'` 使英文混入中文节头时彻底自废检测。
  - `four-layer-content-audit.js:167-172,356-361,442,461`：型号未命中时回退目录全量文件错审别型号、`APPROVED_FOR_DELIVERY` 优先级压过 `BLOCKED`、缺机器 JSON 跳过报错检查。
  - `audit-planner.js:108-110`、 `annotation-engine.js:525-538`、`nine-layer-topology-audit.js:12-21`（漏审 `VALUE` 角色）、`sentence-translator.js:50,82`（冒号断句与非对称 `===1` 漏译放行）。
- **破坏性 DOM / 正则逻辑 Bug**：`ooxml-io.js:574-612,1582,2383`（只读 `loadDocx()` 篡改加粗与全篇 `<w:numPr>`）、`:1955-1981`（压低短标题字号）；`template-editor.js:1183`（`.includes('en')` 误判 `'document'`/`'generic'`）、`:2284-2289`（误删 `vMerge` 空 `tcs[0]` 致列左移）、`:1888 vs 2828`（`<w:tabs>` 规范自相矛盾）；`pdf-converter.js:603,609,611-618`（跨全篇负向预查损坏 XML、`pCount>=10` 启发式、`tcW=4500` 超表宽、`L989` 吞并表后正文）。

### P2 · L2 业务/模板硬编码、封印漂白、DB 直连与启发式替代 L1
- **L2→L1 DB 隐蔽直连**：`template-editor.js:21` 动态 `await import('./user-config-db.js')`（规避静态 lint）；`annotation-engine.js:12` 静态导入 `msds-handoff.js`。
- **封印漂白 & 模板/行业硬编码**：`universal-editor-primitives.js:612,616,916-932,1252`；`template-editor.js:190-342,1134-1159,1493,1986-2017,3031,3131-3140`；`ooxml-io.js:294,865-971,1017-1477,2475-2670,3220-3297`；`pdf-converter.js:762-998`；`topology-matcher.js:103-116,198,231-253`；`topology-classification-schema.js:19-58,93,286,417`；`audit-planner.js:12,31,77,97,101`；`production-orchestrator.js:75-123,954-999`；`source-language-primitives.js:45-48,208-224`。
- **L2/L4 隐式入参突变**：`render-utils.js:308-314`（改 `cell`）、`production-orchestrator.js:550-551`（改 `err`）、`template-editor.js:895,1124,1465`（挂 `_runtimeOutlineRendered`）、`universal-editor-primitives.js:987,1027`（改 `cell.editable`）、`context-universal-governor.js:2347-2358`（改 `unit.items`）、`context-governor.js:1891`（挂 `_consumedByPrev`）。

### P3 · `9` 个 `>50 KB` 巨石模块与核心 SSOT 分裂清单
- **`>50 KB` 巨石矩阵（按字节降序，违反 [`AGENTS.md`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/AGENTS.md) §4）**：
  1. `template-editor.js` (`149,491 B` / `3,300` 行，单函数 `applyTopologyTypographyLock` 占 `965` 行)
  2. `ooxml-io.js` (`141,274 B` / `3,310` 行)
  3. `context-governor.js` (`131,820 B` / `2,638` 行)
  4. `context-universal-governor.js` (`101,053 B` / `2,392` 行)
  5. `universal-mechanical-audit.js` (`90,453 B` / `1,864` 行)
  6. `production-orchestrator.js` (`78,799 B` / `1,697` 行)
  7. `universal-editor-primitives.js` (`73,419 B` / `1,487` 行)
  8. `template-topology-recognizer.js` (`69,820 B` / `1,505` 行)
  9. `pdf-converter.js` (`52,284 B` / `1,236` 行)
- **典型 SSOT 分裂双轨**：`applyTopologyTypographyLock` vs `applyGlobalTypographyProjection`、`renderFullWidthRow` vs `renderUniversalFullWidthRow`、`detectTemplateProfile` vs `template-topology-recognizer.js`、`recognition-engine.js` 4 函数 vs `msds-source-semantic-adapter.js`、`writeCellValue:2283` vs `template-editor:2676` (`<60 && >450`)、`inspectPdfRenderingMetrics` 双份、`splitLabelSequence` vs `normalizedSequence`、`normalizeAnchorLabel` vs `normalizeSlotLabel`、`0.42+0.25` vs `computeSafeSeqTabStopDxa`、`sanitizeDegreeAndPunctuation` L2/L3 别名。

---

## 四、非 MSDS 异构盲测与典型双向反例摘要

1. **增量层盲测 (`L2 git diff == 0`, 实测 PASS)**：通过 `Test [20]` 与独立 Node 探针验证了盲态 **`ja`（日本暖通 `12L/min @ 25 ° C` → `12 L/min @ 25℃`、`auditContext2` 0 告警）**、**`de`（德国计量 `2.1Überblick` / `85℃` → `2.1 Überblick` / `85 °C`）**、**`fr`（法文 `2.1Résumé 5bar à 25,5degC` → `2.1 Résumé 5 bar à 25,5 °C`）**。
2. **存量冻结底座跨领域盲测证伪（L2 `git diff == 0` 下多维击穿）**：
   - **日文医疗器械说明书 (`ifu_device_JA.docx`)**：`topology-matcher.js:198,253` 因 `lang !== 'zh' && CJK` 静默跳过全部日文汉字表头/标签；`audit-planner.js:77` 因不含 `'msds_'` 报错/跳过门禁；`four-layer-content-audit.js:225,268` 将日文 Kanji 误判 `cjkLeakageRisk`。
   - **ISO 17025 英文实验室校准报告 (`Calibration_Report_EN.docx`)**：`ooxml-io.js:294,1143,1960` 将签名图写成 `'[象形图]'`、页眉注入 `'MATERIAL SAFETY DATA SHEET'`、18pt 短标题被压为 12pt、`loadDocx()` 清空 `<w:numPr>`；`template-editor.js:3031` 将 `'M3 bolt'` 错改为 `'M³ bolt'`。
   - **电子 BOM (`CAP-X7R-0402`) / 采购合同 PDF**：`production-orchestrator.js:75-123` 截断型号前缀并强注 `ghs`；`pdf-converter.js:776,989` 把物料码 `1000-01-2` 误当 CAS 拆 3 列并吞并表后正文；`template-editor.js:1183,2284` 将 `'Contract_Document_CN'` 判为英文并误删 3 列 `vMerge` 空占格导致右列错位。
3. **高危双向 FP / FN 实证样例**：
   - `topology-classification-schema.js:93` (`sz <= 20`)：9pt `Times New Roman` 误判无衬线 (FP)，12pt `Arial` 漏判为衬线致序号撞栏 (FN)。
   - `sentence-translator.js:50,82`：`"灭火时：禁止使用直流水。穿戴呼吸器。"` 误删译成 `"Firefighting: Do not use water jet."` 后，因 `:` 被拆成 2 段导致 `enSentences.length === 2` 逃逸拦截 (FN)。
   - `universal-mechanical-audit.js:1314-1326`：`11.1 Acute toxicity (oral)` 错填入 `11.3 Acute toxicity (inhalation)` 槽位时，词重叠 `2/3 = 0.667 >= 0.6` 直接放行错位 (FN)；`Boiling point / boiling range` vs `Boiling range` (`0.5 < 0.6`) 反被误报 (FP)。

---

## 五、后续 Gate 1 存量 L2 加固专项建议路线图

为严守高内聚、低耦合与不跨单次变更过度扩散原则，建议后续分 4 个独立 OpenSpec 专项分批清偿 Track 2 债务：

1. **Batch 1 · 紧急运行时防崩溃与 Fail-Closed 加固**：优先修复 6 处 P0 `ReferenceError`/`NaN`/`TypeError`、清除 `four-layer-content-audit.js` / `context-governor.js` / `recognition-engine.js` 等静默 `catch {}`，并将 `production-orchestrator.js` 默认认知门禁、`includeContentAudit`、`audit-planner.js` 与 `sentence-translator.js` 对称拦截改为 Fail-Closed；同步补全 `production-orchestrator.js:927` `unitFormattingRules` 透传与 `nine-layer-topology-audit.js` `VALUE` 角色。
2. **Batch 2 · `pdf-converter.js` & `ooxml-io.js` 读/写/ACL 解耦**：将 `pdf-converter.js` (`L729-1236`) 拆为独立 L3 ACL 模块并修复 `normalizeDocxForLibreOfficePdf`；停止 `ooxml-io.js` `loadDocx()` DOM 篡改，剥离页眉页脚预设与 Section 9 硬编码，下线 `renderFullWidthRow` 与 `suppressOversizedRowHeights`。
3. **Batch 3 · `template-editor.js` / `universal-editor-primitives.js` / 拓扑内核合流拆层**：移除 `template-editor.js:21` 动态 DB 导入与 `:3131` `'4984'` 特判，废弃 `detectTemplateProfile`，将 `applyTopologyTypographyLock` 与 `applyGlobalTypographyProjection` 合并拆层并对齐 `<w:tabs>` 规范；消除 `sz<=20`、`MIGRATED_TO_S2`、`OEL_ROW`/`COMPONENT_ROW` 与封印内业务词。
4. **Batch 4 · 机械审计与前端界面彻底 L1 化**：拆解 `universal-mechanical-audit.js` (`90.5 KB`) 与 `context-universal-governor.js` (`101.1 KB`)，彻底用 `EffectiveTopology`+`L1` 策略替代魔数/停用词/CJK 猜测；解除 `annotation-engine.js` 对 `msds-handoff.js` 静态耦合及 `render-utils.js` 入参原地突变。

---

## 六、`2026-12-09` Batch 1–4 存量/冻结底座全面清偿终局报告（`2026-12-09-l2-full-ortho-hardening`）

### 6.1 `Batch 1–4` 全量重构与增量复审裁决

| 阶段 / 范围 | 核心重构与治理举措 | 独立 `pro` `/ortho-audit` 裁决 | 静态 & 尺寸门禁实测 `[Measured]` |
| :--- | :--- | :---: | :--- |
| **Batch 1** (`[ISSUE-01..11,15]`) | 修复 6 处 P0 运行时崩溃/`NaN`/`TypeError`；清零 16+ 处静默 `catch {}`；`orchestrator` / `audit-planner` / `universal-mechanical-audit` / `four-layer-content-audit` / `nine-layer-topology-audit` 改为严格 Fail-Closed；`sentence-translator.js` 去除冒号断句与非对称漏译放行。 | **`APPROVED`** (`b79d731d`) | `lint_code_invariants.mjs` 0 违规；`test_batch1_failclosed_and_resilience.mjs` 全绿 |
| **Batch 2** (`[ISSUE-12,14,17,19]`) | 剥离只读 `loadDocx()` DOM 篡改（`<w:b/>` / `<w:numPr>`），退役 `suppressOversizedRowHeights` 至 `legacy/docx-compat-helpers.js`；抽离 L3 `web/src/source-doc-normalizer.js` 并清理 `pdf-converter.js` `pCount>=10` / `vAlign` / 全篇负向预查。 | **`APPROVED`** (`3934844c`) | `test_batch2_ooxml_and_pdf_isolation.mjs`（含 ISO 17025 & BOM 盲测）全绿 |
| **Batch 3** (`[ISSUE-13,14,16..18,21]`) | 删除 `template-editor.js:21` 动态 `import('./user-config-db.js')`（全量 L4 显式注册 IoC Provider）；清除 `detectTemplateProfile`、`4984`、封印内硬编码与 `sz<=20` 等表面启发式；修复 3 列 `w:vMerge` 删格错位与 `<w:tabs>` 内部冲突。 | **`APPROVED`** (`2e43ffb9`) | `test_batch3_ortho_blind_domains.mjs`（日文医疗 IFU & ISO 9001）全绿 |
| **Batch 4** (`[ISSUE-16,18,20..22]`) | 全量 `9` 个 `>50 KB` 巨石模块拆层为 `web/src/{ooxml,editor,topology,governance,orchestrator,audit}/` 内聚子模块（非豁免 L2 全量 `<= 51,200 B`）；`lint_code_invariants.mjs` 递归扫描全目录。 | **`APPROVED`** (`dd5d94bc`) | `test_batch4_l2_ortho_purification.mjs` 全绿 |
| **Task 5.1 Delta & 终审复审** | 根治首轮增量审计 (`3bd2f9b5` & `6ab56e8d` Round 1) 检出的 6+3 项阻断：`ooxml/docx-parser.js` 移出 CAS 正则与文本启发式；`sentence-translator.js` L0 `\p{STerm}` + L1 `delimitersByLocale`；`governance/content-role-policy.js` `\p{N}%$` + L1 `noTerminalPunctuationPatterns` / `prosePeriodClosingByLocale`；`context2-assembler.js` 严格精确 `contentPolicyReviews` 结转与零坏脚本复活；`user-config-db.js` 补全 `localSlotPolicy` (`localNameAnchorPattern`) / `DEFAULT_LANGUAGE_CHANNEL_ALIASES` / `scriptConstraints` / `languageFieldSuffixes` 并在 `stage-b-runner.js` 深度合并；`structured-context-rows.js` 三处接线 `ooxmlDomainRules.multiColRoleClassifier` 并收窄百分比值匹配避免 `% (w/w)` 表头误杀；`context2-row-restructure.js` 统一 `canonicalizeLocaleCode`、`isDualEnCnMode` 通道反查、section-scoped `verifyFactFingerprints` 及 `hasMigratedOut` 跨节迁移核销。 | **`VERDICT: APPROVED`** (`6ab56e8d` Round 2) | **最大非豁免 L2 文件**：`context2-row-restructure.js` = `50,377 B` (`<= 51,200 B`)；全部其余 14 个审计子模块 `8,839 B–42,117 B`；`lint_code_invariants.mjs` = `0` 违规；`PROBE_A_PASSED` & `PROBE_B_PASSED` |

### 6.2 闭环验证与受保护基线核销

- **全量回归与静态门禁**：`npm run lint`、`check-universal-portability.mjs`、`check-anti-hardcoding.mjs --check-cohesion-coupling`、`npm run build`、`npm run test:regression`、`test_batch1..4`、`test_zero_hardcoding_e2e.mjs`、`test_kit_unified_workflow.mjs`、`test_kit_runner_ioc_and_batch.mjs` 全部退出码 `0`（宿主机因无 `poppler-utils` 按设计跳过 `test_pdf_export_fidelity.mjs`）。
- **4 大定稿标杆 Stage A→B 双语全链实测**：`PA-3395`、`PA-4821A`、`PA-4300F`、`PA-4902` 在临时隔离目录执行 Stage A → 审校 `Context 2` → Stage B (`docx + pdf`, `preset_guanzhi_cn + preset_guanzhi_en`) 全部通过：Stage 06 `errorCount = 0`、`lint_source_grounding.mjs` `0` 违规、`auditPdfDeliverables` `auditOk: true`。
- **Kit & Docker 生产环境同期更新**：`output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`（`16` 文件 / `253,986 B` / SHA-256 `ac8f3b89486a2c01`，解包逐文件 `16/16` SHA-256 与 `体系交接文档` 及 `标准化流程` 目录完全一致）；`docker compose up -d --build` 重建启动成功，`GET /api/version` 返回 HTTP `200`（`version: "5.0.0"`, `status: "ok"`）。
- **受保护基线原样留存**：`web/public/templates/正式模板_MSDS_CN_冠志(1).docx`（`503,635 B`）、`正式模板_MSDS_EN_冠志(1).docx`（`519,944 B`）与 `web/data/msds_repo.db`（`106,496 B`）逐字节未修改。

### 6.3 《问题清单逐项审计对照确认表》（`ISSUE-01..ISSUE-22` 1:1 双向核销矩阵）

| 问题 ID | 改动锚点（Physical File Anchor） | 核销状态 & 实测证据 `[Measured]` |
| :--- | :--- | :--- |
| `[ISSUE-01]` | [`editor/typography-projector.js#L822`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/editor/typography-projector.js#L822) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` + `npm run test:regression` Exit Code 0 / PASS |
| `[ISSUE-02]` | [`editor/preset-binder.js#L9`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/editor/preset-binder.js#L9) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` Exit Code 0 / PASS |
| `[ISSUE-03]` | [`topology/layout-profile-extractor.js#L544`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/topology/layout-profile-extractor.js#L544) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` + `test_batch4_l2_ortho_purification.mjs` Exit Code 0 / PASS |
| `[ISSUE-04]` | [`ooxml/media-transfer.js#L63`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/ooxml/media-transfer.js#L63) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` Exit Code 0 / PASS |
| `[ISSUE-05]` | [`audit/four-layer-content-audit.js#L341`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/audit/four-layer-content-audit.js#L341) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` Exit Code 0 / PASS |
| `[ISSUE-06]` | [`orchestrator/stage-gates.js#L24`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/orchestrator/stage-gates.js#L24) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` + `user-config-db.js#L936` Exit Code 0 / PASS |
| `[ISSUE-07]` | [`pdf-converter.js#L451`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/pdf-converter.js#L451) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` Exit Code 0 / PASS |
| `[ISSUE-08]` | [`audit/four-layer-content-audit.js#L79`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/audit/four-layer-content-audit.js#L79) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` + `npm run lint` Exit Code 0 / PASS |
| `[ISSUE-09]` | [`audit-planner.js#L68`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/audit-planner.js#L68) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` + `test_batch4_l2_ortho_purification.mjs` Exit Code 0 / PASS |
| `[ISSUE-10]` | [`sentence-translator.js#L103`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/sentence-translator.js#L103) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` Exit Code 0 / PASS |
| `[ISSUE-11]` | [`audit/nine-layer-topology-audit.js#L72`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/audit/nine-layer-topology-audit.js#L72) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` Exit Code 0 / PASS |
| `[ISSUE-12]` | [`ooxml/docx-parser.js#L286`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/ooxml/docx-parser.js#L286) | `[x]` RESOLVED；`[Measured]` `test_batch2_ooxml_and_pdf_isolation.mjs` + `legacy/docx-compat-helpers.js#L14` Exit Code 0 / PASS |
| `[ISSUE-13]` | [`editor/table-reshape.js#L170`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/editor/table-reshape.js#L170) | `[x]` RESOLVED；`[Measured]` `test_batch3_ortho_blind_domains.mjs` + `test_zero_hardcoding_e2e.mjs` Exit Code 0 / PASS |
| `[ISSUE-14]` | [`editor/typography-projector.js#L822`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/editor/typography-projector.js#L822) | `[x]` RESOLVED；`[Measured]` `test_batch2_ooxml_and_pdf_isolation.mjs` + `test_batch3_ortho_blind_domains.mjs` Exit Code 0 / PASS |
| `[ISSUE-15]` | [`orchestrator/context2-assembler.js#L323`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/orchestrator/context2-assembler.js#L323) | `[x]` RESOLVED；`[Measured]` `test_batch1_failclosed_and_resilience.mjs` + `context2-row-restructure.js#L584` Exit Code 0 / PASS |
| `[ISSUE-16]` | [`editor/template-registry.js#L19`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/editor/template-registry.js#L19) | `[x]` RESOLVED；`[Measured]` `test_batch4_l2_ortho_purification.mjs` + `annotation-engine.js#L13` Exit Code 0 / PASS |
| `[ISSUE-17]` | [`editor/editor-pipeline.js#L239`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/editor/editor-pipeline.js#L239) | `[x]` RESOLVED；`[Measured]` `test_batch2_ooxml_and_pdf_isolation.mjs` + `test_batch3_ortho_blind_domains.mjs` Exit Code 0 / PASS |
| `[ISSUE-18]` | [`governance/content-role-policy.js#L85`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/governance/content-role-policy.js#L85) | `[x]` RESOLVED；`[Measured]` `test_batch4_l2_ortho_purification.mjs` + `audit/layout-health-audit.js#L95` Exit Code 0 / PASS |
| `[ISSUE-19]` | [`source-doc-normalizer.js#L1`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/source-doc-normalizer.js#L1) | `[x]` RESOLVED；`[Measured]` `test_batch2_ooxml_and_pdf_isolation.mjs` Exit Code 0 / PASS |
| `[ISSUE-20]` | [`render-utils.js#L318`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/render-utils.js#L318) | `[x]` RESOLVED；`[Measured]` `test_batch4_l2_ortho_purification.mjs` + `governance/structured-context-builder.js#L40` Exit Code 0 / PASS |
| `[ISSUE-21]` | [`render-utils.js#L83`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/render-utils.js#L83) | `[x]` RESOLVED；`[Measured]` `test_batch4_l2_ortho_purification.mjs` + `annotation-engine.js#L107` Exit Code 0 / PASS |
| `[ISSUE-22]` | [`context2-row-restructure.js#L584`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/context2-row-restructure.js#L584) | `[x]` RESOLVED；`[Measured]` `test_batch4_l2_ortho_purification.mjs` (`50,377 B <= 51,200 B`) + `npm run lint` Exit Code 0 / PASS |
