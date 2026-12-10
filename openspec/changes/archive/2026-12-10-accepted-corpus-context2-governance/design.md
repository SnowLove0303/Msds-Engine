# Design: Accepted Corpus Ingestion, Content Diffing & Context 2 Governance (`2026-12-10`)

## 1. Tri-Part Architectural Separation (L0–L4 & Class A–D)

| Layer / Bucket | Owned Files & Artifacts | Responsibility | Prohibited Content |
| :--- | :--- | :--- | :--- |
| **Engine Primitives (L2 Pure Mechanism)** | `web/src/governance/outline-normalizer.js` (`resolveRowLabelMapping`), `web/src/governance/structured-context-rows.js` | Pure deterministic table lookup matching normalized `labelKey` against injected `L1 labelMappings` scoped by `sectionHint` & `sourceLanguage`; preserves sequence prefix (`4.1`) when mapping label stem. | Zero Chinese/English domain strings, zero hardcoded MSDS section numbers, zero direct SQLite imports, zero length/punctuation heuristics overriding L1. |
| **Tooling / Ingestion Primitives (L4 CLI)** | `scripts/ingest_benchmark_model.mjs`, `web/scripts/build_benchmark_corpus.mjs` | Generic manifest-driven repository ingestion (`--manifest`, `--status`, `--skipExistingModels`, `--cacheDocs`) and generic multi-format Source-vs-Delivered content diffing (`--manifest`, `--allRoles`) using `normalizeWordBufferToDocx`, `recognizeSourceDocx`, `recognizeTemplateTopology`. | Zero hardcoded 3-category lists (`TARGET_CATEGORIES` becomes default fallback only when `--manifest` is omitted); zero destructive deletion of unrelated `BENCHMARK_APPROVED` rows. |
| **Pluggable Schema & Policies (L1)** | `web/data/user_config.db` (`user_classification_examples`, `user_label_mappings`, `user_translation_memory`), `web/src/packs/msds-chemical-domain-pack.json`, `context2-content-classification/SKILL.md` | Declarative examples (`⑦–⑪`), cross-section label mappings (`S1–S15`), canonical TM & domain terms, and domain-agnostic Context 2 classification rules (geometry/structure only in `SKILL.md`). | Zero historical typo pollution (`equ ipment`, `: .`) and zero historical topology regressions promoted into `user_governance_policies` or `user_templates`. |
| **Sample Fixtures & Corpora (Data)** | `web/data/accepted_corpus_manifest.json`, `web/data/msds_repo.db` (`248 USER_ACCEPTED` + `4 BENCHMARK_APPROVED`), `web/data/docs/*.docx`, `web/data/benchmark_corpus.db`, `web/data/benchmark_corpus_analysis.md`, `web/tests/test_accepted_corpus_context2_governance.mjs` | Reproducible manifest & empirical dataset of all 62 Notion-accepted models + blind non-MSDS heterogeneous unit-test fixtures (`IT` Asset Catalog / Inspection Report). | Never imported by L2 core modules at runtime; test fixtures stay in `web/tests/`. |

---

## 2. Axiom 85 4-Dimension Universality Proof & Pre-Edit Q3 `if` Check

