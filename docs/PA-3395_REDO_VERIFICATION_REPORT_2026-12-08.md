# PA-3395 全链路重做、通用引擎闭环与归档验证报告（2026-12-08）

> **状态**：`APPROVED_FOR_DELIVERY` & `ARCHIVE_EN_ONLY_VERIFIED_OK`  
> **基准分支 / 快照**：`msds-engine-v3.0`（`dc4472d` 合流后追加 L1 分散体术语升级 + OpenSpec 全仓清零 + `PA-3395` EN 重产覆盖闭环）  
> **源文档**：[PA-3395 msds_CN 冠志.docx](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/算法训练材料/源文件材料/02-3%20水性羟基丙烯酸二级分散体%20PA/PA-3395/PA-3395%20msds_CN%20冠志.docx)（31,444 B，无 `PA-3395 msds_EN` 原稿；“保持原文原貌”基线 + 已确认 `[OBSERVATION-A]`/`[OBSERVATION-C]` 微调）

---

## 1. 通用级引擎与审计阻断修复闭环（`[ISSUE-37]` ~ `[ISSUE-42]`）

本次重做过程严格遵循 `MSDS_Agent_Issues_And_Mistakes_Log` 与 `Ps-openspec` 双门禁闭环，全部修复均完成 L1/L2 正交分层落地并通过独立 `pro` 模型 `/ortho-audit` 复审 `APPROVED`：

1. **`[ISSUE-37]`~`[ISSUE-39]`（2026-12-08-universal-grid-outline-isolation-and-grounding-parity）**：
   - 将 `msds_s2_outline_sanitize_and_normalize` 限定于 Section 2（`allowedSections: [2]`, `excludeMultiCol: true`, `maxCellCount: 2`），防止 Section 3 因聚合物附注含 `GHS` 文本被误压扁为单列通栏。
   - 从 `production-orchestrator.js` 抽离 `shouldAllowRowRestructureOverride` 至 `context2-row-restructure.js`，放行显式 `unifiedNodes` 表格重排；修复 `context-governor.js` `emitBucket` 父级题头去重与 `lint_source_grounding.mjs` 等价单位符号归一化（`℃`/`°C`、`mPa·s`/`mPa.s`、`g/cm³`/`g/cm3`）。
2. **`[ISSUE-40]` & `[ISSUE-41]`（2026-12-08-s3-sequence-preservation-and-s2-grounding-parity）**：
   - **`[ISSUE-41]` S3 序号双语保全**：在 `topology-classification-schema.js` 注册 `MIGRATED_TO_S2` 并于 `production-orchestrator.js`、`context2-row-restructure.js` 与 `topology-matcher.js` 中序列化/回补 `item.seq`；彻底消除当 Section 3 下方注释迁移至 Section 2 时导致 `3.1\t`/`3.2\t` 序号在中文或英文交付物中丢失或崩塌的缺陷。
   - **`[ISSUE-40]` S2 双向源头对账扩展**：在 `web/scripts/lint_source_grounding.mjs` 抽离 `auditNonHazS2SourceGrounding`，对称校验非危品与含迁移附注产品的 H/EUH 声明、产品级分类声明及按行锚定的警示文本，消除阈值百分比（`2.0%` 等）假阳性并封堵漏检 H 码通道。
3. **`[ISSUE-42]`（2026-12-08-audit-oracle-contextual-matching）**：
   - **根因**：`web/src/audit/legal-invariants-oracle.json` 中 `INV-CAS-EC1848-01` 将裸 CAS/品名字符串直接填入 `forbiddenAccusations`，且旧版 `lint_audit_false_positives.mjs` / `run_master_msds_audit.mjs` 执行无语境区分的子串 `.includes()`，致使真实包含丙二醇丁醚（`5131-66-8`）的 `PA-3395_content_audit_report.md` 在 `--verifyAuditReports` 时遭到误杀阻断。
   - **通用修复**：新增 L2 SSOT 原语模块 `web/src/audit/oracle-matcher.js`（零业务字面量）与 L1 声明式 `lintPolicy` + `forbiddenAccusationRules`；实现 Markdown 肯定表行分类、`negationPrefixes` 动态回溯（拒绝 `-0 `/`.0 ` 数值后缀伪否定）、ASCII 词边界（支持 `ISO-9001` 与 `5131-66-8` 连字符标识符）及 Fail-Closed 前置 Schema 校验；保证无条件 `forbiddenAccusations` 永不被 `PASS` 行豁免，仅对 `requireDefectContext: true` 的配对共现规则执行语境门槛；将 `web/src/audit/*.js` 纳入 `lint_code_invariants.mjs` 守卫并新增多域异构盲换测试 `web/tests/test_audit_oracle_matching.mjs`。
   - **独立 `/ortho-audit` 结论**：`OrthoAudit Reviewer A-v2`（`pro` 模型）第二轮复审给出 **`APPROVED`**（全量 70 份历史/当前 `*_audit_report.md` 扫描 `0` 误杀，13 项对抗注入拦截 `13/13`，6 项洁净否定/边界放行 `6/6`）。

