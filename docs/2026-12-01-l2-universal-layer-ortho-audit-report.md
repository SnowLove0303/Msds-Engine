# MSDS-Engine L2 通用层全量 OrthoAudit 深度审计报告

> **审计日期**：2026-12-01  
> **审计模式**：`full-chain`（全量 16 个 L2 通用层模块逐行认知审计）  
> **基准快照**：`HEAD = 0b4c86ce1c78667540d7b404939a81c1c211d473`（工作区干净）  
> **审计标尺**：`OrthoAudit` 七类硬编码靶标 × 六元分层 × Class A–D × Q1–Q5 语义深审  
> **最终准出裁决**：❌ **`REJECTED`**（`7` 个模块存在 `Critical/Important` 级历史硬编码、依赖倒置或静默吞错残留；`7` 个模块完全纯净；`2` 个模块仅存体量/白名单级提示）

---

## 一、16 个 L2 通用层模块全量审计总览表（Q1–Q5）

| 序号 | 模块文件 | 行数 / 体量 | 六元层级 | Q1 剥离测试 | Q2/Q3 硬编码与非通用 `if` | Q4 静默吞错 | Q5 依赖/SSOT | 严重度 | 裁决 |
| :---: | :--- | :---: | :--- | :---: | :--- | :---: | :---: | :---: | :---: |
| 1 | `recognition-engine.js` | 694 / 26.3 KB | `[Engine Core]` | ✅ 通过 | 0 业务词、0 章节分支 | 0 | 0 | — | ✅ `PASS` |
| 2 | `topology-classification-schema.js` | 332 / 16.7 KB | `[Engine Core]` | ✅ 通过 | 0 业务词、0 章节分支 | 0 | 0 | — | ✅ `PASS` |
| 3 | `topology-plugin-slot.js` | 153 / 5.3 KB | `[Engine Core]` | ✅ 通过 | 0 业务词、0 章节分支 | 0 | 0 | — | ✅ `PASS` |
| 4 | `topology-matcher.js` | 667 / 32.7 KB | `[Engine Core]` | ✅ 通过 | 0 章节分支（仅 `L15-16` 通用错字归一 `阀值/其它`） | 0 | 0 | — | ✅ `PASS` |
| 5 | `sentence-translator.js` | 98 / 3.4 KB | `[Engine Core]` | ✅ 通过 | 0 业务词、0 章节分支 | 0 | 0 | — | ✅ `PASS` |
| 6 | `template-topology-recognizer.js` | 1475 / 66.6 KB | `[Engine Core]` | ✅ 通过 | 0 业务词、0 章节分支 | 0 | 0（体量 >50KB） | `Minor` | ✅ `PASS`（巨石拆分建议） |
| 7 | `context-universal-governor.js` | 1466 / 56.2 KB | `[Engine Core]` | ✅ 通过 | 0 章节分支（`L396/606` 为空值防幻觉正则） | 0 | 0（体量 >50KB） | `Minor` | ✅ `PASS`（巨石拆分建议） |
| 8 | `pdf-converter.js` | 694 / 25.0 KB | `[Engine Core]` | ✅ 通过 | `L132-135` 为 LibreOffice 探测路径（Category ④ OS 探测） | `L487-488` COM 释放 `catch {}` | 0 | `Minor` | ⚠️ `PASS`（建议记录 COM 清理日志） |
| 9 | `production-orchestrator.js` | 1112 / 48.6 KB | `[Orchestrator]` | ✅ 通过 | 0 业务词、0 章节分支 | 0 | `L9` 直接 `import user-config-db.js` | `Minor` | ⚠️ 建议改为注入 Repository 接口 |
| 10 | `universal-editor-primitives.js` | 1342 / 64.3 KB | `[Engine Core]` | ❌ 局部失守 | `L1008-1016` 写死 `供应商名称/地址/应急电话/传真` | `L1060` 空 `catch (e) {}` | 体量 64.3 KB | `Important` | ❌ `BLOCK` |
| 11 | `msds-source-semantic-adapter.js` | 1945 / 78.7 KB | `[ACL]` | ❌ 失守 | `L318,794,811,890,991,1031,1849` 写死 `1..16` 节；`L267-273` 章节词典；`L918` `currentSecNum === 2`；130 处中文正则 | `L41` `catch { return false }` | 体量 78.7 KB | `Critical` | ❌ `BLOCK` |
| 12 | `template-editor.js` | 2845 / 123.2 KB | `[Engine Core]` | ❌ 局部失守 | `L1292` `isSection2`；`L948,968,1021,1815` 中文正则 | `L1872,2456` `catch { return false }` | `L6, L51` 直接 `import user-config-db.js`（IoC 违例）；123.2 KB | `Critical` | ❌ `BLOCK` |
| 13 | `context-governor.js` | 2043 / 97.8 KB | `[Engine Core]` / `[ACL]` | ❌ 严重失守 | `L742/981/1057/1320/1336/1383/1460/1532/1543` 写死 `s===1/2/3/8/11/13/15`；48 处中文正则；`L1164..1621` 写死 `420/560` | `L706` `catch { return false }` | 体量 97.8 KB | `Critical` | ❌ `BLOCK` |
| 14 | `ooxml-io.js` | 3362 / 145.1 KB | `[Engine Core]` | ❌ 严重失守 | `L2604..2913` 写死 `isSection2/isSection11`；`L2913-2963` 毒理/成分词表；`L894` `PEA-4139`；`L2102,2367,2604,2711` 魔数 dxa | 0 | 体量 145.1 KB | `Critical` | ❌ `BLOCK` |
| 15 | `mcp-server.js` | 936 / 36.1 KB | `[Interface]` | ❌ 失守 | `L128..820` 写死 `CN_Guanzhi`/`guanzhi`/`guocai`；`L574` `1..16`；`L599,601,610` `s===2/3/11` | `L706` `catch (_) {}` | — | `Critical` | ❌ `BLOCK` |
| 16 | `audit-planner.js` | 165 / 6.2 KB | `[Engine Core]` / `[L3]` | ❌ 严重失守 | `L24-31,152-153` 写死 `冠志`/`国彩` 固定 8 格式文件名；`L47` `widthDxa: '9795'` | 0 | — | `Critical` | ❌ `BLOCK` |