### A. `resolveRowLabelMapping(rawLabel, labelMappings, sectionHint, options)` (in `outline-normalizer.js` -> `structured-context-rows.js`)
1. **Context Stripping**: Operates purely on `{ label, labelMappings[], sectionHint, sourceLanguage }` with zero chemical vocabulary or hardcoded section numbers. Works identically for MSDS Sections `1–16`, laboratory COA/calibration sheets (`"Cal Date"`), or hardware BOMs (`"Part No."`).
2. **Irreducibility in L1 Alone**: `applyLabelMappingsAndParentRestore` previously only executed inside `buildPreOutlineSectionItems` (outline sections such as S2). Row-based two-column KV sections (`structured-context-rows.js`) lacked any call site consuming `userGov.labelMappings` (`aliases -> targetLabel`).
3. **Universal Invariant**: Exact normalized-key match against injected L1 mappings (`normKey(stripLeadingSeq(rawLabel))`), scoped strictly to matching `sectionHint` (`String(m.sectionHint) === String(sectionHint)`) when `m.sectionHint` is specified, and preserving any existing numeric sequence prefix (`seqInfo.seq`) and trailing colon consistency (`：`/`:`).
4. **>= 2 Orthogonal Scenarios**:
   - Scenario 1 (MSDS): Normalizing `"外 观："` -> `"外观："` (`S9`) or `"避免接触的条件："` -> `"应避免的条件："` (`S10`) while leaving `"急性毒性："` unchanged.
   - Scenario 2 (Blind Calibration Certificate): Injecting `{ sectionHint: '2', sourceLabel: 'Temp / Hum', aliases: ['Temp/Hum', 'Temp / Hum'], targetLabel: 'Ambient Conditions:' }` cleanly normalizes `"2.1 Temp/Hum:"` -> `"2.1 Ambient Conditions:"` with zero code change.

### Pre-Edit Q3 `if` Audit & Bidirectional Adversarial Probes (`resolveRowLabelMapping`)
- **`if` #1**: `if (!rawLabel || !Array.isArray(labelMappings) || labelMappings.length === 0) return { matched: false, label: rawLabel };` -> Structural null guard; passes Q1–Q3.
- **`if` #2**: `if (baseSrcLang && skipSet.has(baseSrcLang)) return { matched: false, label: rawLabel };` -> Channel symmetry guard matching `applyLabelMappingsAndParentRestore` (`sourceLanguage === 'en'` skips CN target replacement unless explicit L1 override).
- **FP Counter-Example**: In Section 11 (e.g., `PA-4902`), component header `11.1 水溶性羟基聚丙烯酸酯` or free-text `其他成分` must **NOT** accidentally match `"其他"` -> `"其他不利的影响："` meant only for Section 12!
  - *Mitigation*: Require exact normalized key equality on `sourceLabel`/`aliases` (never substring `includes`), require `m.sectionHint` equality when `sectionHint` is provided (rows without `m.sectionHint` match carefully), and in L1 keep distinct section-scoped dialect mappings (`12.3 其他：` stays `"其他："` as canonical alias anchor unless explicitly marked `normalizeTarget: true` or unambiguously typo-fixing `"外 观"` -> `"外观："` / `"使用限 制"` -> `"产品使用建议和使用限制："`).
- **FN Counter-Example**: `"9.1 外 观："` has inline internal whitespace (`外 观`) between Hanzi AND a numeric sequence `"9.1"`.
  - *Mitigation*: Strip `seq` via `parseSeqLabel` before passing `seqInfo.label` into `resolveRowLabelMapping`, normalize whitespace inside `normKey` (`/[\s\u3000：:；;]+/g` -> `''`), and re-attach `seqInfo.seq` cleanly!

### B. `ingest_benchmark_model.mjs` & `build_benchmark_corpus.mjs` Manifest Mode (L4 CLI)
- Manifest schema is strictly generic (`{ batchId, batchName, status, models: [{ model, categoryCode, categoryName, sourcePath, files: { CN_GUANZHI, CN_GUOCAI, EN_GUANZHI, EN_GUOCAI } }] }`), supporting any future archive/batch without editing script source.

---

## 3. Concrete Behavioral Examples (Axiom 92)

### Example 1 — Typical Positive Case (`PU-1008` `.pdf` Source & `PA-4902` Unpacked S11)
- **Input**:
  - `PU-1008`: `PU-1008 MSDS 冠志.pdf` (`S3` glued header `"3.2 成分化学品名称 CAS 编号 含量%（w/w）"`; `S7` repeated sentence `"...须遵守。 须遵守。"`; `S8` sticky KV `"氟化橡胶 –FKM:厚度≧0.4mm..."`; `S9` `"9.2 嗅觉阀值："`; `S2` `"未被分类根据GB 12268《危险货物品名表》，未分类为危险货物。"`) + newer deliverables in `output/PU-1008/`.
  - `PA-4902`: `S3` stacked cell `["羟基丙烯酸酯聚合物\n水\n...", "26985-11-5\n7732-18-5\n...", "＞48\n＞20\n..."]`; `S11` single-paragraph component dump.