---

## 2. 运行时同步与全量回归证据

| 验证项 | 实测命令 / 目标 | 实测结果 |
| :--- | :--- | :--- |
| **全量回归与代码门禁** | `npm run test:regression --prefix web` | **Exit `0`**（`lint:code` 0 违规、`lint:audit --self-test` 11/11 通过、`test:smoke`、全套端到端及单元测试 + `test_audit_oracle_matching.mjs` 全绿） |
| **Golden 基线对齐** | `node web/tests/test_golden_corpus_benchmark.mjs` | **Exit `0`**（`4 benchmark records verified, 4 formal templates untouched`） |
| **标准工具包打包** | `npm run kit:pack` → `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip` | `16` 文件 / `253,973` B / SHA-256 `e2391fa1490973dad2c0a6fb3df3bf7495b0767e06153692db756442570f2240` |
| **Docker 容器重建健康** | `docker compose up -d --build` → `GET http://127.0.0.1:5173/api/version` | **HTTP `200`** (`{"version":"5.0.0","name":"msds-engine","status":"ok"}`) |

---

## 5. L1 术语库升级、OpenSpec 全仓 100% 严格通过与英文版重产覆盖（2026-12-08 增量闭环）

1. **L1 词库与正则顺序升级（`2026-12-08-tm-dispersion-and-openspec-strict-cleanup`，L2 源码 0 改动）**：
   - 在 `web/src/packs/msds-chemical-domain-pack.json`（`.chemicalDict` & 前置 `.regexTermRules`）与 `web/src/translation-memory.json` 新增 `"羟基丙烯酸分散体": "Hydroxy acrylic dispersion"` 及水性分散体词条，对齐黄金标杆 `PA-4821A`（同时严格保持 Section 3 原料组分 `"羟基丙烯酸酯聚合物"` → `"Hydroxy acrylic polymer"`）；在 `web/tests/test_universal_outline_s1_s8_parity.mjs` 新增 `PASS [15]` 单元测试并全绿。
2. **OpenSpec 全仓库 `--strict` 清零**：
   - 依据既有需求正文补齐 **55 份**主规范 + 本轮新增/归档规范的 `## Purpose` 摘要；将 **10 项**单品生产与过程笔记变更保留迁移至 `notes/` 并声明 `skip_specs: true`（已完成项归档），将 **25 项**能力变更规范化为 `## ADDED Requirements` + `#### Scenario:` 并归档已完成项。最终全仓 `npx openspec validate --all --strict` 达到 **`0` 失败、`0` 警告**。
3. **PA-3395 英文版 4 份交付物重产验证与定点归档覆盖**：
   - 复用更新后 L1 词库重跑 Stage A/B（`62.05s`, Exit `0`, `errorCount = 0`, `4/4 DOCX 9/9`, `lint_source_grounding` 双预设 `0` 违规，OOXML 实测 S1 EN 为 `Hydroxy acrylic dispersion`、S3 为 `Hydroxy acrylic polymer` 与 `\t3.1\t`/`\t3.2\t`，全部 16 页 EN 150 DPI PDF PNG 实图目检通过）并通过 `--verifyAuditReports`（`auditStatus: "VERIFIED"`）。
   - 依用户裁定**仅覆盖归档目录下 4 份英文交付物**（原有 4 份中文交付物与全部 13 份 `*tds*` 文件 共 17 个文件保持 SHA-256 完全未动）：
     - `PA-3395 msds_EN Guanzhi.docx` (`30,002 B` / SHA-256 `35136e04e31a5994b93f3cee94d632bc23ac113ceb7887a9c7456ae0ec16a107`)
     - `PA-3395 msds_EN Guanzhi.pdf` (`136,340 B` / `8` 页，正文填充 `[0.963, 0.983, 0.980, 0.988, 0.836, 0.883, 0.983, 0.491]` / SHA-256 `410af0fcd79de3f2b89e60146b1bf0ab44bccabba2ec4914cdb0cfc2c7956e32`)
     - `PA-3395 msds_EN Guocai.docx` (`30,679 B` / SHA-256 `b97cc82e5e1637262830f850b765832dd175961b4f3e66a83bd57d2a0bfaf853`)
     - `PA-3395 msds_EN Guocai.pdf` (`133,822 B` / `8` 页，正文填充 `[0.956, 0.986, 0.977, 0.977, 0.822, 0.880, 0.977, 0.486]` / SHA-256 `51605bf16bd31c65941c3bfac45a62de1d5ef074ca796db63b44c2a3379ae971`)

