# 转标准流程产出重做报告（2026-12-09 · 全量 L2/L3/L4 架构净化、Fail-Closed 门禁与模块化加固 `Batch 1–4`）

> **关联 OpenSpec 变更**：`2026-12-09-l2-full-ortho-hardening`（`ISSUE-01..ISSUE-22` / `REQ-01..REQ-05`）  
> **适用标准流程包**：`output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`（`16` 文件 / `253,986` B / SHA-256 `ac8f3b89486a2c01`，已同步至 `体系交接文档/MSDS_Studio_Agent_Test_Kit/` 与 `标准化流程/MSDS_Studio_Agent_Test_Kit/`）  
> **容器运行时状态**：`docker compose up -d --build` 重建并启动容器 `msds-engine`，`GET http://127.0.0.1:5173/api/version` 返回 HTTP `200`（`version: "5.0.0"`, `status: "ok"`）。

---

## 一、 本次核心加固与机制升级清单

1. **全量 Fail-Closed 门禁与运行时稳定性加固（Batch 1 · `[ISSUE-01..11,15]`）**
   - 修复 `universal-editor-primitives.js`、`template-topology-recognizer.js`、`ooxml-io.js`、`production-orchestrator.js` 与 `pdf-converter.js` 共 6 处 P0 运行时崩溃 / `NaN` / `TypeError`；
   - 清零核心路径静默 `catch {}`（含损坏 `legal-invariants-oracle.json` 必须硬报错阻断）；
   - `production-orchestrator.js`、`universal-mechanical-audit.js`、`four-layer-content-audit.js` 与 `nine-layer-topology-audit.js` 严格 Fail-Closed：缺失基线/报告不得放行、`BLOCKED` 严格压倒 `APPROVED_FOR_DELIVERY`、缺失 `poppler-utils` 不静默放行空白页审计；
   - `sentence-translator.js` 停止把英文冒号 `:` 作为句界并消除单句非对称绕过，切换为 Unicode L0 `\p{STerm}` 与 L1 `delimitersByLocale` 驱动。

2. **OOXML 读写隔离与 L3 ACL 源文档归一化（Batch 2 · `[ISSUE-12,14,17,19]`）**
   - `ooxml/docx-parser.js`（`loadDocx()`）保持严格只读：彻底移除 CAS 正则、表面文本表头猜测及 `<w:b/>` / `<w:numPr>` DOM 篡改，只依据 OOXML 结构强调标记（`tblHeader` / `headerRowMatchFn` / 单元格阴影或加粗/下划线）识别表头；
   - 源 PDF/DOC 逆向切分规则与边界适配剥离至 L3 `web/src/source-doc-normalizer.js`；删除 `pdf-converter.js` 中 `pCount>=10`、`vAlign` 强改与跨文档 XML 负向预查，并将 `suppressOversizedRowHeights` 迁出主流程至 `legacy/docx-compat-helpers.js`。

3. **L1 策略单一权威（SSOT）、去启发式与模块化拆层（Batch 3–4 · `[ISSUE-13,16,18,20..22]`）**
   - `template-editor.js` 移除隐蔽动态 DB 导入，全部 L4 入口显式注入 IoC Provider；清理 `detectTemplateProfile`、`sz<=20`、`'4984'`、封印内硬编码及 `3`-列 `w:vMerge` 左移删格缺陷；
   - `9` 个 `>50 KB` 巨石模块拆解为 `web/src/{ooxml,editor,topology,governance,orchestrator,audit}/` 内聚子模块（非豁免 L2 全量 `<= 51,200 B`，最大模块 `context2-row-restructure.js` = `50,377 B`），并由 `web/scripts/lint_code_invariants.mjs` 递归扫描全目录守护；
   - 在 `channel-symbol-primitives.js` 统一 `canonicalizeLocaleCode` / `resolveDisallowedScriptRegex` / `findNumericConservationMismatch`；补齐 `user-config-db.js` `localSlotPolicy`（含 `localNameAnchorPattern`）与 `DEFAULT_LANGUAGE_CHANNEL_ALIASES`，修紧 `multiColRoleClassifier` 数值百分比规则使 `% (w/w)` 表头不被误标为数据行，并修正 `context2-assembler.js` 精确 `contentPolicyReviews` 结转及 `context2-row-restructure.js` 双通道/迁移节指纹守恒校验。

---

## 二、 验证证据与对产出 Agent 执行口径的影响

| 验证项目 | 实测结论 `[Measured]` |
| :--- | :--- |
| 静态门禁 & 架构守卫 | `npm run lint`（0 违规 + 反误报自测全过）、`check-universal-portability.mjs`（PASS）、`check-anti-hardcoding.mjs --check-cohesion-coupling`（PASS）、`npm run build`（Vite 构建 PASS） |
| 单元、盲测与回归套件 | `npm run test:regression`、`test_batch1..4`、`test_zero_hardcoding_e2e.mjs`、`test_kit_unified_workflow.mjs`、`test_kit_runner_ioc_and_batch.mjs` 全量通过 |
| 4 型号标杆端到端（临时隔离区） | `PA-3395`、`PA-4821A`、`PA-4300F`、`PA-4902` 执行 Stage A → 审校 Context 2 → Stage B (`docx + pdf`) 全部通过；Stage 06 `errorCount = 0`、`lint_source_grounding.mjs` `0` 违规、`auditPdfDeliverables` `auditOk: true` |
| 独立 `pro` `/ortho-audit` 终审 | Batch 1 (`b79d731d`)、Batch 2 (`3934844c`)、Batch 3 (`2e43ffb9`)、Batch 4 (`dd5d94bc`) 及 Task 5.1 终审 (`6ab56e8d` Round 2) 全部 **`APPROVED`** |
| 受保护既有资产 | `正式模板_MSDS_CN_冠志(1).docx` (`503,635 B`)、`正式模板_MSDS_EN_冠志(1).docx` (`519,944 B`)、`web/data/msds_repo.db` (`106,496 B`) 零改动 |

### 对后续产出 / 重做 Agent 的执行要求
1. **同步使用新版 Kit**：请务必使用最新同步的 `体系交接文档/MSDS_Studio_Agent_Test_Kit` / `标准化流程/MSDS_Studio_Agent_Test_Kit` 或 `output/MSDS_Studio_Agent_Standard_Kit_v3.0.zip`。
2. **`contentPolicyReviews` 结转必须精确匹配**：`context2-assembler.js` 已禁用 section 级批量免检与空 `text` 通配结转；在提交 Context 2 审校结果时，每条已核销条目需携带与诊断条目一致的非空 `sectionNumber`、`issue`、`slot`（如有）和完整 `text`。
3. **`noTerminalPunctuationPatterns` 与 `scriptConstraints` 由 L1 驱动**：行尾含单位上标（如 `g/cm³`）由 Unicode 数值守卫保护，含温度后缀（`°C`/`℃`）由 L1 `noTerminalPunctuationPatterns` 豁免；闭括号/引号结尾的正文句子在无句末标点时会自动补全对应语种句号，请在 `*_context2_translations.json` 中保持完整标点键一致性。
4. **`--approveContext2` 严禁跳过审计或携带未确认草稿**：所有跨语种交付均须携带 `__review_meta__.allSegmentsReviewed: true` 与完整逐项 `agentReview` 记录及 `--verifyAuditReports` 三任务审计全量报告。

---

## 三、 《问题清单逐项审计对照确认表》（`ISSUE-01..ISSUE-22` 1:1 双向核销矩阵）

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
