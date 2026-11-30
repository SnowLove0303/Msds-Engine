# Design: Production Freeze Lockdown & Protected Objects Registry

## 1. 受保护程序对象清单分层设计 (`FROZEN_PROGRAM_OBJECTS.json`)

清单按四大核心层级精确锁定（共 45 个核心受保护程序对象）：

1. **核心引擎与协议层 (`web/src/`) — 27 项**：
   - `web/src/annotation-engine.js`
   - `web/src/api-server.mjs`
   - `web/src/audit-planner.js`
   - `web/src/audit/legal-invariants-oracle.json`
   - `web/src/bilingual-mapping-set.js`
   - `web/src/cas-validator.js`
   - `web/src/context-governor.js`
   - `web/src/docx-engine.js`
   - `web/src/editor-writer.js`
   - `web/src/mcp-server.js`
   - `web/src/msds-api-controller.js`
   - `web/src/msds-db.js`
   - `web/src/msds-handoff.js`
   - `web/src/optimization-corpus-db.js`
   - `web/src/pdf-converter.js`
   - `web/src/pipeline-engine.js`
   - `web/src/production-orchestrator.js`
   - `web/src/recognition-engine.js`
   - `web/src/sentence-translator.js`
   - `web/src/smart-matching.js`
   - `web/src/staged-mechanical-audit.js`
   - `web/src/template-editor.js`
   - `web/src/template-topology-recognizer.js`
   - `web/src/topology-matcher.js`
   - `web/src/translation-map.json`
   - `web/src/translation-memory.json`
   - `web/src/universal-editor-primitives.js`
2. **标准七流程与交接入口层 (`体系交接文档/MSDS_Studio_Agent_Test_Kit/`) — 4 项**：
   - `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_standard_production.mjs`
   - `体系交接文档/MSDS_Studio_Agent_Test_Kit/run_three_task_audit_prep.mjs`
   - `体系交接文档/MSDS_Studio_Agent_Test_Kit/presets/company_presets.json`
   - `体系交接文档/MSDS_Studio_Agent_Test_Kit/skill/SKILL.md`
3. **机械审计、Lint 门禁与语料回归脚本层 (`web/scripts/`) — 10 项**：
   - `web/scripts/lint_code_invariants.mjs`
   - `web/scripts/check-browser-boundary.mjs`
   - `web/scripts/lint_source_grounding.mjs`
   - `web/scripts/lint_audit_false_positives.mjs`
   - `web/scripts/run_master_msds_audit.mjs`
   - `web/scripts/audit_bipolar_bilayer.mjs`
   - `web/scripts/audit_16_sections_bilingual_fidelity.mjs`
   - `web/scripts/capture_optimization_specimen.mjs`
   - `web/scripts/run_corpus_regression.mjs`
   - `web/scripts/query_optimization_corpus.mjs`
4. **锁定官方母版层 (`templates/`) — 4 项**：
   - `web/public/templates/正式模板_MSDS_CN_冠志(1).docx`
   - `web/public/templates/正式模板_MSDS_EN_冠志(1).docx`
   - `体系交接文档/MSDS_Studio_Agent_Test_Kit/templates/正式模板_MSDS_CN_冠志(1).docx`
   - `体系交接文档/MSDS_Studio_Agent_Test_Kit/templates/正式模板_MSDS_EN_冠志(1).docx`

> 注：`web/scripts/verify_frozen_objects.mjs` 自身在创建并验证通过后，亦纳入自我校验或受保护清单。

## 2. 校验脚本设计 (`web/scripts/verify_frozen_objects.mjs`)

- **默认模式（只读校验）**：
  - 读取根目录 `FROZEN_PROGRAM_OBJECTS.json`；
  - 对每个条目计算实际文件的 SHA-256；
  - 若缺失文件或哈希不匹配，打印详细差异清单并 `process.exit(1)`；
  - 全部一致则输出通过汇总并 `process.exit(0)`。
- **授权更新模式（`--update-manifest --authorized-by-user`）**：
  - 仅在用户明确裁决解锁特定文件并完成修改后，由主协调运行以刷新对应条目哈希值与 `updatedAt`。

## 3. 阻塞停机与用户裁决状态机

```text
[标准七流程执行] ──(正常通过)──▶ [三任务全量审计] ──(PASS)──▶ [交付]
       │                                │
   (报错/阻断)                      (FAIL)
       └──────────────┬─────────────────┘
                      ▼
        [立即停机：严禁修改任何冻结对象]
                      │
                      ▼
    [输出《生产阻塞详细故障报告》(含 error_taxonomy + 原始对照)]
                      │
                      ▼
        [等待用户裁决：是否解锁及指定改动对象]
```