---

## 3. PA-3395 全套 8 份交付物物理校验与视觉实证

- **Stage A/B 生产与机器门禁**：Context 2 治理确认 `175/175` 节点（`errors: []`, `hierarchyErrors: []`, `210` 条审校译文，含 S3 `seq: "3.1"` / `"3.2"`、`MIGRATED_TO_S2` 及已批准 S14.4 `+50 °C` / `-5 °C` 间距）；Stage B（`run_standard_production.mjs --approveContext2`，无 `--skipAudit`）耗时 `57.83s` 退出码 `0`。
- **机械完备性与双向事实对账**：
  - `PA-3395_universal_audit_report.json`：`deliverablesCount = 8`、`errorCount = 0`、`warningCount = 300`（全部为非阻断原型对比 `WARNING`）；4/4 DOCX 均通过 `9/9` 完备性（16 节表 / 184 格）。
  - `lint_source_grounding.mjs`：冠志（CN+EN）与国彩（CN+EN）均返回 **Exit `0`**（`0` 违规）。
  - `PA-3395_context3.md`：CN `238` 段 / `104.14%` 守恒 / `16/16 lossless`；EN `239` 段 / `105.13%` 守恒 / `16/16 lossless`。
  - OOXML 解包实测：4 份 DOCX 均实测含 `\t3.1\t` / `\t3.2\t` 制表符序号，EN `0` 中文字符残留、`0` 跨品牌泄露。
  - 视觉实图核查：4 份 PDF 共 **30 页**（150 DPI PNG）逐页人工看图确认无断行腰斩、无文字重叠、无末页纯白留白。
  - 三任务审计锁解锁：`node run_standard_production.mjs --verifyAuditReports` 退出码 **`0`**（内容/拓扑/终审 3 份 `.md` 报告全数通过 `[LINT:AUDIT:PASS]`，`PA-3395_three_task_audit_lock.json` 为 `auditStatus: "VERIFIED"`）。

| 序号 | 文件名 | 格式 | 字节数 | 页数 / `pageFills` (150 DPI) | SHA-256 | 归档一致性 |
| :---: | :--- | :---: | :---: | :--- | :--- | :---: |
| 1 | `PA-3395 msds_CN 冠志.docx` | DOCX | 31,587 | — (`16/16` 表) | `c5dff5915b8e3559a7a1967d1a74f6f1b56f090aea5cd12b2ae64db10d23cc24` | ✅ 已归档校验 |
| 2 | `PA-3395 msds_CN 冠志.pdf` | PDF | 237,448 | `7` 页 `[0.885, 0.971, 0.879, 0.972, 0.879, 0.810, 0.964]` | `5b8c2eb48a7196d25524302f096cbba9ef0a3747a019293c6a7ef50614a95cdd` | ✅ 已归档校验 |
| 3 | `PA-3395 msds_CN 国彩.docx` | DOCX | 31,228 | — (`16/16` 表) | `544e5c8ad00150c8ea8bd2a9607713bec7702a27da7aa1dcb9b0d399cafa46af` | ✅ 已归档校验 |
| 4 | `PA-3395 msds_CN 国彩.pdf` | PDF | 236,876 | `7` 页 `[0.849, 0.969, 0.871, 0.958, 0.870, 0.807, 0.960]` | `900033fe861a78c2232e59dd06ad8de928fb447ebbf5fa1cd58c48496748b1d3` | ✅ 已归档校验 |
| 5 | `PA-3395 msds_EN Guanzhi.docx` | DOCX | 30,000 | — (`16/16` 表) | `8fcb39d1fcb985e075a3e53ab65d8463f7d51fd2fd2d892ca247854cf9ff7a17` | ✅ 已归档校验 |
| 6 | `PA-3395 msds_EN Guanzhi.pdf` | PDF | 136,341 | `8` 页 `[0.945, 0.966, 0.962, 0.971, 0.822, 0.868, 0.966, 0.486]` | `86502268f6004e21cd066ef7c36115985d1c3370b0ee936199d3d8f157d72e16` | ✅ 已归档校验 |
| 7 | `PA-3395 msds_EN Guocai.docx` | DOCX | 30,677 | — (`16/16` 表) | `ec54a8ad2453f376b40c53ec216e7d4427f19ab615881478936e1dea1a077bc2` | ✅ 已归档校验 |
| 8 | `PA-3395 msds_EN Guocai.pdf` | PDF | 133,823 | `8` 页 `[0.939, 0.971, 0.961, 0.961, 0.808, 0.865, 0.961, 0.481]` | `d4b23f8f9297308a77a03da0260bf6733c0bf296566eea4956ac6eda15704b8d` | ✅ 已归档校验 |

