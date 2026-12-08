# Proposal: `PU-1004` 内容分类、Section 2 L1 策略、四位数序号间距与拓扑参数全量治理

## 1. 背景与目标
针对 `PU-1004` 双语产出物全 16 节深度审计及 `01-2 / 02-2 / 06-3` 25 型号对照库分析暴露的 `[ISSUE-01]`–`[ISSUE-06]`，在严格遵守 **L2 零硬编码** 与 **L1 用户策略驱动** 原则下，完成通用层修复、L1 标准化 Section 2 策略沉淀及 `PU-1004` 双语重新出件与 `0 ERROR + 0 WARNING` 核销。

## 2. 变更范围（双清单）

### 拟变范围清单（因果角色）
| 文件 / 资产路径 | 因果角色 | 变更目的 |
| :--- | :--- | :--- |
| `web/src/context-governor.js` | L2 内容治理引擎 | 1) `[ISSUE-01]` 通用拆解杂乱单列伪 KV（`短标签：\n值` -> 双列 `KV_PAIR`）；2) `[ISSUE-06]` 消费 L1 `section2OutlinePolicy`（父级序号目录/别名补号、`2.4 其他危险：`、子标签平级与 P 值强制换行） |
| `web/src/user-config-db.js` | L1 用户策略库 | `[ISSUE-06]` 在 `user_governance_policies` 沉淀 `section2OutlinePolicy`（`2.1–2.4` 父级序号规则、`siblingSubLabels`、`breakBeforeCodedStatements`） |
| `web/src/topology-classification-schema.js` | 通用拓扑/间距计算 | `[ISSUE-03]` 收紧四位数/五字符序号紧凑包络公式并支持按行/紧凑档位计算 `tabStopDxa` |
| `web/src/template-editor.js` | DOCX 编辑器锁参 | 1) `[ISSUE-02]` 确保 `FULL_WIDTH_OUTLINE` 通栏容器显式继承字号/字体、消除两列错拆；2) `[ISSUE-03]` `applyTopologyTypographyLock` 按行序号动态计算 `rowTabDxa` 避免长序号拉宽短序号；3) `[ISSUE-05]` 统一锁定 `vAlign` / `lineSpacing` / `lineRule` |
| `web/src/universal-mechanical-audit.js` | 通用机械审计 | 1) `[ISSUE-02]` 支持多行通栏与逐段角色/缩进/加粗全量核验并纳入 Stage 6 `ERROR` 硬阻断；2) `[ISSUE-03]` 对齐按行紧凑制表位判据；3) `[ISSUE-05]` 校验一致的拓扑基准 |
| `web/src/production-orchestrator.js` | 生产编排器 | `[ISSUE-04]` 确保 EN/CN 同义节点 `roleParamsKey` / `boldLabel` 一致性透传与 `Stage 6` 零错阻断 |

### 保持现状承诺
- 不破坏现有 `lint`（`0` 违规）与 `test_universal_mechanical_audit.mjs` / `test_zero_hardcoding_e2e.mjs` / `test_universal_full_width_and_subscript.mjs` 全部通过基准。
- 不修改 `算法训练材料/`、`benchmark_corpus.db` 与 `PU-1004_context1.md` 源事实。
