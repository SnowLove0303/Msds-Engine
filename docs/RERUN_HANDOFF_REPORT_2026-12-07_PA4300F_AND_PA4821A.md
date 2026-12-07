# 转标准流程产出重做报告（2026-12-07 · 双向源语种通用治理 + `PA-4821A` 标杆入库）

> **关联 OpenSpec 变更**：`2026-12-07-bidirectional-source-governance-and-pa4821a-benchmark`  
> **适用标准流程包**：`output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`（已同步重打包）  
> **受影响场景**：所有纯英文源文档（如 `PA-4300F` 及海外供应商 SDS）、含 3+ 列堆叠成分表的文档、含历史国标编号（`GB 13690-2009`、`GB 20576-GB 20598`、`344号`）的文档，以及所有中英文源文档的第 9 节理化属性抽取。

---

## 一、 本次已根治的通用引擎与 L1 策略缺陷

1. **双向源语种自动探测与治理通道（L2 `web/src/source-language-primitives.js` + `context-governor.js` + `production-orchestrator.js`）**
   - 纯 Unicode 脚本分布自动判定 `sourceLanguage`（`'zh'` 或 `'en'`）；
   - 英文源文档运行 `--languages="en"` 时，自动设置 `requiresTranslation = false`，保留 100% 纯净英文 `*En`，零误报漏译；
   - 英文源文档运行 `--languages="zh,en"` 时，自动通过反向 4 级索引解析 `*Cn`，并将剩余英文正文导出至 `*_context2_translations.json`（`translationDirection: "en->zh"`）供 Agent 逐句补齐中文后产出真实中英文 8 格式。
2. **消除英文源稿被强行注入中文标签（L2 `context-universal-governor.js` + `context-governor.js`）**
   - `applyLabelMappingsAndParentRestore`、S2 中文父级归组与 `UNIVERSAL_OPERATORS.reorder_and_merge_groups` 接入 `sourceLanguage` 感知，彻底杜绝 S2（`2.2/2.3/2.4`）与 S8（`8.1/8.2`）向 `*En` 注入中文标签及触发 `OMISSION_CHINESE_RESIDUE`。
3. **多列表格 SSOT 拆行与 `cellsCn`/`cellsEn` 全链路透传（L1 `msds-chemical-domain-pack.json` + L2 `context-governor.js` / `production-orchestrator.js` / `context2-row-restructure.js`）**
   - 移除 L1 `oelHeaderPattern` 中过宽的裸词 `CAS`，修复英文 3 列成分表被误判为 OEL 表的问题；
   - 抽取统一纯结构原语 `splitParallelMultilineCells(cells)`，对齐的多行堆叠组分自动 1:N 原子拆行；
   - `unifiedNodes` 完整透传 `cellsCn`/`cellsEn` 数组，`isRowSectionRestructuredByAgent` 与 `refreshValidationAfterRestructure` 完整校验 `MULTI_COL_TABLE`。
4. **S15 法规翻译保留原编号 & 跳过英文源稿 CN→EN 正则（L1 `msds-chemical-domain-pack.json` + L2 `context-governor.js`）**
   - 彻底消除 `GB 13690-2009` / `GB 20576-GB 20598` 被隐式改号引发的 `factFingerprintOk = false` 自相矛盾阻断。
5. **S9 理化属性抽取修复（L2 `msds-source-semantic-adapter.js`）**
   - 修复 `parseSection9` 读取 `pair.label ?? pair.rawLabel` / `pair.value ?? pair.rawValue`，中英文文档均可正常抽取完整理化属性。
6. **`PA-4821A` 标杆入库与金标准回归（L4 `scripts/ingest_benchmark_model.mjs` + `web/data/msds_repo.db` + `web/tests/test_golden_corpus_benchmark.mjs`）**
   - `PA-4821A` 4 份达标 DOCX 已入库 `msds_repo.db`（`batches` + `msds_records` + `benchmark_category_specs` `02-3`），纳入 `npm run test:regression` 自动化防退化；`user_config.db` 4 套 `user_templates` 保持原样未替换。

---

## 二、 产出 Agent 重做 `PA-4300F` 执行指引

1. **更新 Kit**：使用最新 `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`（或同步使用 `体系交接文档/MSDS_Studio_Agent_Test_Kit/`）。
2. **先拿源稿业务裁定（严禁 Agent 擅自篡改源事实）**：
   - **S1**：中文品名口径（`含氟水性羟基丙烯酸分散体 PA-4300F` vs `水性羟基丙烯酸二级分散体 PA-4300F`）及 `Guanzhou` 拼写；
   - **S2**：按源稿保守清洗断行，还是补齐皮肤致敏分类 / GHS09 / H&P 码；
   - **S6**：是否去重保留 1 组正文（原稿 100% 重复粘贴了两遍）；
   - **S9**：pH 保留 MSDS 原稿 `7-9 (1:10)` 还是对齐 TDS `6-8`；
   - **S10**：确认将写反的 `Hazardous decomposition products` 与 `Possible hazardous reactions` 两行值对调归位；
   - **S11**：`LINA` 修正为 `LLNA` 及末行悬空 `Subacute, subchronic and delayed toxicity` 处置；
   - **S13 / S14 / S15**：欧盟废弃条款保留口径、S2 慢性水生 1 类 vs S14 非危运确认、以及 S15 旧国标是否升级。
3. **执行标准两段式流水线 + 三任务审计**：
   - 若产出纯英文 4 份：传 `--languages="en"` 执行 `--prepareOnly` → 审校 `classification.json` → `--approveContext2` → 三任务审计 + `--verifyAuditReports`；
   - 若产出完整双语 8 格式：传 `--languages="zh,en"` 执行 `--prepareOnly` → 按 `en -> zh` 方向补齐 `PA-4300F_context2_translations.json` 并审校 `classification.json` → `--approveContext2` → 三任务审计 + `--verifyAuditReports`。