- **归档目录完整性与既有用友/TDS 隔离校验**：
  - Word 归档目录（[PA-3395](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/算法训练材料/TDS%20MSDS%20重写版/Word/02-3%20水性羟基丙烯酸二级分散体%20PA/PA-3395)）：共 **13** 个文件（4 份新归档 `.docx` 与 `output/PA-3395` SHA-256 逐字节一致 + 9 个原有 `*tds*` 相关文件完好未动）。
  - PDF 归档目录（[PA-3395](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/算法训练材料/TDS%20MSDS%20重写版/PDF/02-3%20水性羟基丙烯酸二级分散体%20PA/PA-3395)）：共 **8** 个文件（4 份新归档 `.pdf` 与 `output/PA-3395` SHA-256 逐字节一致 + 4 个原有 `*tds*.pdf` 文件完好未动）。

---

## 4. MSDS vs TDS 含量核对与源文原貌提示

1. **PA-3395 MSDS 与 TDS 含量核查结论（实测对齐）**：
   - 本批生成之 8 份 MSDS Section 3 组分含量为：**聚丙烯酸酯聚合物 `＞40%`**（CAS 商业机密）、**水 `＞40%`**（`7732-18-5`）、**丙二醇丁醚 `5-10%`**（`5131-66-8`）、**N,N-二甲基乙醇胺 `0.5-2%`**（`108-01-0`）；Section 9 固体含量 **`45±2%`**、粘度 **`50-4000 mPa.s (25℃)`**、密度 **`约1.06 g/cm3`**。
   - **实测磁盘 TDS 文件现状**：[源文件材料 PA-3395 TDS_EN Guanzhi.doc](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/算法训练材料/源文件材料/02-3%20水性羟基丙烯酸二级分散体%20PA/PA-3395/PA-3395%20TDS_EN%20Guanzhi.doc)（`2025-02-22`：`Solid content 45±2%`、`Solvent 8% PNB`）、`2026-12-07 08:47` 更新的 [PA-3395 tds_CN 冠志.doc](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/算法训练材料/源文件材料/02-3%20水性羟基丙烯酸二级分散体%20PA/PA-3395/PA-3395%20tds_CN%20冠志.doc) 以及归档目录中 4 份重写版 TDS（`PA-3395 tds_CN/EN 冠志/国彩.{docx,pdf}`）**目前均已一致记载为**：`约45%分散于水/丙二醇丁醚，用N,N-二甲基乙醇胺中和，比例约46.5:8:1.5`、`固体份含量 45±2%`、`溶剂 8% PNB`、`密度 约1.06 g/cm3`，与本次 MSDS Section 3 及 Section 9 数据口径吻合（若外部系统中另有旧版中文 TDS，建议核对其是否已同步至该 `2026-12-07` 版本）。
2. **源文原貌留存提示（按用户要求“保持原文原貌”，未私自篡改）**：
   - Section 1 原标题 `v1.物料及供应商标识`；
   - Section 2.1 `GHS危险性类别: 无` 与 Section 2.2 `警告词: 警告` 并存，且成盐助剂注释原文错别字 `"依然液体3 H226"` 按原貌保留（EN 规范译为 `Flammable liquid 3 H226`）；
   - Section 3 仅列 `丙二醇丁醚 (5131-66-8)`，而 Section 11 毒理数据同时列有 `丙二醇丁醚` 与 `二乙二醇丁醚`。