---

## 二、`if` 非通用性判断逐条审计表（Q3 专项，精确行号锚点）

| 位置 (`file:line`) | 条件 / 硬编码表达式 | 靶标分类 | 通用性三问判定（不变量 / 去样本 / 可替代） | 裁决 & 重构方案 |
| :--- | :--- | :--- | :--- | :--- |
| `ooxml-io.js:2604` | `options.isSection2 ? 9795 : 9781` | 编号锚定 + 魔数 dxa | 否 / 否 / 可由 `EffectiveTopology.geometryProfile.standardTableWidthDxa` 替代 | `NON_UNIVERSAL_IF_BRANCH_BLOCKED` |
| `ooxml-io.js:2634, 2663` | `if (options.isSection2)` / `record.sectionNumber === 2 \|\| /^(?:2\.\s*\|危险性概述)/` | 显式字面量 + 编号锚定 | 否 / 否 / 可由目标模板 `tblBorders` 与 `tcMar` 替代 | `NON_UNIVERSAL_IF_BRANCH_BLOCKED` |
| `ooxml-io.js:2711-2712` | `options.isEnglish ? '317' : '480'` / `'677' : '840'` | 魔数 dxa 兜底 | 否 / 否 / 应消费 `EffectiveTopology.typographyProfile` | `NON_UNIVERSAL_IF_BRANCH_BLOCKED` |
| `ooxml-io.js:2764, 2913-2963` | `if (options.isSection11)` + `水溶性羟基聚丙烯酸酯\|乙二醇丁醚` + `经皮（鼠）LD50` | 数据内嵌硬编码（Data-in-Engine） | 否 / 否 / 应全量切换至 `renderUniversalFullWidthRow` + L1 映射 | `DATA_IN_ENGINE_BLOCKED` |
| `ooxml-io.js:894` | `if (m && !/^(?:PEA-4139\|示例型号)$/i.test(m))` | 样本型号硬编码 | 否 / 否 / 应移除具体样本型号 `PEA-4139` | `NON_UNIVERSAL_IF_BRANCH_BLOCKED` |
| `context-governor.js:742, 981, 1057` | `if (s === 2)` / `else if (s === 3)` / `else if (s === 11)` | 编号锚定分支 | 否 / 否 / 应由 `layoutType` / `Domain Pack` 能力声明驱动 | `NON_UNIVERSAL_IF_BRANCH_BLOCKED` |
| `context-governor.js:1320, 1336, 1383` | `s === 8 && /工作场所.*控制参数/` / `s === 8 && /^((?:氟化橡胶\|丁基橡胶\|丁腈橡胶)...)/` | 编号锚定 + 业务词表 | 否 / 否 / 应迁移至 L1 `sourceAdapterRules` | `NON_UNIVERSAL_IF_BRANCH_BLOCKED` |
| `context-governor.js:1460, 1532, 1543` | `s !== 8 && s !== 13 && s !== 15` / `s === 1 && /中文名称/` | 编号锚定 + 业务词表 | 否 / 否 / 应迁移至 L1 `Domain Pack` | `NON_UNIVERSAL_IF_BRANCH_BLOCKED` |
| `context-governor.js:1164..1621` | `indentDxa: 420` / `ruler: '420/560 dxa'` | 魔数 dxa | 否 / 否 / 应由 `EffectiveTopology.typographyProfile.tabStops` 注入 | `CONTEXT_FITTING_HACK_BLOCKED` |
| `msds-source-semantic-adapter.js:318..1849` | `for (let s = 1; s <= 16; s++)` / `secNum > 16` | 固定 16 节假设（违背 `REQ-010`） | 否 / 否 / 应动态遍历 `secRawRowsMap.keys()` 或 `topology.sectionsCount` | `NON_UNIVERSAL_IF_BRANCH_BLOCKED` |
| `msds-source-semantic-adapter.js:918` | `if (currentSecNum === 2 && ... && structMeta.type === FULL_WIDTH)` | 伪能力驱动 + 编号兜底 | 否 / 否 / 去掉 `currentSecNum === 2` | `NON_UNIVERSAL_IF_BRANCH_BLOCKED` |
| `template-editor.js:6, 51` | `import ... from './user-config-db.js'` | IoC 依赖倒置 | 违背 L2 零 DB 直连铁律 | `DEPENDENCY_INVERSION_VIOLATION_BLOCKED` |
| `universal-editor-primitives.js:1008-1016` | `if (/供应商名称\|Company name.../)` ~ `传真\|Fax` | 业务字段硬编码 | 否 / 否 / 应读取 L1 `preset.sectionSlots` 映射 | `DATA_IN_ENGINE_BLOCKED` |
| `universal-editor-primitives.js:1060` | `} catch (e) {}` | 静默吞错黑洞 | 隐藏模板日期替换异常 | `SILENT_CATCH_SWALLOW_BLOCKED` |
| `mcp-server.js:466, 599, 601, 610` | `args.templateKey \|\| 'CN_Guanzhi'` / `s === 2` / `s === 3` / `s === 11` | 品牌预设与章节硬编码 | 否 / 否 / 默认模板查 L1，动作建议按 `layoutType` 判定 | `NON_UNIVERSAL_IF_BRANCH_BLOCKED` |
| `audit-planner.js:24-31, 47` | `${model} msds_CN 冠志.docx` / `国彩` / `widthDxa: '9795'` | 固定 8 格式 + 品牌名 + 魔数 | 否 / 否 / 消费 L1 `user_naming_patterns` + `EffectiveTopology` | `DATA_IN_ENGINE_BLOCKED` |