- **Decision**:
  - Resolver selects `output/PU-1008` (`2026-12-03`) & `PA-4902` (`2026-11-27`) over older partial test dirs (`test-outputs/4902`, `output/PA-4902-CN-v*`), preserves `PA-4821A` (`BENCHMARK_APPROVED`), ingests into `msds_repo.db` as `status='USER_ACCEPTED'`, caches `web/data/docs/ACCEPTED-*.docx`, compares against normalized source in `benchmark_corpus.db`, and seeds Examples `⑦–⑪` + S1..S15 `user_label_mappings` in `user_config.db`.
- **Expected Output**: `248 USER_ACCEPTED + 4 BENCHMARK_APPROVED = 252` queryable repo records (all `.docx` previews HTTP `200`), 62-model corpus report quantifying transformation patterns across all 11 categories, and updated L1 governance assets.

### Example 2 — Cross-Scenario Heterogeneous Case (Blind Calibration / Hardware Spec Sheet)
- **Input**: Non-MSDS 2-column & 3-column hardware/calibration report containing Section `2` label typo `"Temp / Hum :"` mapped in injected L1 `labelMappings` (`sectionHint: '2', aliases: ['Temp/Hum', 'Temp / Hum'], targetLabel: 'Ambient Conditions:'`) and multi-line stacked tolerance table rows.
- **Decision**: `resolveRowLabelMapping` matches injected `sectionHint: '2'` entry in O(1) without any MSDS literal, normalizing `"2.1 Temp / Hum :"` -> `"2.1 Ambient Conditions:"` while skipping any `sectionHint: '12'` rule cleanly; `detectCompoundRegisteredLabels` catches glued sibling L1 labels uniformly across sections.

### Example 3 — Boundary & Negative Counter-Example (`PU-6088` vs `PU-6088E`, `OS-8503` vs `OS-8503DMM`, Historical Topology Drift, Existing `PA-4821A` Preservation)
- **Input**:
  - `OS-8503DMM` dir has a newer mtime (`2026-11-24T07:30:08Z`) than `OS-8503` (`2026-11-24T07:28:26Z`).
  - Older November accepted files (`EP-1404`, `EC-1804`, `PA-4601`, `PA-4941`) do NOT pass v3.0 continuous S11 numbering / container topology checks or contain minor historical EN quirks (`"Classification of the substance or mixture: ."` in 3 old files).
  - Existing `BENCH-PA-4821A-*` rows in `msds_repo.db`.
- **Decision & Guard**:
  1. Model resolver enforces strict non-alphanumeric boundaries `(^|[^A-Za-z0-9])OS-8503($|[^A-Za-z0-9])` -> `OS-8503` NEVER resolves to `OS-8503DMM`, and `PU-6088` NEVER resolves to `PU-6088E`.
  2. Accepted deliverables use `status = 'USER_ACCEPTED'` (NOT `'BENCHMARK_APPROVED'`), so `test_golden_corpus_benchmark.mjs` continues validating `BENCHMARK_APPROVED` (`PA-4821A`) untouched without failing on historical pre-v3.0 topology differences; historical typo noise (`equ ipment`, `: .`) is explicitly filtered out before L1 TM/label enrichment.
  3. Re-ingesting preserves `BENCH-PA-4821A-*` rows 100% unchanged.

---

## 4. Dual Checklists (Gate 2 Review Scope)