---

## 6. `[ISSUE-43]` & `[ISSUE-44]` 增补修复、全量 8 份交付物重产实测与归档覆盖（2026-12-08）

针对用户核查 `PA-3395` PDF 提出的两项版面与拓扑规则诉求（**`[ISSUE-43]`** 提拔为父级序号标题 `2.2 标签要素` 时抑制冗余独立 `"无"`/`"None"`；**`[ISSUE-44]`** 恢复 Section 15 水平分隔虚线内框），完成 OpenSpec `2026-12-08-parent-empty-prune-and-s15-cell-borders` 通用级闭环并全量重产归档 **8 份** `PA-3395` MSDS 交付物：

1. **L1/L2 通用根治与 `/ortho-audit`**：
   - **`[ISSUE-43]`**：在 `web/src/packs/msds-chemical-domain-pack.json` 增补 `"无具体说明"` / `"无补充说明"` / `"No specific instructions"` / `"No further details"`，于 `web/src/outline-parity-primitives.js` 新增深度感知纯原语 `prunePromotedParentEmptyValues` 与 `parseOutlineKv`，仅在父级标题下确有实质子项时条件抑制空占位值，叶级 `GHS危险性类别: 无` / `危险象形标记: 无` / `健康危害: 无` 完整保留。
   - **`[ISSUE-44]`**：新增纯 L2 模块 `web/src/topology-border-primitives.js`（纳管 `lint_code_invariants.mjs` `PURE_MODULES`），完成 ECMA-376 单元格接缝 `tcBorders` 众数级联解析（`ooxml_tc_effective_v2`）、区分有内分割线多行单列表（`FULL_WIDTH_EXPLANATION`）与无内框通栏（`FULL_WIDTH_OUTLINE`），并移除 `template-editor.js` `morphToFullWidth` 的单列 `'outer_only'` 启发式猜测，打通 `writeFullWidthSection` / `morphToFullWidth` / `saveSession` 与 `auditTopologyParameterConformance` 共用 `resolveRuntimeTableBorderPolicy` / `resolveFullWidthRowBorderOptions`。
   - **独立验证与容器同步**：独立 `pro` 模型 `/ortho-audit` 复审给出 **`APPROVED`**；`npm run test:regression --prefix web`（含 `PASS [16..17g]`）与 `node web/tests/test_zero_hardcoding_e2e.mjs`（7/7）全绿退出码 `0`；刷新 `user_config.db` 4 模板（`topology_temp_cache = 0`）；重打包 `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`（`253,973 B`，SHA-256 `f66fd72662cbea17cb6147adddddae1582eb161fc1c48c3f711346cf40ce3ff3`）；重建 Docker 并通过 `GET /api/version`（HTTP `200`）。

2. **PA-3395 全套 8 份交付物重产实测与 100% 归档一致核销**：
   - Stage B（`run_standard_production.mjs --approveContext2`，无 `--skipAudit`）耗时 `60.66s` 退出码 `0`；`PA-3395_universal_audit_report.json` 实测 `deliverablesCount = 8`、`errorCount = 0`、`warningCount = 229`（较前批减少 71 项，全 4 份 `s15Borders = []`）；`PA-3395_context3.md` CN `237` 段 (`104.14%`, `16/16 lossless`) / EN `238` 段 (`105.13%`, `16/16 lossless`)；`lint_source_grounding.mjs` 冠志与国彩均 `0` 违规；全 4 DOCX × 16 表 OOXML 与 150 DPI PDF PNG 实图确认 `2.2 标签要素` 无独立 `"无"`/`"None"`、全 4 份 Section 15 水平虚线与国彩 `T01..T15` 虚线网格完整呈现、`T02`/`T16` 保持无内框；`--verifyAuditReports` 返回 `0`（`VERIFIED`）。
   - 全 8 份新交付物已覆盖写入归档目录（Word 目录共 13 文件、PDF 目录共 8 文件，其中 **13 份既有 `*tds*` 文件 SHA-256 实测 100% 未动**）：