---

## 三、静态门禁盲区对比（为何 `npm run lint` 绿灯但 `OrthoAudit` 阻断）
- `web/scripts/lint_blocklist.json` 当前仅对 `recognition-engine.js`、`template-topology-recognizer.js`、`production-orchestrator.js`、`context-universal-governor.js`、`context-governor.js` 等配置了局部正则规则，**未覆盖 `ooxml-io.js`、`audit-planner.js`、`mcp-server.js`、`universal-editor-primitives.js`**，也未检测 `L2 -> user-config-db.js` 的依赖倒置与空 `catch {}`。
- 因此 `npm run lint` 虽退出码 `0`，但人工认知深审仍必须判定 **`REJECTED`**。

---

## 四、后续基线清零整改优先级建议
1. **P0（消除业务词表与章节分支）**：清理 `ooxml-io.js:2597-2975`（`renderFullWidthRow`）、`audit-planner.js` 与 `mcp-server.js` 中的品牌/8格式/章节特判；将 `msds-source-semantic-adapter.js` 与 `context-governor.js` 的 `1..16` 与 `s === X` 迁移至 L1 `Domain Pack`。
2. **P1（依赖倒置与静默吞错治理）**：剥离 `template-editor.js` 对 `user-config-db.js` 的直接 `import`（改为由 `production-orchestrator.js` 注入）；消除 `universal-editor-primitives.js:1060` 等空 `catch {}`。
3. **P2（巨石拆分与 L2 Lint 扩容）**：拆分 >100 KB 的巨石模块（`ooxml-io.js` 145 KB、`template-editor.js` 123 KB、`context-governor.js` 98 KB），并将 `ooxml-io.js`、`audit-planner.js`、`mcp-server.js` 纳入 `lint_blocklist.json`。
