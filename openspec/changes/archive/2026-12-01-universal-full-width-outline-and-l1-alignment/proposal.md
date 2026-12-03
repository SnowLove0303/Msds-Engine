# Proposal: 通用通栏大纲排版、下标样式继承与 L1/Context 2 治理闭环修复

## Why
基于 [2026-12-01-pa4902-baseline-vs-blind-full-analysis.md](../../../docs/2026-12-01-pa4902-baseline-vs-blind-full-analysis.md) 对 `PA-4902` Baseline 与 Blind 产出的全量对照，拔除旧版 `docx-engine.js` 后，14 个分列/常规章节完全一致，但通栏章节（Section 2、Section 11）因以下两类原因未达基线：
1. **L2 通用机制缺失（Class D）**：`resolveUnifiedRoleParam` 忽略 `SUB_LABEL` 的 `hierarchyLevel >= 2`；`renderUniversalFullWidthRow` 未消费 `splitSemicolonEnumThreshold`；`applyTopologyTypographyLock` 拆分 `LD50` 下标时丢失原 Run 加粗；模板阶梯 `indentTiersDxa` 缺失深层外推；L3 审计未拦截未消解断层与未拆行。
2. **L1 策略与 Context 2 治理偏差（Class B/C）**：具体标签补号、跨节归位与成分/指标角色划分未沉淀至 L1 `user_config.db` 与 Context 2 治理结果。

## What Changes
- **L2 通用层**：修复 `topology-classification-schema.js`、`template-topology-recognizer.js`、`universal-editor-primitives.js`、`template-editor.js`、`context-governor.js`、`context-universal-governor.js` 中的通用通栏、下标样式继承与阶梯外推机制（0 业务词、0 章节特判）。
- **L3 审计层**：在 `universal-mechanical-audit.js` 增加通用未拆行与 Context 2 未消解告警核验。
- **L1 用户层与治理闭环**：将具体标签映射与父级归属规则沉淀至 `user_config.db`，更新 `PA-4902` Context 2 治理后重跑全链路验证，并通过 `/ortho-audit` 审计。