| 序号 | 文件名 | 格式 | 字节数 | 页数 / 正文填充率 (`pageFills`) | SHA-256 | 归档一致性 |
| :---: | :--- | :---: | :---: | :--- | :--- | :---: |
| 1 | `PA-3395 msds_CN 冠志.docx` | DOCX | 31,604 | — (`16/16` 表，S15 水平虚线) | `101722071f0ce142489433645424cebccc14e6933eba9d8d750bf5edc8305bd0` | ✅ 已归档核销 |
| 2 | `PA-3395 msds_CN 冠志.pdf` | PDF | 237,463 | `7` 页 `[0.793, 0.882, 0.811, 0.880, 0.809, 0.757, 0.880]` | `0c733e16c1205b95380024dc5cd5b3c054f4217615a2f42b7d4743796ec0c341` | ✅ 已归档核销 |
| 3 | `PA-3395 msds_CN 国彩.docx` | DOCX | 31,809 | — (`16/16` 表，全表 + S15 虚线恢复) | `33177cb52b947c7df47ffa753d5fd998436175fb1bfae49282b63fa86edb9d14` | ✅ 已归档核销 |
| 4 | `PA-3395 msds_CN 国彩.pdf` | PDF | 237,512 | `7` 页 `[0.889, 0.835, 0.855, 0.859, 0.714, 0.757, 0.880]` | `80ebec373ca0cbeecff685ae24313ccf5c997126914a779dc463af751ad48693` | ✅ 已归档核销 |
| 5 | `PA-3395 msds_EN Guanzhi.docx` | DOCX | 29,992 | — (`16/16` 表，S15 水平虚线) | `2fdb129bfb3688833bc67351a79f34fd8a5b91004d7466b6e657da87f6e55373` | ✅ 已归档核销 |
| 6 | `PA-3395 msds_EN Guanzhi.pdf` | PDF | 136,337 | `8` 页 `[0.839, 0.877, 0.874, 0.880, 0.765, 0.801, 0.877, 0.503]` | `0ef7d832237dfa17c87ad8dce4b9c5cd5f256568d788e11938c1af0d9351a439` | ✅ 已归档核销 |
| 7 | `PA-3395 msds_EN Guocai.docx` | DOCX | 31,282 | — (`16/16` 表，全表 + S15 虚线恢复) | `f199f6f35aceceb71e3153ffd0db007e4a3d3a2e6b04412df6222cb7ed67d241` | ✅ 已归档核销 |
| 8 | `PA-3395 msds_EN Guocai.pdf` | PDF | 134,808 | `8` 页 `[0.839, 0.881, 0.879, 0.880, 0.765, 0.801, 0.877, 0.503]` | `9688da7d68eb128fc09bdf2a2e4a97b701d419d43bd9ebc1ce764e8cd111a10a` | ✅ 已归档核销 |

---

## 7. `[ISSUE-45]` L1 策略驱动 EN 子标识折叠与 `PA-3395` EN 4 份交付物定向重产归档（2026-12-08）

针对用户指出 `PA-3395` EN 版 Section 1 多出 `Product Chinese name:` 独立行的问题，依据 `OW-080` / `INV-S1-02`（EN 版取消 `Product Chinese name:` 并将 `[英文品名] [型号]` 合入 `1.1 Product name:`）完成 OpenSpec `2026-12-08-l1-policy-en-child-identity-folding` 通用 L1 策略闭环，并定点重产覆盖 **EN 4 份**交付物（CN 4 份、`*tds*` 13 份及 `msds_repo.db` `PA-4821A` 历史基线保持逐字节未动）：

1. **L1 策略与纯通用 L2 折叠原语**：
   - 在 `web/src/unmatched-child-folding.js`（纳管 `lint_code_invariants.mjs` `PURE_MODULES` / `PURIFIED_L2_CORE`）抽取纯领域无关 `foldUnmatchedChildItems`，替换 `topology-matcher.js` 原内联空父行逻辑（仅在父值为空时折叠，漏掉 `1.1` 已载入型号编码如 `PA-3395` 的源文档）。
   - 在 `web/data/user_config.db`（`ugp_lang_en_standard`）与 `web/src/user-config-db.js` 幂等配置 `unmatchedChildFoldRules`（`fold_local_name_into_product_name`），并支持多作用域按 `id` 增量覆盖与传 `[]` 清空关闭。