### 【拟变更项与因果 (Proposed Changes & Causal Chain)】
1. **生成可复现的全量 62 型号清单**：产出 [`web/data/accepted_corpus_manifest.json`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/data/accepted_corpus_manifest.json)，精确锁定 62 个 Notion 已验收型号的唯一源文档路径与最新 4 变体交付路径（含 `PU-1004`、`PU-1008`、更新版 `PU-218A`、`PA-4601`、`PA-4941` 等，排除 `旧版`/`源文件留存`/`测试` 及前缀碰撞）。
2. **通用化 L4 入库脚本与历史已验收库入库**：升级 [`scripts/ingest_benchmark_model.mjs`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/scripts/ingest_benchmark_model.mjs)（新增 `--manifest`、`--status`、`--skipExistingModels`、`.docx` 二进制缓存至 `web/data/docs/`），以 `status='USER_ACCEPTED'` 幂等写入 62×4=248 条已验收记录并保留既有 `PA-4821A`（`BENCHMARK_APPROVED`）及为其补齐预览缓存，使 `/api/msds/repo/records` 及 `/docx` 全量返回 200。
3. **通用化 62 型号「源文件 vs 已验收产出」内容对照库与报告**：升级 [`web/scripts/build_benchmark_corpus.mjs`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/scripts/build_benchmark_corpus.mjs)（新增 `--manifest`、`--allRoles`，支持 `.doc`/`.pdf` 源文件归一化及内容细粒度变更分类），全量重跑写入 `web/data/benchmark_corpus.db` 与 `web/data/benchmark_corpus_analysis.md`。
4. **沉淀 Context 2 L1 治理资产与极简 L2 表驱动查表**：
   - 向 `web/data/user_config.db` 增补正反例 ⑦–⑪（S3 多行打包拆表、S8 脏前缀清理与空 8.1 剪枝、S11 单格内嵌KV拆解、PDF/DOC 提取噪音修复、S2 黏连国标说明拆分）、覆盖 S1–S15 的无冲突 `user_label_mappings`、以及无冲突高质量 `user_translation_memory`；
   - 增补 [`web/src/packs/msds-chemical-domain-pack.json`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/packs/msds-chemical-domain-pack.json) 缺失的 S8/S9/S11/S12/S14 标准标签与高频无冲突术语；
   - 同步更新 `context2-content-classification/SKILL.md`（保持零领域硬编码纯结构表述）；
   - 在 [`web/src/governance/outline-normalizer.js`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/governance/outline-normalizer.js) 与 [`web/src/governance/structured-context-rows.js`](file:///F:/App%20Location/Guanzhi%20Tong/Skill/MSDS-Engine/web/src/governance/structured-context-rows.js) 接入纯 L1 驱动的 `resolveRowLabelMapping` 查表原语并补齐测试。

### 【保持现状清单 (Explicitly Preserved Invariants)】
1. **`web/data/msds_repo.db` 既有基准记录**：保留 `benchmark-pa-4821a` 批次与 4 条 `BENCHMARK_APPROVED` 记录的 `id`、`status`、`matched_fields`、`raw_facts_json` 与 `match_result_json` 完全不动（仅可按需补写入缺失的 `web/data/docs/BENCH-PA-4821A-*.docx` 只读预览副本）。
2. **`web/data/user_config.db` 既有用户资产**：保留既有 `4` 份 `user_templates`、`4` 份 `user_presets`、`2` 份 `user_governance_policies`（**不**从历史旧版文件中回退或覆写任何当前拓扑/字体/对齐策略！）、既有的 `6` 条正反例、`21` 条 S2 标签映射与 `50` 条高优先级用户 TM 完全不被覆盖或降权。
3. **L2 核心引擎零业务硬编码与 `>50 KB` 大文件现状**：不向 `template-editor.js`、`ooxml-io.js`、`universal-mechanical-audit.js`、`production-orchestrator.js` 叠加任何逻辑；不在 L2 核心源码写入任何化学品型号、CAS、固定章节业务词或长度/标点启发式阈值；不因历史已验收文件不符合最新拓扑标准而修改现有拓扑审计不变量或放宽门禁。
4. **源文件与交付归档目录原件**：只读扫描 `算法训练材料/`、`output/`、`test-outputs/`、`体系交接文档/`，绝不移动、删除或修改任何原始 `.doc`/`.docx`/`.pdf` 源文件及已验收成品。