2. **独立验证与容器同步**：
   - 独立 `pro` `/ortho-audit` 复审给出 **`APPROVED`**；`npm run test:regression --prefix web` 与 `node web/tests/test_zero_hardcoding_e2e.mjs`（含非 MSDS 电池 BOM 盲换）全绿退出码 `0`；重打 `Kit v3.0`（`253,973 B`，SHA-256 `1165fb674c272609`）；重建 Docker 并通过 `GET /api/version`（`HTTP 200`）及 `/api/msds/user-governance-context?targetLang=en`。
3. **`PA-3395` EN 4 份交付物重产实测与归档一致核销**：
   - Stage B（`--presets=preset_guanzhi_en,preset_guocai_en --languages=en --formats=docx,pdf --approveContext2`，耗时 `28.52s`）退出码 `0`；`PA-3395_universal_audit_report.json` 实测 EN 批次 `deliverablesCount = 4`、`errorCount = 0`、`warningCount = 114`；`PA-3395_context3.md` EN 实测 `237` 段（`104.16%`, `16/16 lossless`）；`lint_source_grounding.mjs` 冠志/国彩均 `0` 违规；OOXML 与 150 DPI PDF PNG 实图确认 **EN 双预设 Section 1 均为 9 行**、`1.1 Product name: Hydroxy acrylic dispersion PA-3395`、零 `Product Chinese name` 与 `0` CJK；`--verifyAuditReports` 返回 `0`（`VERIFIED`）；归档目录中 4 份 CN + 13 份 `*tds*`（共 `17/17` 文件）SHA-256 实测 100% 未动，4 份 EN 与 `output/PA-3395/` SHA-256 逐字节一致：

| 序号 | 文件名 | 格式 | 字节数 | 页数 / 正文填充率 (`pageFills`) | SHA-256 | 归档一致性 |
| :---: | :--- | :---: | :---: | :--- | :--- | :---: |
| 1 | `PA-3395 msds_CN 冠志.docx` | DOCX | 31,604 | — (`16/16` 表，10 行 `INV-S1-01`) | `101722071f0ce142489433645424cebccc14e6933eba9d8d750bf5edc8305bd0` | ✅ 未动保持 |
| 2 | `PA-3395 msds_CN 冠志.pdf` | PDF | 237,463 | `7` 页 `[0.793, 0.882, 0.811, 0.880, 0.809, 0.757, 0.880]` | `0c733e16c1205b95380024dc5cd5b3c054f4217615a2f42b7d4743796ec0c341` | ✅ 未动保持 |
| 3 | `PA-3395 msds_CN 国彩.docx` | DOCX | 31,809 | — (`16/16` 表，10 行 `INV-S1-01`) | `33177cb52b947c7df47ffa753d5fd998436175fb1bfae49282b63fa86edb9d14` | ✅ 未动保持 |
| 4 | `PA-3395 msds_CN 国彩.pdf` | PDF | 237,512 | `7` 页 `[0.889, 0.835, 0.855, 0.859, 0.714, 0.757, 0.880]` | `80ebec373ca0cbeecff685ae24313ccf5c997126914a779dc463af751ad48693` | ✅ 未动保持 |
| 5 | `PA-3395 msds_EN Guanzhi.docx` | DOCX | 29,944 | — (`16/16` 表，S1 收敛为 9 行) | `9f3c20cf31cddd2b0be20e5da538bf1012a599b40e792e49352515eba1452c95` | ✅ EN 覆盖核销 |
| 6 | `PA-3395 msds_EN Guanzhi.pdf` | PDF | 136,269 | `8` 页 `[0.885, 0.966, 0.962, 0.971, 0.822, 0.868, 0.966, 0.486]` | `45a91db675ad2168aa0697e6b440b758780678e8ee1008b1e48e25af54c89a75` | ✅ EN 覆盖核销 |
| 7 | `PA-3395 msds_EN Guocai.docx` | DOCX | 31,227 | — (`16/16` 表，S1 收敛为 9 行) | `6ad6f110121be498d89dd63c95a8fe5f34e879eb6798807420289513f056df57` | ✅ EN 覆盖核销 |
| 8 | `PA-3395 msds_EN Guocai.pdf` | PDF | 134,740 | `8` 页 `[0.885, 0.972, 0.968, 0.971, 0.822, 0.868, 0.966, 0.486]` | `ee929fa496e0c345ff707d1c5208e883e80df9385d0efebab200de4c25e4b1d6` | ✅ EN 覆盖核销 |
